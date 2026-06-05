const SOURCE_ORDER = ["local", "crossdocking"];
const LEGACY_LOCAL_SOURCE_KEYS = ["local", "supermercado", "ruta"];
const STORAGE_KEY = "muestras-preventa-beta-state-v3";
const PREVENTA_SNAPSHOT_KEY = "muestras-preventa-beta-snapshots-v1";
const PREVENTA_SNAPSHOT_MAX_AGE_MS = 12 * 60 * 60 * 1000;
const PREVENTA_SNAPSHOT_LIMIT = 6;
const MONTH_NAMES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];
const SOURCE_LABELS = {
  local: "Local",
  crossdocking: "Crossdocking",
};
const REQUIRED_HEADERS = {
  fecha: ["fechadocumento", "fechadedocumento"],
  carga: ["carga"],
  sucursal: ["centrodestino"],
  pallets: ["npallets", "nropallets", "nopallets"],
  camViaje: ["camviaje"],
  cajas: ["cajas"],
};
const REQUIRED_HEADER_LABELS = {
  fecha: "Fecha documento",
  carga: "Carga",
  sucursal: "Centro Destino",
  pallets: "N°.Pallets",
  camViaje: "Cam/Viaje",
  cajas: "Cajas",
};

const state = {
  authToken: "",
  session: null,
  sucursales: [],
  selectedSucursal: "",
  selectedFecha: "",
  detailView: "local",
  auditEvents: [],
  sourceRules: {},
  deletingEventId: 0,
  sources: {
    local: createSourceState(),
    crossdocking: createSourceState(),
  },
  consolidated: createEmptyConsolidated(),
};

const preventaMain = document.querySelector("#preventaMain");
const preventaBlocked = document.querySelector("#preventaBlocked");
const preventaBlockedTitle = document.querySelector("#preventaBlockedTitle");
const preventaBlockedMessage = document.querySelector("#preventaBlockedMessage");
const preventaUserBadge = document.querySelector("#preventaUserBadge");
const preventaDate = document.querySelector("#preventaDate");
const preventaDateButton = document.querySelector("#preventaDateButton");
const preventaDateLabel = document.querySelector("#preventaDateLabel");
const preventaDatePopover = document.querySelector("#preventaDatePopover");
const preventaPrevMonthButton = document.querySelector("#preventaPrevMonthButton");
const preventaNextMonthButton = document.querySelector("#preventaNextMonthButton");
const preventaTodayButton = document.querySelector("#preventaTodayButton");
const preventaCloseCalendarButton = document.querySelector("#preventaCloseCalendarButton");
const preventaCalendarTitle = document.querySelector("#preventaCalendarTitle");
const preventaCalendarGrid = document.querySelector("#preventaCalendarGrid");
const preventaSucursalWrap = document.querySelector("#preventaSucursalWrap");
const preventaSucursal = document.querySelector("#preventaSucursal");
const preventaStartupOverlay = document.querySelector("#preventaStartupOverlay");
const preventaStartupLabel = document.querySelector("#preventaStartupLabel");

const localConsolidatedPanel = document.querySelector("#localConsolidatedPanel");
const localSummaryDateBadge = document.querySelector("#localSummaryDateBadge");
const localSummaryBranchBadge = document.querySelector("#localSummaryBranchBadge");
const localSummaryFirstTrips = document.querySelector("#localSummaryFirstTrips");
const localSummaryReloadTrips = document.querySelector("#localSummaryReloadTrips");
const localSummaryTickets = document.querySelector("#localSummaryTickets");
const localSummaryLoads = document.querySelector("#localSummaryLoads");
const localSummaryBoxes = document.querySelector("#localSummaryBoxes");

const crossConsolidatedPanel = document.querySelector("#crossConsolidatedPanel");
const crossSummaryDateBadge = document.querySelector("#crossSummaryDateBadge");
const crossSummaryBranchBadge = document.querySelector("#crossSummaryBranchBadge");
const crossSummaryFirstTrips = document.querySelector("#crossSummaryFirstTrips");
const crossSummaryReloadTrips = document.querySelector("#crossSummaryReloadTrips");
const crossSummaryTickets = document.querySelector("#crossSummaryTickets");
const crossSummaryLoads = document.querySelector("#crossSummaryLoads");
const crossSummaryBoxes = document.querySelector("#crossSummaryBoxes");
const truckDetailPanel = document.querySelector("#truckDetailPanel");
const truckDetailTitle = document.querySelector("#truckDetailTitle");
const truckDetailMeta = document.querySelector("#truckDetailMeta");
const truckDetailList = document.querySelector("#truckDetailList");
const localDetailButton = document.querySelector("#localDetailButton");
const crossDetailButton = document.querySelector("#crossDetailButton");
const preventaHistoryList = document.querySelector("#preventaHistoryList");
const preventaHistoryPanel = document.querySelector("#preventaHistoryPanel");

const sourceElements = {
  local: buildSourceElements("local"),
  crossdocking: buildSourceElements("crossdocking"),
};

const groupElements = {
  local: {
    panel: localConsolidatedPanel,
    dateBadge: localSummaryDateBadge,
    branchBadge: localSummaryBranchBadge,
    firstTrips: localSummaryFirstTrips,
    reloadTrips: localSummaryReloadTrips,
    tickets: localSummaryTickets,
    loads: localSummaryLoads,
    boxes: localSummaryBoxes,
  },
  cross: {
    panel: crossConsolidatedPanel,
    dateBadge: crossSummaryDateBadge,
    branchBadge: crossSummaryBranchBadge,
    firstTrips: crossSummaryFirstTrips,
    reloadTrips: crossSummaryReloadTrips,
    tickets: crossSummaryTickets,
    loads: crossSummaryLoads,
    boxes: crossSummaryBoxes,
  },
};

let preventaCalendarCursor = new Date();
let activeScopeRequestId = 0;

function createSourceState() {
  return {
    file: null,
    analysis: null,
    error: "",
  };
}

function createEmptyGroup({ title, branchLabel, showPanel = true, emptyMessage = "" } = {}) {
  return {
    hasData: false,
    showPanel,
    title: title || "",
    branchLabel: branchLabel || "",
    totals: {
      firstTrips: 0,
      reloadTrips: 0,
      tickets: 0,
      loads: 0,
      boxes: 0,
    },
    trucks: [],
    emptyMessage,
  };
}

function createEmptyConsolidated(status = "Selecciona la fecha preventa para empezar.") {
  return {
    status,
    local: createEmptyGroup({
      title: "Local",
      branchLabel: "",
      showPanel: true,
      emptyMessage: "Analiza la preventa local para ver el detalle.",
    }),
    cross: createEmptyGroup({
      title: "Crossdocking",
      branchLabel: "",
      showPanel: false,
      emptyMessage: "Analiza crossdocking para ver el detalle de esa sucursal.",
    }),
  };
}

function buildSourceElements(key) {
  return {
    card: document.querySelector(`[data-source-card="${key}"]`),
    fileInput: document.querySelector(`#${key}File`),
    dropZone: document.querySelector(`#${key}DropZone`),
    fileName: document.querySelector(`#${key}FileName`),
    meta: document.querySelector(`#${key}Meta`),
    stateBadge: document.querySelector(`#${key}StateBadge`),
    analyzeButton: document.querySelector(`#${key}AnalyzeButton`),
    clearButton: document.querySelector(`#${key}ClearButton`),
    mergeBanner: document.querySelector(`#${key}MergeBanner`),
    mergeBannerMeta: document.querySelector(`#${key}MergeBannerMeta`),
    mergeCancelBtn: document.querySelector(`#${key}MergeCancelBtn`),
    status: document.querySelector(`#${key}Status`),
  };
}

function cleanString(value) {
  return String(value || "").trim();
}

