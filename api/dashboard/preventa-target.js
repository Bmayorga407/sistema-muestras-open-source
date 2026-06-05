const { getPool } = require("../_lib/db");
const { getUrl, methodNotAllowed, readJsonBody, sendJson } = require("../_lib/http");
const { logApiError } = require("../_lib/logger");
const {
  createHttpError,
  ensureDashboardAccess,
  ensureDashboardMutationAccess,
  findSucursalByCode,
  resolveEffectiveSucursalCode,
  resolveRequestContext,
  setDbContext,
} = require("../_lib/security");

function cleanString(value) {
  return String(value || "").trim();
}

function isIsoDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(cleanString(value));
}

function parseNonNegativeInt(value, label) {
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw createHttpError(400, `${label} inválido`);
  }
  return parsed;
}

async function ensurePreventaColumns(client) {
  await client.query(
    `ALTER TABLE preventa_objetivos
     ADD COLUMN IF NOT EXISTS segundos_viajes_programados INTEGER NOT NULL DEFAULT 0`
  );
}

async function resolveScope(client, req, rawSucursal, rawFecha) {
  const context = resolveRequestContext(req);
  ensureDashboardAccess(context);

  const sucursalCode = resolveEffectiveSucursalCode(context, rawSucursal, { requiredForAdmin: true });
  const fecha = cleanString(rawFecha);
  if (!isIsoDate(fecha)) {
    throw createHttpError(400, "Fecha inválida. Usa YYYY-MM-DD");
  }

  const sucursal = await findSucursalByCode(client, sucursalCode);
  if (!sucursal) {
    throw createHttpError(404, "Sucursal no encontrada");
  }

  await setDbContext(client, context, sucursal.id);

  return {
    context,
    sucursal,
    fecha,
  };
}

async function handleGet(req, res) {
  const url = getUrl(req);
  const client = await getPool().connect();
  let scope = null;

  try {
    await client.query("BEGIN");
    await ensurePreventaColumns(client);
    scope = await resolveScope(
      client,
      req,
      url.searchParams.get("sucursal"),
      url.searchParams.get("fecha")
    );

    const found = await client.query(
      `SELECT camiones_programados, segundos_viajes_programados, tickets_preventa
       FROM preventa_objetivos
       WHERE sucursal_id = $1
         AND fecha_preventa = $2::DATE
       LIMIT 1`,
      [scope.sucursal.id, scope.fecha]
    );

    await client.query("COMMIT");

    if (!found.rows.length) {
      return sendJson(res, 200, {
        ok: true,
        found: false,
        scope: {
          rol: scope.context.role,
          sucursal: scope.sucursal.codigo,
          fecha: scope.fecha,
        },
      });
    }

    return sendJson(res, 200, {
      ok: true,
      found: true,
      scope: {
        rol: scope.context.role,
        sucursal: scope.sucursal.codigo,
        fecha: scope.fecha,
      },
      target: {
        camionesProgramados: Number(found.rows[0].camiones_programados || 0),
        segundosViajesProgramados: Number(found.rows[0].segundos_viajes_programados || 0),
        ticketsPreventa: Number(found.rows[0].tickets_preventa || 0),
      },
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => null);
    logApiError({
      req,
      context: scope?.context || null,
      area: "dashboard.preventa.get",
      error,
      extra: { sucursal: scope?.sucursal?.codigo || "", fecha: scope?.fecha || "" },
    });
    const statusCode = Number(error?.statusCode) || 500;
    return sendJson(res, statusCode, {
      ok: false,
      error: statusCode >= 500 ? "No se pudo consultar la programación" : error.message,
      detail: error.message,
    });
  } finally {
    client.release();
  }
}

async function handlePost(req, res) {
  const body = await readJsonBody(req).catch(() => ({}));
  const client = await getPool().connect();
  let scope = null;

  try {
    await client.query("BEGIN");
    await ensurePreventaColumns(client);
    scope = await resolveScope(client, req, body.sucursal, body.fecha);
    ensureDashboardMutationAccess(scope.context);
    const camionesProgramados = parseNonNegativeInt(body.camionesProgramados, "Camiones programados");
    const segundosViajesProgramados = parseNonNegativeInt(
      body.segundosViajesProgramados ?? 0,
      "Segundos viajes programados"
    );
    const ticketsPreventa = parseNonNegativeInt(body.ticketsPreventa, "Tickets preventa");

    const result = await client.query(
      `INSERT INTO preventa_objetivos (
         sucursal_id,
         fecha_preventa,
         camiones_programados,
         segundos_viajes_programados,
         tickets_preventa,
         created_by,
         updated_by
       ) VALUES ($1, $2::DATE, $3, $4, $5, $6, $6)
       ON CONFLICT (sucursal_id, fecha_preventa)
       DO UPDATE SET
         camiones_programados = EXCLUDED.camiones_programados,
         segundos_viajes_programados = EXCLUDED.segundos_viajes_programados,
         tickets_preventa = EXCLUDED.tickets_preventa,
         updated_by = EXCLUDED.updated_by,
         updated_at = CURRENT_TIMESTAMP
       RETURNING camiones_programados, segundos_viajes_programados, tickets_preventa`,
      [
        scope.sucursal.id,
        scope.fecha,
        camionesProgramados,
        segundosViajesProgramados,
        ticketsPreventa,
        scope.context.userId,
      ]
    );

    await client.query("COMMIT");

    return sendJson(res, 200, {
      ok: true,
      found: true,
      scope: {
        rol: scope.context.role,
        sucursal: scope.sucursal.codigo,
        fecha: scope.fecha,
      },
      target: {
        camionesProgramados: Number(result.rows[0].camiones_programados || 0),
        segundosViajesProgramados: Number(result.rows[0].segundos_viajes_programados || 0),
        ticketsPreventa: Number(result.rows[0].tickets_preventa || 0),
      },
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => null);
    logApiError({
      req,
      context: scope?.context || null,
      area: "dashboard.preventa.post",
      error,
      extra: { sucursal: scope?.sucursal?.codigo || cleanString(body?.sucursal), fecha: scope?.fecha || cleanString(body?.fecha) },
    });
    const statusCode = Number(error?.statusCode) || 500;
    return sendJson(res, statusCode, {
      ok: false,
      error: statusCode >= 500 ? "No se pudo guardar la programación" : error.message,
      detail: error.message,
    });
  } finally {
    client.release();
  }
}

module.exports = async function preventaTargetHandler(req, res) {
  if (req.method === "GET") {
    return handleGet(req, res);
  }
  if (req.method === "POST") {
    return handlePost(req, res);
  }
  return methodNotAllowed(res, ["GET", "POST"]);
};
