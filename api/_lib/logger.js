function safeString(value, fallback = "") {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function getPath(req) {
  const raw = safeString(req?.url, "/");
  return raw.split("?")[0] || "/";
}

function logApiError({ req, context, area, error, extra = {} }) {
  const statusCode = Number(error?.statusCode) || 500;
  const payload = {
    level: "error",
    area: safeString(area, "api"),
    path: getPath(req),
    method: safeString(req?.method, "UNKNOWN"),
    userId: Number(context?.userId) || null,
    username: safeString(context?.userUsername, ""),
    role: safeString(context?.role, ""),
    sucursal: safeString(context?.sucursalCode, ""),
    statusCode,
    error: safeString(error?.message, "Error no controlado"),
    ...extra,
  };
  console.error(JSON.stringify(payload));
}

module.exports = {
  logApiError,
};
