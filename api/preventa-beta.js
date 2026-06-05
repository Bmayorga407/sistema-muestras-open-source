const { getPool } = require("./_lib/db");
const { getUrl, methodNotAllowed, readJsonBody, sendJson } = require("./_lib/http");
const { logApiError } = require("./_lib/logger");
const {
  createHttpError,
  ensureDashboardAccess,
  ensureDashboardMutationAccess,
  findSucursalByCode,
  resolveEffectiveSucursalCode,
  resolveRequestContext,
  setDbContext,
} = require("./_lib/security");

const SOURCE_KEYS = new Set(["local", "crossdocking", "supermercado", "ruta"]);
const LOCAL_SOURCE_KEYS = new Set(["local", "supermercado", "ruta"]);
const SOURCE_LABELS = {
  local: "Local",
  supermercado: "Supermercado",
  crossdocking: "Crossdocking",
  ruta: "Ruta",
};
const SANTIAGO_TIME_ZONE = "America/Santiago";

function cleanString(value) {
  return String(value || "").trim();
}

function isIsoDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(cleanString(value));
}

function normalizeSourceKey(value) {
  return cleanString(value).toLowerCase();
}

function parseTripCode(value) {
  const normalized = cleanString(value).toUpperCase().replace(/\s+/g, "");
  const matched = normalized.match(/^(\d+)([A-Z]*)$/);
  return {
    camViaje: normalized,
    camionBase: matched?.[1] || "",
    suffix: matched?.[2] || "",
  };
}

function resolveLocalFamilyLabel({ camionBase = "", tripSuffix = "", specialTruckSet = new Set() } = {}) {
  const camion = cleanString(camionBase);
  if (camion && specialTruckSet.has(camion)) {
    return "Especial";
  }

  const suffix = cleanString(tripSuffix).toUpperCase();
  if (suffix === "U") {
    return "Supermercado";
  }
  if (suffix === "A") {
    return "Ruta";
  }
  return "Especial";
}

function getSantiagoMonthStartIso() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SANTIAGO_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const year = parts.find((part) => part.type === "year")?.value || "1970";
  const month = parts.find((part) => part.type === "month")?.value || "01";
  return `${year}-${month}-01`;
}

function ensureOpenMonthForMutation(context, fecha) {
  if (cleanString(context?.role) === "admin") {
    return;
  }
  if (cleanString(fecha) < getSantiagoMonthStartIso()) {
    throw createHttpError(403, "Este mes ya está cerrado. Solo un admin puede modificar preventas de meses anteriores.");
  }
}

function ensureAdminDeleteAccess(context) {
  if (cleanString(context?.role) !== "admin" || context?.isAdmin !== true) {
    throw createHttpError(403, "Solo un admin global puede borrar preventas o movimientos de preventa.");
  }
}

function sanitizeRecord(record, sourceKey) {
  if (!record || typeof record !== "object") {
    throw createHttpError(400, "Detalle de cargas inválido");
  }

  return {
    sourceKey,
    sourceLabel: cleanString(record.sourceLabel),
    rowNumber: Number(record.rowNumber) || 0,
    sucursal: cleanString(record.sucursal).toUpperCase(),
    carga: cleanString(record.carga),
    tickets: Number(record.tickets) || 0,
    cajas: Number(record.cajas) || 0,
    camViaje: cleanString(record.camViaje).toUpperCase(),
    camionBase: cleanString(record.camionBase),
    tripKind: cleanString(record.tripKind) === "first" ? "first" : "reload",
  };
}

function sanitizeAnalysis(sourceKey, rawAnalysis) {
  if (!rawAnalysis || typeof rawAnalysis !== "object") {
    throw createHttpError(400, "Análisis inválido");
  }

  const records = Array.isArray(rawAnalysis.records)
    ? rawAnalysis.records.map((record) => sanitizeRecord(record, sourceKey))
    : [];

  return {
    sourceKey,
    sourceLabel: cleanString(rawAnalysis.sourceLabel) || SOURCE_LABELS[sourceKey] || sourceKey,
    assignedFecha: cleanString(rawAnalysis.assignedFecha),
    detectedFecha: cleanString(rawAnalysis.detectedFecha),
    fileName: cleanString(rawAnalysis.fileName),
    fileSize: Number(rawAnalysis.fileSize) || 0,
    fileLastModified: Number(rawAnalysis.fileLastModified) || 0,
    sheetName: cleanString(rawAnalysis.sheetName),
    sucursalesArchivo: Array.isArray(rawAnalysis.sucursalesArchivo)
      ? rawAnalysis.sucursalesArchivo.map((value) => cleanString(value).toUpperCase()).filter(Boolean)
      : [],
    familySummary: rawAnalysis.familySummary && typeof rawAnalysis.familySummary === "object"
      ? {
          supermercado: Number(rawAnalysis.familySummary.supermercado) || 0,
          ruta: Number(rawAnalysis.familySummary.ruta) || 0,
          especial: Number(rawAnalysis.familySummary.especial) || 0,
          desconocido: Number(rawAnalysis.familySummary.desconocido) || 0,
        }
      : { supermercado: 0, ruta: 0, especial: 0, desconocido: 0 },
    totalRows: Number(rawAnalysis.totalRows) || 0,
    duplicateLoads: Number(rawAnalysis.duplicateLoads) || 0,
    records,
  };
}

