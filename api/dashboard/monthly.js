const { getPool } = require("../_lib/db");
const { getUrl, methodNotAllowed, sendJson } = require("../_lib/http");
const { logApiError } = require("../_lib/logger");
const { maybeHandleSupervision } = require("../_lib/supervision-dashboard");
const { buildPreventaTargetsByDate } = require("../_lib/preventa-targets");
const {
  createHttpError,
  ensureDashboardAccess,
  findSucursalByCode,
  resolveEffectiveSucursalCode,
  resolveRequestContext,
  setDbContext,
} = require("../_lib/security");

function parseYearMonth(url) {
  const year = Number.parseInt(String(url.searchParams.get("year") || ""), 10);
  const month = Number.parseInt(String(url.searchParams.get("month") || ""), 10);

  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw createHttpError(400, "Parámetro year inválido");
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw createHttpError(400, "Parámetro month inválido (1-12)");
  }

  const monthPadded = String(month).padStart(2, "0");
  const from = `${year}-${monthPadded}-01`;
  const nextMonthYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextMonthPadded = String(nextMonth).padStart(2, "0");
  const to = `${nextMonthYear}-${nextMonthPadded}-01`;

  return { year, month, from, to };
}

function toPercent(part, total) {
  if (!Number.isFinite(Number(total)) || Number(total) <= 0) {
    return null;
  }
  return Number(((part / total) * 100).toFixed(2));
}

function cleanString(value) {
  return String(value || "").trim();
}

function toIsoDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function buildCalendarDates(fromIso, toIsoInclusive) {
  const [fromYear, fromMonth, fromDay] = String(fromIso || "").split("-").map(Number);
  const [toYear, toMonth, toDay] = String(toIsoInclusive || "").split("-").map(Number);
  const start = new Date(fromYear, fromMonth - 1, fromDay);
  const end = new Date(toYear, toMonth - 1, toDay);
  const dates = [];

  for (const cursor = new Date(start); cursor <= end; cursor.setDate(cursor.getDate() + 1)) {
    if (cursor.getDay() !== 0) {
      dates.push(toIsoDate(cursor));
    }
  }

  return dates;
}

const EMPTY_DAILY_METRICS = Object.freeze({
  primerosViajesControlados: 0,
  segundosViajesControlados: 0,
  camionesConErrores: 0,
  cantidadErrores: 0,
  valorErrores: 0,
  ticketsControlados: 0,
  turnoNoche: 0,
  turnoTarde: 0,
  turnoNocheParcial: 0,
  turnoTardeParcial: 0,
  cantidadMuestras: 0,
});

async function ensurePreventaColumns(client) {
  await client.query(
    `ALTER TABLE preventa_objetivos
     ADD COLUMN IF NOT EXISTS segundos_viajes_programados INTEGER NOT NULL DEFAULT 0`
  );
}

async function ensureSampleTripColumn(client) {
  await client.query(
    `ALTER TABLE muestras_camiones
     ADD COLUMN IF NOT EXISTS viaje_tipo VARCHAR(12) NOT NULL DEFAULT 'Primer'`
  );
}

async function ensureErrorQuantityColumns(client) {
  await client.query(`
    ALTER TABLE errores_detectados
      ADD COLUMN IF NOT EXISTS cantidad_cajas_enteras INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS cantidad_unidades_sueltas INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS unidades_por_caja INTEGER NOT NULL DEFAULT 0
  `);
}

async function ensureCamionesColumns(client) {
  await client.query(
    `ALTER TABLE camiones
      ADD COLUMN IF NOT EXISTS tipo_camion VARCHAR(20) NOT NULL DEFAULT 'normal',
      ADD COLUMN IF NOT EXISTS origen_sucursal_id BIGINT REFERENCES sucursales(id)`
  );
}