function readLocalJson(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeLocalJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function prunePreventaSnapshots(rawSnapshots) {
  const snapshots = rawSnapshots && typeof rawSnapshots === "object" ? rawSnapshots : {};
  const now = Date.now();
  return Object.fromEntries(
    Object.entries(snapshots)
      .filter(([, entry]) => entry && typeof entry === "object")
      .filter(([, entry]) => typeof entry.savedAt === "number" && now - entry.savedAt <= PREVENTA_SNAPSHOT_MAX_AGE_MS)
      .sort((left, right) => Number(right[1].savedAt || 0) - Number(left[1].savedAt || 0))
      .slice(0, PREVENTA_SNAPSHOT_LIMIT)
  );
}

function getPreventaScopeKey({ sucursal = "", fecha = "" } = {}) {
  return [cleanString(sucursal).toUpperCase(), cleanString(fecha)].join("|");
}

function readPreventaSnapshot(scopeKey) {
  const cleanedScopeKey = cleanString(scopeKey);
  if (!cleanedScopeKey) {
    return null;
  }
  const snapshots = prunePreventaSnapshots(readLocalJson(PREVENTA_SNAPSHOT_KEY));
  writeLocalJson(PREVENTA_SNAPSHOT_KEY, snapshots);
  return snapshots[cleanedScopeKey] || null;
}

function persistPreventaSnapshot({ sucursal = "", fecha = "" } = {}) {
  const scopeKey = getPreventaScopeKey({ sucursal, fecha });
  if (!cleanString(scopeKey)) {
    return;
  }
  const snapshots = prunePreventaSnapshots(readLocalJson(PREVENTA_SNAPSHOT_KEY));
  snapshots[scopeKey] = {
    savedAt: Date.now(),
    analyses: normalizeAnalysesForUi({
      local: state.sources.local.analysis,
      crossdocking: state.sources.crossdocking.analysis,
    }),
    events: Array.isArray(state.auditEvents) ? state.auditEvents : [],
  };
  writeLocalJson(PREVENTA_SNAPSHOT_KEY, prunePreventaSnapshots(snapshots));
}

function hydratePreventaSnapshot({ sucursal = "", fecha = "" } = {}) {
  const snapshot = readPreventaSnapshot(getPreventaScopeKey({ sucursal, fecha }));
  if (!snapshot) {
    return false;
  }
  replaceSourcesFromAnalyses(snapshot.analyses || {});
  state.auditEvents = Array.isArray(snapshot.events) ? snapshot.events : [];
  recomputeConsolidated();
  return true;
}

let preventaStartupHideTimer = 0;
function setStartupOverlayVisible(visible, message = "Cargando preventa...") {
  if (!preventaStartupOverlay) {
    return;
  }
  if (preventaStartupLabel && message) {
    preventaStartupLabel.textContent = message;
  }
  if (preventaStartupHideTimer) {
    window.clearTimeout(preventaStartupHideTimer);
    preventaStartupHideTimer = 0;
  }
  if (visible) {
    preventaStartupOverlay.hidden = false;
    preventaStartupOverlay.classList.remove("is-leaving");
    return;
  }
  preventaStartupOverlay.classList.add("is-leaving");
  preventaStartupHideTimer = window.setTimeout(() => {
    preventaStartupOverlay.hidden = true;
    preventaStartupOverlay.classList.remove("is-leaving");
  }, 220);
}

function waitForNextPaint() {
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(resolve);
    });
  });
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function normalizeHeader(value) {
  return cleanString(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function normalizeRole(value) {
  return window.MUESTRAS_SESSION?.normalizeRoleCode?.(value) || cleanString(value).toLowerCase();
}

function isAdminSession(session) {
  return normalizeRole(session?.rol) === "admin" || session?.isAdmin === true;
}

function canDeleteStoredPreventa() {
  return isAdminSession(state.session);
}

function getCurrentMonthStartIso() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Santiago",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const year = parts.find((part) => part.type === "year")?.value || "1970";
  const month = parts.find((part) => part.type === "month")?.value || "01";
  return `${year}-${month}-01`;
}

function isHistoricalMonthLocked() {
  if (isAdminSession(state.session)) {
    return false;
  }
  return cleanString(state.selectedFecha) < getCurrentMonthStartIso();
}

function canAccessModule(session) {
  const role = normalizeRole(session?.rol);
  return role === "admin" || role === "jefe" || role === "expedicion";
}

function redirectToLogin() {
  const next = encodeURIComponent(`${window.location.pathname}${window.location.search}`);
  window.location.replace(`/login?next=${next}`);
}

function showBlocked(title, message) {
  preventaMain.hidden = true;
  preventaBlocked.hidden = false;
  preventaBlockedTitle.textContent = title;
  preventaBlockedMessage.textContent = message;
}

function fillSelect(select, items, mapFn = (item) => ({ value: item, label: item })) {
  select.innerHTML = "";
  items.forEach((item) => {
    const mapped = mapFn(item);
    const option = document.createElement("option");
    option.value = mapped.value;
    option.textContent = mapped.label;
    select.appendChild(option);
  });
}

function getTodayIso() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60000);
  return local.toISOString().slice(0, 10);
}

function parseIsoDate(value) {
  const [year, month, day] = String(value || "").split("-").map(Number);
  return new Date(year, month - 1, day);
}

function toIsoDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDateDisplay(value) {
  const [year, month, day] = String(value || "").split("-");
  if (!year || !month || !day) {
    return "Seleccionar fecha";
  }
  return `${day}/${month}/${year}`;
}

function formatMonthTitle(date) {
  return new Intl.DateTimeFormat("es-CL", {
    month: "long",
    year: "numeric",
  }).format(date);
}

function formatNumber(value) {
  return new Intl.NumberFormat("es-CL", {
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

function deepClone(value) {
  return value ? JSON.parse(JSON.stringify(value)) : value;
}

function mergeLocalAnalysesForUi(analysisList = []) {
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
    fileName = cleanString(analysis.fileName) || fileName;
    fileSize = Number(analysis.fileSize || 0) || fileSize;
    fileLastModified = Number(analysis.fileLastModified || 0) || fileLastModified;
    sheetName = cleanString(analysis.sheetName) || sheetName;
    assignedFecha = cleanString(analysis.assignedFecha) || assignedFecha;
    detectedFecha = cleanString(analysis.detectedFecha) || detectedFecha;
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
      recordsByLoad.set(carga, deepClone(record));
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

function normalizeAnalysesForUi(analyses = {}) {
  const localAnalyses = LEGACY_LOCAL_SOURCE_KEYS
    .map((key) => analyses?.[key])
    .filter(Boolean);

  return {
    local: localAnalyses.length ? mergeLocalAnalysesForUi(localAnalyses) : null,
    crossdocking: analyses?.crossdocking ? deepClone(analyses.crossdocking) : null,
  };
}

function clearSourceInput(sourceKey) {
  const input = sourceElements[sourceKey]?.fileInput;
  if (input) {
    input.value = "";
  }
}

function cancelMerge(sourceKey) {
  const sourceState = state.sources[sourceKey];
  sourceState.file = null;
  sourceState.error = "";
  clearSourceInput(sourceKey);
  renderSourceCard(sourceKey);
}

function handleFileDropped(sourceKey, file) {
  if (!file) {
    return;
  }
  // Validate extension early to give quick feedback
  const ext = cleanString(file.name).split(".").pop().toLowerCase();
  if (ext !== "xlsx") {
    const elements = sourceElements[sourceKey];
    if (elements?.status) {
      elements.status.textContent = "Solo se aceptan archivos .xlsx de Excel.";
      elements.status.className = "muted text-danger";
    }
    return;
  }

  const sourceState = state.sources[sourceKey];
  sourceState.file = file;
  sourceState.error = "";

  const hasExistingAnalysis = Boolean(sourceState.analysis);
  const hasDate = Boolean(state.selectedFecha);
  const locked = isHistoricalMonthLocked();

  renderSourceCard(sourceKey);

  // Auto-analyze on first drop (no prior analysis); show merge banner when there is one
  if (!hasExistingAnalysis && hasDate && !locked) {
    void analyzeSource(sourceKey);
  }
}

function setupDropZones() {
  SOURCE_ORDER.forEach((sourceKey) => {
    const elements = sourceElements[sourceKey];
    const zone = elements.dropZone;
    if (!zone) {
      return;
    }

    zone.addEventListener("dragover", (event) => {
      event.preventDefault();
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = "copy";
      }
      zone.classList.add("is-drag-over");
    });

    zone.addEventListener("dragleave", (event) => {
      if (!zone.contains(event.relatedTarget)) {
        zone.classList.remove("is-drag-over");
      }
    });

    zone.addEventListener("drop", (event) => {
      event.preventDefault();
      zone.classList.remove("is-drag-over");
      const file = event.dataTransfer?.files?.[0] || null;
      handleFileDropped(sourceKey, file);
    });
  });
}

function isSameSelectedFileAsAnalysis(file, analysis) {
  if (!file || !analysis) {
    return false;
  }
  return (
    cleanString(file.name) === cleanString(analysis.fileName)
    && Number(file.size || 0) === Number(analysis.fileSize || 0)
    && Number(file.lastModified || 0) === Number(analysis.fileLastModified || 0)
  );
}

function persistState() {
  try {
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        selectedFecha: state.selectedFecha,
        selectedSucursal: state.selectedSucursal,
        detailView: state.detailView,
      })
    );
  } catch {
    // noop
  }
}

