const DASHBOARD_ALLOWED_ROLES = new Set(["expedicion", "jefe", "admin", "guest"]);
const DASHBOARD_PREFS_KEY = "muestras-dashboard-prefs-v1";
const DASHBOARD_SNAPSHOTS_KEY = "muestras-dashboard-snapshots-v1";
const DASHBOARD_SNAPSHOT_MAX_AGE_MS = 12 * 60 * 60 * 1000;
const DASHBOARD_SNAPSHOT_LIMIT = 8;
const DASHBOARD_STARTUP_MIN_VISIBLE_MS = 1350;
const ROLE_LABELS = {
  expedicion: "Expedición",
  jefe: "Jefe sucursal",
  admin: "Admin",
  guest: "Invitado",
};

const state = {
  mode: "daily",
  monthlyView: "average",
  context: null,
  authToken: "",
  sucursales: [],
  preventaTargetReady: false,
  dashboardHasData: false,
  currentPayload: null,
  partialTruckDetails: new Map(),
  currentErrorDetails: [],
  currentTopPickingDetails: [],
  currentTopControlledTrucks: [],
  currentDailyCamionesMenosMuestras: [],
  selectedSucursal: "",
  dashboardIntroPlayed: false,
  dashboardStartupAnimations: [],
  dashboardStartupStartedAt: 0,
};

const dashboardMain = document.querySelector("#dashboardMain");
const dashboardBlocked = document.querySelector("#dashboardBlocked");
const blockedTitle = document.querySelector("#blockedTitle");
const blockedMessage = document.querySelector("#blockedMessage");
const dashboardScope = document.querySelector("#dashboardScope");
const dashboardStatus = document.querySelector("#dashboardStatus");
const dashboardUserBadge = document.querySelector("#dashboardUserBadge");
const dashboardSucursalWrap = document.querySelector("#dashboardSucursalWrap");
const dashboardStartupOverlay = document.querySelector("#dashboardStartupOverlay");
const dashboardStartupLabel = document.querySelector("#dashboardStartupLabel");

const dailyModeButton = document.querySelector("#dailyModeButton");
const monthlyModeButton = document.querySelector("#monthlyModeButton");
const dailyDateWrap = document.querySelector("#dailyDateWrap");
const monthlyDateWrap = document.querySelector("#monthlyDateWrap");
const dailyDate = document.querySelector("#dailyDate");
const monthlyDate = document.querySelector("#monthlyDate");
const dailyDateButton = document.querySelector("#dailyDateButton");
const dailyDateLabel = document.querySelector("#dailyDateLabel");
const dailyDatePopover = document.querySelector("#dailyDatePopover");
const dailyPrevMonthButton = document.querySelector("#dailyPrevMonthButton");
const dailyNextMonthButton = document.querySelector("#dailyNextMonthButton");
const dailyTodayButton = document.querySelector("#dailyTodayButton");
const dailyCloseCalendarButton = document.querySelector("#dailyCloseCalendarButton");
const dailyCalendarTitle = document.querySelector("#dailyCalendarTitle");
const dailyCalendarGrid = document.querySelector("#dailyCalendarGrid");
const monthlyDateButton = document.querySelector("#monthlyDateButton");
const monthlyViewSwitch = document.querySelector("#monthlyViewSwitch");
const monthlyViewToggle = document.querySelector("#monthlyViewToggle");
const monthlyAverageLabel = document.querySelector("#monthlyAverageLabel");
const monthlyAccumulatedLabel = document.querySelector("#monthlyAccumulatedLabel");
const monthlyDateLabel = document.querySelector("#monthlyDateLabel");
const monthlyDatePopover = document.querySelector("#monthlyDatePopover");
const monthlyPrevYearButton = document.querySelector("#monthlyPrevYearButton");
const monthlyNextYearButton = document.querySelector("#monthlyNextYearButton");
const monthlyCurrentButton = document.querySelector("#monthlyCurrentButton");
const monthlyCloseCalendarButton = document.querySelector("#monthlyCloseCalendarButton");
const monthlyCalendarTitle = document.querySelector("#monthlyCalendarTitle");
const monthlyCalendarGrid = document.querySelector("#monthlyCalendarGrid");
const refreshDashboardButton = document.querySelector("#refreshDashboardButton");
const copyDashboardImageButton = document.querySelector("#copyDashboardImageButton");
const copyDashboardEmailButton = document.querySelector("#copyDashboardEmailButton");
const sucursalSelect = document.querySelector("#dashboardSucursal");
const managePreventaTargetButton = document.querySelector("#managePreventaTargetButton");
const preventaTargetStatus = document.querySelector("#preventaTargetStatus");
const targetsRow = document.querySelector(".targets-row");
const dashboardExportRegion = document.querySelector("#dashboardExportRegion");
const dashboardNoData = document.querySelector("#dashboardNoData");
const dashboardNoDataTitle = document.querySelector("#dashboardNoDataTitle");
const dashboardNoDataMessage = document.querySelector("#dashboardNoDataMessage");

const turnoChartTitle = document.querySelector("#turnoChartTitle");
const tiposErrorTitle = document.querySelector("#tiposErrorTitle");
const tiposErrorInfoButton = document.querySelector("#tiposErrorInfoButton");
const topPickingsTitle = document.querySelector("#topPickingsTitle");
const camionesMenosTitle = document.querySelector("#camionesMenosTitle");
const camionesMasErroresTitle = document.querySelector("#camionesMasErroresTitle");
const camionesMasControladosButton = document.querySelector("#camionesMasControladosButton");
const turnoChart = document.querySelector("#turnoChart");
const tiposErrorChart = document.querySelector("#tiposErrorChart");
const kpiTipoTotalLabel = document.querySelector("#kpiTipoTotalLabel");
const kpiTipoTotal = document.querySelector("#kpiTipoTotal");
const kpiCamionesProgramadosLabel = document.querySelector("#kpiCamionesProgramadosLabel");
const kpiCamionesControladosLabel = document.querySelector("#kpiCamionesControladosLabel");
const kpiPctCamionesLabel = document.querySelector("#kpiPctCamionesLabel");
const kpiSegundosViajesProgramadosLabel = document.querySelector("#kpiSegundosViajesProgramadosLabel");
const kpiCamionesConErroresLabel = document.querySelector("#kpiCamionesConErroresLabel");
const kpiCantidadErroresLabel = document.querySelector("#kpiCantidadErroresLabel");
const kpiPctErroresCamionesLabel = document.querySelector("#kpiPctErroresCamionesLabel");
const kpiTicketsPreventaLabel = document.querySelector("#kpiTicketsPreventaLabel");
const kpiTicketsControladosLabel = document.querySelector("#kpiTicketsControladosLabel");
const kpiPctTicketsLabel = document.querySelector("#kpiPctTicketsLabel");
const topPickingsChart = document.querySelector("#topPickingsChart");
const camionesMenosChart = document.querySelector("#camionesMenosChart");
const camionesMasErroresChart = document.querySelector("#camionesMasErroresChart");
const camionesSplitStack = document.querySelector("#camionesSplitStack");
const camionesMasCard = document.querySelector("#camionesMasCard");
const muestrasPorDiaCard = document.querySelector("#muestrasPorDiaCard");
const muestrasPorDiaChart = document.querySelector("#muestrasPorDiaChart");
const camionesControladosDiaCard = document.querySelector("#camionesControladosDiaCard");
const camionesControladosDiaChart = document.querySelector("#camionesControladosDiaChart");
const partialSampleModal = document.querySelector("#partialSampleModal");
const partialSampleModalClose = document.querySelector("#partialSampleModalClose");
const partialSampleModalSubtitle = document.querySelector("#partialSampleModalSubtitle");
const partialSampleModalBody = document.querySelector("#partialSampleModalBody");
const errorDetailsModal = document.querySelector("#errorDetailsModal");
const errorDetailsModalClose = document.querySelector("#errorDetailsModalClose");
const errorDetailsModalSubtitle = document.querySelector("#errorDetailsModalSubtitle");
const errorDetailsModalBody = document.querySelector("#errorDetailsModalBody");
const pickingDetailsModal = document.querySelector("#pickingDetailsModal");
const pickingDetailsModalClose = document.querySelector("#pickingDetailsModalClose");
const pickingDetailsModalSubtitle = document.querySelector("#pickingDetailsModalSubtitle");
const pickingDetailsModalBody = document.querySelector("#pickingDetailsModalBody");
const topCamionesModal = document.querySelector("#topCamionesModal");
const topCamionesModalClose = document.querySelector("#topCamionesModalClose");
const topCamionesModalSubtitle = document.querySelector("#topCamionesModalSubtitle");
const topCamionesModalBody = document.querySelector("#topCamionesModalBody");

const preventaModal = document.querySelector("#preventaModal");
const preventaModalClose = document.querySelector("#preventaModalClose");
const preventaModalScope = document.querySelector("#preventaModalScope");
const targetCamionesInput = document.querySelector("#targetCamionesInput");
const targetSegundosViajesInput = document.querySelector("#targetSegundosViajesInput");
const targetTicketsInput = document.querySelector("#targetTicketsInput");
const extractPreventaTargetButton = document.querySelector("#extractPreventaTargetButton");
const savePreventaTargetButton = document.querySelector("#savePreventaTargetButton");
const preventaModalStatus = document.querySelector("#preventaModalStatus");
let dailyCalendarCursor = new Date();
let monthlyCalendarCursor = new Date();
let dashboardBodyScrollLockY = 0;

const KPI_LABELS = {
  daily: {
    camionesProgramados: "Primeros viajes programados",
    camionesControlados: "Viajes controlados",
    pctCamiones: "% Viajes controlados",
    segundosViajesProgramados: "Recargues programados",
    segundosViajesControlados: "Segundos viajes controlados",
    pctSegundosViajes: "% Control de segundos viajes",
    camionesConErrores: "Viajes con errores",
    cantidadErrores: "Errores detectados",
    pctErroresCamiones: "Porcentaje de viajes con error",
    valorErrores: "Valor de los errores",
    ticketsPreventa: "Tickets preventa",
    ticketsControlados: "Tickets controlados",
    pctTickets: "% Tickets controlados",
  },
  monthly: {
    average: {
      camionesProgramados: "Promedio de primeros viajes programados",
      camionesControlados: "Promedio de viajes controlados",
      pctCamiones: "Promedio de viajes controlados",
      segundosViajesProgramados: "Promedio de recargues programados",
      segundosViajesControlados: "Promedio de segundos viajes controlados",
      pctSegundosViajes: "Promedio de control de segundos viajes",
      camionesConErrores: "Promedio de viajes con errores",
      cantidadErrores: "Promedio de errores detectados",
      pctErroresCamiones: "Promedio de viajes con error",
      valorErrores: "Promedio del valor de errores detectados",
      ticketsPreventa: "Promedio de tickets preventa",
      ticketsControlados: "Promedio de tickets controlados",
      pctTickets: "Promedio de tickets controlados",
    },
    accumulated: {
      camionesProgramados: "Primeros viajes programados del mes",
      camionesControlados: "Viajes controlados del mes",
      pctCamiones: "Porcentaje de viajes controlados del mes",
      segundosViajesProgramados: "Recargues programados del mes",
      segundosViajesControlados: "Segundos viajes controlados del mes",
      pctSegundosViajes: "Porcentaje de control de segundos viajes del mes",
      camionesConErrores: "Viajes con errores del mes",
      cantidadErrores: "Errores detectados del mes",
      pctErroresCamiones: "Porcentaje de viajes con error del mes",
      valorErrores: "Valor total de los errores del mes",
      ticketsPreventa: "Tickets preventa del mes",
      ticketsControlados: "Tickets controlados del mes",
      pctTickets: "Porcentaje de tickets controlados del mes",
    },
  },
};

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

const DASHBOARD_TIPO_ERROR_BASE = [
  { key: "sobrante", label: "Sobrante" },
  { key: "faltante", label: "Faltante" },
  { key: "pallet_sin_certificar", label: "Pallet sin certificar" },
];

function cleanString(value) {
  return String(value || "").trim();
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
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

function pruneDashboardSnapshots(rawSnapshots) {
  const snapshots = rawSnapshots && typeof rawSnapshots === "object" ? rawSnapshots : {};
  const now = Date.now();
  return Object.fromEntries(
    Object.entries(snapshots)
      .filter(([, entry]) => entry && typeof entry === "object")
      .filter(([, entry]) => typeof entry.savedAt === "number" && now - entry.savedAt <= DASHBOARD_SNAPSHOT_MAX_AGE_MS)
      .sort((left, right) => Number(right[1].savedAt || 0) - Number(left[1].savedAt || 0))
      .slice(0, DASHBOARD_SNAPSHOT_LIMIT)
  );
}

function getRoleLabel(role) {
  const normalized = window.MUESTRAS_SESSION?.normalizeRoleCode?.(role) || cleanString(role).toLowerCase();
  return ROLE_LABELS[normalized] || cleanString(role);
}

function redirectToLogin() {
  const next = encodeURIComponent(`${window.location.pathname}${window.location.search}`);
  window.location.replace(`/login?next=${next}`);
}

function redirectToMenu() {
  window.location.replace("/menu");
}

function syncSessionBadge() {
  if (!dashboardUserBadge) {
    return;
  }
  const context = state.context;
  if (!context) {
    dashboardUserBadge.hidden = true;
    return;
  }
  const scopeLabel = context.isAdmin ? "Global" : (context.sucursal || "CE00");
  dashboardUserBadge.textContent = `${context.nombre || "Usuario"} · ${getRoleLabel(context.rol)} · ${scopeLabel}`;
  dashboardUserBadge.hidden = false;
}

function persistDashboardPrefs() {
  writeLocalJson(DASHBOARD_PREFS_KEY, {
    mode: state.mode,
    monthlyView: state.monthlyView,
    dailyDate: cleanString(dailyDate?.value),
    monthlyDate: cleanString(monthlyDate?.value),
    selectedSucursal: cleanString(sucursalSelect?.value || state.selectedSucursal).toUpperCase(),
  });
}

function loadDashboardPrefs() {
  const prefs = readLocalJson(DASHBOARD_PREFS_KEY);
  if (!prefs || typeof prefs !== "object") {
    return;
  }
  state.mode = cleanString(prefs.mode) === "monthly" ? "monthly" : "daily";
  state.monthlyView = cleanString(prefs.monthlyView) === "accumulated" ? "accumulated" : "average";
  state.selectedSucursal = cleanString(prefs.selectedSucursal).toUpperCase();
  if (dailyDate) {
    dailyDate.value = cleanString(prefs.dailyDate) || getTodayIso();
  }
  if (monthlyDate) {
    monthlyDate.value = cleanString(prefs.monthlyDate) || getCurrentMonthIso();
  }
}

function getDashboardSnapshotKey() {
  const scopeValue = state.mode === "monthly"
    ? (cleanString(monthlyDate?.value) || getCurrentMonthIso())
    : (cleanString(dailyDate?.value) || getTodayIso());
  return [state.mode, cleanString(getCurrentSucursal()).toUpperCase(), scopeValue].join("|");
}

function persistDashboardSnapshot(snapshot) {
  const scopeKey = getDashboardSnapshotKey();
  if (!cleanString(scopeKey) || !snapshot || typeof snapshot !== "object") {
    return;
  }
  const snapshots = pruneDashboardSnapshots(readLocalJson(DASHBOARD_SNAPSHOTS_KEY));
  snapshots[scopeKey] = { ...snapshot, savedAt: Date.now() };
  writeLocalJson(DASHBOARD_SNAPSHOTS_KEY, pruneDashboardSnapshots(snapshots));
}

function readDashboardSnapshot() {
  const snapshots = pruneDashboardSnapshots(readLocalJson(DASHBOARD_SNAPSHOTS_KEY));
  writeLocalJson(DASHBOARD_SNAPSHOTS_KEY, snapshots);
  return snapshots[getDashboardSnapshotKey()] || null;
}

async function refreshSucursalesCatalog() {
  try {
    const payload = await requestApi("/api/sucursales", { method: "GET" });
    const sucursales = Array.isArray(payload?.sucursales) ? payload.sucursales : [];
    state.sucursales = sucursales
      .map((item) => ({
        codigo: cleanString(item.codigo).toUpperCase(),
        nombre: cleanString(item.nombre),
      }))
      .filter((item) => item.codigo);
  } catch {
    state.sucursales = Array.isArray(window.APP_DATA?.sucursales) ? window.APP_DATA.sucursales : [];
  }
}

function getTodayIso() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60000);
  return local.toISOString().slice(0, 10);
}

