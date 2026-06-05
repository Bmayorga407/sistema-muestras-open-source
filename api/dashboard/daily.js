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

function isIsoDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ""));
}

function toIsoDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getWeekBounds(isoDate) {
  const [year, month, day] = String(isoDate || "").split("-").map(Number);
  const date = new Date(year, month - 1, day);
  const mondayIndex = (date.getDay() + 6) % 7;
  const weekStart = new Date(year, month - 1, day - mondayIndex);
  const sundayStart = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 6);
  return {
    from: toIsoDate(weekStart),
    to: toIsoDate(sundayStart),
  };
}

function getMonthBounds(isoDate) {
  const [year, month] = String(isoDate || "").split("-").map(Number);
  const fromDate = new Date(year, month - 1, 1);
  const toDate = new Date(year, month, 1);
  return {
    from: toIsoDate(fromDate),
    toExclusive: toIsoDate(toDate),
  };
}

function getNextIsoDate(isoDate) {
  const [year, month, day] = String(isoDate || "").split("-").map(Number);
  return toIsoDate(new Date(year, month - 1, day + 1));
}

function toPercent(part, total) {
  if (!Number.isFinite(Number(total)) || Number(total) <= 0) {
    return null;
  }
  return Number(((part / total) * 100).toFixed(2));
}

