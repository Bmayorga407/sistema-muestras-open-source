const { createHash, randomUUID } = require("crypto");
const { getPool } = require("./_lib/db");
const { getUrl, methodNotAllowed, readJsonBody, sendJson } = require("./_lib/http");
const { logApiError } = require("./_lib/logger");
const {
  cleanString,
  createHttpError,
  findSucursalByCode,
  normalizeRoleCode,
  resolveEffectiveSucursalCode,
  resolveRequestContext,
  setDbContext,
} = require("./_lib/security");

const MAX_FETCH_LIMIT = 500;
const EDIT_WINDOW_HOURS = 5;
const SAMPLE_ALLOWED_ROLES = new Set(["expedicion", "admin"]);
const SANTIAGO_TIME_ZONE = "America/Santiago";

function ensureSamplesAccess(context) {
  if (!SAMPLE_ALLOWED_ROLES.has(context.role)) {
    throw createHttpError(403, "Tu rol no tiene acceso al ingreso de muestras");
  }
}

function ensureAuthenticatedRecorder(context) {
  const userId = Number(context?.userId);
  const username = cleanString(context?.userUsername).toLowerCase();
  if (!Number.isInteger(userId) || userId <= 0 || !username) {
    throw createHttpError(401, "Debes iniciar sesión para registrar muestras");
  }
  return { userId, username };
}

async function ensureSampleAuditColumns(client) {
  await client.query(`
    ALTER TABLE muestras_camiones
      ADD COLUMN IF NOT EXISTS created_by BIGINT REFERENCES usuarios(id),
      ADD COLUMN IF NOT EXISTS created_by_username VARCHAR(80),
      ADD COLUMN IF NOT EXISTS updated_by BIGINT REFERENCES usuarios(id),
      ADD COLUMN IF NOT EXISTS updated_by_username VARCHAR(80),
      ADD COLUMN IF NOT EXISTS viaje_tipo VARCHAR(12) NOT NULL DEFAULT 'Primer',
      ADD COLUMN IF NOT EXISTS viaje_codigo VARCHAR(24)
  `);
}

async function ensureErrorQuantityColumns(client) {
  await client.query(`
    ALTER TABLE errores_detectados
      ALTER COLUMN cantidad_cajas TYPE NUMERIC(12,3) USING cantidad_cajas::NUMERIC,
      DROP CONSTRAINT IF EXISTS errores_detectados_cantidad_cajas_check,
      ADD CONSTRAINT errores_detectados_cantidad_cajas_check CHECK (cantidad_cajas > 0),
      ADD COLUMN IF NOT EXISTS cantidad_cajas_enteras INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS cantidad_unidades_sueltas INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS unidades_por_caja INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS created_by BIGINT REFERENCES usuarios(id)
  `);
}

