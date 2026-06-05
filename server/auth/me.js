const { getPool } = require("../../api/_lib/db");
const { methodNotAllowed, sendJson } = require("../../api/_lib/http");
const { createSessionToken, parseAuthHeader, verifySessionToken } = require("../../api/_lib/auth");
const { normalizeRoleCode } = require("../../api/_lib/security");
const { ensureUserAuthColumns } = require("../../api/_lib/user-auth");

async function handleGet(req, res) {
  const token = parseAuthHeader(req.headers.authorization);
  if (!token) {
    return sendJson(res, 401, { ok: false, error: "Sesión no iniciada" });
  }

  let tokenSession = null;
  try {
    tokenSession = verifySessionToken(token);
  } catch (error) {
    return sendJson(res, Number(error?.statusCode) || 401, {
      ok: false,
      error: error.message || "Sesión inválida",
    });
  }

  const client = await getPool().connect();
  try {
    await ensureUserAuthColumns(client);
    const lookup = await client.query(
      `SELECT
         u.id,
         u.nombre,
         u.username,
         u.rol_codigo,
         u.activo,
         u.must_change_password,
         s.codigo AS sucursal_codigo,
         s.nombre AS sucursal_nombre
       FROM usuarios u
       LEFT JOIN sucursales s ON s.id = u.sucursal_id
       WHERE u.id = $1
       LIMIT 1`,
      [Number(tokenSession.userId)]
    );

    if (!lookup.rows.length || lookup.rows[0].activo !== true) {
      return sendJson(res, 401, {
        ok: false,
        error: "Usuario no disponible",
      });
    }

    const row = lookup.rows[0];
    const session = {
      userId: Number(row.id),
      nombre: row.nombre,
      username: row.username || "",
      rol: normalizeRoleCode(row.rol_codigo),
      sucursal: row.sucursal_codigo || "",
      sucursalNombre: row.sucursal_nombre || "Global",
      isAdmin: normalizeRoleCode(row.rol_codigo) === "admin",
      mustChangePassword: row.must_change_password === true,
    };

    return sendJson(res, 200, {
      ok: true,
      token: createSessionToken(session),
      session,
    });
  } catch (error) {
    return sendJson(res, 500, {
      ok: false,
      error: "No se pudo validar sesión",
      detail: error.message,
    });
  } finally {
    client.release();
  }
}

module.exports = async function meHandler(req, res) {
  if (req.method === "GET") {
    return handleGet(req, res);
  }
  return methodNotAllowed(res, ["GET"]);
};