function normalizeErrorTypeKey(value) {
  return cleanString(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function formatDateDisplay(value) {
  const [year, month, day] = String(value || "").split("-");
  if (!year || !month || !day) {
    return "Seleccionar fecha";
  }
  return `${day}/${month}/${year}`;
}

function formatDateExportDisplay(value) {
  const [year, month, day] = String(value || "").split("-");
  if (!year || !month || !day) {
    return "--/--/----";
  }
  return `${day}-${month}-${year}`;
}

function toIsoDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatMonthTitle(date) {
  return new Intl.DateTimeFormat("es-CL", {
    month: "long",
    year: "numeric",
  }).format(date);
}

function formatMonthDisplay(value) {
  const [year, month] = String(value || "").split("-");
  const monthIndex = Number(month) - 1;
  if (!year || !Number.isInteger(monthIndex) || monthIndex < 0 || monthIndex > 11) {
    return "Seleccionar mes";
  }
  return `${MONTH_NAMES[monthIndex]} ${year}`;
}

function formatMonthExportDisplay(value) {
  const [year, month] = String(value || "").split("-");
  const monthIndex = Number(month) - 1;
  if (!year || !Number.isInteger(monthIndex) || monthIndex < 0 || monthIndex > 11) {
    return "----";
  }
  return `${MONTH_NAMES[monthIndex]} de ${year}`;
}

function getCurrentMonthIso() {
  return getTodayIso().slice(0, 7);
}

function getMonthlyReferenceDate(periodValue) {
  const normalized = cleanString(periodValue) || getCurrentMonthIso();
  const [yearValue, monthValue] = normalized.split("-").map(Number);
  if (!Number.isInteger(yearValue) || !Number.isInteger(monthValue) || monthValue < 1 || monthValue > 12) {
    return getTodayIso();
  }
  if (normalized === getCurrentMonthIso()) {
    return getTodayIso();
  }
  const lastDay = new Date(yearValue, monthValue, 0);
  return toIsoDateString(lastDay);
}

function formatNumber(value, options = {}) {
  return new Intl.NumberFormat("es-CL", {
    maximumFractionDigits: 0,
    ...options,
  }).format(Number(value || 0));
}

function formatQuantity(value) {
  return formatNumber(value, { maximumFractionDigits: 3 });
}

function formatErrorDetailQuantity(detail) {
  const boxes = Number(detail?.cantidadCajasEnteras || 0);
  const units = Number(detail?.cantidadUnidadesSueltas || 0);
  if (boxes > 0 || units > 0) {
    const parts = [];
    if (boxes > 0) {
      parts.push(`${formatNumber(boxes)} ${boxes === 1 ? "caja" : "cajas"}`);
    }
    if (units > 0) {
      parts.push(`${formatNumber(units)} ${units === 1 ? "unidad" : "unidades"}`);
    }
    return parts.join(" + ");
  }
  return formatQuantity(detail?.cantidadCajas);
}

function formatMoney(value) {
  return new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
}

function formatPercent(value, decimals = 2) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "N/D";
  }
  return `${Number(value).toFixed(decimals)}%`;
}

function formatTrendDayLabel(value) {
  const [year, month, day] = String(value || "").split("-");
  if (!year || !month || !day) {
    return "--/--";
  }
  return `${day}/${month}`;
}

function buildTrendPointAriaLabel(point) {
  return [
    `Fecha ${formatDateDisplay(point.fecha)}`,
    `Turno tarde ${formatNumber(point.turnoTarde)}`,
    `Turno noche ${formatNumber(point.turnoNoche)}`,
    `Errores ${formatNumber(point.errores)}`,
    `Viajes programados ${formatNumber(point.viajesProgramados)}`,
  ].join(". ");
}

function buildTrendTooltipHtml(point) {
  return `
    <p class="trend-tooltip-date">${escapeHtml(formatTrendDayLabel(point.fecha))}</p>
    <div class="trend-tooltip-grid">
      <span class="trend-tooltip-label">Turno tarde</span>
      <strong class="trend-tooltip-value">${formatNumber(point.turnoTarde)}</strong>
      <span class="trend-tooltip-label">Turno noche</span>
      <strong class="trend-tooltip-value">${formatNumber(point.turnoNoche)}</strong>
      <span class="trend-tooltip-label">Errores</span>
      <strong class="trend-tooltip-value">${formatNumber(point.errores)}</strong>
      <span class="trend-tooltip-label">Viajes programados</span>
      <strong class="trend-tooltip-value">${formatNumber(point.viajesProgramados)}</strong>
    </div>
  `;
}

function buildControlledTruckTooltipHtml(detail) {
  const controladoPor = Array.isArray(detail?.controladoPor) && detail.controladoPor.length
    ? detail.controladoPor.join(" · ")
    : "Sin responsable";
  const errorLabel = detail?.tieneError ? "SI" : "NO";

  return `
    <div class="truck-pill-tooltip-card">
      <p class="truck-pill-tooltip-row"><span>Controlado por:</span><strong>${escapeHtml(controladoPor)}</strong></p>
      <p class="truck-pill-tooltip-row"><span>Tickets:</span><strong>${formatNumber(detail?.tickets || 0)}</strong></p>
      <p class="truck-pill-tooltip-row"><span>Días previos sin muestra:</span><strong>${formatNumber(detail?.diasSinMuestras || 0)}</strong></p>
      <p class="truck-pill-tooltip-row"><span>Error:</span><strong>${errorLabel}</strong></p>
    </div>
  `;
}

function setMetric(id, value) {
  const node = document.querySelector(id);
  if (node) {
    node.textContent = value;
  }
}

function setPreventaTargetStatus(message, tone = "neutral") {
  if (!preventaTargetStatus) {
    return;
  }
  preventaTargetStatus.textContent = message;
  preventaTargetStatus.classList.remove("target-neutral", "target-ready", "target-pending");
  preventaTargetStatus.classList.add(`target-${tone}`);
}

function applyDashboardScopeLabel(payload) {
  if (state.mode === "daily") {
    const fecha = payload?.scope?.fecha || getCurrentDailyDate();
    dashboardScope.textContent = `Fecha ${fecha}`;
    return;
  }
  const period = cleanString(monthlyDate?.value) || getCurrentMonthIso();
  const [year, month] = period.split("-");
  dashboardScope.textContent = `Mes ${String(payload?.scope?.month || month).padStart(2, "0")}/${payload?.scope?.year || year}`;
}

function hydrateDashboardSnapshot() {
  const snapshot = readDashboardSnapshot();
  if (!snapshot) {
    return false;
  }

  state.preventaTargetReady = snapshot.preventaTargetReady === true;
  if (snapshot.preventaTargetStatus) {
    setPreventaTargetStatus(snapshot.preventaTargetStatus, snapshot.preventaTargetTone || "neutral");
  }

  if (snapshot.hasData === false) {
    state.currentPayload = null;
    state.currentErrorDetails = [];
    state.currentTopPickingDetails = [];
    state.currentTopControlledTrucks = [];
    state.currentDailyCamionesMenosMuestras = [];
    setNoDataState(
      cleanString(snapshot.noDataTitle) || "Sin datos en el periodo seleccionado",
      cleanString(snapshot.noDataMessage) || "No hay datos disponibles para este periodo."
    );
    dashboardStatus.textContent = cleanString(snapshot.statusText) || "Último informe restaurado.";
    return true;
  }

  if (!snapshot.payload) {
    return false;
  }

  clearNoDataState();
  state.currentPayload = snapshot.payload;
  applyDashboardScopeLabel(snapshot.payload);
  if (state.mode === "daily") {
    renderSummary(snapshot.payload.summary || {});
    renderDailyCharts(snapshot.payload.charts || {}, snapshot.payload.summary || {});
  } else {
    renderCurrentMonthlyView();
  }
  dashboardStatus.textContent = cleanString(snapshot.statusText) || "Último informe restaurado.";
  return true;
}

let dashboardStartupHideTimer = 0;
let dashboardStartupFinishTimer = 0;
function setStartupOverlayVisible(visible, message = "Cargando dashboard...") {
  if (!dashboardStartupOverlay) {
    return;
  }
  if (dashboardStartupLabel && message) {
    dashboardStartupLabel.textContent = message;
  }
  if (dashboardStartupHideTimer) {
    window.clearTimeout(dashboardStartupHideTimer);
    dashboardStartupHideTimer = 0;
  }
  if (visible) {
    if (dashboardStartupFinishTimer) {
      window.clearTimeout(dashboardStartupFinishTimer);
      dashboardStartupFinishTimer = 0;
    }
    state.dashboardStartupStartedAt = window.performance?.now?.() || Date.now();
    dashboardStartupOverlay.hidden = false;
    dashboardStartupOverlay.classList.remove("is-leaving");
    startDashboardStartupAnimation();
    return;
  }
  stopDashboardStartupAnimation();
  dashboardStartupOverlay.classList.add("is-leaving");
  dashboardStartupHideTimer = window.setTimeout(() => {
    dashboardStartupOverlay.hidden = true;
    dashboardStartupOverlay.classList.remove("is-leaving");
  }, 220);
}

function canRunDashboardGsap() {
  return Boolean(window.gsap) && !window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
}

function stopDashboardStartupAnimation() {
  if (!Array.isArray(state.dashboardStartupAnimations) || !state.dashboardStartupAnimations.length) {
    return;
  }
  state.dashboardStartupAnimations.forEach((animation) => animation?.kill?.());
  state.dashboardStartupAnimations = [];
}

function startDashboardStartupAnimation() {
  stopDashboardStartupAnimation();
  if (!canRunDashboardGsap()) {
    return;
  }

  const card = dashboardStartupOverlay.querySelector(".dashboard-startup-card");
  const logo = dashboardStartupOverlay.querySelector(".dashboard-startup-logo");
  const shine = dashboardStartupOverlay.querySelector(".dashboard-startup-shine");
  const title = dashboardStartupOverlay.querySelector(".dashboard-startup-card strong");
  const label = dashboardStartupOverlay.querySelector(".dashboard-startup-card p");
  const progress = dashboardStartupOverlay.querySelector(".dashboard-startup-progress span");
  const steps = dashboardStartupOverlay.querySelectorAll(".dashboard-startup-steps span");

  const intro = window.gsap.timeline({
    defaults: {
      ease: "power3.out",
      overwrite: "auto",
    },
  });

  intro
    .fromTo(card, { autoAlpha: 0, y: 26, scale: 0.96 }, {
      autoAlpha: 1,
      y: 0,
      scale: 1,
      duration: 0.52,
    })
    .fromTo(logo, { autoAlpha: 0, y: 18, scale: 0.92 }, {
      autoAlpha: 1,
      y: 0,
      scale: 1,
      duration: 0.54,
    }, "-=0.38")
    .fromTo([title, label, progress], { autoAlpha: 0, y: 12 }, {
      autoAlpha: 1,
      y: 0,
      duration: 0.34,
      stagger: 0.055,
    }, "-=0.2")
    .fromTo(steps, { autoAlpha: 0, y: 8 }, {
      autoAlpha: 1,
      y: 0,
      duration: 0.32,
      stagger: 0.06,
    }, "-=0.08");

  state.dashboardStartupAnimations = [
    intro,
    window.gsap.to(logo, {
      y: -4,
      scale: 1.018,
      duration: 1.25,
      ease: "sine.inOut",
      repeat: -1,
      yoyo: true,
      overwrite: "auto",
    }),
    window.gsap.fromTo(shine, { xPercent: -120, autoAlpha: 0 }, {
      xPercent: 620,
      autoAlpha: 1,
      duration: 1.45,
      ease: "power2.inOut",
      repeat: -1,
      repeatDelay: 0.22,
      overwrite: "auto",
    }),
    window.gsap.to(progress, {
      xPercent: 270,
      duration: 1.25,
      ease: "power1.inOut",
      repeat: -1,
      overwrite: "auto",
    }),
    window.gsap.to(steps, {
      autoAlpha: 1,
      y: -2,
      duration: 0.48,
      stagger: {
        each: 0.16,
        repeat: -1,
        yoyo: true,
      },
      ease: "sine.inOut",
      overwrite: "auto",
    }),
  ];
}

function runDashboardIntroAnimation() {
  if (state.dashboardIntroPlayed) {
    return;
  }
  state.dashboardIntroPlayed = true;

  if (!canRunDashboardGsap()) {
    return;
  }

  const header = document.querySelector(".dashboard-header");
  const headerItems = document.querySelectorAll(".brand-row > *, .header-content > *");
  const controls = document.querySelector(".controls-panel");
  const kpiPanels = document.querySelectorAll(".kpi-ops-panel, .kpi-impact-panel");
  const chartCards = document.querySelectorAll(".chart-card:not([hidden])");
  const noDataPanel = dashboardNoData && !dashboardNoData.hidden ? [dashboardNoData] : [];
  const reportItems = noDataPanel.length ? noDataPanel : [...kpiPanels, ...chartCards];

  window.gsap.timeline({
    delay: 0.04,
    defaults: {
      duration: 0.38,
      ease: "power2.out",
    },
  })
    .from(header, {
      autoAlpha: 0,
      y: -22,
      scale: 0.99,
      clearProps: "all",
    })
    .from(headerItems, {
      autoAlpha: 0,
      y: 12,
      stagger: 0.045,
      duration: 0.28,
      clearProps: "all",
    }, "-=0.18")
    .from(controls, {
      autoAlpha: 0,
      y: 18,
      scale: 0.99,
      clearProps: "all",
    }, "-=0.1")
    .from(reportItems, {
      autoAlpha: 0,
      y: 28,
      scale: 0.985,
      stagger: 0.055,
      duration: 0.42,
      clearProps: "all",
    }, "-=0.08");
}

function finishDashboardStartup({ animateIntro = true } = {}) {
  if (dashboardStartupFinishTimer) {
    window.clearTimeout(dashboardStartupFinishTimer);
    dashboardStartupFinishTimer = 0;
  }

  const now = window.performance?.now?.() || Date.now();
  const startedAt = state.dashboardStartupStartedAt || now;
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  const waitMs = reduceMotion ? 0 : Math.max(0, DASHBOARD_STARTUP_MIN_VISIBLE_MS - (now - startedAt));

  dashboardStartupFinishTimer = window.setTimeout(() => {
    dashboardStartupFinishTimer = 0;
    setStartupOverlayVisible(false);
    if (!animateIntro) {
      return;
    }
    requestAnimationFrame(() => {
      requestAnimationFrame(runDashboardIntroAnimation);
    });
  }, waitMs);
}

function waitForNextPaint() {
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(resolve);
    });
  });
}

function applyKpiLabels(mode) {
  const labels = mode === "monthly"
    ? KPI_LABELS.monthly[state.monthlyView === "accumulated" ? "accumulated" : "average"]
    : KPI_LABELS.daily;
  if (!labels) {
    return;
  }
  if (kpiCamionesProgramadosLabel) kpiCamionesProgramadosLabel.textContent = labels.camionesProgramados;
  if (kpiCamionesControladosLabel) kpiCamionesControladosLabel.textContent = labels.camionesControlados;
  if (kpiPctCamionesLabel) kpiPctCamionesLabel.textContent = labels.pctCamiones;
  if (kpiSegundosViajesProgramadosLabel) kpiSegundosViajesProgramadosLabel.textContent = labels.segundosViajesProgramados;
  if (kpiCamionesConErroresLabel) kpiCamionesConErroresLabel.textContent = labels.camionesConErrores;
  if (kpiCantidadErroresLabel) kpiCantidadErroresLabel.textContent = labels.cantidadErrores;
  if (kpiPctErroresCamionesLabel) kpiPctErroresCamionesLabel.textContent = labels.pctErroresCamiones;
  if (kpiTicketsPreventaLabel) kpiTicketsPreventaLabel.textContent = labels.ticketsPreventa;
  if (kpiTicketsControladosLabel) kpiTicketsControladosLabel.textContent = labels.ticketsControlados;
  if (kpiPctTicketsLabel) kpiPctTicketsLabel.textContent = labels.pctTickets;
}

function applySectionTitles() {
  if (turnoChartTitle) {
    turnoChartTitle.textContent = "Muestras por turno";
  }
  const isMonthly = state.mode === "monthly";
  const isAccumulated = state.monthlyView === "accumulated";
  if (tiposErrorTitle) {
    tiposErrorTitle.textContent = isMonthly
      ? (isAccumulated ? "Tipos de error detectados del mes (acumulado)" : "Promedio de tipos de error detectados del mes")
      : "Tipos de error detectados";
  }
  if (topPickingsTitle) {
    topPickingsTitle.textContent = isMonthly
      ? "Pickings con más errores del mes"
      : "Picking con más errores de la semana";
  }
  if (camionesMenosTitle) {
    camionesMenosTitle.textContent = "Camiones con menos muestras en el mes";
  }
  if (camionesMasErroresTitle) {
    camionesMasErroresTitle.textContent = isMonthly
      ? "Camiones con más errores del mes"
      : "Camiones con más errores del historial";
  }
}