function loadPersistedState() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return;
    }
    const parsed = JSON.parse(raw);
    state.selectedFecha = cleanString(parsed?.selectedFecha);
    state.selectedSucursal = cleanString(parsed?.selectedSucursal).toUpperCase();
    state.detailView = cleanString(parsed?.detailView) === "cross" ? "cross" : "local";
  } catch {
    state.selectedFecha = "";
    state.selectedSucursal = "";
    state.detailView = "local";
  }
}

function replaceSourcesFromAnalyses(analyses = {}) {
  const normalized = normalizeAnalysesForUi(analyses);
  SOURCE_ORDER.forEach((sourceKey) => {
    state.sources[sourceKey].analysis = normalized?.[sourceKey] ? deepClone(normalized[sourceKey]) : null;
    state.sources[sourceKey].file = null;
    state.sources[sourceKey].error = "";
    clearSourceInput(sourceKey);
  });
}

function formatDateTimeDisplay(value) {
  const date = value ? new Date(value) : null;
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    return "Sin fecha";
  }
  return new Intl.DateTimeFormat("es-CL", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

function getHistoryActionLabel(action) {
  const normalized = cleanString(action).toLowerCase();
  if (normalized === "merge") {
    return "Complementó";
  }
  if (normalized === "delete") {
    return "Anuló";
  }
  return "Cargó";
}

function getHistoryActionTheme(action) {
  const normalized = cleanString(action).toLowerCase();
  if (normalized === "delete") {
    return "history-pill--danger";
  }
  if (normalized === "merge") {
    return "history-pill--warning";
  }
  return "history-pill--success";
}

function formatHistorySource(sourceKey) {
  return SOURCE_LABELS[cleanString(sourceKey).toLowerCase()] || cleanString(sourceKey) || "Preventa";
}

function getHistoryDisplayLabel(event) {
  if (cleanString(event?.deletedAt)) {
    return "Anulado";
  }
  return getHistoryActionLabel(event?.action);
}

function getHistoryDisplayTheme(event) {
  if (cleanString(event?.deletedAt)) {
    return "history-pill--danger";
  }
  return getHistoryActionTheme(event?.action);
}

function getExpectedBranchesForSource(sourceKey) {
  const rule = state.sourceRules?.[sourceKey];
  if (!rule || typeof rule !== "object") {
    return [];
  }
  return Array.isArray(rule.expectedBranches)
    ? rule.expectedBranches.map((value) => cleanString(value).toUpperCase()).filter(Boolean)
    : [];
}

function validateAnalysisBranchesForSource(sourceKey, analysis) {
  const expectedBranches = getExpectedBranchesForSource(sourceKey);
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

  const sourceLabel = formatHistorySource(sourceKey);
  if (!observed.size) {
    throw new Error(`No se pudo validar el Centro Destino del archivo ${sourceLabel}. Esperado: ${expectedBranches.join(", ")}.`);
  }
  if (missingRows > 0) {
    throw new Error(`El archivo ${sourceLabel} tiene filas sin Centro Destino. Esperado: ${expectedBranches.join(", ")}.`);
  }

  const invalidBranches = Array.from(observed).filter((branchCode) => !allowed.has(branchCode));
  if (invalidBranches.length) {
    throw new Error(`El Centro Destino del archivo ${sourceLabel} no coincide con lo esperado. Esperado: ${expectedBranches.join(", ")}. Detectado: ${invalidBranches.join(", ")}.`);
  }
}

function buildPreventaDeleteWarning(label) {
  return [
    `Se eliminarán los datos de preventa de ${label}.`,
    "Las muestras cargadas y los controles 360 se mantendrán.",
    "¿Deseas continuar?",
  ].join(" ");
}

function renderAuditHistory() {
  if (!preventaHistoryList) {
    return;
  }
  if (!state.selectedFecha) {
    preventaHistoryList.className = "history-list empty-state";
    preventaHistoryList.textContent = "Selecciona una fecha para revisar el historial de movimientos.";
    if (preventaHistoryPanel) {
      preventaHistoryPanel.open = false;
    }
    return;
  }
  if (!Array.isArray(state.auditEvents) || !state.auditEvents.length) {
    preventaHistoryList.className = "history-list empty-state";
    preventaHistoryList.textContent = "Aún no hay movimientos registrados para esta preventa.";
    if (preventaHistoryPanel) {
      preventaHistoryPanel.open = false;
    }
    return;
  }
  if (preventaHistoryPanel) {
    preventaHistoryPanel.open = true;
  }

  preventaHistoryList.className = "history-list";
  preventaHistoryList.innerHTML = state.auditEvents
    .map((event) => {
      const isDeleted = Boolean(cleanString(event?.deletedAt));
      const detail = event?.detail && typeof event.detail === "object" ? event.detail : {};
      const fragments = [];
      if (Number(detail.addedRecords) > 0) {
        fragments.push(`${formatNumber(detail.addedRecords)} cargas nuevas`);
      }
      if (Number(detail.totalRecords) > 0 && cleanString(event.action).toLowerCase() !== "delete" && !isDeleted) {
        fragments.push(`${formatNumber(detail.totalRecords)} cargas totales`);
      }
      if (Number(detail.deletedRecords) > 0) {
        fragments.push(`${formatNumber(detail.deletedRecords)} cargas anuladas`);
      }
      if (Array.isArray(detail.deletedFiles) && detail.deletedFiles.length) {
        fragments.push(`Archivos: ${detail.deletedFiles.join(" · ")}`);
      }
      if (!event?.allowDelete && !isDeleted && ["upsert", "merge"].includes(cleanString(event?.action).toLowerCase())) {
        fragments.push("Reversa directa no disponible");
      }
      if (isDeleted) {
        fragments.push(`Anulado el ${formatDateTimeDisplay(event.deletedAt)}`);
      }
      const metaText = fragments.length ? fragments.join(" · ") : "Sin detalle adicional";
      const canDelete = canDeleteStoredPreventa() && event?.allowDelete === true && !isDeleted;
      const deleteAction = canDelete
        ? `
          <button
            class="secondary-button history-action-button history-action-button--danger"
            type="button"
            data-history-delete-id="${event.id}"
            ${state.deletingEventId === event.id ? "disabled" : ""}
          >
            ${state.deletingEventId === event.id ? "Eliminando..." : "Eliminar movimiento"}
          </button>
        `
        : "";
      const description = isDeleted
        ? `
          <strong>${escapeHtml(event.deletedByName || "Usuario")}</strong>
          anuló este movimiento de ${escapeHtml(formatHistorySource(event.sourceKey).toLowerCase())}.
        `
        : `
          <strong>${escapeHtml(event.actorName || "Usuario")}</strong>
          ${escapeHtml(getHistoryActionLabel(event.action).toLowerCase())}
          ${cleanString(event.fileName) ? ` el archivo ${escapeHtml(event.fileName)}` : " la preventa"}.
        `;

      return `
        <article class="history-item ${isDeleted ? "history-item--deleted" : ""}">
          <div class="history-item-head">
            <div class="history-item-main">
              <span class="history-pill ${getHistoryDisplayTheme(event)}">${escapeHtml(getHistoryDisplayLabel(event))}</span>
              <h3>${escapeHtml(formatHistorySource(event.sourceKey))}</h3>
            </div>
            <span class="history-time">${escapeHtml(formatDateTimeDisplay(event.deletedAt || event.createdAt))}</span>
          </div>
          <p class="history-description">${description}</p>
          <p class="history-meta">${escapeHtml(metaText)}</p>
          ${deleteAction ? `<div class="history-item-footer">${deleteAction}</div>` : ""}
        </article>
      `;
    })
    .join("");
}

async function loadSavedSourcesForCurrentScope() {
  const fecha = cleanString(state.selectedFecha);
  const sucursal = getEffectiveSucursalCode();
  const hydratedSnapshot = hydratePreventaSnapshot({ sucursal, fecha });

  if (!hydratedSnapshot) {
    replaceSourcesFromAnalyses({});
    state.auditEvents = [];
    state.consolidated = createEmptyConsolidated(
      fecha && sucursal
        ? `Cargando preventa ${formatDateDisplay(fecha)}...`
        : "Selecciona la fecha preventa para empezar."
    );
    renderAll();
  }

  if (!fecha || !sucursal) {
    state.sourceRules = {};
    return;
  }

  const requestId = activeScopeRequestId + 1;
  activeScopeRequestId = requestId;

  try {
    const params = new URLSearchParams({
      fecha,
      sucursal,
    });
    const payload = await requestApi(`/api/preventa-beta?${params.toString()}`, { method: "GET" });
    if (requestId !== activeScopeRequestId) {
      return;
    }
    state.sourceRules = payload?.sourceRules && typeof payload.sourceRules === "object" ? payload.sourceRules : {};
    replaceSourcesFromAnalyses(payload?.analyses || {});
    state.auditEvents = Array.isArray(payload?.events) ? payload.events : [];
    recomputeConsolidated();
    persistPreventaSnapshot({ sucursal, fecha });
  } catch (error) {
    if (requestId !== activeScopeRequestId) {
      return;
    }
    if (!hydratedSnapshot) {
      state.sourceRules = {};
      replaceSourcesFromAnalyses({});
      state.auditEvents = [];
      state.consolidated = createEmptyConsolidated(error.message || "No se pudo cargar la preventa guardada.");
      renderAll();
      return;
    }
    state.consolidated.status = error.message || "No se pudo refrescar la preventa guardada.";
    renderAll();
  }
}

async function requestApi(path, options = {}) {
  const response = await fetch(path, {
    headers: {
      "Content-Type": "application/json",
      ...(state.authToken ? { Authorization: `Bearer ${state.authToken}` } : {}),
      ...(options.headers || {}),
    },
    ...options,
  });

  let payload = {};
  try {
    payload = await response.json();
  } catch {
    payload = {};
  }

  if (response.status === 401) {
    window.MUESTRAS_SESSION?.clearSession?.();
    redirectToLogin();
    throw new Error(payload?.error || "Sesión expirada");
  }

  if (!response.ok || payload?.ok === false) {
    throw new Error(payload?.error || "No se pudo completar la solicitud");
  }

  return payload;
}

async function ensureAuthenticatedSession() {
  const saved = window.MUESTRAS_SESSION?.loadSession?.();
  if (!saved?.token) {
    redirectToLogin();
    return false;
  }

  state.authToken = saved.token;
  const payload = await requestApi("/api/auth/me", { method: "GET" });
  const normalized = window.MUESTRAS_SESSION?.normalizeSession?.(payload.session || {}) || payload.session;
  window.MUESTRAS_SESSION?.saveSession?.({ token: saved.token, session: normalized });
  state.session = normalized;
  return true;
}

function syncHeader() {
  const session = state.session;
  const role = normalizeRole(session?.rol);
  const roleLabel = role === "admin" ? "Admin" : (role === "jefe" ? "Jefe sucursal" : "Expedición");
  const scope = session?.isAdmin ? "Global" : (session?.sucursalNombre || session?.sucursal || "Sucursal");
  preventaUserBadge.textContent = `${session?.nombre || "Usuario"} · ${roleLabel} · ${scope}`;
  preventaUserBadge.hidden = false;
}

function getEffectiveSucursalCode() {
  return cleanString(preventaSucursal?.value || state.selectedSucursal || state.session?.sucursal).toUpperCase();
}

function getBranchLabelByCode(code) {
  const normalizedCode = cleanString(code).toUpperCase();
  if (!normalizedCode) {
    return "Sin sucursal";
  }
  const found = state.sucursales.find((item) => cleanString(item.codigo).toUpperCase() === normalizedCode);
  if (!found) {
    return normalizedCode;
  }
  return `${found.codigo} · ${found.nombre}`;
}

function getEffectiveSucursalLabel() {
  return getBranchLabelByCode(getEffectiveSucursalCode());
}

function getBranchDisplayName(label) {
  const normalized = cleanString(label);
  if (!normalized) {
    return "Sucursal";
  }
  const parts = normalized.split("·").map((part) => cleanString(part)).filter(Boolean);
  return parts[parts.length - 1] || normalized;
}

function getCrossBranchLabel(analysis) {
  const codes = Array.isArray(analysis?.sucursalesArchivo) ? analysis.sucursalesArchivo : [];
  if (!codes.length) {
    return "Crossdocking";
  }
  return codes.map((code) => getBranchLabelByCode(code)).join(" · ");
}

async function loadSucursales() {
  const payload = await requestApi("/api/sucursales", { method: "GET" });
  state.sucursales = Array.isArray(payload?.sucursales) ? payload.sucursales : [];

  const persistedCode = cleanString(state.selectedSucursal).toUpperCase();
  const fallbackCode = cleanString(state.session?.sucursal).toUpperCase();
  const defaultCode = state.sucursales.some((item) => cleanString(item.codigo).toUpperCase() === persistedCode)
    ? persistedCode
    : (state.sucursales.some((item) => cleanString(item.codigo).toUpperCase() === fallbackCode)
      ? fallbackCode
      : cleanString(state.sucursales[0]?.codigo).toUpperCase());

  fillSelect(preventaSucursal, state.sucursales, (item) => ({
    value: item.codigo,
    label: `${item.codigo} · ${item.nombre}`,
  }));

  state.selectedSucursal = defaultCode;
  if (preventaSucursal) {
    preventaSucursal.value = defaultCode;
    preventaSucursal.disabled = !isAdminSession(state.session);
  }
  preventaSucursalWrap.hidden = state.sucursales.length === 0;
  persistState();
}

function parseNumericCell(value, label, rowNumber) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  const text = cleanString(value);
  if (!text) {
    throw new Error(`Fila ${rowNumber}: falta ${label}.`);
  }
  const normalized = text
    .replace(/\s+/g, "")
    .replace(/\.(?=\d{3}(?:\D|$))/g, "")
    .replace(",", ".");
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Fila ${rowNumber}: ${label} inválido.`);
  }
  return parsed;
}

function normalizeDatePart(value) {
  const parsed = Number.parseInt(String(value || ""), 10);
  return Number.isInteger(parsed) ? String(parsed).padStart(2, "0") : "";
}

function parseExcelDateCell(value) {
  if (typeof value === "number" && Number.isFinite(value) && window.XLSX?.SSF?.parse_date_code) {
    const parsed = window.XLSX.SSF.parse_date_code(value);
    if (parsed?.y && parsed?.m && parsed?.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(2, "0")}`;
    }
  }

  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return toIsoDate(value);
  }

  const text = cleanString(value);
  if (!text) {
    return "";
  }

  const isoMatch = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    return `${isoMatch[1]}-${normalizeDatePart(isoMatch[2])}-${normalizeDatePart(isoMatch[3])}`;
  }

  const dmyMatch = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (dmyMatch) {
    const year = dmyMatch[3].length === 2 ? `20${dmyMatch[3]}` : dmyMatch[3];
    return `${year}-${normalizeDatePart(dmyMatch[2])}-${normalizeDatePart(dmyMatch[1])}`;
  }

  const nativeDate = new Date(text);
  if (Number.isFinite(nativeDate.getTime())) {
    return toIsoDate(nativeDate);
  }

  return "";
}

