const { getPool } = require("../_lib/db");
const exportSamplesHandler = require("../_lib/exportaciones-muestras");
const { getUrl, methodNotAllowed, sendJson } = require("../_lib/http");
const { logApiError } = require("../_lib/logger");
const {
  buildPreventaFirstTripKeysByDate,
  buildPreventaTargetsByDate,
  buildPreventaCamionMetricsByDate,
} = require("../_lib/preventa-targets");
const {
  createHttpError,
  ensureReportesAccess,
  findSucursalByCode,
  resolveEffectiveSucursalCode,
  resolveRequestContext,
  setDbContext,
} = require("../_lib/security");

function isIsoDate(v) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(v || ""));
}

function toPercent(part, total) {
  if (!Number.isFinite(Number(total)) || Number(total) <= 0) return null;
  return Number(((part / total) * 100).toFixed(2));
}

function shiftDateByDays(isoDate, days) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

function daysBetween(startIso, endIso) {
  const [y1, m1, d1] = startIso.split("-").map(Number);
  const [y2, m2, d2] = endIso.split("-").map(Number);
  return Math.round((new Date(y2, m2 - 1, d2) - new Date(y1, m1 - 1, d1)) / 86400000);
}

function getWeekdayIndex(isoDate) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return (new Date(y, m - 1, d).getDay() + 6) % 7;
}

function isFullMondayToSundayWeek(startIso, endIso) {
  return daysBetween(startIso, endIso) === 6
    && getWeekdayIndex(startIso) === 0
    && getWeekdayIndex(endIso) === 6;
}

function isMonthRangeSelection(startIso, endIso) {
  const [, , sd] = startIso.split("-").map(Number);
  const [ey, em, ed] = endIso.split("-").map(Number);
  const lastDay = new Date(ey, em, 0).getDate();
  const today = new Date();
  const currentMonthEnd = ey === today.getFullYear()
    && em === today.getMonth() + 1
    && ed === today.getDate();
  return sd === 1 && (ed === lastDay || currentMonthEnd);
}

function shiftMonthIsoClamped(isoDate, months) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const targetFirst = new Date(y, m - 1 + months, 1);
  const targetYear = targetFirst.getFullYear();
  const targetMonth = targetFirst.getMonth() + 1;
  const lastDay = new Date(targetYear, targetMonth, 0).getDate();
  const day = Math.min(d, lastDay);
  return `${targetYear}-${String(targetMonth).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function monthSpanInclusive(startIso, endIso) {
  const [sy, sm] = startIso.split("-").map(Number);
  const [ey, em] = endIso.split("-").map(Number);
  return ((ey - sy) * 12) + (em - sm) + 1;
}

function getRollingMonthsRange(endDateIso, months) {
  const [y, m] = endDateIso.split("-").map(Number);
  const start = new Date(y, m - months, 1);
  const startIso = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-01`;
  const today = new Date();
  let endIso;
  if (today.getFullYear() === y && today.getMonth() + 1 === m) {
    endIso = `${y}-${String(m).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  } else {
    const lastDay = new Date(y, m, 0).getDate();
    endIso = `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  }
  return { startIso, endIso };
}

function buildSixMonthSeries(endDateIso, rowsByMonth) {
  const [y, m] = endDateIso.split("-").map(Number);
  const out = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(y, m - 1 - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const row = rowsByMonth.get(key);
    out.push({
      mes: key,
      cantidad: Number(row?.cantidad || 0),
      valorFaltante: Number(row?.valor_faltante || 0),
      valorSobrante: Number(row?.valor_sobrante || 0),
      valorNeto: Number(row?.valor_faltante || 0) - Number(row?.valor_sobrante || 0),
      cajas: Number(row?.cajas || 0),
    });
  }
  return out;
}

function getPreviousComparisonRange(startIso, endIso) {
  const rangeLen = daysBetween(startIso, endIso) + 1;
  if (isMonthRangeSelection(startIso, endIso)) {
    const monthSpan = monthSpanInclusive(startIso, endIso);
    return {
      prevStart: shiftMonthIsoClamped(startIso, -monthSpan),
      prevEnd: shiftMonthIsoClamped(endIso, -monthSpan),
      mode: monthSpan === 1 ? "previous_month" : "previous_month_range",
    };
  }
  if (rangeLen === 1) {
    return {
      prevStart: shiftDateByDays(startIso, -7),
      prevEnd: shiftDateByDays(endIso, -7),
      mode: "same_weekday_previous_week",
    };
  }
  if (isFullMondayToSundayWeek(startIso, endIso)) {
    return {
      prevStart: shiftDateByDays(startIso, -7),
      prevEnd: shiftDateByDays(endIso, -7),
      mode: "previous_week",
    };
  }
  return {
    prevStart: shiftDateByDays(startIso, -rangeLen),
    prevEnd: shiftDateByDays(endIso, -rangeLen),
    mode: "previous_equivalent_range",
  };
}

function countProgramaciones(programacionesByDate) {
  let total = 0;
  programacionesByDate.forEach((items) => {
    total += items.size;
  });
  return total;
}

function countLegacyProgramaciones(targetsByDate) {
  let total = 0;
  targetsByDate.forEach((target) => {
    total += Number(target?.primerosViajesProgramados || 0);
  });
  return total;
}