function setNoDataState(title, message) {
  state.dashboardHasData = false;
  dashboardExportRegion.hidden = true;
  if (dashboardNoDataTitle) {
    dashboardNoDataTitle.textContent = title;
  }
  if (dashboardNoDataMessage) {
    dashboardNoDataMessage.textContent = message;
  }
  if (dashboardNoData) {
    dashboardNoData.hidden = false;
  }
  syncCopyDashboardButtonState();
}

function clearNoDataState() {
  state.dashboardHasData = true;
  dashboardExportRegion.hidden = false;
  if (dashboardNoData) {
    dashboardNoData.hidden = true;
  }
  syncCopyDashboardButtonState();
}

function setMode(mode) {
  state.mode = mode === "monthly" ? "monthly" : "daily";
  const isDaily = state.mode === "daily";
  dailyModeButton.classList.toggle("is-active", isDaily);
  dailyModeButton.setAttribute("aria-selected", isDaily ? "true" : "false");
  monthlyModeButton.classList.toggle("is-active", !isDaily);
  monthlyModeButton.setAttribute("aria-selected", !isDaily ? "true" : "false");
  dailyDateWrap.hidden = !isDaily;
  monthlyDateWrap.hidden = isDaily;
  if (monthlyViewSwitch) {
    monthlyViewSwitch.hidden = isDaily;
  }
  muestrasPorDiaCard.hidden = isDaily;
  if (camionesControladosDiaCard) {
    camionesControladosDiaCard.hidden = !isDaily;
  }
  if (managePreventaTargetButton) {
    managePreventaTargetButton.hidden = !isDaily;
  }
  if (preventaTargetStatus) {
    preventaTargetStatus.hidden = !isDaily;
  }
  if (camionesSplitStack) {
    camionesSplitStack.classList.toggle("split-card-stack--single", isDaily);
  }
  if (camionesMasCard) {
    camionesMasCard.hidden = isDaily;
  }
  if (targetsRow) {
    targetsRow.hidden = false;
  }
  closeDailyDatePicker();
  closeMonthlyDatePicker();
  applyKpiLabels(state.mode);
  applySectionTitles();
  syncMonthlyViewSwitch();
  syncPreventaActionButton();
  syncCopyDashboardButtonState();
  persistDashboardPrefs();
}

function syncMonthlyViewSwitch() {
  const isAverage = state.monthlyView !== "accumulated";
  if (monthlyAverageLabel) {
    monthlyAverageLabel.classList.toggle("is-active", isAverage);
  }
  if (monthlyAccumulatedLabel) {
    monthlyAccumulatedLabel.classList.toggle("is-active", !isAverage);
  }
  if (monthlyViewToggle) {
    monthlyViewToggle.classList.toggle("is-active", !isAverage);
    monthlyViewToggle.setAttribute("aria-checked", !isAverage ? "true" : "false");
  }
}

function buildHeaders() {
  const rol = state.context?.rol || "expedicion";
  const selectedSucursal = cleanString(sucursalSelect.value).toUpperCase();
  const sucursal = state.context?.isAdmin
    ? selectedSucursal
    : (state.context?.sucursal || selectedSucursal || "CE00");
  return {
    "Content-Type": "application/json",
    "x-app-role": rol,
    "x-app-sucursal": sucursal,
    ...(state.authToken ? { Authorization: `Bearer ${state.authToken}` } : {}),
  };
}

async function requestApi(path, options = {}) {
  const response = await fetch(path, {
    method: options.method || "GET",
    headers: {
      ...buildHeaders(),
      ...(options.headers || {}),
    },
    ...(options.body ? { body: options.body } : {}),
  });

  let payload = {};
  try {
    payload = await response.json();
  } catch {
    payload = {};
  }

  if (!response.ok || payload?.ok === false) {
    const reason = payload?.error || "No se pudo consultar dashboard";
    const error = new Error(reason);
    error.statusCode = response.status;
    throw error;
  }

  return payload;
}

function syncCopyDashboardButtonState() {
  const missingPreventaTarget = state.mode === "daily" && !state.preventaTargetReady;
  const blocked = missingPreventaTarget || !state.dashboardHasData;
  [copyDashboardImageButton, copyDashboardEmailButton].forEach((button) => {
    if (!button) {
      return;
    }
    button.disabled = blocked;
    if (missingPreventaTarget) {
      button.title = "Falta cargar Preventa para esta fecha.";
      return;
    }
    button.title = blocked ? "No hay datos disponibles para generar el informe." : "";
  });
}

function syncPreventaActionButton() {
  if (!managePreventaTargetButton) {
    return;
  }
  managePreventaTargetButton.hidden = true;
}

async function ensureAuthenticatedSession() {
  const savedSession = window.MUESTRAS_SESSION?.loadSession?.();
  if (!savedSession) {
    redirectToLogin();
    return false;
  }

  if (savedSession.session?.isGuest) {
    state.authToken = "";
    applyDashboardSessionContext(savedSession.session);
    return true;
  }

  if (!savedSession.token) {
    redirectToLogin();
    return false;
  }

  state.authToken = savedSession.token;
  try {
    const payload = await requestApi("/api/auth/me");
    const normalized = window.MUESTRAS_SESSION?.normalizeSession
      ? window.MUESTRAS_SESSION.normalizeSession(payload?.session || {})
      : {
          rol: window.MUESTRAS_SESSION?.normalizeRoleCode?.(payload?.session?.rol || "expedicion") || "expedicion",
          sucursal: cleanString(payload?.session?.sucursal || "").toUpperCase(),
          isAdmin: (window.MUESTRAS_SESSION?.normalizeRoleCode?.(payload?.session?.rol || "") || cleanString(payload?.session?.rol || "").toLowerCase()) === "admin",
          nombre: cleanString(payload?.session?.nombre || ""),
          userId: Number(payload?.session?.userId) || null,
          sucursalNombre: cleanString(payload?.session?.sucursalNombre || ""),
        };
    applyDashboardSessionContext(normalized);
    if (normalized.mustChangePassword && !normalized.isAdmin) {
      redirectToMenu();
      return false;
    }
    window.MUESTRAS_SESSION.saveSession({
      token: state.authToken,
      session: normalized,
    });
    return true;
  } catch {
    window.MUESTRAS_SESSION?.clearSession?.();
    redirectToLogin();
    return false;
  }
}

function applyDashboardSessionContext(normalized) {
  state.context = normalized;
  window.APP_DATA = window.APP_DATA || {};
  window.APP_DATA.sesionActual = {
    rol: normalized.rol,
    sucursal: normalized.sucursal,
  };
}

function hydrateStoredSession() {
  const savedSession = window.MUESTRAS_SESSION?.loadSession?.();
  if (!savedSession) {
    redirectToLogin();
    return false;
  }

  if (savedSession.session?.isGuest) {
    state.authToken = "";
    applyDashboardSessionContext(savedSession.session);
    return true;
  }

  if (!savedSession.token) {
    redirectToLogin();
    return false;
  }

  state.authToken = savedSession.token;
  const normalized = window.MUESTRAS_SESSION?.normalizeSession
    ? window.MUESTRAS_SESSION.normalizeSession(savedSession.session || {})
    : savedSession.session;
  applyDashboardSessionContext(normalized);

  if (normalized.mustChangePassword && !normalized.isAdmin) {
    redirectToMenu();
    return false;
  }

  return true;
}

async function validateAuthenticatedSession() {
  const hasSession = await ensureAuthenticatedSession();
  if (!hasSession) {
    return false;
  }
  syncSessionBadge();
  setupSucursalOptions();
  return true;
}

function renderBars(container, rows, {
  labelKey,
  valueKey,
  minWidthPercent = 4,
  detailKey = "",
  alertKey = "",
  secondaryValueKey = "",
  secondaryValueFormatter = formatNumber,
}) {
  container.innerHTML = "";
  if (!Array.isArray(rows) || rows.length === 0) {
    container.innerHTML = `<p class="empty-chart">Sin datos para este periodo.</p>`;
    return;
  }

  const max = rows.reduce((currentMax, row) => Math.max(currentMax, Number(row[valueKey] || 0)), 0) || 1;
  const fragment = document.createDocumentFragment();

  rows.forEach((row) => {
    const label = String(row[labelKey] || "-");
    const value = Number(row[valueKey] || 0);
    const width = value <= 0 ? 0 : Math.max(minWidthPercent, Math.round((value / max) * 100));
    const detail = detailKey ? cleanString(row[detailKey]) : "";
    const isAlert = alertKey ? Boolean(row[alertKey]) : false;
    const hasSecondaryValue = secondaryValueKey && row[secondaryValueKey] !== undefined && row[secondaryValueKey] !== null;
    const secondaryValue = hasSecondaryValue ? secondaryValueFormatter(row[secondaryValueKey], row) : "";

    const hasFilledTrackDetail = Boolean(detail) && value > 0 && width >= 92;
    const useAlertTone = isAlert && !hasFilledTrackDetail;
    const item = document.createElement("article");
    item.className = `bar-row${detail ? " has-detail" : ""}${useAlertTone ? " is-subtle-alert" : ""}${hasFilledTrackDetail ? " has-filled-track-detail" : ""}`;
    item.innerHTML = `
      <div class="bar-info">
        <span class="bar-label">${label}</span>
        <span class="bar-values">
          ${hasSecondaryValue ? `<span class="bar-secondary-value">${secondaryValue}</span>` : ""}
          <span class="bar-value">${formatNumber(value)}</span>
        </span>
      </div>
      <div class="bar-track">
        <div class="bar-fill" style="width:${width}%"></div>
        ${detail ? `<span class="bar-track-detail">${detail}</span>` : ""}
      </div>
    `;
    fragment.appendChild(item);
  });

  container.appendChild(fragment);
}

function renderVerticalBars(container, rows, { labelKey, valueKey, partialValueKey = "" }) {
  container.innerHTML = "";
  if (!Array.isArray(rows) || rows.length === 0) {
    container.innerHTML = `<p class="empty-chart">Sin datos para este periodo.</p>`;
    return;
  }

  const max = rows.reduce((currentMax, row) => Math.max(currentMax, Number(row[valueKey] || 0)), 0) || 1;
  const wrapper = document.createElement("div");
  wrapper.className = "vertical-bars";

  rows.forEach((row) => {
    const label = String(row[labelKey] || "-");
    const value = Number(row[valueKey] || 0);
    const partialValue = partialValueKey ? Number(row[partialValueKey] || 0) : 0;
    const height = value > 0 ? Math.max(12, Math.round((value / max) * 100)) : 0;
    const partialHeight = value > 0 && partialValue > 0
      ? Math.max(8, Math.round((Math.min(partialValue, value) / max) * 100))
      : 0;

    const card = document.createElement("article");
    card.className = "vertical-bar-card";
    card.innerHTML = `
      <div class="vertical-bar-container">
        <div class="vertical-bar-bubble">${formatNumber(value)}</div>
        <div class="vertical-bar-track">
          <div class="vertical-bar-fill" style="height:${height}%"></div>
          ${partialHeight > 0 ? `<div class="vertical-bar-partial" style="height:${partialHeight}%"></div>` : ""}
        </div>
      </div>
      <div class="vertical-bar-meta">
        <span class="vertical-bar-label">${label}</span>
        <span class="vertical-bar-subvalue${partialValue > 0 ? "" : " is-empty"}">${partialValue > 0 ? `${formatNumber(partialValue)} parciales` : "&nbsp;"}</span>
      </div>
    `;
    wrapper.appendChild(card);
  });

  container.appendChild(wrapper);
}

function getInitialsAvatar(name) {
  const cleanName = String(name || "").trim();
  if (!cleanName) return "";
  const parts = cleanName.split(" ");
  const initials = parts.length > 1 
    ? (parts[0][0] + parts[1][0]).toUpperCase()
    : parts[0][0].toUpperCase();
  
  return `<div class="avatar-circle" data-initials="${initials}">${initials}</div>`;
}

function renderTopPickings(container, rows, options = {}) {
  container.innerHTML = "";
  if (!Array.isArray(rows) || rows.length === 0) {
    container.innerHTML = `<p class="empty-chart">Sin datos para este periodo.</p>`;
    return;
  }

  const wrapper = document.createElement("div");
  wrapper.className = "top-pickings-list";

  const header = document.createElement("div");
  header.className = "top-picking-row top-picking-head";
  header.innerHTML = `
    <span class="col-main">Picking</span>
    <span class="col-stat">Total</span>
    <span class="col-stat">Sob.</span>
    <span class="col-stat">Fal.</span>
    <span class="col-stat">Pal.</span>
  `;
  wrapper.appendChild(header);

  rows.forEach((row) => {
    const picking = String(row.picking || "-");
    const cantidad = Number(row.cantidad || 0);
    const cantidadHoy = Number(row.cantidadHoy || 0);
    const faltanteCantidad = Number(row.faltanteCantidad || 0);
    const sobranteCantidad = Number(row.sobranteCantidad || 0);
    const palletSinCertificarCantidad = Number(row.palletSinCertificarCantidad || 0);

    const item = document.createElement("article");
    item.className = "top-picking-row";
    item.dataset.pickingDetail = picking;
    item.tabIndex = 0;
    item.setAttribute("role", "button");
    item.setAttribute("aria-label", `Ver detalle de errores del picking ${picking}`);
    item.innerHTML = `
      <div class="top-picking-info col-main">
        ${getInitialsAvatar(picking)}
        <span class="top-picking-label-wrap">
          <span class="top-picking-label">${picking}</span>
          ${cantidadHoy > 0 ? `<span class="top-picking-today-badge">+${formatNumber(cantidadHoy)} hoy</span>` : ""}
        </span>
      </div>
      <span class="top-picking-badge col-stat highlight">${formatNumber(cantidad)}</span>
      <span class="top-picking-badge col-stat">${formatNumber(sobranteCantidad)}</span>
      <span class="top-picking-badge col-stat">${formatNumber(faltanteCantidad)}</span>
      <span class="top-picking-badge col-stat">${formatNumber(palletSinCertificarCantidad)}</span>
    `;
    wrapper.appendChild(item);
  });

  const totalHoy = Number(options.totalHoy || 0);
  const visibleHoy = rows.reduce((total, row) => total + Number(row?.cantidadHoy || 0), 0);
  const outsideTopHoy = Math.max(0, totalHoy - visibleHoy);
  if (outsideTopHoy > 0) {
    const footer = document.createElement("div");
    footer.className = "top-picking-footer-note";
    footer.textContent = outsideTopHoy === 1
      ? "1 error de hoy corresponde a una persona fuera del top 10"
      : `${formatNumber(outsideTopHoy)} errores de hoy corresponden a personas fuera del top 10`;
    wrapper.appendChild(footer);
  }

  container.appendChild(wrapper);
}

function compareCamiones(left, right) {
  const leftText = String(left || "");
  const rightText = String(right || "");
  const leftNumber = Number(leftText);
  const rightNumber = Number(rightText);
  const bothNumeric = Number.isFinite(leftNumber) && Number.isFinite(rightNumber);
  if (bothNumeric) {
    return leftNumber - rightNumber;
  }
  return leftText.localeCompare(rightText, "es", { numeric: true });
}

