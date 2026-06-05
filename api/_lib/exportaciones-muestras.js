const { getPool } = require("./db");
const { getUrl, methodNotAllowed, sendJson } = require("./http");
const { logApiError } = require("./logger");
const {
  cleanString,
  createHttpError,
  findSucursalByCode,
  resolveEffectiveSucursalCode,
  resolveRequestContext,
  setDbContext,
} = require("./security");

const EXPORT_ROLES = new Set(["admin", "jefe", "jefe_sucursal"]);
const MONTH_NAMES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

const CONTROL_HEADERS = [
  "Fecha preventa",
  "Mes",
  "Camion",
  "Turno",
  "Tipo muestra",
  "Detecto errores",
  "Total cargas",
  "Total de tickets",
  "Tickets contados",
  "Total errores",
  "Valor errores",
  "Controlado por",
];

const LOAD_HEADERS = [
  "Fecha preventa",
  "Sucursal codigo",
  "Codigo muestra",
  "Camion",
  "Turno",
  "Tipo muestra",
  "Orden carga",
  "Numero carga",
  "Tickets declarados carga",
  "Tickets contados cantidad",
  "Tickets contados detalle",
  "Errores en carga",
  "Valor errores carga",
];

const ERROR_HEADERS = [
  "Fecha preventa",
  "Mes",
  "Camion",
  "Turno",
  "Codigo producto",
  "Descripcion producto",
  "Familia",
  "Tipo error",
  "Picking",
  "Cantidad de cajas",
  "Valor error",
  "Registrado por",
];

const DICTIONARY_ROWS = [
  ["KPIs", "Resumen ejecutivo", "Lectura general del periodo exportado para revision de jefatura."],
  ["KPIs", "Comparacion mensual general", "Totales por mes para comparar controles, tickets, errores y valor."],
  ["KPIs", "Grafico", "Barras simples dentro de la celda para comparar rapidamente el peso relativo."],
  ["Controles", "Fecha preventa", "Fecha operativa del control de muestra."],
  ["Controles", "Mes", "Nombre del mes de la fecha preventa."],
  ["Controles", "Camion", "Numero de camion revisado."],
  ["Controles", "Tipo muestra", "Total o Parcial segun el control realizado."],
  ["Controles", "Total de tickets", "Suma de tickets declarados en las cargas del control."],
  ["Controles", "Tickets contados", "Cantidad de tickets marcados como contados en las cargas."],
  ["Controles", "Controlado por", "Usuario que registro el control de muestra."],
  ["Cargas", "Numero carga", "Identificador de la carga revisada dentro de la muestra."],
  ["Cargas", "Tickets contados detalle", "Listado de tickets marcados como contados en esa carga."],
  ["Errores", "Codigo producto", "Codigo maestro usado al registrar el error."],
  ["Errores", "Familia", "Familia del producto tomada desde el catalogo maestro."],
  ["Errores", "Picking", "Responsable de picking asociado al error."],
  ["Errores", "Mes", "Nombre del mes de la fecha preventa."],
  ["Errores", "Cantidad de cajas", "Cantidad total valorizada como cajas."],
  ["Errores", "Valor error", "Valor economico guardado para el error."],
];

function isIsoDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(cleanString(value));
}

function ensureExportAccess(context) {
  if (context.authSource === "header") {
    throw createHttpError(401, "Sesión requerida para exportaciones");
  }
  if (!EXPORT_ROLES.has(context.role)) {
    throw createHttpError(403, "Exportaciones disponible solo para admin o jefe de sucursal");
  }
}

function toNumber(value) {
  const next = Number(value);
  return Number.isFinite(next) ? next : 0;
}

function rowWithHeaders(headers, row) {
  return Object.fromEntries(headers.map((header) => [header, row[header] ?? ""]));
}

function roundNumber(value, decimals = 1) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  const factor = 10 ** decimals;
  return Math.round(number * factor) / factor;
}

function percent(part, total) {
  const denominator = Number(total);
  if (!Number.isFinite(denominator) || denominator <= 0) return 0;
  return roundNumber((Number(part || 0) / denominator) * 100, 1);
}

function changePercent(current, previous) {
  const prev = Number(previous || 0);
  if (!Number.isFinite(prev) || prev <= 0) return "";
  return roundNumber(((Number(current || 0) - prev) / prev) * 100, 1);
}

function monthKeyFromDate(value) {
  const text = cleanString(value);
  return /^\d{4}-\d{2}/.test(text) ? text.slice(0, 7) : "Sin mes";
}