function parseTrip(rawValue, rowNumber) {
  const normalized = cleanString(rawValue).toUpperCase().replace(/\s+/g, "");
  if (!normalized) {
    throw new Error(`Fila ${rowNumber}: falta Cam/Viaje.`);
  }
  const matched = normalized.match(/^(\d+)([A-Z]*)$/);
  if (!matched) {
    throw new Error(`Fila ${rowNumber}: Cam/Viaje inválido.`);
  }
  const suffix = matched[2] || "";
  return {
    camViaje: normalized,
    camionBase: matched[1],
    suffix: suffix || "",
    tripKind: suffix === "U" || suffix === "A" ? "first" : "reload",
  };
}

function resolveLocalFamilyLabel({ camionBase = "", tripSuffix = "" } = {}) {
  const suffix = cleanString(tripSuffix).toUpperCase();
  if (suffix === "U") {
    return "Supermercado";
  }
  if (suffix === "A") {
    return "Ruta";
  }
  return "Especial";
}

function buildFamilySummary(records = []) {
  const trucks = new Map();

  records.forEach((record) => {
    const camion = cleanString(record?.camionBase);
    if (!camion) {
      return;
    }
    const current = trucks.get(camion) || {
      firstSuffixes: new Set(),
    };
    if (cleanString(record?.tripSuffix)) {
      current.firstSuffixes.add(cleanString(record.tripSuffix).toUpperCase());
    }
    trucks.set(camion, current);
  });

  const summary = {
    supermercado: 0,
    ruta: 0,
    especial: 0,
  };

  trucks.forEach((truck) => {
    if (truck.firstSuffixes.has("U")) {
      summary.supermercado += 1;
    }
    if (truck.firstSuffixes.has("A")) {
      summary.ruta += 1;
    }
    if (!truck.firstSuffixes.has("U") && !truck.firstSuffixes.has("A")) {
      summary.especial += 1;
    }
  });

  return { summary };
}

function findColumnIndexes(headerRow) {
  const normalizedHeaders = headerRow.map((value) => normalizeHeader(value));
  const indexes = {};
  const missing = [];

  Object.entries(REQUIRED_HEADERS).forEach(([field, aliases]) => {
    const index = normalizedHeaders.findIndex((value) => aliases.includes(value));
    if (index === -1) {
      missing.push(REQUIRED_HEADER_LABELS[field] || field);
      return;
    }
    indexes[field] = index;
  });

  if (missing.length) {
    throw new Error(`Faltan columnas obligatorias: ${missing.join(", ")}.`);
  }

  return indexes;
}

