const { getUrl, methodNotAllowed, sendJson } = require("./_lib/http");

const handlers = {
  login: require("../server/auth/login"),
  me: require("../server/auth/me"),
  users: require("../server/auth/users"),
  "change-password": require("../server/auth/change-password"),
};

module.exports = async function authRouter(req, res) {
  const url = getUrl(req);
  const action = String(url.searchParams.get("action") || "").trim();
  const handler = handlers[action];

  if (!handler) {
    return sendJson(res, 404, {
      ok: false,
      error: "Ruta de autenticación no encontrada",
    });
  }

  if (req.method === "OPTIONS") {
    return methodNotAllowed(res, ["GET", "POST", "PUT", "PATCH", "DELETE"]);
  }

  return handler(req, res);
};
