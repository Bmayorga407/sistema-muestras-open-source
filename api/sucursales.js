const { getPool } = require("./_lib/db");
const { getUrl, methodNotAllowed, sendJson } = require("./_lib/http");
const {
  cleanString,
  createHttpError,
  findSucursalByCode,
  normalizeRoleCode,
  resolveEffectiveSucursalCode,
  resolveRequestContext,
  setDbContext,
} = require("./_lib/security");

const ALLOWED_ROLES = new Set(["expedicion", "jefe", "jefe_sucursal", "admin", "guest"]);

function ensureAccess(context) {
  const role = normalizeRoleCode(context?.role);
  if (!ALLOWED_ROLES.has(role)) {
    throw createHttpError(403, "Tu rol no tiene acceso a sucursales");
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    return methodNotAllowed(res, ["GET"]);
  }

  let context = null;
  try {
    context = resolveRequestContext(req);
    ensureAccess(context);
  } catch (error) {
    return sendJson(res, Number(error?.statusCode) || 401, {
      ok: false,
      error: error.message || "No autorizado",
    });
  }

  const client = await getPool().connect();
  try {
    const url = getUrl(req);
    const includePickings = cleanString(url.searchParams.get("include")).toLowerCase() === "pickings";
    const requestedSucursal = cleanString(url.searchParams.get("sucursal")).toUpperCase();

    if (context.role === "guest") {
      const result = await client.query(
        `SELECT codigo, nombre, ciudad, region
           FROM sucursales
          WHERE activa = TRUE
          ORDER BY codigo`
      );
      return sendJson(res, 200, {
        ok: true,
        sucursales: result.rows.map((row) => ({
          codigo: row.codigo,
          nombre: row.nombre,
          ciudad: row.ciudad || "",
          region: row.region || "",
        })),
        ...(includePickings ? { pickings: [] } : {}),
      });
    }

    let sucursalIdForScope = null;
    if (!context.isAdmin) {
      const resolved = await findSucursalByCode(client, context.sucursalCode);
      if (!resolved) {
        throw createHttpError(404, "Sucursal no encontrada");
      }
      sucursalIdForScope = Number(resolved.id);
    }
    await setDbContext(client, context, sucursalIdForScope);

    const result = await client.query(
      `SELECT codigo, nombre, ciudad, region
         FROM sucursales
        WHERE activa = TRUE
          AND ($1::BOOLEAN = TRUE OR codigo = $2)
        ORDER BY codigo`,
      [context.isAdmin === true, context.sucursalCode || ""]
    );

    if (includePickings) {
      const effectiveSucursal = resolveEffectiveSucursalCode(context, requestedSucursal, { requiredForAdmin: false });
      const pickingsResult = await client.query(
        `SELECT
           p.id,
           p.nombre,
           s.codigo AS sucursal_codigo
         FROM pickings p
         JOIN sucursales s ON s.id = p.sucursal_id
         WHERE p.activo = TRUE
           AND s.activa = TRUE
           AND ($1::TEXT IS NULL OR s.codigo = $1)
           AND ($2::BOOLEAN = TRUE OR s.codigo = $3)
         ORDER BY s.codigo, p.nombre`,
        [effectiveSucursal || null, context.isAdmin === true, context.sucursalCode || ""]
      );
      return sendJson(res, 200, {
        ok: true,
        sucursales: result.rows.map((row) => ({
          codigo: row.codigo,
          nombre: row.nombre,
          ciudad: row.ciudad || "",
          region: row.region || "",
        })),
        pickings: pickingsResult.rows.map((row) => ({
          id: Number(row.id),
          sucursalCodigo: row.sucursal_codigo,
          nombre: row.nombre,
        })),
      });
    }

    return sendJson(res, 200, {
      ok: true,
      sucursales: result.rows.map((row) => ({
        codigo: row.codigo,
        nombre: row.nombre,
        ciudad: row.ciudad || "",
        region: row.region || "",
      })),
    });
  } catch (error) {
    return sendJson(res, Number(error?.statusCode) || 500, {
      ok: false,
      error: error.message || "No se pudo cargar sucursales",
    });
  } finally {
    client.release();
  }
};