function monthNameFromKey(monthKey) {
  if (!/^\d{4}-\d{2}$/.test(cleanString(monthKey))) return "Sin mes";
  const monthIndex = Number(monthKey.slice(5, 7)) - 1;
  return MONTH_NAMES[monthIndex] || "Sin mes";
}

function monthNameFromDate(value) {
  return monthNameFromKey(monthKeyFromDate(value));
}

function buildMonthLabels(months) {
  const years = new Set(months.filter((month) => /^\d{4}-\d{2}$/.test(month)).map((month) => month.slice(0, 4)));
  const includeYear = years.size > 1;
  return new Map(months.map((month) => {
    if (!/^\d{4}-\d{2}$/.test(month)) return [month, "Sin mes"];
    const name = monthNameFromKey(month);
    return [month, includeYear ? `${name} ${month.slice(0, 4)}` : name];
  }));
}

function safeLabel(value, fallback = "Sin dato") {
  return cleanString(value) || fallback;
}

function makeMetric() {
  return {
    controles: 0,
    cargas: 0,
    tickets: 0,
    ticketsContados: 0,
    errores: 0,
    valor: 0,
    controlesConError: 0,
    cajas: 0,
  };
}

function addMetric(target, values = {}) {
  target.controles += Number(values.controles || 0);
  target.cargas += Number(values.cargas || 0);
  target.tickets += Number(values.tickets || 0);
  target.ticketsContados += Number(values.ticketsContados || 0);
  target.errores += Number(values.errores || 0);
  target.valor += Number(values.valor || 0);
  target.controlesConError += Number(values.controlesConError || 0);
  target.cajas += Number(values.cajas || 0);
  return target;
}

function getMapMetric(map, key) {
  const mapKey = safeLabel(key);
  if (!map.has(mapKey)) map.set(mapKey, makeMetric());
  return map.get(mapKey);
}

function getNamedMetric(map, key, extra = {}) {
  const mapKey = safeLabel(key);
  if (!map.has(mapKey)) {
    map.set(mapKey, {
      label: mapKey,
      months: new Map(),
      ...makeMetric(),
      ...extra,
    });
  }
  return map.get(mapKey);
}

function getNamedMonthMetric(entry, month) {
  const key = safeLabel(month, "Sin mes");
  if (!entry.months.has(key)) entry.months.set(key, makeMetric());
  return entry.months.get(key);
}

function textBar(value, maxValue, width = 18) {
  const number = Number(value || 0);
  const max = Number(maxValue || 0);
  if (!Number.isFinite(number) || !Number.isFinite(max) || number <= 0 || max <= 0) return "";
  const length = Math.max(1, Math.round((number / max) * width));
  return "#".repeat(length);
}

function topLabelByMetric(metricMap, field) {
  const [first] = [...metricMap.values()].sort((a, b) => Number(b[field] || 0) - Number(a[field] || 0));
  return first?.label || "";
}

function topMonthFromEntry(entry, field) {
  const [first] = [...entry.months.entries()].sort((a, b) => Number(b[1][field] || 0) - Number(a[1][field] || 0));
  return first?.[0] || "";
}

function sortByFields(items, fields) {
  return [...items].sort((a, b) => {
    for (const field of fields) {
      const diff = Number(b[field] || 0) - Number(a[field] || 0);
      if (diff !== 0) return diff;
    }
    return cleanString(a.label).localeCompare(cleanString(b.label), "es");
  });
}