async function handleGet(req, res) {
  const context = resolveRequestContext(req);
  ensureDashboardAccess(context);

  const url = getUrl(req);
  const rawSucursal = url.searchParams.get("sucursal");
  const sucursalCode = resolveEffectiveSucursalCode(context, rawSucursal, { requiredForAdmin: true });
  const period = parseYearMonth(url);

  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await ensurePreventaColumns(client);
    await ensureSampleTripColumn(client);
    await ensureErrorQuantityColumns(client);
    await ensureCamionesColumns(client);
    const sucursal = await findSucursalByCode(client, sucursalCode);
    if (!sucursal) {
      throw createHttpError(404, "Sucursal no encontrada");
    }
    await setDbContext(client, context, sucursal.id);

    const preventaRowsResult = await client.query(
      `SELECT
         fecha_preventa::TEXT AS fecha,
         fuente,
         detail_json
       FROM preventa_beta_fuentes
       WHERE sucursal_id = $1
         AND fecha_preventa >= $2::DATE
         AND fecha_preventa < $3::DATE
         AND deleted_at IS NULL`,
      [sucursal.id, period.from, period.to]
    );
    const legacyTargetRowsResult = await client.query(
      `SELECT
         fecha_preventa::TEXT AS fecha,
         camiones_programados,
         segundos_viajes_programados,
         tickets_preventa
       FROM preventa_objetivos
       WHERE sucursal_id = $1
         AND fecha_preventa >= $2::DATE
         AND fecha_preventa < $3::DATE`,
      [sucursal.id, period.from, period.to]
    );
    const specialTrucksResult = await client.query(
      `SELECT numero_camion
         FROM camiones
        WHERE sucursal_id = $1
          AND activo = TRUE
          AND COALESCE(tipo_camion, 'normal') = 'especial'`,
      [sucursal.id]
    );
    const specialTruckSet = new Set(
      specialTrucksResult.rows.map((row) => String(row.numero_camion || "").trim()).filter(Boolean)
    );
    const targetsByDate = buildPreventaTargetsByDate(preventaRowsResult.rows, legacyTargetRowsResult.rows, specialTruckSet);
    const sampleDatesResult = await client.query(
      `SELECT DISTINCT fecha_preventa::TEXT AS fecha
       FROM muestras_camiones
       WHERE sucursal_id = $1
         AND fecha_preventa >= $2::DATE
         AND fecha_preventa < $3::DATE`,
      [sucursal.id, period.from, period.to]
    );
    const configuredTargetEntries = Array.from(targetsByDate.entries())
      .filter(([fecha, target]) => cleanString(fecha) && target?.hasAnyData)
      .sort((left, right) => left[0].localeCompare(right[0]));
    const sampleDates = sampleDatesResult.rows
      .map((row) => cleanString(row.fecha))
      .filter(Boolean);
    const dayBaseDates = Array.from(new Set([
      ...configuredTargetEntries.map(([fecha]) => fecha),
      ...sampleDates,
    ])).sort();
    const diasBase = dayBaseDates.length;

    if (diasBase === 0) {
      await client.query("COMMIT");
      return sendJson(res, 200, {
        ok: true,
        hasData: false,
        scope: {
          rol: context.role,
          sucursal: sucursal.codigo,
          year: period.year,
          month: period.month,
        },
        summary: {
          average: {},
          accumulated: {},
        },
        charts: {
          average: {
            muestrasPorTurno: [],
            tiposError: [],
            tiposErrorValor: {},
          },
          accumulated: {
            muestrasPorTurno: [],
            tiposError: [],
            tiposErrorValor: {},
          },
          shared: {
            topPickings: [],
            topPickingsDetalles: [],
            camionesMenosMuestras: [],
            camionesMasControlados: [],
            camionesMasErrores: [],
            muestrasPorDia: [],
            errorDetalles: [],
          },
        },
      });
    }

    const dailyMetricsResult = await client.query(
      `WITH sample_tickets AS (
         SELECT
           c.muestra_id,
           COALESCE(SUM(CARDINALITY(c.tickets_contados)), 0)::NUMERIC AS tickets_controlados
         FROM muestras_camiones_cargas c
         JOIN muestras_camiones m ON m.id = c.muestra_id
         WHERE m.sucursal_id = $1
           AND m.fecha_preventa >= $2::DATE
           AND m.fecha_preventa < $3::DATE
         GROUP BY c.muestra_id
       ),
       sample_errors AS (
         SELECT
           m.id AS muestra_id,
           COUNT(e.id)::NUMERIC AS cantidad_errores,
           COALESCE(SUM(e.valor_error), 0)::NUMERIC AS valor_errores
         FROM muestras_camiones m
         LEFT JOIN errores_detectados e ON e.muestra_id = m.id
         WHERE m.sucursal_id = $1
           AND m.fecha_preventa >= $2::DATE
           AND m.fecha_preventa < $3::DATE
         GROUP BY m.id
       )
       SELECT
         m.fecha_preventa::TEXT AS fecha,
         COUNT(*) FILTER (
           WHERE COALESCE(c.tipo_camion, 'normal') <> 'cross_docking'
             AND COALESCE(m.viaje_tipo, 'Primer') = 'Primer'
             AND COALESCE(m.tipo_muestra, 'Total') <> 'Parcial'
         )::NUMERIC AS primeros_viajes_controlados,
         COUNT(*) FILTER (
           WHERE COALESCE(c.tipo_camion, 'normal') <> 'cross_docking'
             AND COALESCE(m.viaje_tipo, 'Primer') = 'Segundo'
             AND COALESCE(m.tipo_muestra, 'Total') <> 'Parcial'
         )::NUMERIC AS segundos_viajes_controlados,
         COUNT(DISTINCT CASE WHEN COALESCE(se.cantidad_errores, 0) > 0 THEN m.camion_id END)::NUMERIC AS camiones_con_errores,
         COALESCE(SUM(se.cantidad_errores), 0)::NUMERIC AS cantidad_errores,
         COALESCE(SUM(se.valor_errores), 0)::NUMERIC AS valor_errores,
         COALESCE(SUM(st.tickets_controlados), 0)::NUMERIC AS tickets_controlados,
         COUNT(*) FILTER (WHERE m.turno = 'Noche')::NUMERIC AS turno_noche,
         COUNT(*) FILTER (WHERE m.turno = 'Tarde')::NUMERIC AS turno_tarde,
         COUNT(*) FILTER (
           WHERE m.turno = 'Noche'
             AND COALESCE(m.tipo_muestra, 'Total') = 'Parcial'
         )::NUMERIC AS turno_noche_parcial,
         COUNT(*) FILTER (
           WHERE m.turno = 'Tarde'
             AND COALESCE(m.tipo_muestra, 'Total') = 'Parcial'
         )::NUMERIC AS turno_tarde_parcial,
         COUNT(*)::NUMERIC AS cantidad_muestras
       FROM muestras_camiones m
       JOIN camiones c ON c.id = m.camion_id
       LEFT JOIN sample_tickets st ON st.muestra_id = m.id
       LEFT JOIN sample_errors se ON se.muestra_id = m.id
       WHERE m.sucursal_id = $1
         AND m.fecha_preventa >= $2::DATE
         AND m.fecha_preventa < $3::DATE
       GROUP BY 1
       ORDER BY 1`,
      [sucursal.id, period.from, period.to]
    );
    const dailyMetricsByDate = new Map(
      dailyMetricsResult.rows.map((row) => [
        cleanString(row.fecha),
        {
          primerosViajesControlados: Number(row.primeros_viajes_controlados || 0),
          segundosViajesControlados: Number(row.segundos_viajes_controlados || 0),
          camionesConErrores: Number(row.camiones_con_errores || 0),
          cantidadErrores: Number(row.cantidad_errores || 0),
          valorErrores: Number(row.valor_errores || 0),
          ticketsControlados: Number(row.tickets_controlados || 0),
          turnoNoche: Number(row.turno_noche || 0),
          turnoTarde: Number(row.turno_tarde || 0),
          turnoNocheParcial: Number(row.turno_noche_parcial || 0),
          turnoTardeParcial: Number(row.turno_tarde_parcial || 0),
          cantidadMuestras: Number(row.cantidad_muestras || 0),
        },
      ])
    );
    const diasConfigurados = configuredTargetEntries.length;
    const aggregatedTargets = configuredTargetEntries.reduce((acc, [, item]) => {
      acc.primeros += Number(item?.primerosViajesProgramados || 0);
      acc.segundos += Number(item?.segundosViajesProgramados || 0);
      acc.tickets += Number(item?.ticketsPreventa || 0);
      return acc;
    }, { primeros: 0, segundos: 0, tickets: 0 });
    const aggregatedActuals = dayBaseDates.reduce((acc, fecha) => {
      const metrics = dailyMetricsByDate.get(fecha) || EMPTY_DAILY_METRICS;
      acc.primerosViajesControlados += Number(metrics.primerosViajesControlados || 0);
      acc.segundosViajesControlados += Number(metrics.segundosViajesControlados || 0);
      acc.camionesConErrores += Number(metrics.camionesConErrores || 0);
      acc.cantidadErrores += Number(metrics.cantidadErrores || 0);
      acc.valorErrores += Number(metrics.valorErrores || 0);
      acc.ticketsControlados += Number(metrics.ticketsControlados || 0);
      acc.turnoNoche += Number(metrics.turnoNoche || 0);
      acc.turnoTarde += Number(metrics.turnoTarde || 0);
      acc.turnoNocheParcial += Number(metrics.turnoNocheParcial || 0);
      acc.turnoTardeParcial += Number(metrics.turnoTardeParcial || 0);
      return acc;
    }, {
      primerosViajesControlados: 0,
      segundosViajesControlados: 0,
      camionesConErrores: 0,
      cantidadErrores: 0,
      valorErrores: 0,
      ticketsControlados: 0,
      turnoNoche: 0,
      turnoTarde: 0,
      turnoNocheParcial: 0,
      turnoTardeParcial: 0,
    });
    const primerosViajesProgramadosPromedio = diasConfigurados > 0 ? aggregatedTargets.primeros / diasConfigurados : null;
    const segundosViajesProgramadosPromedio = diasConfigurados > 0 ? aggregatedTargets.segundos / diasConfigurados : null;
    const ticketsPreventaPromedio = diasConfigurados > 0 ? aggregatedTargets.tickets / diasConfigurados : null;
    const camionesProgramadosPendiente = diasConfigurados === 0;
    const ticketsPreventaPendiente = diasConfigurados === 0;
    const primerosViajesControladosPromedio = diasBase > 0 ? aggregatedActuals.primerosViajesControlados / diasBase : 0;
    const segundosViajesControladosPromedio = diasBase > 0 ? aggregatedActuals.segundosViajesControlados / diasBase : 0;
    const camionesConErroresPromedio = diasBase > 0 ? aggregatedActuals.camionesConErrores / diasBase : 0;
    const cantidadErroresPromedio = diasBase > 0 ? aggregatedActuals.cantidadErrores / diasBase : 0;
    const ticketsControladosPromedio = diasBase > 0 ? aggregatedActuals.ticketsControlados / diasBase : 0;
    const valorErroresPromedio = diasBase > 0 ? aggregatedActuals.valorErrores / diasBase : 0;
    const primerosViajesProgramadosAcumulado = diasConfigurados > 0 ? aggregatedTargets.primeros : null;
    const segundosViajesProgramadosAcumulado = diasConfigurados > 0 ? aggregatedTargets.segundos : null;
    const ticketsPreventaAcumulado = diasConfigurados > 0 ? aggregatedTargets.tickets : null;
    const primerosViajesControladosAcumulado = aggregatedActuals.primerosViajesControlados;
    const segundosViajesControladosAcumulado = aggregatedActuals.segundosViajesControlados;
    const camionesConErroresAcumulado = aggregatedActuals.camionesConErrores;
    const cantidadErroresAcumulado = aggregatedActuals.cantidadErrores;
    const ticketsControladosAcumulado = aggregatedActuals.ticketsControlados;
    const valorErroresAcumulado = aggregatedActuals.valorErrores;
    const muestrasPorTurno = [
      {
        turno: "Noche",
        cantidad: diasBase > 0 ? aggregatedActuals.turnoNoche / diasBase : 0,
        cantidadParcial: diasBase > 0 ? aggregatedActuals.turnoNocheParcial / diasBase : 0,
      },
      {
        turno: "Tarde",
        cantidad: diasBase > 0 ? aggregatedActuals.turnoTarde / diasBase : 0,
        cantidadParcial: diasBase > 0 ? aggregatedActuals.turnoTardeParcial / diasBase : 0,
      },
    ];

    const tiposErrorAccumulatedResult = await client.query(
      `SELECT
         COALESCE(t.nombre, 'Sin clasificar') AS tipo,
         COUNT(*)::INT AS cantidad
       FROM errores_detectados e
       JOIN muestras_camiones m ON m.id = e.muestra_id
       LEFT JOIN tipos_error t ON t.id = e.tipo_error_id
       WHERE m.sucursal_id = $1
         AND m.fecha_preventa >= $2::DATE
         AND m.fecha_preventa < $3::DATE
       GROUP BY 1
       ORDER BY 2 DESC, 1 ASC`,
      [sucursal.id, period.from, period.to]
    );
    const tiposErrorAccumulated = tiposErrorAccumulatedResult.rows.map((row) => ({
      tipo: row.tipo,
      cantidad: Number(row.cantidad || 0),
    }));
    const tiposErrorAverage = tiposErrorAccumulated.map((row) => ({
      tipo: row.tipo,
      cantidad: diasBase > 0 ? Number(row.cantidad || 0) / diasBase : 0,
    }));

    const tiposErrorValorAccumulatedResult = await client.query(
      `SELECT
         COALESCE(SUM(e.valor_error) FILTER (WHERE LOWER(BTRIM(COALESCE(t.nombre, ''))) = 'faltante'), 0)::NUMERIC AS valor_faltante,
         COALESCE(SUM(e.valor_error) FILTER (WHERE LOWER(BTRIM(COALESCE(t.nombre, ''))) = 'sobrante'), 0)::NUMERIC AS valor_sobrante,
         COALESCE(SUM(e.valor_error) FILTER (
           WHERE LOWER(BTRIM(COALESCE(t.nombre, ''))) IN ('pallet sin certificar', 'pallet_sin_certificar')
         ), 0)::NUMERIC AS valor_pallet_sin_certificar
       FROM errores_detectados e
       JOIN muestras_camiones m ON m.id = e.muestra_id
       LEFT JOIN tipos_error t ON t.id = e.tipo_error_id
       WHERE m.sucursal_id = $1
         AND m.fecha_preventa >= $2::DATE
         AND m.fecha_preventa < $3::DATE`,
      [sucursal.id, period.from, period.to]
    );
    const tiposErrorValorAccumulated = {
      faltante: Number(tiposErrorValorAccumulatedResult.rows[0]?.valor_faltante || 0),
      sobrante: Number(tiposErrorValorAccumulatedResult.rows[0]?.valor_sobrante || 0),
      palletSinCertificar: Number(tiposErrorValorAccumulatedResult.rows[0]?.valor_pallet_sin_certificar || 0),
    };
    const tiposErrorValorAverage = {
      faltante: diasBase > 0 ? tiposErrorValorAccumulated.faltante / diasBase : 0,
      sobrante: diasBase > 0 ? tiposErrorValorAccumulated.sobrante / diasBase : 0,
      palletSinCertificar: diasBase > 0 ? tiposErrorValorAccumulated.palletSinCertificar / diasBase : 0,
    };

    const errorDetallesResult = await client.query(
      `SELECT
         COALESCE(NULLIF(BTRIM(u.nombre), ''), NULLIF(BTRIM(m.created_by_username), ''), 'Sin responsable') AS responsable,
         COALESCE(t.nombre, 'Sin clasificar') AS tipo,
         COALESCE(e.codigo_producto, '') AS codigo_producto,
         COALESCE(e.descripcion_producto, 'Sin descripción') AS descripcion_producto,
         COALESCE(e.valor_error, 0)::NUMERIC AS valor_error,
         COALESCE(e.cantidad_cajas, 0)::NUMERIC AS cantidad_cajas,
         COALESCE(e.cantidad_cajas_enteras, 0)::INT AS cantidad_cajas_enteras,
         COALESCE(e.cantidad_unidades_sueltas, 0)::INT AS cantidad_unidades_sueltas,
         COALESCE(e.unidades_por_caja, 0)::INT AS unidades_por_caja,
         COALESCE(e.picking_nombre, '') AS picking_nombre,
         COALESCE(e.pallet_numero, 0)::INT AS pallet_numero,
         COALESCE(mc.numero_carga, '') AS numero_carga,
         COALESCE(m.muestra_codigo, '') AS muestra_codigo,
         COALESCE(c.numero_camion, '') AS numero_camion
       FROM errores_detectados e
       JOIN muestras_camiones m ON m.id = e.muestra_id
       LEFT JOIN usuarios u ON u.id = m.created_by
       LEFT JOIN tipos_error t ON t.id = e.tipo_error_id
       LEFT JOIN muestras_camiones_cargas mc ON mc.id = e.carga_id
       LEFT JOIN camiones c ON c.id = m.camion_id
       WHERE m.sucursal_id = $1
         AND m.fecha_preventa >= $2::DATE
         AND m.fecha_preventa < $3::DATE
       ORDER BY e.valor_error DESC, responsable ASC, e.codigo_producto ASC, e.id ASC`,
      [sucursal.id, period.from, period.to]
    );
    const errorDetalles = errorDetallesResult.rows.map((row) => ({
      responsable: row.responsable,
      tipo: row.tipo,
      codigo: row.codigo_producto,
      descripcion: row.descripcion_producto,
      valorError: Number(row.valor_error || 0),
      cantidadCajas: Number(row.cantidad_cajas || 0),
      cantidadCajasEnteras: Number(row.cantidad_cajas_enteras || 0),
      cantidadUnidadesSueltas: Number(row.cantidad_unidades_sueltas || 0),
      unidadesPorCaja: Number(row.unidades_por_caja || 0),
      picking: row.picking_nombre,
      pallet: Number(row.pallet_numero || 0),
      numeroCarga: row.numero_carga,
      muestraCodigo: row.muestra_codigo,
      camion: row.numero_camion,
    }));

    const topPickingsDetalles = errorDetalles.map((detail) => ({
      ...detail,
    }));

    const topPickingsResult = await client.query(
      `SELECT
         COALESCE(NULLIF(BTRIM(e.picking_nombre), ''), 'Sin picking') AS picking,
         COUNT(*)::INT AS cantidad,
         COUNT(*) FILTER (WHERE LOWER(BTRIM(COALESCE(t.nombre, ''))) = 'sobrante')::INT AS sobrante_cantidad,
         COUNT(*) FILTER (WHERE LOWER(BTRIM(COALESCE(t.nombre, ''))) = 'faltante')::INT AS faltante_cantidad,
         COUNT(*) FILTER (
           WHERE LOWER(BTRIM(COALESCE(t.nombre, ''))) IN ('pallet sin certificar', 'pallet_sin_certificar')
         )::INT AS pallet_sin_certificar_cantidad
       FROM errores_detectados e
       JOIN muestras_camiones m ON m.id = e.muestra_id
       LEFT JOIN tipos_error t ON t.id = e.tipo_error_id
       WHERE m.sucursal_id = $1
         AND m.fecha_preventa >= $2::DATE
         AND m.fecha_preventa < $3::DATE
       GROUP BY 1
       ORDER BY 2 DESC, 1 ASC
       LIMIT 10`,
      [sucursal.id, period.from, period.to]
    );
    const topPickings = topPickingsResult.rows.map((row) => ({
      picking: row.picking,
      cantidad: Number(row.cantidad || 0),
      sobranteCantidad: Number(row.sobrante_cantidad || 0),
      faltanteCantidad: Number(row.faltante_cantidad || 0),
      palletSinCertificarCantidad: Number(row.pallet_sin_certificar_cantidad || 0),
    }));

    const camionesMenosMuestrasResult = await client.query(
      `WITH active_trucks AS (
         SELECT
           c.id,
           c.sucursal_id,
           c.numero_camion,
           LEAST(c.created_at::DATE, COALESCE(h.fecha_primer_registro, c.created_at::DATE)) AS fecha_inicio_control
         FROM camiones c
         LEFT JOIN LATERAL (
           SELECT MIN(ch.created_at::DATE) AS fecha_primer_registro
           FROM camiones ch
           WHERE ch.sucursal_id = c.sucursal_id
             AND ch.numero_camion = c.numero_camion
         ) h ON TRUE
         WHERE c.sucursal_id = $1
           AND c.activo = TRUE
       )
       SELECT
         c.numero_camion,
         GREATEST($2::DATE, c.fecha_inicio_control)::TEXT AS fecha_inicio_control,
         COALESCE(x.cantidad, 0)::INT AS cantidad_muestras,
         COALESCE(y.fechas_muestra, ARRAY[]::TEXT[]) AS fechas_muestra
       FROM active_trucks c
       LEFT JOIN LATERAL (
         SELECT COUNT(*)::INT AS cantidad
         FROM muestras_camiones m
         JOIN camiones cm ON cm.id = m.camion_id
         WHERE m.sucursal_id = $1
           AND cm.sucursal_id = c.sucursal_id
           AND cm.numero_camion = c.numero_camion
           AND m.fecha_preventa >= GREATEST($2::DATE, c.fecha_inicio_control)
           AND m.fecha_preventa < $3::DATE
       ) x ON TRUE
       LEFT JOIN LATERAL (
         SELECT ARRAY_AGG(
                  DISTINCT TO_CHAR(m.fecha_preventa, 'YYYY-MM-DD')
                  ORDER BY TO_CHAR(m.fecha_preventa, 'YYYY-MM-DD')
                ) AS fechas_muestra
         FROM muestras_camiones m
         JOIN camiones cm ON cm.id = m.camion_id
         WHERE m.sucursal_id = $1
           AND cm.sucursal_id = c.sucursal_id
           AND cm.numero_camion = c.numero_camion
           AND m.fecha_preventa >= GREATEST($2::DATE, c.fecha_inicio_control)
           AND m.fecha_preventa < $3::DATE
       ) y ON TRUE
       ORDER BY c.numero_camion ASC`,
      [sucursal.id, period.from, period.to]
    );
    const camionesMenosMuestras = camionesMenosMuestrasResult.rows.map((row) => ({
      camion: row.numero_camion,
      cantidadMuestras: Number(row.cantidad_muestras || 0),
      fechasMuestra: Array.isArray(row.fechas_muestra) ? row.fechas_muestra : [],
      fechaInicioControl: row.fecha_inicio_control || "",
    }));

    const camionesMasControladosResult = await client.query(
      `SELECT
         c.numero_camion,
         COUNT(m.id)::INT AS cantidad_controles
       FROM camiones c
       JOIN muestras_camiones m
         ON m.camion_id = c.id
        AND m.sucursal_id = c.sucursal_id
       WHERE c.sucursal_id = $1
         AND m.fecha_preventa >= $2::DATE
         AND m.fecha_preventa < $3::DATE
       GROUP BY c.numero_camion
       ORDER BY cantidad_controles DESC, c.numero_camion ASC
       LIMIT 5`,
      [sucursal.id, period.from, period.to]
    );
    const camionesMasControlados = camionesMasControladosResult.rows.map((row) => ({
      camion: row.numero_camion,
      cantidadControles: Number(row.cantidad_controles || 0),
    }));

    const camionesMasErroresResult = await client.query(
      `SELECT
         c.numero_camion,
         COUNT(e.id)::INT AS cantidad_errores
       FROM camiones c
       JOIN muestras_camiones m
         ON m.camion_id = c.id
        AND m.sucursal_id = c.sucursal_id
       JOIN errores_detectados e ON e.muestra_id = m.id
       WHERE c.sucursal_id = $1
         AND m.fecha_preventa >= $2::DATE
         AND m.fecha_preventa < $3::DATE
       GROUP BY c.numero_camion
       ORDER BY cantidad_errores DESC, c.numero_camion ASC
       LIMIT 10`,
      [sucursal.id, period.from, period.to]
    );
    const camionesMasErrores = camionesMasErroresResult.rows.map((row) => ({
      camion: row.numero_camion,
      cantidadErrores: Number(row.cantidad_errores || 0),
    }));

    const maxDayBaseDate = dayBaseDates[dayBaseDates.length - 1] || period.from;
    const muestrasPorDia = buildCalendarDates(period.from, maxDayBaseDate).map((fecha) => {
      const target = targetsByDate.get(fecha);
      const metrics = dailyMetricsByDate.get(fecha) || EMPTY_DAILY_METRICS;
      return {
        fecha,
        cantidadMuestras: Number(metrics.cantidadMuestras || 0),
        turnoTarde: Number(metrics.turnoTarde || 0),
        turnoNoche: Number(metrics.turnoNoche || 0),
        errores: Number(metrics.cantidadErrores || 0),
        viajesProgramados: target
          ? Number(target.primerosViajesProgramados || 0) + Number(target.segundosViajesProgramados || 0)
          : 0,
      };
    });

    const muestrasPorTurnoAccumulated = [
      {
        turno: "Noche",
        cantidad: aggregatedActuals.turnoNoche,
        cantidadParcial: aggregatedActuals.turnoNocheParcial,
      },
      {
        turno: "Tarde",
        cantidad: aggregatedActuals.turnoTarde,
        cantidadParcial: aggregatedActuals.turnoTardeParcial,
      },
    ];

    await client.query("COMMIT");

    return sendJson(res, 200, {
      ok: true,
      hasData: true,
      scope: {
        rol: context.role,
        sucursal: sucursal.codigo,
        year: period.year,
        month: period.month,
      },
      summary: {
        average: {
          primerosViajesProgramados: primerosViajesProgramadosPromedio,
          primerosViajesControlados: primerosViajesControladosPromedio,
          porcentajePrimerosViajesControlados: toPercent(primerosViajesControladosPromedio, primerosViajesProgramadosPromedio),
          segundosViajesProgramados: segundosViajesProgramadosPromedio,
          segundosViajesControlados: segundosViajesControladosPromedio,
          porcentajeSegundosViajesControlados: toPercent(segundosViajesControladosPromedio, segundosViajesProgramadosPromedio),
          camionesProgramados: primerosViajesProgramadosPromedio,
          camionesProgramadosPendiente,
          camionesControlados: primerosViajesControladosPromedio,
          camionesConErrores: camionesConErroresPromedio,
          cantidadErrores: cantidadErroresPromedio,
          porcentajeCamionesRevisados: toPercent(primerosViajesControladosPromedio, primerosViajesProgramadosPromedio),
          porcentajeErrorCamionesControlados: toPercent(camionesConErroresPromedio, primerosViajesControladosPromedio),
          ticketsPreventa: ticketsPreventaPromedio,
          ticketsPreventaPendiente,
          ticketsControlados: ticketsControladosPromedio,
          porcentajeTicketsControlados: toPercent(ticketsControladosPromedio, ticketsPreventaPromedio),
          valorErrores: valorErroresPromedio,
          diasConDatos: diasBase,
        },
        accumulated: {
          primerosViajesProgramados: primerosViajesProgramadosAcumulado,
          primerosViajesControlados: primerosViajesControladosAcumulado,
          porcentajePrimerosViajesControlados: toPercent(primerosViajesControladosAcumulado, primerosViajesProgramadosAcumulado),
          segundosViajesProgramados: segundosViajesProgramadosAcumulado,
          segundosViajesControlados: segundosViajesControladosAcumulado,
          porcentajeSegundosViajesControlados: toPercent(segundosViajesControladosAcumulado, segundosViajesProgramadosAcumulado),
          camionesProgramados: primerosViajesProgramadosAcumulado,
          camionesProgramadosPendiente,
          camionesControlados: primerosViajesControladosAcumulado,
          camionesConErrores: camionesConErroresAcumulado,
          cantidadErrores: cantidadErroresAcumulado,
          porcentajeCamionesRevisados: toPercent(primerosViajesControladosAcumulado, primerosViajesProgramadosAcumulado),
          porcentajeErrorCamionesControlados: toPercent(camionesConErroresAcumulado, primerosViajesControladosAcumulado),
          ticketsPreventa: ticketsPreventaAcumulado,
          ticketsPreventaPendiente,
          ticketsControlados: ticketsControladosAcumulado,
          porcentajeTicketsControlados: toPercent(ticketsControladosAcumulado, ticketsPreventaAcumulado),
          valorErrores: valorErroresAcumulado,
          diasConDatos: diasBase,
        },
      },
      charts: {
        average: {
          muestrasPorTurno,
          tiposError: tiposErrorAverage,
          tiposErrorValor: tiposErrorValorAverage,
        },
        accumulated: {
          muestrasPorTurno: muestrasPorTurnoAccumulated,
          tiposError: tiposErrorAccumulated,
          tiposErrorValor: tiposErrorValorAccumulated,
        },
        shared: {
          topPickings,
          topPickingsDetalles,
          camionesMenosMuestras,
          camionesMasControlados,
          camionesMasErrores,
          muestrasPorDia,
          errorDetalles,
        },
      },
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => null);
    logApiError({
      req,
      context,
      area: "dashboard.monthly.get",
      error,
      extra: { sucursal: sucursalCode, year: period?.year, month: period?.month },
    });
    const statusCode = Number(error?.statusCode) || 500;
    return sendJson(res, statusCode, {
      ok: false,
      error: statusCode >= 500 ? "No se pudo construir dashboard mensual" : error.message,
      detail: error.message,
    });
  } finally {
    client.release();
  }
}

module.exports = async function monthlyDashboardHandler(req, res) {
  if (req.method !== "GET") {
    return methodNotAllowed(res, ["GET"]);
  }

  if (!process.env.DATABASE_URL) {
    return sendJson(res, 503, {
      ok: false,
      error: "DATABASE_URL no configurado",
    });
  }

  try {
    if (await maybeHandleSupervision(req, res, "monthly")) {
      return;
    }
    return await handleGet(req, res);
  } catch (error) {
    logApiError({ req, area: "dashboard.monthly.handler", error });
    const statusCode = Number(error?.statusCode) || 500;
    return sendJson(res, statusCode, {
      ok: false,
      error: statusCode >= 500 ? "Error inesperado en dashboard mensual" : error.message,
      detail: error.message,
    });
  }
};