function getCellByIndex(row, index) {
  return Array.isArray(row) ? row[index] : "";
}

async function parseWorkbookFile(file, sourceKey) {
  if (!file) {
    throw new Error("Selecciona un archivo antes de analizar.");
  }
  if (typeof window.XLSX === "undefined") {
    throw new Error("La librería de Excel no está disponible en esta página.");
  }

  const buffer = await file.arrayBuffer();
  const workbook = window.XLSX.read(buffer, { type: "array", raw: true, cellDates: false });
  const firstSheetName = Array.isArray(workbook?.SheetNames) ? workbook.SheetNames[0] : "";
  if (!firstSheetName) {
    throw new Error("El archivo no contiene hojas disponibles.");
  }

  const worksheet = workbook.Sheets[firstSheetName];
  const matrix = window.XLSX.utils.sheet_to_json(worksheet, {
    header: 1,
    defval: "",
    raw: true,
    blankrows: false,
  });

  const headerRowIndex = matrix.findIndex((row) => Array.isArray(row) && row.some((cell) => cleanString(cell)));
  if (headerRowIndex === -1) {
    throw new Error("No se encontró una fila de encabezados en el archivo.");
  }

  const indexes = findColumnIndexes(matrix[headerRowIndex]);
  const recordsByLoad = new Map();
  const sucursalesArchivo = new Set();
  const fechasDocumento = new Set();
  let nonEmptyRows = 0;
  let duplicateLoads = 0;

  for (let rowIndex = headerRowIndex + 1; rowIndex < matrix.length; rowIndex += 1) {
    const row = matrix[rowIndex];
    if (!Array.isArray(row) || row.every((cell) => cleanString(cell) === "")) {
      continue;
    }

    const excelRowNumber = rowIndex + 1;
    const rawFecha = getCellByIndex(row, indexes.fecha);
    const rawCarga = getCellByIndex(row, indexes.carga);
    const rawSucursal = getCellByIndex(row, indexes.sucursal);
    const rawCamViaje = getCellByIndex(row, indexes.camViaje);

    if (
      cleanString(rawCarga) === ""
      && cleanString(rawSucursal) === ""
      && cleanString(rawCamViaje) === ""
    ) {
      continue;
    }

    nonEmptyRows += 1;

    const carga = cleanString(rawCarga);
    if (!carga) {
      throw new Error(`Fila ${excelRowNumber}: falta Carga.`);
    }

    const fechaDocumento = parseExcelDateCell(rawFecha);
    if (!fechaDocumento) {
      throw new Error(`Fila ${excelRowNumber}: Fecha documento inválida.`);
    }
    fechasDocumento.add(fechaDocumento);

    const sucursal = cleanString(rawSucursal).toUpperCase();
    const pallets = parseNumericCell(getCellByIndex(row, indexes.pallets), "N°.Pallets", excelRowNumber);
    const cajas = parseNumericCell(getCellByIndex(row, indexes.cajas), "Cajas", excelRowNumber);
    const trip = parseTrip(rawCamViaje, excelRowNumber);

    if (sucursal) {
      sucursalesArchivo.add(sucursal);
    }

    if (recordsByLoad.has(carga)) {
      duplicateLoads += 1;
      continue;
    }

    recordsByLoad.set(carga, {
      sourceKey,
      sourceLabel: SOURCE_LABELS[sourceKey],
      rowNumber: excelRowNumber,
      sucursal,
      carga,
      tickets: pallets,
      cajas,
      camViaje: trip.camViaje,
      camionBase: trip.camionBase,
      tripSuffix: trip.suffix,
      tripKind: trip.tripKind,
    });
  }

  if (!nonEmptyRows) {
    throw new Error("El archivo no tiene filas con datos para analizar.");
  }

  if (fechasDocumento.size !== 1) {
    throw new Error("El archivo debe contener una sola Fecha documento.");
  }

  const detectedFecha = Array.from(fechasDocumento)[0];
  if (detectedFecha !== state.selectedFecha) {
    throw new Error(`La Fecha documento del Excel es ${formatDateDisplay(detectedFecha)} y no coincide con la preventa seleccionada (${formatDateDisplay(state.selectedFecha)}).`);
  }

  const records = Array.from(recordsByLoad.values()).sort((a, b) => compareTruckNumbers(a.camionBase, b.camionBase));
  const familyResult = buildFamilySummary(records);
  const familySummary = familyResult.summary;

  if (sourceKey === "local") {
    records.forEach((record) => {
      record.sourceLabel = resolveLocalFamilyLabel({
        camionBase: record.camionBase,
        tripSuffix: record.tripSuffix,
      });
    });
  }

  return {
    sourceKey,
    sourceLabel: SOURCE_LABELS[sourceKey],
    assignedFecha: state.selectedFecha,
    detectedFecha,
    fileName: file.name,
    fileSize: Number(file.size || 0),
    fileLastModified: Number(file.lastModified || 0),
    sheetName: firstSheetName,
    sucursalesArchivo: Array.from(sucursalesArchivo).sort((a, b) => a.localeCompare(b, "es")),
    familySummary,
    totalRows: nonEmptyRows,
    duplicateLoads,
    records,
  };
}

function compareTruckNumbers(left, right) {
  const leftNumber = Number(left);
  const rightNumber = Number(right);
  if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber) && leftNumber !== rightNumber) {
    return leftNumber - rightNumber;
  }
  return String(left).localeCompare(String(right), "es", { numeric: true });
}

function buildGroup(records, { title, branchLabel, showPanel, emptyMessage }) {
  if (!records.length) {
    return createEmptyGroup({ title, branchLabel, showPanel, emptyMessage });
  }

  const acceptedLoads = new Map();
  records.forEach((record) => {
    if (!acceptedLoads.has(record.carga)) {
      acceptedLoads.set(record.carga, record);
    }
  });

  const firstTrips = new Set();
  const reloadTrips = new Set();
  const trucks = new Map();
  let totalTickets = 0;
  let totalBoxes = 0;

  acceptedLoads.forEach((record) => {
    if (record.tripKind === "first") {
      firstTrips.add(record.camViaje);
    } else {
      reloadTrips.add(record.camViaje);
    }

    totalTickets += Number(record.tickets || 0);
    totalBoxes += Number(record.cajas || 0);

    const truck = trucks.get(record.camionBase) || {
      camionBase: record.camionBase,
      totalTickets: 0,
      totalBoxes: 0,
      loads: [],
    };

    truck.totalTickets += Number(record.tickets || 0);
    truck.totalBoxes += Number(record.cajas || 0);
    truck.loads.push(record);
    trucks.set(record.camionBase, truck);
  });

  const truckList = Array.from(trucks.values())
    .map((truck) => ({
      ...truck,
      sourceLabels: Array.from(new Set(truck.loads.map((record) => cleanString(record.sourceLabel)).filter(Boolean)))
        .sort((left, right) => left.localeCompare(right, "es")),
      tripDetails: Array.from(
        truck.loads.reduce((map, record) => {
          const tripCode = cleanString(record.camViaje).toUpperCase();
          if (!tripCode || map.has(tripCode)) {
            return map;
          }
          map.set(tripCode, {
            camViaje: tripCode,
            tripKind: cleanString(record.tripKind) === "first" ? "first" : "reload",
          });
          return map;
        }, new Map()).values()
      )
        .sort((left, right) => left.camViaje.localeCompare(right.camViaje, "es", { numeric: true })),
      loads: truck.loads.sort((a, b) => String(a.carga).localeCompare(String(b.carga), "es", { numeric: true })),
    }))
    .sort((a, b) => compareTruckNumbers(a.camionBase, b.camionBase));

  return {
    hasData: true,
    showPanel,
    title,
    branchLabel,
    totals: {
      firstTrips: firstTrips.size,
      reloadTrips: reloadTrips.size,
      tickets: totalTickets,
      loads: acceptedLoads.size,
      boxes: totalBoxes,
    },
    trucks: truckList,
    emptyMessage,
  };
}

function buildGlobalStatus() {
  const labels = SOURCE_ORDER.map((sourceKey) => {
    const label = SOURCE_LABELS[sourceKey];
    return `${label}: ${state.sources[sourceKey].analysis ? "cargado" : "pendiente"}`;
  });
  return `Preventa ${formatDateDisplay(state.selectedFecha)} · ${labels.join(" · ")}`;
}