function buildKpiSections(controles, cargas, errores) {
  const monthsSet = new Set();
  const byMonth = new Map();
  const byTurnMonth = new Map();
  const byTruck = new Map();
  const byErrorType = new Map();
  const byFamily = new Map();
  const byPicking = new Map();
  const byProduct = new Map();
  const totals = makeMetric();

  controles.forEach((row) => {
    const month = monthKeyFromDate(row["Fecha preventa"]);
    monthsSet.add(month);
    const metricValues = {
      controles: 1,
      cargas: row["Total cargas"],
      tickets: row["Total de tickets"],
      ticketsContados: row["Tickets contados"],
      errores: row["Total errores"],
      valor: row["Valor errores"],
      controlesConError: cleanString(row["Detecto errores"]).toUpperCase() === "SI" ? 1 : 0,
    };

    addMetric(totals, metricValues);
    addMetric(getMapMetric(byMonth, month), metricValues);

    const turnEntry = getNamedMetric(byTurnMonth, `${month} | ${safeLabel(row.Turno)}`, {
      month,
      turno: safeLabel(row.Turno),
    });
    addMetric(turnEntry, metricValues);

    const truckEntry = getNamedMetric(byTruck, row.Camion, {
      camion: safeLabel(row.Camion),
    });
    addMetric(truckEntry, metricValues);
  });

  cargas.forEach((row) => {
    const month = monthKeyFromDate(row["Fecha preventa"]);
    monthsSet.add(month);
  });

  errores.forEach((row) => {
    const month = monthKeyFromDate(row["Fecha preventa"]);
    monthsSet.add(month);
    const metricValues = {
      errores: 1,
      valor: row["Valor error"],
      cajas: row["Cantidad de cajas"],
    };

    const errorTypeEntry = getNamedMetric(byErrorType, row["Tipo error"]);
    addMetric(errorTypeEntry, metricValues);
    addMetric(getNamedMonthMetric(errorTypeEntry, month), metricValues);

    const familyEntry = getNamedMetric(byFamily, row.Familia);
    addMetric(familyEntry, metricValues);
    addMetric(getNamedMonthMetric(familyEntry, month), metricValues);

    const pickingEntry = getNamedMetric(byPicking, row.Picking);
    addMetric(pickingEntry, metricValues);
    addMetric(getNamedMonthMetric(pickingEntry, month), metricValues);

    const productKey = `${safeLabel(row["Codigo producto"])} | ${safeLabel(row["Descripcion producto"])}`;
    const productEntry = getNamedMetric(byProduct, productKey, {
      codigo: safeLabel(row["Codigo producto"]),
      descripcion: safeLabel(row["Descripcion producto"]),
      familia: safeLabel(row.Familia),
    });
    addMetric(productEntry, metricValues);
    addMetric(getNamedMonthMetric(productEntry, month), metricValues);
  });

  const months = [...monthsSet].sort();
  const monthLabels = buildMonthLabels(months);
  const monthly = months.map((month) => ({ month, metric: byMonth.get(month) || makeMetric() }));
  const maxMonthlyValue = Math.max(...monthly.map((item) => item.metric.valor), 0);
  const maxMonthlyErrors = Math.max(...monthly.map((item) => item.metric.errores), 0);
  const maxMonthlyTickets = Math.max(...monthly.map((item) => item.metric.tickets), 0);
  const maxTurnControls = Math.max(...[...byTurnMonth.values()].map((item) => item.controles), 0);

  const errorTypeTop = sortByFields([...byErrorType.values()], ["errores", "valor"]).slice(0, 10);
  const familyTop = sortByFields([...byFamily.values()], ["valor", "errores"]).slice(0, 10);
  const pickingTop = sortByFields([...byPicking.values()], ["errores", "valor"]).slice(0, 10);
  const truckTop = sortByFields([...byTruck.values()], ["valor", "errores", "controles"]).slice(0, 10);
  const productTop = sortByFields([...byProduct.values()], ["errores", "valor"]).slice(0, 10);

  const maxErrorType = Math.max(...errorTypeTop.map((item) => item.errores), 0);
  const maxFamilyValue = Math.max(...familyTop.map((item) => item.valor), 0);
  const maxPickingErrors = Math.max(...pickingTop.map((item) => item.errores), 0);
  const maxTruckImpact = Math.max(...truckTop.map((item) => item.valor > 0 ? item.valor : item.errores), 0);
  const maxProductErrors = Math.max(...productTop.map((item) => item.errores), 0);

  const monthlyRows = monthly.map(({ month, metric }) => ({
    Mes: monthLabels.get(month) || month,
    Controles: metric.controles,
    Cargas: metric.cargas,
    "Total de tickets": metric.tickets,
    "Tickets contados": metric.ticketsContados,
    "Total errores": metric.errores,
    "Valor errores": roundNumber(metric.valor, 0),
    "Controles con error": metric.controlesConError,
    "Controles con error (%)": percent(metric.controlesConError, metric.controles),
    "Valor por error": metric.errores > 0 ? roundNumber(metric.valor / metric.errores, 0) : 0,
    "Grafico valor": textBar(metric.valor, maxMonthlyValue),
  }));

  const variationRows = monthly.map(({ month, metric }, index) => {
    const previous = monthly[index - 1]?.metric;
    return {
      Mes: monthLabels.get(month) || month,
      Controles: metric.controles,
      "Var controles (%)": previous ? changePercent(metric.controles, previous.controles) : "",
      "Total errores": metric.errores,
      "Var errores (%)": previous ? changePercent(metric.errores, previous.errores) : "",
      "Valor errores": roundNumber(metric.valor, 0),
      "Var valor (%)": previous ? changePercent(metric.valor, previous.valor) : "",
      "Grafico errores": textBar(metric.errores, maxMonthlyErrors),
    };
  });

  const ticketRows = monthly.map(({ month, metric }) => ({
    Mes: monthLabels.get(month) || month,
    "Total de tickets": metric.tickets,
    "Tickets contados": metric.ticketsContados,
    Diferencia: metric.tickets - metric.ticketsContados,
    "Tickets contados (%)": percent(metric.ticketsContados, metric.tickets),
    "Grafico tickets": textBar(metric.tickets, maxMonthlyTickets),
  }));

  const turnRows = [...byTurnMonth.values()]
    .sort((a, b) => a.month.localeCompare(b.month) || a.turno.localeCompare(b.turno, "es"))
    .map((metric) => ({
      Mes: monthLabels.get(metric.month) || metric.month,
      Turno: metric.turno,
      Controles: metric.controles,
      "Total errores": metric.errores,
      "Valor errores": roundNumber(metric.valor, 0),
      "Errores por control": metric.controles > 0 ? roundNumber(metric.errores / metric.controles, 2) : 0,
      "Grafico controles": textBar(metric.controles, maxTurnControls),
    }));

  const errorTypeHeaders = ["Tipo error", ...months.map((month) => monthLabels.get(month) || month), "Total errores", "Valor errores", "Grafico total"];
  const errorTypeRows = errorTypeTop.map((entry) => {
    const row = {
      "Tipo error": entry.label,
      "Total errores": entry.errores,
      "Valor errores": roundNumber(entry.valor, 0),
      "Grafico total": textBar(entry.errores, maxErrorType),
    };
    months.forEach((month) => {
      row[monthLabels.get(month) || month] = entry.months.get(month)?.errores || 0;
    });
    return row;
  });

  const executiveRows = [
    { KPI: "Periodo con datos", Valor: months.length ? `${monthLabels.get(months[0]) || months[0]} a ${monthLabels.get(months[months.length - 1]) || months[months.length - 1]}` : "Sin datos", Lectura: "Rango mensual incluido en este Excel." },
    { KPI: "Controles revisados", Valor: totals.controles, Lectura: "Muestras de camiones controladas." },
    { KPI: "Cargas revisadas", Valor: totals.cargas, Lectura: "Cargas asociadas a los controles." },
    { KPI: "Total de tickets", Valor: totals.tickets, Lectura: "Tickets declarados en el periodo." },
    { KPI: "Tickets contados", Valor: totals.ticketsContados, Lectura: `${percent(totals.ticketsContados, totals.tickets)}% de los tickets declarados.` },
    { KPI: "Errores registrados", Valor: totals.errores, Lectura: "Lineas de error detectadas." },
    { KPI: "Valor errores", Valor: roundNumber(totals.valor, 0), Lectura: "Valor economico total de los errores." },
    { KPI: "Controles con error (%)", Valor: percent(totals.controlesConError, totals.controles), Lectura: "Porcentaje de controles que detectaron al menos un error." },
    { KPI: "Tipo de error principal", Valor: topLabelByMetric(byErrorType, "errores"), Lectura: "Tipo de error con mayor cantidad." },
    { KPI: "Picking con mas errores", Valor: topLabelByMetric(byPicking, "errores"), Lectura: "Picking con mayor cantidad de errores." },
  ];

  return [
    {
      title: "1. Resumen ejecutivo",
      headers: ["KPI", "Valor", "Lectura"],
      rows: executiveRows,
    },
    {
      title: "2. Comparacion mensual general",
      headers: ["Mes", "Controles", "Cargas", "Total de tickets", "Tickets contados", "Total errores", "Valor errores", "Controles con error", "Controles con error (%)", "Valor por error", "Grafico valor"],
      rows: monthlyRows,
    },
    {
      title: "3. Variacion mes a mes",
      headers: ["Mes", "Controles", "Var controles (%)", "Total errores", "Var errores (%)", "Valor errores", "Var valor (%)", "Grafico errores"],
      rows: variationRows,
    },
    {
      title: "4. Tickets por mes",
      headers: ["Mes", "Total de tickets", "Tickets contados", "Diferencia", "Tickets contados (%)", "Grafico tickets"],
      rows: ticketRows,
    },
    {
      title: "5. Turno por mes",
      headers: ["Mes", "Turno", "Controles", "Total errores", "Valor errores", "Errores por control", "Grafico controles"],
      rows: turnRows,
    },
    {
      title: "6. Camiones con mayor impacto",
      headers: ["Camion", "Controles", "Total errores", "Valor errores", "Errores por control", "Controles con error (%)", "Grafico impacto"],
      rows: truckTop.map((entry) => ({
        Camion: entry.camion,
        Controles: entry.controles,
        "Total errores": entry.errores,
        "Valor errores": roundNumber(entry.valor, 0),
        "Errores por control": entry.controles > 0 ? roundNumber(entry.errores / entry.controles, 2) : 0,
        "Controles con error (%)": percent(entry.controlesConError, entry.controles),
        "Grafico impacto": textBar(entry.valor > 0 ? entry.valor : entry.errores, maxTruckImpact),
      })),
    },
    {
      title: "7. Tipo de error por mes",
      headers: errorTypeHeaders,
      rows: errorTypeRows,
    },
    {
      title: "8. Familias con mayor valor de error",
      headers: ["Familia", "Total errores", "Valor errores", "Cantidad de cajas", "Mes principal", "Grafico valor"],
      rows: familyTop.map((entry) => ({
        Familia: entry.label,
        "Total errores": entry.errores,
        "Valor errores": roundNumber(entry.valor, 0),
        "Cantidad de cajas": roundNumber(entry.cajas, 2),
        "Mes principal": monthLabels.get(topMonthFromEntry(entry, "valor")) || "",
        "Grafico valor": textBar(entry.valor, maxFamilyValue),
      })),
    },
    {
      title: "9. Picking con mas errores",
      headers: ["Picking", "Total errores", "Valor errores", "Cantidad de cajas", "Mes principal", "Grafico errores"],
      rows: pickingTop.map((entry) => ({
        Picking: entry.label,
        "Total errores": entry.errores,
        "Valor errores": roundNumber(entry.valor, 0),
        "Cantidad de cajas": roundNumber(entry.cajas, 2),
        "Mes principal": monthLabels.get(topMonthFromEntry(entry, "errores")) || "",
        "Grafico errores": textBar(entry.errores, maxPickingErrors),
      })),
    },
    {
      title: "10. Codigos con mas errores",
      headers: ["Codigo producto", "Descripcion producto", "Familia", "Total errores", "Valor errores", "Cantidad de cajas", "Grafico errores"],
      rows: productTop.map((entry) => ({
        "Codigo producto": entry.codigo,
        "Descripcion producto": entry.descripcion,
        Familia: entry.familia,
        "Total errores": entry.errores,
        "Valor errores": roundNumber(entry.valor, 0),
        "Cantidad de cajas": roundNumber(entry.cajas, 2),
        "Grafico errores": textBar(entry.errores, maxProductErrors),
      })),
    },
  ];
}

