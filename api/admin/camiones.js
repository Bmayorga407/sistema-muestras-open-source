const { getPool } = require("../_lib/db");
const { methodNotAllowed, readJsonBody, sendJson } = require("../_lib/http");
const { logApiError } = require("../_lib/logger");
const {
  cleanString,
  createHttpError,
  resolveEffectiveSucursalCode,
  normalizeRoleCode,
  resolveRequestContext,
  setDbContext,
} = require("../_lib/security");

function requireManager(context) {
  const role = normalizeRoleCode(context?.role);
  if (role !== "admin" && role !== "jefe") {
    throw createHttpError(403, "Solo admin o jefe sucursal pueden gestionar camiones");
  }
}

async function ensureCamionesColumns(client) {
  await client.query(`
    ALTER TABLE camiones
      ADD COLUMN IF NOT EXISTS tipo_camion VARCHAR(20) NOT NULL DEFAULT 'normal',
      ADD COLUMN IF NOT EXISTS origen_sucursal_id BIGINT REFERENCES sucursales(id)
  `);
  await client.query(`
    ALTER TABLE camiones
      ADD COLUMN IF NOT EXISTS capacidad_pallets INTEGER
  `);
  await client.query(`
    ALTER TABLE camiones
      DROP CONSTRAINT IF EXISTS camiones_sucursal_id_numero_camion_key
  `);
  await client.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_camiones_destino_numero_tipo
      ON camiones(sucursal_id, numero_camion, tipo_camion)
  `);
  await client.query(`
    DO $$
    DECLARE
      constraint_def TEXT;
    BEGIN
      SELECT pg_get_constraintdef(oid)
      INTO constraint_def
      FROM pg_constraint
      WHERE conrelid = 'camiones'::regclass
        AND conname IN ('camiones_tipo_camion_chk', 'camiones_tipo_camion_check')
      ORDER BY CASE WHEN conname = 'camiones_tipo_camion_chk' THEN 0 ELSE 1 END
      LIMIT 1;

      IF constraint_def IS NULL OR POSITION('especial' IN constraint_def) = 0 THEN
        ALTER TABLE camiones
          DROP CONSTRAINT IF EXISTS camiones_tipo_camion_chk;
        ALTER TABLE camiones
          DROP CONSTRAINT IF EXISTS camiones_tipo_camion_check;
        ALTER TABLE camiones
          ADD CONSTRAINT camiones_tipo_camion_chk
          CHECK (tipo_camion IN ('normal', 'cross_docking', 'especial'));
      END IF;
    END
    $$;
  `);
  await client.query(`
    DO $$
    DECLARE
      constraint_def TEXT;
    BEGIN
      SELECT pg_get_constraintdef(oid)
      INTO constraint_def
      FROM pg_constraint
      WHERE conrelid = 'camiones'::regclass
        AND conname = 'camiones_cross_docking_chk'
      LIMIT 1;

      IF constraint_def IS NULL OR POSITION('especial' IN constraint_def) = 0 THEN
        ALTER TABLE camiones
          DROP CONSTRAINT IF EXISTS camiones_cross_docking_chk;
        ALTER TABLE camiones
          ADD CONSTRAINT camiones_cross_docking_chk
          CHECK (
            (tipo_camion = 'cross_docking' AND origen_sucursal_id IS NOT NULL) OR
            (tipo_camion IN ('normal', 'especial') AND origen_sucursal_id IS NULL)
          );
      END IF;
    END
    $$;
  `);
}

function normalizeTipoCamion(value) {
  const tipo = cleanString(value).toLowerCase();
  if (tipo === "cross_docking") {
    return "cross_docking";
  }
  if (tipo === "especial") {
    return "especial";
  }
  return "normal";
}

function normalizeNumeroCamion(value) {
  const numero = cleanString(value);
  if (!numero) {
    throw createHttpError(400, "Número de camión obligatorio");
  }
  if (numero.length > 50) {
    throw createHttpError(400, "Número de camión demasiado largo");
  }
  return numero;
}

async function findSucursal(client, codigoRaw, label = "Sucursal") {
  const codigo = cleanString(codigoRaw).toUpperCase();
  if (!codigo) {
    throw createHttpError(400, `${label} obligatoria`);
  }
  const found = await client.query(
    `SELECT id, codigo, nombre
       FROM sucursales
      WHERE codigo = $1
      LIMIT 1`,
    [codigo]
  );
  if (!found.rows.length) {
    throw createHttpError(404, `${label} no encontrada`);
  }
  return found.rows[0];
}

async function setScopedDbContext(client, context) {
  if (context.isAdmin) {
    await setDbContext(client, context);
    return null;
  }
  const ownSucursal = await findSucursal(client, context.sucursalCode, "Sucursal de sesión");
  await setDbContext(client, context, Number(ownSucursal.id));
  return ownSucursal;
}

async function listPayload(client, context) {
  await ensureCamionesColumns(client);
  const sucursalesResult = await client.query(
    `SELECT codigo, nombre
       FROM sucursales
      WHERE activa = TRUE
      ORDER BY codigo`
  );
  const camionesResult = context.isAdmin
    ? await client.query(
        `SELECT
           c.id,
           c.numero_camion,
           c.tipo_camion,
           c.sucursal_id,
           c.capacidad_pallets,
           sd.codigo AS sucursal_destino_codigo,
           sd.nombre AS sucursal_destino_nombre,
           so.codigo AS sucursal_origen_codigo
         FROM camiones c
         JOIN sucursales sd ON sd.id = c.sucursal_id
         LEFT JOIN sucursales so ON so.id = c.origen_sucursal_id
         WHERE c.activo = TRUE
         ORDER BY sd.codigo, c.tipo_camion, c.numero_camion`
      )
    : await client.query(
        `SELECT
           c.id,
           c.numero_camion,
           c.tipo_camion,
           c.sucursal_id,
           c.capacidad_pallets,
           sd.codigo AS sucursal_destino_codigo,
           sd.nombre AS sucursal_destino_nombre,
           so.codigo AS sucursal_origen_codigo
         FROM camiones c
         JOIN sucursales sd ON sd.id = c.sucursal_id
         LEFT JOIN sucursales so ON so.id = c.origen_sucursal_id
         WHERE c.activo = TRUE
           AND sd.codigo = $1
         ORDER BY sd.codigo, c.tipo_camion, c.numero_camion`,
        [context.sucursalCode]
      );

  return {
    ok: true,
    sucursales: sucursalesResult.rows.map((row) => ({
      codigo: row.codigo,
      nombre: row.nombre,
    })),
    camiones: camionesResult.rows.map((row) => ({
      id: Number(row.id),
      numeroCamion: row.numero_camion,
      tipoCamion: normalizeTipoCamion(row.tipo_camion),
      sucursalDestino: row.sucursal_destino_codigo,
      sucursalDestinoNombre: row.sucursal_destino_nombre,
      sucursalOrigen: row.sucursal_origen_codigo || "",
      capacidadPallets: row.capacidad_pallets !== null && row.capacidad_pallets !== undefined
        ? Number(row.capacidad_pallets)
        : null,
    })),
  };
}

async function handleGet(context, res, req) {
  const client = await getPool().connect();
  try {
    await setScopedDbContext(client, context);
    return sendJson(res, 200, await listPayload(client, context));
  } catch (error) {
    logApiError({ req, context, area: "admin.camiones.get", error });
    return sendJson(res, Number(error?.statusCode) || 500, {
      ok: false,
      error: error.message || "No se pudo cargar camiones",
    });
  } finally {
    client.release();
  }
}

function parseCapacidadPallets(value) {
  if (value === undefined || value === null || value === "") return null;
  const n = Number.parseInt(String(value), 10);
  return (Number.isFinite(n) && n > 0) ? n : null;
}

async function handlePost(context, req, res) {
  const body = await readJsonBody(req).catch(() => ({}));
  const tipoCamion = normalizeTipoCamion(body.tipoCamion);
  const numeroCamion = normalizeNumeroCamion(body.numeroCamion);
  const capacidadPallets = parseCapacidadPallets(body.capacidadPallets);

  const client = await getPool().connect();
  try {
    await setScopedDbContext(client, context);
    await ensureCamionesColumns(client);
    const destinoCode = resolveEffectiveSucursalCode(context, body.sucursalDestino, { requiredForAdmin: true });
    const sucursalDestino = await findSucursal(client, destinoCode, "Sucursal destino");
    let sucursalOrigen = null;
    if (tipoCamion === "cross_docking") {
      sucursalOrigen = await findSucursal(client, body.sucursalOrigen, "Sucursal origen");
      if (sucursalOrigen.codigo === sucursalDestino.codigo) {
        throw createHttpError(400, "La sucursal origen debe ser distinta a la destino");
      }
    }

    const existing = await client.query(
      `SELECT id
         FROM camiones
        WHERE sucursal_id = $1
          AND numero_camion = $2
          AND tipo_camion = $3
        LIMIT 1`,
      [Number(sucursalDestino.id), numeroCamion, tipoCamion]
    );

    if (existing.rows.length) {
      await client.query(
        `UPDATE camiones
            SET origen_sucursal_id = $1,
                capacidad_pallets  = $2,
                activo = TRUE,
                updated_at = CURRENT_TIMESTAMP
          WHERE id = $3`,
        [sucursalOrigen ? Number(sucursalOrigen.id) : null, capacidadPallets, Number(existing.rows[0].id)]
      );
    } else {
      await client.query(
        `INSERT INTO camiones (
           sucursal_id,
           numero_camion,
           tipo_camion,
           origen_sucursal_id,
           capacidad_pallets,
           activo
         )
         VALUES ($1, $2, $3, $4, $5, TRUE)`,
        [
          Number(sucursalDestino.id),
          numeroCamion,
          tipoCamion,
          sucursalOrigen ? Number(sucursalOrigen.id) : null,
          capacidadPallets,
        ]
      );
    }

    return sendJson(res, 200, {
      ok: true,
      message: "Camión guardado correctamente",
    });
  } catch (error) {
    logApiError({ req, context, area: "admin.camiones.post", error });
    return sendJson(res, Number(error?.statusCode) || 500, {
      ok: false,
      error: error.message || "No se pudo guardar camión",
    });
  } finally {
    client.release();
  }
}

async function handleDelete(context, req, res) {
  const body = await readJsonBody(req).catch(() => ({}));
  const camionId = Number.parseInt(String(body.id), 10);

  const client = await getPool().connect();
  try {
    await setScopedDbContext(client, context);
    await ensureCamionesColumns(client);
    if (!Number.isInteger(camionId) || camionId <= 0) {
      throw createHttpError(400, "Camión inválido");
    }

    const result = await client.query(
      `UPDATE camiones
          SET activo = FALSE,
              updated_at = CURRENT_TIMESTAMP
        WHERE id = $1
          AND activo = TRUE`,
      [camionId]
    );

    if (!result.rowCount) {
      throw createHttpError(404, "Camión no encontrado");
    }

    return sendJson(res, 200, {
      ok: true,
      message: "Camión eliminado correctamente",
    });
  } catch (error) {
    logApiError({ req, context, area: "admin.camiones.delete", error });
    return sendJson(res, Number(error?.statusCode) || 500, {
      ok: false,
      error: error.message || "No se pudo eliminar camión",
    });
  } finally {
    client.release();
  }
}

async function handlePut(context, req, res) {
  const body = await readJsonBody(req).catch(() => ({}));
  const camionId = Number.parseInt(String(body.id), 10);
  const tipoCamion = normalizeTipoCamion(body.tipoCamion);
  const numeroCamion = normalizeNumeroCamion(body.numeroCamion);
  const capacidadPallets = parseCapacidadPallets(body.capacidadPallets);

  const client = await getPool().connect();
  try {
    await setScopedDbContext(client, context);
    await ensureCamionesColumns(client);

    if (!Number.isInteger(camionId) || camionId <= 0) {
      throw createHttpError(400, "Camión inválido");
    }

    const current = await client.query(
      `SELECT id, sucursal_id
         FROM camiones
        WHERE id = $1
          AND activo = TRUE
        LIMIT 1`,
      [camionId]
    );

    if (!current.rows.length) {
      throw createHttpError(404, "Camión no encontrado");
    }

    const destinoCode = resolveEffectiveSucursalCode(context, body.sucursalDestino, { requiredForAdmin: true });
    const sucursalDestino = await findSucursal(client, destinoCode, "Sucursal destino");
    let sucursalOrigen = null;
    if (tipoCamion === "cross_docking") {
      sucursalOrigen = await findSucursal(client, body.sucursalOrigen, "Sucursal origen");
      if (sucursalOrigen.codigo === sucursalDestino.codigo) {
        throw createHttpError(400, "La sucursal origen debe ser distinta a la destino");
      }
    }

    const duplicate = await client.query(
      `SELECT id
         FROM camiones
        WHERE sucursal_id = $1
          AND numero_camion = $2
          AND tipo_camion = $3
          AND id <> $4
          AND activo = TRUE
        LIMIT 1`,
      [Number(sucursalDestino.id), numeroCamion, tipoCamion, camionId]
    );

    if (duplicate.rows.length) {
      throw createHttpError(400, "Ya existe un camión con ese número, sucursal y tipo");
    }

    await client.query(
      `UPDATE camiones
          SET sucursal_id       = $2,
              numero_camion     = $3,
              tipo_camion       = $4,
              origen_sucursal_id = $5,
              capacidad_pallets = $6,
              activo = TRUE,
              updated_at = CURRENT_TIMESTAMP
        WHERE id = $1`,
      [
        camionId,
        Number(sucursalDestino.id),
        numeroCamion,
        tipoCamion,
        sucursalOrigen ? Number(sucursalOrigen.id) : null,
        capacidadPallets,
      ]
    );

    return sendJson(res, 200, {
      ok: true,
      message: "Camión actualizado correctamente",
    });
  } catch (error) {
    logApiError({ req, context, area: "admin.camiones.put", error });
    return sendJson(res, Number(error?.statusCode) || 500, {
      ok: false,
      error: error.message || "No se pudo actualizar camión",
    });
  } finally {
    client.release();
  }
}

module.exports = async function handler(req, res) {
  let context = null;
  try {
    context = resolveRequestContext(req);
    requireManager(context);
  } catch (error) {
    return sendJson(res, Number(error?.statusCode) || 401, {
      ok: false,
      error: error.message || "No autorizado",
    });
  }

  if (req.method === "GET") {
    return handleGet(context, res, req);
  }
  if (req.method === "POST") {
    return handlePost(context, req, res);
  }
  if (req.method === "DELETE") {
    return handleDelete(context, req, res);
  }
  if (req.method === "PUT") {
    return handlePut(context, req, res);
  }
  return methodNotAllowed(res, ["GET", "POST", "PUT", "DELETE"]);
};
