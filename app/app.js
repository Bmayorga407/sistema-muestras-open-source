const storageKey = "muestras-camiones-samples";
const uiPrefsKey = "muestras-camiones-ui-prefs";
const preventaSnapshotsKey = "muestras-preventa-snapshots-v1";
const navDraftKey = "muestras-nav-draft-v1";
const NAV_DRAFT_MAX_AGE_MS = 4 * 60 * 60 * 1000; // 4 horas
const errorCodeShortcutContextKey = "muestras-error-code-shortcut-context-v1";
const errorCodeShortcutResultKey = "muestras-error-code-shortcut-result-v1";
const errorCodeShortcutRestoreValue = "sample-error-picker";
const PREVENTA_SNAPSHOT_MAX_AGE_MS = 12 * 60 * 60 * 1000;
const PREVENTA_SNAPSHOT_LIMIT = 6;
const EDIT_WINDOW_HOURS = 5;
const SAMPLE_HISTORY_LIMIT = 5000;
const ROLE_LABELS = {
  expedicion: "Expedición",
  jefe: "Jefe sucursal",
  admin: "Admin",
};
const SAMPLE_ALLOWED_ROLES = new Set(["expedicion", "admin"]);
const state = {
  role: "expedicion",
  session: null,
  authToken: "",
  sucursales: [],
  dataSource: "local",
  records: [],
  editingId: null,
  draftIdempotencyKey: null,
  pendingErrors: [],
  isSubmitting: false,
  submitCooldownUntil: 0,
  camionesCatalogBySucursal: {},
  pickingsBySucursal: {},
  primerViajeDecisionKey: "",
  preventaLookupCache: {},
  preventaAutofillKey: "",
  preventaScopeData: null,
  selectedPreventaTripCode: "",
  selectedPreventaTripKind: "",
  selectedPreventaTruckType: "",
  missingPreventaNoticeKey: "",
  productsCatalogLoaded: false,
  expandedTruckKey: "",
  truckGroupFilter: "local",
  truckRevealTriggers: [],
  truckRevealFrame: 0,
  editingTruckPickerOpen: false,
  ingresoIntroPlayed: false,
  sampleReady: false,
  activeStep: 1,
};

const form = document.querySelector("#sampleForm");
const sucursalSelect = document.querySelector("#sucursal");
const sucursalWrap = document.querySelector("#sucursalWrap");
const sessionUserBadge = document.querySelector("#sessionUserBadge");
const dashboardDateButton = document.querySelector("#dashboardDateButton");
const dashboardDateLabel = document.querySelector("#dashboardDateLabel");
const dashboardDateInput = document.querySelector("#dashboardDate");
const dashboardDatePopover = document.querySelector("#dashboardDatePopover");
const preventaGateStatus = document.querySelector("#preventaGateStatus");
const startupOverlay = document.querySelector("#startupOverlay");
const startupOverlayLabel = document.querySelector("#startupOverlayLabel");
const calendarTitle = document.querySelector("#calendarTitle");
const calendarGrid = document.querySelector("#calendarGrid");
const prevMonthButton = document.querySelector("#prevMonthButton");
const nextMonthButton = document.querySelector("#nextMonthButton");
const todayButton = document.querySelector("#todayButton");
const closeCalendarButton = document.querySelector("#closeCalendarButton");
const turnoSelect = document.querySelector("#turno");
const turnoButtons = document.querySelectorAll("[data-turno-value]");
const tipoViajeField = document.querySelector("#tipoViajeField");
const tipoViajeSelect = document.querySelector("#tipoViaje");
const viajeButtons = document.querySelectorAll("[data-viaje-value]");
const stepperItems = document.querySelectorAll("#formStepper .step-item");
const camionSearchInput = document.querySelector("#camionSearchInput");
const truckFilterButtons = document.querySelectorAll("[data-truck-filter]");
const camionLocalSelect = document.querySelector("#camionLocal");
const camionCrossSelect = document.querySelector("#camionCross");
const camionLocalField = document.querySelector("#camionLocalField");
const camionCrossField = document.querySelector("#camionCrossField");
const camionDualGrid = document.querySelector(".camion-dual-grid");
const camionSelect = document.querySelector("#camion");
const localTruckGroup = document.querySelector("#localTruckGroup");
const localTruckCount = document.querySelector("#localTruckCount");
const localTruckList = document.querySelector("#localTruckList");
const crossTruckGroup = document.querySelector("#crossTruckGroup");
const crossTruckCount = document.querySelector("#crossTruckCount");
const crossTruckList = document.querySelector("#crossTruckList");
const truckListEmptyState = document.querySelector("#truckListEmptyState");
const selectedTripField = document.querySelector("#selectedTripField");
const selectedTripLabel = document.querySelector("#selectedTripLabel");
const preventaOriginField = document.querySelector("#preventaOriginField");
const preventaOriginLabel = document.querySelector("#preventaOriginLabel");
const loadsContainer = document.querySelector("#loadsContainer");
const loadsProgressFraction = document.querySelector("#loadsProgressFraction");
const loadsProgressFill = document.querySelector("#loadsProgressFill");
const addLoadButton = document.querySelector("#addLoadButton");
const tipoMuestraSelect = document.querySelector("#tipoMuestra");
const tipoMuestraInlinePill = document.querySelector("#tipoMuestraInlinePill");
const tipoMuestraDisplay = document.querySelector("#tipoMuestraDisplay");
const tipoMuestraInfoButton = document.querySelector("#tipoMuestraInfoButton");
const tipoMuestraReadonly = tipoMuestraDisplay?.closest(".readonly-pill");
const detectoErroresSelect = document.querySelector("#detectoErrores");
const errorButtons = document.querySelectorAll("[data-error-value]");
const recordsBody = document.querySelector("#recordsBody");
const recordsCount = document.querySelector("#recordsCount");
const saveStatus = document.querySelector("#saveStatus");
const saveSampleButton = document.querySelector("#saveSampleButton");
const statHoy = document.querySelector("#statHoy");
const statTarde = document.querySelector("#statTarde");
const statNoche = document.querySelector("#statNoche");
const errorsInline = document.querySelector("#errorsInline");
const manageErrorsButton = document.querySelector("#manageErrorsButton");
const errorsCountBadge = document.querySelector("#errorsCountBadge");
const floatingModal = document.querySelector("#floatingModal");
const floatingModalEyebrow = document.querySelector("#floatingModalEyebrow");
const floatingModalTitle = document.querySelector("#floatingModalTitle");
const floatingModalMessage = document.querySelector("#floatingModalMessage");
const floatingModalReasonField = document.querySelector("#floatingModalReasonField");
const floatingModalReasonInput = document.querySelector("#floatingModalReasonInput");
const floatingModalCancel = document.querySelector("#floatingModalCancel");
const floatingModalConfirm = document.querySelector("#floatingModalConfirm");
const floatingModalActions = floatingModal.querySelector(".floating-modal-actions");
const preventaTripModal = document.querySelector("#preventaTripModal");
const preventaTripModalMessage = document.querySelector("#preventaTripModalMessage");
const preventaTripOptions = document.querySelector("#preventaTripOptions");
const preventaTripModalCancel = document.querySelector("#preventaTripModalCancel");
const errorModal = document.querySelector("#errorModal");
const errorModalSubtitle = document.querySelector("#errorModalSubtitle");
const errorModalCloseButton = document.querySelector("#errorModalCloseButton");
// v2.0: referencias del modal de errores plano (reemplaza el stepper deslizante)
const errorLoadSelectEl = document.querySelector("#errorLoadSelectNew");
const errorPalletInputEl = document.querySelector("#errorPalletInputNew");
const errorCodeInput = document.querySelector("#errorCodeInput");
const errorCodeLookupButton = document.querySelector("#errorCodeLookupButton");
const errorBoxesInput = document.querySelector("#errorBoxesInput");
const errorTypeSelect = document.querySelector("#errorTypeSelect");
const errorTypeButtons = document.querySelectorAll("[data-error-type]");
const errorPickingSelect = document.querySelector("#errorPickingSelect");
const pickingModeButtons = document.querySelectorAll("[data-picking-mode]");
const pickingLettersWrap = document.querySelector("#pickingLettersWrap");
const pickingLetters = document.querySelector("#pickingLetters");
const pickingNamesGrid = document.querySelector("#pickingNamesGrid");
const errorWizardNext = document.querySelector("#errorWizardNext");
const errorWizardBack = document.querySelector("#errorWizardBack");
const errorWizardStatus = document.querySelector("#errorWizardStatus");
const errorModalStatus = document.querySelector("#errorModalStatus");
const errorDescription = document.querySelector("#errorDescription");
const errorUnitValue = document.querySelector("#errorUnitValue");
const errorTotalValue = document.querySelector("#errorTotalValue");
const addErrorButton = document.querySelector("#addErrorButton");
let suppressResetHandler = false;
let calendarCursor = null;
let modalResolver = null;
let preventaTripResolver = null;
let bodyScrollLockY = 0;
const errorModalState = {
  loads: [],
  selectedLoadIndex: null,
  selectedPallet: null,
  pickingFilterMode: "",
  pickingLetter: "",
  editId: null,
};
const PICKING_ALPHABET = [
  "A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M",
  "N", "Ñ", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z",
];
const productIndex = new Map();
const customSelectMap = new WeakMap();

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

function isHistoricalMonthLocked(fechaPreventa = "") {
  const role = window.MUESTRAS_SESSION?.normalizeRoleCode?.(state.session?.rol || state.role || "expedicion") || "expedicion";
  if (role === "admin") {
    return false;
  }
  return cleanString(fechaPreventa) < getCurrentMonthStartIso();
}

function getHistoricalLockMessage(fechaPreventa = "") {
  return `El mes de ${formatDisplayDate(fechaPreventa)} ya está cerrado. Solo un admin puede modificar registros de meses anteriores.`;
}

function loadRecordsLocal() {
  const raw = localStorage.getItem(storageKey);
  const parsed = raw ? JSON.parse(raw) : [];
  state.records = parsed.map(normalizeRecord);
}

function saveRecordsLocal() {
  localStorage.setItem(storageKey, JSON.stringify(state.records));
}

function canUseRemoteApi() {
  return window.location.protocol !== "file:";
}

function randomHex(size) {
  const chars = "0123456789abcdef";
  let output = "";
  for (let index = 0; index < size; index += 1) {
    output += chars[Math.floor(Math.random() * chars.length)];
  }
  return output;
}

function createIdempotencyKey() {
  if (window.crypto?.randomUUID) {
    return window.crypto.randomUUID();
  }
  const variant = (8 + Math.floor(Math.random() * 4)).toString(16);
  return `${randomHex(8)}-${randomHex(4)}-4${randomHex(3)}-${variant}${randomHex(3)}-${randomHex(12)}`;
}

function getRoleLabel(role) {
  const key = window.MUESTRAS_SESSION?.normalizeRoleCode?.(role) || String(role || "").trim().toLowerCase();
  return ROLE_LABELS[key] || key;
}

function buildApiContextHeaders() {
  const role = window.MUESTRAS_SESSION?.normalizeRoleCode?.(state.session?.rol || state.role || "expedicion") || "expedicion";
  const sessionSucursal = String(state.session?.sucursal || "").trim().toUpperCase();
  const selectedSucursal = String(sucursalSelect?.value || "").trim().toUpperCase();
  const effectiveSucursal = state.session?.isAdmin
    ? (selectedSucursal || sessionSucursal || "")
    : (sessionSucursal || selectedSucursal || "CE00");

  return {
    "x-app-role": role,
    "x-app-sucursal": effectiveSucursal,
    ...(state.authToken ? { Authorization: `Bearer ${state.authToken}` } : {}),
  };
}

async function requestApi(path, options = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);
  let response;
  try {
    response = await fetch(path, {
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...buildApiContextHeaders(),
        ...(options.headers || {}),
      },
      ...options,
    });
  } catch (fetchError) {
    if (fetchError.name === "AbortError") {
      throw new Error("La solicitud tardó demasiado. Revisa tu conexión e intenta de nuevo.");
    }
    throw fetchError;
  } finally {
    clearTimeout(timeoutId);
  }
  let payload = {};
  try {
    payload = await response.json();
  } catch {
    payload = {};
  }
  if (!response.ok) {
    const reason = payload?.detail || payload?.error || "Error de API";
    throw new Error(reason);
  }
  return payload;
}

function buildPreventaScopeKey({ sucursal, fechaPreventa } = {}) {
  return [
    cleanString(sucursal).toUpperCase(),
    cleanString(fechaPreventa),
  ].join("|");
}

function buildPreventaAutofillKey({ sucursal, fechaPreventa, camion, viajeTipo } = {}) {
  return [
    cleanString(sucursal).toUpperCase(),
    cleanString(fechaPreventa),
    cleanString(camion),
    cleanString(viajeTipo),
  ].join("|");
}

async function getPreventaAnalysesForScope({ sucursal, fechaPreventa } = {}) {
  const scopeKey = buildPreventaScopeKey({ sucursal, fechaPreventa });
  if (!cleanString(scopeKey).replaceAll("|", "")) {
    return {};
  }
  if (state.preventaLookupCache[scopeKey]) {
    return state.preventaLookupCache[scopeKey];
  }

  const params = new URLSearchParams({
    sucursal: cleanString(sucursal).toUpperCase(),
    fecha: cleanString(fechaPreventa),
  });
  const payload = await requestApi(`/api/preventa-beta?${params.toString()}`, { method: "GET" });
  const analyses = payload?.analyses && typeof payload.analyses === "object" ? payload.analyses : {};
  state.preventaLookupCache[scopeKey] = analyses;
  return analyses;
}

function getFlattenedPreventaRecords(analyses = {}) {
  return Object.values(analyses)
    .flatMap((analysis) => (Array.isArray(analysis?.records) ? analysis.records : []))
    .filter((record) => record && typeof record === "object");
}

function buildLoadsFromPreventaRecords(records = [], viajeTipo = "Primer") {
  const expectedTripKind = viajeTipo === "Segundo" ? "reload" : "first";
  return records
    .filter((record) => cleanString(record?.tripKind) === expectedTripKind)
    .sort((left, right) => String(left.carga || "").localeCompare(String(right.carga || ""), "es", { numeric: true }))
    .map((record) => ({
      numeroCarga: cleanString(record.carga),
      ticketsCarga: String(Number(record.tickets) || 0),
      checkedTickets: [],
    }))
    .filter((load) => load.numeroCarga && Number.parseInt(load.ticketsCarga, 10) > 0);
}

function buildLoadsFromSpecificPreventaTrip(records = []) {
  return records
    .sort((left, right) => String(left.carga || "").localeCompare(String(right.carga || ""), "es", { numeric: true }))
    .map((record) => ({
      numeroCarga: cleanString(record.carga),
      ticketsCarga: String(Number(record.tickets) || 0),
      checkedTickets: [],
    }))
    .filter((load) => load.numeroCarga && Number.parseInt(load.ticketsCarga, 10) > 0);
}

function summarizeReloadTrips(records = []) {
  const grouped = new Map();
  records
    .filter((record) => cleanString(record?.tripKind) === "reload" && cleanString(record?.camViaje))
    .forEach((record) => {
      const camViaje = cleanString(record.camViaje).toUpperCase();
      const current = grouped.get(camViaje) || {
        camViaje,
        loadsCount: 0,
        ticketsTotal: 0,
        boxesTotal: 0,
        label: "Recargue",
      };
      current.loadsCount += 1;
      current.ticketsTotal += Number(record?.tickets) || 0;
      current.boxesTotal += Number(record?.cajas) || 0;
      grouped.set(camViaje, current);
    });

  return Array.from(grouped.values())
    .sort((left, right) => left.camViaje.localeCompare(right.camViaje, "es", { numeric: true }));
}

function buildPreventaTruckScope(records = [], truckType = "normal") {
  const trucks = new Map();

  records.forEach((record) => {
    const camion = cleanString(record?.camionBase);
    const camViaje = cleanString(record?.camViaje).toUpperCase();
    if (!camion || !camViaje) {
      return;
    }

    const currentTruck = trucks.get(camion) || {
      camion,
      truckType,
      tripsMap: new Map(),
    };

    const trip = currentTruck.tripsMap.get(camViaje) || {
      camViaje,
      tripKind: cleanString(record?.tripKind) === "reload" ? "reload" : "first",
      truckType,
      loadsCount: 0,
      ticketsTotal: 0,
      boxesTotal: 0,
    };

    trip.loadsCount += 1;
    trip.ticketsTotal += Number(record?.tickets) || 0;
    trip.boxesTotal += Number(record?.cajas) || 0;
    currentTruck.tripsMap.set(camViaje, trip);
    trucks.set(camion, currentTruck);
  });

  return Array.from(trucks.values())
    .map((truck) => ({
      camion: truck.camion,
      truckType: truck.truckType,
      trips: Array.from(truck.tripsMap.values())
        .sort((left, right) => left.camViaje.localeCompare(right.camViaje, "es", { numeric: true })),
    }))
    .sort((left, right) => {
      const leftNum = Number(left.camion);
      const rightNum = Number(right.camion);
      const bothNumeric = Number.isFinite(leftNum) && Number.isFinite(rightNum);
      if (bothNumeric) {
        return leftNum - rightNum;
      }
      return String(left.camion).localeCompare(String(right.camion), "es");
    });
}

function buildEmptyPreventaScopeData() {
  return {
    hasPreventa: false,
    analyses: {},
    localTrucks: [],
    crossTrucks: [],
  };
}

function buildPreventaScopeData(analyses = {}) {
  const localRecords = Object.entries(analyses)
    .filter(([sourceKey]) => sourceKey !== "crossdocking")
    .flatMap(([, analysis]) => (Array.isArray(analysis?.records) ? analysis.records : []));
  const crossRecords = Array.isArray(analyses?.crossdocking?.records) ? analyses.crossdocking.records : [];

  return {
    hasPreventa: localRecords.length > 0 || crossRecords.length > 0,
    analyses,
    localTrucks: buildPreventaTruckScope(localRecords, "normal"),
    crossTrucks: buildPreventaTruckScope(crossRecords, "cross_docking"),
  };
}

function getCurrentRecordedTruckSet({ excludeEditing = true } = {}) {
  const sucursal = cleanString(sucursalSelect.value).toUpperCase();
  const fechaPreventa = cleanString(dashboardDateInput.value);
  const currentEditingId = excludeEditing ? cleanString(state.editingId) : "";
  return new Set(
    state.records
      .filter((record) => !currentEditingId || cleanString(record?.id) !== currentEditingId)
      .filter((record) => cleanString(record?.sucursal).toUpperCase() === sucursal)
      .filter((record) => cleanString(record?.fechaPreventa) === fechaPreventa)
      .map((record) => cleanString(record?.camion))
      .filter(Boolean)
  );
}

// Retorna un Map: camion => { tripCodes:Set, tripTypes:Set }
// Si se pasa truckType, solo cuenta registros del mismo tipoCamion (normal vs cross_docking).
function getCurrentRecordedTripMap({ excludeEditing = true, truckType = null } = {}) {
  const sucursal = cleanString(sucursalSelect.value).toUpperCase();
  const fechaPreventa = cleanString(dashboardDateInput.value);
  const currentEditingId = excludeEditing ? cleanString(state.editingId) : "";
  const targetTipo = truckType === "cross_docking"
    ? "cross_docking"
    : truckType === "normal"
      ? "normal"
      : null;
  const map = new Map();
  state.records
    .filter((record) => !currentEditingId || cleanString(record?.id) !== currentEditingId)
    .filter((record) => cleanString(record?.sucursal).toUpperCase() === sucursal)
    .filter((record) => cleanString(record?.fechaPreventa) === fechaPreventa)
    .filter((record) => cleanString(record?.camion))
    .filter((record) => {
      if (!targetTipo) return true;
      const recordTipo = cleanString(record?.camionTipo).toLowerCase() === "cross_docking" ? "cross_docking" : "normal";
      return recordTipo === targetTipo;
    })
    .forEach((record) => {
      const camion = cleanString(record.camion);
      const viajeTipo = record.viajeTipo === "Segundo" ? "Segundo" : "Primer";
      const viajeCodigo = cleanString(record.viajeCodigo).toUpperCase();
      const existing = map.get(camion) || {
        tripCodes: new Set(),
        tripTypes: new Set(),
      };
      existing.tripTypes.add(viajeTipo);
      if (viajeCodigo) {
        existing.tripCodes.add(viajeCodigo);
      }
      map.set(camion, existing);
    });
  return map;
}

function getRecordedByLabel(record) {
  const label = cleanString(record?.createdByUsername || record?.createdBy || record?.createdByName);
  return label || "otro usuario";
}

