const { getPool } = require("./_lib/db");
const { getUrl, methodNotAllowed, readJsonBody, sendJson } = require("./_lib/http");
const { logApiError } = require("./_lib/logger");
const {
  createHttpError,
  findSucursalByCode,
  resolveEffectiveSucursalCode,
  resolveRequestContext,
  setDbContext,
} = require("./_lib/security");
const CONTROL360_ALLOWED_ROLES = new Set(["expedicion", "admin", "jefe_sucursal", "jefe"]);

function cleanString(value) {
  return String(value || "").trim();
}

// Control 360 guarda TIMESTAMP sin zona horaria usando la hora operativa de la sucursal.
// No agregamos "Z": eso lo convierte en UTC y desplaza las revisiones de madrugada.
function toLocalTimestamp(val) {
  if (!val) return null;
  if (val instanceof Date) {
    const pad = (n, size = 2) => String(n).padStart(size, "0");
    return `${val.getFullYear()}-${pad(val.getMonth() + 1)}-${pad(val.getDate())}T${pad(val.getHours())}:${pad(val.getMinutes())}:${pad(val.getSeconds())}.${pad(val.getMilliseconds(), 3)}`;
  }
  const str = String(val).trim().replace(" ", "T");
  return str || null;
}

function isIsoDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(cleanString(value));
}

function ensureControl360Access(context) {
  const role = cleanString(context?.role).toLowerCase();
  if (!CONTROL360_ALLOWED_ROLES.has(role)) {
    throw createHttpError(403, "Este módulo está disponible únicamente para Expedición, Admin o Jefatura de Sucursal.");
  }
}

async function ensureTables(client) {
  // Tabla principal: estado actual por camión/día
  await client.query(`
    CREATE TABLE IF NOT EXISTS control360_revisiones (
      id           BIGSERIAL PRIMARY KEY,
      sucursal_id  BIGINT NOT NULL REFERENCES sucursales(id),
      fecha_preventa DATE NOT NULL,
      camion_base  VARCHAR(30) NOT NULL,
      estado_json  JSONB NOT NULL DEFAULT '{}'::jsonb,
      observaciones_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      es_completo  BOOLEAN NOT NULL DEFAULT FALSE,
      actor_user_id BIGINT REFERENCES usuarios(id),
      save_count   INT NOT NULL DEFAULT 1,
      created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (sucursal_id, fecha_preventa, camion_base)
    )
  `);

  // Tabla historial: una fila por cada guardado anterior
  await client.query(`
    CREATE TABLE IF NOT EXISTS control360_revisiones_historial (
      id           BIGSERIAL PRIMARY KEY,
      sucursal_id  BIGINT NOT NULL,
      fecha_preventa DATE NOT NULL,
      camion_base  VARCHAR(30) NOT NULL,
      estado_json  JSONB NOT NULL DEFAULT '{}'::jsonb,
      observaciones_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      es_completo  BOOLEAN NOT NULL DEFAULT FALSE,
      actor_user_id BIGINT REFERENCES usuarios(id),
      saved_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // RLS
  for (const table of ["control360_revisiones", "control360_revisiones_historial"]) {
    await client.query(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY`);
    await client.query(`ALTER TABLE ${table} FORCE ROW LEVEL SECURITY`);
  }

  await client.query(`
    DO $$ BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'control360_revisiones'
          AND policyname = 'c360_revisiones_scope'
      ) THEN
        CREATE POLICY c360_revisiones_scope ON control360_revisiones
        FOR ALL
        USING (app_is_admin() OR sucursal_id = app_current_sucursal_id())
        WITH CHECK (app_is_admin() OR sucursal_id = app_current_sucursal_id());
      END IF;
    END $$;
  `);

  await client.query(`
    DO $$ BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'control360_revisiones_historial'
          AND policyname = 'c360_historial_scope'
      ) THEN
        CREATE POLICY c360_historial_scope ON control360_revisiones_historial
        FOR ALL
        USING (app_is_admin() OR sucursal_id = app_current_sucursal_id())
        WITH CHECK (app_is_admin() OR sucursal_id = app_current_sucursal_id());
      END IF;
    END $$;
  `);
}