function renderTruckCards(group) {
  if (!group?.hasData) {
    truckDetailList.className = "truck-list empty-state";
    truckDetailList.textContent = group?.emptyMessage || "No hay detalle disponible para esta sucursal.";
    return;
  }

  truckDetailList.className = "truck-list";
  truckDetailList.innerHTML = group.trucks
    .map((truck) => {
      const hasReloadTrip = truck.tripDetails.some((trip) => trip.tripKind === "reload");
      const sourceBadges = truck.sourceLabels
        .map(
          (label) => `
            <span class="truck-source-pill">${escapeHtml(label)}</span>
          `
        )
        .join("");
      const tripBadges = truck.tripDetails
        .map(
          (trip) => `
            <span class="truck-trip-pill truck-trip-pill--${escapeHtml(trip.tripKind)}">${escapeHtml(trip.camViaje)}</span>
          `
        )
        .join("");
      const tripSummary = truck.tripDetails
        .map((trip) => escapeHtml(trip.camViaje))
        .join(" · ");
      const branches = truck.loads
        .map(
          (record) => `
            <div class="truck-branch truck-branch--${escapeHtml(record.tripKind === "first" ? "first" : "reload")}">
              <div class="truck-branch-main">
                <span class="truck-branch-label">Carga ${escapeHtml(record.carga)}</span>
                <div class="truck-branch-meta">
                  <span class="truck-branch-trip truck-branch-trip--${escapeHtml(record.tripKind === "first" ? "first" : "reload")}">${escapeHtml(record.camViaje)}</span>
                  <span class="truck-branch-source">${escapeHtml(record.sourceLabel)}</span>
                </div>
              </div>
              <div class="truck-branch-values">
                <span class="truck-branch-pill">${formatNumber(record.tickets)} tickets</span>
                <span class="truck-branch-pill">${formatNumber(record.cajas)} cajas</span>
              </div>
            </div>
          `
        )
        .join("");

      return `
        <details class="truck-tree ${hasReloadTrip ? "truck-tree--has-reload" : ""}">
          <summary class="truck-tree-summary">
            <div class="truck-tree-main">
              <div class="truck-tree-title">
                <p>Camión</p>
                <div class="truck-tree-heading-row">
                  <h3>${escapeHtml(truck.camionBase)}</h3>
                  ${hasReloadTrip ? '<span class="truck-tree-status truck-tree-status--reload">Con recargue</span>' : ""}
                </div>
                <span class="truck-tree-trip-line">Viajes: ${tripSummary}</span>
              </div>
              <div class="truck-tree-stack">
                <div class="truck-tree-kpis">
                  <div class="truck-tree-kpi">
                    <span>Tickets</span>
                    <strong>${formatNumber(truck.totalTickets)}</strong>
                  </div>
                  <div class="truck-tree-kpi">
                    <span>Cajas</span>
                    <strong>${formatNumber(truck.totalBoxes)}</strong>
                  </div>
                </div>
                <div class="truck-tree-meta">
                  <span class="truck-load-pill">${formatNumber(truck.loads.length)} cargas</span>
                  <div class="truck-trip-list">${tripBadges}</div>
                  <div class="truck-source-list">${sourceBadges}</div>
                </div>
              </div>
            </div>
            <span class="truck-tree-chevron" aria-hidden="true"></span>
          </summary>
          <div class="truck-tree-body">
            <div class="truck-tree-branches">
              ${branches}
            </div>
          </div>
        </details>
      `;
    })
    .join("");
}

function buildConsolidatedState() {
  if (!state.selectedFecha) {
    return createEmptyConsolidated();
  }

  const localAnalysis = state.sources.local.analysis;
  const localRecords = localAnalysis?.records || [];
  const crossAnalysis = state.sources.crossdocking.analysis;
  const crossRecords = crossAnalysis?.records || [];

  return {
    status: buildGlobalStatus(),
    local: buildGroup(localRecords, {
      title: `Local · ${getEffectiveSucursalLabel()}`,
      branchLabel: getEffectiveSucursalLabel(),
      showPanel: true,
      emptyMessage: "Analiza la preventa local para ver el detalle.",
    }),
    cross: buildGroup(crossRecords, {
      title: `Crossdocking · ${getCrossBranchLabel(crossAnalysis)}`,
      branchLabel: getCrossBranchLabel(crossAnalysis),
      showPanel: crossRecords.length > 0,
      emptyMessage: "Analiza crossdocking para ver el detalle de esa sucursal.",
    }),
  };
}

function renderSourceCard(sourceKey) {
  const sourceState = state.sources[sourceKey];
  const elements = sourceElements[sourceKey];
  const file = sourceState.file;
  const analysis = sourceState.analysis;
  const hasDateSelected = Boolean(state.selectedFecha);
  const isLocked = isHistoricalMonthLocked();
  const hasAnalysis = Boolean(analysis);
  const hasPendingFile = Boolean(file);
  const hasPendingReplacement = Boolean(file && analysis && !isSameSelectedFileAsAnalysis(file, analysis));
  const isMergeMode = hasAnalysis && hasPendingFile;
  const canDeleteStored = canDeleteStoredPreventa();

  elements.card?.classList.toggle("is-uploaded", hasAnalysis && !hasPendingReplacement);
  elements.fileName.textContent = file?.name || analysis?.fileName || "Sin archivo";
  elements.analyzeButton.disabled = !hasDateSelected || !hasPendingFile || isLocked;
  elements.clearButton.hidden = (!hasAnalysis && !hasPendingFile) || (hasAnalysis && !hasPendingFile && !canDeleteStored);

  // Merge banner: show when there's an existing analysis and a new file pending
  if (elements.mergeBanner) {
    elements.mergeBanner.hidden = !isMergeMode;
    if (isMergeMode && elements.mergeBannerMeta) {
      const existingCount = analysis?.records?.length ?? 0;
      elements.mergeBannerMeta.textContent = `Preventa ${formatDateDisplay(state.selectedFecha)} · ${formatNumber(existingCount)} cargas existentes · Solo se incorporarán las cargas nuevas.`;
    }
  }

  if (!hasAnalysis) {
    elements.stateBadge.textContent = hasPendingFile ? "Listo" : "Pendiente";
    elements.stateBadge.className = `status-pill${hasPendingFile ? " is-warning" : ""}`;
    elements.clearButton.textContent = "Quitar archivo";
    elements.analyzeButton.textContent = "Analizar archivo preventa";
    elements.meta.textContent = !hasDateSelected
      ? "Selecciona la fecha preventa para habilitar este bloque."
      : (hasPendingFile
        ? `Archivo listo para cargar en ${formatDateDisplay(state.selectedFecha)}.`
        : "Aún no se analiza este bloque.");

    if (sourceState.error) {
      elements.status.textContent = sourceState.error;
      elements.status.className = "muted text-danger";
      return;
    }

    elements.status.textContent = !hasDateSelected
      ? "Primero selecciona la fecha preventa y luego sube el archivo."
      : (isLocked
        ? "Ese mes ya está cerrado. Solo un admin puede modificar esta preventa."
      : (hasPendingFile
        ? "Presiona el botón para leer el archivo y agregarlo al consolidado."
        : "Selecciona un archivo para comenzar."));
    elements.status.className = "muted";
    return;
  }

  if (isMergeMode) {
    elements.stateBadge.textContent = "Complemento listo";
    elements.stateBadge.className = "status-pill is-warning";
    elements.clearButton.textContent = "Quitar selección nueva";
    elements.analyzeButton.textContent = "Agregar cargas nuevas";
    elements.meta.textContent = `Preventa ${formatDateDisplay(state.selectedFecha)} · ${formatNumber(analysis.records.length)} cargas existentes · Se agregarán solo las cargas nuevas.`;

    if (sourceState.error) {
      elements.status.textContent = sourceState.error;
      elements.status.className = "muted text-danger";
      return;
    }
    elements.status.textContent = isLocked
      ? "Ese mes ya está cerrado. Solo un admin puede complementar esta preventa."
      : "El archivo se leerá y solo se incorporarán las cargas que no estaban registradas.";
    elements.status.className = "muted";
    return;
  }

  elements.stateBadge.textContent = "Cargado";
  elements.stateBadge.className = "status-pill is-success";
  elements.clearButton.textContent = "Borrar archivo";
  elements.analyzeButton.textContent = "Agregar más cargas";
  const baseMeta = [
    `Preventa ${formatDateDisplay(state.selectedFecha)}`,
    sourceKey === "crossdocking" ? getCrossBranchLabel(analysis) : getEffectiveSucursalLabel(),
    `${formatNumber(analysis.records.length)} cargas únicas`,
  ];
  if (sourceKey === "local") {
    const family = analysis.familySummary || {};
    baseMeta.push(
      `Super ${formatNumber(family.supermercado || 0)} · Ruta ${formatNumber(family.ruta || 0)} · Especial ${formatNumber(family.especial || 0)}`
    );
  }
  elements.meta.textContent = baseMeta.join(" · ");

  if (sourceState.error) {
    elements.status.textContent = sourceState.error;
    elements.status.className = "muted text-danger";
    return;
  }

  const fragments = [
    `${formatNumber(analysis.totalRows)} filas leídas`,
    `${formatNumber(analysis.records.length)} cargas válidas`,
  ];
  if (analysis.duplicateLoads > 0) {
    fragments.push(`${formatNumber(analysis.duplicateLoads)} duplicadas internas omitidas`);
  }
  if (analysis.detectedFecha) {
    fragments.push(`Fecha documento: ${formatDateDisplay(analysis.detectedFecha)}`);
  }
  if (analysis.sucursalesArchivo.length > 0) {
    fragments.push(`Sucursales archivo: ${analysis.sucursalesArchivo.join(", ")}`);
  }
  if (isLocked) {
    fragments.push("Mes cerrado para edición");
  }
  if (!canDeleteStored) {
    fragments.push("Solo admin global puede borrar preventa");
  }
  elements.status.textContent = fragments.join(" · ");
  elements.status.className = "muted";
}