function parseIsoDate(value) {
  const normalized = cleanString(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    return null;
  }
  const [year, month, day] = normalized.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function toIsoDateString(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function countLaborDaysBetween(startDate, endDate) {
  if (!(startDate instanceof Date) || !(endDate instanceof Date) || startDate > endDate) {
    return 0;
  }

  let count = 0;
  const cursor = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
  while (cursor <= endDate) {
    if (cursor.getDay() !== 0) {
      count += 1;
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return count;
}

function getDiasSinMuestrasDelMes(fechasMuestra = [], selectedDateValue, startDateValue = "") {
  const selectedDate = parseIsoDate(selectedDateValue);
  if (!selectedDate) {
    return 0;
  }

  const monthStart = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
  const explicitStartDate = parseIsoDate(startDateValue);
  const baselineStart = explicitStartDate && explicitStartDate > monthStart ? explicitStartDate : monthStart;
  const normalizedDates = Array.isArray(fechasMuestra)
    ? fechasMuestra
        .map((value) => parseIsoDate(value))
        .filter(Boolean)
        .filter((date) => date >= baselineStart && date <= selectedDate)
        .map((date) => toIsoDateString(date))
    : [];
  const uniqueSortedDates = Array.from(new Set(normalizedDates)).sort();
  const lastSampleDateValue = uniqueSortedDates.length ? uniqueSortedDates[uniqueSortedDates.length - 1] : "";
  const lastSampleDate = parseIsoDate(lastSampleDateValue);

  if (lastSampleDateValue === toIsoDateString(selectedDate)) {
    return 0;
  }

  const startDate = lastSampleDate
    ? new Date(lastSampleDate.getFullYear(), lastSampleDate.getMonth(), lastSampleDate.getDate() + 1)
    : baselineStart;

  return countLaborDaysBetween(startDate, selectedDate);
}

function getDiasSinMuestrasPreviosAlControl(fechasMuestra = [], selectedDateValue, startDateValue = "") {
  const selectedDate = parseIsoDate(selectedDateValue);
  if (!selectedDate) {
    return 0;
  }

  const selectedDateIso = toIsoDateString(selectedDate);
  const monthStart = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
  const explicitStartDate = parseIsoDate(startDateValue);
  const baselineStart = explicitStartDate && explicitStartDate > monthStart ? explicitStartDate : monthStart;
  const normalizedDates = Array.isArray(fechasMuestra)
    ? fechasMuestra
        .map((value) => parseIsoDate(value))
        .filter(Boolean)
        .filter((date) => date >= baselineStart && date <= selectedDate)
        .map((date) => toIsoDateString(date))
    : [];
  const uniqueSortedDates = Array.from(new Set(normalizedDates)).sort();
  const selectedDateIndex = uniqueSortedDates.lastIndexOf(selectedDateIso);

  if (selectedDateIndex === -1) {
    return getDiasSinMuestrasDelMes(fechasMuestra, selectedDateValue, startDateValue);
  }

  const previousSampleDateValue = selectedDateIndex > 0 ? uniqueSortedDates[selectedDateIndex - 1] : "";
  const previousSampleDate = previousSampleDateValue ? parseIsoDate(previousSampleDateValue) : null;
  const startDate = previousSampleDate
    ? new Date(previousSampleDate.getFullYear(), previousSampleDate.getMonth(), previousSampleDate.getDate() + 1)
    : baselineStart;
  const endDate = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate() - 1);

  if (startDate > endDate) {
    return 0;
  }

  return countLaborDaysBetween(startDate, endDate);
}

function buildCamionesMenosMuestras(rows, referenceDateValue = "") {
  const sourceRows = Array.isArray(rows) ? rows : [];
  const countByCamion = new Map();
  sourceRows.forEach((row) => {
    const camion = cleanString(row?.camion);
    if (!camion) {
      return;
    }
    countByCamion.set(camion, {
      cantidadMuestras: Number(row?.cantidadMuestras || 0),
      fechasMuestra: Array.isArray(row?.fechasMuestra) ? row.fechasMuestra : [],
      fechaInicioControl: cleanString(row?.fechaInicioControl),
      diasSinMuestras: Number(row?.diasSinMuestras || 0),
    });
  });

  return Array.from(countByCamion.entries())
    .map(([camion, data]) => {
      const diasSinMuestras = referenceDateValue
        ? getDiasSinMuestrasDelMes(data?.fechasMuestra || [], referenceDateValue, data?.fechaInicioControl)
        : Number(data?.diasSinMuestras || 0);
      return {
        camion,
        cantidadMuestras: Number(data?.cantidadMuestras || 0),
        fechasMuestra: Array.isArray(data?.fechasMuestra) ? data.fechasMuestra : [],
        fechaInicioControl: cleanString(data?.fechaInicioControl),
        diasSinMuestras,
        diasSinMuestrasAlerta: diasSinMuestras > 7,
        detalleDiasSinMuestras: diasSinMuestras > 0
          ? `${formatNumber(diasSinMuestras)} ${diasSinMuestras === 1 ? "día" : "días"} sin muestra desde su vigencia actual`
          : "",
      };
    })
    .sort((left, right) => {
      if (left.cantidadMuestras !== right.cantidadMuestras) {
        return left.cantidadMuestras - right.cantidadMuestras;
      }
      if (left.diasSinMuestras !== right.diasSinMuestras) {
        return right.diasSinMuestras - left.diasSinMuestras;
      }
      return compareCamiones(left.camion, right.camion);
    })
    .slice(0, 10);
}

function buildCamionesMenosMuestrasDaily(rows, selectedDateValue) {
  return buildCamionesMenosMuestras(rows, selectedDateValue);
}

function buildTiposErrorRows(rows, tiposErrorValor = {}) {
  const sourceRows = Array.isArray(rows) ? rows : [];
  const baseMap = new Map();
  DASHBOARD_TIPO_ERROR_BASE.forEach((item) => {
    baseMap.set(item.key, {
      tipo: item.label,
      cantidad: 0,
      valorError: 0,
    });
  });

  const extras = [];
  sourceRows.forEach((row) => {
    const tipoLabel = cleanString(row?.tipo) || "Sin clasificar";
    const key = normalizeErrorTypeKey(tipoLabel);
    const cantidad = Number(row?.cantidad || 0);
    if (baseMap.has(key)) {
      const current = baseMap.get(key);
      current.cantidad += cantidad;
      if (key === "sobrante") {
        current.valorError = Number(tiposErrorValor?.sobrante || 0);
      } else if (key === "faltante") {
        current.valorError = Number(tiposErrorValor?.faltante || 0);
      } else if (key === "pallet_sin_certificar") {
        current.valorError = Number(tiposErrorValor?.palletSinCertificar || 0);
      }
      return;
    }
    extras.push({
      tipo: tipoLabel,
      cantidad,
      valorError: 0,
    });
  });

  const mappedBaseRows = DASHBOARD_TIPO_ERROR_BASE.map((item) => {
    const current = baseMap.get(item.key);
    if (item.key === "sobrante") {
      current.valorError = Number(tiposErrorValor?.sobrante || 0);
    } else if (item.key === "faltante") {
      current.valorError = Number(tiposErrorValor?.faltante || 0);
    } else if (item.key === "pallet_sin_certificar") {
      current.valorError = Number(tiposErrorValor?.palletSinCertificar || 0);
    }
    return current;
  });

  return [...mappedBaseRows, ...extras];
}

function renderSummary(summary) {
  const averageDecimals = 0;
  const percentDecimals = state.mode === "monthly" ? 0 : 2;
  const primerosViajesProgramados = summary.primerosViajesProgramados ?? summary.camionesProgramados;
  const primerosViajesControlados = summary.primerosViajesControlados ?? summary.camionesControlados;
  const segundosViajesProgramados = summary.segundosViajesProgramados ?? 0;
  const segundosViajesControlados = summary.segundosViajesControlados ?? 0;
  const viajesProgramadosGlobal = Number(primerosViajesProgramados || 0) + Number(segundosViajesProgramados || 0);
  const viajesControladosGlobal = Number(primerosViajesControlados || 0) + Number(segundosViajesControlados || 0);
  const porcentajeControlGlobal = viajesProgramadosGlobal > 0
    ? (viajesControladosGlobal / viajesProgramadosGlobal) * 100
    : 0;
  const viajesConErrores = Number(summary.camionesConErrores || 0);
  const porcentajeErrorViajesControlados = viajesControladosGlobal > 0
    ? (viajesConErrores / viajesControladosGlobal) * 100
    : 0;
  const camionesProgramadosText = summary.camionesProgramadosPendiente
    ? "Pendiente"
    : formatNumber(primerosViajesProgramados, { maximumFractionDigits: averageDecimals });
  const recarguesProgramadosText = summary.camionesProgramadosPendiente
    ? "Pendiente"
    : formatNumber(segundosViajesProgramados, { maximumFractionDigits: averageDecimals });
  const viajesControladosGlobalText = formatNumber(viajesControladosGlobal, { maximumFractionDigits: averageDecimals });
  const porcentajeControlGlobalText = summary.camionesProgramadosPendiente
    ? "N/D"
    : formatPercent(porcentajeControlGlobal, percentDecimals);
  const ticketsPreventaText = summary.ticketsPreventaPendiente
    ? "Pendiente"
    : formatNumber(summary.ticketsPreventa, { maximumFractionDigits: averageDecimals });

  setMetric("#kpiCamionesProgramados", camionesProgramadosText);
  setMetric("#kpiSegundosViajesProgramados", recarguesProgramadosText);
  setMetric("#kpiCamionesControlados", viajesControladosGlobalText);
  setMetric("#kpiCamionesConErrores", formatNumber(summary.camionesConErrores, { maximumFractionDigits: averageDecimals }));
  setMetric("#kpiCantidadErrores", formatNumber(summary.cantidadErrores, { maximumFractionDigits: averageDecimals }));
  setMetric("#kpiPctCamiones", porcentajeControlGlobalText);
  setMetric("#kpiPctErroresCamiones", formatPercent(porcentajeErrorViajesControlados, percentDecimals));
  setMetric("#kpiTicketsPreventa", ticketsPreventaText);
  setMetric("#kpiTicketsControlados", formatNumber(summary.ticketsControlados, { maximumFractionDigits: averageDecimals }));
  setMetric("#kpiPctTickets", formatPercent(summary.porcentajeTicketsControlados, percentDecimals));
  setMetric("#kpiValorErrores", formatMoney(summary.valorErrores));
}

function renderTiposErrorKpis(tiposErrorRows = [], tiposErrorValor, summary = {}) {
  const isMonthly = state.mode === "monthly";
  const isAccumulated = state.monthlyView === "accumulated";

  const faltanteValor = Number(tiposErrorValor?.faltante || 0);
  const sobranteValor = Number(tiposErrorValor?.sobrante || 0);
  const palletSinCertificarValor = Number(tiposErrorValor?.palletSinCertificar || 0);
  const totalPorTipoValor = faltanteValor + sobranteValor + palletSinCertificarValor;

  if (kpiTipoTotalLabel) {
    kpiTipoTotalLabel.textContent = isMonthly
      ? (isAccumulated ? "Valor total de errores detectados del mes" : "Promedio del valor de errores detectados")
      : "Valor total de errores detectados";
  }

  if (!kpiTipoTotal) {
    return;
  }

  const totalValor = Number(summary?.valorErrores ?? totalPorTipoValor);
  kpiTipoTotal.textContent = formatMoney(totalValor);
}

function renderDailyCharts(charts, summary = {}) {
  state.currentErrorDetails = Array.isArray(charts.errorDetalles) ? charts.errorDetalles : [];
  state.currentTopPickingDetails = Array.isArray(charts.topPickingsDetalles) ? charts.topPickingsDetalles : [];
  state.currentTopControlledTrucks = Array.isArray(charts.camionesMasControlados) ? charts.camionesMasControlados : [];
  state.currentDailyCamionesMenosMuestras = Array.isArray(charts.camionesMenosMuestras) ? charts.camionesMenosMuestras : [];
  const tiposErrorRows = buildTiposErrorRows(charts.tiposError || [], charts.tiposErrorValor || {});
  const camionesMenosRows = buildCamionesMenosMuestrasDaily(charts.camionesMenosMuestras, getCurrentDailyDate());
  renderVerticalBars(turnoChart, charts.muestrasPorTurno || charts.camionesPorTurno || [], {
    labelKey: "turno",
    valueKey: "cantidad",
    partialValueKey: "cantidadParcial",
  });
  renderTiposErrorKpis(tiposErrorRows, charts.tiposErrorValor, summary);
  renderBars(tiposErrorChart, tiposErrorRows, {
    labelKey: "tipo",
    valueKey: "cantidad",
    secondaryValueKey: "valorError",
    secondaryValueFormatter: (value) => formatMoney(value),
  });
  renderTopPickings(topPickingsChart, charts.topPickings || [], {
    totalHoy: charts.topPickingsHoyTotal,
  });
  renderBars(camionesMenosChart, camionesMenosRows, {
    labelKey: "camion",
    valueKey: "cantidadMuestras",
    minWidthPercent: 0,
    detailKey: "detalleDiasSinMuestras",
    alertKey: "diasSinMuestrasAlerta",
  });
  if (camionesMasErroresChart) {
    camionesMasErroresChart.innerHTML = "";
  }
  renderControlledCamiones(camionesControladosDiaChart, charts.camionesControladosDetalle || []);
}

function renderMonthlyCharts(charts, summary = {}) {
  state.currentErrorDetails = Array.isArray(charts.shared?.errorDetalles) ? charts.shared.errorDetalles : [];
  state.currentTopPickingDetails = Array.isArray(charts.shared?.topPickingsDetalles) ? charts.shared.topPickingsDetalles : [];
  state.currentTopControlledTrucks = Array.isArray(charts.shared?.camionesMasControlados) ? charts.shared.camionesMasControlados : [];
  const monthlyChartSet = state.monthlyView === "accumulated"
    ? (charts.accumulated || {})
    : (charts.average || {});
  const sharedCharts = charts.shared || {};
  const tiposErrorRows = buildTiposErrorRows(monthlyChartSet.tiposError || [], monthlyChartSet.tiposErrorValor || {});
  renderVerticalBars(turnoChart, monthlyChartSet.muestrasPorTurno || [], {
    labelKey: "turno",
    valueKey: "cantidad",
    partialValueKey: "cantidadParcial",
  });
  renderTiposErrorKpis(tiposErrorRows, monthlyChartSet.tiposErrorValor, summary);
  renderBars(tiposErrorChart, tiposErrorRows, {
    labelKey: "tipo",
    valueKey: "cantidad",
    secondaryValueKey: "valorError",
    secondaryValueFormatter: (value) => formatMoney(value),
  });
  renderTopPickings(topPickingsChart, sharedCharts.topPickings || []);
  renderBars(camionesMenosChart, buildCamionesMenosMuestras(sharedCharts.camionesMenosMuestras, getMonthlyReferenceDate(monthlyDate.value)), {
    labelKey: "camion",
    valueKey: "cantidadMuestras",
    minWidthPercent: 0,
    detailKey: "detalleDiasSinMuestras",
    alertKey: "diasSinMuestrasAlerta",
  });
  renderBars(camionesMasErroresChart, sharedCharts.camionesMasErrores || [], {
    labelKey: "camion",
    valueKey: "cantidadErrores",
  });
  renderTrendChart(muestrasPorDiaChart, sharedCharts.muestrasPorDia || []);
  if (camionesControladosDiaChart) {
    camionesControladosDiaChart.innerHTML = "";
  }
}

function renderControlledCamiones(container, rows) {
  if (!container) {
    return;
  }
  state.partialTruckDetails = new Map();
  container.innerHTML = "";
  if (!Array.isArray(rows) || rows.length === 0) {
    container.innerHTML = `<p class="empty-chart">Sin camiones controlados en esta preventa.</p>`;
    return;
  }

  const diasSinMuestrasMap = new Map(
    (Array.isArray(state.currentDailyCamionesMenosMuestras) ? state.currentDailyCamionesMenosMuestras : [])
      .map((item) => {
        const camion = cleanString(item?.camion);
        return [
          camion,
          getDiasSinMuestrasPreviosAlControl(
            item?.fechasMuestra || [],
            getCurrentDailyDate(),
            item?.fechaInicioControl || ""
          ),
        ];
      })
      .filter(([camion]) => camion)
  );

  const buildPill = (row) => {
    const camion = cleanString(row.camion) || "-";
    const viajes = Array.isArray(row.viajes) ? row.viajes : [];
    const hasViajes = viajes.length > 0;
    const legacyCargasLista = cleanString(row.cargasLista);
    const legacyCargasControladas = Number(row.cargasControladas || 0);
    const legacyCargas = legacyCargasLista
      .split(",")
      .map((item) => cleanString(item))
      .filter(Boolean);

    const getViajeLabel = (viaje, index, total) => {
      const raw = cleanString(viaje?.viajeTipo).toLowerCase();
      if (raw === "segundo") {
        return "Recargue";
      }
      if (raw === "primer") {
        return "Primer viaje";
      }
      if (total > 1) {
        return index === 0 ? "Primer viaje" : `Recargue ${index}`;
      }
      return "Viaje";
    };

    const tripsMarkup = hasViajes
      ? viajes
          .map((viaje, index) => {
            const cargasLista = cleanString(viaje.cargasLista);
            const cargasControladas = Number(viaje.cargasControladas || 0);
            const cargas = cargasLista
              .split(",")
              .map((item) => cleanString(item))
              .filter(Boolean);
            const visibleCargas = (
              cargas.length ? cargas : Array.from({ length: cargasControladas }, (_, itemIndex) => String(itemIndex + 1))
            ).slice(0, 4);
            const extraCount = Math.max(0, (cargas.length || cargasControladas) - visibleCargas.length);
            const cargasMarkup = visibleCargas
              .map((item) => `<span class="truck-pill-load">${escapeHtml(item)}</span>`)
              .join("");
            const tripLabel = getViajeLabel(viaje, index, viajes.length);
            return `
              <div class="truck-pill-trip">
                <span class="truck-pill-caption">${tripLabel}</span>
                <div class="truck-pill-loads">
                  ${cargasMarkup || `<span class="truck-pill-load truck-pill-load--empty">Sin detalle</span>`}
                  ${extraCount > 0 ? `<span class="truck-pill-load truck-pill-load--more">+${extraCount}</span>` : ""}
                </div>
              </div>
            `;
          })
          .join("")
      : (() => {
          const visibleCargas = (
            legacyCargas.length
              ? legacyCargas
              : Array.from({ length: legacyCargasControladas }, (_, index) => String(index + 1))
          ).slice(0, 4);
          const extraCount = Math.max(0, (legacyCargas.length || legacyCargasControladas) - visibleCargas.length);
          const cargasMarkup = visibleCargas
            .map((item) => `<span class="truck-pill-load">${escapeHtml(item)}</span>`)
            .join("");
          const inferredTipo = cleanString(row?.viajeTipo).toLowerCase();
          const simpleLabel = inferredTipo === "segundo" ? "Recargue" : "Primer viaje";
          return `
            <div class="truck-pill-trip">
              <span class="truck-pill-caption">${simpleLabel}</span>
              <div class="truck-pill-loads">
                ${cargasMarkup || `<span class="truck-pill-load truck-pill-load--empty">Sin detalle</span>`}
                ${extraCount > 0 ? `<span class="truck-pill-load truck-pill-load--more">+${extraCount}</span>` : ""}
              </div>
            </div>
          `;
        })();

    const pill = document.createElement("article");
    const muestrasControladas = Number(row.muestrasControladas || viajes.length || 0);
    const hasMuestras = muestrasControladas > 0;
    const partialTrips = viajes.filter((viaje) => cleanString(viaje?.tipoMuestra).toLowerCase() === "parcial");
    const hasPartial = partialTrips.length > 0;
    const controladoPor = Array.from(new Set(
      viajes
        .map((viaje) => cleanString(viaje?.creadoPor))
        .filter(Boolean)
    ));
    const tickets = viajes.reduce((total, viaje) => total + (
      Array.isArray(viaje?.cargasDetalle)
        ? viaje.cargasDetalle.reduce((tripTotal, carga) => tripTotal + (
          Array.isArray(carga?.ticketsContados) ? carga.ticketsContados.length : 0
        ), 0)
        : 0
    ), 0);
    const diasSinMuestras = Number(diasSinMuestrasMap.get(camion) || 0);
    const tieneError = viajes.some((viaje) => Number(viaje?.cantidadErrores || 0) > 0);
    pill.className = `truck-pill ${hasMuestras ? "truck-pill--active" : "truck-pill--empty"} ${hasPartial ? "truck-pill--partial" : ""}`;
    const muestraLabel = `${formatNumber(muestrasControladas)} ${muestrasControladas === 1 ? "muestra" : "muestras"}`;
    if (hasPartial) {
      state.partialTruckDetails.set(camion, partialTrips.map((viaje) => ({
        camion,
        viajeTipo: viaje.viajeTipo,
        creadoPor: cleanString(viaje.creadoPor) || "Sin responsable",
        motivoParcial: cleanString(viaje.motivoParcial) || "Sin motivo informado",
        muestraId: cleanString(viaje.muestraId),
        cargasDetalle: Array.isArray(viaje.cargasDetalle) ? viaje.cargasDetalle : [],
      })));
      pill.dataset.partialTruck = camion;
      pill.tabIndex = 0;
      pill.setAttribute("role", "button");
      pill.setAttribute("aria-label", `Ver detalle de muestra parcial del camión ${camion}`);
    } else {
      pill.tabIndex = 0;
      pill.setAttribute("role", "img");
      pill.setAttribute("aria-label", `Camión ${camion}. Controlado por ${controladoPor.join(", ") || "Sin responsable"}. Tickets ${tickets}. Días previos sin muestra ${diasSinMuestras}. Error ${tieneError ? "SI" : "NO"}.`);
    }
    
    pill.innerHTML = `
      <div class="truck-pill-header">
        <div class="truck-pill-title-group">
          <strong class="truck-pill-code">${camion}</strong>
          <span class="status-dot ${hasMuestras ? "status-dot--pulse" : ""}"></span>
        </div>
        <div class="truck-pill-badges">
          <span class="truck-pill-status-badge">${muestraLabel}</span>
          ${hasPartial ? '<span class="truck-pill-partial-badge">Muestra parcial</span>' : ""}
        </div>
      </div>
      <div class="truck-pill-body">
        ${tripsMarkup}
        ${hasPartial ? '<button type="button" class="truck-pill-detail-link">Ver motivo de la parcial</button>' : ""}
      </div>
      <div class="truck-pill-tooltip" aria-hidden="true">
        ${buildControlledTruckTooltipHtml({
          controladoPor,
          tickets,
          diasSinMuestras,
          tieneError,
        })}
      </div>
    `;
    return pill;
  };

  const localRows = [];
  const crossRows = [];
  rows.forEach((row) => {
    const tipoCamion = cleanString(row?.tipoCamion).toLowerCase();
    if (tipoCamion === "cross_docking") {
      crossRows.push(row);
      return;
    }
    localRows.push(row);
  });

  localRows.sort((left, right) => compareCamiones(left?.camion, right?.camion));
  crossRows.sort((left, right) => compareCamiones(left?.camion, right?.camion));

  const buildSection = (title, list, tone = "local") => {
    if (!Array.isArray(list) || list.length === 0) {
      return null;
    }
    const section = document.createElement("section");
    section.className = `truck-section truck-section--${tone}`;
    const heading = document.createElement("h3");
    heading.className = "truck-section-title";
    heading.textContent = title;
    const wrapper = document.createElement("div");
    wrapper.className = "truck-pill-grid";
    list.forEach((row) => wrapper.appendChild(buildPill(row)));
    section.append(heading, wrapper);
    return section;
  };

  const localSection = buildSection("Sucursal local", localRows, "local");
  const crossSection = buildSection("CrossDocking", crossRows, "cross");
  if (localSection) {
    container.appendChild(localSection);
  }
  if (crossSection) {
    container.appendChild(crossSection);
  }
}

function syncDashboardModalBodyLock() {
  const hasOpenModal = !preventaModal.hidden || !partialSampleModal.hidden || !errorDetailsModal.hidden || !pickingDetailsModal.hidden || !topCamionesModal.hidden;
  if (hasOpenModal) {
    if (!document.body.classList.contains("modal-open")) {
      dashboardBodyScrollLockY = window.scrollY || window.pageYOffset || 0;
      document.body.classList.add("modal-open");
      document.body.style.position = "fixed";
      document.body.style.top = `-${dashboardBodyScrollLockY}px`;
      document.body.style.left = "0";
      document.body.style.right = "0";
      document.body.style.width = "100%";
    }
    return;
  }
  if (!document.body.classList.contains("modal-open")) {
    return;
  }
  document.body.classList.remove("modal-open");
  document.body.style.position = "";
  document.body.style.top = "";
  document.body.style.left = "";
  document.body.style.right = "";
  document.body.style.width = "";
  window.scrollTo(0, dashboardBodyScrollLockY);
}

function closePartialSampleModal() {
  if (!partialSampleModal || partialSampleModal.hidden) {
    return;
  }
  partialSampleModal.hidden = true;
  if (partialSampleModalBody) {
    partialSampleModalBody.innerHTML = "";
  }
  if (partialSampleModalSubtitle) {
    partialSampleModalSubtitle.textContent = "";
  }
  syncDashboardModalBodyLock();
}

function closeErrorDetailsModal() {
  if (!errorDetailsModal || errorDetailsModal.hidden) {
    return;
  }
  errorDetailsModal.hidden = true;
  if (errorDetailsModalBody) {
    errorDetailsModalBody.innerHTML = "";
  }
  if (errorDetailsModalSubtitle) {
    errorDetailsModalSubtitle.textContent = "";
  }
  syncDashboardModalBodyLock();
}

function closePickingDetailsModal() {
  if (!pickingDetailsModal || pickingDetailsModal.hidden) {
    return;
  }
  pickingDetailsModal.hidden = true;
  if (pickingDetailsModalBody) {
    pickingDetailsModalBody.innerHTML = "";
  }
  if (pickingDetailsModalSubtitle) {
    pickingDetailsModalSubtitle.textContent = "";
  }
  syncDashboardModalBodyLock();
}

function closeTopCamionesModal() {
  if (!topCamionesModal || topCamionesModal.hidden) {
    return;
  }
  topCamionesModal.hidden = true;
  if (topCamionesModalBody) {
    topCamionesModalBody.innerHTML = "";
  }
  if (topCamionesModalSubtitle) {
    topCamionesModalSubtitle.textContent = "";
  }
  syncDashboardModalBodyLock();
}

function openPartialSampleModal(camion) {
  const details = state.partialTruckDetails.get(cleanString(camion));
  if (!partialSampleModal || !partialSampleModalBody || !details?.length) {
    return;
  }
  partialSampleModalSubtitle.textContent = `Camión ${camion} · ${details.length} ${details.length === 1 ? "muestra parcial registrada" : "muestras parciales registradas"}`;
  partialSampleModalBody.innerHTML = details.map((detail) => `
    <article class="partial-sample-item">
      <div class="partial-sample-item-head">
        <strong>${escapeHtml(detail.viajeTipo === "Segundo" ? "Recargue" : "Primer viaje")}</strong>
        ${detail.muestraId ? `<span class="partial-sample-code">Muestra ${escapeHtml(detail.muestraId)}</span>` : ""}
      </div>
      <div class="partial-sample-meta">
        <span><strong>Registró:</strong> ${escapeHtml(detail.creadoPor)}</span>
      </div>
      <div class="partial-sample-reason">
        <span>Motivo informado</span>
        <p>${escapeHtml(detail.motivoParcial)}</p>
      </div>
      ${Array.isArray(detail.cargasDetalle) && detail.cargasDetalle.length ? `
        <div class="partial-sample-counted">
          <span>Tickets contados</span>
          <div class="partial-sample-counted-list">
            ${detail.cargasDetalle.map((carga) => {
              const totalTickets = Math.max(0, Number(carga.ticketsCarga || 0));
              const countedTickets = Array.isArray(carga.ticketsContados)
                ? [...new Set(carga.ticketsContados.map((ticket) => Number(ticket)).filter((ticket) => Number.isInteger(ticket) && ticket > 0))].sort((a, b) => a - b)
                : [];
              const ticketDots = totalTickets > 0
                ? Array.from({ length: totalTickets }, (_, index) => index + 1).map((ticket) => `
                    <span class="partial-ticket-dot ${countedTickets.includes(ticket) ? "is-counted" : "is-missing"}">${ticket}</span>
                  `).join("")
                : '<span class="partial-ticket-empty">Sin tickets configurados</span>';
              return `
                <div class="partial-sample-counted-item">
                  <div class="partial-sample-counted-head">
                    <strong>${escapeHtml(carga.numeroCarga || "Carga")}</strong>
                    <span class="partial-sample-counted-summary">${formatNumber(countedTickets.length)}/${formatNumber(totalTickets)}</span>
                  </div>
                  <div class="partial-ticket-dots">${ticketDots}</div>
                </div>
              `;
            }).join("")}
          </div>
        </div>
      ` : ""}
    </article>
  `).join("");
  partialSampleModal.hidden = false;
  syncDashboardModalBodyLock();
}

function getCurrentErrorDetails() {
  if (state.mode === "monthly") {
    return Array.isArray(state.currentPayload?.charts?.shared?.errorDetalles)
      ? state.currentPayload.charts.shared.errorDetalles
      : [];
  }
  return Array.isArray(state.currentErrorDetails) ? state.currentErrorDetails : [];
}

function getCurrentErrorDetailsScopeLabel() {
  if (state.mode === "monthly") {
    const period = cleanString(monthlyDate.value) || getCurrentMonthIso();
    return `Mes ${formatMonthDisplay(period)}`;
  }
  return `Fecha ${formatDateDisplay(getCurrentDailyDate())}`;
}

function getCurrentTopPickingDetails() {
  if (state.mode === "monthly") {
    return Array.isArray(state.currentPayload?.charts?.shared?.topPickingsDetalles)
      ? state.currentPayload.charts.shared.topPickingsDetalles
      : [];
  }
  return Array.isArray(state.currentTopPickingDetails) ? state.currentTopPickingDetails : [];
}

function getCurrentTopControlledTrucks() {
  if (state.mode === "monthly") {
    return Array.isArray(state.currentPayload?.charts?.shared?.camionesMasControlados)
      ? state.currentPayload.charts.shared.camionesMasControlados
      : [];
  }
  return Array.isArray(state.currentTopControlledTrucks) ? state.currentTopControlledTrucks : [];
}

function getCurrentTopPickingScopeLabel() {
  if (state.mode === "monthly") {
    const period = cleanString(monthlyDate.value) || getCurrentMonthIso();
    return `Mes ${formatMonthDisplay(period)}`;
  }
  return `Semana acumulada hasta ${formatDateDisplay(getCurrentDailyDate())}`;
}

function getTopControlledTrucksScopeLabel() {
  if (state.mode === "monthly") {
    const period = cleanString(monthlyDate.value) || getCurrentMonthIso();
    return `Mes ${formatMonthDisplay(period)}`;
  }
  return `Mes de ${formatDateDisplay(getCurrentDailyDate())}`;
}

function openErrorDetailsModal() {
  if (!errorDetailsModal || !errorDetailsModalBody) {
    return;
  }
  const details = getCurrentErrorDetails();
  errorDetailsModalSubtitle.textContent = `${getCurrentErrorDetailsScopeLabel()} · ${formatNumber(details.length)} ${details.length === 1 ? "error registrado" : "errores registrados"}`;
  errorDetailsModalBody.innerHTML = details.length
    ? details.map((detail) => `
      <article class="error-detail-item error-detail-item--${cleanString(detail.tipo).toLowerCase().replace(/\s+/g, "-") || "general"}">
        <div class="error-detail-head">
          <div class="error-detail-title-block">
            <span class="error-detail-picking">${escapeHtml(detail.picking || "Sin picking")}</span>
            <span class="error-detail-type">${escapeHtml(detail.tipo || "Sin clasificar")}</span>
          </div>
          <strong class="error-detail-value">${formatMoney(detail.valorError)}</strong>
        </div>
        <div class="error-detail-product">
          <strong class="error-detail-code">${escapeHtml(detail.codigo || "Sin código")}</strong>
          <p>${escapeHtml(detail.descripcion || "Sin descripción")}</p>
        </div>
        <div class="error-detail-kpis">
          <div class="error-detail-kpi">
            <span class="error-detail-kpi-label">Cantidad</span>
            <strong>${escapeHtml(formatErrorDetailQuantity(detail))}</strong>
          </div>
          <div class="error-detail-kpi">
            <span class="error-detail-kpi-label">Detectó</span>
            <strong>${escapeHtml(detail.responsable || "Sin responsable")}</strong>
          </div>
        </div>
        <div class="error-detail-context">
          <span><strong>Camión</strong>${escapeHtml(detail.camion || "-")}</span>
          <span><strong>Carga</strong>${escapeHtml(detail.numeroCarga || "-")}</span>
          <span><strong>Pallet</strong>${escapeHtml(detail.pallet || "-")}</span>
          <span><strong>Muestra</strong>${escapeHtml(detail.muestraCodigo || "-")}</span>
        </div>
      </article>
    `).join("")
    : `<p class="empty-chart">Sin errores detallados para este período.</p>`;
  errorDetailsModal.hidden = false;
  syncDashboardModalBodyLock();
}

function openPickingDetailsModal(picking) {
  if (!pickingDetailsModal || !pickingDetailsModalBody) {
    return;
  }
  const targetPicking = cleanString(picking);
  const details = getCurrentTopPickingDetails().filter(
    (detail) => cleanString(detail.picking).toLowerCase() === targetPicking.toLowerCase()
  );
  const totalValor = details.reduce((sum, detail) => sum + Number(detail.valorError || 0), 0);
  const safePicking = escapeHtml(picking || "Sin picking");
  pickingDetailsModalSubtitle.innerHTML = `
    <div class="picking-details-summary">
      <span class="picking-details-pill">${safePicking}</span>
      <span>${getCurrentTopPickingScopeLabel()} · ${formatNumber(details.length)} ${details.length === 1 ? "error registrado" : "errores registrados"}</span>
      <span class="picking-details-summary-stat">${formatNumber(details.length)} ${details.length === 1 ? "error" : "errores"} · ${formatMoney(totalValor)} total</span>
    </div>
  `;
  pickingDetailsModalBody.innerHTML = details.length
    ? details.map((detail) => `
      <article class="picking-detail-item">
        <div class="picking-detail-head">
          <div class="picking-detail-meta">
            <span class="picking-detail-person">${escapeHtml(detail.responsable || "Sin responsable")}</span>
            <span class="picking-detail-type">${escapeHtml(detail.tipo || "Sin clasificar")}</span>
          </div>
          <span class="picking-detail-value">${formatMoney(detail.valorError)}</span>
        </div>
        <div class="picking-detail-product">
          <strong class="picking-detail-code">${escapeHtml(detail.codigo || "Sin código")}</strong>
          <p>${escapeHtml(detail.descripcion || "Sin descripción")}</p>
        </div>
        <div class="picking-detail-kpis">
          <div class="picking-detail-kpi">
            <span class="picking-detail-kpi-label">Cantidad</span>
            <strong>${escapeHtml(formatErrorDetailQuantity(detail))}</strong>
          </div>
          <div class="picking-detail-kpi">
            <span class="picking-detail-kpi-label">Valor</span>
            <strong>${formatMoney(detail.valorError)}</strong>
          </div>
        </div>
        <div class="picking-detail-context">
          <span><strong>Pallet</strong>${escapeHtml(detail.pallet || "-")}</span>
          <span><strong>Camión</strong>${escapeHtml(detail.camion || "-")}</span>
          <span><strong>Carga</strong>${escapeHtml(detail.numeroCarga || "-")}</span>
          <span><strong>Muestra</strong>${escapeHtml(detail.muestraCodigo || "-")}</span>
        </div>
      </article>
    `).join("")
    : `<p class="empty-chart">Sin errores detallados para este picking.</p>`;
  pickingDetailsModal.hidden = false;
  syncDashboardModalBodyLock();
}

function openTopCamionesModal() {
  if (!topCamionesModal || !topCamionesModalBody) {
    return;
  }
  const rows = getCurrentTopControlledTrucks();
  topCamionesModalSubtitle.textContent = `${getTopControlledTrucksScopeLabel()} · Top 5 camiones con más controles`;
  topCamionesModalBody.innerHTML = rows.length
    ? rows.map((row, index) => `
      <article class="top-camiones-item">
        <span class="top-camiones-rank">${index + 1}</span>
        <div class="top-camiones-item-main">
          <strong>${escapeHtml(row.camion || "-")}</strong>
          <span>${Number(row.cantidadControles || 0) === 1 ? "1 control registrado" : `${formatNumber(row.cantidadControles)} controles registrados`}</span>
        </div>
        <span class="top-camiones-item-total">${formatNumber(row.cantidadControles)}</span>
      </article>
    `).join("")
    : `<p class="empty-chart">Sin camiones controlados en este período.</p>`;
  topCamionesModal.hidden = false;
  syncDashboardModalBodyLock();
}

function renderTrendChart(container, rows) {
  container.innerHTML = "";
  if (!Array.isArray(rows) || rows.length === 0) {
    container.innerHTML = `<p class="empty-chart">Sin datos para este periodo.</p>`;
    return;
  }

  const normalizedRows = rows.map((row) => ({
    fecha: String(row.fecha || ""),
    cantidadMuestras: Number(row.cantidadMuestras || 0),
    turnoTarde: Number(row.turnoTarde || 0),
    turnoNoche: Number(row.turnoNoche || 0),
    errores: Number(row.errores || 0),
    viajesProgramados: Number(row.viajesProgramados || 0),
  }));
  const pointCount = normalizedRows.length;
  const isCompact = pointCount <= 3;
  const isDense = pointCount >= 12;
  const isVeryDense = pointCount >= 18;
  const chartCard = container.closest(".chart-card");
  if (chartCard) {
    chartCard.classList.toggle("is-compact-trend", isCompact);
    chartCard.classList.toggle("is-dense-trend", isDense);
    chartCard.classList.toggle("is-very-dense-trend", isVeryDense);
  }
  const values = normalizedRows.map((row) => row.cantidadMuestras);
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const width = 1120;
  const height = isCompact ? 176 : isVeryDense ? 216 : isDense ? 220 : 218;
  const paddingX = isCompact ? 52 : 58;
  const paddingTop = isCompact ? 24 : 18;
  const paddingBottom = isCompact ? 44 : 46;
  const innerHeight = height - paddingTop - paddingBottom;
  const availableInnerWidth = width - paddingX * 2;
  const compactInnerWidth = pointCount <= 2 ? 280 : 360;
  const preferredStepX = pointCount >= 18 ? 30 : pointCount >= 12 ? 38 : pointCount >= 8 ? 48 : 68;
  const preferredInnerWidth = pointCount > 1 ? preferredStepX * (pointCount - 1) : 0;
  const minFillRatio = isVeryDense ? 0.92 : isDense ? 0.88 : 0.82;
  const drawInnerWidth = pointCount <= 1
    ? 0
    : isCompact
      ? Math.min(availableInnerWidth, compactInnerWidth)
      : Math.min(availableInnerWidth, Math.max(availableInnerWidth * minFillRatio, 420, preferredInnerWidth));
  const drawStartX = paddingX + (availableInnerWidth - drawInnerWidth) / 2;
  const drawEndX = drawStartX + drawInnerWidth;
  const stepX = pointCount > 1 ? drawInnerWidth / (pointCount - 1) : 0;
  const baseRange = max - min;
  const rangePadding = Math.max(1, baseRange * 0.75);
  const chartMax = max + rangePadding;
  const chartMin = Math.max(0, min - rangePadding);
  const range = chartMax - chartMin || 1;

  const points = normalizedRows.map((row, index) => {
    const x = drawStartX + stepX * index;
    const y = paddingTop + ((chartMax - row.cantidadMuestras) / range) * innerHeight;
    return { ...row, x, y };
  });

  let pathD = "";
  if (points.length > 0) {
    pathD = `M ${points[0].x},${points[0].y}`;
    for (let i = 0; i < points.length - 1; i++) {
        const c = points[i];
        const n = points[i + 1];
        pathD += ` C ${c.x + (n.x - c.x) * 0.4},${c.y} ${c.x + (n.x - c.x) * 0.6},${n.y} ${n.x},${n.y}`;
    }
  }
  const areaD = pathD ? `${pathD} L ${points[points.length - 1].x},${height - paddingBottom} L ${points[0].x},${height - paddingBottom} Z` : "";

  const labelY = height - 18;
  const labelRotation = 0;
  const labelAnchor = "middle";
  const labelClassName = [
    "trend-label",
    isDense ? "trend-label--dense" : "",
    isVeryDense ? "trend-label--very-dense" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const valueClassName = [
    "trend-value",
    isDense ? "trend-value--dense" : "",
    isVeryDense ? "trend-value--very-dense" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const pointRadius = isVeryDense ? 3.6 : isDense ? 4.2 : 5;
  const valueOffsetY = isVeryDense ? 9 : isDense ? 10 : 12;
  const labels = points
    .map((point) => {
      const [, , day] = point.fecha.split("-");
      return `<text class="${labelClassName}" x="${point.x}" y="${labelY}" text-anchor="${labelAnchor}">${day}</text>`;
    })
    .join("");
  const markers = points
    .map(
      (point, index) => `
        <g class="trend-point-group">
          <circle class="trend-point" cx="${point.x}" cy="${point.y}" r="${pointRadius}"></circle>
          <text class="${valueClassName}" x="${point.x}" y="${point.y - valueOffsetY}" text-anchor="middle">${formatNumber(point.cantidadMuestras)}</text>
          <circle
            class="trend-hit-area"
            cx="${point.x}"
            cy="${point.y}"
            r="${Math.max(pointRadius + 7, 11)}"
            fill="transparent"
            tabindex="0"
            focusable="true"
            role="img"
            data-point-index="${index}"
            aria-label="${escapeHtml(buildTrendPointAriaLabel(point))}"
          ></circle>
        </g>
      `
    )
    .join("");

  container.innerHTML = `
    <div class="trend-chart">
      <svg class="trend-chart-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">
        <defs>
          <linearGradient id="trendAreaGradient" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#cf1f28" stop-opacity="0.22" />
            <stop offset="100%" stop-color="#cf1f28" stop-opacity="0.0" />
          </linearGradient>
        </defs>
        <line class="trend-baseline" x1="${drawStartX}" y1="${height - paddingBottom}" x2="${drawEndX}" y2="${height - paddingBottom}"></line>
        ${areaD ? `<path class="trend-area" d="${areaD}" fill="url(#trendAreaGradient)"></path>` : ""}
        ${pathD ? `<path class="trend-line" d="${pathD}" fill="none"></path>` : ""}
        ${markers}
        ${labels}
      </svg>
      <div class="trend-tooltip" hidden></div>
    </div>
  `;

  const chartElement = container.querySelector(".trend-chart");
  const svgElement = container.querySelector(".trend-chart-svg");
  const tooltipElement = container.querySelector(".trend-tooltip");
  const hitAreas = Array.from(container.querySelectorAll(".trend-hit-area"));

  if (!chartElement || !svgElement || !tooltipElement || hitAreas.length === 0) {
    return;
  }

  const hideTooltip = () => {
    tooltipElement.hidden = true;
    tooltipElement.classList.remove("is-visible");
  };

  const showTooltip = (pointIndex, anchorElement) => {
    const point = points[pointIndex];
    if (!point || !anchorElement) {
      hideTooltip();
      return;
    }

    tooltipElement.innerHTML = buildTrendTooltipHtml(point);
    tooltipElement.hidden = false;
    tooltipElement.classList.add("is-visible");

    const tooltipWidth = tooltipElement.offsetWidth || 0;
    const tooltipHeight = tooltipElement.offsetHeight || 0;
    const chartRect = chartElement.getBoundingClientRect();
    const anchorRect = anchorElement.getBoundingClientRect();
    const pointX = anchorRect.left - chartRect.left + anchorRect.width / 2;
    const pointY = anchorRect.top - chartRect.top + anchorRect.height / 2;
    const maxLeft = Math.max(12, chartElement.clientWidth - tooltipWidth - 12);
    const left = Math.min(Math.max(pointX - tooltipWidth / 2, 12), maxLeft);
    const tooltipGap = 28;
    const minTop = -tooltipHeight + 18;
    const top = Math.max(minTop, pointY - tooltipHeight - tooltipGap);
    const arrowLeft = Math.min(Math.max(pointX - left, 18), Math.max(18, tooltipWidth - 18));

    tooltipElement.style.left = `${left}px`;
    tooltipElement.style.top = `${top}px`;
    tooltipElement.style.setProperty("--trend-tooltip-arrow-left", `${arrowLeft}px`);
  };

  hitAreas.forEach((hitArea) => {
    const pointIndex = Number(hitArea.dataset.pointIndex || -1);
    hitArea.addEventListener("mouseenter", () => showTooltip(pointIndex, hitArea));
    hitArea.addEventListener("focus", () => showTooltip(pointIndex, hitArea));
    hitArea.addEventListener("mouseleave", hideTooltip);
    hitArea.addEventListener("blur", hideTooltip);
  });

  chartElement.addEventListener("mouseleave", hideTooltip);
}

function getCurrentSucursal() {
  return cleanString(sucursalSelect.value).toUpperCase();
}

function getCurrentDailyDate() {
  return cleanString(dailyDate.value) || getTodayIso();
}

function buildPreventaDashboardGroup(records = []) {
  const acceptedLoads = new Map();
  records.forEach((record) => {
    const loadKey = cleanString(record?.carga);
    if (loadKey && !acceptedLoads.has(loadKey)) {
      acceptedLoads.set(loadKey, record);
    }
  });

  const firstTrips = new Set();
  const reloadTrips = new Set();
  let totalTickets = 0;

  acceptedLoads.forEach((record) => {
    const tripCode = cleanString(record?.camViaje).toUpperCase();
    if (cleanString(record?.tripKind) === "first") {
      if (tripCode) {
        firstTrips.add(tripCode);
      }
    } else if (tripCode) {
      reloadTrips.add(tripCode);
    }
    totalTickets += Number(record?.tickets) || 0;
  });

  return {
    firstTrips: firstTrips.size,
    reloadTrips: reloadTrips.size,
    tickets: totalTickets,
  };
}

function extractTargetsFromPreventaAnalyses(analyses = {}) {
  const localRecords = Object.entries(analyses)
    .filter(([key]) => cleanString(key).toLowerCase() !== "crossdocking")
    .flatMap(([, analysis]) => (Array.isArray(analysis?.records) ? analysis.records : []));
  const crossRecords = Array.isArray(analyses?.crossdocking?.records) ? analyses.crossdocking.records : [];
  const localGroup = buildPreventaDashboardGroup(localRecords);
  const crossGroup = buildPreventaDashboardGroup(crossRecords);

  return {
    camionesProgramados: localGroup.firstTrips,
    segundosViajesProgramados: localGroup.reloadTrips,
    ticketsPreventa: localGroup.tickets + crossGroup.tickets,
    hasAnyData: localRecords.length > 0 || crossRecords.length > 0,
  };
}

function getExportSubtitle() {
  if (state.mode === "monthly") {
    const value = cleanString(monthlyDate.value) || getCurrentMonthIso();
    const modeLabel = state.monthlyView === "accumulated" ? "Acumulado" : "Promedios";
    return `Mes de: ${formatMonthExportDisplay(value)} · ${modeLabel}`;
  }
  return `Preventa: ${formatDateExportDisplay(getCurrentDailyDate())}`;
}

function renderCurrentMonthlyView() {
  if (state.mode !== "monthly" || !state.currentPayload) {
    return;
  }
  applyKpiLabels("monthly");
  applySectionTitles();
  renderSummary(state.currentPayload.summary?.[state.monthlyView] || {});
  renderMonthlyCharts(state.currentPayload.charts || {}, state.currentPayload.summary?.[state.monthlyView] || {});
}

function buildExportCaptureNode(options = {}) {
  if (!dashboardExportRegion) {
    return null;
  }
  const variant = options.variant === "email" ? "email" : "default";

  const captureRoot = document.createElement("section");
  captureRoot.className = `export-capture-root${variant === "email" ? " export-capture-root--email" : ""}`;

  const header = document.createElement("div");
  header.className = "export-capture-head";
  header.innerHTML = `
    <div class="export-capture-brand-header">
      <div class="export-capture-text-content">
        <div class="export-capture-heading-row">
          <div class="export-capture-title-group">
            <div class="export-capture-logo-wrap">
              <strong class="export-capture-logo-text">Sistema de Muestras</strong>
            </div>
            <h1 class="export-capture-title">
              <span class="export-capture-title-line">Informe muestras</span>
              <span class="export-capture-title-line">expedición.</span>
            </h1>
          </div>
          <div class="export-capture-meta-row">
            <div class="export-capture-pill-meta">
              <strong class="export-capture-meta-value">${getExportSubtitle()}</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  const reportClone = dashboardExportRegion.cloneNode(true);
  reportClone.querySelectorAll(".truck-pill-tooltip, .trend-tooltip").forEach((node) => {
    node.remove();
  });
  if (variant === "email") {
    reportClone.querySelectorAll(".top-picking-row:not(.top-picking-head) .top-picking-label-wrap").forEach((wrap) => {
      const label = wrap.querySelector(".top-picking-label");
      if (!label) {
        return;
      }
      const rawName = cleanString(label.textContent);
      if (!rawName) {
        return;
      }
      const parts = rawName.split(/\s+/);
      const firstName = parts.shift() || rawName;
      const remainingName = parts.join(" ");
      label.innerHTML = `
        <span class="top-picking-label-line">${escapeHtml(firstName)}</span>
        <span class="top-picking-label-line">${escapeHtml(remainingName || "\u00A0")}</span>
      `;
      wrap.classList.add("top-picking-label-wrap--stacked");
    });
  }

  captureRoot.append(header, reportClone);
  return captureRoot;
}

async function waitForCaptureAssets(root) {
  const images = Array.from(root.querySelectorAll("img"));
  if (!images.length) {
    return;
  }

  await Promise.all(images.map((image) => {
    if (image.complete && image.naturalWidth > 0) {
      return image.decode?.().catch(() => {});
    }

    return new Promise((resolve) => {
      const finish = () => {
        image.removeEventListener("load", finish);
        image.removeEventListener("error", finish);
        resolve();
      };
      image.addEventListener("load", finish, { once: true });
      image.addEventListener("error", finish, { once: true });
    });
  }));
}

async function canvasToBlob(canvas) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/png");
  });
}

async function writeImageToClipboard(blob) {
  if (!blob || !navigator.clipboard?.write || typeof window.ClipboardItem === "undefined") {
    return false;
  }
  try {
    await navigator.clipboard.write([
      new window.ClipboardItem({
        "image/png": blob,
      }),
    ]);
    return true;
  } catch {
    return false;
  }
}

function startClipboardImageWrite() {
  if (!navigator.clipboard?.write || typeof window.ClipboardItem === "undefined") {
    return null;
  }

  let settled = false;
  let resolveBlobPromise;
  let rejectBlobPromise;
  const blobPromise = new Promise((resolve, reject) => {
    resolveBlobPromise = resolve;
    rejectBlobPromise = reject;
  });

  return {
    resolve(blob) {
      if (settled) {
        return;
      }
      settled = true;
      resolveBlobPromise(blob);
    },
    reject(error) {
      if (settled) {
        return;
      }
      settled = true;
      rejectBlobPromise(error instanceof Error ? error : new Error("No se pudo preparar la imagen"));
    },
    writePromise: navigator.clipboard.write([
      new window.ClipboardItem({
        "image/png": blobPromise,
      }),
    ]).then(() => true).catch(() => false),
  };
}

function downloadImageBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportDashboardImage(options = {}) {
  const variant = options.variant === "email" ? "email" : "default";
  const actionButton = variant === "email" ? copyDashboardEmailButton : copyDashboardImageButton;
  const preparingLabel = variant === "email" ? "Preparando imagen para correo..." : "Preparando imagen...";
  const defaultButtonLabel = variant === "email" ? "Copiar informe para correo" : "Copiar informe como imagen";
  const generatingLabel = variant === "email" ? "Generando imagen optimizada para correo..." : "Generando imagen del informe...";
  const successLabel = variant === "email"
    ? "Informe para correo copiado como imagen. Ya puedes pegarlo en el correo."
    : "Informe copiado como imagen. Ya puedes pegarlo en el correo.";
  const fallbackLabel = variant === "email"
    ? "El navegador no permitió copiar la imagen. Se descargó el PNG optimizado para correo."
    : "El navegador no permitió copiar la imagen. Se descargó el PNG listo para adjuntar.";

  if (!actionButton || !dashboardExportRegion) {
    return;
  }
  if (state.mode === "daily" && !state.preventaTargetReady) {
    dashboardStatus.textContent =
      "No puedes copiar el informe: primero ingresa primeros/segundos viajes y tickets de preventa para esta fecha.";
    return;
  }
  if (!state.dashboardHasData) {
    dashboardStatus.textContent = "No puedes copiar el informe: no hay datos en el periodo seleccionado.";
    return;
  }
  if (typeof window.html2canvas !== "function") {
    dashboardStatus.textContent = "No se pudo preparar la imagen del informe.";
    return;
  }

  closeDailyDatePicker();
  closeMonthlyDatePicker();
  [copyDashboardImageButton, copyDashboardEmailButton].forEach((button) => {
    if (!button) {
      return;
    }
    button.disabled = true;
  });
  actionButton.classList.add("copy-action-button");
  actionButton.textContent = preparingLabel;
  dashboardStatus.textContent = generatingLabel;

  let captureNode = null;
  const clipboardWrite = startClipboardImageWrite();

  try {
    captureNode = buildExportCaptureNode({ variant });
    if (!captureNode) {
      clipboardWrite?.reject(new Error("No se encontró la zona del informe para exportar."));
      dashboardStatus.textContent = "No se encontró la zona del informe para exportar.";
      return;
    }

    document.body.appendChild(captureNode);

    if (document.fonts?.ready) {
      await document.fonts.ready;
    }
    await waitForCaptureAssets(captureNode);

    const canvas = await window.html2canvas(captureNode, {
      backgroundColor: "#f7f7fb",
      scale: Math.max(window.devicePixelRatio || 1, 3),
      useCORS: true,
      logging: false,
    });
    const blob = await canvasToBlob(canvas);
    if (!blob) {
      clipboardWrite?.reject(new Error("No se pudo generar la imagen"));
      throw new Error("No se pudo generar la imagen");
    }

    clipboardWrite?.resolve(blob);
    let copied = clipboardWrite ? await clipboardWrite.writePromise : false;
    if (!copied) {
      copied = await writeImageToClipboard(blob);
    }
    if (copied) {
      dashboardStatus.textContent = successLabel;
      return;
    }

    const suffix = state.mode === "monthly" ? cleanString(monthlyDate.value) || "mensual" : getCurrentDailyDate();
    const filename = variant === "email"
      ? `informe-muestras-${suffix}-correo.png`
      : `informe-muestras-${suffix}.png`;
    downloadImageBlob(blob, filename);
    dashboardStatus.textContent = fallbackLabel;
  } catch (error) {
    clipboardWrite?.reject(error);
    dashboardStatus.textContent = error.message || "No se pudo exportar la imagen del informe.";
  } finally {
    captureNode?.remove();
    actionButton.classList.remove("copy-action-button");
    actionButton.textContent = defaultButtonLabel;
    syncCopyDashboardButtonState();
  }
}

async function copyDashboardImage() {
  return exportDashboardImage({ variant: "default" });
}

async function copyDashboardEmailImage() {
  return exportDashboardImage({ variant: "email" });
}

function closeDailyDatePicker() {
  if (!dailyDatePopover || !dailyDateButton) {
    return;
  }
  dailyDatePopover.hidden = true;
  dailyDateButton.setAttribute("aria-expanded", "false");
}

function openDailyDatePicker() {
  if (!dailyDatePopover || !dailyDateButton) {
    return;
  }
  dailyDatePopover.hidden = false;
  dailyDateButton.setAttribute("aria-expanded", "true");
}

function renderDailyCalendar() {
  if (!dailyCalendarGrid || !dailyCalendarTitle) {
    return;
  }
  const monthDate = new Date(dailyCalendarCursor.getFullYear(), dailyCalendarCursor.getMonth(), 1);
  dailyCalendarTitle.textContent = formatMonthTitle(monthDate);
  dailyCalendarGrid.innerHTML = "";

  const firstDay = (monthDate.getDay() + 6) % 7;
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevMonthDays = new Date(year, month, 0).getDate();
  const selectedValue = getCurrentDailyDate();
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
      setDailyDate(value);
    });
    dailyCalendarGrid.appendChild(button);
  }
}

function setDailyDate(value, { close = true, fetch = true } = {}) {
  const isoDate = cleanString(value);
  if (!isoDate) {
    return;
  }
  dailyDate.value = isoDate;
  if (dailyDateLabel) {
    dailyDateLabel.textContent = formatDateDisplay(isoDate);
  }
  dailyCalendarCursor = parseIsoDate(isoDate);
  renderDailyCalendar();
  if (close) {
    closeDailyDatePicker();
  }
  persistDashboardPrefs();
  if (fetch && state.mode === "daily") {
    fetchDashboard();
  }
}

function setupDailyDatePicker() {
  if (!dailyDateButton || !dailyDatePopover) {
    return;
  }

  dailyDateButton.addEventListener("click", (event) => {
    event.stopPropagation();
    if (dailyDatePopover.hidden) {
      openDailyDatePicker();
      renderDailyCalendar();
      return;
    }
    closeDailyDatePicker();
  });

  dailyPrevMonthButton?.addEventListener("click", () => {
    dailyCalendarCursor = new Date(dailyCalendarCursor.getFullYear(), dailyCalendarCursor.getMonth() - 1, 1);
    renderDailyCalendar();
  });

  dailyNextMonthButton?.addEventListener("click", () => {
    dailyCalendarCursor = new Date(dailyCalendarCursor.getFullYear(), dailyCalendarCursor.getMonth() + 1, 1);
    renderDailyCalendar();
  });

  dailyTodayButton?.addEventListener("click", () => {
    setDailyDate(getTodayIso());
  });

  dailyCloseCalendarButton?.addEventListener("click", () => {
    closeDailyDatePicker();
  });

  document.addEventListener("click", (event) => {
    const inside = event.target.closest("[data-dashboard-datepicker]");
    if (!inside) {
      closeDailyDatePicker();
    }
  });
}

function closeMonthlyDatePicker() {
  if (!monthlyDatePopover || !monthlyDateButton) {
    return;
  }
  monthlyDatePopover.hidden = true;
  monthlyDateButton.setAttribute("aria-expanded", "false");
}

function openMonthlyDatePicker() {
  if (!monthlyDatePopover || !monthlyDateButton) {
    return;
  }
  monthlyDatePopover.hidden = false;
  monthlyDateButton.setAttribute("aria-expanded", "true");
}

function renderMonthlyCalendar() {
  if (!monthlyCalendarGrid || !monthlyCalendarTitle) {
    return;
  }
  const year = monthlyCalendarCursor.getFullYear();
  monthlyCalendarTitle.textContent = String(year);
  monthlyCalendarGrid.innerHTML = "";

  const selectedValue = cleanString(monthlyDate.value) || getCurrentMonthIso();
  const currentValue = getCurrentMonthIso();

  MONTH_NAMES.forEach((label, index) => {
    const value = `${year}-${String(index + 1).padStart(2, "0")}`;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "month-chip";
    button.textContent = label;
    if (value === selectedValue) {
      button.classList.add("is-selected");
    }
    if (value === currentValue) {
      button.classList.add("is-current");
    }
    button.addEventListener("click", () => {
      setMonthlyDate(value);
    });
    monthlyCalendarGrid.appendChild(button);
  });
}

function setMonthlyDate(value, { close = true, fetch = true } = {}) {
  const normalized = cleanString(value);
  if (!/^\d{4}-\d{2}$/.test(normalized)) {
    return;
  }
  monthlyDate.value = normalized;
  if (monthlyDateLabel) {
    monthlyDateLabel.textContent = formatMonthDisplay(normalized);
  }
  const [year, month] = normalized.split("-").map(Number);
  monthlyCalendarCursor = new Date(year, month - 1, 1);
  renderMonthlyCalendar();
  if (close) {
    closeMonthlyDatePicker();
  }
  persistDashboardPrefs();
  if (fetch && state.mode === "monthly") {
    fetchDashboard();
  }
}

function setupMonthlyDatePicker() {
  if (!monthlyDateButton || !monthlyDatePopover) {
    return;
  }

  monthlyDateButton.addEventListener("click", (event) => {
    event.stopPropagation();
    if (monthlyDatePopover.hidden) {
      openMonthlyDatePicker();
      renderMonthlyCalendar();
      return;
    }
    closeMonthlyDatePicker();
  });

  monthlyPrevYearButton?.addEventListener("click", () => {
    monthlyCalendarCursor = new Date(monthlyCalendarCursor.getFullYear() - 1, monthlyCalendarCursor.getMonth(), 1);
    renderMonthlyCalendar();
  });

  monthlyNextYearButton?.addEventListener("click", () => {
    monthlyCalendarCursor = new Date(monthlyCalendarCursor.getFullYear() + 1, monthlyCalendarCursor.getMonth(), 1);
    renderMonthlyCalendar();
  });

  monthlyCurrentButton?.addEventListener("click", () => {
    setMonthlyDate(getCurrentMonthIso());
  });

  monthlyCloseCalendarButton?.addEventListener("click", () => {
    closeMonthlyDatePicker();
  });

  document.addEventListener("click", (event) => {
    const inside = event.target.closest("[data-dashboard-monthpicker]");
    if (!inside) {
      closeMonthlyDatePicker();
    }
  });
}

async function refreshPreventaTargetStatus() {
  if (state.mode !== "daily") {
    state.preventaTargetReady = false;
    setPreventaTargetStatus("La programación se sincroniza automáticamente desde Preventa en modo Diario.", "neutral");
    syncPreventaActionButton();
    syncCopyDashboardButtonState();
    return;
  }

  const sucursal = getCurrentSucursal();
  const fecha = getCurrentDailyDate();
  if (!sucursal || !fecha) {
    state.preventaTargetReady = false;
    setPreventaTargetStatus("Selecciona sucursal y fecha.", "neutral");
    syncPreventaActionButton();
    syncCopyDashboardButtonState();
    return;
  }

  try {
    const result = await requestApi(
      `/api/preventa-beta?sucursal=${encodeURIComponent(sucursal)}&fecha=${encodeURIComponent(fecha)}`
    );
    const extracted = extractTargetsFromPreventaAnalyses(result.analyses || {});
    if (!extracted.hasAnyData) {
      const legacyResult = await requestApi(
        `/api/dashboard/preventa-target?sucursal=${encodeURIComponent(sucursal)}&fecha=${encodeURIComponent(fecha)}`
      );
      if (legacyResult?.found) {
        state.preventaTargetReady = true;
        setPreventaTargetStatus(
          `Usando registro histórico manual: ${formatNumber(legacyResult.target.camionesProgramados)} primeros · ${formatNumber(legacyResult.target.segundosViajesProgramados || 0)} recargues · ${formatNumber(legacyResult.target.ticketsPreventa)} tickets.`,
          "ready"
        );
        syncPreventaActionButton();
        syncCopyDashboardButtonState();
        return;
      }

      state.preventaTargetReady = false;
      setPreventaTargetStatus(`Falta cargar Preventa para ${formatDateDisplay(fecha)}.`, "pending");
      syncPreventaActionButton();
      syncCopyDashboardButtonState();
      return;
    }

    state.preventaTargetReady = true;
    setPreventaTargetStatus(
      `Sincronizado desde Preventa: ${formatNumber(extracted.camionesProgramados)} primeros · ${formatNumber(extracted.segundosViajesProgramados || 0)} recargues · ${formatNumber(extracted.ticketsPreventa)} tickets.`,
      "ready"
    );
    syncPreventaActionButton();
    syncCopyDashboardButtonState();
  } catch {
    try {
      const legacyResult = await requestApi(
        `/api/dashboard/preventa-target?sucursal=${encodeURIComponent(sucursal)}&fecha=${encodeURIComponent(fecha)}`
      );
      if (legacyResult?.found) {
        state.preventaTargetReady = true;
        setPreventaTargetStatus(
          `Usando registro histórico manual: ${formatNumber(legacyResult.target.camionesProgramados)} primeros · ${formatNumber(legacyResult.target.segundosViajesProgramados || 0)} recargues · ${formatNumber(legacyResult.target.ticketsPreventa)} tickets.`,
          "ready"
        );
        syncPreventaActionButton();
        syncCopyDashboardButtonState();
        return;
      }
    } catch {
      // noop
    }

    state.preventaTargetReady = false;
    setPreventaTargetStatus("No se pudo consultar la Preventa de esta fecha.", "pending");
    syncPreventaActionButton();
    syncCopyDashboardButtonState();
  }
}

async function fetchDashboard() {
  const sucursal = getCurrentSucursal();
  if (!sucursal) {
    dashboardStatus.textContent = "Selecciona sucursal para consultar.";
    return;
  }

  dashboardStatus.textContent = "Consultando datos...";
  refreshDashboardButton.disabled = true;
  refreshDashboardButton.textContent = "Actualizando...";

  try {
    let payload = null;
    if (state.mode === "daily") {
      const fecha = getCurrentDailyDate();
      payload = await requestApi(
        `/api/dashboard/daily?sucursal=${encodeURIComponent(sucursal)}&fecha=${encodeURIComponent(fecha)}`
      );
      dashboardScope.textContent = `Fecha ${payload.scope?.fecha || fecha}`;
      await refreshPreventaTargetStatus();

      if (payload.hasData === false) {
        state.currentPayload = null;
        state.currentErrorDetails = [];
        state.currentTopPickingDetails = [];
        state.currentTopControlledTrucks = [];
        state.currentDailyCamionesMenosMuestras = [];
        setNoDataState(
          "Sin datos en la preventa seleccionada",
          `No hay registros para la preventa ${formatDateDisplay(payload.scope?.fecha || fecha)}.`
        );
        dashboardStatus.textContent = "No hay datos para la preventa seleccionada.";
        persistDashboardSnapshot({
          hasData: false,
          noDataTitle: "Sin datos en la preventa seleccionada",
          noDataMessage: `No hay registros para la preventa ${formatDateDisplay(payload.scope?.fecha || fecha)}.`,
          preventaTargetReady: state.preventaTargetReady,
          preventaTargetStatus: cleanString(preventaTargetStatus?.textContent),
          preventaTargetTone: state.preventaTargetReady ? "ready" : "pending",
          statusText: "No hay datos para la preventa seleccionada.",
        });
        return;
      }

      clearNoDataState();
      state.currentPayload = null;
      state.currentErrorDetails = Array.isArray(payload.charts?.errorDetalles) ? payload.charts.errorDetalles : [];
      state.currentTopPickingDetails = Array.isArray(payload.charts?.topPickingsDetalles) ? payload.charts.topPickingsDetalles : [];
      renderSummary(payload.summary || {});
      renderDailyCharts(payload.charts || {}, payload.summary || {});
      persistDashboardSnapshot({
        hasData: true,
        payload,
        preventaTargetReady: state.preventaTargetReady,
        preventaTargetStatus: cleanString(preventaTargetStatus?.textContent),
        preventaTargetTone: state.preventaTargetReady ? "ready" : "pending",
        statusText: "Informe diario actualizado.",
      });
    } else {
      const period = cleanString(monthlyDate.value) || getCurrentMonthIso();
      const [year, month] = period.split("-");
      payload = await requestApi(
        `/api/dashboard/monthly?sucursal=${encodeURIComponent(sucursal)}&year=${encodeURIComponent(
          year
        )}&month=${encodeURIComponent(Number(month))}`
      );
      dashboardScope.textContent =
        `Mes ${String(payload.scope?.month || month).padStart(2, "0")}/${payload.scope?.year || year}`;
      await refreshPreventaTargetStatus();

      if (payload.hasData === false) {
        state.currentPayload = null;
        state.currentErrorDetails = [];
        state.currentTopPickingDetails = [];
        state.currentTopControlledTrucks = [];
        state.currentDailyCamionesMenosMuestras = [];
        setNoDataState(
          "Sin datos en el mes seleccionado",
          `No hay registros para ${formatMonthDisplay(period)}.`
        );
        dashboardStatus.textContent = "No hay datos en el mes seleccionado.";
        persistDashboardSnapshot({
          hasData: false,
          noDataTitle: "Sin datos en el mes seleccionado",
          noDataMessage: `No hay registros para ${formatMonthDisplay(period)}.`,
          preventaTargetReady: state.preventaTargetReady,
          preventaTargetStatus: cleanString(preventaTargetStatus?.textContent),
          preventaTargetTone: "neutral",
          statusText: "No hay datos en el mes seleccionado.",
        });
        return;
      }

      clearNoDataState();
      state.currentPayload = payload;
      state.currentDailyCamionesMenosMuestras = [];
      state.currentErrorDetails = Array.isArray(payload.charts?.shared?.errorDetalles) ? payload.charts.shared.errorDetalles : [];
      state.currentTopPickingDetails = Array.isArray(payload.charts?.shared?.topPickingsDetalles) ? payload.charts.shared.topPickingsDetalles : [];
      renderCurrentMonthlyView();
      persistDashboardSnapshot({
        hasData: true,
        payload,
        preventaTargetReady: state.preventaTargetReady,
        preventaTargetStatus: cleanString(preventaTargetStatus?.textContent),
        preventaTargetTone: "neutral",
        statusText: "Informe mensual actualizado.",
      });
    }
    dashboardStatus.textContent = "Dashboard actualizado correctamente.";
  } catch (error) {
    if (!state.currentPayload && !state.dashboardHasData) {
      state.currentPayload = null;
      state.currentErrorDetails = [];
      state.currentTopPickingDetails = [];
      state.currentTopControlledTrucks = [];
      state.currentDailyCamionesMenosMuestras = [];
      setNoDataState("No se pudo cargar el informe", "Revisa la conexión o vuelve a intentarlo.");
    }
    dashboardStatus.textContent = error.message || "No se pudo cargar dashboard";
  } finally {
    refreshDashboardButton.disabled = false;
    refreshDashboardButton.textContent = "Actualizar";
    persistDashboardPrefs();
  }
}

function showBlocked(title, message) {
  dashboardMain.hidden = true;
  dashboardBlocked.hidden = false;
  blockedTitle.textContent = title;
  blockedMessage.textContent = message;
}

function setupSucursalOptions() {
  const sucursales = state.sucursales.length
    ? state.sucursales
    : (Array.isArray(window.APP_DATA?.sucursales) ? window.APP_DATA.sucursales : []);
  let allowed = state.context?.isAdmin
    ? sucursales
    : sucursales.filter((item) => item.codigo === state.context?.sucursal);

  if (!allowed.length && state.context?.sucursal) {
    allowed = [{
      codigo: state.context.sucursal,
      nombre: state.context.sucursalNombre || state.context.sucursal,
    }];
  }

  sucursalSelect.innerHTML = "";
  allowed.forEach((item) => {
    const option = document.createElement("option");
    option.value = item.codigo;
    option.textContent = `${item.codigo} · ${item.nombre}`;
    sucursalSelect.appendChild(option);
  });

  if (!state.context?.isAdmin) {
    sucursalSelect.value = state.context?.sucursal || allowed[0]?.codigo || "";
    sucursalSelect.disabled = true;
    if (dashboardSucursalWrap) {
      dashboardSucursalWrap.hidden = true;
    }
  } else if (!sucursalSelect.value && allowed[0]) {
    sucursalSelect.value = allowed[0].codigo;
    if (dashboardSucursalWrap) {
      dashboardSucursalWrap.hidden = false;
    }
  } else if (dashboardSucursalWrap) {
    dashboardSucursalWrap.hidden = false;
  }
  if (state.context?.isAdmin && state.selectedSucursal && Array.from(sucursalSelect.options).some((option) => option.value === state.selectedSucursal)) {
    sucursalSelect.value = state.selectedSucursal;
  }
  persistDashboardPrefs();
}

function detectBlockedDevice() {
  return window.matchMedia("(max-width: 1024px)").matches;
}

function openPreventaModal() {
  const sucursal = getCurrentSucursal();
  const fecha = getCurrentDailyDate();
  preventaModalScope.textContent = `Sucursal ${sucursal} · Fecha ${fecha}`;
  preventaModalStatus.textContent = "Cargando datos actuales...";
  preventaModal.hidden = false;
  syncDashboardModalBodyLock();

  requestApi(
    `/api/dashboard/preventa-target?sucursal=${encodeURIComponent(sucursal)}&fecha=${encodeURIComponent(fecha)}`
  )
    .then((result) => {
      if (!result.found) {
        targetCamionesInput.value = "";
        targetSegundosViajesInput.value = "";
        targetTicketsInput.value = "";
        preventaModalStatus.textContent = "Aún no hay programación para esta fecha.";
        state.preventaTargetReady = false;
        syncPreventaActionButton();
        syncCopyDashboardButtonState();
        return;
      }
      targetCamionesInput.value = String(result.target.camionesProgramados);
      targetSegundosViajesInput.value = String(result.target.segundosViajesProgramados || 0);
      targetTicketsInput.value = String(result.target.ticketsPreventa);
      preventaModalStatus.textContent = "Programación cargada. Puedes editar y guardar.";
      state.preventaTargetReady = true;
      syncPreventaActionButton();
      syncCopyDashboardButtonState();
    })
    .catch((error) => {
      preventaModalStatus.textContent = error.message || "No se pudo cargar la programación";
    });
}

function closePreventaModal() {
  preventaModal.hidden = true;
  syncDashboardModalBodyLock();
}

async function extractPreventaTargetFromBeta() {
  const sucursal = getCurrentSucursal();
  const fecha = getCurrentDailyDate();
  if (!extractPreventaTargetButton) {
    return;
  }

  extractPreventaTargetButton.disabled = true;
  savePreventaTargetButton.disabled = true;
  preventaModalStatus.textContent = "Extrayendo datos desde preventa...";

  try {
    const result = await requestApi(
      `/api/preventa-beta?sucursal=${encodeURIComponent(sucursal)}&fecha=${encodeURIComponent(fecha)}`
    );
    const extracted = extractTargetsFromPreventaAnalyses(result.analyses || {});

    if (!extracted.hasAnyData) {
      preventaModalStatus.textContent = "No hay preventa cargada para esta fecha. Puedes ingresar los datos manualmente.";
      return;
    }

    targetCamionesInput.value = String(extracted.camionesProgramados);
    targetSegundosViajesInput.value = String(extracted.segundosViajesProgramados);
    targetTicketsInput.value = String(extracted.ticketsPreventa);
    preventaModalStatus.textContent = `Datos extraídos: ${formatNumber(extracted.camionesProgramados)} primeros viajes locales · ${formatNumber(extracted.segundosViajesProgramados)} recargues locales · ${formatNumber(extracted.ticketsPreventa)} tickets totales.`;
  } catch (error) {
    preventaModalStatus.textContent = error.message || "No se pudo extraer la preventa.";
  } finally {
    extractPreventaTargetButton.disabled = false;
    savePreventaTargetButton.disabled = false;
  }
}

async function savePreventaTarget() {
  const sucursal = getCurrentSucursal();
  const fecha = getCurrentDailyDate();
  const camionesProgramados = Number.parseInt(targetCamionesInput.value, 10);
  const segundosViajesProgramados = Number.parseInt(targetSegundosViajesInput.value, 10);
  const ticketsPreventa = Number.parseInt(targetTicketsInput.value, 10);

  if (!Number.isInteger(camionesProgramados) || camionesProgramados < 0) {
    preventaModalStatus.textContent = "Ingresa primeros viajes programados válidos (0 o más).";
    targetCamionesInput.focus();
    return;
  }
  if (!Number.isInteger(segundosViajesProgramados) || segundosViajesProgramados < 0) {
    preventaModalStatus.textContent = "Ingresa segundos viajes programados válidos (0 o más).";
    targetSegundosViajesInput.focus();
    return;
  }
  if (!Number.isInteger(ticketsPreventa) || ticketsPreventa < 0) {
    preventaModalStatus.textContent = "Ingresa tickets preventa válidos (0 o más).";
    targetTicketsInput.focus();
    return;
  }

  savePreventaTargetButton.disabled = true;
  savePreventaTargetButton.textContent = "Guardando...";
  preventaModalStatus.textContent = "Guardando programación...";

  try {
    await requestApi("/api/dashboard/preventa-target", {
      method: "POST",
      body: JSON.stringify({
        sucursal,
        fecha,
        camionesProgramados,
        segundosViajesProgramados,
        ticketsPreventa,
      }),
    });

    preventaModalStatus.textContent = "Programación guardada correctamente.";
    state.preventaTargetReady = true;
    syncPreventaActionButton();
    syncCopyDashboardButtonState();
    await fetchDashboard();
  } catch (error) {
    preventaModalStatus.textContent = error.message || "No se pudo guardar la programación.";
  } finally {
    savePreventaTargetButton.disabled = false;
    savePreventaTargetButton.textContent = "Guardar programación";
  }
}

async function init() {
  const hasSession = hydrateStoredSession();
  if (!hasSession) {
    return;
  }

  loadDashboardPrefs();
  dailyDate.value = cleanString(dailyDate.value) || getTodayIso();
  monthlyDate.value = cleanString(monthlyDate.value) || getCurrentMonthIso();
  setDailyDate(dailyDate.value, { close: false, fetch: false });
  setMonthlyDate(monthlyDate.value, { close: false, fetch: false });
  setupDailyDatePicker();
  setupMonthlyDatePicker();
  syncSessionBadge();

  if (detectBlockedDevice()) {
    showBlocked(
      "Dashboard solo en PC",
      "Esta pantalla está bloqueada en tablet/móvil para mantener foco en ingreso de muestras."
    );
    return;
  }

  if (!DASHBOARD_ALLOWED_ROLES.has(state.context.rol)) {
    redirectToMenu();
    return;
  }

  dashboardBlocked.hidden = true;
  dashboardMain.hidden = false;
  setupSucursalOptions();
  setMode(state.mode);
  syncCopyDashboardButtonState();
  setStartupOverlayVisible(true, "Preparando dashboard...");

  dailyModeButton.addEventListener("click", () => {
    setMode("daily");
    fetchDashboard();
  });

  monthlyModeButton.addEventListener("click", () => {
    setMode("monthly");
    fetchDashboard();
  });

  monthlyViewToggle?.addEventListener("click", () => {
    state.monthlyView = state.monthlyView === "accumulated" ? "average" : "accumulated";
    syncMonthlyViewSwitch();
    persistDashboardPrefs();
    renderCurrentMonthlyView();
  });

  sucursalSelect.addEventListener("change", () => {
    state.selectedSucursal = cleanString(sucursalSelect.value).toUpperCase();
    persistDashboardPrefs();
    fetchDashboard();
  });
  refreshDashboardButton.addEventListener("click", fetchDashboard);
  copyDashboardImageButton?.addEventListener("click", copyDashboardImage);
  copyDashboardEmailButton?.addEventListener("click", copyDashboardEmailImage);

  managePreventaTargetButton?.addEventListener("click", openPreventaModal);
  preventaModalClose?.addEventListener("click", closePreventaModal);
  extractPreventaTargetButton?.addEventListener("click", extractPreventaTargetFromBeta);
  preventaModal?.addEventListener("click", (event) => {
    if (event.target.matches("[data-close-target]")) {
      closePreventaModal();
    }
  });
  partialSampleModalClose?.addEventListener("click", closePartialSampleModal);
  partialSampleModal?.addEventListener("click", (event) => {
    if (event.target.matches("[data-close-partial]")) {
      closePartialSampleModal();
    }
  });
  tiposErrorInfoButton?.addEventListener("click", openErrorDetailsModal);
  errorDetailsModalClose?.addEventListener("click", closeErrorDetailsModal);
  errorDetailsModal?.addEventListener("click", (event) => {
    if (event.target.matches("[data-close-error-details]")) {
      closeErrorDetailsModal();
    }
  });
  pickingDetailsModalClose?.addEventListener("click", closePickingDetailsModal);
  pickingDetailsModal?.addEventListener("click", (event) => {
    if (event.target.matches("[data-close-picking-details]")) {
      closePickingDetailsModal();
    }
  });
  topCamionesModalClose?.addEventListener("click", closeTopCamionesModal);
  topCamionesModal?.addEventListener("click", (event) => {
    if (event.target.matches("[data-close-top-camiones]")) {
      closeTopCamionesModal();
    }
  });
  camionesMasControladosButton?.addEventListener("click", openTopCamionesModal);
  topPickingsChart?.addEventListener("click", (event) => {
    const trigger = event.target.closest("[data-picking-detail]");
    if (!trigger) {
      return;
    }
    openPickingDetailsModal(trigger.dataset.pickingDetail);
  });
  topPickingsChart?.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") {
      return;
    }
    const trigger = event.target.closest("[data-picking-detail]");
    if (!trigger) {
      return;
    }
    event.preventDefault();
    openPickingDetailsModal(trigger.dataset.pickingDetail);
  });
  camionesControladosDiaChart?.addEventListener("click", (event) => {
    const trigger = event.target.closest("[data-partial-truck]");
    if (!trigger) {
      return;
    }
    openPartialSampleModal(trigger.dataset.partialTruck);
  });
  camionesControladosDiaChart?.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") {
      return;
    }
    const trigger = event.target.closest("[data-partial-truck]");
    if (!trigger) {
      return;
    }
    event.preventDefault();
    openPartialSampleModal(trigger.dataset.partialTruck);
  });
  savePreventaTargetButton?.addEventListener("click", savePreventaTarget);

  const validationPromise = validateAuthenticatedSession();
  await refreshSucursalesCatalog();
  const isSessionStillValid = await validationPromise;
  if (!isSessionStillValid) {
    finishDashboardStartup({ animateIntro: false });
    return;
  }
  setupSucursalOptions();
  const hydratedSnapshot = hydrateDashboardSnapshot();
  const initialFetchPromise = fetchDashboard();
  if (hydratedSnapshot) {
    await waitForNextPaint();
    finishDashboardStartup();
    await initialFetchPromise;
    return;
  }
  await initialFetchPromise;
  finishDashboardStartup();
}

init().catch(() => {
  finishDashboardStartup({ animateIntro: false });
  showBlocked("Error al iniciar dashboard", "No se pudo iniciar la vista del dashboard.");
});
