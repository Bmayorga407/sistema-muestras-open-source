const { createHmac, timingSafeEqual } = require("crypto");

const DEFAULT_TOKEN_TTL_SECONDS = 60 * 60 * 16;

function cleanString(value) {
  return String(value || "").trim();
}

function toBase64Url(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromBase64Url(input) {
  const normalized = String(input || "").replace(/-/g, "+").replace(/_/g, "/");
  const padding = normalized.length % 4;
  const padded = normalized + (padding ? "=".repeat(4 - padding) : "");
  return Buffer.from(padded, "base64").toString("utf8");
}

function getAuthSecret() {
  const secret = cleanString(process.env.AUTH_SECRET);
  if (!secret) {
    throw new Error("Missing AUTH_SECRET");
  }
  return secret;
}

function signPayload(payloadBase64) {
  return toBase64Url(
    createHmac("sha256", getAuthSecret())
      .update(payloadBase64)
      .digest()
  );
}

function parseAuthHeader(authorizationHeader) {
  const raw = cleanString(authorizationHeader);
  const match = raw.match(/^Bearer\s+(.+)$/i);
  return match ? cleanString(match[1]) : "";
}

function createSessionToken(session, options = {}) {
  const ttlSeconds = Number(options.ttlSeconds) > 0
    ? Number(options.ttlSeconds)
    : DEFAULT_TOKEN_TTL_SECONDS;

  const issuedAt = Math.floor(Date.now() / 1000);
  const payload = {
    userId: Number(session.userId),
    nombre: cleanString(session.nombre),
    username: cleanString(session.username).toLowerCase(),
    role: cleanString(session.rol || session.role).toLowerCase(),
    sucursalCode: cleanString(session.sucursal || session.sucursalCode).toUpperCase(),
    sucursalNombre: cleanString(session.sucursalNombre),
    isAdmin: Boolean(session.isAdmin || cleanString(session.rol || session.role).toLowerCase() === "admin"),
    mustChangePassword: Boolean(session.mustChangePassword),
    iat: issuedAt,
    exp: issuedAt + ttlSeconds,
  };

  const payloadBase64 = toBase64Url(JSON.stringify(payload));
  const signature = signPayload(payloadBase64);
  return `${payloadBase64}.${signature}`;
}

function verifySessionToken(token) {
  const rawToken = cleanString(token);
  if (!rawToken) {
    const error = new Error("Token faltante");
    error.statusCode = 401;
    throw error;
  }

  const [payloadBase64, signature] = rawToken.split(".");
  if (!payloadBase64 || !signature) {
    const error = new Error("Token inválido");
    error.statusCode = 401;
    throw error;
  }

  const expected = signPayload(payloadBase64);
  const sameLength = expected.length === signature.length;
  const validSignature = sameLength
    ? timingSafeEqual(Buffer.from(expected), Buffer.from(signature))
    : false;

  if (!validSignature) {
    const error = new Error("Token inválido");
    error.statusCode = 401;
    throw error;
  }

  let payload = null;
  try {
    payload = JSON.parse(fromBase64Url(payloadBase64));
  } catch {
    const error = new Error("Token inválido");
    error.statusCode = 401;
    throw error;
  }

  const now = Math.floor(Date.now() / 1000);
  if (!Number.isInteger(payload.exp) || payload.exp <= now) {
    const error = new Error("Sesión expirada");
    error.statusCode = 401;
    throw error;
  }

  return payload;
}

module.exports = {
  createSessionToken,
  parseAuthHeader,
  verifySessionToken,
};