async function ensureExportColumns(client) {
  await client.query(`
    ALTER TABLE muestras_camiones
      ADD COLUMN IF NOT EXISTS viaje_tipo VARCHAR(12) NOT NULL DEFAULT 'Primer',
      ADD COLUMN IF NOT EXISTS viaje_codigo VARCHAR(24),
      ADD COLUMN IF NOT EXISTS created_by BIGINT REFERENCES usuarios(id),
      ADD COLUMN IF NOT EXISTS created_by_username VARCHAR(80),
      ADD COLUMN IF NOT EXISTS updated_by BIGINT REFERENCES usuarios(id),
      ADD COLUMN IF NOT EXISTS updated_by_username VARCHAR(80)
  `);
  await client.query(`
    ALTER TABLE errores_detectados
      ADD COLUMN IF NOT EXISTS cantidad_cajas_enteras INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS cantidad_unidades_sueltas INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS unidades_por_caja INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS created_by BIGINT REFERENCES usuarios(id)
  `);
  await client.query(`
    ALTER TABLE productos
      ADD COLUMN IF NOT EXISTS unidad_venta VARCHAR(80) NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS familia VARCHAR(120) NOT NULL DEFAULT ''
  `);
}

async function getAvailableRange(client, sucursalId) {
  const params = [sucursalId || null];
  const rangeRes = await client.query(
    `SELECT
       MIN(m.fecha_preventa)::TEXT AS min_fecha,
       MAX(m.fecha_preventa)::TEXT AS max_fecha,
       COUNT(*)::INT AS controles
     FROM muestras_camiones m
     WHERE ($1::BIGINT IS NULL OR m.sucursal_id = $1)`,
    params
  );
  const loadsRes = await client.query(
    `SELECT COUNT(*)::INT AS cargas
     FROM muestras_camiones_cargas cc
     JOIN muestras_camiones m ON m.id = cc.muestra_id
     WHERE ($1::BIGINT IS NULL OR m.sucursal_id = $1)`,
    params
  );
  const errorsRes = await client.query(
    `SELECT COUNT(*)::INT AS errores
     FROM errores_detectados e
     JOIN muestras_camiones m ON m.id = e.muestra_id
     WHERE ($1::BIGINT IS NULL OR m.sucursal_id = $1)`,
    params
  );

  const range = rangeRes.rows[0] || {};
  return {
    minDate: cleanString(range.min_fecha),
    maxDate: cleanString(range.max_fecha),
    counts: {
      controles: Number(range.controles || 0),
      cargas: Number(loadsRes.rows[0]?.cargas || 0),
      errores: Number(errorsRes.rows[0]?.errores || 0),
    },
  };
}

