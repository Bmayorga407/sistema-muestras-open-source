const { getPool } = require("./_lib/db");
const { getUrl, methodNotAllowed, sendJson } = require("./_lib/http");
const {
  cleanString,
  createHttpError,
  findSucursalByCode,
  resolveEffectiveSucursalCode,
  resolveRequestContext,
  setDbContext,
} = require("./_lib/security");

const ALLOWED_ROLES = new Set(["expedicion", "jefe", "admin"]);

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

function ensureAccess(context) {
  if (!ALLOWED_ROLES.has(context.role)) {
    throw createHttpError(403, "Tu rol no tiene acceso a camiones");
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    return methodNotAllowed(res, ["GET"]);
  }

  let context = null;
  let sucursalCode = null;
  try {
    context = resolveRequestContext(req);
    ensureAccess(context);
    const url = getUrl(req);
    sucursalCode = resolveEffectiveSucursalCode(context, url.searchParams.get("sucursal"), { requiredForAdmin: true });
  } catch (error) {
    return sendJson(res, Number(error?.statusCode) || 401, {
      ok: false,
      error: error.message || "No autorizado",
    });
  }

  const client = await getPool().connect();
  try {
    const sucursal = await findSucursalByCode(client, sucursalCode);
    if (!sucursal) {
      throw createHttpError(404, "Sucursal no encontrada");
    }
    await setDbContext(client, context, Number(sucursal.id));
    await ensureCamionesColumns(client);

    const result = await client.query(
      `SELECT
         c.numero_camion,
         c.tipo_camion,
         c.capacidad_pallets,
         so.codigo AS origen_sucursal_codigo
       FROM camiones c
       LEFT JOIN sucursales so ON so.id = c.origen_sucursal_id
       WHERE c.sucursal_id = $1
         AND c.activo = TRUE
       ORDER BY c.numero_camion ASC`,
      [Number(sucursal.id)]
    );

    const normal = [];
    const especial = [];
    const crossDocking = [];
    result.rows.forEach((row) => {
      const numero = cleanString(row.numero_camion);
      if (!numero) {
        return;
      }
      const tipo = cleanString(row.tipo_camion).toLowerCase() || "normal";
      const capacidadPallets = row.capacidad_pallets !== null && row.capacidad_pallets !== undefined
        ? Number(row.capacidad_pallets)
        : null;
      if (tipo === "cross_docking") {
        crossDocking.push({
          numeroCamion: numero,
          origenSucursal: cleanString(row.origen_sucursal_codigo).toUpperCase(),
          capacidadPallets,
        });
      } else {
        const camion = {
          numeroCamion: numero,
          tipoCamion: tipo === "especial" ? "especial" : "normal",
          capacidadPallets,
        };
        normal.push(camion);
        if (tipo === "especial") {
          especial.push(camion);
        }
      }
    });

    return sendJson(res, 200, {
      ok: true,
      sucursal: {
        codigo: sucursal.codigo,
        nombre: sucursal.nombre,
      },
      camiones: {
        normal,
        especial,
        crossDocking,
      },
    });
  } catch (error) {
    return sendJson(res, Number(error?.statusCode) || 500, {
      ok: false,
      error: error.message || "No se pudo cargar camiones",
    });
  } finally {
    client.release();
  }
};
