const { getPool } = require("./db");
const { getUrl, sendJson } = require("./http");
const { logApiError } = require("./logger");
const {
  createHttpError,
  findSucursalByCode,
  resolveEffectiveSucursalCode,
  resolveRequestContext,
  setDbContext,
} = require("./security");

function ensureSupervisionAccess(context) {
  if (!context || (context.role !== "jefe" && context.role !== "admin")) {
    throw createHttpError(403, "Dashboard disponible solo para jefe sucursal o admin");
  }
}

function isIsoDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ""));
}

function parseYearMonth(url) {
  const year = Number.parseInt(String(url.searchParams.get("year") || ""), 10);
  const month = Number.parseInt(String(url.searchParams.get("month") || ""), 10);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw createHttpError(400, "Parámetro year inválido");
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw createHttpError(400, "Parámetro month inválido");
  }
  const from = `${year}-${String(month).padStart(2, "0")}-01`;
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  const to = `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`;
  return { year, month, from, to };
}

function parseDailyPeriod(url) {
  const fecha = String(url.searchParams.get("fecha") || "").trim();
  if (!isIsoDate(fecha)) {
    throw createHttpError(400, "Parámetro fecha inválido. Usa formato YYYY-MM-DD");
  }
  const [year, month, day] = fecha.split("-").map(Number);
  const nextDate = new Date(year, month - 1, day + 1);
  const to = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, "0")}-${String(nextDate.getDate()).padStart(2, "0")}`;
  return { fecha, from: fecha, to };
}

function toPercent(part, total) {
  const numerator = Number(part || 0);
  const denominator = Number(total || 0);
  if (!Number.isFinite(denominator) || denominator <= 0) {
    return 0;
  }
  return Number(((numerator / denominator) * 100).toFixed(2));
}

function sumBy(rows, key) {
  return rows.reduce((total, row) => total + Number(row?.[key] || 0), 0);
}

function serializeTeamRows(rows) {
  return rows.map((row) => {
    const muestras = Number(row.muestras || 0);
    const muestrasConError = Number(row.muestras_con_error || 0);
    return {
      userId: Number(row.user_id),
      nombre: String(row.nombre || "").trim() || "Sin nombre",
      username: String(row.username || "").trim().toLowerCase(),
      activo: row.activo === true,
      muestras,
      ticketsControlados: Number(row.tickets_controlados || 0),
      cargasRegistradas: Number(row.cargas_registradas || 0),
      erroresDetectados: Number(row.errores_detectados || 0),
      valorErrores: Number(row.valor_errores || 0),
      muestrasConError,
      porcentajeMuestrasConError: toPercent(muestrasConError, muestras),
      diasActividad: Number(row.dias_actividad || 0),
      muestrasTarde: Number(row.muestras_tarde || 0),
      muestrasNoche: Number(row.muestras_noche || 0),
      muestrasParciales: Number(row.muestras_parciales || 0),
      muestrasTotales: Number(row.muestras_totales || 0),
      ultimoRegistro: row.ultimo_registro || null,
      ultimoRegistroTexto: String(row.ultimo_registro_texto || "").trim(),
    };
  });
}

function serializeUserDailyRows(rows) {
  return rows.map((row) => ({
    userId: Number(row.user_id),
    fecha: row.fecha,
    muestras: Number(row.muestras || 0),
    ticketsControlados: Number(row.tickets_controlados || 0),
    erroresDetectados: Number(row.errores_detectados || 0),
    valorErrores: Number(row.valor_errores || 0),
  }));
}

function serializeErrorTypeRows(rows) {
  return rows.map((row) => ({
    userId: Number(row.user_id),
    tipo: String(row.tipo || "").trim() || "Sin clasificar",
    cantidad: Number(row.cantidad || 0),
    valorErrores: Number(row.valor_errores || 0),
  }));
}

function buildHourlyMap(rows, valueKey) {
  const map = new Map();
  rows.forEach((row) => {
    const uid = Number(row.user_id);
    if (!uid) return;
    if (!map.has(uid)) map.set(uid, new Array(24).fill(0));
    map.get(uid)[Number(row.hora)] = Number(row[valueKey] || 0);
  });
  return map;
}

async function buildSupervisionResponse(req, res, mode) {
  const context = resolveRequestContext(req);
  ensureSupervisionAccess(context);

  const url = getUrl(req);
  const rawSucursal = url.searchParams.get("sucursal");
  const sucursalCode = resolveEffectiveSucursalCode(context, rawSucursal, { requiredForAdmin: true });
  const period = mode === "monthly" ? parseYearMonth(url) : parseDailyPeriod(url);

  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const sucursal = await findSucursalByCode(client, sucursalCode);
    if (!sucursal) {
      throw createHttpError(404, "Sucursal no encontrada");
    }
    await setDbContext(client, context, sucursal.id);

    const teamResult = await client.query(
      `WITH roster AS (
         SELECT u.id AS user_id, u.nombre, u.username, u.activo
         FROM usuarios u
         WHERE u.sucursal_id = $1
           AND u.rol_codigo = 'expedicion'
       ),
       period_samples AS (
         SELECT m.id, m.created_by, m.created_at, m.turno, m.tipo_muestra, m.fecha_preventa
         FROM muestras_camiones m
         WHERE m.sucursal_id = $1
           AND m.fecha_preventa >= $2::DATE
           AND m.fecha_preventa < $3::DATE
           AND m.created_by IS NOT NULL
       ),
       load_totals AS (
         SELECT c.muestra_id,
                COUNT(*)::INT AS cargas_registradas,
                COALESCE(SUM(CARDINALITY(c.tickets_contados)), 0)::INT AS tickets_controlados
         FROM muestras_camiones_cargas c
         JOIN period_samples ps ON ps.id = c.muestra_id
         GROUP BY c.muestra_id
       ),
       error_totals AS (
         SELECT e.muestra_id,
                COUNT(*)::INT AS errores_detectados,
                COALESCE(SUM(e.valor_error), 0)::NUMERIC AS valor_errores
         FROM errores_detectados e
         JOIN period_samples ps ON ps.id = e.muestra_id
         GROUP BY e.muestra_id
       ),
       aggregated AS (
         SELECT ps.created_by AS user_id,
                COUNT(*)::INT AS muestras,
                COALESCE(SUM(lt.cargas_registradas), 0)::INT AS cargas_registradas,
                COALESCE(SUM(lt.tickets_controlados), 0)::INT AS tickets_controlados,
                COUNT(*) FILTER (WHERE COALESCE(et.errores_detectados, 0) > 0)::INT AS muestras_con_error,
                COALESCE(SUM(et.errores_detectados), 0)::INT AS errores_detectados,
                COALESCE(SUM(et.valor_errores), 0)::NUMERIC AS valor_errores,
                COUNT(DISTINCT ps.fecha_preventa)::INT AS dias_actividad,
                COUNT(*) FILTER (WHERE ps.turno = 'Tarde')::INT AS muestras_tarde,
                COUNT(*) FILTER (WHERE ps.turno = 'Noche')::INT AS muestras_noche,
                COUNT(*) FILTER (WHERE ps.tipo_muestra = 'Parcial')::INT AS muestras_parciales,
                COUNT(*) FILTER (WHERE ps.tipo_muestra = 'Total')::INT AS muestras_totales,
                MAX(ps.created_at) AS ultimo_registro
         FROM period_samples ps
         LEFT JOIN load_totals lt ON lt.muestra_id = ps.id
         LEFT JOIN error_totals et ON et.muestra_id = ps.id
         GROUP BY ps.created_by
       )
       SELECT r.user_id, r.nombre, r.username, r.activo,
              COALESCE(a.muestras, 0)::INT AS muestras,
              COALESCE(a.cargas_registradas, 0)::INT AS cargas_registradas,
              COALESCE(a.tickets_controlados, 0)::INT AS tickets_controlados,
              COALESCE(a.muestras_con_error, 0)::INT AS muestras_con_error,
              COALESCE(a.errores_detectados, 0)::INT AS errores_detectados,
              COALESCE(a.valor_errores, 0)::NUMERIC AS valor_errores,
              COALESCE(a.dias_actividad, 0)::INT AS dias_actividad,
              COALESCE(a.muestras_tarde, 0)::INT AS muestras_tarde,
              COALESCE(a.muestras_noche, 0)::INT AS muestras_noche,
              COALESCE(a.muestras_parciales, 0)::INT AS muestras_parciales,
              COALESCE(a.muestras_totales, 0)::INT AS muestras_totales,
              a.ultimo_registro,
              TO_CHAR(a.ultimo_registro, 'DD/MM/YYYY HH24:MI') AS ultimo_registro_texto
       FROM roster r
       LEFT JOIN aggregated a ON a.user_id = r.user_id
       ORDER BY r.nombre ASC`,
      [sucursal.id, period.from, period.to]
    );

    const userDailyResult = await client.query(
      `WITH period_samples AS (
         SELECT m.id, m.created_by, m.fecha_preventa::TEXT AS fecha
         FROM muestras_camiones m
         WHERE m.sucursal_id = $1
           AND m.fecha_preventa >= $2::DATE
           AND m.fecha_preventa < $3::DATE
           AND m.created_by IS NOT NULL
       ),
       tickets_by_sample AS (
         SELECT c.muestra_id,
                COALESCE(SUM(CARDINALITY(c.tickets_contados)), 0)::INT AS tickets_controlados
         FROM muestras_camiones_cargas c
         JOIN period_samples ps ON ps.id = c.muestra_id
         GROUP BY c.muestra_id
       ),
       errors_by_sample AS (
         SELECT e.muestra_id,
                COUNT(*)::INT AS errores_detectados,
                COALESCE(SUM(e.valor_error), 0)::NUMERIC AS valor_errores
         FROM errores_detectados e
         JOIN period_samples ps ON ps.id = e.muestra_id
         GROUP BY e.muestra_id
       )
       SELECT ps.created_by AS user_id, ps.fecha,
              COUNT(*)::INT AS muestras,
              COALESCE(SUM(tbs.tickets_controlados), 0)::INT AS tickets_controlados,
              COALESCE(SUM(ebs.errores_detectados), 0)::INT AS errores_detectados,
              COALESCE(SUM(ebs.valor_errores), 0)::NUMERIC AS valor_errores
       FROM period_samples ps
       LEFT JOIN tickets_by_sample tbs ON tbs.muestra_id = ps.id
       LEFT JOIN errors_by_sample ebs ON ebs.muestra_id = ps.id
       GROUP BY ps.created_by, ps.fecha
       ORDER BY ps.fecha ASC`,
      [sucursal.id, period.from, period.to]
    );

    const errorTypesResult = await client.query(
      `SELECT m.created_by AS user_id,
              COALESCE(t.nombre, 'Sin clasificar') AS tipo,
              COUNT(*)::INT AS cantidad,
              COALESCE(SUM(e.valor_error), 0)::NUMERIC AS valor_errores
       FROM errores_detectados e
       JOIN muestras_camiones m ON m.id = e.muestra_id
       LEFT JOIN tipos_error t ON t.id = e.tipo_error_id
       WHERE m.sucursal_id = $1
         AND m.fecha_preventa >= $2::DATE
         AND m.fecha_preventa < $3::DATE
         AND m.created_by IS NOT NULL
       GROUP BY m.created_by, COALESCE(t.nombre, 'Sin clasificar')
       ORDER BY cantidad DESC, tipo ASC`,
      [sucursal.id, period.from, period.to]
    );

    const hourlyResult = await client.query(
      `SELECT EXTRACT(HOUR FROM m.created_at)::INT AS hora,
              COUNT(*)::INT AS muestras
       FROM muestras_camiones m
       WHERE m.sucursal_id = $1
         AND m.fecha_preventa >= $2::DATE
         AND m.fecha_preventa < $3::DATE
         AND m.created_by IS NOT NULL
       GROUP BY hora
       ORDER BY hora`,
      [sucursal.id, period.from, period.to]
    );

    // Build 24-element array (index = hour 0–23, value = muestra count)
    const hourlyDistribution = Array.from({ length: 24 }, (_, i) => {
      const row = hourlyResult.rows.find((r) => Number(r.hora) === i);
      return row ? Number(row.muestras) : 0;
    });

    // Distribución horaria por expedicionario
    const hourlyByUserResult = await client.query(
      `SELECT m.created_by AS user_id,
              EXTRACT(HOUR FROM m.created_at)::INT AS hora,
              COUNT(*)::INT AS muestras
       FROM muestras_camiones m
       WHERE m.sucursal_id = $1
         AND m.fecha_preventa >= $2::DATE
         AND m.fecha_preventa < $3::DATE
         AND m.created_by IS NOT NULL
       GROUP BY m.created_by, hora
       ORDER BY m.created_by, hora`,
      [sucursal.id, period.from, period.to]
    );

    const hourlyByUserMap = buildHourlyMap(hourlyByUserResult.rows, "muestras");

    const control360TableResult = await client.query(
      `SELECT to_regclass('public.control360_revisiones')::TEXT AS table_name`
    );
    const hasControl360Table = Boolean(control360TableResult.rows[0]?.table_name);
    const control360HourlyByUserMap = new Map();

    if (hasControl360Table) {
      const control360HourlyByUserResult = await client.query(
        `WITH control360_events AS (
           SELECT h.actor_user_id AS user_id,
                  h.saved_at AS event_at
           FROM control360_revisiones_historial h
           WHERE h.sucursal_id = $1
             AND h.fecha_preventa >= $2::DATE
             AND h.fecha_preventa < $3::DATE
             AND h.actor_user_id IS NOT NULL

           UNION ALL

           SELECT r.actor_user_id AS user_id,
                  r.updated_at AS event_at
           FROM control360_revisiones r
           WHERE r.sucursal_id = $1
             AND r.fecha_preventa >= $2::DATE
             AND r.fecha_preventa < $3::DATE
             AND r.actor_user_id IS NOT NULL
         )
         SELECT e.user_id,
                EXTRACT(HOUR FROM e.event_at)::INT AS hora,
                COUNT(*)::INT AS controles
         FROM control360_events e
         GROUP BY e.user_id, hora
         ORDER BY e.user_id, hora`,
        [sucursal.id, period.from, period.to]
      );
      buildHourlyMap(control360HourlyByUserResult.rows, "controles").forEach((hours, userId) => {
        control360HourlyByUserMap.set(userId, hours);
      });
    }

    // Días del período (para calcular promedios en el tooltip)
    const periodDays = Math.max(1, Math.round((new Date(period.to) - new Date(period.from)) / 86400000));

    const team = serializeTeamRows(teamResult.rows);
    const userDailyRows = serializeUserDailyRows(userDailyResult.rows);
    const errorTypeRows = serializeErrorTypeRows(errorTypesResult.rows);
    const totalExpedicionarios = team.length;
    const expedicionariosActivos = team.filter((item) => item.muestras > 0).length;
    const muestrasRegistradas = sumBy(team, "muestras");
    const ticketsControlados = sumBy(team, "ticketsControlados");
    const cargasRegistradas = sumBy(team, "cargasRegistradas");
    const erroresDetectados = sumBy(team, "erroresDetectados");
    const valorErrores = sumBy(team, "valorErrores");
    const muestrasConError = sumBy(team, "muestrasConError");
    const muestrasTarde = sumBy(team, "muestrasTarde");
    const muestrasNoche = sumBy(team, "muestrasNoche");
    const muestrasParciales = sumBy(team, "muestrasParciales");
    const muestrasTotales = sumBy(team, "muestrasTotales");
    const topProductividad = [...team].sort((a, b) => b.muestras - a.muestras || b.ticketsControlados - a.ticketsControlados || a.nombre.localeCompare(b.nombre, "es")).slice(0, 5);
    const topHallazgos = [...team].sort((a, b) => b.erroresDetectados - a.erroresDetectados || b.valorErrores - a.valorErrores || a.nombre.localeCompare(b.nombre, "es")).slice(0, 5);
    const bajaActividad = [...team].sort((a, b) => a.muestras - b.muestras || a.ticketsControlados - b.ticketsControlados || a.nombre.localeCompare(b.nombre, "es")).slice(0, 5);
    const ultimoRegistroEquipo = [...team].map((item) => item.ultimoRegistro).filter(Boolean).sort().pop() || null;
    const detailByUser = Object.fromEntries(
      team.map((user) => [
        String(user.userId),
        {
          summary: user,
          evolution: userDailyRows.filter((item) => item.userId === user.userId),
          errorTypes: errorTypeRows.filter((item) => item.userId === user.userId).slice(0, 5),
          hourlyDistribution: hourlyByUserMap.get(user.userId) || new Array(24).fill(0),
          control360HourlyDistribution: control360HourlyByUserMap.get(user.userId) || new Array(24).fill(0),
        },
      ])
    );

    await client.query("COMMIT");
    return sendJson(res, 200, {
      ok: true,
      hasData: totalExpedicionarios > 0,
      scope: {
        mode,
        sucursal: sucursal.codigo,
        sucursalNombre: sucursal.nombre,
        ...(mode === "monthly" ? { year: period.year, month: period.month } : { fecha: period.fecha }),
      },
      summary: {
        totalExpedicionarios,
        expedicionariosActivos,
        muestrasRegistradas,
        ticketsControlados,
        cargasRegistradas,
        erroresDetectados,
        valorErrores,
        muestrasConError,
        porcentajeMuestrasConError: toPercent(muestrasConError, muestrasRegistradas),
        muestrasTarde,
        muestrasNoche,
        muestrasParciales,
        muestrasTotales,
        ultimoRegistroEquipo,
        periodDays,
      },
      leaderboards: { topProductividad, topHallazgos, bajaActividad },
      hourlyDistribution,
      team,
      detailByUser,
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => null);
    logApiError({ req, context, area: `dashboard.supervision.${mode}`, error, extra: { sucursal: sucursalCode } });
    const statusCode = Number(error?.statusCode) || 500;
    return sendJson(res, statusCode, {
      ok: false,
      error: statusCode >= 500 ? "No se pudo construir dashboard de supervisión" : error.message,
      detail: error.message,
    });
  } finally {
    client.release();
  }
}

async function maybeHandleSupervision(req, res, mode) {
  const url = getUrl(req);
  const view = String(url.searchParams.get("view") || "").trim().toLowerCase();
  if (view !== "supervision") {
    return false;
  }
  await buildSupervisionResponse(req, res, mode);
  return true;
}

module.exports = {
  maybeHandleSupervision,
};