async function ensureCamionesUniqueness(client) {
  await client.query(`
    ALTER TABLE camiones
      DROP CONSTRAINT IF EXISTS camiones_sucursal_id_numero_camion_key
  `);
  await client.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_camiones_destino_numero_tipo
      ON camiones(sucursal_id, numero_camion, tipo_camion)
  `);
}

function ensureDeleteAccess(context, createdAt) {
  if (context.role === "admin") {
    return;
  }
  if (!SAMPLE_ALLOWED_ROLES.has(context.role)) {
    throw createHttpError(403, "Tu rol no puede eliminar muestras");
  }
  const createdAtMs = new Date(createdAt).getTime();
  if (!Number.isFinite(createdAtMs)) {
    return;
  }
  const windowMs = EDIT_WINDOW_HOURS * 60 * 60 * 1000;
  if (Date.now() - createdAtMs >= windowMs) {
    throw createHttpError(403, `Registro bloqueado: ya pasaron ${EDIT_WINDOW_HOURS} horas`);
  }
}

function getSantiagoMonthStartIso() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SANTIAGO_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const year = parts.find((part) => part.type === "year")?.value || "1970";
  const month = parts.find((part) => part.type === "month")?.value || "01";
  return `${year}-${month}-01`;
}

function ensureOpenMonthMutation(context, fechaPreventa) {
  if (context.role === "admin") {
    return;
  }
  if (cleanString(fechaPreventa) < getSantiagoMonthStartIso()) {
    throw createHttpError(403, "Este mes ya está cerrado. Solo un admin puede modificar muestras de meses anteriores.");
  }
}

function parsePositiveInt(value, fallback = 0) {
  const parsed = Number.parseInt(String(value), 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function parsePositiveNumber(value, fallback = 0) {
  const parsed = Number(String(value ?? "").replace(",", "."));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function normalizeIsoDate(value) {
  const raw = cleanString(value);
  if (!raw) {
    return "";
  }
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? raw : "";
}

function normalizeUuid(value) {
  const raw = cleanString(value);
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(raw) ? raw : null;
}

function toErrorCode(name) {
  const normalized = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 16) || "SIN_CLASIFICAR";
  const hash = createHash("sha1").update(name).digest("hex").slice(0, 8).toUpperCase();
  return `AUTO_${normalized}_${hash}`.slice(0, 30);
}

async function ensureSucursal(client, sucursalCodigo) {
  const codigo = cleanString(sucursalCodigo).toUpperCase();
  if (!codigo) {
    throw new Error("Sucursal requerida");
  }

  const found = await client.query("SELECT id, codigo FROM sucursales WHERE codigo = $1", [codigo]);
  if (found.rows.length) {
    return found.rows[0];
  }

  const inserted = await client.query(
    `INSERT INTO sucursales (codigo, nombre, ciudad, region)
     VALUES ($1, $1, NULL, NULL)
     RETURNING id, codigo`,
    [codigo]
  );
  return inserted.rows[0];
}

async function ensureCamion(client, sucursalId, numeroCamion, tipoCamion = "normal") {
  const numero = cleanString(numeroCamion);
  const tipo = cleanString(tipoCamion).toLowerCase() === "cross_docking" ? "cross_docking" : "normal";
  if (!numero) {
    throw new Error("Camión requerido");
  }

  const found = await client.query(
    `SELECT id, numero_camion
       FROM camiones
      WHERE sucursal_id = $1
        AND numero_camion = $2
        AND tipo_camion = $3
      LIMIT 1`,
    [sucursalId, numero, tipo]
  );
  if (found.rows.length) {
    await client.query(
      `UPDATE camiones
          SET activo = TRUE,
              updated_at = CURRENT_TIMESTAMP
        WHERE id = $1`,
      [Number(found.rows[0].id)]
    );
    return found.rows[0];
  }

  const inserted = await client.query(
    `INSERT INTO camiones (sucursal_id, numero_camion, tipo_camion)
     VALUES ($1, $2, $3)
     RETURNING id, numero_camion`,
    [sucursalId, numero, tipo]
  );
  return inserted.rows[0];
}

async function ensureTipoError(client, tipoErrorNombre) {
  const nombre = cleanString(tipoErrorNombre) || "Sin clasificar";
  const codigo = toErrorCode(nombre);
  const result = await client.query(
    `INSERT INTO tipos_error (codigo, nombre, activo)
     VALUES ($1, $2, TRUE)
     ON CONFLICT (codigo)
     DO UPDATE SET nombre = EXCLUDED.nombre, activo = TRUE, updated_at = CURRENT_TIMESTAMP
     RETURNING id`,
    [codigo, nombre]
  );
  return result.rows[0].id;
}

async function ensurePicking(client, sucursalId, pickingNombre) {
  const nombre = cleanString(pickingNombre);
  if (!nombre) {
    return null;
  }

  const result = await client.query(
    `INSERT INTO pickings (sucursal_id, nombre, activo)
     VALUES ($1, $2, TRUE)
     ON CONFLICT (sucursal_id, nombre)
     DO UPDATE SET activo = TRUE, updated_at = CURRENT_TIMESTAMP
     RETURNING id`,
    [sucursalId, nombre]
  );
  return result.rows[0].id;
}

async function findProducto(client, codigoProducto) {
  const codigo = cleanString(codigoProducto);
  if (!codigo) {
    return null;
  }
  const result = await client.query(
    "SELECT id, codigo, descripcion, valor_x_caja, unidad_venta FROM productos WHERE codigo = $1",
    [codigo]
  );
  return result.rows[0] || null;
}

async function nextMuestraCodigo(client, sucursalId) {
  const result = await client.query(
    `SELECT COALESCE(
        MAX(NULLIF(regexp_replace(muestra_codigo, '[^0-9]', '', 'g'), '')::INT),
        0
      ) AS max_seq
     FROM muestras_camiones
     WHERE sucursal_id = $1`,
    [sucursalId]
  );
  const next = Number(result.rows[0]?.max_seq || 0) + 1;
  return `M-${String(next).padStart(4, "0")}`;
}

function buildRecordMap(samples, loads, errors) {
  const loadsBySample = new Map();
  loads.forEach((load) => {
    const current = loadsBySample.get(load.muestra_id) || [];
    current.push(load);
    loadsBySample.set(load.muestra_id, current);
  });

  const errorsBySample = new Map();
  errors.forEach((error) => {
    const current = errorsBySample.get(error.muestra_id) || [];
    current.push(error);
    errorsBySample.set(error.muestra_id, current);
  });

  return samples.map((sample) => {
    const sampleLoads = (loadsBySample.get(sample.db_id) || [])
      .sort((left, right) => left.orden - right.orden)
      .map((load) => ({
        numeroCarga: load.numero_carga,
        ticketsCarga: String(load.tickets_carga),
        checkedTickets: Array.isArray(load.tickets_contados) ? load.tickets_contados.map(Number).filter(Boolean) : [],
      }));

    const sampleErrors = (errorsBySample.get(sample.db_id) || []).map((error) => ({
      id: `E-${error.id}`,
      camion: sample.numero_camion,
      cargaIndex: Math.max(0, (error.carga_orden || 1) - 1),
      cargaControlada: error.numero_carga || "",
      pallet: Number(error.pallet_numero || 0),
      codigo: error.codigo_producto || "",
      descripcion: error.descripcion_producto || "Sin descripción",
      cantidadCajas: Number(error.cantidad_cajas || 0),
      cantidadCajasEnteras: Number(error.cantidad_cajas_enteras || 0),
      cantidadUnidadesSueltas: Number(error.cantidad_unidades_sueltas || 0),
      unidadesPorCaja: Number(error.unidades_por_caja || 0),
      valorCaja: Number(error.valor_x_caja || 0),
      valorError: Number(error.valor_error || 0),
      tipoError: error.tipo_error || "Sin clasificar",
      picking: error.picking_nombre || "",
    }));

    const totalTickets = sampleLoads.reduce((sum, load) => sum + parsePositiveInt(load.ticketsCarga, 0), 0);
    const fechaPreventa =
      typeof sample.fecha_preventa === "string"
        ? sample.fecha_preventa
        : sample.fecha_preventa.toISOString().slice(0, 10);

    return {
      id: sample.muestra_codigo,
      sucursal: sample.sucursal_codigo,
      fechaPreventa,
      turno: sample.turno,
      viajeTipo: cleanString(sample.viaje_tipo) === "Segundo" ? "Segundo" : "Primer",
      viajeCodigo: cleanString(sample.viaje_codigo).toUpperCase(),
      camion: sample.numero_camion,
      camionTipo: cleanString(sample.tipo_camion).toLowerCase() === "cross_docking" ? "cross_docking" : "normal",
      loads: sampleLoads,
      totalTickets,
      tipoMuestra: sample.tipo_muestra,
      detectoErrores: sampleErrors.length ? "SI" : "NO",
      errores: sampleErrors,
      motivoParcial: sample.motivo_parcial || "",
      role: "expedicion",
      createdAt: sample.created_at,
      updatedAt: sample.updated_at,
      idempotencyKey: sample.idempotency_key,
      createdByUserId: Number(sample.created_by) || null,
      createdByUsername: cleanString(sample.created_by_username).toLowerCase(),
    };
  });
}

async function fetchRecords(client, sucursalCodigo, limit) {
  const safeLimit = Math.min(Math.max(parsePositiveInt(limit, 150), 1), MAX_FETCH_LIMIT);
  const samplesResult = await client.query(
    `SELECT
       m.id AS db_id,
       m.muestra_codigo,
       s.codigo AS sucursal_codigo,
       m.fecha_preventa::TEXT AS fecha_preventa,
       m.turno,
       m.viaje_tipo,
       m.viaje_codigo,
       c.numero_camion,
       c.tipo_camion,
       m.tipo_muestra,
       m.motivo_parcial,
       m.idempotency_key,
       m.created_by,
       m.created_by_username,
       m.created_at,
       m.updated_at
     FROM muestras_camiones m
     JOIN sucursales s ON s.id = m.sucursal_id
     JOIN camiones c ON c.id = m.camion_id
     WHERE ($1::TEXT IS NULL OR s.codigo = $1)
     ORDER BY m.created_at DESC
     LIMIT $2`,
    [sucursalCodigo || null, safeLimit]
  );

  const samples = samplesResult.rows;
  if (!samples.length) {
    return [];
  }

  const ids = samples.map((row) => row.db_id);
  const loadsResult = await client.query(
    `SELECT id, muestra_id, orden, numero_carga, tickets_carga, tickets_contados
     FROM muestras_camiones_cargas
     WHERE muestra_id = ANY($1::BIGINT[])`,
    [ids]
  );
  const errorsResult = await client.query(
    `SELECT
       e.id,
       e.muestra_id,
       e.pallet_numero,
       e.codigo_producto,
       e.descripcion_producto,
       e.cantidad_cajas,
       e.cantidad_cajas_enteras,
       e.cantidad_unidades_sueltas,
       e.unidades_por_caja,
       e.valor_x_caja,
       e.valor_error,
       e.picking_nombre,
       t.nombre AS tipo_error,
       c.orden AS carga_orden,
       c.numero_carga
     FROM errores_detectados e
     LEFT JOIN tipos_error t ON t.id = e.tipo_error_id
     LEFT JOIN muestras_camiones_cargas c ON c.id = e.carga_id
     WHERE e.muestra_id = ANY($1::BIGINT[])`,
    [ids]
  );

  return buildRecordMap(samples, loadsResult.rows, errorsResult.rows);
}

async function fetchProductsCatalog(client) {
  await client.query(
    `ALTER TABLE productos
      ADD COLUMN IF NOT EXISTS unidad_venta VARCHAR(80) NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS familia VARCHAR(120) NOT NULL DEFAULT ''`
  );
  const result = await client.query(
    `SELECT codigo, descripcion, precio, valor_x_caja, unidad_venta, familia, activo, updated_at
       FROM productos
      WHERE activo = TRUE
      ORDER BY codigo`
  );
  return result.rows.map((row) => ({
    codigo: row.codigo,
    descripcion: row.descripcion || "",
    precio: Number(row.precio || 0),
    valorCaja: Number(row.valor_x_caja || 0),
    unidadVenta: row.unidad_venta || "",
    familia: row.familia || "",
    activo: row.activo === true,
    updatedAt: row.updated_at,
  }));
}

async function fetchRecordByDbId(client, dbId) {
  const sampleResult = await client.query(
    `SELECT
       m.id AS db_id,
       m.muestra_codigo,
       s.codigo AS sucursal_codigo,
       m.fecha_preventa::TEXT AS fecha_preventa,
      m.turno,
      m.viaje_tipo,
      c.numero_camion,
      c.tipo_camion,
       m.tipo_muestra,
       m.motivo_parcial,
       m.idempotency_key,
       m.created_by,
       m.created_by_username,
       m.created_at,
       m.updated_at
     FROM muestras_camiones m
     JOIN sucursales s ON s.id = m.sucursal_id
     JOIN camiones c ON c.id = m.camion_id
     WHERE m.id = $1
     LIMIT 1`,
    [dbId]
  );

  const sample = sampleResult.rows[0];
  if (!sample) {
    return null;
  }

  const loadsResult = await client.query(
    `SELECT id, muestra_id, orden, numero_carga, tickets_carga, tickets_contados
     FROM muestras_camiones_cargas
     WHERE muestra_id = $1`,
    [dbId]
  );
  const errorsResult = await client.query(
    `SELECT
       e.id,
       e.muestra_id,
       e.pallet_numero,
       e.codigo_producto,
       e.descripcion_producto,
       e.cantidad_cajas,
       e.cantidad_cajas_enteras,
       e.cantidad_unidades_sueltas,
       e.unidades_por_caja,
       e.valor_x_caja,
       e.valor_error,
       e.picking_nombre,
       t.nombre AS tipo_error,
       c.orden AS carga_orden,
       c.numero_carga
     FROM errores_detectados e
     LEFT JOIN tipos_error t ON t.id = e.tipo_error_id
     LEFT JOIN muestras_camiones_cargas c ON c.id = e.carga_id
     WHERE e.muestra_id = $1`,
    [dbId]
  );

  return buildRecordMap([sample], loadsResult.rows, errorsResult.rows)[0] || null;
}

async function fetchRecordByIdempotency(client, sucursalCode, idempotencyKey) {
  if (!idempotencyKey) {
    return null;
  }
  const match = await client.query(
    `SELECT m.id
     FROM muestras_camiones m
     JOIN sucursales s ON s.id = m.sucursal_id
     WHERE s.codigo = $1
       AND m.idempotency_key = $2
     LIMIT 1`,
    [sucursalCode, idempotencyKey]
  );
  if (!match.rows.length) {
    return null;
  }
  return fetchRecordByDbId(client, match.rows[0].id);
}

async function handleGet(req, res) {
  const url = getUrl(req);
  const view = cleanString(url.searchParams.get("view")).toLowerCase();
  let context = null;
  try {
    context = resolveRequestContext(req);
    if (view !== "products-catalog") {
      ensureSamplesAccess(context);
    }
  } catch (error) {
    const statusCode = Number(error?.statusCode) || 400;
    return sendJson(res, statusCode, {
      ok: false,
      error: error.message || "No se pudo resolver contexto",
    });
  }
  const requestedSucursal = cleanString(url.searchParams.get("sucursal")).toUpperCase() || null;
  let sucursal = null;
  try {
    sucursal = resolveEffectiveSucursalCode(context, requestedSucursal);
  } catch (error) {
    const statusCode = Number(error?.statusCode) || 400;
    return sendJson(res, statusCode, {
      ok: false,
      error: error.message || "No se pudo resolver sucursal",
    });
  }
  const limit = url.searchParams.get("limit");
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await ensureSampleAuditColumns(client);
    await ensureErrorQuantityColumns(client);
    if (sucursal) {
      const foundSucursal = await findSucursalByCode(client, sucursal);
      if (foundSucursal) {
        await setDbContext(client, context, foundSucursal.id);
      } else if (!context.isAdmin) {
        await client.query("COMMIT");
        return sendJson(res, 200, { ok: true, records: [] });
      } else {
        await setDbContext(client, context);
      }
    } else {
      await setDbContext(client, context);
    }

    if (view === "products-catalog") {
      const products = await fetchProductsCatalog(client);
      await client.query("COMMIT");
      return sendJson(res, 200, { ok: true, products });
    }

    const records = await fetchRecords(client, sucursal, limit);
    await client.query("COMMIT");
    return sendJson(res, 200, { ok: true, records });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => null);
    logApiError({ req, context, area: "samples.get", error, extra: { sucursal: sucursal || "" } });
    const statusCode = Number(error?.statusCode) || 500;
    return sendJson(res, statusCode, {
      ok: false,
      error: error.message || "No se pudo leer muestras",
    });
  } finally {
    client.release();
  }
}

async function handlePost(req, res) {
  const payload = await readJsonBody(req);
  const record = payload?.record || payload;
  const isEditing = Boolean(payload?.isEditing);
  let context = null;
  if (!record || typeof record !== "object") {
    return sendJson(res, 400, { ok: false, error: "Payload inválido" });
  }

  try {
    context = resolveRequestContext(req);
    ensureSamplesAccess(context);
  } catch (error) {
    const statusCode = Number(error?.statusCode) || 400;
    return sendJson(res, statusCode, {
      ok: false,
      error: error.message || "No se pudo resolver contexto",
    });
  }

  let sucursalCode = null;
  try {
    sucursalCode = resolveEffectiveSucursalCode(context, record.sucursal, {
      requiredForAdmin: true,
    });
  } catch (error) {
    const statusCode = Number(error?.statusCode) || 400;
    return sendJson(res, statusCode, {
      ok: false,
      error: error.message || "No se pudo resolver sucursal",
    });
  }
  const fechaPreventa = normalizeIsoDate(record.fechaPreventa);
  const turno = cleanString(record.turno);
  const viajeTipo = cleanString(record.viajeTipo) === "Segundo" ? "Segundo" : "Primer";
  const viajeCodigo = cleanString(record.viajeCodigo).toUpperCase().slice(0, 24);
  const camion = cleanString(record.camion);
  const camionTipo = cleanString(record.camionTipo).toLowerCase() === "cross_docking" ? "cross_docking" : "normal";
  const loads = Array.isArray(record.loads) ? record.loads : [];
  const errors = Array.isArray(record.errores) ? record.errores : [];
  const tipoMuestra = cleanString(record.tipoMuestra) === "Parcial" ? "Parcial" : "Total";
  const motivoParcial = tipoMuestra === "Parcial" ? cleanString(record.motivoParcial) : "";
  const requestIdempotencyKey = normalizeUuid(record.idempotencyKey);

  if (!sucursalCode || !fechaPreventa || !turno || !camion || !loads.length) {
    return sendJson(res, 400, { ok: false, error: "Faltan campos obligatorios de la muestra" });
  }

  const invalidLoad = loads.some(
    (load) => !cleanString(load?.numeroCarga) || parsePositiveInt(load?.ticketsCarga, 0) <= 0
  );
  if (invalidLoad) {
    return sendJson(res, 400, { ok: false, error: "Hay cargas inválidas" });
  }

  if (tipoMuestra === "Parcial" && !motivoParcial) {
    return sendJson(res, 400, { ok: false, error: "Debes indicar el motivo de la muestra parcial" });
  }

  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await ensureSampleAuditColumns(client);
    await ensureErrorQuantityColumns(client);
    await ensureCamionesUniqueness(client);
    const recorder = ensureAuthenticatedRecorder(context);
    ensureOpenMonthMutation(context, fechaPreventa);

    const sucursal = await ensureSucursal(client, sucursalCode);
    await setDbContext(client, context, sucursal.id);

    if (!isEditing && requestIdempotencyKey) {
      const duplicateRecord = await fetchRecordByIdempotency(client, sucursalCode, requestIdempotencyKey);
      if (duplicateRecord) {
        await client.query("COMMIT");
        return sendJson(res, 200, {
          ok: true,
          idempotentReplay: true,
          record: duplicateRecord,
        });
      }
    }

    const camionRow = await ensureCamion(client, sucursal.id, camion, camionTipo);

    let muestraCodigo = cleanString(record.id);
    if (!muestraCodigo) {
      muestraCodigo = await nextMuestraCodigo(client, sucursal.id);
    }

    let existing = await client.query(
      `SELECT id, idempotency_key, created_at
       FROM muestras_camiones
       WHERE sucursal_id = $1 AND muestra_codigo = $2`,
      [sucursal.id, muestraCodigo]
    );

    if (existing.rows.length && !isEditing) {
      muestraCodigo = await nextMuestraCodigo(client, sucursal.id);
      existing = { rows: [] };
    }

    if (existing.rows.length && isEditing) {
      ensureDeleteAccess(context, existing.rows[0].created_at);
    }

    const currentIdempotency = requestIdempotencyKey || existing.rows[0]?.idempotency_key || randomUUID();
    let muestraId = null;

    if (existing.rows.length) {
      muestraId = existing.rows[0].id;
      await client.query(
        `UPDATE muestras_camiones
         SET camion_id = $1,
             fecha_preventa = $2,
             turno = $3,
             viaje_tipo = $4,
             viaje_codigo = $5,
             tipo_muestra = $6,
             detecto_errores = $7,
             motivo_parcial = $8,
             idempotency_key = $9,
             updated_by = $10,
             updated_by_username = $11,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $12`,
        [
          camionRow.id,
          fechaPreventa,
          turno,
          viajeTipo,
          viajeCodigo || null,
          tipoMuestra,
          errors.length > 0,
          motivoParcial || null,
          currentIdempotency,
          recorder.userId,
          recorder.username,
          muestraId,
        ]
      );
      await client.query("DELETE FROM errores_detectados WHERE muestra_id = $1", [muestraId]);
      await client.query("DELETE FROM muestras_camiones_cargas WHERE muestra_id = $1", [muestraId]);
    } else {
      const inserted = await client.query(
        `INSERT INTO muestras_camiones (
           sucursal_id, muestra_codigo, camion_id, fecha_preventa, turno, viaje_tipo, viaje_codigo,
           tipo_muestra, detecto_errores, motivo_parcial, idempotency_key,
           created_by, created_by_username, updated_by, updated_by_username
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
         RETURNING id`,
        [
          sucursal.id,
          muestraCodigo,
          camionRow.id,
          fechaPreventa,
          turno,
          viajeTipo,
          viajeCodigo || null,
          tipoMuestra,
          errors.length > 0,
          motivoParcial || null,
          currentIdempotency,
          recorder.userId,
          recorder.username,
          recorder.userId,
          recorder.username,
        ]
      );
      muestraId = inserted.rows[0].id;
    }

    const cargaByIndex = new Map();
    for (let index = 0; index < loads.length; index += 1) {
      const load = loads[index];
      const tickets = parsePositiveInt(load.ticketsCarga, 0);
      const checkedTickets = Array.isArray(load.checkedTickets)
        ? load.checkedTickets.map((ticket) => parsePositiveInt(ticket, 0)).filter(Boolean)
        : [];
      const insertedLoad = await client.query(
        `INSERT INTO muestras_camiones_cargas (
           sucursal_id, muestra_id, orden, numero_carga, tickets_carga, tickets_contados
         )
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, orden, numero_carga`,
        [sucursal.id, muestraId, index + 1, cleanString(load.numeroCarga), tickets, checkedTickets]
      );
      cargaByIndex.set(index, insertedLoad.rows[0]);
    }

    for (const error of errors) {
      const tipoErrorId = await ensureTipoError(client, error.tipoError);
      const cargaIndex = Number(error.cargaIndex);
      const cargaRef = Number.isInteger(cargaIndex) ? cargaByIndex.get(cargaIndex) : null;
      const producto = await findProducto(client, error.codigo);
      const cantidadCajas = parsePositiveNumber(error.cantidadCajas, 1);
      const cantidadCajasEnteras = parsePositiveInt(error.cantidadCajasEnteras, Math.floor(cantidadCajas));
      const cantidadUnidadesSueltas = parsePositiveInt(error.cantidadUnidadesSueltas, 0);
      const unidadesPorCaja = parsePositiveInt(error.unidadesPorCaja, 0);
      const valorCaja = Number.isFinite(Number(error.valorCaja))
        ? Number(error.valorCaja)
        : Number(producto?.valor_x_caja || 0);
      const equivalentBoxes = unidadesPorCaja > 0
        ? cantidadCajasEnteras + (cantidadUnidadesSueltas / unidadesPorCaja)
        : cantidadCajas;
      const valorError = Number.isFinite(Number(error.valorError))
        ? Number(error.valorError)
        : valorCaja * equivalentBoxes;
      const pickingNombre = cleanString(error.picking) || "Sin picking";
      const pickingId = await ensurePicking(client, sucursal.id, pickingNombre === "Sin picking" ? "" : pickingNombre);
      const codigoProducto = cleanString(error.codigo) || cleanString(producto?.codigo);
      const descripcionProducto = cleanString(error.descripcion) || cleanString(producto?.descripcion) || "Sin descripción";

      await client.query(
        `INSERT INTO errores_detectados (
           sucursal_id, muestra_id, carga_id, pallet_numero,
           producto_id, codigo_producto, descripcion_producto, valor_x_caja,
           cantidad_cajas, cantidad_cajas_enteras, cantidad_unidades_sueltas, unidades_por_caja,
           valor_error, tipo_error_id, picking_id, picking_nombre, created_by
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)`,
        [
          sucursal.id,
          muestraId,
          cargaRef?.id || null,
          parsePositiveInt(error.pallet, 1),
          producto?.id || null,
          codigoProducto || "N/A",
          descripcionProducto,
          valorCaja,
          cantidadCajas,
          cantidadCajasEnteras,
          cantidadUnidadesSueltas,
          unidadesPorCaja,
          Math.max(0, valorError),
          tipoErrorId,
          pickingId,
          pickingNombre,
          recorder.userId,
        ]
      );
    }

    await client.query("COMMIT");

    return sendJson(res, 200, {
      ok: true,
      record: {
        ...record,
        id: muestraCodigo,
        idempotencyKey: currentIdempotency,
        detectoErrores: errors.length ? "SI" : "NO",
        tipoMuestra,
        motivoParcial,
      },
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => null);
    logApiError({ req, context, area: "samples.post", error, extra: { sucursal: sucursalCode || "" } });
    if (!isEditing && requestIdempotencyKey && error?.code === "23505") {
      const currentSucursal = await findSucursalByCode(client, sucursalCode);
      if (currentSucursal) {
        await client.query("BEGIN").catch(() => null);
        try {
          await setDbContext(client, context, currentSucursal.id);
          const duplicateRecord = await fetchRecordByIdempotency(client, sucursalCode, requestIdempotencyKey);
          await client.query("COMMIT");
          if (duplicateRecord) {
            return sendJson(res, 200, {
              ok: true,
              idempotentReplay: true,
              record: duplicateRecord,
            });
          }
        } catch {
          await client.query("ROLLBACK").catch(() => null);
        }
      }
    }
    const statusCode = Number(error?.statusCode) || 500;
    return sendJson(res, statusCode, {
      ok: false,
      error: statusCode >= 500 ? "No se pudo guardar la muestra en PostgreSQL" : error.message,
      detail: error.message,
    });
  } finally {
    client.release();
  }
}

async function handleDelete(req, res) {
  const url = getUrl(req);
  const payload = await readJsonBody(req).catch(() => ({}));
  let context = null;
  try {
    context = resolveRequestContext(req);
    ensureSamplesAccess(context);
  } catch (error) {
    const statusCode = Number(error?.statusCode) || 400;
    return sendJson(res, statusCode, {
      ok: false,
      error: error.message || "No se pudo resolver contexto",
    });
  }
  const id = cleanString(payload.id || url.searchParams.get("id"));
  const requestedSucursal = cleanString(payload.sucursal || url.searchParams.get("sucursal")).toUpperCase();
  let sucursal = null;
  try {
    sucursal = resolveEffectiveSucursalCode(context, requestedSucursal, {
      requiredForAdmin: true,
    });
  } catch (error) {
    const statusCode = Number(error?.statusCode) || 400;
    return sendJson(res, statusCode, {
      ok: false,
      error: error.message || "No se pudo resolver sucursal",
    });
  }

  if (!id || !sucursal) {
    return sendJson(res, 400, { ok: false, error: "id y sucursal son obligatorios" });
  }

  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const foundSucursal = await findSucursalByCode(client, sucursal);
    if (!foundSucursal) {
      await client.query("ROLLBACK").catch(() => null);
      return sendJson(res, 404, { ok: false, error: "Sucursal no encontrada" });
    }
    await setDbContext(client, context, foundSucursal.id);

    const existing = await client.query(
      `SELECT id, created_at, fecha_preventa
       FROM muestras_camiones
       WHERE sucursal_id = $1
         AND muestra_codigo = $2
       LIMIT 1`,
      [foundSucursal.id, id]
    );

    if (!existing.rows.length) {
      await client.query("ROLLBACK").catch(() => null);
      return sendJson(res, 404, { ok: false, error: "Registro no encontrado" });
    }

    ensureDeleteAccess(context, existing.rows[0].created_at);
    ensureOpenMonthMutation(context, existing.rows[0].fecha_preventa);

    const result = await client.query(
      `DELETE FROM muestras_camiones
       WHERE sucursal_id = $1
         AND muestra_codigo = $2
       RETURNING id`,
      [foundSucursal.id, id]
    );

    await client.query("COMMIT");
    return sendJson(res, 200, { ok: true });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => null);
    logApiError({ req, context, area: "samples.delete", error, extra: { sucursal: sucursal || "" } });
    const statusCode = Number(error?.statusCode) || 500;
    return sendJson(res, statusCode, {
      ok: false,
      error: error.message || "No se pudo eliminar la muestra",
    });
  } finally {
    client.release();
  }
}

module.exports = async function samplesHandler(req, res) {
  if (!process.env.DATABASE_URL) {
    return sendJson(res, 503, {
      ok: false,
      error: "DATABASE_URL no configurado",
    });
  }

  try {
    if (req.method === "GET") {
      return await handleGet(req, res);
    }
    if (req.method === "POST") {
      return await handlePost(req, res);
    }
    if (req.method === "DELETE") {
      return await handleDelete(req, res);
    }
    return methodNotAllowed(res, ["GET", "POST", "DELETE"]);
  } catch (error) {
    logApiError({ req, area: "samples.handler", error });
    const statusCode = Number(error?.statusCode) || 500;
    return sendJson(res, statusCode, {
      ok: false,
      error: "Error inesperado en API de muestras",
      detail: error.message,
    });
  }
};
