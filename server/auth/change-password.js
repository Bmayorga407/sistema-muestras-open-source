const { getPool } = require("../../api/_lib/db");
const { methodNotAllowed, readJsonBody, sendJson } = require("../../api/_lib/http");
const { parseAuthHeader, verifySessionToken } = require("../../api/_lib/auth");
const { ensureUserAuthColumns } = require("../../api/_lib/user-auth");

function cleanString(value) {
  return String(value || "").trim();
}

async function handlePost(req, res) {
  const token = parseAuthHeader(req.headers.authorization);
  if (!token) {
    return sendJson(res, 401, { ok: false, error: "Sesión no iniciada" });
  }

  let session = null;
  try {
    session = verifySessionToken(token);
  } catch (error) {
    return sendJson(res, Number(error?.statusCode) || 401, {
      ok: false,
      error: error.message || "Sesión inválida",
    });
  }

  const body = await readJsonBody(req).catch(() => ({}));
  const currentPassword = cleanString(body.currentPassword);
  const newPassword = cleanString(body.newPassword);

  if (!currentPassword) {
    return sendJson(res, 400, { ok: false, error: "Debes ingresar tu contraseña actual" });
  }

  if (newPassword.length < 8) {
    return sendJson(res, 400, { ok: false, error: "La nueva contraseña debe tener al menos 8 caracteres" });
  }

  const client = await getPool().connect();
  try {
    await ensureUserAuthColumns(client);
    const current = await client.query(
      `SELECT id
         FROM usuarios
        WHERE id = $1
          AND activo = TRUE
          AND password_hash = crypt($2, password_hash)
        LIMIT 1`,
      [Number(session.userId), currentPassword]
    );

    if (!current.rows.length) {
      return sendJson(res, 401, { ok: false, error: "La contraseña actual no coincide" });
    }

    await client.query(
      `UPDATE usuarios
          SET password_hash = crypt($2, gen_salt('bf')),
              must_change_password = FALSE,
              failed_login_attempts = 0,
              locked_at = NULL,
              updated_at = CURRENT_TIMESTAMP
        WHERE id = $1`,
      [Number(session.userId), newPassword]
    );

    return sendJson(res, 200, {
      ok: true,
      message: "Contraseña actualizada correctamente",
    });
  } catch (error) {
    return sendJson(res, 500, {
      ok: false,
      error: "No se pudo cambiar la contraseña",
      detail: error.message,
    });
  } finally {
    client.release();
  }
}

module.exports = async function changePasswordHandler(req, res) {
  if (req.method === "POST") {
    return handlePost(req, res);
  }
  return methodNotAllowed(res, ["POST"]);
};
