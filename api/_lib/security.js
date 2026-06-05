const { parseAuthHeader, verifySessionToken } = require("./auth");
const LEGACY_ROLE_MAP = {
  expedicionario: "expedicion",
  supervisor: "expedicion",
};
const ALLOWED_ROLES = new Set(["expedicion", "jefe", "jefe_sucursal", "admin", "guest"]);
const DASHBOARD_ROLES = new Set(["expedicion", "jefe", "jefe_sucursal", "admin", "guest"]);
const DASHBOARD_MUTATION_ROLES = new Set(["expedicion", "jefe", "jefe_sucursal", "admin"]);
const REPORTES_ROLES = new Set(["admin"]);

function cleanString(value) {
  return String(value || "").trim();
}

function normalizeRoleCode(value) {
  const raw = cleanString(value).toLowerCase();
  return LEGACY_ROLE_MAP[raw] || raw;
}

function createHttpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function resolveRequestContext(req) {
  const headerRole = normalizeRoleCode(req.headers["x-app-role"]);
  const headerSucursal = cleanString(req.headers["x-app-sucursal"]).toUpperCase();
  const bearerToken = parseAuthHeader(req.headers.authorization);
  const envRole = normalizeRoleCode(process.env.APP_ROLE);
  const envSucursal = cleanString(process.env.APP_SUCURSAL).toUpperCase();

  if (bearerToken) {
    let tokenSession = null;
    try {
      tokenSession = verifySessionToken(bearerToken);
    } catch (error) {
      throw createHttpError(401, error.message || "Token inválido");
    }

    const role = normalizeRoleCode(tokenSession.role);
    const isAdmin = role === "admin";
    const tokenSucursal = cleanString(tokenSession.sucursalCode).toUpperCase();
    const sucursalCode = isAdmin ? (headerSucursal || tokenSucursal || null) : tokenSucursal;

    if (!ALLOWED_ROLES.has(role)) {
      throw createHttpError(401, "Rol inválido en sesión");
    }
    if (!isAdmin && !sucursalCode) {
      throw createHttpError(401, "Sesión sin sucursal válida");
    }

    return {
      role,
      isAdmin,
      sucursalCode,
      userId: Number(tokenSession.userId) || null,
      userName: cleanString(tokenSession.nombre),
      userUsername: cleanString(tokenSession.username).toLowerCase(),
      authSource: "token",
    };
  }

  if (ALLOWED_ROLES.has(envRole)) {
    const isAdmin = envRole === "admin";
    const sucursalCode = isAdmin
      ? (headerSucursal || envSucursal || null)
      : (envSucursal || headerSucursal || "CE00");

    if (!isAdmin && !sucursalCode) {
      throw createHttpError(400, "Sucursal obligatoria para rol no-admin");
    }

    return {
      role: envRole,
      isAdmin,
      sucursalCode,
      userId: null,
      userName: "Env override",
      userUsername: "",
      authSource: "env",
    };
  }

  const role = ALLOWED_ROLES.has(headerRole) ? headerRole : "expedicion";
  const isAdmin = role === "admin";
  const sucursalCode = isAdmin ? (headerSucursal || null) : (headerSucursal || "CE00");

  if (!isAdmin && !sucursalCode) {
    throw createHttpError(400, "Sucursal obligatoria para rol no-admin");
  }

  return {
    role,
    isAdmin,
    sucursalCode,
    userId: null,
    userName: "",
    userUsername: "",
    authSource: "header",
  };
}

function ensureDashboardAccess(context) {
  if (!DASHBOARD_ROLES.has(context.role)) {
    throw createHttpError(403, "Dashboard disponible solo para expedición, jefe, admin o invitado");
  }
}

function ensureDashboardMutationAccess(context) {
  ensureDashboardAccess(context);
  if (!DASHBOARD_MUTATION_ROLES.has(context.role)) {
    throw createHttpError(403, "Modo invitado solo puede consultar información");
  }
}

function ensureReportesAccess(context) {
  if (context.authSource === "header") {
    throw createHttpError(401, "Sesión requerida para reportes");
  }
  if (!REPORTES_ROLES.has(context.role)) {
    throw createHttpError(403, "Reportes disponible solo para admin");
  }
}

function resolveEffectiveSucursalCode(context, requestedSucursalCode, { requiredForAdmin = false } = {}) {
  const requested = cleanString(requestedSucursalCode).toUpperCase() || null;

  if (!context.isAdmin) {
    if (requested && requested !== context.sucursalCode) {
      throw createHttpError(403, "No puedes operar otra sucursal");
    }
    return context.sucursalCode;
  }

  if (requiredForAdmin && !requested) {
    throw createHttpError(400, "Sucursal requerida");
  }
  return requested;
}

async function findSucursalByCode(client, sucursalCodigo) {
  const codigo = cleanString(sucursalCodigo).toUpperCase();
  if (!codigo) {
    return null;
  }
  const found = await client.query("SELECT id, codigo, nombre FROM sucursales WHERE codigo = $1", [codigo]);
  return found.rows[0] || null;
}

async function setDbContext(client, context, sucursalId = null) {
  await client.query("SELECT set_config('TimeZone', $1, true)", ["America/Santiago"]);
  await client.query("SELECT set_config('app.role', $1, true)", [context.role]);

  if (context.isAdmin) {
    await client.query("SELECT set_config('app.sucursal_id', '', true)");
    return;
  }

  if (!Number.isInteger(Number(sucursalId)) || Number(sucursalId) <= 0) {
    throw createHttpError(400, "Sucursal inválida para contexto de seguridad");
  }

  await client.query("SELECT set_config('app.sucursal_id', $1, true)", [String(sucursalId)]);
}

module.exports = {
  cleanString,
  createHttpError,
  ensureDashboardAccess,
  ensureDashboardMutationAccess,
  ensureReportesAccess,
  findSucursalByCode,
  normalizeRoleCode,
  resolveEffectiveSucursalCode,
  resolveRequestContext,
  setDbContext,
};