async function getCountsForRange(client, sucursalId, startDate, endDate) {
  const params = [sucursalId || null, startDate, endDate];
  const controlsRes = await client.query(
    `SELECT COUNT(*)::INT AS v
     FROM muestras_camiones m
     WHERE ($1::BIGINT IS NULL OR m.sucursal_id = $1)
       AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE`,
    params
  );
  const loadsRes = await client.query(
    `SELECT COUNT(*)::INT AS v
     FROM muestras_camiones_cargas cc
     JOIN muestras_camiones m ON m.id = cc.muestra_id
     WHERE ($1::BIGINT IS NULL OR m.sucursal_id = $1)
       AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE`,
    params
  );
  const errorsRes = await client.query(
    `SELECT COUNT(*)::INT AS v
     FROM errores_detectados e
     JOIN muestras_camiones m ON m.id = e.muestra_id
     WHERE ($1::BIGINT IS NULL OR m.sucursal_id = $1)
       AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE`,
    params
  );

  return {
    controles: Number(controlsRes.rows[0]?.v || 0),
    cargas: Number(loadsRes.rows[0]?.v || 0),
    errores: Number(errorsRes.rows[0]?.v || 0),
  };
}

async function fetchControlRows(client, sucursalId, startDate, endDate) {
  const result = await client.query(
    `WITH load_summary AS (
       SELECT
         muestra_id,
         COUNT(*)::INT AS total_cargas,
         COALESCE(SUM(tickets_carga), 0)::INT AS tickets_declarados,
         COALESCE(SUM(CARDINALITY(tickets_contados)), 0)::INT AS tickets_contados
       FROM muestras_camiones_cargas
       GROUP BY muestra_id
     ),
     error_summary AS (
       SELECT
         muestra_id,
         COUNT(*)::INT AS total_errores,
         COALESCE(SUM(valor_error), 0)::NUMERIC AS valor_errores
       FROM errores_detectados
       GROUP BY muestra_id
     )
     SELECT
       m.fecha_preventa::TEXT AS "Fecha preventa",
       c.numero_camion AS "Camion",
       m.turno AS "Turno",
       m.tipo_muestra AS "Tipo muestra",
       CASE WHEN COALESCE(es.total_errores, 0) > 0 OR m.detecto_errores = TRUE THEN 'SI' ELSE 'NO' END AS "Detecto errores",
       COALESCE(ls.total_cargas, 0)::INT AS "Total cargas",
       COALESCE(ls.tickets_declarados, 0)::INT AS "Total de tickets",
       COALESCE(ls.tickets_contados, 0)::INT AS "Tickets contados",
       COALESCE(es.total_errores, 0)::INT AS "Total errores",
       COALESCE(es.valor_errores, 0)::NUMERIC AS "Valor errores",
       COALESCE(NULLIF(BTRIM(created_user.nombre), ''), NULLIF(BTRIM(created_user.username), ''), NULLIF(BTRIM(m.created_by_username), ''), 'Sin responsable') AS "Controlado por"
     FROM muestras_camiones m
     JOIN sucursales s ON s.id = m.sucursal_id
     JOIN camiones c ON c.id = m.camion_id
     LEFT JOIN load_summary ls ON ls.muestra_id = m.id
     LEFT JOIN error_summary es ON es.muestra_id = m.id
     LEFT JOIN usuarios created_user ON created_user.id = m.created_by
     WHERE ($1::BIGINT IS NULL OR m.sucursal_id = $1)
       AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
     ORDER BY m.fecha_preventa, s.codigo, c.numero_camion, m.muestra_codigo`,
    [sucursalId || null, startDate, endDate]
  );

  return result.rows.map((row) => rowWithHeaders(CONTROL_HEADERS, {
    ...row,
    "Mes": monthNameFromDate(row["Fecha preventa"]),
    "Total cargas": toNumber(row["Total cargas"]),
    "Total de tickets": toNumber(row["Total de tickets"]),
    "Tickets contados": toNumber(row["Tickets contados"]),
    "Total errores": toNumber(row["Total errores"]),
    "Valor errores": toNumber(row["Valor errores"]),
  }));
}