function getDaysBetweenIso(fromIso = "", toIso = "") {
  if (!fromIso || !toIso) return null;
  const [fy, fm, fd] = fromIso.split("-").map(Number);
  const [ty, tm, td] = toIso.split("-").map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return null;
  const cursor = new Date(fy, fm - 1, fd + 1);
  const end = new Date(ty, tm - 1, td);
  let days = 0;
  while (cursor <= end) {
    if (cursor.getDay() !== 0) {
      days += 1;
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

function getTruckLastSampleInfo(camion = "") {
  const targetCamion = cleanString(camion);
  const targetSucursal = cleanString(sucursalSelect.value).toUpperCase();
  const selectedDate = cleanString(dashboardDateInput.value);
  if (!targetCamion || !targetSucursal || !selectedDate) {
    return { label: "Sin fecha", tone: "neutral" };
  }

  const dates = state.records
    .filter((record) => cleanString(record?.sucursal).toUpperCase() === targetSucursal)
    .filter((record) => cleanString(record?.camion) === targetCamion)
    .map((record) => cleanString(record?.fechaPreventa))
    .filter(Boolean)
    .sort();

  const sameDay = dates.includes(selectedDate);
  if (sameDay) {
    return { label: "Muestra en esta preventa", tone: "fresh" };
  }

  const lastBefore = dates.filter((date) => date < selectedDate).at(-1);
  if (!lastBefore) {
    return { label: "Sin historial", tone: "stale" };
  }

  const days = getDaysBetweenIso(lastBefore, selectedDate);
  if (!Number.isFinite(days)) {
    return { label: "Sin historial", tone: "stale" };
  }
  if (days === 1) {
    return { label: "1 día sin muestra", tone: "fresh" };
  }
  return {
    label: `${days} días sin muestra`,
    tone: days >= 7 ? "stale" : days >= 3 ? "watch" : "fresh",
  };
}

function findExistingRecordForTrip({
  sucursal = "",
  fechaPreventa = "",
  camion = "",
  tripCode = "",
  tripType = "Primer",
  truck = null,
  editingId = "",
  truckType = "",
} = {}) {
  const targetSucursal = cleanString(sucursal).toUpperCase();
  const targetFecha = cleanString(fechaPreventa);
  const targetCamion = cleanString(camion);
  const targetTripCode = cleanString(tripCode).toUpperCase();
  const targetTripType = cleanString(tripType) === "Segundo" ? "Segundo" : "Primer";
  const currentEditingId = cleanString(editingId);
  const requestedTruckType = cleanString(truckType).toLowerCase() || cleanString(truck?.truckType).toLowerCase();
  const targetTruckType = requestedTruckType === "cross_docking"
    ? "cross_docking"
    : requestedTruckType === "normal"
      ? "normal"
      : null;

  if (!targetSucursal || !targetFecha || !targetCamion) {
    return null;
  }

  const candidates = state.records.filter((record) => {
    if (cleanString(record?.id) === currentEditingId) {
      return false;
    }
    if (cleanString(record?.sucursal).toUpperCase() !== targetSucursal
      || cleanString(record?.fechaPreventa) !== targetFecha
      || cleanString(record?.camion) !== targetCamion) {
      return false;
    }
    if (targetTruckType) {
      const recordTipo = cleanString(record?.camionTipo).toLowerCase() === "cross_docking" ? "cross_docking" : "normal";
      if (recordTipo !== targetTruckType) {
        return false;
      }
    }
    return true;
  });

  if (!candidates.length) {
    return null;
  }

  if (targetTripCode) {
    const exactMatch = candidates.find((record) => cleanString(record?.viajeCodigo).toUpperCase() === targetTripCode);
    if (exactMatch) {
      return exactMatch;
    }
  }

  const exactCodedCandidates = candidates.filter((record) => cleanString(record?.viajeCodigo));
  if (exactCodedCandidates.length) {
    return null;
  }

  const fallbackCandidates = candidates.filter((record) => cleanString(record?.viajeTipo) === targetTripType);
  if (!fallbackCandidates.length) {
    return null;
  }

  if (targetTripType === "Primer") {
    return fallbackCandidates[0];
  }

  const reloadTrips = Array.isArray(truck?.trips)
    ? truck.trips.filter((trip) => cleanString(trip?.tripKind) === "reload")
    : [];
  return reloadTrips.length <= 1 ? fallbackCandidates[0] : null;
}

async function warnRecordedTripSelection({
  camion = "",
  tripCode = "",
  tripType = "Primer",
  existingRecord = null,
} = {}) {
  const recordedBy = getRecordedByLabel(existingRecord);
  const tripLabel = cleanString(tripCode).toUpperCase() || cleanString(tripType) || "viaje";
  saveStatus.textContent = `El viaje ${tripLabel} del camión ${camion} ya fue revisado por ${recordedBy}.`;
  await openFloatingModal({
    eyebrow: "Camión ya revisado",
    title: "Ese viaje ya tiene muestra",
    messageHtml: `
      <p>El camión <strong>${escapeHtml(camion)}</strong> ya tiene una muestra registrada para el viaje <strong>${escapeHtml(tripLabel)}</strong>.</p>
      <p>La realizó <strong>${escapeHtml(recordedBy)}</strong>. Elige otro camión o un viaje pendiente.</p>
    `,
    confirmText: "Entendido",
    showCancel: false,
  });
}

function findTruckInPreventaScope(camion = "", truckType = "") {
  const scope = state.preventaScopeData || buildEmptyPreventaScopeData();
  const groups = truckType === "cross_docking"
    ? scope.crossTrucks
    : truckType === "normal"
      ? scope.localTrucks
      : [...scope.localTrucks, ...scope.crossTrucks];
  return groups.find((item) => cleanString(item?.camion) === cleanString(camion)) || null;
}

async function detectDataSource() {
  if (!canUseRemoteApi()) {
    state.dataSource = "local";
    return;
  }

  try {
    const result = await requestApi("/api/auth/me", { method: "GET" });
    state.dataSource = result?.ok ? "remote" : "local";
  } catch {
    state.dataSource = "local";
  }
}

async function loadRecordsRemote() {
  const sucursal = sucursalSelect.value || "CE00";
  const result = await requestApi(`/api/samples?sucursal=${encodeURIComponent(sucursal)}&limit=${SAMPLE_HISTORY_LIMIT}`, { method: "GET" });
  const list = Array.isArray(result?.records) ? result.records : [];
  state.records = list.map(normalizeRecord);
}

async function refreshRecords({ silent = false } = {}) {
  if (state.dataSource === "remote") {
    try {
      await loadRecordsRemote();
      return;
    } catch (error) {
      state.dataSource = "local";
      if (!silent) {
        saveStatus.textContent = "No pudimos leer PostgreSQL, seguimos en modo local";
      }
    }
  }

  loadRecordsLocal();
}

async function upsertRecord(record) {
  if (state.dataSource !== "remote") {
    const safeRecord = {
      ...record,
      idempotencyKey: record.idempotencyKey || createIdempotencyKey(),
    };
    if (state.editingId) {
      state.records = state.records.map((item) => (item.id === state.editingId ? { ...item, ...safeRecord } : item));
    } else {
      state.records.push(safeRecord);
    }
    saveRecordsLocal();
    return safeRecord;
  }

  const result = await requestApi("/api/samples", {
    method: "POST",
    body: JSON.stringify({
      record,
      isEditing: Boolean(state.editingId),
    }),
  });
  return normalizeRecord(result?.record || record);
}

async function deleteRecord(recordId, sucursalCode) {
  if (state.dataSource !== "remote") {
    state.records = state.records.filter((item) => item.id !== recordId);
    saveRecordsLocal();
    return;
  }

  await requestApi("/api/samples", {
    method: "DELETE",
    body: JSON.stringify({
      id: recordId,
      sucursal: sucursalCode,
    }),
  });
}

function formatCurrency(value) {
  return new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

function normalizeCode(value) {
  const raw = String(value || "").trim().replace(",", ".");
  if (!raw) {
    return "";
  }
  const maybeNumeric = Number(raw);
  if (Number.isFinite(maybeNumeric)) {
    if (Number.isInteger(maybeNumeric)) {
      return String(maybeNumeric);
    }
    return String(maybeNumeric);
  }
  return raw.toUpperCase();
}

function setupProductIndex() {
  productIndex.clear();
  const source = Array.isArray(window.APP_PRODUCTOS) ? window.APP_PRODUCTOS : [];
  source.forEach((product) => {
    const normalizedCodigo = normalizeCode(product.codigo);
    const normalizedOriginal = normalizeCode(product.codigoOriginal);
    const normalizedProduct = {
      codigo: normalizedCodigo || normalizedOriginal,
      descripcion: product.descripcion || "Sin descripción",
      valorCaja: Number(product.valorCaja) || 0,
      precio: Number(product.precio) || 0,
      unidadVenta: product.unidadVenta || "",
      familia: product.familia || "",
    };
    if (normalizedCodigo) {
      productIndex.set(normalizedCodigo, normalizedProduct);
    }
    if (normalizedOriginal) {
      productIndex.set(normalizedOriginal, normalizedProduct);
    }
  });
}

async function loadProductsCatalog() {
  setupProductIndex();
  if (!canUseRemoteApi() || !state.authToken) {
    return;
  }

  try {
    const payload = await requestApi("/api/samples?view=products-catalog", { method: "GET" });
    const remoteProducts = Array.isArray(payload?.products) ? payload.products : [];
    if (!remoteProducts.length) {
      state.productsCatalogLoaded = true;
      return;
    }

    window.APP_PRODUCTOS = remoteProducts.map((product) => ({
      codigo: product.codigo,
      codigoOriginal: product.codigo,
      descripcion: product.descripcion || "Sin descripción",
      valorCaja: Number(product.valorCaja) || 0,
      precio: Number(product.precio) || 0,
      unidadVenta: product.unidadVenta || "",
      familia: product.familia || "",
    }));
    setupProductIndex();
    state.productsCatalogLoaded = true;
  } catch (error) {
    console.warn("No se pudo actualizar catálogo de productos desde BD", error);
  }
}

function findProductByCode(code) {
  return productIndex.get(normalizeCode(code)) || null;
}

function normalizeErrorItem(item) {
  const cantidadCajas = parseErrorStoredQuantity(item.cantidadCajas);
  const valorCaja = Number(item.valorCaja) || 0;
  return {
    id: item.id || `E-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
    camion: item.camion || "",
    cargaIndex: Number(item.cargaIndex) || 0,
    cargaControlada: item.cargaControlada || "",
    pallet: Number(item.pallet) || 0,
    codigo: normalizeCode(item.codigo),
    descripcion: item.descripcion || "Sin descripción",
    cantidadCajas,
    cantidadCajasEnteras: Number(item.cantidadCajasEnteras || 0),
    cantidadUnidadesSueltas: Number(item.cantidadUnidadesSueltas || 0),
    unidadesPorCaja: Number(item.unidadesPorCaja || 0),
    valorCaja,
    valorError: Number(item.valorError) || valorCaja * cantidadCajas,
    tipoError: item.tipoError || "",
    picking: item.picking || "",
  };
}

function readSessionJson(key) {
  try {
    const raw = window.sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeSessionJson(key, value) {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function removeSessionJson(key) {
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // noop
  }
}

function parseTicketCount(value) {
  const parsed = Number.parseInt(String(value), 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 0;
}

function parseErrorStoredQuantity(value) {
  const parsed = Number(String(value || "").replace(",", "."));
  return Number.isFinite(parsed) && parsed > 0 ? Number(parsed.toFixed(3)) : 0;
}

function parseUnitsPerBox(value) {
  const raw = cleanString(value).replace(",", ".");
  const direct = Number(raw);
  if (Number.isFinite(direct) && direct > 0) {
    return Math.max(1, Math.floor(direct));
  }
  const match = raw.match(/\d+/);
  const parsed = match ? Number(match[0]) : 0;
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 0;
}

function parseErrorQuantity(value, product) {
  const raw = cleanString(value);
  if (!raw) {
    return { valid: false, reason: "Ingresa una cantidad de cajas válida" };
  }
  if (!/^\d+(?:[,.]\d+)?$/.test(raw)) {
    return { valid: false, reason: "Usa formato cajas,unidades. Ej: 1,2" };
  }

  const [, wholePart = "0", unitPart = ""] = raw.match(/^(\d+)(?:[,.](\d+))?$/) || [];
  const baseBoxes = Number.parseInt(wholePart, 10) || 0;
  const looseUnits = unitPart ? Number.parseInt(unitPart, 10) : 0;
  const unitsPerBox = parseUnitsPerBox(product?.unidadVenta);
  if (looseUnits > 0 && !unitsPerBox) {
    return { valid: false, reason: "Este código no tiene unidad de venta cargada" };
  }

  const extraBoxes = unitsPerBox ? Math.floor(looseUnits / unitsPerBox) : 0;
  const remainingUnits = unitsPerBox ? looseUnits % unitsPerBox : 0;
  const boxes = baseBoxes + extraBoxes;
  const equivalentBoxes = boxes + (unitsPerBox ? remainingUnits / unitsPerBox : 0);
  if (equivalentBoxes <= 0) {
    return { valid: false, reason: "Ingresa al menos una caja o una unidad" };
  }

  const notationQuantity = Number(`${boxes}.${remainingUnits}`);
  const errorValue = Number((Number(product?.valorCaja || 0) * equivalentBoxes).toFixed(2));
  return {
    valid: true,
    boxes,
    looseUnits: remainingUnits,
    unitsPerBox,
    equivalentBoxes,
    notationQuantity: Number.isFinite(notationQuantity) ? notationQuantity : boxes,
    value: errorValue,
    label: formatErrorQuantityLabel(boxes, remainingUnits),
  };
}

function formatErrorQuantityLabel(boxes, looseUnits) {
  const parts = [];
  if (boxes > 0) {
    parts.push(`${boxes} ${boxes === 1 ? "caja" : "cajas"}`);
  }
  if (looseUnits > 0) {
    parts.push(`${looseUnits} ${looseUnits === 1 ? "unidad" : "unidades"}`);
  }
  return parts.join(" + ") || "0 cajas";
}

function getErrorQuantityText(item) {
  const boxes = Number(item?.cantidadCajasEnteras || 0);
  const units = Number(item?.cantidadUnidadesSueltas || 0);
  if (boxes > 0 || units > 0) {
    return formatErrorQuantityLabel(boxes, units);
  }
  return `${Number(item?.cantidadCajas || 0)} caj.`;
}

function getErrorQuantityInputValue(item) {
  const boxes = Number(item?.cantidadCajasEnteras || 0);
  const units = Number(item?.cantidadUnidadesSueltas || 0);
  if (boxes > 0 || units > 0) {
    return units > 0 ? `${boxes},${units}` : String(boxes);
  }
  return cleanString(item?.cantidadCajas);
}

function normalizeCheckedTickets(checkedTickets, maxTicket) {
  const rawList = Array.isArray(checkedTickets) ? checkedTickets : String(checkedTickets || "").split(",");
  const unique = new Set(
    rawList
      .map((ticket) => Number(ticket))
      .filter((ticket) => Number.isInteger(ticket) && ticket >= 1 && ticket <= maxTicket)
  );
  return Array.from(unique).sort((left, right) => left - right);
}

function getLoadProgress(load) {
  const totalTickets = parseTicketCount(load.ticketsCarga);
  const checkedTickets = normalizeCheckedTickets(load.checkedTickets, totalTickets);
  const checkedCount = checkedTickets.length;
  return {
    totalTickets,
    checkedTickets,
    checkedCount,
    isComplete: totalTickets > 0 && checkedCount === totalTickets,
  };
}

function normalizeRecord(record) {
  const normalizedLoads = Array.isArray(record.loads)
    ? record.loads.map((load) => {
        const totalTickets = parseTicketCount(load.ticketsCarga);
        const fallbackCheckedTickets =
          record.tipoMuestra === "Total"
            ? Array.from({ length: totalTickets }, (_, index) => index + 1)
            : [];
        return {
          numeroCarga: load.numeroCarga || "",
          ticketsCarga: load.ticketsCarga || "",
          checkedTickets: normalizeCheckedTickets(load.checkedTickets ?? fallbackCheckedTickets, totalTickets),
        };
      })
    : [];
  const normalizedErrors = Array.isArray(record.errores)
    ? record.errores.map(normalizeErrorItem)
    : [];

  return {
    ...record,
    viajeTipo: record.viajeTipo === "Segundo" ? "Segundo" : "Primer",
    viajeCodigo: cleanString(record.viajeCodigo).toUpperCase(),
    loads: normalizedLoads,
    totalTickets: Number(record.totalTickets ?? getTotalTickets(normalizedLoads)),
    errores: normalizedErrors,
    detectoErrores: normalizedErrors.length > 0 ? "SI" : (record.detectoErrores || "NO"),
  };
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function hasSelectOption(select, value) {
  const normalizedValue = cleanString(value);
  if (!select || !normalizedValue) {
    return false;
  }
  return Array.from(select.options).some((option) => option.value === normalizedValue);
}

function fillSelect(select, options, mapper = (item) => ({ value: item, label: item }), { sort = false } = {}) {
  select.innerHTML = "";
  const list = sort
    ? options.slice().sort((left, right) => {
        const leftNum = Number(left);
        const rightNum = Number(right);
        const bothNumeric = Number.isFinite(leftNum) && Number.isFinite(rightNum);
        if (bothNumeric) {
          return leftNum - rightNum;
        }
        return String(left).localeCompare(String(right), "es");
      })
    : options;
  list.forEach((option) => {
    const normalized = mapper(option);
    const element = document.createElement("option");
    element.value = normalized.value;
    element.textContent = normalized.label;
    if (normalized.disabled) {
      element.disabled = true;
    }
    if (normalized.className) {
      element.className = normalized.className;
    }
    if (normalized.dataset && typeof normalized.dataset === "object") {
      Object.entries(normalized.dataset).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== "") {
          element.dataset[key] = String(value);
        }
      });
    }
    select.appendChild(element);
  });
}

function resolveSessionContext() {
  const rawSession = window.APP_DATA?.sesionActual || {};
  const role = window.MUESTRAS_SESSION?.normalizeRoleCode?.(rawSession.rol || state.role || "expedicion") || "expedicion";
  const sucursal = String(rawSession.sucursal || "").trim().toUpperCase();
  const isAdmin = role === "admin";
  return {
    rol: role,
    sucursal: isAdmin ? "" : (sucursal || "CE00"),
    isAdmin,
  };
}

function redirectToLogin() {
  const next = encodeURIComponent(`${window.location.pathname}${window.location.search}`);
  window.location.replace(`/login?next=${next}`);
}

function redirectToMenu() {
  window.location.replace("/menu");
}

async function ensureAuthenticatedSession() {
  if (!canUseRemoteApi()) {
    state.session = resolveSessionContext();
    state.role = state.session.rol;
    return true;
  }

  const savedSession = window.MUESTRAS_SESSION?.loadSession?.();
  if (!savedSession?.token) {
    redirectToLogin();
    return false;
  }

  state.authToken = savedSession.token;
  try {
    const result = await requestApi("/api/auth/me", { method: "GET" });
    const normalized = window.MUESTRAS_SESSION?.normalizeSession
      ? window.MUESTRAS_SESSION.normalizeSession(result?.session || {})
      : {
          rol: window.MUESTRAS_SESSION?.normalizeRoleCode?.(result?.session?.rol || "expedicion") || "expedicion",
          sucursal: String(result?.session?.sucursal || "").toUpperCase(),
          isAdmin: (window.MUESTRAS_SESSION?.normalizeRoleCode?.(result?.session?.rol || "") || "") === "admin",
          nombre: String(result?.session?.nombre || ""),
          userId: Number(result?.session?.userId) || null,
          sucursalNombre: String(result?.session?.sucursalNombre || ""),
        };
    state.session = normalized;
    state.role = normalized.rol;
    if (normalized.mustChangePassword && !normalized.isAdmin) {
      redirectToMenu();
      return false;
    }
    if (window.MUESTRAS_SESSION?.saveSession) {
      window.MUESTRAS_SESSION.saveSession({
        token: state.authToken,
        session: normalized,
      });
    }
    window.APP_DATA.sesionActual = {
      rol: normalized.rol,
      sucursal: normalized.sucursal,
    };
    return true;
  } catch {
    window.MUESTRAS_SESSION?.clearSession?.();
    redirectToLogin();
    return false;
  }
}

function syncSessionBadge() {
  if (!sessionUserBadge) {
    return;
  }
  const session = state.session;
  if (!session) {
    sessionUserBadge.hidden = true;
    return;
  }
  sessionUserBadge.textContent = getRoleLabel(session.rol);
  sessionUserBadge.hidden = false;
}

function getAllowedSucursales() {
  const sucursales = state.sucursales.length
    ? state.sucursales
    : (Array.isArray(window.APP_DATA?.sucursales) ? window.APP_DATA.sucursales : []);
  if (state.session?.isAdmin) {
    return sucursales;
  }
  const matched = sucursales.find((item) => item.codigo === state.session?.sucursal);
  return matched ? [matched] : sucursales.slice(0, 1);
}

async function refreshSucursalesCatalog() {
  try {
    const payload = await requestApi("/api/sucursales", { method: "GET" });
    const sucursales = Array.isArray(payload?.sucursales) ? payload.sucursales : [];
    state.sucursales = sucursales.map((item) => ({
      codigo: cleanString(item.codigo).toUpperCase(),
      nombre: cleanString(item.nombre),
      ciudad: cleanString(item.ciudad),
      region: cleanString(item.region),
    })).filter((item) => item.codigo);
  } catch {
    state.sucursales = Array.isArray(window.APP_DATA?.sucursales) ? window.APP_DATA.sucursales : [];
  }
}

function syncSucursalScopeUI() {
  const isAdmin = state.session?.isAdmin === true;
  const isLocked = !isAdmin;
  sucursalSelect.disabled = isLocked;
  const record = customSelectMap.get(sucursalSelect);
  if (!record) {
    return;
  }
  record.button.disabled = isLocked;
  record.wrapper.classList.toggle("is-disabled", isLocked);
}

function createCustomSelect(select) {
  const wrapper = document.createElement("div");
  wrapper.className = "custom-select";
  if (select.id === "camion") {
    wrapper.classList.add("narrow");
    wrapper.classList.add("camion-select");
  }
  if (select.id === "camionLocal" || select.id === "camionCross") {
    wrapper.classList.add("narrow");
    wrapper.classList.add("camion-select");
  }
  if (select.id === "errorPickingSelect") {
    wrapper.classList.add("picking-select");
  }

  const button = document.createElement("button");
  button.type = "button";
  button.className = "custom-select-button";
  button.innerHTML = `<span></span><span class="custom-select-icon">▾</span>`;

  const menu = document.createElement("div");
  menu.className = "custom-select-menu";

  wrapper.appendChild(button);
  wrapper.appendChild(menu);

  select.classList.add("native-select");
  select.parentNode.insertBefore(wrapper, select);
  wrapper.appendChild(select);

  const record = { wrapper, button, menu, ignoreToggleUntil: 0 };
  customSelectMap.set(select, record);

  select.addEventListener("change", () => {
    wrapper.classList.remove("open");
  });

  button.addEventListener("click", (event) => {
    event.stopPropagation();
    if (button.disabled || select.disabled) {
      return;
    }
    const now = Date.now();
    if (now < record.ignoreToggleUntil) {
      return;
    }
    document.querySelectorAll(".custom-select.open").forEach((open) => {
      if (open !== wrapper) {
        open.classList.remove("open");
      }
    });
    wrapper.classList.toggle("open");
  });

  document.addEventListener("click", (event) => {
    if (!wrapper.contains(event.target)) {
      wrapper.classList.remove("open");
    }
  });

  rebuildCustomSelect(select);
}

function triggerCustomSelectAnimation(select, optionValue) {
  const record = customSelectMap.get(select);
  if (!record) {
    return;
  }

  const { button, menu } = record;
  button.classList.remove("is-confirming");
  void button.offsetWidth;
  button.classList.add("is-confirming");

  const selectedOption = menu.querySelector(`[data-value="${CSS.escape(optionValue)}"]`);
  if (selectedOption) {
    selectedOption.classList.remove("is-confirming");
    void selectedOption.offsetWidth;
    selectedOption.classList.add("is-confirming");
  }

  window.setTimeout(() => {
    button.classList.remove("is-confirming");
    selectedOption?.classList.remove("is-confirming");
  }, 240);
}

function rebuildCustomSelect(select) {
  const record = customSelectMap.get(select);
  if (!record) {
    return;
  }

  const { menu, button, wrapper } = record;
  menu.innerHTML = "";
  button.disabled = Boolean(select.disabled);
  wrapper.classList.toggle("is-disabled", Boolean(select.disabled));
  wrapper.classList.toggle("has-value", Boolean(select.value));

  Array.from(select.options).forEach((option) => {
    const item = document.createElement("div");
    item.className = "custom-select-option";
    item.dataset.value = option.value;
    const label = document.createElement("span");
    label.className = "custom-select-option-label";
    label.textContent = option.textContent;
    item.appendChild(label);
    if (option.selected) {
      item.classList.add("selected");
    }
    if (option.dataset.recorded === "true") {
      item.classList.add("is-recorded");
    } else if (option.dataset.partialRecorded === "true") {
      item.classList.add("is-partial-recorded");
    }
    const metaParts = [];
    if (option.dataset.recorded === "true") {
      metaParts.push("Revisado");
    } else if (option.dataset.partialRecorded === "true") {
      const recordedTrips = Number(option.dataset.recordedTrips || 0);
      metaParts.push(`${recordedTrips} viaje${recordedTrips === 1 ? "" : "s"} revisado${recordedTrips === 1 ? "" : "s"}`);
    }
    const tripCount = Number(option.dataset.tripCount || 0);
    if (tripCount > 1) {
      metaParts.push(`${tripCount} viajes`);
    }
    if (metaParts.length) {
      const meta = document.createElement("span");
      meta.className = "custom-select-option-meta";
      meta.textContent = metaParts.join(" · ");
      item.appendChild(meta);
    }
    item.addEventListener("click", (event) => {
      event.stopPropagation();
      select.value = option.value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
      triggerCustomSelectAnimation(select, option.value);
      record.ignoreToggleUntil = Date.now() + 320;
      wrapper.classList.remove("open");
      rebuildCustomSelect(select);
    });
    menu.appendChild(item);
  });

  const active = select.options[select.selectedIndex];
  const label = button.querySelector("span");
  label.textContent = active ? active.textContent : "Seleccionar";
  wrapper.classList.toggle("is-recorded", active?.dataset?.recorded === "true");
  wrapper.classList.toggle("is-partial-recorded", active?.dataset?.partialRecorded === "true");
}

function getToday() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60000);
  return local.toISOString().slice(0, 10);
}

function loadUiPrefs() {
  try {
    const raw = localStorage.getItem(uiPrefsKey);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveUiPrefs(nextPrefs) {
  try {
    localStorage.setItem(uiPrefsKey, JSON.stringify(nextPrefs || {}));
  } catch {
    // noop
  }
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
  const validEntries = Object.entries(snapshots)
    .filter(([, entry]) => entry && typeof entry === "object")
    .filter(([, entry]) => typeof entry.savedAt === "number" && now - entry.savedAt <= PREVENTA_SNAPSHOT_MAX_AGE_MS)
    .sort((left, right) => Number(right[1].savedAt || 0) - Number(left[1].savedAt || 0))
    .slice(0, PREVENTA_SNAPSHOT_LIMIT);
  return Object.fromEntries(validEntries);
}

function readPreventaScopeSnapshot(scopeKey) {
  const cleanedScopeKey = cleanString(scopeKey);
  if (!cleanedScopeKey) {
    return null;
  }
  const snapshots = prunePreventaSnapshots(readLocalJson(preventaSnapshotsKey));
  writeLocalJson(preventaSnapshotsKey, snapshots);
  const entry = snapshots[cleanedScopeKey];
  if (!entry || typeof entry !== "object" || typeof entry.analyses !== "object") {
    return null;
  }
  return entry;
}

function persistPreventaScopeSnapshot(scopeKey, analyses = {}) {
  const cleanedScopeKey = cleanString(scopeKey);
  if (!cleanedScopeKey) {
    return;
  }
  const snapshots = prunePreventaSnapshots(readLocalJson(preventaSnapshotsKey));
  snapshots[cleanedScopeKey] = {
    savedAt: Date.now(),
    analyses: analyses && typeof analyses === "object" ? analyses : {},
  };
  writeLocalJson(preventaSnapshotsKey, prunePreventaSnapshots(snapshots));
}

function hydratePreventaScopeSnapshot({ sucursal = "", fechaPreventa = "" } = {}) {
  const scopeKey = buildPreventaScopeKey({ sucursal, fechaPreventa });
  const snapshot = readPreventaScopeSnapshot(scopeKey);
  if (!snapshot) {
    return false;
  }
  state.preventaScopeData = buildPreventaScopeData(snapshot.analyses);
  updateCamiones();
  syncPreventaGateState();
  updateStepper();
  return true;
}

let startupOverlayHideTimer = 0;
let ingresoStartupAnimations = [];

function canRunIngresoGsap() {
  return Boolean(window.gsap) && !window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
}

function startIngresoStartupAnimation() {
  if (!startupOverlay || !canRunIngresoGsap()) return;

  const card     = startupOverlay.querySelector(".ingreso-startup-card");
  const logo     = startupOverlay.querySelector(".ingreso-startup-logo");
  const shine    = startupOverlay.querySelector(".ingreso-startup-shine");
  const title    = startupOverlay.querySelector(".ingreso-startup-card strong");
  const label    = startupOverlay.querySelector(".ingreso-startup-card p");
  const progress = startupOverlay.querySelector(".ingreso-startup-progress span");

  if (!card) return; // overlay antiguo, no hacer nada

  // Matar animaciones previas si las hubiera
  ingresoStartupAnimations.forEach((a) => a?.kill?.());
  ingresoStartupAnimations = [];

  const intro = window.gsap.timeline({ defaults: { ease: "power3.out", overwrite: "auto" } });
  intro
    .fromTo(card,  { autoAlpha: 0, y: 26, scale: 0.96 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.52 })
    .fromTo(logo,  { autoAlpha: 0, y: 18, scale: 0.92 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.54 }, "-=0.38")
    .fromTo([title, label, progress], { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.34, stagger: 0.055 }, "-=0.2");

  ingresoStartupAnimations = [
    intro,
    window.gsap.to(logo, { y: -4, scale: 1.018, duration: 1.25, ease: "sine.inOut", repeat: -1, yoyo: true, overwrite: "auto" }),
    window.gsap.fromTo(shine, { xPercent: -120, autoAlpha: 0 }, {
      xPercent: 620, autoAlpha: 1, duration: 1.45, ease: "power2.inOut", repeat: -1, repeatDelay: 0.22, overwrite: "auto",
    }),
    window.gsap.to(progress, { xPercent: 270, duration: 1.25, ease: "power1.inOut", repeat: -1, overwrite: "auto" }),
  ];
}

function setStartupOverlayVisible(visible, message = "Cargando datos…") {
  if (!startupOverlay) {
    return;
  }
  if (startupOverlayLabel && message) {
    startupOverlayLabel.textContent = message;
  }
  if (startupOverlayHideTimer) {
    window.clearTimeout(startupOverlayHideTimer);
    startupOverlayHideTimer = 0;
  }
  if (visible) {
    startupOverlay.hidden = false;
    startupOverlay.classList.remove("is-leaving");
    return;
  }
  ingresoStartupAnimations.forEach((a) => a?.kill?.());
  ingresoStartupAnimations = [];
  startupOverlay.classList.add("is-leaving");
  startupOverlayHideTimer = window.setTimeout(() => {
    startupOverlay.hidden = true;
    startupOverlay.classList.remove("is-leaving");
  }, 440);
}

function runIngresoIntroAnimation() {
  if (state.ingresoIntroPlayed) {
    return;
  }
  state.ingresoIntroPlayed = true;

  if (!window.gsap || window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
    return;
  }

  const topbar = document.querySelector(".topbar");
  const toolbarItems = document.querySelectorAll(".hero-toolbar-left > *, .hero-toolbar-right > *");
  const configPanel = document.querySelector(".config-panel");
  const formPanel = document.querySelector(".form-panel");
  const stepperItems = document.querySelectorAll("#formStepper .step-item, #formStepper .step-divider");

  const tl = window.gsap.timeline({
    delay: 0.08,
    defaults: {
      duration: 0.32,
      ease: "power2.out",
    },
  });

  tl.from(topbar, {
    autoAlpha: 0,
    y: -14,
    clearProps: "all",
  })
    .from(toolbarItems, {
      autoAlpha: 0,
      y: 10,
      stagger: 0.045,
      clearProps: "all",
    }, "-=0.16")
    .from(configPanel, {
      autoAlpha: 0,
      y: 14,
      clearProps: "all",
    }, "-=0.12")
    .from(formPanel, {
      autoAlpha: 0,
      y: 22,
      duration: 0.38,
      clearProps: "all",
    }, "-=0.16")
    .from(stepperItems, {
      autoAlpha: 0,
      y: 8,
      duration: 0.24,
      stagger: 0.04,
      clearProps: "all",
    }, "-=0.18");
}

function finishStartupOverlay() {
  setStartupOverlayVisible(false);
  requestAnimationFrame(() => {
    runIngresoIntroAnimation();
  });
}

function isIsoDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || "").trim());
}

function getDatePrefKeyBySucursal() {
  const sucursal = cleanString(sucursalSelect?.value || state.session?.sucursal || "CE00").toUpperCase();
  return `selectedDate:${sucursal || "CE00"}`;
}

function getStoredSelectedDate() {
  const prefs = loadUiPrefs();
  const value = prefs[getDatePrefKeyBySucursal()];
  return isIsoDate(value) ? value : "";
}

function persistSelectedDate(value) {
  if (!isIsoDate(value)) {
    return;
  }
  const prefs = loadUiPrefs();
  prefs[getDatePrefKeyBySucursal()] = value;
  saveUiPrefs(prefs);
}

function formatDisplayDate(value) {
  const [year, month, day] = value.split("-");
  const monthIndex = Number(month) - 1;
  const monthNames = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  const monthLabel = monthNames[monthIndex] || month;
  return `${Number(day)} ${monthLabel} ${year}`;
}

function formatShortDate(value) {
  const [, month, day] = value.split("-");
  return `${day}/${month}`;
}

function parseDateParts(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatMonthTitle(date) {
  return new Intl.DateTimeFormat("es-CL", {
    month: "long",
    year: "numeric",
  }).format(date);
}

function toIsoDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isPartialType(value) {
  return String(value || "").trim().toLowerCase() === "parcial";
}

function setBodyScrollLock(locked) {
  if (locked) {
    if (document.body.classList.contains("modal-open")) {
      return;
    }
    bodyScrollLockY = window.scrollY || window.pageYOffset || 0;
    document.body.classList.add("modal-open");
    document.body.style.position = "fixed";
    document.body.style.top = `-${bodyScrollLockY}px`;
    document.body.style.left = "0";
    document.body.style.right = "0";
    document.body.style.width = "100%";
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
  window.scrollTo(0, bodyScrollLockY);
}

function syncModalBodyLock() {
  const hasOpenModal = !floatingModal.hidden || !preventaTripModal.hidden || !errorModal.hidden;
  setBodyScrollLock(hasOpenModal);
}

function closeFloatingModal(result = null) {
  if (floatingModal.hidden) {
    return;
  }
  floatingModal.classList.remove("is-open");
  floatingModal.hidden = true;
  syncModalBodyLock();
  if (modalResolver) {
    modalResolver(result);
    modalResolver = null;
  }
}

function openFloatingModal({
  eyebrow = "Atención",
  title = "Confirmar acción",
  message = "",
  messageHtml = "",
  confirmText = "Confirmar",
  cancelText = "Cancelar",
  showCancel = true,
  requireReason = false,
  reasonValue = "",
} = {}) {
  floatingModalEyebrow.textContent = eyebrow;
  floatingModalTitle.textContent = title;
  floatingModalMessage.innerHTML = messageHtml || `<p>${escapeHtml(message)}</p>`;
  floatingModalCancel.textContent = cancelText;
  floatingModalConfirm.textContent = confirmText;
  floatingModalCancel.hidden = !showCancel;
  floatingModalActions.classList.toggle("single", !showCancel);
  floatingModalReasonField.hidden = !requireReason;
  floatingModalReasonInput.value = reasonValue;
  floatingModalReasonInput.classList.remove("is-invalid");
  floatingModal.hidden = false;
  syncModalBodyLock();
  window.requestAnimationFrame(() => {
    floatingModal.classList.add("is-open");
  });
  if (requireReason) {
    window.setTimeout(() => {
      floatingModalReasonInput.focus();
    }, 40);
  } else {
    floatingModalConfirm.focus();
  }

  return new Promise((resolve) => {
    modalResolver = resolve;
  });
}

function closePreventaTripModal(result = null) {
  if (preventaTripModal.hidden) {
    return;
  }
  preventaTripModal.classList.remove("is-open");
  preventaTripModal.hidden = true;
  preventaTripOptions.innerHTML = "";
  syncModalBodyLock();
  if (preventaTripResolver) {
    preventaTripResolver(result);
    preventaTripResolver = null;
  }
}

function openPreventaTripModal({
  camion = "",
  fechaPreventa = "",
  title = "Selecciona el viaje",
  messageHtml = "",
  options = [],
} = {}) {
  const modalTitle = document.querySelector("#preventaTripModalTitle");
  if (modalTitle) {
    modalTitle.textContent = title;
  }
  preventaTripModalMessage.innerHTML = messageHtml || `
    <p>El camión <strong>${escapeHtml(camion)}</strong> tiene más de un viaje en la preventa <strong>${escapeHtml(formatDisplayDate(fechaPreventa))}</strong>.</p>
    <p>Selecciona cuál viaje vas a contar para completar las cargas y tickets.</p>
  `;

  preventaTripOptions.innerHTML = options.map((option) => `
    <button
      class="trip-option-button ${option.isRecorded ? "is-recorded" : ""}"
      type="button"
      data-trip-value="${escapeHtml(option.camViaje)}"
      data-trip-recorded="${option.isRecorded ? "true" : "false"}"
      data-trip-recorded-by="${escapeHtml(getRecordedByLabel(option.existingRecord))}"
      data-trip-kind="${escapeHtml(option.tripKind === "reload" ? "Segundo" : "Primer")}"
      data-trip-camion="${escapeHtml(camion)}"
    >
      <div class="trip-option-title">
        <strong>${escapeHtml(option.camViaje)}</strong>
        <span class="trip-option-badge">${escapeHtml(option.label || "Recargue")}</span>
      </div>
      <div class="trip-option-meta">
        ${option.isRecorded ? `<span class="trip-option-pill trip-option-pill--recorded">Revisado por ${escapeHtml(getRecordedByLabel(option.existingRecord))}</span>` : ""}
        <span class="trip-option-pill">${escapeHtml(String(option.loadsCount || 0))} cargas</span>
        <span class="trip-option-pill">${escapeHtml(String(option.ticketsTotal || 0))} tickets</span>
      </div>
    </button>
  `).join("");

  preventaTripModal.hidden = false;
  syncModalBodyLock();
  window.requestAnimationFrame(() => {
    preventaTripModal.classList.add("is-open");
  });

  const firstOption = preventaTripOptions.querySelector("[data-trip-value]");
  if (firstOption) {
    firstOption.focus();
  } else {
    preventaTripModalCancel.focus();
  }

  return new Promise((resolve) => {
    preventaTripResolver = resolve;
  });
}

function syncErrorsInline() {
  const count = state.pendingErrors.length;

  // Chip de cantidad en botón "Errores"
  const errorCountChip = document.querySelector("#errorCountChip");
  if (errorCountChip) errorCountChip.textContent = String(count);

  if (errorsCountBadge) errorsCountBadge.textContent = `${count} error${count !== 1 ? "es" : ""} registrado${count !== 1 ? "s" : ""}`;

  // Estado visual del botón "Errores registrados"
  const toggleBtn = document.querySelector("#toggleErrorListBtn");
  if (toggleBtn) {
    toggleBtn.classList.toggle("has-errors", count > 0);
  }
  const summaryErrorBtn = document.querySelector("#openErrorModalBtnSummary");
  if (summaryErrorBtn) {
    summaryErrorBtn.classList.toggle("has-errors", count > 0);
  }

  updateStepper();
}

function triggerSaveButtonReadyBurst() {
  if (!saveSampleButton) {
    return;
  }
  saveSampleButton.classList.remove("is-ready-burst");
  void saveSampleButton.offsetWidth;
  saveSampleButton.classList.add("is-ready-burst");
}

function centerElementInViewport(element, {
  behavior = "smooth",
  centerBias = 0.5,
  minTopOffset = 8,
} = {}) {
  if (!element) {
    return;
  }
  const rect = element.getBoundingClientRect();
  const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0;
  if (!viewportHeight) {
    return;
  }
  const availableSpace = Math.max(0, viewportHeight - rect.height);
  const bias = Math.min(1, Math.max(0, centerBias));
  const targetTop = rect.top + window.scrollY - (availableSpace * bias) - minTopOffset;
  window.scrollTo({ top: Math.max(0, targetTop), behavior });
}

function scrollToFormStepperStart({ behavior = "smooth" } = {}) {
  const stepper = document.querySelector("#formStepper");
  if (!stepper) {
    return;
  }
  const contextBar = document.querySelector("#contextBar");
  const stickyOffset = contextBar && !contextBar.hidden
    ? contextBar.getBoundingClientRect().height
    : 0;
  const targetTop = stepper.getBoundingClientRect().top + window.scrollY - stickyOffset - 8;
  const currentTop = window.scrollY || window.pageYOffset || 0;
  if (Math.abs(currentTop - targetTop) < 6) {
    return;
  }
  window.scrollTo({ top: Math.max(0, targetTop), behavior });
}

function scheduleCenterStepThreeLoads() {
  const stepper = document.querySelector("#formStepper");
  if (!stepper) {
    return;
  }
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      scrollToFormStepperStart();
    });
  });
}

function scheduleCenterReadyPanel() {
  const target = document.querySelector(".form-panel");
  if (!target) {
    return;
  }
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      centerElementInViewport(target, { centerBias: 0.5, minTopOffset: 6 });
    });
  });
}

// Auto-calcula tipoMuestra y detectoErrores a partir del estado actual
function autoSyncDerivedValues() {
  const loadCards = loadsContainer?.querySelectorAll(".load-card") || [];
  if (loadCards.length > 0) {
    const allComplete = Array.from(loadCards).every(card => {
      const tInput = card.querySelector('input[name="ticketsCarga"]');
      const tickets = parseInt(tInput?.value || "0", 10);
      if (!tickets) return false;
      return getStoredCheckedTickets(card, tickets).length === tickets;
    });
    if (tipoMuestraSelect) tipoMuestraSelect.value = allComplete ? "Total" : "Parcial";
  } else {
    if (tipoMuestraSelect) tipoMuestraSelect.value = "Total";
  }
  if (detectoErroresSelect) {
    detectoErroresSelect.value = state.pendingErrors.length > 0 ? "SI" : "NO";
  }
}

function updateStepper() {
  const steps = document.querySelectorAll(".step-item");
  const dividers = document.querySelectorAll("#formStepper .step-divider");
  const sections = document.querySelectorAll(".form-section");

  const s1Done = !!turnoSelect?.value;
  const s2Done = Boolean(
    (camionSelect?.value || camionLocalSelect?.value || camionCrossSelect?.value)
    && (state.selectedPreventaTripCode || state.editingId)
  );

  const loadCards = loadsContainer?.querySelectorAll(".load-card") || [];
  const s3Done = loadCards.length > 0 && Array.from(loadCards).every(card => {
    const numeroCarga = cleanString(card.querySelector('input[name="numeroCarga"]')?.value);
    const tInput = card.querySelector('input[name="ticketsCarga"]');
    const tickets = parseInt(tInput?.value || "0", 10);
    if (!numeroCarga || !tickets) return false;
    const checked = getStoredCheckedTickets(card, tickets).length;
    return checked === tickets;
  });

  // Auto-derivar tipoMuestra y detectoErrores
  autoSyncDerivedValues();

  const status = [s1Done, s2Done, s3Done];
  const activeStepIndex = status.findIndex((done, index) => !done && (index === 0 || status[index - 1]));
  const activeStep = activeStepIndex === -1 ? 0 : activeStepIndex + 1;
  const enteredStepTwo = activeStep === 2 && state.activeStep !== 2;
  const enteredStepThree = activeStep === 3 && state.activeStep !== 3;
  const allStepsReady = status.every(Boolean);
  if (allStepsReady && !state.sampleReady) {
    triggerSaveButtonReadyBurst();
    scheduleCenterReadyPanel();
  } else if (enteredStepThree) {
    scheduleCenterStepThreeLoads();
  }
  state.sampleReady = allStepsReady;
  state.activeStep = activeStep;

  steps.forEach((step, index) => {
    const done = status[index];
    const active = !done && (index === 0 || status[index - 1]);

    step.classList.toggle("is-completed", done);
    step.classList.toggle("is-active", active);

    const circle = step.querySelector(".step-circle");
    if (circle) {
      circle.textContent = done ? "✓" : (index + 1);
    }
  });

  dividers.forEach((divider, index) => {
    divider.classList.toggle("is-completed", Boolean(status[index]));
  });

  sections.forEach((section, index) => {
    const done = status[index];
    const active = !done && (index === 0 || status[index - 1]);
    section.classList.toggle("is-completed", done);
    section.classList.toggle("is-active", active);
    // Al pasar a completado, quitar is-editing para que colapse automáticamente.
    // En edición de una muestra ya guardada, se permite abrir pasos completos
    // sin borrar los pasos siguientes.
    if (done && !state.editingId) {
      section.classList.remove("is-editing");
    }
    // v2.0: controlar visibilidad explícitamente (no depender solo del CSS)
    const isEditing = section.classList.contains("is-editing");
    const summaryEl = section.querySelector(".section-summary");
    const bodyEl    = section.querySelector(".section-body");
    const placeholderEl = section.querySelector(".section-placeholder");
    if (done && !isEditing) {
      // Paso completado y colapsado: mostrar resumen, ocultar cuerpo
      if (summaryEl) summaryEl.style.display = "flex";
      if (bodyEl)    bodyEl.style.display    = "none";
      if (placeholderEl) placeholderEl.style.display = "none";
    } else if (active || (done && isEditing)) {
      // Paso activo o en edición: ocultar resumen, mostrar cuerpo
      if (summaryEl) summaryEl.style.display = "none";
      if (bodyEl)    bodyEl.style.display    = "grid";
      if (placeholderEl) placeholderEl.style.display = "none";
    } else {
      // Paso futuro: mostrar placeholder compacto
      if (summaryEl) summaryEl.style.display = "none";
      if (bodyEl)    bodyEl.style.display    = "none";
      if (placeholderEl) placeholderEl.style.display = "grid";
    }
  });

  if (enteredStepTwo) {
    animateVisibleTruckRows();
  }

  // Actualizar textos de resumen de cada paso (v2.0)
  updateStepSummaries(status);
  // Actualizar barra de contexto (C)
  updateContextBar();
  syncEditingTruckPicker();
  // Sincronizar CTA de guardado con estado del flujo
  syncSubmitButtonState();
}

function updateStepSummaries(status) {
  // Paso 1: Turno
  const sum1 = document.querySelector("#stepSummary1");
  if (sum1) {
    const turno = turnoSelect?.value || "";
    if (!turno) {
      sum1.textContent = "—";
    } else if (turno === "Tarde") {
      sum1.textContent = "☀️ Tarde";
    } else if (turno === "Noche") {
      sum1.textContent = "🌙 Noche";
    } else {
      sum1.textContent = turno;
    }
  }

  // Paso 2: Camión
  const sum2 = document.querySelector("#stepSummary2");
  if (sum2 && status[1]) {
    const camionNum = camionSelect?.value || "—";
    const tipo = state.selectedPreventaTruckType === "cross_docking" ? "CrossDocking" : "Local";
    const viaje = state.selectedPreventaTripKind === "first" ? "1er viaje" : state.selectedPreventaTripKind === "reload" ? "2do viaje" : "";
    sum2.textContent = [camionNum, tipo, viaje].filter(Boolean).join(" · ");
  } else if (sum2) {
    sum2.textContent = "—";
  }

  // Paso 3: Cargas + errores (en resumen colapsado)
  const sum3 = document.querySelector("#stepSummary3");
  if (sum3 && status[2]) {
    const loadCards = loadsContainer?.querySelectorAll(".load-card") || [];
    let totalTickets = 0;
    loadCards.forEach(card => {
      const t = parseInt(card.querySelector('input[name="ticketsCarga"]')?.value || "0", 10);
      totalTickets += t;
    });
    const nCargas = loadCards.length;
    const nErrors = state.pendingErrors.length;
    const errorPart = nErrors > 0 ? ` · ${nErrors} error${nErrors !== 1 ? "es" : ""}` : "";
    sum3.textContent = `${nCargas} carga${nCargas !== 1 ? "s" : ""} · ${totalTickets} ticket${totalTickets !== 1 ? "s" : ""}${errorPart}`;
  } else if (sum3) {
    sum3.textContent = "—";
  }

  // Actualizar chip de errores visible en la sección (step 3 colapsado y expandido)
  const errorCountChip = document.querySelector("#errorCountChip");
  if (errorCountChip) errorCountChip.textContent = String(state.pendingErrors.length);

  // Actualizar meta de cargas en el header expandido
  const loadsMeta = document.querySelector("#loadsMeta");
  const loadsMetaText = document.querySelector("#loadsMetaText");
  if (loadsMeta && loadsMetaText) {
    const loadCards = loadsContainer?.querySelectorAll(".load-card") || [];
    if (loadCards.length > 0) {
      let marked = 0, total = 0;
      loadCards.forEach(card => {
        const t = parseInt(card.querySelector('input[name="ticketsCarga"]')?.value || "0", 10);
        total += t;
        marked += getStoredCheckedTickets(card, t).length;
      });
      loadsMetaText.textContent = `${marked}/${total} tickets`;
      loadsMeta.hidden = false;
    } else {
      loadsMeta.hidden = true;
    }
  }

  updateLoadsProgressUI();
}

function updateContextBar() {
  const bar = document.querySelector("#contextBar");
  if (!bar) return;

  const turnoChip   = document.querySelector("#contextTurno");
  const camionChip  = document.querySelector("#contextCamion");

  const turno  = turnoSelect?.value || "";
  const camion = camionSelect?.value || "";

  bar.hidden = false;

  if (turnoChip) {
    turnoChip.textContent = turno || "Turno —";
    turnoChip.classList.toggle("is-set", !!turno);
  }
  if (camionChip) {
    camionChip.textContent = camion ? `Camión ${camion}` : "Camión —";
    camionChip.classList.toggle("is-set", !!camion);
  }
}

function syncEditingTruckPicker() {
  const stepTwoSection = form?.querySelector('[data-step-section="2"]');
  const stepTwoBody = stepTwoSection?.querySelector(".section-body");
  if (!stepTwoBody) {
    return;
  }

  let compact = stepTwoBody.querySelector("[data-editing-truck-compact]");
  const toolbar = stepTwoBody.querySelector(".truck-toolbar");
  const groups = stepTwoBody.querySelector(".truck-groups-shell");
  const isCompactMode = Boolean(
    state.editingId
    && stepTwoSection?.classList.contains("is-editing")
    && !state.editingTruckPickerOpen
  );

  if (!compact) {
    compact = document.createElement("div");
    compact.className = "editing-truck-compact";
    compact.dataset.editingTruckCompact = "true";
    compact.innerHTML = `
      <div class="editing-truck-compact-main">
        <span class="editing-truck-compact-label">Camión seleccionado</span>
        <strong class="editing-truck-compact-value" data-editing-truck-value></strong>
        <span class="editing-truck-compact-meta" data-editing-truck-meta></span>
      </div>
      <button class="secondary mini-button" type="button" data-expand-editing-truck-picker>Cambiar camión</button>
    `;
    compact.querySelector("[data-expand-editing-truck-picker]")?.addEventListener("click", () => {
      state.editingTruckPickerOpen = true;
      syncEditingTruckPicker();
      animateVisibleTruckRows();
    });
    stepTwoBody.insertBefore(compact, toolbar || stepTwoBody.firstChild);
  }

  const camion = cleanString(camionSelect?.value || camionLocalSelect?.value || camionCrossSelect?.value);
  const tipo = state.selectedPreventaTruckType === "cross_docking" ? "CrossDocking" : "Local";
  const viaje = state.selectedPreventaTripKind === "reload"
    ? "2do viaje"
    : state.selectedPreventaTripKind === "first"
      ? "1er viaje"
      : cleanString(tipoViajeSelect?.value);
  const value = compact.querySelector("[data-editing-truck-value]");
  const meta = compact.querySelector("[data-editing-truck-meta]");
  if (value) {
    value.textContent = camion ? `Camión ${camion}` : "Camión sin seleccionar";
  }
  if (meta) {
    meta.textContent = [tipo, viaje, cleanString(state.selectedPreventaTripCode)].filter(Boolean).join(" · ");
  }

  compact.hidden = !isCompactMode;
  if (toolbar) {
    toolbar.hidden = isCompactMode;
  }
  if (groups) {
    groups.hidden = isCompactMode;
  }
}

function updateLoadsProgressUI() {
  const loadCards = loadsContainer?.querySelectorAll(".load-card") || [];
  let marked = 0;
  let total = 0;

  loadCards.forEach((card) => {
    const tickets = parseInt(card.querySelector('input[name="ticketsCarga"]')?.value || "0", 10);
    total += tickets;
    marked += getStoredCheckedTickets(card, tickets).length;
  });

  if (loadsProgressFraction) {
    loadsProgressFraction.textContent = `${marked}/${total}`;
    loadsProgressFraction.style.color = total > 0 && marked === total ? "#047857" : "#111827";
  }

  if (loadsProgressFill) {
    const percent = total > 0 ? Math.round((marked / total) * 100) : 0;
    loadsProgressFill.style.width = `${percent}%`;
  }

  if (tipoMuestraInlinePill) {
    const tipo = tipoMuestraSelect?.value || "Total";
    tipoMuestraInlinePill.textContent = tipo;
    tipoMuestraInlinePill.classList.toggle("status-badge--ok", tipo === "Total");
    tipoMuestraInlinePill.classList.toggle("status-badge--partial", tipo === "Parcial");
  }
}

// v2.0: Permitir expandir un paso completado al hacer click en su resumen
document.querySelectorAll(".form-section").forEach(section => {
  const summary = section.querySelector(".section-summary");
  if (!summary) return;
  const stepNumber = Number(section.dataset.stepSection || 0);

  function applySectionVisibility() {
    const isEditing = section.classList.contains("is-editing");
    const bodyEl = section.querySelector(".section-body");
    const placeholderEl = section.querySelector(".section-placeholder");
    if (isEditing) {
      summary.style.display = "none";
      if (bodyEl) bodyEl.style.display = "grid";
      if (placeholderEl) placeholderEl.style.display = "none";
    } else {
      summary.style.display = "flex";
      if (bodyEl) bodyEl.style.display = "none";
      if (placeholderEl) placeholderEl.style.display = "none";
    }
  }

  summary.addEventListener("click", () => {
    if (section.classList.contains("is-completed")) {
      if (stepNumber === 1 || stepNumber === 2) {
        rewindToStep(stepNumber);
        return;
      }
      section.classList.toggle("is-editing");
      applySectionVisibility();
    }
  });
  summary.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (section.classList.contains("is-completed")) {
        if (stepNumber === 1 || stepNumber === 2) {
          rewindToStep(stepNumber);
          return;
        }
        section.classList.toggle("is-editing");
        applySectionVisibility();
      }
    }
  });
});

function syncTurnoButtons() {
  turnoButtons.forEach((button) => {
    const active = button.dataset.turnoValue === turnoSelect.value;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
  });
  updateStepper();
}

function syncViajeButtons() {
  viajeButtons.forEach((button) => {
    const active = button.dataset.viajeValue === tipoViajeSelect.value;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
  });
  updateStepper();
}

function syncErrorButtons() {
  errorButtons.forEach((button) => {
    const active = button.dataset.errorValue === detectoErroresSelect.value;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
  });
  updateStepper();
}

function syncErrorTypeButtons() {
  if (!errorTypeButtons) return;
  errorTypeButtons.forEach((button) => {
    const active = button.dataset.errorType === errorTypeSelect.value;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

function syncTipoMuestraDisplay() {
  const value = tipoMuestraSelect.value || "Total";
  tipoMuestraDisplay.textContent = value;
  tipoMuestraReadonly?.classList.toggle("is-partial", isPartialType(value));
  updateStepper();
}

function normalizeForInitial(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
}

function getPickingInitial(fullName, mode) {
  const parts = String(fullName || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) {
    return "";
  }
  const token = mode === "apellido" ? parts[parts.length - 1] : parts[0];
  const firstChar = token.charAt(0).toUpperCase();
  if (firstChar === "Ñ") {
    return "Ñ";
  }
  return normalizeForInitial(firstChar).charAt(0);
}

function syncPickingFilterUI() {
  if (pickingLettersWrap) pickingLettersWrap.hidden = false;
  pickingLetters.innerHTML = "";
  const fragment = document.createDocumentFragment();
  PICKING_ALPHABET.forEach((letter) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "letter-chip";
    button.dataset.pickingLetter = letter;
    button.textContent = letter;
    const active = errorModalState.pickingLetter === letter;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
    fragment.appendChild(button);
  });
  pickingLetters.appendChild(fragment);
}

function renderPickingNamesGrid(filteredPickings) {
  if (!pickingNamesGrid) return;
  pickingNamesGrid.innerHTML = "";
  if (filteredPickings === null) {
    const hint = document.createElement("p");
    hint.className = "picking-names-empty";
    hint.textContent = "Seleccioná una letra para ver los picking";
    pickingNamesGrid.appendChild(hint);
    return;
  }
  if (!filteredPickings.length) {
    const empty = document.createElement("p");
    empty.className = "picking-names-empty";
    empty.textContent = "Sin resultados para esa letra";
    pickingNamesGrid.appendChild(empty);
    return;
  }
  const fragment = document.createDocumentFragment();
  filteredPickings.forEach((name) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "picking-name-btn";
    if (errorPickingSelect.value === name) btn.classList.add("is-active");
    btn.textContent = name;
    btn.dataset.pickingName = name;
    btn.addEventListener("click", () => {
      errorPickingSelect.value = name;
      pickingNamesGrid.querySelectorAll(".picking-name-btn").forEach((b) =>
        b.classList.toggle("is-active", b.dataset.pickingName === name)
      );
    });
    fragment.appendChild(btn);
  });
  pickingNamesGrid.appendChild(fragment);
}

function syncPickingGrid() {
  const codigoSucursal = String(sucursalSelect?.value || state.session?.sucursal || "CE00").trim().toUpperCase();
  const allPickings = getPickingsForSucursal(codigoSucursal);
  const filtered = errorModalState.pickingLetter
    ? allPickings.filter((name) => getPickingInitial(name, "nombre") === errorModalState.pickingLetter)
    : null;
  renderPickingNamesGrid(filtered);
}

function refreshPickingOptions({ preserveValue = true } = {}) {
  const currentValue = preserveValue ? errorPickingSelect.value : "";
  const codigoSucursal = String(sucursalSelect?.value || state.session?.sucursal || "CE00").trim().toUpperCase();
  const allPickings = getPickingsForSucursal(codigoSucursal);
  const filtered = errorModalState.pickingLetter
    ? allPickings.filter((name) => getPickingInitial(name, "nombre") === errorModalState.pickingLetter)
    : [];

  fillSelect(errorPickingSelect, ["", ...(filtered.length ? filtered : [])], (item) => ({
    value: item,
    label: item || "Seleccionar picking",
  }));

  if (currentValue && allPickings.includes(currentValue)) {
    errorPickingSelect.value = currentValue;
  } else {
    errorPickingSelect.value = "";
  }
  renderPickingNamesGrid(errorModalState.pickingLetter ? filtered : null);
}

function getPickingsForSucursal(codigoSucursal) {
  const normalizedSucursal = String(codigoSucursal || "").trim().toUpperCase();
  const fromState = Array.isArray(state.pickingsBySucursal?.[normalizedSucursal])
    ? state.pickingsBySucursal[normalizedSucursal]
    : [];
  if (fromState.length) {
    return fromState;
  }
  const fallback = Array.isArray(window.APP_DATA.pickings) ? window.APP_DATA.pickings : [];
  return Array.from(new Set(fallback.map((item) => String(item || "").trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, "es"));
}

function clearErrorEntryInputs({ keepSelection = true } = {}) {
  errorCodeInput.value = "";
  errorBoxesInput.value = "";
  if (!keepSelection) {
    errorModalState.selectedPallet = null;
    // v2.0: limpiar el input de pallet
    if (errorPalletInputEl) errorPalletInputEl.value = "";
  }
  errorTypeSelect.value = "";
  errorPickingSelect.value = "";
  syncErrorTypeButtons();
  syncPickingGrid();
  updateErrorPreview();
  renderErrorPallets();
}

function getLoadsForErrorModal() {
  const loads = collectLoads();
  const hasInvalidLoad = loads.some(
    (load) => !load.numeroCarga || load.ticketsCarga === "" || parseTicketCount(load.ticketsCarga) === 0
  );
  if (hasInvalidLoad) {
    return null;
  }
  return loads.map((load, index) => ({
    index,
    numeroCarga: load.numeroCarga,
    totalTickets: parseTicketCount(load.ticketsCarga),
  }));
}

// v2.0: renderErrorLoads → llena el select de cargas y reconstruye el custom select
function renderErrorLoads() {
  if (!errorLoadSelectEl) return;

  // Llenar el select nativo
  fillSelect(errorLoadSelectEl, [null, ...errorModalState.loads], (load) => {
    if (!load) return { value: "", label: "Seleccionar carga…" };
    return {
      value: String(load.index),
      label: String(load.numeroCarga), // solo el número de carga
    };
  });

  // Restaurar selección previa
  if (errorModalState.selectedLoadIndex != null) {
    errorLoadSelectEl.value = String(errorModalState.selectedLoadIndex);
  }

  // Reconstruir la UI del custom select
  rebuildCustomSelect(errorLoadSelectEl);
}

// v2.0: renderErrorPallets → actualiza el max del input de pallet
function renderErrorPallets() {
  if (!errorPalletInputEl) return;
  const selectedLoad = errorModalState.loads[errorModalState.selectedLoadIndex] || null;
  if (selectedLoad) {
    errorPalletInputEl.max = String(selectedLoad.totalTickets);
    errorPalletInputEl.placeholder = `1 – ${selectedLoad.totalTickets}`;
  } else {
    errorPalletInputEl.removeAttribute("max");
    errorPalletInputEl.placeholder = "Ej: 2";
  }
  // Restaurar valor si ya había uno seleccionado
  if (errorModalState.selectedPallet) {
    errorPalletInputEl.value = String(errorModalState.selectedPallet);
  }
}

// v3.0: renderiza el modal de gestión de errores
function renderManageErrorsList() {
  const container = document.querySelector("#manageErrorsList");
  if (!container) return;
  const count = state.pendingErrors.length;
  if (!count) {
    container.innerHTML = `<p class="empty-state">No hay errores registrados en este viaje.</p>`;
    return;
  }
  container.innerHTML = state.pendingErrors.map((item) => `
    <article class="error-inline-item">
      <div class="error-inline-item-main">
        <strong class="error-inline-code">${escapeHtml(item.codigo)}</strong>
        <span class="error-inline-desc">${escapeHtml(item.descripcion)}</span>
      </div>
      <div class="error-inline-item-meta">
        <span>Carga ${item.cargaIndex + 1} · Pallet ${item.pallet}</span>
        <span>${escapeHtml(item.tipoError)} · ${escapeHtml(getErrorQuantityText(item))}</span>
        <strong>${formatCurrency(item.valorError)}</strong>
      </div>
      <div class="error-inline-actions">
        <button class="secondary mini-button" type="button" data-edit-error="${escapeHtml(item.id)}">Editar</button>
        <button class="danger mini-button" type="button" data-remove-error="${escapeHtml(item.id)}">Eliminar</button>
      </div>
    </article>
  `).join("");

  container.querySelectorAll("[data-remove-error]").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.removeError;
      state.pendingErrors = state.pendingErrors.filter(e => e.id !== id);
      renderErrorItemsList();
      renderManageErrorsList();
      updateStepper();
    });
  });

  container.querySelectorAll("[data-edit-error]").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.editError;
      closeManageErrorsModal();
      openErrorModal(id);
    });
  });
}

function openManageErrorsModal() {
  const modal = document.querySelector("#manageErrorsModal");
  if (!modal) return;
  renderManageErrorsList();
  modal.hidden = false;
  syncModalBodyLock();
  window.requestAnimationFrame(() => {
    modal.classList.add("is-open");
  });
}

function closeManageErrorsModal() {
  const modal = document.querySelector("#manageErrorsModal");
  if (!modal || modal.hidden) return;
  modal.classList.remove("is-open");
  modal.hidden = true;
  syncModalBodyLock();
}


function updateErrorPreview() {
  const product = findProductByCode(errorCodeInput.value);
  if (!product) {
    errorDescription.textContent = "Sin código seleccionado";
    errorUnitValue.textContent = formatCurrency(0);
    errorTotalValue.textContent = formatCurrency(0);
    return;
  }
  const quantity = parseErrorQuantity(errorBoxesInput.value, product);
  const unitsPerBox = parseUnitsPerBox(product.unidadVenta);
  const looseUnitValue = unitsPerBox ? product.valorCaja / unitsPerBox : 0;
  errorDescription.textContent = product.descripcion;
  errorUnitValue.textContent = unitsPerBox
    ? `${formatCurrency(product.valorCaja)} caja · ${formatCurrency(looseUnitValue)} unidad`
    : formatCurrency(product.valorCaja);
  errorTotalValue.textContent = quantity.valid
    ? `${formatCurrency(quantity.value)} · ${quantity.label}`
    : formatCurrency(0);
}

function renderErrorItemsList() {
  syncErrorsInline();
  updateStepper();

  const manageModal = document.querySelector("#manageErrorsModal");
  if (manageModal && !manageModal.hidden) renderManageErrorsList();
}

function refreshErrorModalIfOpen() {
  if (errorModal.hidden) {
    return;
  }
  const loads = getLoadsForErrorModal();
  if (!loads) {
    closeErrorModal();
    return;
  }
  errorModalState.loads = loads;
  const selectedLoad = loads[errorModalState.selectedLoadIndex] || null;
  if (!selectedLoad) {
    errorModalState.selectedLoadIndex = null;
    errorModalState.selectedPallet = null;
  } else if (errorModalState.selectedPallet > selectedLoad.totalTickets) {
    errorModalState.selectedPallet = null;
  }
  errorModalSubtitle.textContent = `Camión ${camionSelect.value} · ${loads.length} carga(s) disponibles`;
  renderErrorLoads();
  renderErrorPallets();
  // v2.0: no hay step track ni selection summary
}

function openErrorModal(editId = null) {
  if (!camionSelect.value) {
    saveStatus.textContent = "Selecciona un camión antes de registrar errores";
    openFloatingModal({
      eyebrow: "Aviso",
      title: "Falta seleccionar camión",
      message: "Primero elige un camión para poder registrar errores.",
      confirmText: "Entendido",
      showCancel: false,
    });
    syncErrorButtons();
    syncErrorsInline();
    return false;
  }

  const loads = getLoadsForErrorModal();
  if (!loads) {
    saveStatus.textContent = "Completa las cargas y tickets antes de registrar errores";
    syncErrorButtons();
    syncErrorsInline();
    return false;
  }

  errorModalState.loads = loads;
  errorModalState.editId = editId;
  
  let targetLoadIndex = null;
  let targetPallet = null;

  if (editId) {
    const errorItem = state.pendingErrors.find(e => e.id === editId);
    if (errorItem) {
      targetLoadIndex = errorItem.cargaIndex;
      targetPallet = errorItem.pallet;
      errorCodeInput.value = errorItem.codigo;
      errorBoxesInput.value = getErrorQuantityInputValue(errorItem);
      errorTypeSelect.value = errorItem.tipoError;
      errorPickingSelect.value = errorItem.picking;
      syncPickingGrid();
      syncErrorTypeButtons();
      document.querySelector("#addErrorButton").textContent = "Guardar cambios";
      document.querySelector("#errorModalTitle").textContent = "Editar error";
    }
  } else {
    clearErrorEntryInputs({ keepSelection: false });
    document.querySelector("#addErrorButton").textContent = "Guardar error";
    document.querySelector("#errorModalTitle").textContent = "Registrar nuevo error";
  }

  if (targetLoadIndex !== null) {
    errorModalState.selectedLoadIndex = targetLoadIndex;
    errorModalState.selectedPallet = targetPallet;
  } else if (errorModalState.selectedLoadIndex == null || !loads[errorModalState.selectedLoadIndex]) {
    errorModalState.selectedLoadIndex = null;
    errorModalState.selectedPallet = null;
  }

  errorModalSubtitle.textContent = `Camión ${camionSelect.value} · ${loads.length} carga(s) disponibles`;
  setWizardStep(editId ? 1 : 1);
  renderErrorLoads();
  renderErrorPallets();
  bindErrorLocationListeners();
  syncPickingFilterUI();
  refreshPickingOptions();
  updateErrorPreview();
  renderErrorItemsList();
  errorModal.hidden = false;
  syncModalBodyLock();
  window.requestAnimationFrame(() => {
    errorModal.classList.add("is-open");
  });
  return true;
}

// v2.0: listener de los campos planos de ubicación del error
let _errorLocationListenersBound = false;
function bindErrorLocationListeners() {
  if (_errorLocationListenersBound) return;
  _errorLocationListenersBound = true;

  if (errorLoadSelectEl) {
    errorLoadSelectEl.addEventListener("change", () => {
      const val = errorLoadSelectEl.value;
      errorModalState.selectedLoadIndex = val !== "" ? Number(val) : null;
      errorModalState.selectedPallet = null;
      if (errorPalletInputEl) errorPalletInputEl.value = "";
      renderErrorPallets();
      errorLoadSelectEl.classList.toggle("has-value", errorModalState.selectedLoadIndex != null);
    });
  }

  if (errorPalletInputEl) {
    errorPalletInputEl.addEventListener("input", () => {
      let val = parseInt(errorPalletInputEl.value, 10);
      const selectedLoad = errorModalState.loads[errorModalState.selectedLoadIndex];
      if (selectedLoad && val > selectedLoad.totalTickets) {
        val = selectedLoad.totalTickets;
        errorPalletInputEl.value = val;
      }
      errorModalState.selectedPallet = val > 0 ? val : null;
    });
  }
}

function closeErrorModal() {
  if (errorModal.hidden) {
    return;
  }
  errorModal.classList.remove("is-open");
  errorModal.hidden = true;
  syncModalBodyLock();
}

function setWizardStep(n) {
  const step1 = document.querySelector("#errorWizardStep1");
  const step2 = document.querySelector("#errorWizardStep2");
  if (step1) step1.hidden = n !== 1;
  if (step2) step2.hidden = n !== 2;
  document.querySelectorAll("[data-step-pill]").forEach((pill) => {
    pill.classList.toggle("is-active", Number(pill.dataset.stepPill) === n);
  });
  if (errorWizardStatus) errorWizardStatus.textContent = "";
  if (errorModalStatus) errorModalStatus.textContent = "";
}

errorWizardNext?.addEventListener("click", () => {
  const product = findProductByCode(errorCodeInput.value);
  if (!product) {
    if (errorWizardStatus) errorWizardStatus.textContent = "Código no encontrado en la base de productos";
    errorCodeInput.focus();
    return;
  }
  const quantity = parseErrorQuantity(errorBoxesInput.value, product);
  if (!quantity.valid) {
    if (errorWizardStatus) errorWizardStatus.textContent = quantity.reason || "Ingresa una cantidad de cajas válida";
    errorBoxesInput.focus();
    return;
  }
  if (!errorTypeSelect.value) {
    if (errorWizardStatus) errorWizardStatus.textContent = "Selecciona el tipo de error";
    return;
  }
  setWizardStep(2);
});

errorWizardBack?.addEventListener("click", () => {
  setWizardStep(1);
});

function setErrorModalStatus(msg) {
  if (errorModalStatus) errorModalStatus.textContent = msg;
}

function addPendingError() {
  const selectedLoad = errorModalState.loads[errorModalState.selectedLoadIndex] || null;
  if (!selectedLoad || !errorModalState.selectedPallet) {
    setErrorModalStatus("Selecciona carga y pallet para registrar el error");
    return;
  }

  if (errorModalState.selectedPallet > selectedLoad.totalTickets) {
    setErrorModalStatus(`El pallet máximo para la carga ${selectedLoad.index + 1} es ${selectedLoad.totalTickets}`);
    if (errorPalletInputEl) errorPalletInputEl.focus();
    return;
  }

  const product = findProductByCode(errorCodeInput.value);
  if (!product) {
    setErrorModalStatus("Código no encontrado — volvé al paso anterior");
    return;
  }

  const quantity = parseErrorQuantity(errorBoxesInput.value, product);
  if (!quantity.valid) {
    setErrorModalStatus(`${quantity.reason || "Cantidad de cajas inválida"} — volvé al paso anterior`);
    return;
  }

  if (!errorTypeSelect.value) {
    setErrorModalStatus("Tipo de error no seleccionado — volvé al paso anterior");
    return;
  }

  if (!errorPickingSelect.value) {
    setErrorModalStatus("Selecciona el picking");
    return;
  }

  const item = normalizeErrorItem({
    camion: camionSelect.value,
    cargaIndex: selectedLoad.index,
    cargaControlada: selectedLoad.numeroCarga,
    pallet: errorModalState.selectedPallet,
    codigo: product.codigo,
    descripcion: product.descripcion,
    cantidadCajas: quantity.notationQuantity,
    cantidadCajasEnteras: quantity.boxes,
    cantidadUnidadesSueltas: quantity.looseUnits,
    unidadesPorCaja: quantity.unitsPerBox,
    valorCaja: product.valorCaja,
    valorError: quantity.value,
    tipoError: errorTypeSelect.value,
    picking: errorPickingSelect.value,
  });

  if (errorModalState.editId) {
    const existingIndex = state.pendingErrors.findIndex(e => e.id === errorModalState.editId);
    if (existingIndex !== -1) {
      const existingId = state.pendingErrors[existingIndex].id;
      item.id = existingId; // Keep same ID
      state.pendingErrors[existingIndex] = item;
      saveStatus.textContent = `Error actualizado: carga ${selectedLoad.index + 1}, pallet ${item.pallet}`;
    }
  } else {
    state.pendingErrors.push(item);
  }

  renderErrorItemsList();
  
  // Close the modal directly to make it faster
  closeErrorModal();
  clearErrorEntryInputs({ keepSelection: false });
}

function getCurrentScopeKey() {
  return buildPreventaScopeKey({
    sucursal: sucursalSelect.value,
    fechaPreventa: dashboardDateInput.value,
  });
}

async function refreshPreventaScopeData({ announceMissing = false, preserveSelection = false } = {}) {
  const sucursal = cleanString(sucursalSelect.value).toUpperCase();
  const fechaPreventa = cleanString(dashboardDateInput.value);
  const requestScopeKey = buildPreventaScopeKey({ sucursal, fechaPreventa });
  let appliedSnapshot = false;

  if (!preserveSelection) {
    appliedSnapshot = hydratePreventaScopeSnapshot({ sucursal, fechaPreventa });
    if (!appliedSnapshot) {
      clearSelectedPreventaTrip();
      state.preventaScopeData = buildEmptyPreventaScopeData();
      updateCamiones();
      syncPreventaGateState();
      updateStepper();
    }
  }

  if (!sucursal || !fechaPreventa) {
    return;
  }

  try {
    const analyses = await getPreventaAnalysesForScope({ sucursal, fechaPreventa });
    if (requestScopeKey !== getCurrentScopeKey()) {
      return;
    }
    state.preventaScopeData = buildPreventaScopeData(analyses);
    persistPreventaScopeSnapshot(requestScopeKey, analyses);
  } catch {
    if (requestScopeKey !== getCurrentScopeKey()) {
      return;
    }
    if (!preserveSelection && !appliedSnapshot) {
      state.preventaScopeData = buildEmptyPreventaScopeData();
    }
  }

  updateCamiones();
  syncPreventaGateState();
  updateStepper();

  const scopeKey = getCurrentScopeKey();
  if (state.preventaScopeData.hasPreventa) {
    state.missingPreventaNoticeKey = "";
    return;
  }

  if (!announceMissing || state.editingId || state.missingPreventaNoticeKey === scopeKey) {
    return;
  }

  state.missingPreventaNoticeKey = scopeKey;
  await openFloatingModal({
    eyebrow: "Advertencia",
    title: "Primero debes cargar la preventa",
    messageHtml: `
      <p>No hay preventa registrada para la sucursal <strong>${escapeHtml(sucursal)}</strong> en la fecha <strong>${escapeHtml(formatDisplayDate(fechaPreventa))}</strong>.</p>
      <p>Comunícate con <strong>Brian Mayorga</strong> para que te indique cómo subir la preventa antes de registrar muestras.</p>
    `,
    confirmText: "Entendido",
    showCancel: false,
  });
}

function openCalendar() {
  dashboardDatePopover.hidden = false;
  dashboardDateButton.setAttribute("aria-expanded", "true");
}

function closeCalendar() {
  dashboardDatePopover.hidden = true;
  dashboardDateButton.setAttribute("aria-expanded", "false");
}

function setSelectedDate(value, { close = true, refreshPreventa = true } = {}) {
  dashboardDateInput.value = value;
  dashboardDateLabel.textContent = formatDisplayDate(value);
  persistSelectedDate(value);
  state.primerViajeDecisionKey = "";
  state.preventaAutofillKey = "";
  clearSelectedPreventaTrip();
  calendarCursor = parseDateParts(value);
  renderCalendar();
  renderRecords();
  if (close) {
    closeCalendar();
  }
  if (refreshPreventa) {
    void refreshPreventaScopeData({ announceMissing: close });
  }
}

function renderCalendar() {
  if (!calendarCursor) {
    calendarCursor = parseDateParts(dashboardDateInput.value || getToday());
  }

  const year = calendarCursor.getFullYear();
  const month = calendarCursor.getMonth();
  const firstDay = new Date(year, month, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const startDate = new Date(year, month, 1 - startOffset);
  const selectedValue = dashboardDateInput.value;
  const todayValue = getToday();

  calendarTitle.textContent = formatMonthTitle(firstDay);
  calendarGrid.innerHTML = "";

  for (let index = 0; index < 42; index += 1) {
    const date = new Date(startDate);
    date.setDate(startDate.getDate() + index);
    const value = toIsoDate(date);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "calendar-day";
    button.textContent = String(date.getDate());
    button.dataset.value = value;

    if (date.getMonth() !== month) {
      button.classList.add("is-outside");
    }
    if (value === todayValue) {
      button.classList.add("is-today");
    }
    if (value === selectedValue) {
      button.classList.add("is-selected");
    }

    button.addEventListener("click", () => {
      setSelectedDate(value);
    });

    calendarGrid.appendChild(button);
  }
}

function updateRoleUI() {
  if (!sucursalSelect.value && sucursalSelect.options.length > 0) {
    sucursalSelect.value = sucursalSelect.options[0].value;
  }
  rebuildCustomSelect(sucursalSelect);
  syncSucursalScopeUI();
  updateCamiones();
}

function ensureSamplesScreenAccess() {
  const role = window.MUESTRAS_SESSION?.normalizeRoleCode?.(state.session?.rol || state.role || "expedicion") || "expedicion";
  if (role === "jefe") {
    redirectToMenu();
    return false;
  }
  if (!SAMPLE_ALLOWED_ROLES.has(role)) {
    redirectToMenu();
    return false;
  }
  return true;
}

function clearSelectedPreventaTrip({ preserveTruckSelection = false } = {}) {
  state.selectedPreventaTripCode = "";
  state.selectedPreventaTripKind = "";
  state.selectedPreventaTruckType = "";
  state.expandedTruckKey = "";
  tipoViajeSelect.value = "";
  if (!preserveTruckSelection) {
    camionSelect.value = "";
  }
  if (selectedTripField) {
    selectedTripField.hidden = true;
  }
  if (selectedTripLabel) {
    selectedTripLabel.textContent = "Sin viaje seleccionado";
  }
  if (preventaOriginField) {
    preventaOriginField.hidden = true;
  }
  if (preventaOriginLabel) {
    preventaOriginLabel.textContent = "Sin datos de preventa";
  }
  renderPreventaTruckLists();
}

function setPreventaOriginDisplay(originText = "") {
  const normalized = cleanString(originText);
  if (!preventaOriginField || !preventaOriginLabel) {
    return;
  }
  preventaOriginField.hidden = !normalized;
  preventaOriginLabel.textContent = normalized || "Sin datos de preventa";
}

function getTripRecordsForCurrentSelection() {
  const analyses = state.preventaScopeData?.analyses || {};
  const camion = cleanString(camionSelect.value);
  const tripCode = cleanString(state.selectedPreventaTripCode).toUpperCase();
  if (!camion || !tripCode) {
    return [];
  }
  return getFlattenedPreventaRecords(analyses)
    .filter((record) => cleanString(record?.camionBase) === camion)
    .filter((record) => cleanString(record?.camViaje).toUpperCase() === tripCode);
}

function buildPreventaOriginText(records = []) {
  const tripCode = cleanString(state.selectedPreventaTripCode).toUpperCase();
  const sourceLabels = Array.from(new Set(
    records.map((record) => cleanString(record?.sourceLabel)).filter(Boolean)
  ));
  const originLabel = sourceLabels.length
    ? sourceLabels.join(" · ")
    : (state.selectedPreventaTruckType === "cross_docking" ? "Crossdocking" : "Preventa local");
  if (!tripCode) {
    return "";
  }
  return `Preventa · Viaje ${tripCode} · ${originLabel}`;
}

function syncPreventaGateState() {
  const hasPreventa = Boolean(state.preventaScopeData?.hasPreventa);
  const canContinue = hasPreventa || Boolean(state.editingId);
  const historicalLocked = isHistoricalMonthLocked(dashboardDateInput.value);
  dashboardDateButton.classList.toggle("is-preventa-ready", hasPreventa);
  dashboardDateButton.classList.toggle("is-preventa-missing", !hasPreventa && Boolean(dashboardDateInput.value) && !state.editingId);

  if (preventaGateStatus) {
    preventaGateStatus.classList.remove("is-ready", "is-warning");
    if (!dashboardDateInput.value) {
      preventaGateStatus.textContent = "Selecciona una fecha de preventa para continuar.";
    } else if (historicalLocked) {
      preventaGateStatus.textContent = "Ese mes ya está cerrado. Solo un admin puede registrar, editar o eliminar muestras en fechas anteriores.";
      preventaGateStatus.classList.add("is-warning");
    } else if (hasPreventa) {
      preventaGateStatus.textContent = "Preventa cargada para esta fecha. Ya puedes registrar muestras.";
      preventaGateStatus.classList.add("is-ready");
    } else if (state.editingId) {
      preventaGateStatus.textContent = "Registro histórico abierto. Puedes editarlo aunque esa fecha no tenga preventa cargada.";
    } else {
      preventaGateStatus.textContent = "No hay preventa cargada para esta fecha. Comunícate con Brian Mayorga para que te indique cómo subirla.";
      preventaGateStatus.classList.add("is-warning");
    }
  }

  const shouldDisable = !canContinue || historicalLocked;
  camionLocalSelect.disabled = shouldDisable;
  camionCrossSelect.disabled = shouldDisable;
  camionSelect.disabled = shouldDisable;
  addLoadButton.disabled = shouldDisable;
  detectoErroresSelect.disabled = shouldDisable;
  tipoMuestraSelect.disabled = shouldDisable;
  manageErrorsButton.disabled = shouldDisable;
  if (errorCodeLookupButton) {
    errorCodeLookupButton.disabled = shouldDisable;
  }
  errorButtons.forEach((button) => {
    button.disabled = shouldDisable;
  });
  loadsContainer
    ?.querySelectorAll('input, button')
    .forEach((element) => {
      if (element === addLoadButton) {
        return;
      }
      element.disabled = shouldDisable;
    });
  syncSubmitButtonState();
  rebuildCustomSelect(camionLocalSelect);
  rebuildCustomSelect(camionCrossSelect);
  rebuildCustomSelect(camionSelect);
  updateStepper();
}

function buildTruckOptionConfig(truck) {
  const tripMap = getCurrentRecordedTripMap({ truckType: truck?.truckType });
  const registeredTrips = tripMap.get(truck.camion) || {
    tripCodes: new Set(),
    tripTypes: new Set(),
  };
  const truckTrips = Array.isArray(truck.trips) ? truck.trips : [];
  const totalTrips = truckTrips.length;

  const recordedTripCodeSet = new Set(
    truckTrips
      .map((trip) => cleanString(trip?.camViaje).toUpperCase())
      .filter((tripCode) => registeredTrips.tripCodes.has(tripCode))
  );

  let recordedCount = recordedTripCodeSet.size;
  if (!recordedCount && registeredTrips.tripTypes.size > 0) {
    const firstTrips = truckTrips.filter((trip) => trip.tripKind !== "reload");
    const reloadTrips = truckTrips.filter((trip) => trip.tripKind === "reload");
    if (registeredTrips.tripTypes.has("Primer") && firstTrips.length) {
      recordedCount += 1;
    }
    if (registeredTrips.tripTypes.has("Segundo") && reloadTrips.length === 1) {
      recordedCount += 1;
    }
  }

  const isFullyRecorded = totalTrips > 0 && recordedCount >= totalTrips;
  const isPartiallyRecorded = recordedCount > 0 && !isFullyRecorded;

  return {
    value: truck.camion,
    label: truck.camion,
    dataset: {
      recorded: isFullyRecorded ? "true" : "",
      partialRecorded: isPartiallyRecorded ? "true" : "",
      recordedTrips: String(recordedCount),
      tripCount: String(totalTrips),
    },
  };
}

function syncNativeTruckSelection(camion = "", truckType = "normal") {
  camionSelect.value = camion;
  if (truckType === "cross_docking") {
    camionCrossSelect.value = camion;
    camionLocalSelect.value = "";
  } else {
    camionLocalSelect.value = camion;
    camionCrossSelect.value = "";
  }
  rebuildCustomSelect(camionLocalSelect);
  rebuildCustomSelect(camionCrossSelect);
  rebuildCustomSelect(camionSelect);
}

function getTruckFilterValue() {
  return cleanString(camionSearchInput?.value).toUpperCase();
}

function syncTruckFilterButtons() {
  truckFilterButtons.forEach((button) => {
    const active = button.dataset.truckFilter === state.truckGroupFilter;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

function setTruckGroupFilter(filter = "local") {
  const normalized = filter === "cross" ? "cross" : "local";
  if (state.truckGroupFilter === normalized) {
    return;
  }
  state.truckGroupFilter = normalized;
  state.expandedTruckKey = "";
  syncTruckFilterButtons();
  renderPreventaTruckLists();
}

function truckMatchesFilter(truck, filterValue = "") {
  const camion = cleanString(truck?.camion).toUpperCase();
  if (!filterValue) {
    return true;
  }
  return camion.includes(filterValue);
}

function getTruckVisualStatus(truck) {
  const config = buildTruckOptionConfig(truck);
  return {
    isRecorded: config.dataset.recorded === "true",
    isPartialRecorded: config.dataset.partialRecorded === "true",
    recordedTrips: Number(config.dataset.recordedTrips || 0),
    tripCount: Number(config.dataset.tripCount || 0),
  };
}

function canAnimateTruckReveal() {
  return Boolean(window.gsap && window.ScrollTrigger)
    && !window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
}

function cleanupTruckRevealAnimations() {
  if (state.truckRevealFrame) {
    window.cancelAnimationFrame(state.truckRevealFrame);
    state.truckRevealFrame = 0;
  }
  if (!Array.isArray(state.truckRevealTriggers) || !state.truckRevealTriggers.length) {
    return;
  }
  state.truckRevealTriggers.forEach((trigger) => trigger?.kill?.());
  state.truckRevealTriggers = [];
}

function animateVisibleTruckRows() {
  cleanupTruckRevealAnimations();

  if (!canAnimateTruckReveal()) {
    return;
  }

  state.truckRevealFrame = window.requestAnimationFrame(() => {
    state.truckRevealFrame = window.requestAnimationFrame(() => {
      state.truckRevealFrame = 0;
      window.gsap.registerPlugin(window.ScrollTrigger);

      const stepTwoBody = form?.querySelector('[data-step-section="2"] .section-body');
      if (!stepTwoBody || stepTwoBody.offsetParent === null) {
        return;
      }

      const activeList = state.truckGroupFilter === "cross" ? crossTruckList : localTruckList;
      const rows = Array.from(activeList?.querySelectorAll(".truck-row-wrap") || []);
      if (!rows.length) {
        return;
      }

      const showRows = (batch, yFrom = 24) => {
        window.gsap.fromTo(
          batch,
          { autoAlpha: 0, y: yFrom },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.28,
            stagger: 0.055,
            ease: "power2.out",
            overwrite: true,
          }
        );
      };
      const hideRows = (batch, yTo = -16) => {
        window.gsap.to(batch, {
          autoAlpha: 0,
          y: yTo,
          duration: 0.18,
          stagger: 0.025,
          ease: "power2.out",
          overwrite: true,
        });
      };

      window.gsap.set(rows, { autoAlpha: 0 });
      state.truckRevealTriggers = window.ScrollTrigger.batch(rows, {
        start: "top 98%",
        end: "bottom 2%",
        interval: 0.08,
        batchMax: 6,
        onEnter: (batch) => showRows(batch, 24),
        onEnterBack: (batch) => showRows(batch, -16),
        onLeave: (batch) => hideRows(batch, -16),
        onLeaveBack: (batch) => hideRows(batch, 24),
      });
      window.ScrollTrigger.refresh();
    });
  });
}

function buildTripSublist(truck, truckType, lastSample, tripOptions) {
  const sublist = document.createElement("div");
  sublist.className = "trip-sublist";

  tripOptions.forEach((trip) => {
    const tripButton = document.createElement("button");
    tripButton.type = "button";
    tripButton.className = "trip-subrow";
    const isSelected = cleanString(camionSelect.value) === cleanString(truck.camion);
    const tripSelected = isSelected && cleanString(state.selectedPreventaTripCode).toUpperCase() === cleanString(trip.camViaje).toUpperCase();
    tripButton.classList.toggle("is-selected", tripSelected);
    const originLabel = cleanString(trip.origin);
    const loads = Number(trip.loadsCount || 0);
    const tickets = Number(trip.ticketsTotal || 0);
    const tripMeta = [
      `${loads} carga${loads === 1 ? "" : "s"}`,
      `${tickets} ticket${tickets === 1 ? "" : "s"}`,
      `<span class="truck-last-sample is-${escapeHtml(lastSample.tone)}">${escapeHtml(lastSample.label)}</span>`,
      originLabel ? `Origen ${originLabel}` : "",
    ].filter(Boolean).join(" · ");
    tripButton.innerHTML = `
      <div class="trip-subrow-main">
        <span class="trip-subrow-label">Viaje ${escapeHtml(cleanString(trip.camViaje).toUpperCase())}</span>
        <span class="trip-subrow-meta">${tripMeta}</span>
      </div>
      <span class="trip-subrow-check">${tripSelected ? "✓" : ""}</span>
    `;
    tripButton.addEventListener("click", async () => {
      if (trip.isRecorded) {
        await warnRecordedTripSelection({
          camion: truck.camion,
          tripCode: trip.camViaje,
          tripType: trip.tripKind === "reload" ? "Segundo" : "Primer",
          existingRecord: trip.existingRecord,
        });
        return;
      }
      syncNativeTruckSelection(truck.camion, truckType);
      state.expandedTruckKey = "";
      await applyPreventaTripSelection({ camion: truck.camion, truckType, trip });
      renderPreventaTruckLists();
      updateStepper();
    });
    sublist.appendChild(tripButton);
  });

  return sublist;
}

function buildTruckListRow(truck, truckType = "normal") {
  const wrapper = document.createElement("div");
  wrapper.className = "truck-row-wrap";

  const tripOptions = buildTripOptionsFromTruck(truck);
  const hasMultipleTrips = tripOptions.length > 1;
  const visualStatus = getTruckVisualStatus(truck);
  const isSelected = cleanString(camionSelect.value) === cleanString(truck.camion);
  const expandKey = `${truckType}:${cleanString(truck.camion)}`;
  const isExpanded = state.expandedTruckKey === expandKey;
  const singleTrip = tripOptions[0] || null;
  const singleTripTickets = singleTrip ? Number(singleTrip.ticketsTotal || 0) : 0;
  const singleTripLoads = singleTrip ? Number(singleTrip.loadsCount || 0) : 0;
  const totalLoads = tripOptions.reduce((sum, trip) => sum + Number(trip.loadsCount || 0), 0);
  const totalTickets = tripOptions.reduce((sum, trip) => sum + Number(trip.ticketsTotal || 0), 0);
  const lastSample = getTruckLastSampleInfo(truck.camion);
  const lastSampleBadge = `<span class="truck-last-sample is-${escapeHtml(lastSample.tone)}">${escapeHtml(lastSample.label)}</span>`;

  wrapper.classList.toggle("is-selected", isSelected);
  wrapper.classList.toggle("is-expanded", isExpanded);

  const rowButton = document.createElement("button");
  rowButton.type = "button";
  rowButton.className = "truck-row-button";
  rowButton.innerHTML = `
    <div class="truck-row-main">
      <span class="truck-row-number">${escapeHtml(truck.camion)}</span>
      ${truckType === "cross_docking" && singleTrip?.origin ? `<span class="truck-row-origin">${escapeHtml(singleTrip.origin)}</span>` : ""}
      ${!hasMultipleTrips && singleTrip ? `<span class="truck-row-meta">${singleTripLoads} carga${singleTripLoads === 1 ? "" : "s"} · ${singleTripTickets} tickets ${lastSampleBadge}</span>` : ""}
      ${hasMultipleTrips ? `<span class="truck-row-meta">${totalLoads} cargas · ${totalTickets} tickets ${lastSampleBadge}</span>` : ""}
    </div>
    <div class="truck-row-side"></div>
  `;

  const side = rowButton.querySelector(".truck-row-side");
  if (visualStatus.isRecorded) {
    const badge = document.createElement("span");
    badge.className = "truck-status-badge is-recorded";
    badge.textContent = "Revisado";
    side.appendChild(badge);
  } else if (visualStatus.isPartialRecorded) {
    const badge = document.createElement("span");
    badge.className = "truck-status-badge is-partial";
    badge.textContent = `${visualStatus.recordedTrips}/${visualStatus.tripCount} viajes`;
    side.appendChild(badge);
  }

  if (hasMultipleTrips) {
    const badge = document.createElement("span");
    badge.className = "truck-multi-badge";
    badge.textContent = `${tripOptions.length} viajes`;
    side.appendChild(badge);
  }

  const chevron = document.createElement("span");
  chevron.className = "truck-row-chevron";
  chevron.textContent = hasMultipleTrips ? (isExpanded ? "▾" : "▸") : (isSelected ? "✓" : "▸");
  side.appendChild(chevron);

  rowButton.addEventListener("click", async () => {
    if (!tripOptions.length) {
      return;
    }

    if (hasMultipleTrips) {
      const willExpand = !wrapper.classList.contains("is-expanded");
      state.expandedTruckKey = willExpand ? expandKey : "";
      wrapper.classList.toggle("is-expanded", willExpand);
      chevron.textContent = willExpand ? "▾" : "▸";

      if (willExpand) {
        const sublist = buildTripSublist(truck, truckType, lastSample, tripOptions);
        sublist.style.overflow = "hidden";
        wrapper.appendChild(sublist);
        if (window.gsap) {
          window.gsap.from(sublist, {
            height: 0,
            autoAlpha: 0,
            duration: 0.3,
            ease: "power3.out",
            onComplete: () => { sublist.style.overflow = ""; },
            clearProps: "height,opacity,visibility",
          });
        }
      } else {
        const sublist = wrapper.querySelector(".trip-sublist");
        if (sublist) {
          if (window.gsap) {
            sublist.style.overflow = "hidden";
            window.gsap.to(sublist, {
              height: 0,
              autoAlpha: 0,
              duration: 0.2,
              ease: "power2.in",
              onComplete: () => sublist.remove(),
            });
          } else {
            sublist.remove();
          }
        }
      }
      return;
    }

    if (singleTrip?.isRecorded) {
      await warnRecordedTripSelection({
        camion: truck.camion,
        tripCode: singleTrip.camViaje,
        tripType: singleTrip.tripKind === "reload" ? "Segundo" : "Primer",
        existingRecord: singleTrip.existingRecord,
      });
      return;
    }

    syncNativeTruckSelection(truck.camion, truckType);
    state.expandedTruckKey = "";
    await applyPreventaTripSelection({ camion: truck.camion, truckType, trip: singleTrip });
    renderPreventaTruckLists();
    updateStepper();
  });

  wrapper.appendChild(rowButton);

  if (hasMultipleTrips && isExpanded) {
    wrapper.appendChild(buildTripSublist(truck, truckType, lastSample, tripOptions));
  }

  return wrapper;
}

function renderPreventaTruckGroup(container, countEl, sectionEl, trucks = [], truckType = "normal") {
  if (!container || !countEl || !sectionEl) {
    return 0;
  }

  const filterValue = getTruckFilterValue();
  const filtered = trucks.filter((truck) => truckMatchesFilter(truck, filterValue));
  container.innerHTML = "";
  countEl.textContent = String(filtered.length);
  sectionEl.hidden = filtered.length === 0;

  filtered.forEach((truck) => {
    container.appendChild(buildTruckListRow(truck, truckType));
  });

  return filtered.length;
}

function renderPreventaTruckLists() {
  cleanupTruckRevealAnimations();

  const scope = state.preventaScopeData || buildEmptyPreventaScopeData();
  const localCount = renderPreventaTruckGroup(localTruckList, localTruckCount, localTruckGroup, scope.localTrucks || [], "normal");
  const crossCount = renderPreventaTruckGroup(crossTruckList, crossTruckCount, crossTruckGroup, scope.crossTrucks || [], "cross_docking");

  if (state.truckGroupFilter === "cross") {
    if (localTruckGroup) localTruckGroup.hidden = true;
  } else {
    if (crossTruckGroup) crossTruckGroup.hidden = true;
  }

  const visibleCount = state.truckGroupFilter === "cross" ? crossCount : localCount;
  if (truckListEmptyState) {
    truckListEmptyState.hidden = visibleCount > 0;
  }

  animateVisibleTruckRows();
}

function updateCamiones() {
  const scope = state.preventaScopeData || buildEmptyPreventaScopeData();
  const normal = Array.isArray(scope.localTrucks) ? scope.localTrucks : [];
  const crossDocking = Array.isArray(scope.crossTrucks) ? scope.crossTrucks : [];
  const hasCrossDocking = crossDocking.length > 0;
  const currentLocal = camionLocalSelect.value;
  const currentCross = camionCrossSelect.value;
  const currentCamion = camionSelect.value;

  fillSelect(
    camionLocalSelect,
    [{ camion: "" }, ...normal],
    (truck) => truck.camion
      ? buildTruckOptionConfig(truck)
      : { value: "", label: "Seleccionar camión local" },
    { sort: false }
  );
  rebuildCustomSelect(camionLocalSelect);

  fillSelect(
    camionCrossSelect,
    [{ camion: "" }, ...crossDocking],
    (truck) => truck.camion
      ? buildTruckOptionConfig(truck)
      : { value: "", label: "Seleccionar camión CrossDocking" },
    { sort: false }
  );

  fillSelect(
    camionSelect,
    [{ camion: "" }, ...normal, ...crossDocking],
    (truck) => truck.camion
      ? buildTruckOptionConfig(truck)
      : { value: "", label: "Seleccionar camión" },
    { sort: false }
  );

  if (Array.from(camionLocalSelect.options).some((option) => option.value === currentLocal)) {
    camionLocalSelect.value = currentLocal;
  }
  if (Array.from(camionCrossSelect.options).some((option) => option.value === currentCross)) {
    camionCrossSelect.value = currentCross;
  }
  if (Array.from(camionSelect.options).some((option) => option.value === currentCamion)) {
    camionSelect.value = currentCamion;
  } else {
    camionSelect.value = "";
  }

  rebuildCustomSelect(camionLocalSelect);
  rebuildCustomSelect(camionCrossSelect);
  rebuildCustomSelect(camionSelect);

  if (state.truckGroupFilter === "local" && !normal.length && crossDocking.length) {
    state.truckGroupFilter = "cross";
  } else if (state.truckGroupFilter === "cross" && !crossDocking.length && normal.length) {
    state.truckGroupFilter = "local";
  }

  syncTruckFilterButtons();
  syncCamionSelectorsLayout(hasCrossDocking);
  renderPreventaTruckLists();
}

function syncCamionSelectorsLayout(hasCrossDocking) {
  if (camionCrossField) {
    camionCrossField.hidden = !hasCrossDocking;
  }
  if (camionDualGrid) {
    camionDualGrid.classList.toggle("only-local", !hasCrossDocking);
  }
  if (!hasCrossDocking) {
    camionCrossSelect.value = "";
    rebuildCustomSelect(camionCrossSelect);
  }
}

function sortCamionOptions(select) {
  const options = Array.from(select.options).slice(1);
  options.sort((left, right) => {
    const leftNum = Number(left.value);
    const rightNum = Number(right.value);
    const bothNumeric = Number.isFinite(leftNum) && Number.isFinite(rightNum);
    if (bothNumeric) {
      return leftNum - rightNum;
    }
    return left.value.localeCompare(right.value, "es");
  });
  options.forEach((option) => select.appendChild(option));
}

function ensureCamionOptionExists(select, value, config = {}) {
  const normalizedValue = cleanString(value);
  if (!select || !normalizedValue) {
    return;
  }
  if (Array.from(select.options).some((option) => option.value === normalizedValue)) {
    return;
  }
  const option = document.createElement("option");
  option.value = normalizedValue;
  option.textContent = config.label || normalizedValue;
  if (config.dataset && typeof config.dataset === "object") {
    Object.entries(config.dataset).forEach(([key, itemValue]) => {
      if (itemValue !== undefined && itemValue !== null && itemValue !== "") {
        option.dataset[key] = String(itemValue);
      }
    });
  }
  select.appendChild(option);
}

function buildFallbackCamionesCatalog(codigoSucursal) {
  const base = Array.isArray(window.APP_DATA?.camionesPorSucursal?.[codigoSucursal])
    ? window.APP_DATA.camionesPorSucursal[codigoSucursal]
    : [];
  const cross = Array.isArray(window.APP_DATA?.crossDockingCamionesPorSucursal?.[codigoSucursal])
    ? window.APP_DATA.crossDockingCamionesPorSucursal[codigoSucursal]
    : [];
  return {
    normal: Array.from(new Set(base.map((item) => String(item || "").trim()).filter(Boolean))),
    crossDocking: Array.from(new Set(cross.map((item) => String(item || "").trim()).filter(Boolean))),
  };
}

async function refreshCamionesCatalog(codigoSucursal) {
  const normalizedSucursal = String(codigoSucursal || "").trim().toUpperCase();
  if (!normalizedSucursal) {
    return;
  }
  try {
    const payload = await requestApi(`/api/camiones?sucursal=${encodeURIComponent(normalizedSucursal)}`, { method: "GET" });
    const normal = Array.isArray(payload?.camiones?.normal)
      ? payload.camiones.normal.map((item) => String(item?.numeroCamion || "").trim()).filter(Boolean)
      : [];
    const crossDocking = Array.isArray(payload?.camiones?.crossDocking)
      ? payload.camiones.crossDocking.map((item) => String(item?.numeroCamion || "").trim()).filter(Boolean)
      : [];
    state.camionesCatalogBySucursal[normalizedSucursal] = {
      normal: Array.from(new Set(normal)),
      crossDocking: Array.from(new Set(crossDocking)),
    };
  } catch {
    state.camionesCatalogBySucursal[normalizedSucursal] = buildFallbackCamionesCatalog(normalizedSucursal);
  }
}

async function refreshPickingsCatalog(codigoSucursal) {
  const normalizedSucursal = String(codigoSucursal || "").trim().toUpperCase();
  if (!normalizedSucursal) {
    return;
  }
  try {
    const payload = await requestApi(
      `/api/sucursales?include=pickings&sucursal=${encodeURIComponent(normalizedSucursal)}`,
      { method: "GET" }
    );
    const pickings = Array.isArray(payload?.pickings)
      ? payload.pickings
          .filter((item) => String(item?.sucursalCodigo || "").trim().toUpperCase() === normalizedSucursal)
          .map((item) => String(item?.nombre || "").trim())
          .filter(Boolean)
      : [];
    state.pickingsBySucursal[normalizedSucursal] = Array.from(new Set(pickings)).sort((a, b) => a.localeCompare(b, "es"));
  } catch {
    state.pickingsBySucursal[normalizedSucursal] = getPickingsForSucursal(normalizedSucursal);
  }
}

function createLoadItem(load = { numeroCarga: "", ticketsCarga: "", checkedTickets: [] }) {
  const item = document.createElement("div");
  item.className = "load-card";
  const numCarga = escapeHtml(load.numeroCarga || "");
  const numTickets = escapeHtml(load.ticketsCarga || "");
  item.innerHTML = `
    <div class="load-card-top">
      <div class="load-card-id">
        <span class="load-card-label">Carga</span>
        <strong class="load-card-number">${numCarga || "—"}</strong>
      </div>
      <div class="load-card-ticket-meta">
        <strong class="ticket-progress-count" data-ticket-count>0/${numTickets || "0"} tickets</strong>
        <button type="button" class="ticket-action-button" data-toggle-all>Marcar todos</button>
      </div>
    </div>
    <div class="ticket-progress">
      <div class="ticket-dots" data-ticket-dots></div>
    </div>
    <!-- Inputs ocultos para collectLoads() y renderTicketDots() -->
    <input type="hidden" name="numeroCarga" value="${numCarga}" />
    <input type="hidden" name="ticketsCarga" value="${numTickets}" />
  `;
  const totalTickets = parseTicketCount(load.ticketsCarga);
  const checkedTickets = normalizeCheckedTickets(load.checkedTickets, totalTickets);
  item.dataset.checkedTickets = checkedTickets.join(",");
  renderTicketDots(item);
  return item;
}

function ensureAtLeastOneLoad() {
  if (!loadsContainer.children.length) {
    loadsContainer.appendChild(createLoadItem());
  }
  syncLoadButtons();
  renumberLoads();
}

function syncLoadButtons() {
  const removeButtons = loadsContainer.querySelectorAll("[data-remove-load]");
  removeButtons.forEach((button) => {
    button.disabled = loadsContainer.children.length === 1;
  });
}

function renumberLoads() {
  return;
}

function getStoredCheckedTickets(card, maxTicket) {
  return normalizeCheckedTickets(card.dataset.checkedTickets, maxTicket);
}

function setStoredCheckedTickets(card, checkedTickets) {
  card.dataset.checkedTickets = checkedTickets.join(",");
}

function renderTicketDots(card) {
  const ticketsInput = card.querySelector('input[name="ticketsCarga"]');
  const dotsContainer = card.querySelector("[data-ticket-dots]");
  const countLabel = card.querySelector("[data-ticket-count]");
  const toggleAllButton = card.querySelector("[data-toggle-all]");
  if (!ticketsInput || !dotsContainer || !countLabel) {
    return;
  }

  const totalTickets = parseTicketCount(ticketsInput.value);
  const checkedTickets = getStoredCheckedTickets(card, totalTickets);
  setStoredCheckedTickets(card, checkedTickets);

  countLabel.textContent = `${checkedTickets.length}/${totalTickets} tickets`;
  if (toggleAllButton) {
    const allChecked = totalTickets > 0 && checkedTickets.length === totalTickets;
    toggleAllButton.disabled = totalTickets === 0;
    toggleAllButton.textContent = allChecked ? "Desmarcar todos" : "Marcar todos";
    toggleAllButton.classList.toggle("is-clear-mode", allChecked);
    toggleAllButton.classList.toggle("is-mark-mode", !allChecked);
  }
  card.classList.toggle("is-complete", totalTickets > 0 && checkedTickets.length === totalTickets);
  card.classList.toggle("is-incomplete", totalTickets > 0 && checkedTickets.length < totalTickets);
  dotsContainer.classList.toggle("two-rows", totalTickets > 15 && totalTickets <= 30);
  dotsContainer.classList.toggle("compact", totalTickets > 30);

  dotsContainer.innerHTML = "";
  if (totalTickets === 0) {
    return;
  }

  const checkedSet = new Set(checkedTickets);
  const fragment = document.createDocumentFragment();
  for (let ticket = 1; ticket <= totalTickets; ticket += 1) {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "ticket-dot";
    dot.dataset.ticketToggle = "true";
    dot.dataset.ticketNumber = String(ticket);
    dot.textContent = String(ticket);
    const marked = checkedSet.has(ticket);
    dot.classList.toggle("is-marked", marked);
    dot.setAttribute("aria-pressed", marked ? "true" : "false");
    fragment.appendChild(dot);
  }
  dotsContainer.appendChild(fragment);
}

function collectLoads() {
  return Array.from(loadsContainer.querySelectorAll(".load-card")).map((card) => {
    const numeroCarga = card.querySelector('input[name="numeroCarga"]').value.trim();
    const ticketsCarga = card.querySelector('input[name="ticketsCarga"]').value.trim();
    const totalTickets = parseTicketCount(ticketsCarga);
    const checkedTickets = getStoredCheckedTickets(card, totalTickets);
    return { numeroCarga, ticketsCarga, checkedTickets };
  });
}

function hasMeaningfulLoadsInForm() {
  return collectLoads().some((load) => (
    cleanString(load.numeroCarga)
    || parseTicketCount(load.ticketsCarga || 0) > 0
    || (Array.isArray(load.checkedTickets) && load.checkedTickets.length > 0)
  ));
}

function replaceLoadsInForm(loads = []) {
  loadsContainer.innerHTML = "";
  loads.forEach((load) => {
    loadsContainer.appendChild(createLoadItem(load));
  });
  ensureAtLeastOneLoad();
  updateStepper();
}

function getTotalTickets(loads) {
  return loads.reduce((sum, load) => sum + Number(load.ticketsCarga || 0), 0);
}

function isRecordLocked(record) {
  const role = String(state.session?.rol || state.role || "").toLowerCase();
  if (role === "admin") {
    return false;
  }
  if (!record?.createdAt) {
    return false;
  }
  const createdAtMs = new Date(record.createdAt).getTime();
  if (Number.isNaN(createdAtMs)) {
    return false;
  }
  const windowMs = EDIT_WINDOW_HOURS * 60 * 60 * 1000;
  return Date.now() - createdAtMs >= windowMs;
}

function canCurrentUserDeleteRecords() {
  const role = String(state.session?.rol || state.role || "").toLowerCase();
  return SAMPLE_ALLOWED_ROLES.has(role);
}

function getRecordSortValue(record) {
  const createdAtMs = new Date(record?.createdAt || "").getTime();
  if (!Number.isNaN(createdAtMs)) {
    return createdAtMs;
  }

  const idMatch = String(record?.id || "").match(/(\d+)/);
  if (idMatch) {
    return Number.parseInt(idMatch[1], 10) || 0;
  }
  return 0;
}

function renderRecords() {
  const currentSucursal = sucursalSelect.value || "CE00";
  const visibleRecords = state.records.filter((record) => record.sucursal === currentSucursal);
  const orderedRecords = visibleRecords
    .slice()
    .sort((left, right) => {
      const scoreDiff = getRecordSortValue(right) - getRecordSortValue(left);
      if (scoreDiff !== 0) {
        return scoreDiff;
      }
      return String(right.id || "").localeCompare(String(left.id || ""), "es", { numeric: true });
    })
    .slice(0, 10);

  if (recordsCount) {
    const total = visibleRecords.length;
    recordsCount.textContent = `${total} muestra${total === 1 ? "" : "s"}`;
  }

  if (orderedRecords.length === 0) {
    recordsBody.innerHTML = `
      <tr>
        <td colspan="8" class="empty-state">Aún no hay muestras registradas en esta sucursal.</td>
      </tr>
    `;
  } else {
    recordsBody.innerHTML = orderedRecords
      .map(
        (record) => {
          const lockedByMonth = isHistoricalMonthLocked(record.fechaPreventa);
          const locked = lockedByMonth || isRecordLocked(record);
          const canDelete = canCurrentUserDeleteRecords();
          const lockTitle = lockedByMonth
            ? "Bloqueado: el mes ya está cerrado"
            : (locked ? `Bloqueado: pasaron más de ${EDIT_WINDOW_HOURS} horas` : "");
          const deleteTitle = locked ? lockTitle : "Eliminar muestra";
          const nErrores = record.errores?.length || 0;
          const hasErrors = nErrores > 0 || record.detectoErrores === "SI";
          const isPartial = record.tipoMuestra === "Parcial";
          // v2.0: calcular estado visual para la fila (F)
          const rowStatus = hasErrors ? "error" : (isPartial ? "partial" : "ok");
          const isNoche = record.turno === "Noche";
          const turnoClass = isNoche ? "turno-pill--noche" : "turno-pill--tarde";
          const turnoIcon = isNoche ? "🌙" : "☀️";
          const tipoMuestra = cleanString(record.tipoMuestra) === "Parcial" ? "Parcial" : "Total";
          const tipoClass = tipoMuestra === "Parcial" ? "record-type-pill--partial" : "record-type-pill--total";
          const errorText = nErrores > 0 ? `${nErrores} error${nErrores !== 1 ? "es" : ""}` : "Error";
          const errorBadge = hasErrors
            ? `<span class="record-error-pill record-error-pill--error">${errorText}</span>`
            : `<span class="record-error-pill record-error-pill--ok">OK</span>`;
          const checkedTickets = Array.isArray(record.loads)
            ? record.loads.reduce((sum, load) => {
              const totalLoadTickets = parseTicketCount(load?.ticketsCarga || 0);
              return sum + normalizeCheckedTickets(load?.checkedTickets, totalLoadTickets).length;
            }, 0)
            : 0;
          const totalTickets = Number(record.totalTickets || 0);
          const effectiveCheckedTickets = checkedTickets > 0
            ? checkedTickets
            : (tipoMuestra === "Total" ? totalTickets : checkedTickets);
          const ticketsBase = Math.max(effectiveCheckedTickets, totalTickets);
          const ticketLabel = `${effectiveCheckedTickets}/${ticketsBase}`;
          const rawId = cleanString(record.id);
          const compactId = /^\d+$/.test(rawId) ? `#${Number.parseInt(rawId, 10)}` : rawId;
          const turnoLabel = escapeHtml(record.turno || "—");
          const camionLabel = escapeHtml(String(record.camion || "—"));

          return `
          <tr data-status="${rowStatus}">
            <td class="col-id"><span class="record-id-value">${escapeHtml(compactId || "—")}</span></td>
            <td class="col-fecha">${formatShortDate(record.fechaPreventa)}</td>
            <td class="col-turno">
              <span class="turno-pill ${turnoClass}">
                <span class="turno-pill-icon" aria-hidden="true">${turnoIcon}</span>
                <span>${turnoLabel}</span>
              </span>
            </td>
            <td class="col-camion"><strong class="record-camion-value">${camionLabel}</strong></td>
            <td class="col-tickets"><strong class="record-ticket-value">${escapeHtml(ticketLabel)}</strong></td>
            <td class="col-tipo"><span class="record-type-pill ${tipoClass}">${tipoMuestra}</span></td>
            <td class="col-errores">${errorBadge}</td>
            <td class="col-acciones">
              <div class="row-actions">
                <div class="row-menu">
                  <button class="row-menu-trigger" type="button" data-action-menu-toggle data-id="${escapeHtml(record.id)}" aria-expanded="false" title="Acciones">
                    <span class="row-menu-dots" aria-hidden="true"><span></span><span></span><span></span></span>
                    <span class="sr-only">Acciones</span>
                  </button>
                  <div class="row-menu-panel" hidden>
                    <button class="secondary mini-button" type="button" data-action="edit" data-id="${escapeHtml(record.id)}" ${locked ? "disabled" : ""} title="${lockTitle}">Editar</button>
                    ${
                      canDelete
                        ? `<button class="danger mini-button" type="button" data-action="delete" data-id="${escapeHtml(record.id)}" ${locked ? "disabled" : ""} title="${deleteTitle}">Eliminar</button>`
                        : ""
                    }
                  </div>
                </div>
              </div>
            </td>
          </tr>
        `;
        }
      )
      .join("");
  }

  const today = dashboardDateInput.value || getToday();
  const todayRecords = visibleRecords.filter((record) => record.fechaPreventa === today);
  const tardeCount = todayRecords.filter((record) => record.turno === "Tarde").length;
  const nocheCount = todayRecords.filter((record) => record.turno === "Noche").length;

  statHoy.textContent = todayRecords.length;
  statTarde.textContent = tardeCount;
  statNoche.textContent = nocheCount;
  statTarde.closest(".shift-card")?.classList.toggle("is-goal-met", tardeCount >= 5);
  statNoche.closest(".shift-card")?.classList.toggle("is-goal-met", nocheCount >= 5);
  updateCamiones();
}

function findDuplicatePrimerViajeRecord({ sucursal, fechaPreventa, camion, editingId = "", truckType = "" } = {}) {
  const targetSucursal = cleanString(sucursal).toUpperCase();
  const targetFecha = cleanString(fechaPreventa);
  const targetCamion = cleanString(camion);
  const currentEditingId = cleanString(editingId);
  const requestedTruckType = cleanString(truckType).toLowerCase();
  const targetTruckType = requestedTruckType === "cross_docking"
    ? "cross_docking"
    : requestedTruckType === "normal"
      ? "normal"
      : null;

  if (!targetSucursal || !targetFecha || !targetCamion) {
    return null;
  }

  return state.records.find((record) => {
    if (cleanString(record?.id) === currentEditingId) {
      return false;
    }
    if (cleanString(record?.sucursal).toUpperCase() !== targetSucursal
      || cleanString(record?.fechaPreventa) !== targetFecha
      || cleanString(record?.camion) !== targetCamion
      || cleanString(record?.viajeTipo) !== "Primer") {
      return false;
    }
    if (targetTruckType) {
      const recordTipo = cleanString(record?.camionTipo).toLowerCase() === "cross_docking" ? "cross_docking" : "normal";
      if (recordTipo !== targetTruckType) {
        return false;
      }
    }
    return true;
  }) || null;
}

function buildPrimerViajeDecisionKey({ sucursal, fechaPreventa, camion, viajeTipo } = {}) {
  return [
    cleanString(sucursal).toUpperCase(),
    cleanString(fechaPreventa),
    cleanString(camion),
    cleanString(viajeTipo),
    cleanString(state.editingId),
  ].join("|");
}

function setSelectedTripDisplay(tripCode = "") {
  const normalizedTrip = cleanString(tripCode).toUpperCase();
  if (!selectedTripField || !selectedTripLabel) {
    return;
  }
  selectedTripField.hidden = !normalizedTrip;
  selectedTripLabel.textContent = normalizedTrip || "Sin viaje seleccionado";
  renderPreventaTruckLists();
}

function getErrorCodeShortcutReturnPath() {
  return `${window.location.pathname}?restore=${encodeURIComponent(errorCodeShortcutRestoreValue)}`;
}

function buildErrorCodeShortcutContext() {
  const currentSucursal = cleanString(sucursalSelect.value || state.session?.sucursal || "CE00").toUpperCase();
  return {
    savedAt: Date.now(),
    editingState: {
      editingId: state.editingId || "",
      draftIdempotencyKey: state.draftIdempotencyKey || "",
    },
    form: {
      sucursal: sucursalSelect.value || "",
      fechaPreventa: dashboardDateInput.value || "",
      turno: turnoSelect.value || "",
      tipoViaje: tipoViajeSelect.value || "",
      camion: camionSelect.value || "",
      camionLocal: camionLocalSelect.value || "",
      camionCross: camionCrossSelect.value || "",
      tipoMuestra: tipoMuestraSelect.value || "",
      detectoErrores: detectoErroresSelect.value || "",
    },
    preventaState: {
      selectedPreventaTripCode: state.selectedPreventaTripCode || "",
      selectedPreventaTripKind: state.selectedPreventaTripKind || "",
      selectedPreventaTruckType: state.selectedPreventaTruckType || "",
      preventaOriginText: cleanString(preventaOriginLabel?.textContent || ""),
    },
    uiSnapshot: {
      sucursal: currentSucursal,
      camionesCatalog: state.camionesCatalogBySucursal[currentSucursal] || buildFallbackCamionesCatalog(currentSucursal),
      pickings: getPickingsForSucursal(currentSucursal),
    },
    loads: collectLoads(),
    pendingErrors: state.pendingErrors,
    errorModal: {
      wasOpen: !errorModal.hidden,
      selectedLoadIndex: errorModalState.selectedLoadIndex,
      selectedPallet: errorModalState.selectedPallet,
      pickingFilterMode: errorModalState.pickingFilterMode || "",
      pickingLetter: errorModalState.pickingLetter || "",
    },
    errorEntry: {
      codigo: errorCodeInput.value || "",
      cantidadCajas: errorBoxesInput.value || "",
      tipoError: errorTypeSelect.value || "",
      picking: errorPickingSelect.value || "",
    },
  };
}

function openErrorCodeLookupShortcut() {
  const saved = writeSessionJson(errorCodeShortcutContextKey, buildErrorCodeShortcutContext());
  if (!saved) {
    saveStatus.textContent = "No pudimos abrir el buscador de códigos en este dispositivo";
    return;
  }

  removeSessionJson(errorCodeShortcutResultKey);
  const params = new URLSearchParams({
    source: errorCodeShortcutRestoreValue,
    returnTo: getErrorCodeShortcutReturnPath(),
  });
  const currentCode = cleanString(errorCodeInput.value);
  if (currentCode) {
    params.set("q", currentCode);
  }
  window.location.href = `/codigos?${params.toString()}`;
}

// ── Borrador de navegación ─────────────────────────────────────────────────────
// Guarda el estado actual del formulario en sessionStorage para que sobreviva
// navegaciones al menú o a otros módulos (360, dashboard, etc.).

function hasNavDraftContent() {
  const loads = collectLoads();
  const hasMeaningfulLoad = loads.some(
    (l) => cleanString(l.numeroCarga) || parseTicketCount(l.ticketsCarga) > 0 || (Array.isArray(l.checkedTickets) && l.checkedTickets.length > 0)
  );
  return hasMeaningfulLoad || state.pendingErrors.length > 0 || Boolean(state.editingId);
}

function saveNavDraft() {
  if (!hasNavDraftContent()) {
    removeSessionJson(navDraftKey);
    return;
  }
  writeSessionJson(navDraftKey, buildErrorCodeShortcutContext());
}

function clearNavDraft() {
  removeSessionJson(navDraftKey);
}

function loadNavDraft() {
  const draft = readSessionJson(navDraftKey);
  if (!draft || typeof draft !== "object") return null;
  const age = Date.now() - (draft.savedAt || 0);
  if (age > NAV_DRAFT_MAX_AGE_MS) {
    clearNavDraft();
    return null;
  }
  return draft;
}

function showNavDraftBanner(draft) {
  const existing = document.querySelector("#navDraftBanner");
  if (existing) existing.remove();

  const savedAt = draft.savedAt ? new Date(draft.savedAt) : null;
  const timeLabel = savedAt
    ? savedAt.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" })
    : "";
  const camionLabel = cleanString(draft.form?.camion);
  const detail = [camionLabel ? `Camión ${camionLabel}` : "", timeLabel ? `guardado a las ${timeLabel}` : ""]
    .filter(Boolean).join(" · ");

  const banner = document.createElement("div");
  banner.id = "navDraftBanner";
  banner.className = "nav-draft-banner";
  banner.innerHTML = `
    <div class="nav-draft-banner-body">
      <span class="nav-draft-banner-icon" aria-hidden="true">📋</span>
      <div>
        <strong>Borrador restaurado</strong>
        ${detail ? `<span class="nav-draft-banner-detail">${escapeHtml(detail)}</span>` : ""}
      </div>
    </div>
    <div class="nav-draft-banner-actions">
      <button class="nav-draft-discard" type="button" id="navDraftDiscard">Descartar</button>
    </div>
  `;

  const form = document.querySelector("form") || document.body;
  form.prepend(banner);

  let autoHideTimer = 0;
  const removeBanner = () => {
    if (autoHideTimer) {
      window.clearTimeout(autoHideTimer);
      autoHideTimer = 0;
    }
    banner.remove();
  };

  document.getElementById("navDraftDiscard")?.addEventListener("click", () => {
    clearNavDraft();
    removeBanner();
    resetFormState({ preserveContext: false });
    saveStatus.textContent = "Borrador descartado";
  });

  // Auto-ocultar tras 5 s si no hay interacción
  autoHideTimer = window.setTimeout(removeBanner, 5000);
}

async function maybeRestoreNavDraft() {
  // No interferir con el flujo de restauración del atajo de código de error
  const url = new URL(window.location.href);
  if (url.searchParams.get("restore") === errorCodeShortcutRestoreValue) return;

  const draft = loadNavDraft();
  if (!draft) return;

  clearNavDraft(); // Consumir el borrador (no volver a restaurarlo en la próxima carga)

  try {
    // Reutilizar la misma lógica de restauración del errorCodeShortcut
    const formState = draft.form || {};
    const preventaState = draft.preventaState || {};
    const uiSnapshot = draft.uiSnapshot || {};
    const targetSucursal = cleanString(formState.sucursal || sucursalSelect.value || "CE00").toUpperCase();

    if (hasSelectOption(sucursalSelect, targetSucursal)) {
      sucursalSelect.value = targetSucursal;
      rebuildCustomSelect(sucursalSelect);
    }

    const snapshotSucursal = cleanString(uiSnapshot.sucursal).toUpperCase() || targetSucursal;
    if (snapshotSucursal && uiSnapshot.camionesCatalog && typeof uiSnapshot.camionesCatalog === "object") {
      state.camionesCatalogBySucursal[snapshotSucursal] = {
        normal: Array.isArray(uiSnapshot.camionesCatalog.normal)
          ? uiSnapshot.camionesCatalog.normal.map((item) => cleanString(item)).filter(Boolean)
          : [],
        crossDocking: Array.isArray(uiSnapshot.camionesCatalog.crossDocking)
          ? uiSnapshot.camionesCatalog.crossDocking.map((item) => cleanString(item)).filter(Boolean)
          : [],
      };
    }

    setSelectedDate(
      cleanString(formState.fechaPreventa) || dashboardDateInput.value || getToday(),
      { close: false, refreshPreventa: false }
    );
    await refreshPreventaScopeData({ announceMissing: false });
    updateCamiones();

    if (hasSelectOption(turnoSelect, formState.turno)) turnoSelect.value = formState.turno;
    syncTurnoButtons();

    tipoViajeSelect.value = formState.tipoViaje === "Segundo" ? "Segundo" : "Primer";
    syncViajeButtons();

    const truckType = cleanString(preventaState.selectedPreventaTruckType) === "cross_docking" ? "cross_docking" : "normal";
    const draftCamion = cleanString(formState.camion);
    if (draftCamion) {
      ensureCamionOptionExists(camionSelect, draftCamion);
      camionSelect.value = draftCamion;
      if (truckType === "cross_docking") {
        ensureCamionOptionExists(camionCrossSelect, draftCamion);
        camionCrossSelect.value = draftCamion;
        camionLocalSelect.value = "";
      } else {
        ensureCamionOptionExists(camionLocalSelect, draftCamion);
        camionLocalSelect.value = draftCamion;
        camionCrossSelect.value = "";
      }
      rebuildCustomSelect(camionLocalSelect);
      rebuildCustomSelect(camionCrossSelect);
      rebuildCustomSelect(camionSelect);
    }

    state.selectedPreventaTruckType = truckType;
    state.selectedPreventaTripCode = cleanString(preventaState.selectedPreventaTripCode);
    state.selectedPreventaTripKind = cleanString(preventaState.selectedPreventaTripKind);
    if (state.selectedPreventaTripCode) {
      setSelectedTripDisplay(state.selectedPreventaTripCode);
      setPreventaOriginDisplay(cleanString(preventaState.preventaOriginText));
    }

    if (Array.isArray(draft.loads) && draft.loads.length) {
      replaceLoadsInForm(draft.loads);
    }

    if (hasSelectOption(tipoMuestraSelect, formState.tipoMuestra)) tipoMuestraSelect.value = formState.tipoMuestra;
    syncTipoMuestraDisplay();

    if (hasSelectOption(detectoErroresSelect, formState.detectoErrores)) detectoErroresSelect.value = formState.detectoErrores;
    syncErrorButtons();

    state.pendingErrors = Array.isArray(draft.pendingErrors) ? draft.pendingErrors.map(normalizeErrorItem) : [];
    syncErrorsInline();
    renderErrorItemsList();

    state.editingId = cleanString(draft.editingState?.editingId) || null;
    state.draftIdempotencyKey = cleanString(draft.editingState?.draftIdempotencyKey) || createIdempotencyKey();
    setFormMode();

    showNavDraftBanner(draft);
  } catch {
    // Si la restauración falla, no interrumpir el inicio normal
  }
}

function buildTripOptionsFromTruck(truck) {
  const recordedTripMap = getCurrentRecordedTripMap({ truckType: truck?.truckType });
  const registeredTrips = recordedTripMap.get(cleanString(truck?.camion)) || {
    tripCodes: new Set(),
    tripTypes: new Set(),
  };
  const reloadTrips = Array.isArray(truck?.trips)
    ? truck.trips.filter((trip) => trip.tripKind === "reload")
    : [];

  return Array.isArray(truck?.trips)
    ? truck.trips.map((trip) => {
        const tripCode = cleanString(trip.camViaje).toUpperCase();
        const tripType = trip.tripKind === "reload" ? "Segundo" : "Primer";
        const exactRecorded = registeredTrips.tripCodes.has(tripCode);
        const fallbackRecorded = !exactRecorded
          && !registeredTrips.tripCodes.size
          && registeredTrips.tripTypes.has(tripType)
          && (tripType === "Primer" || reloadTrips.length === 1);

        return {
          camViaje: trip.camViaje,
          label: trip.tripKind === "reload" ? "Recargue" : "Primer viaje",
          loadsCount: trip.loadsCount,
          ticketsTotal: trip.ticketsTotal,
          boxesTotal: trip.boxesTotal,
          tripKind: trip.tripKind,
          isRecorded: exactRecorded || fallbackRecorded,
          existingRecord: findExistingRecordForTrip({
            sucursal: sucursalSelect.value,
            fechaPreventa: dashboardDateInput.value,
            camion: cleanString(truck?.camion),
            tripCode,
            tripType,
            truck,
            truckType: truck?.truckType,
            editingId: state.editingId,
          }),
        };
      })
    : [];
}

async function applyPreventaTripSelection({ camion = "", truckType = "normal", trip = null } = {}) {
  if (!trip) {
    clearSelectedPreventaTrip({ preserveTruckSelection: true });
    updateStepper();
    return;
  }

  camionSelect.value = camion;
  tipoViajeSelect.value = trip.tripKind === "reload" ? "Segundo" : "Primer";
  state.selectedPreventaTripCode = cleanString(trip.camViaje).toUpperCase();
  state.selectedPreventaTripKind = trip.tripKind === "reload" ? "reload" : "first";
  state.selectedPreventaTruckType = truckType;
  setSelectedTripDisplay(state.selectedPreventaTripCode);
  setPreventaOriginDisplay(buildPreventaOriginText(getTripRecordsForCurrentSelection()));
  camionSelect.dispatchEvent(new Event("change", { bubbles: true }));
  await maybeWarnDuplicatePrimerViaje();
  await maybeAutofillLoadsFromPreventa();
  if (state.editingId) {
    state.editingTruckPickerOpen = false;
    syncEditingTruckPicker();
  }
}

async function handlePreventaTruckSelection(truckType = "normal") {
  const sourceSelect = truckType === "cross_docking" ? camionCrossSelect : camionLocalSelect;
  const siblingSelect = truckType === "cross_docking" ? camionLocalSelect : camionCrossSelect;
  const camion = cleanString(sourceSelect?.value);

  if (siblingSelect && camion) {
    siblingSelect.value = "";
    rebuildCustomSelect(siblingSelect);
  }

  camionSelect.value = camion;
  state.primerViajeDecisionKey = "";
  state.preventaAutofillKey = "";
  clearSelectedPreventaTrip({ preserveTruckSelection: true });

  if (!camion) {
    camionSelect.dispatchEvent(new Event("change", { bubbles: true }));
    updateStepper();
    return;
  }

  const truck = findTruckInPreventaScope(camion, truckType);
  const tripOptions = buildTripOptionsFromTruck(truck);

  if (!tripOptions.length) {
    camionSelect.dispatchEvent(new Event("change", { bubbles: true }));
    updateStepper();
    return;
  }

  let selectedTrip = tripOptions[0];
  if (tripOptions.length === 1 && selectedTrip?.isRecorded) {
    sourceSelect.value = "";
    camionSelect.value = "";
    rebuildCustomSelect(sourceSelect);
    rebuildCustomSelect(camionSelect);
    clearSelectedPreventaTrip();
    await warnRecordedTripSelection({
      camion,
      tripCode: selectedTrip.camViaje,
      tripType: selectedTrip.tripKind === "reload" ? "Segundo" : "Primer",
      existingRecord: selectedTrip.existingRecord,
    });
    updateStepper();
    return;
  }

  if (tripOptions.length > 1 && tripOptions.every((trip) => trip.isRecorded)) {
    const tripLines = tripOptions
      .map((trip) => `<li><strong>${escapeHtml(trip.camViaje)}</strong> · ${escapeHtml(getRecordedByLabel(trip.existingRecord))}</li>`)
      .join("");
    sourceSelect.value = "";
    camionSelect.value = "";
    rebuildCustomSelect(sourceSelect);
    rebuildCustomSelect(camionSelect);
    clearSelectedPreventaTrip();
    saveStatus.textContent = `El camión ${camion} ya tiene todos sus viajes revisados.`;
    await openFloatingModal({
      eyebrow: "Camión ya revisado",
      title: "Ese camión ya fue controlado",
      messageHtml: `
        <p>El camión <strong>${escapeHtml(camion)}</strong> ya tiene muestras registradas en todos sus viajes disponibles.</p>
        <ul>${tripLines}</ul>
        <p>Elige otro camión.</p>
      `,
      confirmText: "Entendido",
      showCancel: false,
    });
    updateStepper();
    return;
  }

  if (tripOptions.length > 1) {
    const selectedTripCode = await openPreventaTripModal({
      camion,
      fechaPreventa: dashboardDateInput.value,
      title: "Selecciona el viaje del camión",
      messageHtml: `
        <p>El camión <strong>${escapeHtml(camion)}</strong> tiene más de un viaje disponible en la preventa <strong>${escapeHtml(formatDisplayDate(dashboardDateInput.value))}</strong>.</p>
        <p>Selecciona el viaje exacto para evitar errores en el registro.</p>
      `,
      options: tripOptions,
    });

    if (!selectedTripCode) {
      camionSelect.dispatchEvent(new Event("change", { bubbles: true }));
      updateStepper();
      return;
    }

    selectedTrip = tripOptions.find((trip) => trip.camViaje === selectedTripCode) || null;
  }

  await applyPreventaTripSelection({ camion, truckType, trip: selectedTrip });
  updateStepper();
}

async function maybeWarnDuplicatePrimerViaje() {
  if (state.selectedPreventaTripCode) {
    state.primerViajeDecisionKey = "";
    return;
  }

  const viajeTipo = tipoViajeSelect.value === "Segundo" ? "Segundo" : "Primer";
  const camion = cleanString(camionSelect.value);
  const fechaPreventa = dashboardDateInput.value;
  const decisionKey = buildPrimerViajeDecisionKey({
    sucursal: sucursalSelect.value,
    fechaPreventa,
    camion,
    viajeTipo,
  });

  if (!camion || !fechaPreventa || viajeTipo !== "Primer") {
    state.primerViajeDecisionKey = "";
    return;
  }

  if (state.primerViajeDecisionKey === decisionKey) {
    return;
  }

  const duplicatePrimerViaje = findDuplicatePrimerViajeRecord({
    sucursal: sucursalSelect.value,
    fechaPreventa,
    camion,
    editingId: state.editingId,
    truckType: state.selectedPreventaTruckType,
  });

  if (!duplicatePrimerViaje) {
    state.primerViajeDecisionKey = "";
    return;
  }

  const shouldCorrectToSegundo = await openFloatingModal({
    eyebrow: "Advertencia",
    title: "Camión ya registrado como primer viaje",
    messageHtml: `
      <p>Ya registraste el camión <strong>${escapeHtml(camion)}</strong> en esta preventa como <strong>Primer viaje</strong>.</p>
      <p>¿Será recargue? Puedes corregirlo ahora o mantener tu decisión actual.</p>
    `,
    confirmText: "Corregir a segundo viaje",
    cancelText: "Mantener primer viaje",
  });

  if (shouldCorrectToSegundo) {
    tipoViajeSelect.value = "Segundo";
    syncViajeButtons();
    state.primerViajeDecisionKey = "";
    saveStatus.textContent = `Se corrigió el camión ${camion} a segundo viaje`;
    return;
  }

  state.primerViajeDecisionKey = decisionKey;
  saveStatus.textContent = `Mantuviste el camión ${camion} como primer viaje`;
}

async function maybeAutofillLoadsFromPreventa() {
  if (state.editingId) {
    return;
  }

  const sucursal = cleanString(sucursalSelect.value).toUpperCase();
  const fechaPreventa = cleanString(dashboardDateInput.value);
  const camion = cleanString(camionSelect.value);
  const selectedTripCode = cleanString(state.selectedPreventaTripCode).toUpperCase();
  const viajeTipo = tipoViajeSelect.value === "Segundo" ? "Segundo" : "Primer";
  const autofillKey = [
    buildPreventaAutofillKey({ sucursal, fechaPreventa, camion, viajeTipo }),
    selectedTripCode,
  ].join("|");

  if (!sucursal || !fechaPreventa || !camion || !selectedTripCode) {
    state.preventaAutofillKey = "";
    return;
  }

  if (state.preventaAutofillKey === autofillKey) {
    return;
  }

  try {
    const analyses = await getPreventaAnalysesForScope({ sucursal, fechaPreventa });
    const matchedRecords = getFlattenedPreventaRecords(analyses)
      .filter((record) => cleanString(record?.camionBase) === camion)
      .filter((record) => cleanString(record?.camViaje).toUpperCase() === selectedTripCode);

    const loads = buildLoadsFromSpecificPreventaTrip(matchedRecords);

    if (!loads.length) {
      state.preventaAutofillKey = "";
      return;
    }

    const currentLoadsAreEmpty = !hasMeaningfulLoadsInForm();
    const shouldReplace = currentLoadsAreEmpty || await openFloatingModal({
      eyebrow: "Preventa",
      title: "Autocompletar cargas del camión",
      messageHtml: `
        <p>Encontramos <strong>${loads.length}</strong> carga(s) para el camión <strong>${escapeHtml(camion)}</strong> en la preventa <strong>${escapeHtml(formatDisplayDate(fechaPreventa))}</strong>.</p>
        ${selectedTripCode ? `<p>Viaje detectado: <strong>${escapeHtml(selectedTripCode)}</strong>.</p>` : ""}
        <p>¿Quieres usar esas cargas y tickets en este formulario?</p>
      `,
      confirmText: "Usar preventa",
      cancelText: "Mantener manual",
    });

    if (!shouldReplace) {
      state.preventaAutofillKey = autofillKey;
      saveStatus.textContent = "Mantuvimos las cargas ingresadas manualmente.";
      setPreventaOriginDisplay(buildPreventaOriginText(matchedRecords));
      return;
    }

    replaceLoadsInForm(loads);
    state.pendingErrors = [];
    detectoErroresSelect.value = "";
    syncErrorButtons();
    renderErrorItemsList();
    closeErrorModal();
    syncErrorsInline();
    state.preventaAutofillKey = autofillKey;
    setPreventaOriginDisplay(buildPreventaOriginText(matchedRecords));
    saveStatus.textContent = `Cargas autocompletadas desde preventa para camión ${camion}, viaje ${selectedTripCode}.`;
  } catch {
    state.preventaAutofillKey = "";
  }
}

function closeActionMenus() {
  recordsBody.querySelectorAll(".row-menu").forEach((menu) => {
    const trigger = menu.querySelector(".row-menu-trigger");
    const panel = menu.querySelector(".row-menu-panel");
    menu.classList.remove("is-open");
    if (panel) {
      panel.hidden = true;
    }
    if (trigger) {
      trigger.setAttribute("aria-expanded", "false");
    }
  });
}

function toggleActionMenuForRow(menuContainer) {
  const isOpen = menuContainer.classList.contains("is-open");
  closeActionMenus();
  if (isOpen) {
    return;
  }
  const trigger = menuContainer.querySelector(".row-menu-trigger");
  const panel = menuContainer.querySelector(".row-menu-panel");
  menuContainer.classList.add("is-open");
  if (panel) {
    panel.hidden = false;
  }
  if (trigger) {
    trigger.setAttribute("aria-expanded", "true");
  }
}

function setActiveFormSection(target) {
  if (!form) {
    return;
  }
  const section = target?.closest?.(".form-section");
  if (!section) {
    return;
  }
  form.querySelectorAll(".form-section").forEach((item) => {
    item.classList.toggle("is-active", item === section);
  });
}

function clearStepTwoAndBeyond() {
  clearSelectedPreventaTrip();
  state.selectedPreventaTruckType = "";
  state.preventaAutofillKey = "";
  state.primerViajeDecisionKey = "";
  state.expandedTruckKey = "";
  tipoViajeSelect.value = "";
  camionSelect.value = "";
  camionLocalSelect.value = "";
  camionCrossSelect.value = "";
  rebuildCustomSelect(camionLocalSelect);
  rebuildCustomSelect(camionCrossSelect);
  rebuildCustomSelect(camionSelect);

  loadsContainer.innerHTML = "";
  ensureAtLeastOneLoad();
  state.pendingErrors = [];
  detectoErroresSelect.value = "";
  syncViajeButtons();
  syncErrorButtons();
  renderErrorItemsList();
  clearErrorEntryInputs({ keepSelection: false });
  closeErrorModal();
  syncErrorsInline();
}

function rewindToStep(stepNumber = 1) {
  const targetStep = Number(stepNumber) || 1;
  const editingExistingRecord = Boolean(state.editingId);

  if (targetStep <= 1) {
    if (!editingExistingRecord) {
      turnoSelect.value = "";
      syncTurnoButtons();
      clearStepTwoAndBeyond();
      saveStatus.textContent = "Volviste al Paso 1. Selecciona turno para continuar.";
    } else {
      const stepOneSection = form?.querySelector('[data-step-section="1"]');
      if (stepOneSection) {
        stepOneSection.classList.add("is-editing");
        setActiveFormSection(stepOneSection);
        stepOneSection.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      syncTurnoButtons();
      updateStepper();
      saveStatus.textContent = "Editando Paso 1. Los demás datos se mantienen.";
    }
    return;
  }

  if (targetStep === 2) {
    if (!turnoSelect.value) {
      saveStatus.textContent = "Primero selecciona turno.";
      return;
    }
    const stepTwoSection = form?.querySelector('[data-step-section="2"]');
    if (editingExistingRecord && stepTwoSection) {
      state.editingTruckPickerOpen = false;
      stepTwoSection.classList.add("is-editing");
    }
    if (!editingExistingRecord) {
      clearStepTwoAndBeyond();
    }
    updateStepper();
    if (stepTwoSection) {
      setActiveFormSection(stepTwoSection);
      stepTwoSection.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    saveStatus.textContent = editingExistingRecord
      ? "Editando Paso 2. Las cargas y errores se mantienen."
      : "Volviste al Paso 2. Selecciona un viaje.";
    return;
  }

  if (targetStep === 3) {
    if (!turnoSelect.value) {
      saveStatus.textContent = "Completa el Paso 1 para avanzar.";
      return;
    }
    if (!camionSelect.value || !state.selectedPreventaTripCode) {
      saveStatus.textContent = "Completa el Paso 2 para avanzar.";
      return;
    }
    const stepThreeSection = form?.querySelector('[data-step-section="3"]');
    if (stepThreeSection) {
      setActiveFormSection(stepThreeSection);
      stepThreeSection.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    updateStepper();
  }
}

function createId() {
  const count = state.records.length + 1;
  return `M-${String(count).padStart(4, "0")}`;
}

function syncSubmitButtonState() {
  if (!saveSampleButton) {
    return;
  }
  const idleLabel = state.editingId ? "Guardar cambios" : "Guardar muestra";
  saveSampleButton.textContent = state.isSubmitting ? "Guardando..." : idleLabel;
  const preventaBlocked = !state.editingId && !state.preventaScopeData?.hasPreventa;
  const historicalLocked = isHistoricalMonthLocked(dashboardDateInput.value);
  const showReadyState = state.sampleReady && !state.isSubmitting && !preventaBlocked && !historicalLocked;
  saveSampleButton.disabled = state.isSubmitting || preventaBlocked || historicalLocked;
  saveSampleButton.classList.toggle("is-loading", state.isSubmitting);
  saveSampleButton.classList.toggle("is-ready", showReadyState);
  if (!showReadyState) {
    saveSampleButton.classList.remove("is-ready-burst");
  }
}

function setFormMode() {
  const actions = document.querySelector(".actions");
  const secondaryButton = actions.querySelector(".secondary");

  if (state.editingId) {
    actions.classList.add("dual");
    secondaryButton.textContent = "Cancelar edición";
    saveStatus.textContent = `Editando muestra: ${state.editingId}`;
    // En edición el camión viene del registro original; desactivar el required
    // nativo para que no bloquee el envío si la opción no está en la preventa activa.
    camionSelect.required = false;
  } else {
    actions.classList.remove("dual");
    secondaryButton.textContent = "Limpiar";
    camionSelect.required = true;
  }
  syncSubmitButtonState();
}

function scrollToTopAfterSave() {
  const topPanel = document.querySelector(".topbar");
  const targetTop = topPanel ? topPanel.getBoundingClientRect().top + window.scrollY - 8 : 0;
  window.scrollTo({ top: Math.max(0, targetTop), behavior: "instant" });
}

function resetFormState({ preserveContext = true } = {}) {
  const keepSucursal = preserveContext ? sucursalSelect.value || "CE00" : "CE00";
  const keepFecha = dashboardDateInput.value || getToday();
  const keepTurno = preserveContext ? turnoSelect.value || window.APP_DATA.turnos[0] : "";

  state.editingId = null;
  state.draftIdempotencyKey = createIdempotencyKey();
  state.sampleReady = false;
  state.activeStep = 1;
  suppressResetHandler = true;
  form.reset();
  suppressResetHandler = false;
  loadsContainer.innerHTML = "";
  ensureAtLeastOneLoad();
  updateRoleUI();
  sucursalSelect.value = keepSucursal;
  rebuildCustomSelect(sucursalSelect);
  updateCamiones();
  setSelectedDate(keepFecha, { close: false });
  turnoSelect.value = keepTurno;
  tipoViajeSelect.value = "";
  clearSelectedPreventaTrip();
  detectoErroresSelect.value = "";
  state.preventaAutofillKey = "";
  state.pendingErrors = [];
  syncTurnoButtons();
  syncViajeButtons();
  syncErrorButtons();
  syncTipoMuestraDisplay();
  syncErrorsInline();
  clearErrorEntryInputs({ keepSelection: false });
  closeErrorModal();
  setFormMode();
}

async function fillFormFromRecord(record) {
  state.draftIdempotencyKey = record.idempotencyKey || createIdempotencyKey();
  state.editingTruckPickerOpen = false;
  sucursalSelect.value = record.sucursal;
  rebuildCustomSelect(sucursalSelect);
  await refreshCamionesCatalog(record.sucursal);
  dashboardDateInput.value = record.fechaPreventa;
  dashboardDateLabel.textContent = formatDisplayDate(record.fechaPreventa);
  await refreshPreventaScopeData({ announceMissing: false });
  turnoSelect.value = record.turno;
  syncTurnoButtons();
  tipoViajeSelect.value = record.viajeTipo === "Segundo" ? "Segundo" : "Primer";
  syncViajeButtons();
  updateCamiones();
  const sucursalCatalog = state.camionesCatalogBySucursal[record.sucursal] || buildFallbackCamionesCatalog(record.sucursal);
  const crossSet = new Set((sucursalCatalog.crossDocking || []).map((item) => String(item || "").trim()));
  // Asegurar que la opción exista en camionSelect ANTES de asignar el valor;
  // si no se hace así y el camión no está en la preventa cargada, la asignación
  // falla silenciosamente y el select queda vacío → el required del HTML nativo bloquea el envío.
  ensureCamionOptionExists(camionSelect, record.camion, { dataset: { recorded: "true" } });
  camionSelect.value = record.camion;
  if (crossSet.has(String(record.camion || "").trim())) {
    ensureCamionOptionExists(camionCrossSelect, record.camion, { dataset: { recorded: "true" } });
    camionCrossSelect.value = record.camion;
    camionLocalSelect.value = "";
  } else {
    ensureCamionOptionExists(camionLocalSelect, record.camion, { dataset: { recorded: "true" } });
    camionLocalSelect.value = record.camion;
    camionCrossSelect.value = "";
  }
  rebuildCustomSelect(camionLocalSelect);
  rebuildCustomSelect(camionCrossSelect);
  rebuildCustomSelect(camionSelect);
  clearSelectedPreventaTrip({ preserveTruckSelection: true });
  tipoViajeSelect.value = record.viajeTipo === "Segundo" ? "Segundo" : "Primer";
  syncViajeButtons();
  if (record.viajeCodigo) {
    state.selectedPreventaTripCode = cleanString(record.viajeCodigo).toUpperCase();
    state.selectedPreventaTripKind = record.viajeTipo === "Segundo" ? "reload" : "first";
    setSelectedTripDisplay(state.selectedPreventaTripCode);
    setPreventaOriginDisplay(buildPreventaOriginText(getTripRecordsForCurrentSelection()));
  }
  state.selectedPreventaTruckType = record.camionTipo === "cross_docking" ? "cross_docking" : "normal";
  loadsContainer.innerHTML = "";
  record.loads.forEach((load) => {
    loadsContainer.appendChild(createLoadItem(load));
  });
  ensureAtLeastOneLoad();
  updateStepper();
  tipoMuestraSelect.value = record.tipoMuestra;
  detectoErroresSelect.value = record.detectoErrores;
  syncTipoMuestraDisplay();
  syncErrorButtons();
  state.pendingErrors = Array.isArray(record.errores) ? record.errores.map(normalizeErrorItem) : [];
  syncErrorsInline();
  renderErrorItemsList();
}

async function restoreErrorCodeShortcutIfNeeded() {
  const url = new URL(window.location.href);
  if (url.searchParams.get("restore") !== errorCodeShortcutRestoreValue) {
    return;
  }

  const context = readSessionJson(errorCodeShortcutContextKey);
  const result = readSessionJson(errorCodeShortcutResultKey);
  removeSessionJson(errorCodeShortcutContextKey);
  removeSessionJson(errorCodeShortcutResultKey);
  url.searchParams.delete("restore");
  window.history.replaceState({}, document.title, `${url.pathname}${url.search}`);

  if (!context || typeof context !== "object") {
    return;
  }

  const formState = context.form && typeof context.form === "object" ? context.form : {};
  const preventaState = context.preventaState && typeof context.preventaState === "object" ? context.preventaState : {};
  const uiSnapshot = context.uiSnapshot && typeof context.uiSnapshot === "object" ? context.uiSnapshot : {};
  const errorModalContext = context.errorModal && typeof context.errorModal === "object" ? context.errorModal : {};
  const errorEntry = context.errorEntry && typeof context.errorEntry === "object" ? context.errorEntry : {};
  const targetSucursal = cleanString(formState.sucursal || sucursalSelect.value || state.session?.sucursal || "CE00").toUpperCase();

  if (hasSelectOption(sucursalSelect, targetSucursal)) {
    sucursalSelect.value = targetSucursal;
    rebuildCustomSelect(sucursalSelect);
  }

  const snapshotSucursal = cleanString(uiSnapshot.sucursal).toUpperCase() || targetSucursal;
  if (snapshotSucursal && uiSnapshot.camionesCatalog && typeof uiSnapshot.camionesCatalog === "object") {
    state.camionesCatalogBySucursal[snapshotSucursal] = {
      normal: Array.isArray(uiSnapshot.camionesCatalog.normal)
        ? uiSnapshot.camionesCatalog.normal.map((item) => cleanString(item)).filter(Boolean)
        : [],
      crossDocking: Array.isArray(uiSnapshot.camionesCatalog.crossDocking)
        ? uiSnapshot.camionesCatalog.crossDocking.map((item) => cleanString(item)).filter(Boolean)
        : [],
    };
  }
  if (snapshotSucursal && Array.isArray(uiSnapshot.pickings)) {
    state.pickingsBySucursal[snapshotSucursal] = uiSnapshot.pickings
      .map((item) => cleanString(item))
      .filter(Boolean);
  }

  setSelectedDate(
    cleanString(formState.fechaPreventa) || dashboardDateInput.value || getToday(),
    { close: false, refreshPreventa: false }
  );
  updateCamiones();

  if (hasSelectOption(turnoSelect, formState.turno)) {
    turnoSelect.value = formState.turno;
  }
  syncTurnoButtons();

  tipoViajeSelect.value = formState.tipoViaje === "Segundo"
    ? "Segundo"
    : (formState.tipoViaje === "Primer" ? "Primer" : "");
  syncViajeButtons();

  const truckType = cleanString(preventaState.selectedPreventaTruckType) === "cross_docking" ? "cross_docking" : "normal";
  const camion = cleanString(formState.camion);
  if (camion) {
    ensureCamionOptionExists(camionSelect, camion);
    camionSelect.value = camion;
    if (truckType === "cross_docking") {
      ensureCamionOptionExists(camionCrossSelect, camion);
      camionCrossSelect.value = camion;
      camionLocalSelect.value = "";
    } else {
      ensureCamionOptionExists(camionLocalSelect, camion);
      camionLocalSelect.value = camion;
      camionCrossSelect.value = "";
    }
    rebuildCustomSelect(camionLocalSelect);
    rebuildCustomSelect(camionCrossSelect);
    rebuildCustomSelect(camionSelect);
  }

  state.selectedPreventaTripCode = cleanString(preventaState.selectedPreventaTripCode).toUpperCase();
  state.selectedPreventaTripKind = cleanString(preventaState.selectedPreventaTripKind);
  state.selectedPreventaTruckType = truckType;
  setSelectedTripDisplay(state.selectedPreventaTripCode);
  setPreventaOriginDisplay(
    cleanString(preventaState.preventaOriginText) || buildPreventaOriginText(getTripRecordsForCurrentSelection())
  );

  replaceLoadsInForm(Array.isArray(context.loads) && context.loads.length ? context.loads : []);

  tipoMuestraSelect.value = hasSelectOption(tipoMuestraSelect, formState.tipoMuestra) ? formState.tipoMuestra : "Total";
  detectoErroresSelect.value = formState.detectoErrores === "SI" ? "SI" : "NO";
  syncTipoMuestraDisplay();
  syncErrorButtons();

  state.pendingErrors = Array.isArray(context.pendingErrors)
    ? context.pendingErrors.map(normalizeErrorItem)
    : [];
  renderErrorItemsList();
  syncErrorsInline();

  state.editingId = cleanString(context.editingState?.editingId) || null;
  state.draftIdempotencyKey = cleanString(context.editingState?.draftIdempotencyKey) || createIdempotencyKey();
  setFormMode();
  setActiveFormSection(detectoErroresSelect);

  if (errorModalContext.wasOpen || detectoErroresSelect.value === "SI") {
    const nextLoadIndex = Number(errorModalContext.selectedLoadIndex);
    errorModalState.selectedLoadIndex = Number.isInteger(nextLoadIndex) && nextLoadIndex >= 0 ? nextLoadIndex : null;
    const nextPallet = Number(errorModalContext.selectedPallet);
    errorModalState.selectedPallet = Number.isInteger(nextPallet) && nextPallet > 0 ? nextPallet : null;
    errorModalState.pickingLetter = cleanString(errorModalContext.pickingLetter).toUpperCase() || null;

    const opened = openErrorModal();
    if (opened) {
      errorCodeInput.value = normalizeCode(result?.codigo || errorEntry.codigo || "");
      errorBoxesInput.value = getErrorQuantityInputValue(errorEntry);
      errorTypeSelect.value = hasSelectOption(errorTypeSelect, errorEntry.tipoError) ? errorEntry.tipoError : "";
      syncErrorTypeButtons();
      refreshPickingOptions({ preserveValue: false });
      if (hasSelectOption(errorPickingSelect, errorEntry.picking)) {
        errorPickingSelect.value = errorEntry.picking;
        syncPickingGrid();
      }
      renderErrorLoads();
      renderErrorPallets();
      updateErrorPreview();
      if (result?.codigo) {
        saveStatus.textContent = `Código listo para usar: ${normalizeCode(result.codigo)}`;
        errorBoxesInput.focus();
      } else {
        saveStatus.textContent = "Volviste al registro de errores.";
        errorCodeInput.focus();
      }
    }
  }

  const refreshSucursal = sucursalSelect.value || targetSucursal || "CE00";
  const restoredPicking = cleanString(errorEntry.picking);
  void Promise.allSettled([
    refreshCamionesCatalog(refreshSucursal),
    refreshPickingsCatalog(refreshSucursal),
  ]).then(() => {
    refreshPickingOptions({ preserveValue: true });
    if (restoredPicking && hasSelectOption(errorPickingSelect, restoredPicking)) {
      errorPickingSelect.value = restoredPicking;
      rebuildCustomSelect(errorPickingSelect);
    }
    if (!errorModal.hidden) {
      updateErrorPreview();
    }
  });

  void refreshPreventaScopeData({ announceMissing: false, preserveSelection: true }).then(() => {
    updateCamiones();
    if (camion && hasSelectOption(camionSelect, camion)) {
      camionSelect.value = camion;
      if (truckType === "cross_docking" && hasSelectOption(camionCrossSelect, camion)) {
        camionCrossSelect.value = camion;
      } else if (truckType !== "cross_docking" && hasSelectOption(camionLocalSelect, camion)) {
        camionLocalSelect.value = camion;
      }
      rebuildCustomSelect(camionLocalSelect);
      rebuildCustomSelect(camionCrossSelect);
      rebuildCustomSelect(camionSelect);
    }
    if (state.selectedPreventaTripCode) {
      setSelectedTripDisplay(state.selectedPreventaTripCode);
      setPreventaOriginDisplay(buildPreventaOriginText(getTripRecordsForCurrentSelection()));
    }
    if (!errorModal.hidden) {
      updateErrorPreview();
    }
  }).catch(() => {});
}

async function init() {
  const restoreShortcutMode = new URL(window.location.href).searchParams.get("restore") === errorCodeShortcutRestoreValue;
  const hasSession = await ensureAuthenticatedSession();
  if (!hasSession) {
    return;
  }
  if (!ensureSamplesScreenAccess()) {
    return;
  }
  setStartupOverlayVisible(true, restoreShortcutMode ? "Restaurando registro..." : "Preparando preventa...");
  startIngresoStartupAnimation();
  const productsCatalogPromise = loadProductsCatalog();
  const sucursalesCatalogPromise = refreshSucursalesCatalog();
  if (!restoreShortcutMode) {
    await Promise.all([productsCatalogPromise, sucursalesCatalogPromise]);
  }
  state.draftIdempotencyKey = createIdempotencyKey();
  const allowedSucursales = getAllowedSucursales();
  fillSelect(
    sucursalSelect,
    allowedSucursales,
    (sucursal) => ({
      value: sucursal.codigo,
      label: `${sucursal.codigo}`,
    })
  );
  fillSelect(turnoSelect, ["", ...window.APP_DATA.turnos]);
  turnoSelect.value = "";
  syncTurnoButtons();

  fillSelect(tipoViajeSelect, ["", "Primer", "Segundo"], (item) => ({
    value: item,
    label: item === "Segundo" ? "Segundo viaje" : (item === "Primer" ? "Primer viaje" : "Seleccionar viaje"),
  }));
  tipoViajeSelect.value = "";
  syncViajeButtons();
  fillSelect(tipoMuestraSelect, window.APP_DATA.tiposMuestra);
  fillSelect(detectoErroresSelect, ["", ...(window.APP_DATA.opcionesErrores || [])], (item) => ({
    value: item,
    label: item === "SI" ? "Sí" : (item === "NO" ? "No" : "Seleccionar opción"),
  }));
  fillSelect(errorTypeSelect, ["", ...(window.APP_DATA.tiposError || [])], (item) => ({
    value: item,
    label: item || "Seleccionar tipo",
  }));
  fillSelect(errorPickingSelect, [""], (item) => ({
    value: item,
    label: "Seleccionar picking",
  }));

  document.querySelectorAll("select[data-custom-select]").forEach((select) => {
    createCustomSelect(select);
  });
  syncPickingFilterUI();
  refreshPickingOptions({ preserveValue: false });

  const initialDate = getStoredSelectedDate() || getToday();
  if (!restoreShortcutMode) {
    setSelectedDate(initialDate, { close: false, refreshPreventa: false });
  }
  detectoErroresSelect.value = "";
  tipoMuestraSelect.value = "Total";
  tipoViajeSelect.value = "";
  syncTurnoButtons();
  syncViajeButtons();
  syncErrorButtons();
  syncTipoMuestraDisplay();

  updateRoleUI();
  syncSessionBadge();
  ensureAtLeastOneLoad();
  syncErrorsInline();
  clearErrorEntryInputs({ keepSelection: false });
  renderErrorItemsList();
  const firstSection = form.querySelector(".form-section");
  if (firstSection) {
    setActiveFormSection(firstSection);
  }

  floatingModalCancel.addEventListener("click", () => {
    closeFloatingModal(null);
  });

  floatingModalConfirm.addEventListener("click", () => {
    if (!modalResolver) {
      return;
    }
    if (floatingModalReasonField.hidden) {
      closeFloatingModal(true);
      return;
    }
    const reason = floatingModalReasonInput.value.trim();
    if (!reason) {
      floatingModalReasonInput.classList.add("is-invalid");
      floatingModalReasonInput.focus();
      return;
    }
    closeFloatingModal(reason);
  });

  floatingModalReasonInput.addEventListener("input", () => {
    floatingModalReasonInput.classList.remove("is-invalid");
  });

  floatingModal.addEventListener("click", (event) => {
    if (event.target.matches("[data-modal-cancel]")) {
      closeFloatingModal(null);
    }
  });

  preventaTripModalCancel.addEventListener("click", () => {
    closePreventaTripModal(null);
  });

  preventaTripModal.addEventListener("click", (event) => {
    const optionButton = event.target.closest("[data-trip-value]");
    if (optionButton) {
      if (optionButton.dataset.tripRecorded === "true") {
        void warnRecordedTripSelection({
          camion: optionButton.dataset.tripCamion || "",
          tripCode: optionButton.dataset.tripValue || "",
          tripType: optionButton.dataset.tripKind || "Primer",
          existingRecord: {
            createdByUsername: optionButton.dataset.tripRecordedBy || "",
          },
        });
        return;
      }
      closePreventaTripModal(optionButton.dataset.tripValue || null);
      return;
    }
    if (event.target.matches("[data-preventa-trip-cancel]")) {
      closePreventaTripModal(null);
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !floatingModal.hidden) {
      closeFloatingModal(null);
      return;
    }
    if (event.key === "Escape" && !preventaTripModal.hidden) {
      closePreventaTripModal(null);
      return;
    }
    if (event.key === "Escape" && !errorModal.hidden) {
      closeErrorModal();
    }
  });

  tipoMuestraInfoButton.addEventListener("click", async () => {
    await openFloatingModal({
      eyebrow: "Guía rápida",
      title: "Tipo de muestra",
      messageHtml: `
        <p><strong>Total:</strong> cuando todos los tickets/pallets de cada carga están marcados.</p>
        <p><strong>Parcial:</strong> cuando falta uno o más tickets/pallets y se registra con motivo.</p>
      `,
      confirmText: "Entendido",
      showCancel: false,
    });
  });

  stepperItems.forEach((item) => {
    const step = Number(item.dataset.step || 0);
    const activate = () => {
      if (!step) return;
      rewindToStep(step);
    };
    item.addEventListener("click", activate);
    item.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        activate();
      }
    });
  });

  truckFilterButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const filter = button.dataset.truckFilter;
      if (!filter) return;
      setTruckGroupFilter(filter);
    });
  });

  turnoButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const { turnoValue } = button.dataset;
      if (!turnoValue || turnoSelect.value === turnoValue) {
        return;
      }
      turnoSelect.value = turnoValue;
      syncTurnoButtons();
    });
  });

  viajeButtons.forEach((button) => {
    button.addEventListener("click", async () => {
      if (tipoViajeField?.hidden) {
        return;
      }
      const { viajeValue } = button.dataset;
      if (!viajeValue || tipoViajeSelect.value === viajeValue) {
        return;
      }
      tipoViajeSelect.value = viajeValue;
      syncViajeButtons();
      await maybeWarnDuplicatePrimerViaje();
      await maybeAutofillLoadsFromPreventa();
    });
  });

  errorButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const { errorValue } = button.dataset;
      if (!errorValue || detectoErroresSelect.value === errorValue) {
        return;
      }
      detectoErroresSelect.value = errorValue;
      syncErrorButtons();
      detectoErroresSelect.dispatchEvent(new Event("change", { bubbles: true }));
    });
  });


  if (errorTypeButtons) {
    errorTypeButtons.forEach((button) => {
      button.addEventListener("click", () => {
        if (!button.dataset.errorType) return;
        errorTypeSelect.value = button.dataset.errorType;
        syncErrorTypeButtons();
      });
    });
  }

  pickingLetters.addEventListener("click", (event) => {
    const button = event.target.closest("[data-picking-letter]");
    if (!button) return;
    const letter = button.dataset.pickingLetter;
    if (!letter) return;
    errorModalState.pickingLetter = errorModalState.pickingLetter === letter ? null : letter;
    syncPickingFilterUI();
    refreshPickingOptions();
  });

  errorModalCloseButton.addEventListener("click", closeErrorModal);

  errorModal.addEventListener("click", (event) => {
    if (event.target.matches("[data-error-close]")) {
      closeErrorModal();
    }
  });

  manageErrorsButton.addEventListener("click", () => {
    openErrorModal();
  });

  // v3.0: botón "Añadir error" en paso 3 (body expandido)
  document.querySelector("#openErrorModalBtn")?.addEventListener("click", () => {
    openErrorModal();
  });

  // v3.0: botón "Añadir error" en summary colapsado
  document.querySelector("#openErrorModalBtnSummary")?.addEventListener("click", (e) => {
    e.stopPropagation();
    openErrorModal();
  });

  saveSampleButton?.addEventListener("animationend", (event) => {
    if (event.animationName === "saveReadyBurst") {
      saveSampleButton.classList.remove("is-ready-burst");
    }
  });

  // v3.0: botón "Errores registrados" — abre manageErrorsModal
  document.querySelector("#toggleErrorListBtn")?.addEventListener("click", () => {
    openManageErrorsModal();
  });

  document.querySelector("#manageErrorsModalClose")?.addEventListener("click", () => {
    closeManageErrorsModal();
  });

  document.querySelector("[data-manage-errors-cancel]")?.addEventListener("click", () => {
    closeManageErrorsModal();
  });

  errorCodeInput.addEventListener("input", updateErrorPreview);
  errorBoxesInput.addEventListener("input", updateErrorPreview);
  errorCodeLookupButton?.addEventListener("click", openErrorCodeLookupShortcut);
  errorCodeInput.addEventListener("blur", () => {
    const product = findProductByCode(errorCodeInput.value);
    if (product) {
      errorCodeInput.value = product.codigo;
      updateErrorPreview();
    }
  });

  addErrorButton.addEventListener("click", addPendingError);



  sucursalSelect.addEventListener("change", async () => {
    state.preventaAutofillKey = "";
    state.expandedTruckKey = "";
    await refreshCamionesCatalog(sucursalSelect.value || "CE00");
    await refreshPickingsCatalog(sucursalSelect.value || "CE00");
    refreshPickingOptions({ preserveValue: false });
    const scopedDate = getStoredSelectedDate() || getToday();
    setSelectedDate(scopedDate, { close: false, refreshPreventa: false });
    state.pendingErrors = [];
    detectoErroresSelect.value = "";
    syncErrorButtons();
    renderErrorItemsList();
    closeErrorModal();
    syncErrorsInline();
    await refreshRecords({ silent: true });
    renderRecords();
    await refreshPreventaScopeData({ announceMissing: false });
  });

  camionLocalSelect.addEventListener("change", async () => {
    await handlePreventaTruckSelection("normal");
  });

  camionCrossSelect.addEventListener("change", async () => {
    await handlePreventaTruckSelection("cross_docking");
  });

  camionSearchInput?.addEventListener("input", () => {
    state.expandedTruckKey = "";
    renderPreventaTruckLists();
  });

  camionSelect.addEventListener("change", () => {
    if (!camionSelect.value) {
      state.pendingErrors = [];
      detectoErroresSelect.value = "";
      state.primerViajeDecisionKey = "";
      state.preventaAutofillKey = "";
      clearSelectedPreventaTrip({ preserveTruckSelection: true });
      syncErrorButtons();
      renderErrorItemsList();
      closeErrorModal();
      syncErrorsInline();
      updateStepper();
      return;
    }
    if (state.pendingErrors.length) {
      state.pendingErrors = state.pendingErrors.filter((item) => item.camion === camionSelect.value);
      renderErrorItemsList();
    }
    updateStepper();
  });

  // v3.0: detectoErrores se auto-calcula — este listener solo sincroniza botones legacy
  detectoErroresSelect.addEventListener("change", () => {
    syncErrorButtons();
    syncErrorsInline();
  });
  addLoadButton.addEventListener("click", () => {
    loadsContainer.prepend(createLoadItem());
    syncLoadButtons();
    renumberLoads();
    refreshErrorModalIfOpen();
    updateStepper();
  });

  dashboardDateButton.addEventListener("click", () => {
    const isOpen = !dashboardDatePopover.hidden;
    if (isOpen) {
      closeCalendar();
    } else {
      openCalendar();
    }
  });

  prevMonthButton.addEventListener("click", () => {
    calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() - 1, 1);
    renderCalendar();
  });

  nextMonthButton.addEventListener("click", () => {
    calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() + 1, 1);
    renderCalendar();
  });

  todayButton.addEventListener("click", () => {
    setSelectedDate(getToday());
  });

  closeCalendarButton.addEventListener("click", closeCalendar);

  document.addEventListener("click", (event) => {
    const inside = event.target.closest("[data-datepicker]");
    if (!inside) {
      closeCalendar();
    }
  });

  loadsContainer.addEventListener("click", (event) => {
    const ticketButton = event.target.closest("[data-ticket-toggle]");
    if (ticketButton) {
      event.preventDefault();
      const card = ticketButton.closest(".load-card");
      if (!card) {
        return;
      }
      const totalTickets = parseTicketCount(card.querySelector('input[name="ticketsCarga"]').value);
      const ticketNumber = Number(ticketButton.dataset.ticketNumber);
      const checkedSet = new Set(getStoredCheckedTickets(card, totalTickets));
      if (checkedSet.has(ticketNumber)) {
        checkedSet.delete(ticketNumber);
      } else {
        checkedSet.add(ticketNumber);
      }
      setStoredCheckedTickets(card, Array.from(checkedSet).sort((left, right) => left - right));
      renderTicketDots(card);
      updateStepper();
      return;
    }

    const toggleAllButton = event.target.closest("[data-toggle-all]");
    if (toggleAllButton) {
      event.preventDefault();
      const card = toggleAllButton.closest(".load-card");
      if (!card) {
        return;
      }
      const totalTickets = parseTicketCount(card.querySelector('input[name="ticketsCarga"]').value);
      const checkedTickets = getStoredCheckedTickets(card, totalTickets);
      const allChecked = totalTickets > 0 && checkedTickets.length === totalTickets;
      if (allChecked) {
        setStoredCheckedTickets(card, []);
      } else {
        const allTickets = Array.from({ length: totalTickets }, (_, index) => index + 1);
        setStoredCheckedTickets(card, allTickets);
      }
      renderTicketDots(card);
      updateStepper();
      return;
    }

    const button = event.target.closest("[data-remove-load]");
    if (button) {
      button.closest(".load-item-card").remove();
      syncLoadButtons();
      renumberLoads();
      updateStepper();
    }
    refreshErrorModalIfOpen();
  });

  loadsContainer.addEventListener("input", (event) => {
    if (event.target.matches('input[name="ticketsCarga"]')) {
      const card = event.target.closest(".load-card");
      if (card) {
        renderTicketDots(card);
      }
    }
    if (event.target.matches('input[name="numeroCarga"], input[name="ticketsCarga"]')) {
      refreshErrorModalIfOpen();
    }
  });

  form.addEventListener("reset", () => {
    if (suppressResetHandler) {
      return;
    }
    setTimeout(() => {
      if (state.editingId) {
        state.editingId = null;
        saveStatus.textContent = "Edición cancelada";
      } else {
        saveStatus.textContent = "Formulario limpio";
      }
      // Limpiar = reset total (no preservar turno ni camión)
      resetFormState({ preserveContext: false });
      renderRecords();
    }, 0);
  });


  recordsBody.addEventListener("click", async (event) => {
    const toggleButton = event.target.closest("[data-action-menu-toggle]");
    if (toggleButton) {
      const menu = toggleButton.closest(".row-menu");
      if (menu) {
        toggleActionMenuForRow(menu);
      }
      return;
    }

    const button = event.target.closest("button[data-action]");
    if (!button) {
      return;
    }

    const { action, id } = button.dataset;
    const record = state.records.find((item) => item.id === id);
    if (!record) {
      return;
    }

    if (action === "edit") {
      closeActionMenus();
      if (isHistoricalMonthLocked(record.fechaPreventa)) {
        saveStatus.textContent = getHistoricalLockMessage(record.fechaPreventa);
        return;
      }
      if (isRecordLocked(record)) {
        saveStatus.textContent = `Registro bloqueado: ya pasaron ${EDIT_WINDOW_HOURS} horas`;
        return;
      }
      state.editingId = id;
      state.role = record.role;
      updateRoleUI();
      await fillFormFromRecord(record);
      setFormMode();
      renderCalendar();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (action === "delete") {
      closeActionMenus();
      if (!canCurrentUserDeleteRecords()) {
        saveStatus.textContent = "Tu perfil no puede eliminar muestras";
        return;
      }
      if (isHistoricalMonthLocked(record.fechaPreventa)) {
        saveStatus.textContent = getHistoricalLockMessage(record.fechaPreventa);
        return;
      }
      if (isRecordLocked(record)) {
        saveStatus.textContent = `Registro bloqueado: ya pasaron ${EDIT_WINDOW_HOURS} horas`;
        return;
      }
      const confirmed = window.confirm(`¿Eliminar la muestra ${id}?`);
      if (!confirmed) {
        return;
      }
      try {
        await deleteRecord(id, record.sucursal);
        await refreshRecords({ silent: true });
        renderRecords();
        if (state.editingId === id) {
          resetFormState();
        }
        saveStatus.textContent = `Muestra eliminada: ${id}`;
      } catch (error) {
        saveStatus.textContent = "No se pudo eliminar la muestra";
      }
    }
  });

  document.addEventListener("click", (event) => {
    if (event.target.closest(".row-menu")) {
      return;
    }
    closeActionMenus();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (state.isSubmitting) {
      return;
    }

    if (Date.now() < state.submitCooldownUntil) {
      saveStatus.textContent = "Espera un momento, ya estamos procesando el último guardado";
      return;
    }

    state.isSubmitting = true;
    syncSubmitButtonState();

    try {
      // v3.0: auto-derivar tipoMuestra y detectoErrores antes de leer FormData
      autoSyncDerivedValues();
      const data = new FormData(form);
      const detectoErrores = data.get("detectoErrores");
      const fechaPreventa = dashboardDateInput.value;
      const viajeTipo = data.get("tipoViaje") === "Segundo" ? "Segundo" : "Primer";
      // Al editar, usar el camión del registro original como respaldo si el
      // select nativo quedó vacío (puede pasar si la preventa de esa fecha no tiene ese camión).
      const camion = cleanString(data.get("camion"))
        || (state.editingId ? cleanString(state.records.find((r) => r.id === state.editingId)?.camion) : "");
      const selectedTripCode = cleanString(state.selectedPreventaTripCode).toUpperCase();
      const loads = collectLoads();

      if (isHistoricalMonthLocked(fechaPreventa)) {
        saveStatus.textContent = getHistoricalLockMessage(fechaPreventa);
        await openFloatingModal({
          eyebrow: "Mes cerrado",
          title: "No puedes modificar esa fecha",
          messageHtml: `
            <p>La preventa <strong>${escapeHtml(formatDisplayDate(fechaPreventa))}</strong> pertenece a un mes cerrado.</p>
            <p>Solo un <strong>admin</strong> puede registrar, editar o eliminar muestras de meses anteriores.</p>
          `,
          confirmText: "Entendido",
          showCancel: false,
        });
        return;
      }

      if (!state.editingId && !state.preventaScopeData?.hasPreventa) {
        saveStatus.textContent = "No puedes registrar muestras sin preventa cargada para esta fecha.";
        await openFloatingModal({
          eyebrow: "Advertencia",
          title: "Preventa obligatoria",
          messageHtml: `
            <p>No hay preventa registrada para esta fecha y sucursal.</p>
            <p>Comunícate con <strong>Brian Mayorga</strong> para que te indique cómo subir la preventa antes de continuar.</p>
          `,
          confirmText: "Entendido",
          showCancel: false,
        });
        return;
      }

      if (!state.editingId && !camion) {
        saveStatus.textContent = "Selecciona un camión desde la preventa cargada.";
        return;
      }

      if (!state.editingId && !selectedTripCode) {
        saveStatus.textContent = "Selecciona un viaje del camión antes de guardar la muestra.";
        return;
      }

      if (!state.editingId) {
        const selectedTruck = findTruckInPreventaScope(camion, state.selectedPreventaTruckType);
        const duplicateTripRecord = findExistingRecordForTrip({
          sucursal: sucursalSelect.value,
          fechaPreventa,
          camion,
          tripCode: selectedTripCode,
          tripType: viajeTipo,
          truck: selectedTruck,
          truckType: state.selectedPreventaTruckType,
          editingId: state.editingId,
        });
        if (duplicateTripRecord) {
          await warnRecordedTripSelection({
            camion,
            tripCode: selectedTripCode,
            tripType: viajeTipo,
            existingRecord: duplicateTripRecord,
          });
          return;
        }
      }

      const hasInvalidLoad = loads.some(
        (load) => !load.numeroCarga || load.ticketsCarga === "" || parseTicketCount(load.ticketsCarga) === 0
      );
      if (hasInvalidLoad) {
        saveStatus.textContent = "Completa cada carga con tickets válidos (mínimo 1)";
        return;
      }

      // v3.0: detectoErrores se auto-deriva — no hay validación manual necesaria

      const loadsProgress = loads.map((load) => ({
        ...load,
        progress: getLoadProgress(load),
      }));
      const incompleteLoads = loadsProgress.filter((load) => !load.progress.isComplete);
      const hasIncompleteLoads = incompleteLoads.length > 0;

      let tipoMuestra = data.get("tipoMuestra");
      let motivoParcial = "";

      if (hasIncompleteLoads) {
        const pendientes = incompleteLoads.reduce(
          (sum, load) => sum + (load.progress.totalTickets - load.progress.checkedCount),
          0
        );
        const etiquetaPendientes = pendientes === 1 ? "ticket/pallet" : "tickets/pallets";
        const confirmed = await openFloatingModal({
          eyebrow: "Advertencia",
          title: "Faltan tickets por marcar",
          message:
            `Te quedan ${pendientes} ${etiquetaPendientes} sin marcar. Puedes cancelar o registrar igualmente como muestra parcial.`,
          confirmText: "Registrar parcial",
          cancelText: "Cancelar",
        });
        if (!confirmed) {
          saveStatus.textContent = "Guardado cancelado";
          return;
        }

        const reason = await openFloatingModal({
          eyebrow: "Trazabilidad",
          title: "Indica el motivo de la muestra parcial",
          message: "Este motivo quedará guardado junto al registro para revisión posterior.",
          confirmText: "Guardar motivo",
          cancelText: "Cancelar",
          requireReason: true,
        });
        if (!reason) {
          saveStatus.textContent = "Falta el motivo para una muestra parcial";
          setActiveFormSection(loadsContainer);
          return;
        }
        motivoParcial = reason;
        tipoMuestra = "Parcial";
        tipoMuestraSelect.value = "Parcial";
        syncTipoMuestraDisplay();
      }

      if (!hasIncompleteLoads) {
        tipoMuestra = "Total";
        tipoMuestraSelect.value = "Total";
        syncTipoMuestraDisplay();
      }

      const normalizedLoads = loadsProgress.map((load) => ({
        numeroCarga: load.numeroCarga,
        ticketsCarga: load.ticketsCarga,
        checkedTickets: load.progress.checkedTickets,
      }));

      const previousRecord = state.records.find((item) => item.id === state.editingId);
      const currentIdempotencyKey =
        state.draftIdempotencyKey || previousRecord?.idempotencyKey || createIdempotencyKey();
      state.draftIdempotencyKey = currentIdempotencyKey;
      if (isPartialType(tipoMuestra) && !motivoParcial && previousRecord?.motivoParcial) {
        motivoParcial = previousRecord.motivoParcial;
      }
      if (isPartialType(tipoMuestra) && !motivoParcial) {
        saveStatus.textContent = "Debes indicar el motivo antes de guardar una muestra parcial";
        setActiveFormSection(loadsContainer);
        return;
      }
      if (!isPartialType(tipoMuestra)) {
        motivoParcial = "";
      }

      const createdAt = previousRecord?.createdAt || new Date().toISOString();
      const errores = (detectoErrores === "SI" ? state.pendingErrors : []).map((item) =>
        normalizeErrorItem({ ...item, camion: camionSelect.value })
      );

      const record = {
        id: state.editingId || createId(),
        sucursal: sucursalSelect.value,
        fechaPreventa,
        turno: data.get("turno"),
        viajeTipo: tipoViajeSelect.value === "Segundo" ? "Segundo" : "Primer",
        viajeCodigo: state.selectedPreventaTripCode || previousRecord?.viajeCodigo || "",
        camion: camion,
        camionTipo: state.selectedPreventaTruckType || (camionCrossSelect?.value ? "cross_docking" : "normal"),
        loads: normalizedLoads,
        totalTickets: getTotalTickets(normalizedLoads),
        tipoMuestra,
        detectoErrores: errores.length ? "SI" : "NO",
        errores,
        motivoParcial,
        role: state.role,
        createdAt,
        idempotencyKey: currentIdempotencyKey,
      };

      const savedRecord = await upsertRecord(record);
      if (state.dataSource === "remote") {
        await refreshRecords({ silent: true });
      }
      if (state.editingId) {
        saveStatus.textContent = `Cambios guardados: ${savedRecord.id}`;
      } else {
        saveStatus.textContent = `Última muestra guardada: ${savedRecord.id}`;
      }
      renderRecords();
      state.submitCooldownUntil = Date.now() + 1200;
      clearNavDraft(); // Borrador ya no es necesario tras guardar exitosamente
      resetFormState();
      scrollToTopAfterSave();
    } catch (error) {
      saveStatus.textContent =
        error?.message || (state.dataSource === "remote"
          ? "No se pudo guardar en PostgreSQL, revisa conexión"
          : "No se pudo guardar la muestra");
    } finally {
      state.isSubmitting = false;
      syncSubmitButtonState();
    }
  });

  if (restoreShortcutMode) {
    await restoreErrorCodeShortcutIfNeeded();
    finishStartupOverlay();
    void Promise.allSettled([productsCatalogPromise, sucursalesCatalogPromise]);
    void detectDataSource().then(async () => {
      await refreshRecords({ silent: true });
      renderRecords();
      updateCamiones();
      if (state.dataSource === "remote") {
        saveStatus.textContent = "Conectado a PostgreSQL";
      }
    }).catch(() => {});
  } else {
    await Promise.all([
      refreshCamionesCatalog(sucursalSelect.value || "CE00"),
      refreshPickingsCatalog(sucursalSelect.value || "CE00"),
      (async () => {
        await detectDataSource();
        await refreshRecords({ silent: true });
      })(),
      refreshPreventaScopeData({ announceMissing: false }),
    ]);
    refreshPickingOptions({ preserveValue: false });
    updateCamiones();
    if (state.dataSource === "remote") {
      saveStatus.textContent = "Conectado a PostgreSQL";
    }
    renderRecords();
    finishStartupOverlay();
    // Intentar restaurar borrador de navegación (solo en flujo normal, no en shortcut)
    await maybeRestoreNavDraft();
  }
  setFormMode();

  // Guardar borrador automáticamente al salir de la página
  window.addEventListener("pagehide", saveNavDraft);
  window.addEventListener("beforeunload", saveNavDraft);
}

init().catch(() => {
  finishStartupOverlay();
  saveStatus.textContent = "No pudimos iniciar la app correctamente";
});

// Event listeners de V3.1
loadsContainer.addEventListener("input", updateStepper);
loadsContainer.addEventListener("click", (e) => {
  if (e.target.classList.contains("ticket-dot") || e.target.closest(".ticket-dot")) {
    setTimeout(updateStepper, 100);
  }
});