function splitStoredAnalysis(analysis) {
  return {
    fileName: analysis.fileName,
    summary: {
      sourceKey: analysis.sourceKey,
      sourceLabel: analysis.sourceLabel,
      assignedFecha: analysis.assignedFecha,
      detectedFecha: analysis.detectedFecha,
      fileSize: analysis.fileSize,
      fileLastModified: analysis.fileLastModified,
      sheetName: analysis.sheetName,
      sucursalesArchivo: analysis.sucursalesArchivo,
      familySummary: analysis.familySummary,
      totalRows: analysis.totalRows,
      duplicateLoads: analysis.duplicateLoads,
    },
    detail: analysis.records,
  };
}

function hydrateStoredAnalysis(row) {
  const summary = row?.summary_json && typeof row.summary_json === "object" ? row.summary_json : {};
  const detail = Array.isArray(row?.detail_json) ? row.detail_json : [];

  return {
    sourceKey: cleanString(row?.fuente),
    sourceLabel: cleanString(summary.sourceLabel),
    assignedFecha: cleanString(summary.assignedFecha),
    detectedFecha: cleanString(summary.detectedFecha),
    fileName: cleanString(row?.nombre_archivo),
    fileSize: Number(summary.fileSize) || 0,
    fileLastModified: Number(summary.fileLastModified) || 0,
    sheetName: cleanString(summary.sheetName),
    sucursalesArchivo: Array.isArray(summary.sucursalesArchivo) ? summary.sucursalesArchivo : [],
    familySummary: summary.familySummary && typeof summary.familySummary === "object"
      ? summary.familySummary
      : { supermercado: 0, ruta: 0, especial: 0, desconocido: 0 },
    totalRows: Number(summary.totalRows) || 0,
    duplicateLoads: Number(summary.duplicateLoads) || 0,
    records: detail,
  };
}