async function fetchLoadRows(client, sucursalId, startDate, endDate) {
  const result = await client.query(
    `SELECT
       m.fecha_preventa::TEXT AS "Fecha preventa",
       s.codigo AS "Sucursal codigo",
       m.muestra_codigo AS "Codigo muestra",
       c.numero_camion AS "Camion",
       m.turno AS "Turno",
       m.tipo_muestra AS "Tipo muestra",
       cc.orden::INT AS "Orden carga",
       cc.numero_carga AS "Numero carga",
       cc.tickets_carga::INT AS "Tickets declarados carga",
       CARDINALITY(cc.tickets_contados)::INT AS "Tickets contados cantidad",
       ARRAY_TO_STRING(cc.tickets_contados, ', ') AS "Tickets contados detalle",
       COUNT(e.id)::INT AS "Errores en carga",
       COALESCE(SUM(e.valor_error), 0)::NUMERIC AS "Valor errores carga"
     FROM muestras_camiones_cargas cc
     JOIN muestras_camiones m ON m.id = cc.muestra_id
     JOIN sucursales s ON s.id = m.sucursal_id
     JOIN camiones c ON c.id = m.camion_id
     LEFT JOIN errores_detectados e ON e.carga_id = cc.id
     WHERE ($1::BIGINT IS NULL OR m.sucursal_id = $1)
       AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
     GROUP BY cc.id, m.fecha_preventa, s.codigo, m.muestra_codigo, c.numero_camion, m.turno, m.tipo_muestra
     ORDER BY m.fecha_preventa, s.codigo, c.numero_camion, m.muestra_codigo, cc.orden`,
    [sucursalId || null, startDate, endDate]
  );

  return result.rows.map((row) => rowWithHeaders(LOAD_HEADERS, {
    ...row,
    "Valor errores carga": toNumber(row["Valor errores carga"]),
  }));
}

