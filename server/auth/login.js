const { getPool } = require("../../api/_lib/db");
const { methodNotAllowed, readJsonBody, sendJson } = require("../../api/_lib/http");
const { createSessionToken } = require("../../api/_lib/auth");
const { normalizeRoleCode } = require("../../api/_lib/security");
const { ensureUserAuthColumns } = require("../../api/_lib/user-auth");

const LOGIN_MAX_ATTEMPTS = 5;

function cleanString(value) {
  return String(value || "").trim();
}

async function handlePost(req, res) {
  const body = await readJsonBody(req).catch(() => ({}));
  const username = cleanString(body.username).toLowerCase();
  const password = cleanString(body.password);

  if (!username || !password) {
    return sendJson(res, 400, {
      ok: false,
      error: "Usuario y clave son obligatorios",
    });
  }

  const client = await getPool().connect();
  try {
    await ensureUserAuthColumns(client);
    const found = await client.query(
      `SELECT
         u.id,
         u.nombre,
         u.username,
         u.rol_codigo,
         u.password_hash,
         u.failed_login_attempts,
         u.locked_at,
         u.must_change_password,
         u.activo,
         s.codigo AS sucursal_codigo,
         s.nombre AS sucursal_nombre
       FROM usuarios u
       LEFT JOIN sucursales s ON s.id = u.sucursal_id
       WHERE LOWER(u.username) = $1
       LIMIT 1`,
      [username]
    );

    if (!found.rows.length) {
      return sendJson(res, 401, {
        ok: false,
        error: "Usuario o clave incorrectos",
      });
    }

    const row = found.rows[0];
    if (row.activo !== true) {
      return sendJson(res, 401, {
        ok: false,
        error: "Usuario o clave incorrectos",
      });
    }

    if (row.locked_at) {
      return sendJson(res, 423, {
        ok: false,
        error: "Usuario bloqueado tras 5 intentos fallidos. Solicita desbloqueo al admin.",
      });
    }

    const passwordCheck = await client.query(
      `SELECT crypt($2, $1) = $1 AS ok`,
      [row.password_hash, password]
    );

    const passwordOk = passwordCheck.rows[0]?.ok === true;
    if (!passwordOk) {
      const nextAttempts = Number(row.failed_login_attempts || 0) + 1;
      const shouldLock = nextAttempts >= LOGIN_MAX_ATTEMPTS;

      await client.query(
        `UPDATE usuarios
            SET failed_login_attempts = $2,
                locked_at = CASE WHEN $3 THEN CURRENT_TIMESTAMP ELSE locked_at END,
                updated_at = CURRENT_TIMESTAMP
          WHERE id = $1`,
        [Number(row.id), nextAttempts, shouldLock]
      );

      return sendJson(res, shouldLock ? 423 : 401, {
        ok: false,
        error: shouldLock
          ? "Usuario bloqueado tras 5 intentos fallidos. Solicita desbloqueo al admin."
          : `Usuario o clave incorrectos. Te quedan ${LOGIN_MAX_ATTEMPTS - nextAttempts} intento(s).`,
      });
    }

    await client.query(
      `UPDATE usuarios
          SET failed_login_attempts = 0,
              locked_at = NULL,
              updated_at = CURRENT_TIMESTAMP
        WHERE id = $1`,
      [Number(row.id)]
    );

    const session = {
      userId: Number(row.id),
      nombre: row.nombre,
      username: row.username,
      rol: normalizeRoleCode(row.rol_codigo),
      sucursal: row.sucursal_codigo || "",
      sucursalNombre: row.sucursal_nombre || "Global",
      isAdmin: normalizeRoleCode(row.rol_codigo) === "admin",
      mustChangePassword: row.must_change_password === true,
    };

    const token = createSessionToken(session);

    return sendJson(res, 200, {
      ok: true,
      token,
      session,
    });
  } catch (error) {
    const missingCredentialsColumns = error?.code === "42703";
    return sendJson(res, 500, {
      ok: false,
      error: missingCredentialsColumns
        ? "Falta ejecutar la migración de usuarios (username/password_hash)"
        : "No se pudo iniciar sesión",
      detail: error.message,
    });
  } finally {
    client.release();
  }
}

module.exports = async function loginHandler(req, res) {
  if (req.method === "POST") {
    return handlePost(req, res);
  }
  return methodNotAllowed(res, ["POST"]);
};