async function ensurePreventaBetaTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS preventa_beta_fuentes (
      id BIGSERIAL PRIMARY KEY,
      sucursal_id BIGINT NOT NULL REFERENCES sucursales(id),
      fecha_preventa DATE NOT NULL,
      fuente VARCHAR(30) NOT NULL CHECK (fuente IN ('local', 'supermercado', 'crossdocking', 'ruta')),
      nombre_archivo VARCHAR(255) NOT NULL DEFAULT '',
      summary_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      detail_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      deleted_at TIMESTAMP,
      created_by BIGINT REFERENCES usuarios(id),
      updated_by BIGINT REFERENCES usuarios(id),
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (sucursal_id, fecha_preventa, fuente)
    )
  `);

  await client.query(`
    DO $$
    DECLARE
      constraint_def TEXT;
    BEGIN
      SELECT pg_get_constraintdef(oid)
      INTO constraint_def
      FROM pg_constraint
      WHERE conrelid = 'preventa_beta_fuentes'::regclass
        AND conname = 'preventa_beta_fuentes_fuente_check';

      IF constraint_def IS NULL OR POSITION('local' IN constraint_def) = 0 THEN
        ALTER TABLE preventa_beta_fuentes
        DROP CONSTRAINT IF EXISTS preventa_beta_fuentes_fuente_check;

        ALTER TABLE preventa_beta_fuentes
        ADD CONSTRAINT preventa_beta_fuentes_fuente_check
        CHECK (fuente IN ('local', 'supermercado', 'crossdocking', 'ruta'));
      END IF;
    END
    $$;
  `);

  await client.query(`
    ALTER TABLE preventa_beta_fuentes
      ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS preventa_beta_eventos (
      id BIGSERIAL PRIMARY KEY,
      sucursal_id BIGINT NOT NULL REFERENCES sucursales(id),
      fecha_preventa DATE NOT NULL,
      fuente VARCHAR(30) NOT NULL,
      accion VARCHAR(30) NOT NULL,
      nombre_archivo VARCHAR(255) NOT NULL DEFAULT '',
      detalle_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      actor_user_id BIGINT REFERENCES usuarios(id),
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await client.query(`
    ALTER TABLE preventa_beta_eventos
      ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP
  `);

  await client.query(`
    ALTER TABLE preventa_beta_eventos
      ADD COLUMN IF NOT EXISTS deleted_by_user_id BIGINT REFERENCES usuarios(id)
  `);

  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_preventa_beta_fuentes_sucursal_fecha
      ON preventa_beta_fuentes(sucursal_id, fecha_preventa)
  `);

  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_preventa_beta_eventos_sucursal_fecha
      ON preventa_beta_eventos(sucursal_id, fecha_preventa)
  `);

  await client.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1
        FROM pg_trigger
        WHERE tgname = 'tr_preventa_beta_fuentes_updated_at'
      ) THEN
        CREATE TRIGGER tr_preventa_beta_fuentes_updated_at
        BEFORE UPDATE ON preventa_beta_fuentes
        FOR EACH ROW EXECUTE FUNCTION set_updated_at();
      END IF;
    END
    $$;
  `);

  await client.query(`ALTER TABLE preventa_beta_fuentes ENABLE ROW LEVEL SECURITY`);
  await client.query(`ALTER TABLE preventa_beta_fuentes FORCE ROW LEVEL SECURITY`);
  await client.query(`ALTER TABLE preventa_beta_eventos ENABLE ROW LEVEL SECURITY`);
  await client.query(`ALTER TABLE preventa_beta_eventos FORCE ROW LEVEL SECURITY`);

  await client.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'preventa_beta_fuentes'
          AND policyname = 'preventa_beta_fuentes_scope_policy'
      ) THEN
        CREATE POLICY preventa_beta_fuentes_scope_policy ON preventa_beta_fuentes
        FOR ALL
        USING (app_is_admin() OR sucursal_id = app_current_sucursal_id())
        WITH CHECK (app_is_admin() OR sucursal_id = app_current_sucursal_id());
      END IF;
    END
    $$;
  `);

  await client.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'preventa_beta_eventos'
          AND policyname = 'preventa_beta_eventos_scope_policy'
      ) THEN
        CREATE POLICY preventa_beta_eventos_scope_policy ON preventa_beta_eventos
        FOR ALL
        USING (app_is_admin() OR sucursal_id = app_current_sucursal_id())
        WITH CHECK (app_is_admin() OR sucursal_id = app_current_sucursal_id());
      END IF;
    END
    $$;
  `);
}

async function registerAuditEvent(client, {
  sucursalId,
  fecha,
  fuente,
  accion,
  nombreArchivo = "",
  detalle = {},
  actorUserId = null,
} = {}) {
  await client.query(
    `INSERT INTO preventa_beta_eventos (
       sucursal_id,
       fecha_preventa,
       fuente,
       accion,
       nombre_archivo,
       detalle_json,
       actor_user_id
     ) VALUES ($1, $2::DATE, $3, $4, $5, $6::jsonb, $7)`,
    [
      sucursalId,
      fecha,
      cleanString(fuente),
      cleanString(accion),
      cleanString(nombreArchivo),
      JSON.stringify(detalle || {}),
      actorUserId || null,
    ]
  );
}

async function ensureTruckRoutingColumns(client) {
  await client.query(`
    ALTER TABLE camiones
      ADD COLUMN IF NOT EXISTS tipo_camion VARCHAR(20) NOT NULL DEFAULT 'normal'
  `);
  await client.query(`
    ALTER TABLE camiones
      ADD COLUMN IF NOT EXISTS origen_sucursal_id BIGINT REFERENCES sucursales(id)
  `);
}

async function listAllowedSourceBranchCodes(client, sucursal, sourceKey) {
  if (!sucursal?.id) {
    return [];
  }
  if (sourceKey === "local") {
    return [cleanString(sucursal.codigo).toUpperCase()].filter(Boolean);
  }
  if (sourceKey !== "crossdocking") {
    return [];
  }

  await ensureTruckRoutingColumns(client);
  const result = await client.query(
    `SELECT DISTINCT so.codigo
       FROM camiones c
       JOIN sucursales so ON so.id = c.origen_sucursal_id
      WHERE c.sucursal_id = $1
        AND c.activo = TRUE
        AND COALESCE(c.tipo_camion, 'normal') = 'cross_docking'
      ORDER BY so.codigo`,
    [sucursal.id]
  );

  return result.rows
    .map((row) => cleanString(row.codigo).toUpperCase())
    .filter(Boolean);
}

async function buildSourceRules(client, sucursal) {
  const localBranches = await listAllowedSourceBranchCodes(client, sucursal, "local");
  const crossBranches = await listAllowedSourceBranchCodes(client, sucursal, "crossdocking");

  return {
    local: {
      expectedBranches: localBranches,
      scopeLabel: localBranches.length ? `Sucursal local ${localBranches.join(", ")}` : "Sucursal local",
    },
    crossdocking: {
      expectedBranches: crossBranches,
      scopeLabel: crossBranches.length
        ? `Origen crossdocking ${crossBranches.join(", ")}`
        : "Origen crossdocking configurado",
    },
  };
}

function validateAnalysisBranchScope(sourceKey, analysis, rule = {}) {
  const expectedBranches = Array.isArray(rule?.expectedBranches)
    ? rule.expectedBranches.map((value) => cleanString(value).toUpperCase()).filter(Boolean)
    : [];

  if (!expectedBranches.length) {
    return;
  }

  const allowed = new Set(expectedBranches);
  const observed = new Set();
  let missingRows = 0;

  (Array.isArray(analysis?.records) ? analysis.records : []).forEach((record) => {
    const branchCode = cleanString(record?.sucursal).toUpperCase();
    if (!branchCode) {
      missingRows += 1;
      return;
    }
    observed.add(branchCode);
  });

  if (!observed.size) {
    throw createHttpError(
      400,
      `No se pudo validar el Centro Destino del archivo ${SOURCE_LABELS[sourceKey] || sourceKey}. Esperado: ${expectedBranches.join(", ")}.`
    );
  }

  if (missingRows > 0) {
    throw createHttpError(
      400,
      `El archivo ${SOURCE_LABELS[sourceKey] || sourceKey} tiene filas sin Centro Destino. Esperado: ${expectedBranches.join(", ")}.`
    );
  }

  const invalidBranches = Array.from(observed).filter((branchCode) => !allowed.has(branchCode));
  if (invalidBranches.length) {
    throw createHttpError(
      400,
      `El Centro Destino del archivo ${SOURCE_LABELS[sourceKey] || sourceKey} no coincide con lo esperado. Esperado: ${expectedBranches.join(", ")}. Detectado: ${invalidBranches.join(", ")}.`
    );
  }
}

function mergeCrossAnalyses(existingAnalysis, incomingAnalysis) {
  if (!existingAnalysis) {
    return {
      analysis: incomingAnalysis,
      addedRecords: Array.isArray(incomingAnalysis?.records) ? incomingAnalysis.records.length : 0,
      mergeApplied: false,
    };
  }

  const existingLoads = new Set((existingAnalysis.records || []).map((record) => cleanString(record.carga)));
  const mergedRecords = [
    ...(existingAnalysis.records || []),
    ...(incomingAnalysis.records || []).filter((record) => !existingLoads.has(cleanString(record.carga))),
  ];
  const addedRecords = mergedRecords.length - (existingAnalysis.records || []).length;

  return {
    analysis: {
      ...incomingAnalysis,
      totalRows: Number(existingAnalysis.totalRows || 0) + Number(incomingAnalysis.totalRows || 0),
      duplicateLoads: Number(existingAnalysis.duplicateLoads || 0) + ((incomingAnalysis.records || []).length - addedRecords),
      sucursalesArchivo: Array.from(new Set([
        ...(Array.isArray(existingAnalysis.sucursalesArchivo) ? existingAnalysis.sucursalesArchivo : []),
        ...(Array.isArray(incomingAnalysis.sucursalesArchivo) ? incomingAnalysis.sucursalesArchivo : []),
      ])).sort((left, right) => left.localeCompare(right, "es")),
      records: mergedRecords,
    },
    addedRecords,
    mergeApplied: true,
  };
}

function getEventAnalysisSnapshot(detail) {
  if (!detail || typeof detail !== "object" || !detail.analysisSnapshot || typeof detail.analysisSnapshot !== "object") {
    return null;
  }
  return detail.analysisSnapshot;
}

function buildReplayableAnalysis(sourceKey, snapshot, specialTruckSet = new Set()) {
  const sanitized = sanitizeAnalysis(sourceKey, snapshot);
  return sourceKey === "local"
    ? normalizeLocalAnalysisWithSpecialTrucks(sanitized, specialTruckSet)
    : sanitized;
}

async function rebuildAnalysesFromActiveEvents(client, { sucursalId, fecha, specialTruckSet = new Set() }) {
  const eventsResult = await client.query(
    `SELECT id, fuente, accion, detalle_json
       FROM preventa_beta_eventos
      WHERE sucursal_id = $1
        AND fecha_preventa = $2::DATE
        AND deleted_at IS NULL
        AND accion IN ('upsert', 'merge')
      ORDER BY created_at ASC, id ASC`,
    [sucursalId, fecha]
  );

  const analyses = {
    local: null,
    crossdocking: null,
  };

  for (const row of eventsResult.rows) {
    const sourceKey = normalizeSourceKey(row.fuente);
    const snapshot = getEventAnalysisSnapshot(row.detalle_json);
    if (!snapshot) {
      throw createHttpError(409, "Esta preventa tiene movimientos antiguos sin suficiente detalle para recalcularla desde el historial.");
    }

    if (sourceKey === "local") {
      const replayAnalysis = buildReplayableAnalysis("local", snapshot, specialTruckSet);
      analyses.local = analyses.local
        ? mergeLocalAnalyses([analyses.local, replayAnalysis])
        : replayAnalysis;
      continue;
    }

    if (sourceKey === "crossdocking") {
      const replayAnalysis = buildReplayableAnalysis("crossdocking", snapshot, specialTruckSet);
      analyses.crossdocking = analyses.crossdocking
        ? mergeCrossAnalyses(analyses.crossdocking, replayAnalysis).analysis
        : replayAnalysis;
    }
  }

  return analyses;
}

async function persistAnalysesForScope(client, { sucursalId, fecha, analyses, actorUserId }) {
  await client.query(
    `UPDATE preventa_beta_fuentes
        SET deleted_at = CURRENT_TIMESTAMP,
            updated_by = $3,
            updated_at = CURRENT_TIMESTAMP
      WHERE sucursal_id = $1
        AND fecha_preventa = $2::DATE
        AND deleted_at IS NULL`,
    [sucursalId, fecha, actorUserId || null]
  );

  for (const sourceKey of ["local", "crossdocking"]) {
    const analysis = analyses?.[sourceKey];
    if (!analysis || !Array.isArray(analysis.records) || !analysis.records.length) {
      continue;
    }

    const { summary, detail, fileName } = splitStoredAnalysis(analysis);
    await client.query(
      `INSERT INTO preventa_beta_fuentes (
         sucursal_id,
         fecha_preventa,
         fuente,
         nombre_archivo,
         summary_json,
         detail_json,
         created_by,
         updated_by
       ) VALUES ($1, $2::DATE, $3, $4, $5::jsonb, $6::jsonb, $7, $7)
       ON CONFLICT (sucursal_id, fecha_preventa, fuente)
       DO UPDATE SET
         nombre_archivo = EXCLUDED.nombre_archivo,
         summary_json = EXCLUDED.summary_json,
         detail_json = EXCLUDED.detail_json,
         deleted_at = NULL,
         updated_by = EXCLUDED.updated_by,
         updated_at = CURRENT_TIMESTAMP`,
      [
        sucursalId,
        fecha,
        sourceKey,
        cleanString(fileName),
        JSON.stringify(summary),
        JSON.stringify(detail),
        actorUserId || null,
      ]
    );
  }
}

async function listSpecialTruckBases(client, sucursalId) {
  await client.query(`
    ALTER TABLE camiones
      ADD COLUMN IF NOT EXISTS tipo_camion VARCHAR(20) NOT NULL DEFAULT 'normal'
  `);
  const result = await client.query(
    `SELECT numero_camion
       FROM camiones
      WHERE sucursal_id = $1
        AND activo = TRUE
        AND COALESCE(tipo_camion, 'normal') = 'especial'`,
    [sucursalId]
  );

  return new Set(
    result.rows
      .map((row) => cleanString(row.numero_camion))
      .filter(Boolean)
  );
}

function buildLocalFamilyClassification(records = [], specialTruckSet = new Set()) {
  const trucks = new Map();
  const summary = {
    supermercado: 0,
    ruta: 0,
    especial: 0,
    desconocido: 0,
  };

  records.forEach((record) => {
    const parsedTrip = parseTripCode(record?.camViaje);
    const camion = cleanString(record?.camionBase) || parsedTrip.camionBase;
    if (!camion) {
      return;
    }
    const current = trucks.get(camion) || { suffixes: new Set() };
    if (parsedTrip.suffix) {
      current.suffixes.add(parsedTrip.suffix);
    }
    trucks.set(camion, current);
  });

  trucks.forEach((truck, camion) => {
    if (specialTruckSet.has(camion)) {
      summary.especial += 1;
      return;
    }
    if (truck.suffixes.has("U")) {
      summary.supermercado += 1;
    }
    if (truck.suffixes.has("A")) {
      summary.ruta += 1;
    }
    if (!truck.suffixes.has("U") && !truck.suffixes.has("A")) {
      summary.especial += 1;
    }
  });

  return { summary };
}

function normalizeLocalAnalysisWithSpecialTrucks(analysis, specialTruckSet = new Set()) {
  if (!analysis || typeof analysis !== "object") {
    return analysis;
  }

  const normalizedRecords = Array.isArray(analysis.records)
    ? analysis.records.map((record) => {
        const parsedTrip = parseTripCode(record?.camViaje);
        const camionBase = cleanString(record?.camionBase) || parsedTrip.camionBase;
        const isSpecial = camionBase && specialTruckSet.has(camionBase);
        return {
          ...record,
          camViaje: parsedTrip.camViaje || cleanString(record?.camViaje).toUpperCase(),
          camionBase,
          tripKind: isSpecial && parsedTrip.suffix === "A"
            ? "reload"
            : (cleanString(record?.tripKind) === "first" ? "first" : "reload"),
        };
      })
    : [];

  const { summary } = buildLocalFamilyClassification(normalizedRecords, specialTruckSet);

  return {
    ...analysis,
    familySummary: summary,
    records: normalizedRecords.map((record) => ({
      ...record,
      sourceLabel: resolveLocalFamilyLabel({
        camionBase: record.camionBase,
        tripSuffix: parseTripCode(record.camViaje).suffix,
        specialTruckSet,
      }),
    })),
  };
}

function mergeLocalAnalyses(analysisList = []) {
  const recordsByLoad = new Map();
  const sucursalesArchivo = new Set();
  const familySummary = {
    supermercado: 0,
    ruta: 0,
    especial: 0,
    desconocido: 0,
  };
  let totalRows = 0;
  let duplicateLoads = 0;
  let fileName = "";
  let fileSize = 0;
  let fileLastModified = 0;
  let sheetName = "";
  let assignedFecha = "";
  let detectedFecha = "";

  analysisList.forEach((analysis) => {
    if (!analysis) {
      return;
    }
    totalRows += Number(analysis.totalRows || 0);
    duplicateLoads += Number(analysis.duplicateLoads || 0);
    assignedFecha = cleanString(analysis.assignedFecha) || assignedFecha;
    detectedFecha = cleanString(analysis.detectedFecha) || detectedFecha;
    fileName = cleanString(analysis.fileName) || fileName;
    fileSize = Number(analysis.fileSize || 0) || fileSize;
    fileLastModified = Number(analysis.fileLastModified || 0) || fileLastModified;
    sheetName = cleanString(analysis.sheetName) || sheetName;
    (Array.isArray(analysis.sucursalesArchivo) ? analysis.sucursalesArchivo : []).forEach((code) => {
      const normalized = cleanString(code).toUpperCase();
      if (normalized) {
        sucursalesArchivo.add(normalized);
      }
    });
    const currentFamily = analysis.familySummary && typeof analysis.familySummary === "object"
      ? analysis.familySummary
      : {};
    familySummary.supermercado += Number(currentFamily.supermercado || 0);
    familySummary.ruta += Number(currentFamily.ruta || 0);
    familySummary.especial += Number(currentFamily.especial || 0) + Number(currentFamily.desconocido || 0);

    (Array.isArray(analysis.records) ? analysis.records : []).forEach((record) => {
      const carga = cleanString(record?.carga);
      if (!carga || recordsByLoad.has(carga)) {
        return;
      }
      recordsByLoad.set(carga, sanitizeRecord(record, "local"));
    });
  });

  return {
    sourceKey: "local",
    sourceLabel: SOURCE_LABELS.local,
    assignedFecha,
    detectedFecha,
    fileName,
    fileSize,
    fileLastModified,
    sheetName,
    sucursalesArchivo: Array.from(sucursalesArchivo).sort((a, b) => a.localeCompare(b, "es")),
    familySummary,
    totalRows,
    duplicateLoads,
    records: Array.from(recordsByLoad.values()).sort((left, right) => String(left.carga).localeCompare(String(right.carga), "es", { numeric: true })),
  };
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
    await ensurePreventaBetaTable(client);
    scope = await resolveScope(
      client,
      req,
      url.searchParams.get("sucursal"),
      url.searchParams.get("fecha")
    );
    const sourceRules = await buildSourceRules(client, scope.sucursal);

    const result = await client.query(
      `SELECT fuente, nombre_archivo, summary_json, detail_json
       FROM preventa_beta_fuentes
       WHERE sucursal_id = $1
         AND fecha_preventa = $2::DATE
         AND deleted_at IS NULL
       ORDER BY fuente`,
      [scope.sucursal.id, scope.fecha]
    );
    const specialTruckSet = await listSpecialTruckBases(client, scope.sucursal.id);

    const eventsResult = await client.query(
      `SELECT
         e.id,
         e.fuente,
         e.accion,
         e.nombre_archivo,
         e.detalle_json,
         e.created_at,
         TO_CHAR(e.created_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS') AS created_at_local,
         e.deleted_at,
         TO_CHAR(e.deleted_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS') AS deleted_at_local,
         COALESCE(NULLIF(BTRIM(u.nombre), ''), NULLIF(BTRIM(u.username), ''), 'Usuario') AS actor_nombre,
         COALESCE(NULLIF(BTRIM(du.nombre), ''), NULLIF(BTRIM(du.username), ''), 'Usuario') AS deleted_by_nombre
       FROM preventa_beta_eventos e
       LEFT JOIN usuarios u ON u.id = e.actor_user_id
       LEFT JOIN usuarios du ON du.id = e.deleted_by_user_id
       WHERE e.sucursal_id = $1
         AND e.fecha_preventa = $2::DATE
       ORDER BY COALESCE(e.deleted_at, e.created_at) DESC, e.id DESC
       LIMIT 20`,
      [scope.sucursal.id, scope.fecha]
    );

    await client.query("COMMIT");

    const hydratedRows = result.rows.map((row) => {
      const analysis = hydrateStoredAnalysis(row);
      return LOCAL_SOURCE_KEYS.has(cleanString(analysis.sourceKey).toLowerCase())
        ? normalizeLocalAnalysisWithSpecialTrucks(analysis, specialTruckSet)
        : analysis;
    });
    const analyses = {};
    const localAnalyses = hydratedRows.filter((analysis) => LOCAL_SOURCE_KEYS.has(cleanString(analysis.sourceKey).toLowerCase()));
    const crossAnalysis = hydratedRows.find((analysis) => cleanString(analysis.sourceKey).toLowerCase() === "crossdocking") || null;

    if (localAnalyses.length) {
      analyses.local = mergeLocalAnalyses(localAnalyses);
    }
    if (crossAnalysis) {
      analyses.crossdocking = crossAnalysis;
    }

    const activeUploadEvents = eventsResult.rows.filter((row) => {
      const action = normalizeSourceKey(row.accion);
      return !row.deleted_at && (action === "upsert" || action === "merge");
    });
    const canReplayEntireScope = activeUploadEvents.every((row) => Boolean(getEventAnalysisSnapshot(row.detalle_json)));

    return sendJson(res, 200, {
      ok: true,
      scope: {
        rol: scope.context.role,
        sucursal: scope.sucursal.codigo,
        fecha: scope.fecha,
      },
      sourceRules,
      analyses,
      events: eventsResult.rows.map((row) => ({
        id: Number(row.id) || 0,
        sourceKey: cleanString(row.fuente),
        action: cleanString(row.accion),
        fileName: cleanString(row.nombre_archivo),
        actorName: cleanString(row.actor_nombre) || "Usuario",
        createdAt: cleanString(row.created_at_local),
        deletedAt: cleanString(row.deleted_at_local),
        deletedByName: cleanString(row.deleted_by_nombre) || "",
        allowDelete: canReplayEntireScope
          && !row.deleted_at
          && ["upsert", "merge"].includes(cleanString(row.accion).toLowerCase())
          && Boolean(getEventAnalysisSnapshot(row.detalle_json)),
        detail: row.detalle_json && typeof row.detalle_json === "object" ? row.detalle_json : {},
      })),
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => null);
    logApiError({
      req,
      context: scope?.context || null,
      area: "preventa-beta.get",
      error,
      extra: { sucursal: scope?.sucursal?.codigo || "", fecha: scope?.fecha || "" },
    });
    const statusCode = Number(error?.statusCode) || 500;
    return sendJson(res, statusCode, {
      ok: false,
      error: statusCode >= 500 ? "No se pudo consultar la preventa" : error.message,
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
    const requestedSourceKey = normalizeSourceKey(body.sourceKey);
    if (!SOURCE_KEYS.has(requestedSourceKey)) {
      throw createHttpError(400, "Fuente inválida");
    }
    const sourceKey = LOCAL_SOURCE_KEYS.has(requestedSourceKey) ? "local" : requestedSourceKey;

    const analysis = sanitizeAnalysis(sourceKey, body.analysis);
    const isMerge = sourceKey === "local" || body.merge === true;

    await client.query("BEGIN");
    await ensurePreventaBetaTable(client);
    scope = await resolveScope(client, req, body.sucursal, body.fecha);
    ensureDashboardMutationAccess(scope.context);
    ensureOpenMonthForMutation(scope.context, scope.fecha);
    const sourceRules = await buildSourceRules(client, scope.sucursal);
    const specialTruckSet = sourceKey === "local"
      ? await listSpecialTruckBases(client, scope.sucursal.id)
      : new Set();
    const normalizedAnalysis = sourceKey === "local"
      ? normalizeLocalAnalysisWithSpecialTrucks({ ...analysis, assignedFecha: scope.fecha }, specialTruckSet)
      : { ...analysis, assignedFecha: scope.fecha };

    if (!normalizedAnalysis.detectedFecha) {
      throw createHttpError(400, "No se pudo detectar la Fecha documento del Excel.");
    }
    if (normalizedAnalysis.detectedFecha !== scope.fecha) {
      throw createHttpError(400, `La Fecha documento del Excel (${normalizedAnalysis.detectedFecha}) no coincide con la preventa seleccionada (${scope.fecha}).`);
    }
    validateAnalysisBranchScope(sourceKey, normalizedAnalysis, sourceRules[sourceKey]);

    const existingResult = await client.query(
      `SELECT fuente, nombre_archivo, summary_json, detail_json
       FROM preventa_beta_fuentes
       WHERE sucursal_id = $1
         AND fecha_preventa = $2::DATE
         AND deleted_at IS NULL
         AND fuente = ANY($3::TEXT[])`,
      [
        scope.sucursal.id,
        scope.fecha,
        Array.from(sourceKey === "local" ? LOCAL_SOURCE_KEYS : [sourceKey]),
      ]
    );
    const existingAnalyses = existingResult.rows.map((row) => {
      const existingAnalysis = hydrateStoredAnalysis(row);
      return sourceKey === "local"
        ? normalizeLocalAnalysisWithSpecialTrucks(existingAnalysis, specialTruckSet)
        : existingAnalysis;
    });

    let storedAnalysis = normalizedAnalysis;
    let mergeApplied = false;
    let addedRecords = normalizedAnalysis.records.length;

    if (sourceKey === "local") {
      const previousLocal = mergeLocalAnalyses(existingAnalyses);
      const previousLoads = new Set((previousLocal.records || []).map((record) => cleanString(record.carga)));
      storedAnalysis = mergeLocalAnalyses([...existingAnalyses, normalizedAnalysis]);
      addedRecords = (storedAnalysis.records || []).filter((record) => !previousLoads.has(cleanString(record.carga))).length;
      mergeApplied = existingAnalyses.length > 0;
    } else if (isMerge && existingAnalyses.length > 0) {
      const merged = mergeCrossAnalyses(existingAnalyses[0], normalizedAnalysis);
      addedRecords = merged.addedRecords;
      mergeApplied = merged.mergeApplied;
      storedAnalysis = merged.analysis;
    }

    const { summary, detail, fileName } = splitStoredAnalysis(storedAnalysis);

    const result = await client.query(
      `INSERT INTO preventa_beta_fuentes (
         sucursal_id,
         fecha_preventa,
         fuente,
         nombre_archivo,
         summary_json,
         detail_json,
         created_by,
         updated_by
       ) VALUES ($1, $2::DATE, $3, $4, $5::jsonb, $6::jsonb, $7, $7)
       ON CONFLICT (sucursal_id, fecha_preventa, fuente)
       DO UPDATE SET
         nombre_archivo = EXCLUDED.nombre_archivo,
         summary_json = EXCLUDED.summary_json,
         detail_json = EXCLUDED.detail_json,
         deleted_at = NULL,
         updated_by = EXCLUDED.updated_by,
         updated_at = CURRENT_TIMESTAMP
       RETURNING fuente, nombre_archivo, summary_json, detail_json`,
      [
        scope.sucursal.id,
        scope.fecha,
        sourceKey,
        fileName,
        JSON.stringify(summary),
        JSON.stringify(detail),
        scope.context.userId,
      ]
    );

    if (sourceKey === "local") {
      await client.query(
        `UPDATE preventa_beta_fuentes
         SET deleted_at = CURRENT_TIMESTAMP,
             updated_by = $4,
             updated_at = CURRENT_TIMESTAMP
         WHERE sucursal_id = $1
           AND fecha_preventa = $2::DATE
           AND fuente = ANY($3::TEXT[])
           AND fuente <> 'local'
           AND deleted_at IS NULL`,
        [scope.sucursal.id, scope.fecha, ["supermercado", "ruta"], scope.context.userId]
      );
    }

    await registerAuditEvent(client, {
      sucursalId: scope.sucursal.id,
      fecha: scope.fecha,
      fuente: sourceKey,
      accion: mergeApplied ? "merge" : "upsert",
      nombreArchivo: fileName,
      detalle: {
        detectedFecha: storedAnalysis.detectedFecha,
        assignedFecha: storedAnalysis.assignedFecha,
        totalRows: storedAnalysis.totalRows,
        duplicateLoads: storedAnalysis.duplicateLoads,
        addedRecords,
        totalRecords: Array.isArray(storedAnalysis.records) ? storedAnalysis.records.length : 0,
        familySummary: storedAnalysis.familySummary || {},
        analysisSnapshot: normalizedAnalysis,
      },
      actorUserId: scope.context.userId,
    });

    await client.query("COMMIT");

    return sendJson(res, 200, {
      ok: true,
      merge: mergeApplied,
      addedRecords,
      scope: {
        rol: scope.context.role,
        sucursal: scope.sucursal.codigo,
        fecha: scope.fecha,
      },
      analysis: sourceKey === "local"
        ? normalizeLocalAnalysisWithSpecialTrucks(hydrateStoredAnalysis(result.rows[0]), specialTruckSet)
        : hydrateStoredAnalysis(result.rows[0]),
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => null);
    logApiError({
      req,
      context: scope?.context || null,
      area: "preventa-beta.post",
      error,
      extra: {
        sucursal: scope?.sucursal?.codigo || cleanString(body?.sucursal),
        fecha: scope?.fecha || cleanString(body?.fecha),
        fuente: cleanString(body?.sourceKey),
      },
    });
    const statusCode = Number(error?.statusCode) || 500;
    return sendJson(res, statusCode, {
      ok: false,
      error: statusCode >= 500 ? "No se pudo guardar la preventa" : error.message,
      detail: error.message,
    });
  } finally {
    client.release();
  }
}

async function handleDelete(req, res) {
  const body = await readJsonBody(req).catch(() => ({}));
  const client = await getPool().connect();
  let scope = null;

  try {
    const eventId = Number(body?.eventId) || 0;
    const requestedSourceKey = normalizeSourceKey(body.sourceKey);
    const sourceKey = eventId > 0
      ? ""
      : (LOCAL_SOURCE_KEYS.has(requestedSourceKey) ? "local" : requestedSourceKey);
    if (eventId <= 0 && !SOURCE_KEYS.has(requestedSourceKey)) {
      throw createHttpError(400, "Fuente inválida");
    }

    await client.query("BEGIN");
    await ensurePreventaBetaTable(client);
    scope = await resolveScope(client, req, body.sucursal, body.fecha);
    ensureDashboardMutationAccess(scope.context);
    ensureOpenMonthForMutation(scope.context, scope.fecha);
    ensureAdminDeleteAccess(scope.context);

    if (eventId > 0) {
      const targetEventResult = await client.query(
        `SELECT id, fuente, accion, nombre_archivo, detalle_json, deleted_at
           FROM preventa_beta_eventos
          WHERE id = $1
            AND sucursal_id = $2
            AND fecha_preventa = $3::DATE
          LIMIT 1`,
        [eventId, scope.sucursal.id, scope.fecha]
      );
      const targetEvent = targetEventResult.rows[0];
      if (!targetEvent) {
        throw createHttpError(404, "Movimiento no encontrado para esta preventa.");
      }
      if (targetEvent.deleted_at) {
        throw createHttpError(409, "Este movimiento ya fue anulado previamente.");
      }
      if (!["upsert", "merge"].includes(cleanString(targetEvent.accion).toLowerCase())) {
        throw createHttpError(400, "Solo se pueden anular cargas o complementos de preventa.");
      }
      if (!getEventAnalysisSnapshot(targetEvent.detalle_json)) {
        throw createHttpError(409, "Este movimiento es histórico y no tiene suficiente detalle para revertirlo.");
      }

      await client.query(
        `UPDATE preventa_beta_eventos
            SET deleted_at = CURRENT_TIMESTAMP,
                deleted_by_user_id = $2
          WHERE id = $1`,
        [eventId, scope.context.userId]
      );

      const specialTruckSet = await listSpecialTruckBases(client, scope.sucursal.id);
      const rebuiltAnalyses = await rebuildAnalysesFromActiveEvents(client, {
        sucursalId: scope.sucursal.id,
        fecha: scope.fecha,
        specialTruckSet,
      });
      await persistAnalysesForScope(client, {
        sucursalId: scope.sucursal.id,
        fecha: scope.fecha,
        analyses: rebuiltAnalyses,
        actorUserId: scope.context.userId,
      });

      await client.query("COMMIT");

      return sendJson(res, 200, {
        ok: true,
        scope: {
          rol: scope.context.role,
          sucursal: scope.sucursal.codigo,
          fecha: scope.fecha,
        },
        deleted: true,
        eventId,
      });
    }

    const existingResult = await client.query(
      `SELECT fuente, nombre_archivo, summary_json, detail_json
       FROM preventa_beta_fuentes
       WHERE sucursal_id = $1
         AND fecha_preventa = $2::DATE
         AND deleted_at IS NULL
         AND fuente = ANY($3::TEXT[])`,
      [
        scope.sucursal.id,
        scope.fecha,
        Array.from(sourceKey === "local" ? LOCAL_SOURCE_KEYS : [sourceKey]),
      ]
    );
    const existingAnalyses = existingResult.rows.map((row) => hydrateStoredAnalysis(row));
    const deleteSummary = sourceKey === "local"
      ? mergeLocalAnalyses(existingAnalyses)
      : (existingAnalyses[0] || null);
    const deletedFiles = Array.from(
      new Set(existingAnalyses.map((analysis) => cleanString(analysis.fileName)).filter(Boolean))
    );

    const sourceKeysToDelete = Array.from(sourceKey === "local" ? LOCAL_SOURCE_KEYS : [sourceKey]);
    await client.query(
      `UPDATE preventa_beta_fuentes
       SET deleted_at = CURRENT_TIMESTAMP,
           updated_by = $4,
           updated_at = CURRENT_TIMESTAMP
       WHERE sucursal_id = $1
         AND fecha_preventa = $2::DATE
         AND fuente = ANY($3::TEXT[])
         AND deleted_at IS NULL`,
      [
        scope.sucursal.id,
        scope.fecha,
        sourceKeysToDelete,
        scope.context.userId,
      ]
    );

    await client.query(
      `UPDATE preventa_beta_eventos
          SET deleted_at = CURRENT_TIMESTAMP,
              deleted_by_user_id = $4
        WHERE sucursal_id = $1
          AND fecha_preventa = $2::DATE
          AND fuente = ANY($3::TEXT[])
          AND accion IN ('upsert', 'merge')
          AND deleted_at IS NULL`,
      [
        scope.sucursal.id,
        scope.fecha,
        sourceKeysToDelete,
        scope.context.userId,
      ]
    );

    await registerAuditEvent(client, {
      sucursalId: scope.sucursal.id,
      fecha: scope.fecha,
      fuente: sourceKey,
      accion: "delete",
      nombreArchivo: deletedFiles.join(" · ").slice(0, 255),
      detalle: {
        softDeleted: true,
        protectedBySamples: false,
        deletedRecords: Array.isArray(deleteSummary?.records) ? deleteSummary.records.length : 0,
        deletedFiles,
      },
      actorUserId: scope.context.userId,
    });

    await client.query("COMMIT");

    return sendJson(res, 200, {
      ok: true,
      scope: {
        rol: scope.context.role,
        sucursal: scope.sucursal.codigo,
        fecha: scope.fecha,
      },
      deleted: true,
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => null);
    logApiError({
      req,
      context: scope?.context || null,
      area: "preventa-beta.delete",
      error,
      extra: {
        sucursal: scope?.sucursal?.codigo || cleanString(body?.sucursal),
        fecha: scope?.fecha || cleanString(body?.fecha),
        fuente: cleanString(body?.sourceKey),
      },
    });
    const statusCode = Number(error?.statusCode) || 500;
    return sendJson(res, statusCode, {
      ok: false,
      error: statusCode >= 500 ? "No se pudo borrar la preventa" : error.message,
      detail: error.message,
    });
  } finally {
    client.release();
  }
}

module.exports = async function preventaBetaHandler(req, res) {
  if (req.method === "GET") {
    return handleGet(req, res);
  }
  if (req.method === "POST") {
    return handlePost(req, res);
  }
  if (req.method === "DELETE") {
    return handleDelete(req, res);
  }
  return methodNotAllowed(res, ["GET", "POST", "DELETE"]);
};