async function resolveScope(client, req, rawSucursal, rawFecha) {
  const context = resolveRequestContext(req);
  ensureControl360Access(context);
  const sucursalCode = resolveEffectiveSucursalCode(context, rawSucursal, { requiredForAdmin: true });
  const fecha = cleanString(rawFecha);
  if (!isIsoDate(fecha)) throw createHttpError(400, "Fecha inválida. Usa YYYY-MM-DD");
  const sucursal = await findSucursalByCode(client, sucursalCode);
  if (!sucursal) throw createHttpError(404, "Sucursal no encontrada");
  await setDbContext(client, context, sucursal.id);
  return { context, sucursal, fecha };
}

// ── GET: revisiones guardadas para una fecha/sucursal ──
async function handleGet(req, res) {
  const url    = getUrl(req);
  const client = await getPool().connect();
  let scope    = null;
  try {
    await client.query("BEGIN");
    await ensureTables(client);
    scope = await resolveScope(
      client, req,
      url.searchParams.get("sucursal"),
      url.searchParams.get("fecha")
    );

    const result = await client.query(
      `SELECT
         r.camion_base,
         r.estado_json,
         r.observaciones_json,
         r.es_completo,
         r.save_count,
         TO_CHAR(r.updated_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS') AS updated_at_local,
         COALESCE(NULLIF(BTRIM(u.nombre), ''), NULLIF(BTRIM(u.username), ''), 'Usuario') AS actor_nombre
       FROM control360_revisiones r
       LEFT JOIN usuarios u ON u.id = r.actor_user_id
       WHERE r.sucursal_id = $1
         AND r.fecha_preventa = $2::DATE
       ORDER BY r.camion_base`,
      [scope.sucursal.id, scope.fecha]
    );

    await client.query("COMMIT");

    return sendJson(res, 200, {
      ok: true,
      revisiones: result.rows.map(row => ({
        camionBase:    cleanString(row.camion_base),
        estado:        row.estado_json || {},
        observaciones: Array.isArray(row.observaciones_json) ? row.observaciones_json : [],
        esCompleto:    row.es_completo === true,
        actorNombre:   cleanString(row.actor_nombre),
        saveCount:     Number(row.save_count) || 1,
        updatedAt:     toLocalTimestamp(row.updated_at_local),
      })),
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => null);
    logApiError({ req, context: scope?.context || null, area: "control360.get", error });
    const statusCode = Number(error?.statusCode) || 500;
    return sendJson(res, statusCode, {
      ok: false,
      error: statusCode >= 500 ? "No se pudo consultar las revisiones" : error.message,
    });
  } finally {
    client.release();
  }
}

// ── POST: guardar revisión de un camión ──
async function handlePost(req, res) {
  const body   = await readJsonBody(req).catch(() => ({}));
  const client = await getPool().connect();
  let scope    = null;
  try {
    await client.query("BEGIN");
    await ensureTables(client);
    scope = await resolveScope(client, req, body.sucursal, body.fecha);

    const camionBase    = cleanString(body.camionBase);
    if (!camionBase) throw createHttpError(400, "Falta camionBase");

    const estado        = body.estado && typeof body.estado === "object" ? body.estado : {};
    const observaciones = Array.isArray(body.observaciones) ? body.observaciones : [];
    const esCompleto    = body.esCompleto === true;

    // 1. Mover estado anterior al historial (si existe)
    const existing = await client.query(
      `SELECT estado_json, observaciones_json, es_completo, actor_user_id
       FROM control360_revisiones
       WHERE sucursal_id = $1 AND fecha_preventa = $2::DATE AND camion_base = $3`,
      [scope.sucursal.id, scope.fecha, camionBase]
    );

    if (existing.rows.length > 0) {
      const prev = existing.rows[0];
      await client.query(
        `INSERT INTO control360_revisiones_historial
           (sucursal_id, fecha_preventa, camion_base, estado_json, observaciones_json, es_completo, actor_user_id)
         VALUES ($1, $2::DATE, $3, $4::jsonb, $5::jsonb, $6, $7)`,
        [
          scope.sucursal.id, scope.fecha, camionBase,
          JSON.stringify(prev.estado_json),
          JSON.stringify(prev.observaciones_json),
          prev.es_completo,
          prev.actor_user_id,
        ]
      );
    }

    // 2. Upsert estado nuevo
    const result = await client.query(
      `INSERT INTO control360_revisiones
         (sucursal_id, fecha_preventa, camion_base, estado_json, observaciones_json, es_completo, actor_user_id, save_count)
       VALUES ($1, $2::DATE, $3, $4::jsonb, $5::jsonb, $6, $7, 1)
       ON CONFLICT (sucursal_id, fecha_preventa, camion_base)
       DO UPDATE SET
         estado_json        = EXCLUDED.estado_json,
         observaciones_json = EXCLUDED.observaciones_json,
         es_completo        = EXCLUDED.es_completo,
         actor_user_id      = EXCLUDED.actor_user_id,
         save_count         = control360_revisiones.save_count + 1,
         updated_at         = CURRENT_TIMESTAMP
       RETURNING
         camion_base,
         es_completo,
         save_count,
         TO_CHAR(updated_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS') AS updated_at_local`,
      [
        scope.sucursal.id, scope.fecha, camionBase,
        JSON.stringify(estado),
        JSON.stringify(observaciones),
        esCompleto,
        scope.context.userId,
      ]
    );

    // Resolver nombre del actor para la respuesta
    const actorRow = await client.query(
      `SELECT COALESCE(NULLIF(BTRIM(nombre), ''), NULLIF(BTRIM(username), ''), 'Usuario') AS nombre
       FROM usuarios WHERE id = $1`,
      [scope.context.userId]
    );

    await client.query("COMMIT");

    const row = result.rows[0];
    return sendJson(res, 200, {
      ok:          true,
      camionBase:  cleanString(row.camion_base),
      esCompleto:  row.es_completo === true,
      actorNombre: cleanString(actorRow.rows[0]?.nombre || "Usuario"),
      saveCount:   Number(row.save_count) || 1,
      updatedAt:   toLocalTimestamp(row.updated_at_local),
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => null);
    logApiError({ req, context: scope?.context || null, area: "control360.post", error });
    const statusCode = Number(error?.statusCode) || 500;
    return sendJson(res, statusCode, {
      ok: false,
      error: statusCode >= 500 ? "No se pudo guardar la revisión" : error.message,
    });
  } finally {
    client.release();
  }
}

// ── DELETE: borrar revisión de un camión ──
async function handleDelete(req, res) {
  const body   = await readJsonBody(req).catch(() => ({}));
  const client = await getPool().connect();
  let scope    = null;
  try {
    await client.query("BEGIN");
    await ensureTables(client);
    scope = await resolveScope(client, req, body.sucursal, body.fecha);

    const camionBase = cleanString(body.camionBase);
    if (!camionBase) throw createHttpError(400, "Falta camionBase");

    // Mover revisión actual al historial antes de borrar
    const existing = await client.query(
      `SELECT estado_json, observaciones_json, es_completo, actor_user_id
       FROM control360_revisiones
       WHERE sucursal_id = $1 AND fecha_preventa = $2::DATE AND camion_base = $3`,
      [scope.sucursal.id, scope.fecha, camionBase]
    );

    if (existing.rows.length > 0) {
      const prev = existing.rows[0];
      await client.query(
        `INSERT INTO control360_revisiones_historial
           (sucursal_id, fecha_preventa, camion_base, estado_json, observaciones_json, es_completo, actor_user_id)
         VALUES ($1, $2::DATE, $3, $4::jsonb, $5::jsonb, $6, $7)`,
        [
          scope.sucursal.id, scope.fecha, camionBase,
          JSON.stringify(prev.estado_json),
          JSON.stringify(prev.observaciones_json),
          prev.es_completo,
          prev.actor_user_id,
        ]
      );
    }

    await client.query(
      `DELETE FROM control360_revisiones
       WHERE sucursal_id = $1 AND fecha_preventa = $2::DATE AND camion_base = $3`,
      [scope.sucursal.id, scope.fecha, camionBase]
    );

    await client.query("COMMIT");
    return sendJson(res, 200, { ok: true, camionBase });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => null);
    logApiError({ req, context: scope?.context || null, area: "control360.delete", error });
    const statusCode = Number(error?.statusCode) || 500;
    return sendJson(res, statusCode, {
      ok: false,
      error: statusCode >= 500 ? "No se pudo eliminar la revisión" : error.message,
    });
  } finally {
    client.release();
  }
}

module.exports = async function control360Handler(req, res) {
  if (req.method === "GET")    return handleGet(req, res);
  if (req.method === "POST")   return handlePost(req, res);
  if (req.method === "DELETE") return handleDelete(req, res);
  return methodNotAllowed(res, ["GET", "POST", "DELETE"]);
};