function renderGroup(group, elements) {
  // Panel visibility is controlled by renderTruckDetailSwitcher (unified results panel)
  elements.dateBadge.textContent = `Fecha: ${state.selectedFecha ? formatDateDisplay(state.selectedFecha) : "sin detectar"}`;
  elements.branchBadge.textContent = `Sucursal: ${group.branchLabel || "sin detectar"}`;
  elements.firstTrips.textContent = formatNumber(group.totals.firstTrips);
  elements.reloadTrips.textContent = formatNumber(group.totals.reloadTrips);
  elements.tickets.textContent = formatNumber(group.totals.tickets);
  elements.loads.textContent = formatNumber(group.totals.loads);
  elements.boxes.textContent = formatNumber(group.totals.boxes);
}

function renderTruckDetailSwitcher() {
  const localGroup = state.consolidated.local;
  const crossGroup = state.consolidated.cross;
  const hasLocalOption = localGroup.showPanel;
  const hasCrossOption = crossGroup.showPanel;

  truckDetailPanel.hidden = !hasLocalOption && !hasCrossOption;
  if (truckDetailPanel.hidden) {
    // Hide both consolidated panels when the whole results panel is hidden
    if (localConsolidatedPanel) {
      localConsolidatedPanel.hidden = true;
    }
    if (crossConsolidatedPanel) {
      crossConsolidatedPanel.hidden = true;
    }
    return;
  }

  if (!hasLocalOption && state.detailView === "local") {
    state.detailView = hasCrossOption ? "cross" : "local";
  }
  if (!hasCrossOption && state.detailView === "cross") {
    state.detailView = "local";
  }

  const localLabel = `Detalle por camión ${getBranchDisplayName(localGroup.branchLabel || "Local")}`;
  const crossLabel = `Detalle por camión ${getBranchDisplayName(crossGroup.branchLabel || "Crossdocking")}`;

  localDetailButton.hidden = !hasLocalOption;
  localDetailButton.textContent = localLabel;
  localDetailButton.classList.toggle("is-active", state.detailView === "local");
  localDetailButton.setAttribute("aria-selected", String(state.detailView === "local"));

  crossDetailButton.hidden = !hasCrossOption;
  crossDetailButton.textContent = crossLabel;
  crossDetailButton.classList.toggle("is-active", state.detailView === "cross");
  crossDetailButton.setAttribute("aria-selected", String(state.detailView === "cross"));

  // Control which consolidated stats panel is visible based on active tab
  if (localConsolidatedPanel) {
    localConsolidatedPanel.hidden = state.detailView !== "local" || !hasLocalOption;
  }
  if (crossConsolidatedPanel) {
    crossConsolidatedPanel.hidden = state.detailView !== "cross" || !hasCrossOption;
  }

  const selectedGroup = state.detailView === "cross" && hasCrossOption ? crossGroup : localGroup;
  const selectedName = getBranchDisplayName(selectedGroup.branchLabel || selectedGroup.title || "Sucursal");

  truckDetailTitle.textContent = `Camiones ${selectedName}`;
  truckDetailMeta.textContent = selectedGroup.hasData
    ? `Preventa ${formatDateDisplay(state.selectedFecha)} · ${selectedGroup.branchLabel} · ${formatNumber(selectedGroup.trucks.length)} camiones`
    : selectedGroup.emptyMessage;
  renderTruckCards(selectedGroup);
}

function renderAll() {
  SOURCE_ORDER.forEach(renderSourceCard);
  renderGroup(state.consolidated.local, groupElements.local);
  renderGroup(state.consolidated.cross, groupElements.cross);
  renderTruckDetailSwitcher();
  renderAuditHistory();
}

function recomputeConsolidated() {
  state.consolidated = buildConsolidatedState();
  renderAll();
}

function handleFileSelection(sourceKey) {
  state.sources[sourceKey].file = sourceElements[sourceKey].fileInput.files?.[0] || null;
  state.sources[sourceKey].error = "";
  renderSourceCard(sourceKey);
}

async function clearSource(sourceKey) {
  const sourceState = state.sources[sourceKey];
  const hasPendingReplacement = Boolean(
    sourceState.file && sourceState.analysis && !isSameSelectedFileAsAnalysis(sourceState.file, sourceState.analysis)
  );

  if (hasPendingReplacement || (!sourceState.analysis && sourceState.file)) {
    sourceState.file = null;
    sourceState.error = "";
    clearSourceInput(sourceKey);
    renderSourceCard(sourceKey);
    return;
  }

  if (isHistoricalMonthLocked()) {
    sourceState.error = "Ese mes ya está cerrado. Solo un admin puede anular esta preventa.";
    renderSourceCard(sourceKey);
    return;
  }

  if (sourceState.analysis && !canDeleteStoredPreventa()) {
    sourceState.error = "Solo un admin global puede borrar preventas guardadas.";
    renderSourceCard(sourceKey);
    return;
  }

  if (sourceState.analysis && !window.confirm(buildPreventaDeleteWarning(formatHistorySource(sourceKey)))) {
    return;
  }

  sourceState.file = null;
  sourceState.analysis = null;
  sourceState.error = "";
  clearSourceInput(sourceKey);

  try {
    await requestApi("/api/preventa-beta", {
      method: "DELETE",
      body: JSON.stringify({
        sucursal: getEffectiveSucursalCode(),
        fecha: state.selectedFecha,
        sourceKey,
      }),
    });
    await loadSavedSourcesForCurrentScope();
  } catch (error) {
    sourceState.error = error.message || "No se pudo borrar el archivo guardado.";
    await loadSavedSourcesForCurrentScope();
    renderSourceCard(sourceKey);
  }
}

async function analyzeSource(sourceKey) {
  const sourceState = state.sources[sourceKey];
  const elements = sourceElements[sourceKey];
  const file = sourceState.file;
  const previousAnalysis = deepClone(sourceState.analysis);

  const useMerge = Boolean(previousAnalysis) || sourceKey === "local";

  if (!state.selectedFecha) {
    elements.status.textContent = "Selecciona la fecha preventa antes de analizar.";
    elements.status.className = "muted text-danger";
    return;
  }
  if (isHistoricalMonthLocked()) {
    elements.status.textContent = "Ese mes ya está cerrado. Solo un admin puede modificar esta preventa.";
    elements.status.className = "muted text-danger";
    return;
  }
  if (!file) {
    elements.status.textContent = "Selecciona un archivo antes de analizar.";
    elements.status.className = "muted text-danger";
    return;
  }

  elements.analyzeButton.disabled = true;
  elements.status.textContent = useMerge
    ? "Leyendo archivo y buscando cargas nuevas..."
    : "Analizando archivo...";
  elements.status.className = "muted";
  sourceState.error = "";

  // Mensaje post-render para el modo merge (se aplica tras el finally)
  let mergeSuccessMessage = null;

  try {
    const parsedAnalysis = await parseWorkbookFile(file, sourceKey);
    validateAnalysisBranchesForSource(sourceKey, parsedAnalysis);

    const payload = await requestApi("/api/preventa-beta", {
      method: "POST",
      body: JSON.stringify({
        sucursal: getEffectiveSucursalCode(),
        fecha: state.selectedFecha,
        sourceKey,
        analysis: parsedAnalysis,
        merge: useMerge,
      }),
    });
    sourceState.analysis = payload?.analysis ? deepClone(payload.analysis) : parsedAnalysis;
    sourceState.file = null;
    clearSourceInput(sourceKey);

    if (payload?.merge === true) {
      const added = Number(payload.addedRecords) || 0;
      mergeSuccessMessage = added > 0
        ? `Se incorporaron ${formatNumber(added)} cargas nuevas al consolidado.`
        : "El archivo no tenía cargas nuevas. El consolidado no cambió.";
    }

    await loadSavedSourcesForCurrentScope();
  } catch (error) {
    sourceState.analysis = previousAnalysis;
    sourceState.error = error.message || "No se pudo analizar el archivo.";
    recomputeConsolidated();
  } finally {
    renderSourceCard(sourceKey);
  }

  // Aplicar el mensaje de éxito del merge después del render para que no sea sobreescrito
  if (mergeSuccessMessage && elements.status) {
    elements.status.textContent = mergeSuccessMessage;
    elements.status.className = "muted";
  }
}