async function getSingleNumber(client, sql, params) {
  const result = await client.query(sql, params);
  return Number(result.rows[0]?.value || 0);
}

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
  const fecha = String(url.searchParams.get("fecha") || "").trim();
  if (!isIsoDate(fecha)) {
    throw createHttpError(400, "Parámetro fecha inválido. Usa formato YYYY-MM-DD");
  }
  const week = getWeekBounds(fecha);
  const month = getMonthBounds(fecha);
  const nextFecha = getNextIsoDate(fecha);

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
         AND fecha_preventa = $2::DATE
         AND deleted_at IS NULL`,
      [sucursal.id, fecha]
    );
    const legacyTargetResult = await client.query(
      `SELECT
         fecha_preventa::TEXT AS fecha,
         camiones_programados,
         segundos_viajes_programados,
         tickets_preventa
       FROM preventa_objetivos
       WHERE sucursal_id = $1
         AND fecha_preventa = $2::DATE`,
      [sucursal.id, fecha]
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
    const targetRow = buildPreventaTargetsByDate(preventaRowsResult.rows, legacyTargetResult.rows, specialTruckSet).get(fecha) || null;
    const primerosViajesProgramados = targetRow ? Number(targetRow.primerosViajesProgramados || 0) : null;
    const segundosViajesProgramados = targetRow ? Number(targetRow.segundosViajesProgramados || 0) : null;
    const ticketsPreventa = targetRow ? Number(targetRow.ticketsPreventa || 0) : null;
    const camionesProgramadosPendiente = !targetRow?.hasAnyData;
    const ticketsPreventaPendiente = !targetRow?.hasAnyData;

    const primerosViajesControlados = await getSingleNumber(
      client,
      `SELECT COUNT(*)::INT AS value
       FROM muestras_camiones m
       JOIN camiones c ON c.id = m.camion_id
       WHERE m.sucursal_id = $1
         AND m.fecha_preventa = $2::DATE
         AND COALESCE(c.tipo_camion, 'normal') <> 'cross_docking'
         AND COALESCE(m.viaje_tipo, 'Primer') = 'Primer'
         AND COALESCE(m.tipo_muestra, 'Total') <> 'Parcial'`,
      [sucursal.id, fecha]
    );
    const segundosViajesControlados = await getSingleNumber(
      client,
      `SELECT COUNT(*)::INT AS value
       FROM muestras_camiones m
       JOIN camiones c ON c.id = m.camion_id
       WHERE m.sucursal_id = $1
         AND m.fecha_preventa = $2::DATE
         AND COALESCE(c.tipo_camion, 'normal') <> 'cross_docking'
         AND COALESCE(m.viaje_tipo, 'Primer') = 'Segundo'
         AND COALESCE(m.tipo_muestra, 'Total') <> 'Parcial'`,
      [sucursal.id, fecha]
    );
    const camionesControlados = primerosViajesControlados;

    const muestrasRegistradas = await getSingleNumber(
      client,
      `SELECT COUNT(*)::INT AS value
       FROM muestras_camiones
       WHERE sucursal_id = $1
         AND fecha_preventa = $2::DATE`,
      [sucursal.id, fecha]
    );

    const camionesConErrores = await getSingleNumber(
      client,
      `SELECT COUNT(DISTINCT m.camion_id)::INT AS value
       FROM errores_detectados e
       JOIN muestras_camiones m ON m.id = e.muestra_id
       WHERE m.sucursal_id = $1
         AND m.fecha_preventa = $2::DATE`,
      [sucursal.id, fecha]
    );

    const cantidadErrores = await getSingleNumber(
      client,
      `SELECT COUNT(*)::INT AS value
       FROM errores_detectados e
       JOIN muestras_camiones m ON m.id = e.muestra_id
       WHERE m.sucursal_id = $1
         AND m.fecha_preventa = $2::DATE`,
      [sucursal.id, fecha]
    );

    const ticketsResult = await client.query(
      `SELECT
         COALESCE(SUM(CARDINALITY(c.tickets_contados)), 0)::INT AS tickets_controlados
       FROM muestras_camiones_cargas c
       JOIN muestras_camiones m ON m.id = c.muestra_id
       WHERE m.sucursal_id = $1
         AND m.fecha_preventa = $2::DATE`,
      [sucursal.id, fecha]
    );
    const ticketsControlados = Number(ticketsResult.rows[0]?.tickets_controlados || 0);

    const valorErrores = await getSingleNumber(
      client,
      `SELECT COALESCE(SUM(e.valor_error), 0)::NUMERIC AS value
       FROM errores_detectados e
       JOIN muestras_camiones m ON m.id = e.muestra_id
       WHERE m.sucursal_id = $1
         AND m.fecha_preventa = $2::DATE`,
      [sucursal.id, fecha]
    );

    const muestrasPorTurnoResult = await client.query(
      `SELECT
         turno,
         COUNT(*)::INT AS cantidad,
         COUNT(*) FILTER (WHERE COALESCE(tipo_muestra, 'Total') = 'Parcial')::INT AS cantidad_parcial
       FROM muestras_camiones
       WHERE sucursal_id = $1
         AND fecha_preventa = $2::DATE
       GROUP BY turno
       ORDER BY turno`,
      [sucursal.id, fecha]
    );
    const muestrasPorTurno = muestrasPorTurnoResult.rows.map((row) => ({
      turno: row.turno,
      cantidad: Number(row.cantidad || 0),
      cantidadParcial: Number(row.cantidad_parcial || 0),
    }));

    const tiposErrorResult = await client.query(
      `SELECT
         COALESCE(t.nombre, 'Sin clasificar') AS tipo,
         COUNT(*)::INT AS cantidad
       FROM errores_detectados e
       JOIN muestras_camiones m ON m.id = e.muestra_id
       LEFT JOIN tipos_error t ON t.id = e.tipo_error_id
       WHERE m.sucursal_id = $1
         AND m.fecha_preventa = $2::DATE
       GROUP BY 1
       ORDER BY 2 DESC, 1 ASC`,
      [sucursal.id, fecha]
    );
    const tiposError = tiposErrorResult.rows.map((row) => ({
      tipo: row.tipo,
      cantidad: Number(row.cantidad || 0),
    }));

    const tiposErrorValorResult = await client.query(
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
         AND m.fecha_preventa = $2::DATE`,
      [sucursal.id, fecha]
    );
    const tiposErrorValor = {
      faltante: Number(tiposErrorValorResult.rows[0]?.valor_faltante || 0),
      sobrante: Number(tiposErrorValorResult.rows[0]?.valor_sobrante || 0),
      palletSinCertificar: Number(tiposErrorValorResult.rows[0]?.valor_pallet_sin_certificar || 0),
    };

    const totalErroresHoyResult = await client.query(
      `SELECT COUNT(*)::INT AS total_hoy
       FROM errores_detectados e
       JOIN muestras_camiones m ON m.id = e.muestra_id
       WHERE m.sucursal_id = $1
         AND m.fecha_preventa = $2::DATE`,
      [sucursal.id, fecha]
    );
    const topPickingsHoyTotal = Number(totalErroresHoyResult.rows[0]?.total_hoy || 0);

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
         AND m.fecha_preventa = $2::DATE
       ORDER BY e.valor_error DESC, responsable ASC, e.codigo_producto ASC, e.id ASC`,
      [sucursal.id, fecha]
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

    const topPickingsDetallesResult = await client.query(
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
       ORDER BY COALESCE(NULLIF(BTRIM(e.picking_nombre), ''), 'Sin picking') ASC, e.valor_error DESC, responsable ASC, e.codigo_producto ASC, e.id ASC`,
      [sucursal.id, week.from, nextFecha]
    );
    const topPickingsDetalles = topPickingsDetallesResult.rows.map((row) => ({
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

    const topPickingsResult = await client.query(
      `SELECT
         COALESCE(NULLIF(BTRIM(e.picking_nombre), ''), 'Sin picking') AS picking,
         COUNT(*)::INT AS cantidad,
         COUNT(*) FILTER (WHERE m.fecha_preventa = $3::DATE)::INT AS cantidad_hoy,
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
         AND m.fecha_preventa < $4::DATE
       GROUP BY 1
       ORDER BY 2 DESC, 1 ASC
       LIMIT 10`,
      [sucursal.id, week.from, fecha, nextFecha]
    );
    const topPickings = topPickingsResult.rows.map((row) => ({
      picking: row.picking,
      cantidad: Number(row.cantidad || 0),
      cantidadHoy: Number(row.cantidad_hoy || 0),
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
           AND m.fecha_preventa <= $4::DATE
       ) y ON TRUE
       ORDER BY c.numero_camion ASC`,
      [sucursal.id, month.from, month.toExclusive, fecha]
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
      [sucursal.id, month.from, month.toExclusive]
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
       GROUP BY c.numero_camion
       ORDER BY cantidad_errores DESC, c.numero_camion ASC
       LIMIT 10`,
      [sucursal.id]
    );
    const camionesMasErrores = camionesMasErroresResult.rows.map((row) => ({
      camion: row.numero_camion,
      cantidadErrores: Number(row.cantidad_errores || 0),
    }));

    const camionesControladosDetalleResult = await client.query(
       `SELECT
         m.id AS muestra_id,
         c.numero_camion,
         COALESCE(c.tipo_camion, 'normal') AS tipo_camion,
         COALESCE(m.viaje_tipo, 'Primer') AS viaje_tipo,
         COALESCE(m.tipo_muestra, 'Total') AS tipo_muestra,
         COALESCE(m.motivo_parcial, '') AS motivo_parcial,
         m.muestra_codigo,
         m.created_at AS muestra_creada_en,
         COALESCE(NULLIF(BTRIM(u.nombre), ''), NULLIF(BTRIM(m.created_by_username), ''), 'Sin responsable') AS creado_por,
         (
           SELECT COUNT(*)::INT
           FROM errores_detectados e
           WHERE e.muestra_id = m.id
         ) AS cantidad_errores,
         COUNT(mc.id)::INT AS cargas_controladas,
         COALESCE(
           STRING_AGG(mc.numero_carga, ', ' ORDER BY mc.orden, mc.numero_carga),
           ''
         ) AS cargas_lista,
         COALESCE(
           JSON_AGG(
             JSON_BUILD_OBJECT(
               'numeroCarga', mc.numero_carga,
               'ticketsCarga', COALESCE(mc.tickets_carga, 0),
               'ticketsContados', COALESCE(mc.tickets_contados, ARRAY[]::INTEGER[])
             )
             ORDER BY mc.orden, mc.numero_carga
           ) FILTER (WHERE mc.id IS NOT NULL),
           '[]'::JSON
         ) AS cargas_detalle
       FROM muestras_camiones m
       JOIN camiones c
         ON c.id = m.camion_id
        AND c.sucursal_id = m.sucursal_id
       LEFT JOIN usuarios u ON u.id = m.created_by
       LEFT JOIN muestras_camiones_cargas mc ON mc.muestra_id = m.id
       WHERE m.sucursal_id = $1
         AND m.fecha_preventa = $2::DATE
       GROUP BY
         m.id,
         c.numero_camion,
         c.tipo_camion,
         m.viaje_tipo,
         m.tipo_muestra,
         m.motivo_parcial,
         m.muestra_codigo,
         m.created_at,
         u.nombre,
         m.created_by_username
       ORDER BY c.numero_camion ASC, m.created_at ASC, m.muestra_codigo ASC`,
      [sucursal.id, fecha]
    );
    const camionesControladosDetalleMap = new Map();
    camionesControladosDetalleResult.rows.forEach((row) => {
      const camion = String(row.numero_camion || "").trim();
      if (!camion) {
        return;
      }
      const current = camionesControladosDetalleMap.get(camion) || {
        camion,
        tipoCamion: String(row.tipo_camion || "normal").trim().toLowerCase() === "cross_docking" ? "cross_docking" : "normal",
        muestrasControladas: 0,
        viajes: [],
      };
      current.viajes.push({
        muestraId: String(row.muestra_codigo || "").trim(),
        viajeTipo: String(row.viaje_tipo || "Primer").trim() === "Segundo" ? "Segundo" : "Primer",
        tipoMuestra: String(row.tipo_muestra || "Total").trim() === "Parcial" ? "Parcial" : "Total",
        motivoParcial: String(row.motivo_parcial || "").trim(),
        creadoPor: String(row.creado_por || "").trim() || "Sin responsable",
        cantidadErrores: Number(row.cantidad_errores || 0),
        cargasControladas: Number(row.cargas_controladas || 0),
        cargasLista: String(row.cargas_lista || ""),
        cargasDetalle: Array.isArray(row.cargas_detalle) ? row.cargas_detalle.map((item) => ({
          numeroCarga: String(item?.numeroCarga || "").trim(),
          ticketsCarga: Number(item?.ticketsCarga || 0),
          ticketsContados: Array.isArray(item?.ticketsContados)
            ? item.ticketsContados.map((ticket) => Number(ticket)).filter((ticket) => Number.isInteger(ticket) && ticket > 0)
            : [],
        })) : [],
      });
      current.muestrasControladas = current.viajes.length;
      camionesControladosDetalleMap.set(camion, current);
    });
    const camionesControladosDetalle = Array.from(camionesControladosDetalleMap.values());
    const dashboardHasData = muestrasRegistradas > 0 || Boolean(targetRow?.hasAnyData);

    await client.query("COMMIT");

    return sendJson(res, 200, {
      ok: true,
      hasData: dashboardHasData,
      scope: {
        rol: context.role,
        sucursal: sucursal.codigo,
        fecha,
        weekFrom: week.from,
        weekTo: week.to,
      },
      summary: {
        primerosViajesProgramados,
        primerosViajesControlados,
        porcentajePrimerosViajesControlados: toPercent(primerosViajesControlados, primerosViajesProgramados),
        segundosViajesProgramados,
        segundosViajesControlados,
        porcentajeSegundosViajesControlados: toPercent(segundosViajesControlados, segundosViajesProgramados),
        camionesProgramados: primerosViajesProgramados,
        camionesProgramadosPendiente,
        camionesControlados: primerosViajesControlados,
        camionesConErrores,
        cantidadErrores,
        porcentajeCamionesRevisados: toPercent(primerosViajesControlados, primerosViajesProgramados),
        porcentajeErrorCamionesControlados: toPercent(camionesConErrores, camionesControlados),
        ticketsPreventa,
        ticketsPreventaPendiente,
        ticketsControlados,
        porcentajeTicketsControlados: toPercent(ticketsControlados, ticketsPreventa),
        valorErrores: Number(valorErrores || 0),
      },
      charts: {
        muestrasPorTurno,
        tiposError,
        tiposErrorValor,
        topPickingsHoyTotal,
        errorDetalles,
        topPickingsDetalles,
        topPickings,
        camionesMenosMuestras,
        camionesMasControlados,
        camionesMasErrores,
        camionesControladosDetalle,
      },
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => null);
    logApiError({ req, context, area: "dashboard.daily.get", error, extra: { sucursal: sucursalCode, fecha } });
    const statusCode = Number(error?.statusCode) || 500;
    return sendJson(res, statusCode, {
      ok: false,
      error: statusCode >= 500 ? "No se pudo construir dashboard diario" : error.message,
      detail: error.message,
    });
  } finally {
    client.release();
  }
}

module.exports = async function dailyDashboardHandler(req, res) {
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
    if (await maybeHandleSupervision(req, res, "daily")) {
      return;
    }
    return await handleGet(req, res);
  } catch (error) {
    logApiError({ req, area: "dashboard.daily.handler", error });
    const statusCode = Number(error?.statusCode) || 500;
    return sendJson(res, statusCode, {
      ok: false,
      error: statusCode >= 500 ? "Error inesperado en dashboard diario" : error.message,
      detail: error.message,
    });
  }
};