async function fetchErrorRows(client, sucursalId, startDate, endDate) {
  const result = await client.query(
    `SELECT
       m.fecha_preventa::TEXT AS "Fecha preventa",
       c.numero_camion AS "Camion",
       m.turno AS "Turno",
       e.codigo_producto AS "Codigo producto",
       e.descripcion_producto AS "Descripcion producto",
       COALESCE(p_id.familia, p_code.familia, '') AS "Familia",
       COALESCE(t.nombre, 'Sin clasificar') AS "Tipo error",
       COALESCE(NULLIF(BTRIM(e.picking_nombre), ''), 'Sin picking') AS "Picking",
       e.cantidad_cajas::NUMERIC AS "Cantidad de cajas",
       e.valor_error::NUMERIC AS "Valor error",
       COALESCE(
         NULLIF(BTRIM(error_user.nombre), ''),
         NULLIF(BTRIM(error_user.username), ''),
         NULLIF(BTRIM(sample_user.nombre), ''),
         NULLIF(BTRIM(sample_user.username), ''),
         NULLIF(BTRIM(m.created_by_username), ''),
         'Sin responsable'
       ) AS "Registrado por"
     FROM errores_detectados e
     JOIN muestras_camiones m ON m.id = e.muestra_id
     JOIN sucursales s ON s.id = m.sucursal_id
     JOIN camiones c ON c.id = m.camion_id
     LEFT JOIN muestras_camiones_cargas cc ON cc.id = e.carga_id
     LEFT JOIN productos p_id ON p_id.id = e.producto_id
     LEFT JOIN productos p_code ON p_code.codigo = e.codigo_producto
     LEFT JOIN tipos_error t ON t.id = e.tipo_error_id
     LEFT JOIN usuarios error_user ON error_user.id = e.created_by
     LEFT JOIN usuarios sample_user ON sample_user.id = m.created_by
     WHERE ($1::BIGINT IS NULL OR m.sucursal_id = $1)
       AND m.fecha_preventa BETWEEN $2::DATE AND $3::DATE
     ORDER BY m.fecha_preventa, s.codigo, c.numero_camion, m.muestra_codigo, cc.orden, e.pallet_numero, e.id`,
    [sucursalId || null, startDate, endDate]
  );

  return result.rows.map((row) => rowWithHeaders(ERROR_HEADERS, {
    ...row,
    "Mes": monthNameFromDate(row["Fecha preventa"]),
    "Cantidad de cajas": toNumber(row["Cantidad de cajas"]),
    "Valor error": toNumber(row["Valor error"]),
  }));
}

function buildDictionarySheet() {
  return DICTIONARY_ROWS.map(([sheet, column, description]) => ({
    Hoja: sheet,
    Columna: column,
    Descripcion: description,
  }));
}