async function ensureColumns(client) {
  await client.query(`
    ALTER TABLE muestras_camiones
      ADD COLUMN IF NOT EXISTS viaje_tipo VARCHAR(12) NOT NULL DEFAULT 'Primer',
      ADD COLUMN IF NOT EXISTS viaje_codigo VARCHAR(24),
      ADD COLUMN IF NOT EXISTS created_by BIGINT REFERENCES usuarios(id),
      ADD COLUMN IF NOT EXISTS created_by_username VARCHAR(80),
      ADD COLUMN IF NOT EXISTS updated_by BIGINT REFERENCES usuarios(id),
      ADD COLUMN IF NOT EXISTS updated_by_username VARCHAR(80)
  `);
  await client.query(`ALTER TABLE errores_detectados
    ADD COLUMN IF NOT EXISTS cantidad_cajas_enteras INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS cantidad_unidades_sueltas INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS unidades_por_caja INTEGER NOT NULL DEFAULT 0`);
  await client.query(`ALTER TABLE camiones
    ADD COLUMN IF NOT EXISTS tipo_camion VARCHAR(20) NOT NULL DEFAULT 'normal',
    ADD COLUMN IF NOT EXISTS origen_sucursal_id BIGINT REFERENCES sucursales(id)`);
}

async function handleGet(req, res) {
  const context = resolveRequestContext(req);
  ensureReportesAccess(context);

  const url = getUrl(req);
  const rawSucursal = url.searchParams.get("sucursal");
  const sucursalCode = resolveEffectiveSucursalCode(context, rawSucursal, { requiredForAdmin: true });
  const startDate = String(url.searchParams.get("startDate") || "").trim();
  const endDate = String(url.searchParams.get("endDate") || "").trim();

  if (!isIsoDate(startDate)) throw createHttpError(400, "Parámetro startDate inválido (YYYY-MM-DD)");
  if (!isIsoDate(endDate)) throw createHttpError(400, "Parámetro endDate inválido (YYYY-MM-DD)");
  if (startDate > endDate) throw createHttpError(400, "startDate debe ser anterior o igual a endDate");

  const { prevStart, prevEnd, mode: comparisonMode } = getPreviousComparisonRange(startDate, endDate);

  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await ensureColumns(client);
    const sucursal = await findSucursalByCode(client, sucursalCode);
    if (!sucursal) throw createHttpError(404, "Sucursal no encontrada");
    await setDbContext(client, context, sucursal.id);

    // ── TAB REVISIONES ────────────────────────────────────────────────
    const r = (sql, params) => client.query(sql, params);

    // Filtro común: primer viaje, no cross_docking. Total y Parcial cuentan.
    const REV_FILTER = `
      AND COALESCE(c.tipo_camion,'normal')<>'cross_docking'
      AND COALESCE(m.viaje_tipo,'Primer')='Primer'
    `;

    const [
      camionesRevisados,
      camionesRevisadosPrev,
      camionesRevisadosTipoRes,
      ticketsRevisadosRes,
      ticketsRevisadosPrevRes,
      ticketsConErrorRes,
      camionesConErrorRes,
      camionesConErrorPrevRes,
      cargasResumenRes,
      cargasConErrorRes,
      cajasErrorRes,
      revisionesPorTurnoRes,
      revisionesPorDiaRes,
      muestrasRegistradasRes,
      muestrasDetalleRes,
      horarioMuestrasRes,
      preventaRowsRes,
      preventaRowsPrevRes,
      legacyTargetsRes,
      legacyTargetsPrevRes,
      specialTrucksRes,
    ] = await Promise.all([
      r(`SELECT COUNT(DISTINCT (m.fecha_preventa, m.camion_id))::INT AS v
         FROM muestras_camiones m JOIN camiones c ON c.id=m.camion_id
         WHERE m.sucursal_id=$1 AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
           ${REV_FILTER}`,
        [sucursal.id, startDate, endDate]),

      r(`SELECT COUNT(DISTINCT (m.fecha_preventa, m.camion_id))::INT AS v
         FROM muestras_camiones m JOIN camiones c ON c.id=m.camion_id
         WHERE m.sucursal_id=$1 AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
           ${REV_FILTER}`,
        [sucursal.id, prevStart, prevEnd]),

      r(`SELECT
           COUNT(*) FILTER (WHERE COALESCE(m.tipo_muestra,'Total')='Total')::INT AS total,
           COUNT(*) FILTER (WHERE m.tipo_muestra='Parcial')::INT AS parcial
         FROM muestras_camiones m JOIN camiones c ON c.id=m.camion_id
         WHERE m.sucursal_id=$1 AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
           ${REV_FILTER}`,
        [sucursal.id, startDate, endDate]),

      r(`SELECT COALESCE(SUM(CARDINALITY(cc.tickets_contados)),0)::INT AS v
         FROM muestras_camiones_cargas cc
         JOIN muestras_camiones m ON m.id=cc.muestra_id
         JOIN camiones c ON c.id=m.camion_id
         WHERE m.sucursal_id=$1 AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
           ${REV_FILTER}`,
        [sucursal.id, startDate, endDate]),

      r(`SELECT COALESCE(SUM(CARDINALITY(cc.tickets_contados)),0)::INT AS v
         FROM muestras_camiones_cargas cc
         JOIN muestras_camiones m ON m.id=cc.muestra_id
         JOIN camiones c ON c.id=m.camion_id
         WHERE m.sucursal_id=$1 AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
           ${REV_FILTER}`,
        [sucursal.id, prevStart, prevEnd]),

      r(`SELECT COALESCE(SUM(CARDINALITY(cc.tickets_contados)),0)::INT AS v
         FROM muestras_camiones_cargas cc
         JOIN muestras_camiones m ON m.id=cc.muestra_id
         JOIN camiones c ON c.id=m.camion_id
         WHERE m.sucursal_id=$1 AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
           ${REV_FILTER}
           AND cc.id IN (
             SELECT DISTINCT e.carga_id FROM errores_detectados e
             JOIN muestras_camiones m2 ON m2.id=e.muestra_id
             WHERE m2.sucursal_id=$1 AND m2.fecha_preventa BETWEEN $2::DATE AND $3::DATE
               AND e.carga_id IS NOT NULL
           )`,
        [sucursal.id, startDate, endDate]),

      r(`SELECT COUNT(DISTINCT (m.fecha_preventa, m.camion_id))::INT AS v
         FROM errores_detectados e
         JOIN muestras_camiones m ON m.id=e.muestra_id
         JOIN camiones c ON c.id=m.camion_id
         WHERE m.sucursal_id=$1 AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
           ${REV_FILTER}`,
        [sucursal.id, startDate, endDate]),

      r(`SELECT COUNT(DISTINCT (m.fecha_preventa, m.camion_id))::INT AS v
         FROM errores_detectados e
         JOIN muestras_camiones m ON m.id=e.muestra_id
         JOIN camiones c ON c.id=m.camion_id
         WHERE m.sucursal_id=$1 AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
           ${REV_FILTER}`,
        [sucursal.id, prevStart, prevEnd]),

      r(`SELECT COUNT(*)::INT AS revisadas,
                COALESCE(SUM(cc.tickets_carga),0)::INT AS tickets_programados_cargas
         FROM muestras_camiones_cargas cc
         JOIN muestras_camiones m ON m.id=cc.muestra_id
         JOIN camiones c ON c.id=m.camion_id
         WHERE m.sucursal_id=$1 AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
           ${REV_FILTER}`,
        [sucursal.id, startDate, endDate]),

      r(`SELECT COUNT(DISTINCT e.carga_id)::INT AS v
         FROM errores_detectados e
         JOIN muestras_camiones m ON m.id=e.muestra_id
         JOIN camiones c ON c.id=m.camion_id
         WHERE m.sucursal_id=$1 AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
           AND e.carga_id IS NOT NULL
           ${REV_FILTER}`,
        [sucursal.id, startDate, endDate]),

      r(`SELECT
           COALESCE(SUM(e.cantidad_cajas) FILTER (WHERE LOWER(BTRIM(COALESCE(t.nombre,'')))='faltante'),0)::NUMERIC AS faltante,
           COALESCE(SUM(e.cantidad_cajas) FILTER (WHERE LOWER(BTRIM(COALESCE(t.nombre,'')))='sobrante'),0)::NUMERIC AS sobrante
         FROM errores_detectados e
         JOIN muestras_camiones m ON m.id=e.muestra_id
         JOIN camiones c ON c.id=m.camion_id
         LEFT JOIN tipos_error t ON t.id=e.tipo_error_id
         WHERE m.sucursal_id=$1 AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
           ${REV_FILTER}`,
        [sucursal.id, startDate, endDate]),

      r(`SELECT turno, COUNT(*)::INT AS cantidad,
                COUNT(*) FILTER (WHERE m.detecto_errores=TRUE)::INT AS con_error
         FROM muestras_camiones m
         JOIN camiones c ON c.id=m.camion_id
         WHERE m.sucursal_id=$1 AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
           ${REV_FILTER}
         GROUP BY turno ORDER BY turno`,
        [sucursal.id, startDate, endDate]),

      r(`SELECT fecha_preventa::TEXT AS fecha,
                COUNT(DISTINCT camion_id)::INT AS cantidad
         FROM muestras_camiones m
         JOIN camiones c ON c.id=m.camion_id
         WHERE m.sucursal_id=$1 AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
           ${REV_FILTER}
         GROUP BY fecha_preventa ORDER BY fecha_preventa`,
        [sucursal.id, startDate, endDate]),

      r(`SELECT COUNT(*)::INT AS v
         FROM muestras_camiones m
         JOIN camiones c ON c.id=m.camion_id
         WHERE m.sucursal_id=$1 AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
           ${REV_FILTER}`,
        [sucursal.id, startDate, endDate]),

      r(`SELECT m.id, m.fecha_preventa::TEXT AS fecha,
                c.numero_camion, m.tipo_muestra,
                COALESCE((
                  SELECT SUM(CARDINALITY(cc.tickets_contados))::INT
                  FROM muestras_camiones_cargas cc WHERE cc.muestra_id=m.id
                ),0) AS tickets_revisados
         FROM muestras_camiones m
         JOIN camiones c ON c.id=m.camion_id
         WHERE m.sucursal_id=$1 AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
           ${REV_FILTER}`,
        [sucursal.id, startDate, endDate]),

      r(`SELECT m.fecha_preventa::TEXT AS fecha,
                EXTRACT(HOUR FROM m.created_at)::INT AS hora,
                COUNT(*)::INT AS cantidad
         FROM muestras_camiones m
         JOIN camiones c ON c.id=m.camion_id
         WHERE m.sucursal_id=$1 AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
           ${REV_FILTER}
         GROUP BY 1, 2 ORDER BY 1, 2`,
        [sucursal.id, startDate, endDate]),

      r(`SELECT fecha_preventa::TEXT AS fecha, fuente, detail_json
         FROM preventa_beta_fuentes
         WHERE sucursal_id=$1 AND fecha_preventa BETWEEN $2::DATE AND $3::DATE
           AND deleted_at IS NULL`,
        [sucursal.id, startDate, endDate]),

      r(`SELECT fecha_preventa::TEXT AS fecha, fuente, detail_json
         FROM preventa_beta_fuentes
         WHERE sucursal_id=$1 AND fecha_preventa BETWEEN $2::DATE AND $3::DATE
           AND deleted_at IS NULL`,
        [sucursal.id, prevStart, prevEnd]),

      r(`SELECT fecha_preventa::TEXT AS fecha, camiones_programados, segundos_viajes_programados, tickets_preventa
         FROM preventa_objetivos
         WHERE sucursal_id=$1 AND fecha_preventa BETWEEN $2::DATE AND $3::DATE`,
        [sucursal.id, startDate, endDate]),

      r(`SELECT fecha_preventa::TEXT AS fecha, camiones_programados, segundos_viajes_programados, tickets_preventa
         FROM preventa_objetivos
         WHERE sucursal_id=$1 AND fecha_preventa BETWEEN $2::DATE AND $3::DATE`,
        [sucursal.id, prevStart, prevEnd]),

      r(`SELECT numero_camion
         FROM camiones
         WHERE sucursal_id=$1 AND activo=TRUE
           AND COALESCE(tipo_camion,'normal')='especial'`,
        [sucursal.id]),
    ]);

    const camionesRevisadosN     = Number(camionesRevisados.rows[0]?.v || 0);
    const camionesRevisadosPrevN = Number(camionesRevisadosPrev.rows[0]?.v || 0);
    const camionesTotal          = Number(camionesRevisadosTipoRes.rows[0]?.total || 0);
    const camionesParcial        = Number(camionesRevisadosTipoRes.rows[0]?.parcial || 0);
    const ticketsRevisadosN      = Number(ticketsRevisadosRes.rows[0]?.v || 0);
    const ticketsRevisadosPrevN  = Number(ticketsRevisadosPrevRes.rows[0]?.v || 0);
    const ticketsConErrorN       = Number(ticketsConErrorRes.rows[0]?.v || 0);
    const camionesConError       = Number(camionesConErrorRes.rows[0]?.v || 0);
    const camionesConErrorPrev   = Number(camionesConErrorPrevRes.rows[0]?.v || 0);
    const cargasRevisadasN       = Number(cargasResumenRes.rows[0]?.revisadas || 0);
    const cargasConErrorN        = Number(cargasConErrorRes.rows[0]?.v || 0);
    const cajasErrorFaltanteN    = Number(cajasErrorRes.rows[0]?.faltante || 0);
    const cajasErrorSobranteN    = Number(cajasErrorRes.rows[0]?.sobrante || 0);
    const muestrasRegistradasN   = Number(muestrasRegistradasRes.rows[0]?.v || 0);

    const specialTruckSet = new Set(specialTrucksRes.rows.map(r => String(r.numero_camion || "").trim()).filter(Boolean));
    const programacionesByDate     = buildPreventaFirstTripKeysByDate(preventaRowsRes.rows, specialTruckSet);
    const programacionesPrevByDate = buildPreventaFirstTripKeysByDate(preventaRowsPrevRes.rows, specialTruckSet);
    const camionMetricsByDate      = buildPreventaCamionMetricsByDate(preventaRowsRes.rows, specialTruckSet);
    const legacyTargetsByDate      = buildPreventaTargetsByDate(preventaRowsRes.rows, legacyTargetsRes.rows, specialTruckSet);
    const legacyTargetsPrevByDate  = buildPreventaTargetsByDate(preventaRowsPrevRes.rows, legacyTargetsPrevRes.rows, specialTruckSet);
    const betaProgramadosN         = countProgramaciones(programacionesByDate);
    const betaProgramadosPrevN     = countProgramaciones(programacionesPrevByDate);
    const legacyProgramadosN       = countLegacyProgramaciones(legacyTargetsByDate);
    const legacyProgramadosPrevN   = countLegacyProgramaciones(legacyTargetsPrevByDate);
    const camionesProgramadosN     = legacyProgramadosN || betaProgramadosN;
    const camionesProgramadosPrevN = legacyProgramadosPrevN || betaProgramadosPrevN;
    const usaPreventaBeta          = betaProgramadosN > 0;

    // Agregados de tickets / cajas / cargas programadas (sólo preventa beta los provee)
    let ticketsProgramadosN = 0;
    let cajasProgramadasN   = 0;
    let cargasProgramadasN  = 0;
    camionMetricsByDate.forEach((dayMap) => {
      dayMap.forEach((m) => {
        ticketsProgramadosN += m.tickets;
        cajasProgramadasN   += m.cajas;
        cargasProgramadasN  += m.cargas.size;
      });
    });
    // Fallback legacy: tickets_preventa de preventa_objetivos cuando no hay beta
    if (ticketsProgramadosN === 0) {
      legacyTargetsByDate.forEach((target) => {
        ticketsProgramadosN += Number(target?.ticketsPreventa || 0);
      });
    }

    // Cajas controladas: Total = cajas programadas del camión; Parcial = equivalente
    let cajasControladasN = 0;
    const muestrasDetalle = muestrasDetalleRes.rows;
    muestrasDetalle.forEach((row) => {
      const fecha = row.fecha;
      const camion = String(row.numero_camion || "").trim();
      const dayMap = camionMetricsByDate.get(fecha);
      const m = dayMap?.get(camion);
      if (!m || !m.cajas) return;
      if (row.tipo_muestra === "Parcial") {
        const ticketsRev = Number(row.tickets_revisados || 0);
        const ticketsProg = m.tickets || 0;
        if (ticketsProg > 0) {
          cajasControladasN += Math.round(m.cajas * (ticketsRev / ticketsProg));
        }
      } else {
        cajasControladasN += m.cajas;
      }
    });

    const revisadosKeys = new Set(
      muestrasDetalle.map(r => `${r.fecha}|${String(r.numero_camion || "").trim()}`)
    );

    const camionesNoRevisados = [];
    if (usaPreventaBeta) {
      programacionesByDate.forEach((camiones, fecha) => {
        camiones.forEach((camion) => {
          if (!revisadosKeys.has(`${fecha}|${camion}`)) {
            camionesNoRevisados.push(`${camion} (${fecha})`);
          }
        });
      });
      camionesNoRevisados.sort((a, b) => a.localeCompare(b, "es", { numeric: true }));
    }

    // Programado vs revisado por día (para gráfico comparativo)
    const revisadosPorFecha = new Map();
    revisionesPorDiaRes.rows.forEach((row) => {
      revisadosPorFecha.set(row.fecha, Number(row.cantidad || 0));
    });
    const fechasSet = new Set([
      ...revisadosPorFecha.keys(),
      ...programacionesByDate.keys(),
      ...legacyTargetsByDate.keys(),
    ]);
    const programadoVsRevisado = [...fechasSet].sort().map((fecha) => {
      let programados = 0;
      if (usaPreventaBeta) {
        programados = programacionesByDate.get(fecha)?.size || 0;
      } else {
        programados = Number(legacyTargetsByDate.get(fecha)?.primerosViajesProgramados || 0);
      }
      return {
        fecha,
        programados,
        revisados: revisadosPorFecha.get(fecha) || 0,
      };
    });

    // Heatmap día×hora y histograma horario
    const heatmap = horarioMuestrasRes.rows.map((row) => ({
      fecha: row.fecha,
      hora: Number(row.hora),
      cantidad: Number(row.cantidad),
    }));
    const histogramaHoraMap = new Map();
    heatmap.forEach((cell) => {
      histogramaHoraMap.set(cell.hora, (histogramaHoraMap.get(cell.hora) || 0) + cell.cantidad);
    });
    const histogramaHora = [];
    for (let h = 0; h < 24; h++) {
      histogramaHora.push({ hora: h, cantidad: histogramaHoraMap.get(h) || 0 });
    }

    // ── TAB ERRORES ───────────────────────────────────────────────────
    const sixMonth = getRollingMonthsRange(endDate, 6);

    const [
      erroresResumen,
      erroresResumenPrev,
      erroresPorTipoRes,
      erroresPorTurnoRes,
      erroresPorDiaRes,
      erroresPorPickingRes,
      productoTopRes,
      erroresTendenciaMensualRes,
      erroresTopProductosRes,
      erroresHeatmapDowRes,
    ] = await Promise.all([
      r(`SELECT
           COALESCE(SUM(e.valor_error) FILTER (WHERE LOWER(BTRIM(COALESCE(t.nombre,'')))='faltante'),0)::NUMERIC AS valor_faltante,
           COALESCE(SUM(e.valor_error) FILTER (WHERE LOWER(BTRIM(COALESCE(t.nombre,'')))='sobrante'),0)::NUMERIC AS valor_sobrante,
           COALESCE(SUM(e.cantidad_cajas) FILTER (WHERE LOWER(BTRIM(COALESCE(t.nombre,'')))='faltante'),0)::NUMERIC AS cajas_faltante,
           COALESCE(SUM(e.cantidad_cajas) FILTER (WHERE LOWER(BTRIM(COALESCE(t.nombre,'')))='sobrante'),0)::NUMERIC AS cajas_sobrante,
           COUNT(*)::INT AS total_errores,
           COALESCE(SUM(e.valor_error),0)::NUMERIC AS valor_total
         FROM errores_detectados e
         JOIN muestras_camiones m ON m.id=e.muestra_id
         JOIN camiones c ON c.id=m.camion_id
         LEFT JOIN tipos_error t ON t.id=e.tipo_error_id
         WHERE m.sucursal_id=$1 AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
           AND COALESCE(c.tipo_camion,'normal')<>'cross_docking'
           AND COALESCE(m.viaje_tipo,'Primer')='Primer'
           AND COALESCE(m.tipo_muestra,'Total')<>'Parcial'`,
        [sucursal.id, startDate, endDate]),

      r(`SELECT COUNT(*)::INT AS total_errores
         FROM errores_detectados e
         JOIN muestras_camiones m ON m.id=e.muestra_id
         JOIN camiones c ON c.id=m.camion_id
         WHERE m.sucursal_id=$1 AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
           AND COALESCE(c.tipo_camion,'normal')<>'cross_docking'
           AND COALESCE(m.viaje_tipo,'Primer')='Primer'
           AND COALESCE(m.tipo_muestra,'Total')<>'Parcial'`,
        [sucursal.id, prevStart, prevEnd]),

      r(`SELECT COALESCE(t.nombre,'Sin clasificar') AS tipo, COUNT(*)::INT AS cantidad
         FROM errores_detectados e
         JOIN muestras_camiones m ON m.id=e.muestra_id
         JOIN camiones c ON c.id=m.camion_id
         LEFT JOIN tipos_error t ON t.id=e.tipo_error_id
         WHERE m.sucursal_id=$1 AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
           AND COALESCE(c.tipo_camion,'normal')<>'cross_docking'
           AND COALESCE(m.viaje_tipo,'Primer')='Primer'
           AND COALESCE(m.tipo_muestra,'Total')<>'Parcial'
         GROUP BY 1 ORDER BY 2 DESC`,
        [sucursal.id, startDate, endDate]),

      r(`SELECT m.turno,
           COALESCE(t.nombre,'Sin clasificar') AS tipo,
           COUNT(*)::INT AS cantidad
         FROM errores_detectados e
         JOIN muestras_camiones m ON m.id=e.muestra_id
         JOIN camiones c ON c.id=m.camion_id
         LEFT JOIN tipos_error t ON t.id=e.tipo_error_id
         WHERE m.sucursal_id=$1 AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
           AND COALESCE(c.tipo_camion,'normal')<>'cross_docking'
           AND COALESCE(m.viaje_tipo,'Primer')='Primer'
           AND COALESCE(m.tipo_muestra,'Total')<>'Parcial'
         GROUP BY m.turno, tipo ORDER BY m.turno, cantidad DESC`,
        [sucursal.id, startDate, endDate]),

      r(`SELECT m.fecha_preventa::TEXT AS fecha, COUNT(*)::INT AS cantidad
         FROM errores_detectados e
         JOIN muestras_camiones m ON m.id=e.muestra_id
         JOIN camiones c ON c.id=m.camion_id
         WHERE m.sucursal_id=$1 AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
           AND COALESCE(c.tipo_camion,'normal')<>'cross_docking'
           AND COALESCE(m.viaje_tipo,'Primer')='Primer'
           AND COALESCE(m.tipo_muestra,'Total')<>'Parcial'
         GROUP BY m.fecha_preventa ORDER BY m.fecha_preventa`,
        [sucursal.id, startDate, endDate]),

      r(`SELECT COALESCE(NULLIF(BTRIM(e.picking_nombre),''),'Sin picking') AS picking,
           COUNT(*)::INT AS cantidad,
           COALESCE(SUM(e.valor_error),0)::NUMERIC AS valor
         FROM errores_detectados e
         JOIN muestras_camiones m ON m.id=e.muestra_id
         JOIN camiones c ON c.id=m.camion_id
         WHERE m.sucursal_id=$1 AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
           AND COALESCE(c.tipo_camion,'normal')<>'cross_docking'
           AND COALESCE(m.viaje_tipo,'Primer')='Primer'
           AND COALESCE(m.tipo_muestra,'Total')<>'Parcial'
         GROUP BY 1 ORDER BY 2 DESC LIMIT 10`,
        [sucursal.id, startDate, endDate]),

      r(`SELECT COALESCE(e.descripcion_producto,'Sin descripción') AS producto,
           COUNT(*)::INT AS cantidad
         FROM errores_detectados e
         JOIN muestras_camiones m ON m.id=e.muestra_id
         JOIN camiones c ON c.id=m.camion_id
         WHERE m.sucursal_id=$1 AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
           AND COALESCE(c.tipo_camion,'normal')<>'cross_docking'
           AND COALESCE(m.viaje_tipo,'Primer')='Primer'
           AND COALESCE(m.tipo_muestra,'Total')<>'Parcial'
           AND COALESCE(e.descripcion_producto,'')<>''
         GROUP BY 1 ORDER BY 2 DESC LIMIT 1`,
        [sucursal.id, startDate, endDate]),

      r(`SELECT TO_CHAR(m.fecha_preventa,'YYYY-MM') AS mes,
                COUNT(*)::INT AS cantidad,
                COALESCE(SUM(e.valor_error) FILTER (WHERE LOWER(BTRIM(COALESCE(t.nombre,'')))='faltante'),0)::NUMERIC AS valor_faltante,
                COALESCE(SUM(e.valor_error) FILTER (WHERE LOWER(BTRIM(COALESCE(t.nombre,'')))='sobrante'),0)::NUMERIC AS valor_sobrante,
                COALESCE(SUM(e.cantidad_cajas),0)::NUMERIC AS cajas
           FROM errores_detectados e
           JOIN muestras_camiones m ON m.id=e.muestra_id
           JOIN camiones c ON c.id=m.camion_id
           LEFT JOIN tipos_error t ON t.id=e.tipo_error_id
          WHERE m.sucursal_id=$1 AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
            AND COALESCE(c.tipo_camion,'normal')<>'cross_docking'
            AND COALESCE(m.viaje_tipo,'Primer')='Primer'
            AND COALESCE(m.tipo_muestra,'Total')<>'Parcial'
          GROUP BY 1 ORDER BY 1`,
        [sucursal.id, sixMonth.startIso, sixMonth.endIso]),

      r(`SELECT COALESCE(NULLIF(BTRIM(e.descripcion_producto),''),'Sin descripción') AS producto,
                COUNT(*)::INT AS cantidad,
                COALESCE(SUM(e.valor_error),0)::NUMERIC AS valor,
                COALESCE(SUM(e.cantidad_cajas),0)::NUMERIC AS cajas
           FROM errores_detectados e
           JOIN muestras_camiones m ON m.id=e.muestra_id
           JOIN camiones c ON c.id=m.camion_id
          WHERE m.sucursal_id=$1 AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
            AND COALESCE(c.tipo_camion,'normal')<>'cross_docking'
            AND COALESCE(m.viaje_tipo,'Primer')='Primer'
            AND COALESCE(m.tipo_muestra,'Total')<>'Parcial'
            AND COALESCE(e.descripcion_producto,'')<>''
          GROUP BY 1 ORDER BY 2 DESC LIMIT 10`,
        [sucursal.id, startDate, endDate]),

      r(`SELECT EXTRACT(DOW FROM m.fecha_preventa)::INT AS dow,
                EXTRACT(HOUR FROM m.created_at)::INT AS hora,
                COUNT(*)::INT AS cantidad
           FROM errores_detectados e
           JOIN muestras_camiones m ON m.id=e.muestra_id
           JOIN camiones c ON c.id=m.camion_id
          WHERE m.sucursal_id=$1 AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
            AND COALESCE(c.tipo_camion,'normal')<>'cross_docking'
            AND COALESCE(m.viaje_tipo,'Primer')='Primer'
            AND COALESCE(m.tipo_muestra,'Total')<>'Parcial'
          GROUP BY 1,2 ORDER BY 1,2`,
        [sucursal.id, startDate, endDate]),
    ]);

    const er = erroresResumen.rows[0] || {};
    const totalErrores = Number(er.total_errores || 0);
    const totalErroresPrev = Number(erroresResumenPrev.rows[0]?.total_errores || 0);

    // ── TAB EXPEDICIONARIOS ───────────────────────────────────────────
    const expedicionariosRes = await r(
      `SELECT
         base.nombre,
         COUNT(DISTINCT base.muestra_id)::INT AS muestras,
         COUNT(base.error_id)::INT AS errores_encontrados,
         COALESCE(SUM(base.valor_error),0)::NUMERIC AS valor_errores
       FROM (
         SELECT
           m.id AS muestra_id,
           COALESCE(NULLIF(BTRIM(u.nombre),''), NULLIF(BTRIM(m.created_by_username),''), 'Sin nombre') AS nombre,
           e.id AS error_id,
           e.valor_error
         FROM muestras_camiones m
         JOIN camiones c ON c.id=m.camion_id
         LEFT JOIN usuarios u ON u.id=m.created_by
         LEFT JOIN errores_detectados e ON e.muestra_id=m.id
         WHERE m.sucursal_id=$1 AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
           AND COALESCE(c.tipo_camion,'normal')<>'cross_docking'
           AND COALESCE(m.viaje_tipo,'Primer')='Primer'
           AND COALESCE(m.tipo_muestra,'Total')<>'Parcial'
       ) base
       GROUP BY nombre ORDER BY errores_encontrados DESC, nombre ASC`,
      [sucursal.id, startDate, endDate]
    );

    await client.query("COMMIT");

    // ── BUILD RESPONSE ────────────────────────────────────────────────
    function delta(curr, prev) {
      if (prev === 0) return null;
      return Number(((curr - prev) / prev * 100).toFixed(1));
    }

    const turnosMap = {};
    revisionesPorTurnoRes.rows.forEach(r => { turnosMap[r.turno] = Number(r.cantidad || 0); });

    const erroresTurnosMap = {};
    erroresPorTurnoRes.rows.forEach(r => {
      if (!erroresTurnosMap[r.turno]) erroresTurnosMap[r.turno] = {};
      erroresTurnosMap[r.turno][r.tipo] = Number(r.cantidad || 0);
    });

    return sendJson(res, 200, {
      ok: true,
      hasData: muestrasRegistradasN > 0 || totalErrores > 0 || camionesRevisadosN > 0,
      scope: { sucursal: sucursal.codigo, startDate, endDate, prevStart, prevEnd, comparisonMode },
      diagnostics: {
        muestrasRegistradas: muestrasRegistradasN,
        camionesProgramados: camionesProgramadosN,
      },
      revisiones: {
        // Camiones
        camionesRevisados: camionesRevisadosN,
        camionesRevisadosDelta: delta(camionesRevisadosN, camionesRevisadosPrevN),
        camionesProgramados: camionesProgramadosN,
        camionesActivos: camionesProgramadosN,
        camionesProgramadosDelta: delta(camionesProgramadosN, camionesProgramadosPrevN),
        camionesConError,
        camionesConErrorDelta: delta(camionesConError, camionesConErrorPrev),
        camionesTotal,
        camionesParcial,
        porcentajeCobertura: toPercent(camionesRevisadosN, camionesProgramadosN),
        porcentajeCamionesConError: toPercent(camionesConError, camionesRevisadosN),
        camionesNoRevisados,
        camionesNoRevisadosCount: Math.max(0, camionesProgramadosN - camionesRevisadosN),
        programacionFuente: usaPreventaBeta ? "preventa_beta" : "preventa_objetivos",

        // Tickets
        ticketsRevisados: ticketsRevisadosN,
        ticketsRevisadosDelta: delta(ticketsRevisadosN, ticketsRevisadosPrevN),
        ticketsProgramados: ticketsProgramadosN,
        ticketsConError: ticketsConErrorN,
        porcentajeTicketsRevisados: toPercent(ticketsRevisadosN, ticketsProgramadosN),
        porcentajeTicketsConError: toPercent(ticketsConErrorN, ticketsRevisadosN),
        // alias legacy
        ticketsControlados: ticketsRevisadosN,
        ticketsControladosDelta: delta(ticketsRevisadosN, ticketsRevisadosPrevN),

        // Cajas
        cajasRevisadas: cajasControladasN,
        cajasProgramadas: cajasProgramadasN,
        cajasErrorFaltante: cajasErrorFaltanteN,
        cajasErrorSobrante: cajasErrorSobranteN,
        cajasError: cajasErrorFaltanteN + cajasErrorSobranteN,
        porcentajeCajasRevisadas: toPercent(cajasControladasN, cajasProgramadasN),
        porcentajeCajasConError: toPercent(cajasErrorFaltanteN + cajasErrorSobranteN, cajasControladasN),
        cajasDisponiblesProgramadas: usaPreventaBeta,

        // Cargas
        cargasRevisadas: cargasRevisadasN,
        cargasProgramadas: cargasProgramadasN,
        cargasConError: cargasConErrorN,
        porcentajeCargasRevisadas: toPercent(cargasRevisadasN, cargasProgramadasN),
        porcentajeCargasConError: toPercent(cargasConErrorN, cargasRevisadasN),

        // Distribuciones operativas
        porTurno: revisionesPorTurnoRes.rows.map(r => ({
          turno: r.turno,
          cantidad: Number(r.cantidad),
          conError: Number(r.con_error || 0),
        })),
        porDia: revisionesPorDiaRes.rows.map(r => ({ fecha: r.fecha, cantidad: Number(r.cantidad) })),
        programadoVsRevisado,
        histogramaHora,
        heatmap,
      },
      errores: (() => {
        const cajasAfectadas = Number(er.cajas_faltante || 0) + Number(er.cajas_sobrante || 0);
        const tendenciaRowsByMonth = new Map();
        erroresTendenciaMensualRes.rows.forEach(row => tendenciaRowsByMonth.set(row.mes, row));
        const tendenciaMensual = buildSixMonthSeries(endDate, tendenciaRowsByMonth);
        return {
          totalErrores,
          totalErroresDelta: delta(totalErrores, totalErroresPrev),
          valorFaltante: Number(er.valor_faltante || 0),
          valorSobrante: Number(er.valor_sobrante || 0),
          cajasFaltante: Number(er.cajas_faltante || 0),
          cajasSobrante: Number(er.cajas_sobrante || 0),
          cajasAfectadas,
          valorTotal: Number(er.valor_total || 0),
          netoEnRiesgo: Number(er.valor_faltante || 0) - Number(er.valor_sobrante || 0),
          tasaCajasError: toPercent(cajasAfectadas, cajasControladasN),
          cajasControladas: cajasControladasN,
          productoTopError: productoTopRes.rows[0]?.producto || null,
          porTipo: erroresPorTipoRes.rows.map(r => ({ tipo: r.tipo, cantidad: Number(r.cantidad) })),
          porTurno: erroresTurnosMap,
          porDia: erroresPorDiaRes.rows.map(r => ({ fecha: r.fecha, cantidad: Number(r.cantidad) })),
          porPicking: erroresPorPickingRes.rows.map(r => ({ picking: r.picking, cantidad: Number(r.cantidad), valor: Number(r.valor) })),
          tendenciaMensual,
          topProductos: erroresTopProductosRes.rows.map(r => ({
            producto: r.producto,
            cantidad: Number(r.cantidad),
            valor: Number(r.valor),
            cajas: Number(r.cajas),
          })),
          heatmapDowHora: erroresHeatmapDowRes.rows.map(r => ({
            dow: Number(r.dow),
            hora: Number(r.hora),
            cantidad: Number(r.cantidad),
          })),
        };
      })(),
      expedicionarios: expedicionariosRes.rows.map(r => ({
        nombre: r.nombre,
        muestras: Number(r.muestras),
        erroresEncontrados: Number(r.errores_encontrados),
        valorErrores: Number(r.valor_errores),
        tasaError: toPercent(Number(r.errores_encontrados), Number(r.muestras)),
      })),
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => null);
    logApiError({ req, context, area: "reportes.get", error });
    const code = Number(error?.statusCode) || 500;
    return sendJson(res, code, {
      ok: false,
      error: code >= 500 ? "Error al construir reportes" : error.message,
      detail: error.message || "",
    });
  } finally {
    client.release();
  }
}

module.exports = async function reportesHandler(req, res) {
  if (req.method !== "GET") return methodNotAllowed(res, ["GET"]);
  if (!process.env.DATABASE_URL) return sendJson(res, 503, { ok: false, error: "DATABASE_URL no configurado" });
  try {
    const url = getUrl(req);
    if (url.searchParams.get("exportacion") === "muestras") {
      return await exportSamplesHandler(req, res);
    }
    return await handleGet(req, res);
  } catch (error) {
    logApiError({ req, area: "reportes.handler", error });
    const code = Number(error?.statusCode) || 500;
    return sendJson(res, code, { ok: false, error: code >= 500 ? "Error inesperado" : error.message });
  }
};