async function deleteHistoryEvent(eventId) {
  const targetEvent = Array.isArray(state.auditEvents)
    ? state.auditEvents.find((event) => Number(event?.id) === Number(eventId))
    : null;
  if (!targetEvent || targetEvent.allowDelete !== true || cleanString(targetEvent.deletedAt) || !canDeleteStoredPreventa()) {
    return;
  }

  if (!window.confirm(buildPreventaDeleteWarning(`el movimiento ${formatHistorySource(targetEvent.sourceKey)}`))) {
    return;
  }

  state.deletingEventId = Number(eventId) || 0;
  renderAuditHistory();

  try {
    await requestApi("/api/preventa-beta", {
      method: "DELETE",
      body: JSON.stringify({
        sucursal: getEffectiveSucursalCode(),
        fecha: state.selectedFecha,
        eventId: Number(eventId),
      }),
    });
    await loadSavedSourcesForCurrentScope();
  } catch (error) {
    window.alert(error.message || "No se pudo eliminar el movimiento.");
  } finally {
    state.deletingEventId = 0;
    renderAuditHistory();
  }
}

function closePreventaDatePicker() {
  if (!preventaDatePopover || !preventaDateButton) {
    return;
  }
  preventaDatePopover.hidden = true;
  preventaDateButton.setAttribute("aria-expanded", "false");
}

function openPreventaDatePicker() {
  if (!preventaDatePopover || !preventaDateButton) {
    return;
  }
  preventaDatePopover.hidden = false;
  preventaDateButton.setAttribute("aria-expanded", "true");
}

function renderPreventaCalendar() {
  if (!preventaCalendarGrid || !preventaCalendarTitle) {
    return;
  }

  const monthDate = new Date(preventaCalendarCursor.getFullYear(), preventaCalendarCursor.getMonth(), 1);
  preventaCalendarTitle.textContent = formatMonthTitle(monthDate);
  preventaCalendarGrid.innerHTML = "";

  const firstDay = (monthDate.getDay() + 6) % 7;
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevMonthDays = new Date(year, month, 0).getDate();
  const selectedValue = cleanString(preventaDate?.value);
  const todayIso = getTodayIso();

  for (let index = 0; index < 42; index += 1) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "calendar-day";
    let dayNumber = 0;
    let value = "";

    if (index < firstDay) {
      dayNumber = prevMonthDays - (firstDay - index - 1);
      value = toIsoDate(new Date(year, month - 1, dayNumber));
      button.classList.add("is-outside");
    } else if (index >= firstDay + daysInMonth) {
      dayNumber = index - firstDay - daysInMonth + 1;
      value = toIsoDate(new Date(year, month + 1, dayNumber));
      button.classList.add("is-outside");
    } else {
      dayNumber = index - firstDay + 1;
      value = toIsoDate(new Date(year, month, dayNumber));
    }

    button.textContent = String(dayNumber);
    if (value === todayIso) {
      button.classList.add("is-today");
    }
    if (value === selectedValue) {
      button.classList.add("is-selected");
    }
    button.addEventListener("click", () => {
      void setPreventaDate(value);
    });
    preventaCalendarGrid.appendChild(button);
  }
}

async function setPreventaDate(value, { close = true } = {}) {
  const isoDate = cleanString(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return;
  }
  state.selectedFecha = isoDate;
  preventaDate.value = isoDate;
  preventaDateLabel.textContent = formatDateDisplay(isoDate);
  preventaCalendarCursor = parseIsoDate(isoDate);
  persistState();
  if (close) {
    closePreventaDatePicker();
  }
  renderPreventaCalendar();
  await loadSavedSourcesForCurrentScope();
}

function setupPreventaDatePicker() {
  if (!preventaDateButton || !preventaDatePopover) {
    return;
  }

  closePreventaDatePicker();

  preventaDateButton.addEventListener("click", (event) => {
    event.stopPropagation();
    if (preventaDatePopover.hidden) {
      openPreventaDatePicker();
      renderPreventaCalendar();
      return;
    }
    closePreventaDatePicker();
  });

  preventaPrevMonthButton?.addEventListener("click", () => {
    preventaCalendarCursor = new Date(preventaCalendarCursor.getFullYear(), preventaCalendarCursor.getMonth() - 1, 1);
    renderPreventaCalendar();
  });

  preventaNextMonthButton?.addEventListener("click", () => {
    preventaCalendarCursor = new Date(preventaCalendarCursor.getFullYear(), preventaCalendarCursor.getMonth() + 1, 1);
    renderPreventaCalendar();
  });

  preventaTodayButton?.addEventListener("click", () => {
    void setPreventaDate(getTodayIso());
  });

  preventaCloseCalendarButton?.addEventListener("click", () => {
    closePreventaDatePicker();
  });

  document.addEventListener("click", (event) => {
    const inside = event.target.closest("[data-preventa-datepicker]");
    if (!inside) {
      closePreventaDatePicker();
    }
  });
}

function bindEvents() {
  SOURCE_ORDER.forEach((sourceKey) => {
    const elements = sourceElements[sourceKey];
    elements.fileInput?.addEventListener("change", () => handleFileSelection(sourceKey));
    elements.analyzeButton?.addEventListener("click", () => analyzeSource(sourceKey));
    elements.clearButton?.addEventListener("click", () => {
      void clearSource(sourceKey);
    });
    elements.mergeCancelBtn?.addEventListener("click", () => cancelMerge(sourceKey));
  });

  setupDropZones();

  preventaSucursal?.addEventListener("change", () => {
    state.selectedSucursal = cleanString(preventaSucursal.value).toUpperCase();
    persistState();
    void loadSavedSourcesForCurrentScope();
  });

  preventaHistoryList?.addEventListener("click", (event) => {
    const actionButton = event.target.closest("[data-history-delete-id]");
    if (!actionButton) {
      return;
    }
    const eventId = Number(actionButton.dataset.historyDeleteId) || 0;
    if (eventId > 0) {
      void deleteHistoryEvent(eventId);
    }
  });

  localDetailButton?.addEventListener("click", () => {
    if (state.detailView === "local") {
      return;
    }
    state.detailView = "local";
    persistState();
    renderTruckDetailSwitcher();
  });

  crossDetailButton?.addEventListener("click", () => {
    if (state.detailView === "cross") {
      return;
    }
    state.detailView = "cross";
    persistState();
    renderTruckDetailSwitcher();
  });

  setupPreventaDatePicker();
}

async function init() {
  loadPersistedState();

  const hasSession = await ensureAuthenticatedSession();
  if (!hasSession) {
    return;
  }

  if (!canAccessModule(state.session)) {
    showBlocked("Sin acceso", "Tu rol no tiene acceso a este módulo de preventa.");
    return;
  }

  syncHeader();
  await loadSucursales();

  state.selectedFecha = state.selectedFecha || getTodayIso();
  preventaCalendarCursor = parseIsoDate(state.selectedFecha);
  preventaDate.value = state.selectedFecha;
  preventaDateLabel.textContent = formatDateDisplay(state.selectedFecha);
  const initialScope = {
    sucursal: getEffectiveSucursalCode(),
    fecha: state.selectedFecha,
  };
  const hydratedSnapshot = hydratePreventaSnapshot(initialScope);

  preventaBlocked.hidden = true;
  preventaMain.hidden = false;
  bindEvents();
  persistState();
  closePreventaDatePicker();
  if (hydratedSnapshot) {
    await waitForNextPaint();
    setStartupOverlayVisible(false);
    void loadSavedSourcesForCurrentScope();
    return;
  }
  setStartupOverlayVisible(true, "Preparando preventa...");
  await loadSavedSourcesForCurrentScope();
  setStartupOverlayVisible(false);
}

init().catch(() => {
  setStartupOverlayVisible(false);
  redirectToLogin();
});