async function handleGet(req, res) {
  const context = resolveRequestContext(req);
  ensureExportAccess(context);

  const url = getUrl(req);
  const metaOnly = cleanString(url.searchParams.get("metaOnly")) === "1";
  const allDates = cleanString(url.searchParams.get("allDates")) === "1";
  const rawSucursal = cleanString(url.searchParams.get("sucursal")).toUpperCase();
  const requestedSucursal = context.isAdmin
    ? rawSucursal
    : resolveEffectiveSucursalCode(context, rawSucursal);
  const rawStartDate = cleanString(url.searchParams.get("startDate"));
  const rawEndDate = cleanString(url.searchParams.get("endDate"));

  const client = await getPool().connect();
  let scope = { sucursalCodigo: requestedSucursal || "" };
  try {
    await client.query("BEGIN");
    await ensureExportColumns(client);

    let sucursal = null;
    if (requestedSucursal) {
      sucursal = await findSucursalByCode(client, requestedSucursal);
      if (!sucursal) throw createHttpError(404, "Sucursal no encontrada");
    }
    await setDbContext(client, context, sucursal ? Number(sucursal.id) : null);
    const sucursalId = sucursal ? Number(sucursal.id) : null;
    scope = {
      sucursalCodigo: sucursal?.codigo || "",
      sucursalNombre: sucursal?.nombre || "Todas las sucursales",
    };

    const availableRange = await getAvailableRange(client, sucursalId);
    if (!availableRange.minDate || !availableRange.maxDate) {
      await client.query("COMMIT");
      return sendJson(res, 200, {
        ok: true,
        hasData: false,
        scope,
        availableRange,
        selectedRange: null,
        sheets: metaOnly ? undefined : [],
      });
    }

    let startDate = rawStartDate;
    let endDate = rawEndDate;
    if (allDates) {
      startDate = availableRange.minDate;
      endDate = availableRange.maxDate;
    }

    if (startDate || endDate) {
      if (!isIsoDate(startDate)) throw createHttpError(400, "Fecha desde invalida");
      if (!isIsoDate(endDate)) throw createHttpError(400, "Fecha hasta invalida");
      if (startDate > endDate) throw createHttpError(400, "Fecha desde debe ser anterior o igual a fecha hasta");
    } else if (!metaOnly) {
      throw createHttpError(400, "Debes indicar fechas o usar allDates=1");
    }

    const selectedCounts = startDate && endDate
      ? await getCountsForRange(client, sucursalId, startDate, endDate)
      : availableRange.counts;

    if (metaOnly) {
      await client.query("COMMIT");
      return sendJson(res, 200, {
        ok: true,
        hasData: selectedCounts.controles > 0,
        scope,
        availableRange,
        selectedRange: startDate && endDate ? { startDate, endDate, counts: selectedCounts } : null,
      });
    }

    const controles = await fetchControlRows(client, sucursalId, startDate, endDate);
    const cargas = await fetchLoadRows(client, sucursalId, startDate, endDate);
    const errores = await fetchErrorRows(client, sucursalId, startDate, endDate);
    const kpis = buildKpiSections(controles, cargas, errores);

    await client.query("COMMIT");
    return sendJson(res, 200, {
      ok: true,
      hasData: controles.length > 0,
      scope,
      availableRange,
      selectedRange: { startDate, endDate, counts: selectedCounts },
      sheets: [
        { name: "KPIs", sections: kpis },
        { name: "Controles", headers: CONTROL_HEADERS, rows: controles },
        { name: "Cargas", headers: LOAD_HEADERS, rows: cargas },
        { name: "Errores", headers: ERROR_HEADERS, rows: errores },
        { name: "Diccionario", headers: ["Hoja", "Columna", "Descripcion"], rows: buildDictionarySheet() },
      ],
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => null);
    logApiError({ req, context, area: "exportaciones.muestras", error, extra: scope });
    const code = Number(error?.statusCode) || 500;
    return sendJson(res, code, {
      ok: false,
      error: code >= 500 ? "No se pudo preparar la exportacion" : error.message,
      detail: error.message || "",
    });
  } finally {
    client.release();
  }
}

module.exports = async function exportSamplesHandler(req, res) {
  if (req.method !== "GET") return methodNotAllowed(res, ["GET"]);
  if (!process.env.DATABASE_URL) {
    return sendJson(res, 503, { ok: false, error: "DATABASE_URL no configurado" });
  }

  try {
    return await handleGet(req, res);
  } catch (error) {
    logApiError({ req, area: "exportaciones.muestras.handler", error });
    const code = Number(error?.statusCode) || 500;
    return sendJson(res, code, {
      ok: false,
      error: code >= 500 ? "Error inesperado" : error.message,
    });
  }
};
