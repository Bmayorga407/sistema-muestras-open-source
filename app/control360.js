/* ═══════════════════════════════════════════
   Control 360  ·  v0.4.7
   ═══════════════════════════════════════════ */

const ALLOWED_ROLES = ["expedicion", "jefe_sucursal", "jefe"];
const CONTROL360_PREFS_KEY = "muestras-control360-prefs-v1";
const CONTROL360_SESSION_PREFS_KEY = "muestras-control360-session-prefs-v1";
const CONTROL360_SNAPSHOTS_KEY = "muestras-control360-snapshots-v1";
const CONTROL360_SNAPSHOT_MAX_AGE_MS = 12 * 60 * 60 * 1000;
const CONTROL360_SNAPSHOT_LIMIT = 6;
const CONTROL360_STARTUP_MIN_VISIBLE_MS = 1500;

const MONTH_NAMES = [
  "Enero","Febrero","Marzo","Abril","Mayo","Junio",
  "Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre",
];

const EXTRAS_CONFIG = [
  { key: "plasticos", label: "Plásticos", icon: "♻️", type: "counter",    target: 5 },
  { key: "consumo",   label: "Consumo",   icon: "🧃", type: "counter", target: 1 },
  // type:"counter-ok": contador libre + botón OK para confirmar.
  // maxCapacity se llenará más adelante desde los datos del camión.
  { key: "pallets",   label: "Pallets",   icon: "📦", type: "counter-ok", maxCapacity: null },
];

// ── Estado global ────────────────────────────────────
const state = {
  authToken:     "",
  session:       null,
  selectedFecha: "",
  calendarMonth: null,
  analyses:      null,  // payload de la API
  trucks:        [],    // lista de camiones base

  // Estado de verificación por camión: Map<camionBase, truckState>
  // truckState = {
  //   loads: [{ carga, totalTickets, verified, tickets: boolean[] }]
  //   extras: { plasticos, consumo, pallets }
  // }
  detail: new Map(),

  // Revisiones guardadas en DB: Map<camionBase, revisionPayload>
  revisiones: new Map(),

  // Capacidades de pallets por camión: Map<numeroCamion, capacidadPallets>
  truckCapacities: new Map(),
  selectedSucursal: "",

  activeTruck:  null,
  doneExpanded: false,   // si el panel de listos está abierto
  isReadOnly:   false,
  startupStartedAt: 0,
  startupAnimations: [],
  introPlayed: false,
  railScrollTween: null,
  railMotionFrame: 0,
  railMotionItems: [],
  summaryFocusCleanup: null,
};

// ── Referencias DOM ──────────────────────────────────
const c360Main            = document.querySelector("#c360Main");
const c360Blocked         = document.querySelector("#c360Blocked");
const c360BlockedTitle    = document.querySelector("#c360BlockedTitle");
const c360BlockedMessage  = document.querySelector("#c360BlockedMessage");
const c360UserBadge       = document.querySelector("#c360UserBadge");
const c360SucursalWrap    = document.querySelector("#c360SucursalWrap");
const c360Sucursal        = document.querySelector("#c360Sucursal");

const c360DateButton      = document.querySelector("#c360DateButton");
const c360DateLabel       = document.querySelector("#c360DateLabel");
const c360Date            = document.querySelector("#c360Date");
const c360DatePopover     = document.querySelector("#c360DatePopover");
const c360PrevMonthBtn    = document.querySelector("#c360PrevMonthBtn");
const c360NextMonthBtn    = document.querySelector("#c360NextMonthBtn");
const c360TodayBtn        = document.querySelector("#c360TodayBtn");
const c360CloseCalendarBtn= document.querySelector("#c360CloseCalendarBtn");
const c360CalendarTitle   = document.querySelector("#c360CalendarTitle");
const c360CalendarGrid    = document.querySelector("#c360CalendarGrid");
const c360LoadButton      = document.querySelector("#c360LoadButton");
const c360DateStatus      = document.querySelector("#c360DateStatus");
const c360StartupOverlay  = document.querySelector("#c360StartupOverlay");
const c360StartupLabel    = document.querySelector("#c360StartupLabel");

const c360TruckSection    = document.querySelector("#c360TruckSection");
const c360TruckEyebrow    = document.querySelector("#c360TruckEyebrow");
const c360TruckTitle      = document.querySelector("#c360TruckTitle");
const c360TruckCount      = document.querySelector("#c360TruckCount");
const c360TruckRail       = document.querySelector("#c360TruckRail");

const c360SummaryButton   = document.querySelector("#c360SummaryButton");
const c360SummaryModal    = document.querySelector("#c360SummaryModal");
const c360SummaryClose    = document.querySelector("#c360SummaryClose");
const c360SummarySubtitle = document.querySelector("#c360SummarySubtitle");
const c360SummaryBody     = document.querySelector("#c360SummaryBody");

const c360DetailPanel     = document.querySelector("#c360DetailPanel");
const detailTruckHeading  = document.querySelector("#detailTruckHeading");
const detailProgress      = document.querySelector("#detailProgress");
const c360LoadList        = document.querySelector("#c360LoadList");
const c360ExtrasRow       = document.querySelector("#c360ExtrasRow");

if (window.gsap && window.ScrollTrigger) {
  gsap.registerPlugin(ScrollTrigger);
}

// ── Utilidades ───────────────────────────────────────
function cleanString(v) { return String(v || "").trim(); }
function redirectToLogin() { window.location.replace("/login"); }
function escapeHtml(s) {
  return String(s || "")
    .replace(/&/g,"&amp;").replace(/</g,"&lt;")
    .replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}
function formatDateDisplay(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}
function getTodayIso() {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,"0")}-${String(n.getDate()).padStart(2,"0")}`;
}
function compareTruckNumbers(a, b) {
  const n = s => { const v = parseInt(String(s||"0").replace(/\D/g,""),10); return isNaN(v)?0:v; };
  return n(a) - n(b);
}
function formatSavedTime(isoOrString) {
  if (!isoOrString) return "";
  try {
    const str = cleanString(isoOrString).replace(" ", "T");
    const d = new Date(str);
    if (isNaN(d.getTime())) return str;
    return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  } catch { return cleanString(isoOrString); }
}

// ── Helpers de animación GSAP para modales ───────────
function animateModalIn(overlay) {
  const panel = overlay.querySelector(".c360-modal");
  gsap.set(overlay, { autoAlpha: 0 });
  gsap.set(panel, { scale: 0.92, y: 14 });
  gsap.to(overlay, { autoAlpha: 1, duration: 0.2, ease: "power2.out" });
  gsap.to(panel, { scale: 1, y: 0, duration: 0.38, ease: "back.out(1.6)" });
}
function animateModalOut(overlay, onDone) {
  const panel = overlay.querySelector(".c360-modal");
  gsap.to(panel, { scale: 0.94, y: 8, duration: 0.16, ease: "power2.in" });
  gsap.to(overlay, { autoAlpha: 0, duration: 0.2, ease: "power2.in",
    onComplete: () => {
      overlay.hidden = true;
      gsap.set(overlay, { clearProps: "all" });
      if (panel) gsap.set(panel, { clearProps: "all" });
      onDone?.();
    }
  });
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

function readSessionJson(key) {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeSessionJson(key, value) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function getControl360SessionOwner(session = state.session) {
  const userId = cleanString(session?.userId);
  const username = cleanString(session?.username).toLowerCase();
  return userId || username;
}

function pruneControl360Snapshots(rawSnapshots) {
  const snapshots = rawSnapshots && typeof rawSnapshots === "object" ? rawSnapshots : {};
  const now = Date.now();
  return Object.fromEntries(
    Object.entries(snapshots)
      .filter(([, entry]) => entry && typeof entry === "object")
      .filter(([, entry]) => typeof entry.savedAt === "number" && now - entry.savedAt <= CONTROL360_SNAPSHOT_MAX_AGE_MS)
      .sort((left, right) => Number(right[1].savedAt || 0) - Number(left[1].savedAt || 0))
      .slice(0, CONTROL360_SNAPSHOT_LIMIT)
  );
}

function getCurrentSucursal() {
  return state.session?.isAdmin
    ? cleanString(c360Sucursal?.value || state.selectedSucursal)
    : cleanString(state.session?.sucursal);
}

function getControl360ScopeKey({ sucursal = "", fecha = "" } = {}) {
  return [cleanString(sucursal).toUpperCase(), cleanString(fecha)].join("|");
}

function persistControl360Prefs() {
  const selectedFecha = cleanString(state.selectedFecha);
  const selectedSucursal = cleanString(getCurrentSucursal()).toUpperCase();

  writeSessionJson(CONTROL360_SESSION_PREFS_KEY, {
    owner: getControl360SessionOwner(),
    selectedFecha,
  });

  writeLocalJson(CONTROL360_PREFS_KEY, {
    selectedSucursal,
  });
}

function loadControl360Prefs() {
  const prefs = readLocalJson(CONTROL360_PREFS_KEY);
  state.selectedFecha = getTodayIso();
  state.selectedSucursal = cleanString(prefs?.selectedSucursal).toUpperCase();
}

function loadControl360SessionPrefs() {
  const today = getTodayIso();
  const owner = getControl360SessionOwner();
  const prefs = readSessionJson(CONTROL360_SESSION_PREFS_KEY);
  const savedOwner = cleanString(prefs?.owner);
  const savedFecha = cleanString(prefs?.selectedFecha);

  state.selectedFecha = savedOwner && savedOwner === owner && /^\d{4}-\d{2}-\d{2}$/.test(savedFecha)
    ? savedFecha
    : today;

  persistControl360Prefs();
}

function readControl360Snapshot(scopeKey) {
  const cleanedScopeKey = cleanString(scopeKey);
  if (!cleanedScopeKey) {
    return null;
  }
  const snapshots = pruneControl360Snapshots(readLocalJson(CONTROL360_SNAPSHOTS_KEY));
  writeLocalJson(CONTROL360_SNAPSHOTS_KEY, snapshots);
  return snapshots[cleanedScopeKey] || null;
}

function persistControl360Snapshot({ sucursal = "", fecha = "" } = {}) {
  const scopeKey = getControl360ScopeKey({ sucursal, fecha });
  if (!cleanString(scopeKey) || !state.analyses) {
    return;
  }
  const snapshots = pruneControl360Snapshots(readLocalJson(CONTROL360_SNAPSHOTS_KEY));
  snapshots[scopeKey] = {
    savedAt: Date.now(),
    analyses: state.analyses || {},
    revisiones: Array.from(state.revisiones.values()),
    truckCapacities: Array.from(state.truckCapacities.entries()),
  };
  writeLocalJson(CONTROL360_SNAPSHOTS_KEY, pruneControl360Snapshots(snapshots));
}

function hydrateControl360Snapshot({ sucursal = "", fecha = "" } = {}) {
  const snapshot = readControl360Snapshot(getControl360ScopeKey({ sucursal, fecha }));
  if (!snapshot) {
    return false;
  }

  state.analyses = snapshot.analyses || {};
  state.trucks = extractBaseTrucks(state.analyses);
  state.activeTruck = null;
  state.detail = new Map();
  state.revisiones = new Map(
    Array.isArray(snapshot.revisiones)
      ? snapshot.revisiones.map((revision) => [cleanString(revision?.camionBase), revision]).filter(([key]) => key)
      : []
  );
  state.truckCapacities = new Map(Array.isArray(snapshot.truckCapacities) ? snapshot.truckCapacities : []);
  c360TruckEyebrow.textContent = `Preventa ${formatDateDisplay(fecha)}`;
  c360TruckTitle.textContent = "Viajes base";
  c360TruckCount.textContent = state.trucks.length
    ? `${state.trucks.length} camión${state.trucks.length !== 1 ? "es" : ""}`
    : "Sin datos";
  renderTruckRail(state.trucks);
  applyRevisionStatesToRail();
  c360TruckSection.hidden = !state.trucks.length;
  c360DetailPanel.hidden = true;
  c360DateStatus.hidden = !!state.trucks.length;
  c360DateStatus.textContent = state.trucks.length ? "" : "No hay viajes base (U/A) para esta fecha.";
  return true;
}

let c360StartupHideTimer = 0;
let c360StartupFinishTimer = 0;
function canRunC360Gsap() {
  return Boolean(window.gsap) && !window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
}

function stopC360StartupAnimation() {
  if (!Array.isArray(state.startupAnimations) || !state.startupAnimations.length) {
    return;
  }
  state.startupAnimations.forEach((animation) => animation?.kill?.());
  state.startupAnimations = [];
}

function startC360StartupAnimation() {
  stopC360StartupAnimation();
  if (!canRunC360Gsap()) {
    return;
  }

  const card = c360StartupOverlay.querySelector(".c360-startup-card");
  const logo = c360StartupOverlay.querySelector(".c360-startup-logo");
  const shine = c360StartupOverlay.querySelector(".c360-startup-shine");
  const title = c360StartupOverlay.querySelector(".c360-startup-card strong");
  const label = c360StartupOverlay.querySelector(".c360-startup-card p");
  const progress = c360StartupOverlay.querySelector(".c360-startup-progress span");

  const intro = gsap.timeline({ defaults: { ease: "power3.out", overwrite: "auto" } });
  intro
    .fromTo(card, { autoAlpha: 0, y: 26, scale: 0.96 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.52 })
    .fromTo(logo, { autoAlpha: 0, y: 18, scale: 0.92 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.54 }, "-=0.38")
    .fromTo([title, label, progress], { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.34, stagger: 0.055 }, "-=0.2");

  state.startupAnimations = [
    intro,
    gsap.to(logo, { y: -4, scale: 1.018, duration: 1.25, ease: "sine.inOut", repeat: -1, yoyo: true, overwrite: "auto" }),
    gsap.fromTo(shine, { xPercent: -120, autoAlpha: 0 }, {
      xPercent: 620,
      autoAlpha: 1,
      duration: 1.45,
      ease: "power2.inOut",
      repeat: -1,
      repeatDelay: 0.22,
      overwrite: "auto",
    }),
    gsap.to(progress, { xPercent: 270, duration: 1.25, ease: "power1.inOut", repeat: -1, overwrite: "auto" }),
  ];
}

function setStartupOverlayVisible(visible, message = "Cargando preventa...") {
  if (!c360StartupOverlay) {
    return;
  }
  if (c360StartupLabel && message) {
    c360StartupLabel.textContent = message;
  }
  if (c360StartupHideTimer) {
    window.clearTimeout(c360StartupHideTimer);
    c360StartupHideTimer = 0;
  }
  if (visible) {
    if (c360StartupFinishTimer) {
      window.clearTimeout(c360StartupFinishTimer);
      c360StartupFinishTimer = 0;
    }
    state.startupStartedAt = window.performance?.now?.() || Date.now();
    c360StartupOverlay.hidden = false;
    c360StartupOverlay.classList.remove("is-leaving");
    startC360StartupAnimation();
    return;
  }
  stopC360StartupAnimation();
  c360StartupOverlay.classList.add("is-leaving");
  c360StartupHideTimer = window.setTimeout(() => {
    c360StartupOverlay.hidden = true;
    c360StartupOverlay.classList.remove("is-leaving");
    if (window.gsap) {
      gsap.set(c360StartupOverlay, { clearProps: "all" });
    }
  }, 430);
}

function runControl360IntroAnimation() {
  if (state.introPlayed) {
    return;
  }
  state.introPlayed = true;
  if (!canRunC360Gsap()) {
    return;
  }

  const header = document.querySelector(".c360-header");
  const headerItems = document.querySelectorAll(".c360-header .brand-row > *, .c360-header .header-main > *");
  const datePanel = document.querySelector(".c360-date-panel");
  const truckSection = !c360TruckSection.hidden ? c360TruckSection : null;
  const cards = [header, datePanel, truckSection].filter(Boolean);

  gsap.timeline({ defaults: { duration: 0.42, ease: "power3.out" } })
    .from(cards, { autoAlpha: 0, y: 28, scale: 0.985, stagger: 0.08, clearProps: "all" })
    .from(headerItems, { autoAlpha: 0, y: 14, duration: 0.3, stagger: 0.045, clearProps: "all" }, "-=0.28")
    .from(".date-panel-controls > *", { autoAlpha: 0, y: 12, duration: 0.28, stagger: 0.06, clearProps: "all" }, "-=0.18")
    .from(c360TruckRail?.querySelectorAll(".truck-done-toggle-btn, .truck-btn, .truck-rail-empty"), {
      autoAlpha: 0,
      y: 16,
      scale: 0.96,
      duration: 0.32,
      stagger: 0.035,
      clearProps: "all",
    }, "-=0.08");
}

function finishStartupOverlay({ animateIntro = true } = {}) {
  if (c360StartupFinishTimer) {
    window.clearTimeout(c360StartupFinishTimer);
    c360StartupFinishTimer = 0;
  }
  const now = window.performance?.now?.() || Date.now();
  const startedAt = state.startupStartedAt || now;
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  const waitMs = reduceMotion ? 0 : Math.max(0, CONTROL360_STARTUP_MIN_VISIBLE_MS - (now - startedAt));

  c360StartupFinishTimer = window.setTimeout(() => {
    c360StartupFinishTimer = 0;
    setStartupOverlayVisible(false);
    if (!animateIntro) {
      return;
    }
    requestAnimationFrame(() => requestAnimationFrame(runControl360IntroAnimation));
  }, waitMs);
}

// ── API ──────────────────────────────────────────────
async function requestApi(path, opts = {}) {
  const res = await fetch(path, {
    headers: {
      "Content-Type": "application/json",
      ...(state.authToken ? { Authorization: `Bearer ${state.authToken}` } : {}),
      ...(opts.headers || {}),
    },
    ...opts,
  });
  let data = {};
  try { data = await res.json(); } catch { data = {}; }
  if (res.status === 401) { window.MUESTRAS_SESSION?.clearSession?.(); redirectToLogin(); throw new Error("Sesión expirada"); }
  if (!res.ok || data?.ok === false) throw new Error(data?.error || "Error en la solicitud");
  return data;
}

// ── Calendario ───────────────────────────────────────
function renderCalendar(year, month) {
  state.calendarMonth = { year, month };
  c360CalendarTitle.textContent = `${MONTH_NAMES[month]} ${year}`;
  const today    = getTodayIso();
  const selected = state.selectedFecha;
  const firstWD  = (new Date(year, month, 1).getDay() + 6) % 7;
  const dimMonth = new Date(year, month+1, 0).getDate();
  const dimPrev  = new Date(year, month, 0).getDate();
  const total    = Math.ceil((firstWD + dimMonth) / 7) * 7;
  const cells    = [];

  for (let i = 0; i < total; i++) {
    let day, iso, outside = false;
    if (i < firstWD) {
      day = dimPrev - (firstWD - i - 1); outside = true;
      const pm = month===0?11:month-1, py = month===0?year-1:year;
      iso = `${py}-${String(pm+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
    } else if (i >= firstWD + dimMonth) {
      day = i - firstWD - dimMonth + 1; outside = true;
      const nm = month===11?0:month+1, ny = month===11?year+1:year;
      iso = `${ny}-${String(nm+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
    } else {
      day = i - firstWD + 1;
      iso = `${year}-${String(month+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
    }
    const cls = ["calendar-day", outside?"is-outside":"", iso===today?"is-today":"", iso===selected?"is-selected":""].filter(Boolean).join(" ");
    cells.push(`<button class="${cls}" type="button" data-date="${iso}">${day}</button>`);
  }
  c360CalendarGrid.innerHTML = cells.join("");
}

function openCalendar() {
  const ref = state.selectedFecha || getTodayIso();
  const [y, m] = ref.split("-").map(Number);
  renderCalendar(y, m - 1);
  c360DatePopover.hidden = false;
  c360DateButton.setAttribute("aria-expanded","true");
}
function closeCalendar() {
  c360DatePopover.hidden = true;
  c360DateButton.setAttribute("aria-expanded","false");
}
function selectDate(iso) {
  state.selectedFecha = iso;
  c360Date.value = iso;
  c360DateLabel.textContent = formatDateDisplay(iso);
  c360LoadButton.disabled = false;
  persistControl360Prefs();
  closeCalendar();
}

// ── Extracción de camiones ───────────────────────────
function extractBaseTrucks(analyses) {
  const map = new Map();
  (analyses?.local?.records || []).forEach(r => {
    if (cleanString(r.tripKind) !== "first") return;
    const base = cleanString(r.camionBase);
    if (!base) return;
    if (!map.has(base)) map.set(base, { camionBase: base, loads: new Set() });
    if (cleanString(r.carga)) map.get(base).loads.add(cleanString(r.carga));
  });
  return Array.from(map.values())
    .sort((a,b) => compareTruckNumbers(a.camionBase, b.camionBase))
    .map(t => ({ ...t, totalCargas: t.loads.size }));
}

// ── Estado de detalle por camión ─────────────────────
function initTruckDetail(camionBase) {
  if (state.detail.has(camionBase)) return state.detail.get(camionBase);

  const records = (state.analyses?.local?.records || [])
    .filter(r => cleanString(r.camionBase) === camionBase && cleanString(r.tripKind) === "first")
    .sort((a,b) => String(a.carga).localeCompare(String(b.carga), "es", { numeric: true }));

  const loads = records.map(r => ({
    carga:       cleanString(r.carga),
    totalTickets: Number(r.tickets) || 0,
    verified:    false,
    tickets:     Array(Number(r.tickets) || 0).fill(false),
  }));

  const cap = state.truckCapacities.get(camionBase);
  const detail = {
    loads,
    extras: { plasticos: 0, consumo: 0, pallets: { count: 0, confirmed: false } },
    manualObservations: [],
    palletMaxCapacity: cap !== undefined ? cap : null,
    userModified: false,
    readyStateInitialized: false,
    lastReadyToSave: false,
    showReadyBurst: false,
    readyBurstTimer: 0,
  };
  state.detail.set(camionBase, detail);

  // Hidratar desde revisión guardada en DB si existe
  if (state.revisiones.has(camionBase)) {
    hydrateDetailFromRevision(camionBase, state.revisiones.get(camionBase));
  }

  return detail;
}

// ── Observaciones y estado serializable ─────────────
function generateObservations(detail) {
  const obs = [];
  detail.loads.forEach(load => {
    if (!load.verified) {
      obs.push(`Faltaba verificar la carga ${load.carga}`);
    } else {
      const missingNums = load.tickets.map((t, i) => !t ? i + 1 : null).filter(n => n !== null);
      if (missingNums.length > 0) {
        obs.push(`Faltaba ticket N°${missingNums.join("-")} en la carga ${load.carga}`);
      }
    }
  });
  const plasticosVal = detail.extras.plasticos;
  const plasticosCfg = EXTRAS_CONFIG.find(c => c.key === "plasticos");
  if (plasticosVal !== plasticosCfg.target) {
    const diff = plasticosVal - plasticosCfg.target;
    const absDiff = Math.abs(diff);
    obs.push(diff > 0
      ? `Llevaba ${absDiff} plástico${absDiff !== 1 ? "s" : ""} de más`
      : `Faltaba${absDiff !== 1 ? "n" : ""} ${absDiff} plástico${absDiff !== 1 ? "s" : ""}`);
  }
  const consumoVal = detail.extras.consumo;
  const consumoCfg = EXTRAS_CONFIG.find(c => c.key === "consumo");
  if (consumoVal !== consumoCfg.target) {
    const diff = consumoVal - consumoCfg.target;
    const absDiff = Math.abs(diff);
    obs.push(diff > 0
      ? `Llevaba ${absDiff} consumo${absDiff !== 1 ? "s" : ""} de más`
      : `Faltaba${absDiff !== 1 ? "n" : ""} ${absDiff} consumo${absDiff !== 1 ? "s" : ""}`);
  }
  const pallets = detail.extras.pallets;
  const maxCap  = detail.palletMaxCapacity ?? null;
  if (maxCap !== null) {
    if (pallets.count !== maxCap) {
      const diff = pallets.count - maxCap;
      const absDiff = Math.abs(diff);
      if (pallets.count === 0) {
        obs.push("Pallets: sin registrar");
      } else if (diff > 0) {
        obs.push(`Pallet${absDiff !== 1 ? "s" : ""}: se carg${absDiff !== 1 ? "aron" : "ó"} ${absDiff} de más`);
      } else {
        obs.push(`Pallet${absDiff !== 1 ? "s" : ""}: falta${absDiff !== 1 ? "n" : ""} ${absDiff}`);
      }
    }
  } else {
    // Sin capacidad máxima configurada: solo avisar si no se ingresó nada
    if (pallets.count === 0) {
      obs.push("Pallets: sin registrar");
    }
  }
  return obs;
}

function buildEstado(detail) {
  return {
    loads: detail.loads.map(l => ({
      carga:    l.carga,
      verified: l.verified,
      tickets:  l.tickets.slice(),
    })),
    extras: {
      plasticos: detail.extras.plasticos,
      consumo:   detail.extras.consumo,
      pallets:   { count: detail.extras.pallets.count, confirmed: detail.extras.pallets.confirmed },
    },
    manualObservations: (detail.manualObservations || []).slice(),
  };
}

function hydrateDetailFromRevision(camionBase, revision) {
  const detail = state.detail.get(camionBase);
  if (!detail || !revision?.estado) return;
  const savedLoads  = Array.isArray(revision.estado.loads) ? revision.estado.loads : [];
  const savedExtras = revision.estado.extras || {};

  detail.loads.forEach(load => {
    const saved = savedLoads.find(sl => sl.carga === load.carga);
    if (!saved) return;
    load.verified = saved.verified === true;
    load.tickets  = load.tickets.map((_, i) => saved.tickets?.[i] === true);
  });

  if (typeof savedExtras.plasticos === "number")  detail.extras.plasticos = savedExtras.plasticos;
  if (typeof savedExtras.consumo === "number") detail.extras.consumo = savedExtras.consumo;
  if (savedExtras.pallets) {
    detail.extras.pallets.count     = Number(savedExtras.pallets.count) || 0;
    detail.extras.pallets.confirmed = savedExtras.pallets.confirmed === true;
  }

  // Restaurar observaciones manuales guardadas
  if (Array.isArray(revision.estado.manualObservations)) {
    detail.manualObservations = revision.estado.manualObservations.slice();
  }
}

function isTruckSavedCurrent(camionBase) {
  const revision = state.revisiones.get(camionBase);
  if (!revision) return false;

  const detail = state.detail.get(camionBase);
  if (!detail) return true;

  const currentState = buildEstado(detail);
  const currentObservations = [...generateObservations(detail), ...(detail.manualObservations || [])];
  const currentComplete = isTruckComplete(camionBase);

  return JSON.stringify(currentState) === JSON.stringify(revision.estado || {})
    && JSON.stringify(currentObservations) === JSON.stringify(Array.isArray(revision.observaciones) ? revision.observaciones : [])
    && currentComplete === (revision.esCompleto === true);
}

// ── Capacidades de pallets por camión ────────────────
async function loadTruckCapacities(sucursal) {
  try {
    const params = new URLSearchParams({ sucursal });
    const payload = await requestApi(`/api/camiones?${params}`, { method: "GET" });
    state.truckCapacities = new Map();
    const allTrucks = [
      ...(payload.camiones?.normal || []),
      ...(payload.camiones?.crossDocking || []),
    ];
    allTrucks.forEach(t => {
      const num = cleanString(t.numeroCamion);
      if (num && t.capacidadPallets !== null && t.capacidadPallets !== undefined) {
        state.truckCapacities.set(num, Number(t.capacidadPallets));
      }
    });
    // Si hay un camión activo con detalle ya inicializado, actualizar su capacidad
    if (state.activeTruck) {
      const detail = state.detail.get(state.activeTruck);
      if (detail) {
        const cap = state.truckCapacities.get(state.activeTruck);
        detail.palletMaxCapacity = cap !== undefined ? cap : null;
        renderExtras(state.activeTruck);
      }
    }
  } catch { /* no crítico */ }
}

// ── Revisiones en DB ─────────────────────────────────
async function loadRevisiones(sucursal, fecha) {
  state.revisiones = new Map();
  try {
    const params = new URLSearchParams({ sucursal, fecha });
    const payload = await requestApi(`/api/control360?${params}`, { method: "GET" });
    (payload.revisiones || []).forEach(rev => {
      state.revisiones.set(cleanString(rev.camionBase), rev);
    });
    applyRevisionStatesToRail();
  } catch { /* no crítico — la app funciona offline igual */ }
}

function applyRevisionStatesToRail() {
  renderTruckRail(state.trucks);
  const pending = state.trucks.filter(t => !state.revisiones.has(t.camionBase)).length;
  const total   = state.trucks.length;
  c360TruckCount.textContent = state.revisiones.size > 0
    ? `${pending} pendiente${pending !== 1 ? "s" : ""}`
    : `${total} camión${total !== 1 ? "es" : ""}`;
}

function toggleDoneSection() {
  if (!state.doneExpanded) {
    state.doneExpanded = true;
    renderTruckRail(state.trucks, { doneTransition: "expand" });
    return;
  }

  const doneItems = c360TruckRail.querySelectorAll(".truck-btn.is-done, .truck-done-separator");
  const pendingItems = c360TruckRail.querySelectorAll(".truck-btn:not(.is-done), .truck-rail-empty");
  if (!canRunC360Gsap() || !doneItems.length) {
    state.doneExpanded = false;
    renderTruckRail(state.trucks, { doneTransition: "collapse" });
    return;
  }

  const tl = gsap.timeline({
    defaults: { overwrite: true },
    onComplete: () => {
      state.doneExpanded = false;
      renderTruckRail(state.trucks, { doneTransition: "collapse" });
    },
  });

  tl.to(doneItems, {
    autoAlpha: 0,
    x: -28,
    scale: 0.9,
    duration: 0.34,
    ease: "power2.inOut",
    stagger: { each: 0.035, from: "end" },
  })
    .to(pendingItems, {
      x: -10,
      scale: 0.985,
      duration: 0.2,
      ease: "power2.out",
      stagger: 0.018,
    }, "<0.08");
}

// ── Helpers de turno y ritmo ─────────────────────────
function getRevisionShift(updatedAt) {
  if (!updatedAt) return null;
  const m = cleanString(updatedAt).match(/[T ](\d{2}):(\d{2})/);
  if (!m) return null;
  const mins = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  if (mins >= 420  && mins < 840)  return "mañana";
  if (mins >= 840  && mins < 1410) return "tarde";
  if (mins >= 1410 || mins < 420)  return "noche";
  return null;
}

function calcRitmo(revisiones) {
  const timestamps = Array.from(revisiones.values())
    .map(r => r.updatedAt ? new Date(r.updatedAt).getTime() : null)
    .filter(Boolean);
  if (timestamps.length < 2) return null;

  const firstMs   = Math.min(...timestamps);
  const nowMs     = Date.now();
  const elapsedH  = (nowMs - firstMs) / 3_600_000;
  if (elapsedH < 0.05) return null; // menos de 3 min, sin dato útil

  const porHora = revisiones.size / elapsedH;
  return Math.round(porHora * 10) / 10; // 1 decimal
}

function getActiveShiftEnd() {
  const now  = new Date();
  const mins = now.getHours() * 60 + now.getMinutes();
  // mañana 07-14, tarde 14-23:30, noche 23:30-07
  if (mins >= 420  && mins < 840)  return { label: "Turno mañana", endH: 14, endM: 0 };
  if (mins >= 840  && mins < 1410) return { label: "Turno tarde",  endH: 23, endM: 30 };
  return { label: "Turno noche", endH: 7, endM: 0 };
}

function setupModalFocus(overlay, initialFocus, onEscape) {
  if (!overlay) return () => {};
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const focusableSelector = [
    "a[href]",
    "button:not([disabled])",
    "textarea:not([disabled])",
    "input:not([disabled])",
    "select:not([disabled])",
    "[tabindex]:not([tabindex='-1'])",
  ].join(",");

  function getFocusable() {
    return Array.from(overlay.querySelectorAll(focusableSelector))
      .filter(el => el instanceof HTMLElement && el.offsetParent !== null);
  }

  function handleKey(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      onEscape?.();
      return;
    }
    if (e.key !== "Tab") return;
    const focusable = getFocusable();
    if (!focusable.length) {
      e.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  document.addEventListener("keydown", handleKey);
  window.setTimeout(() => {
    const target = initialFocus || getFocusable()[0];
    target?.focus();
  }, 60);

  return () => {
    document.removeEventListener("keydown", handleKey);
    if (previousFocus?.isConnected) previousFocus.focus();
  };
}

// ── Modal Resumen diario ─────────────────────────────
function openSummaryModal() {
  const sucursal = state.session?.isAdmin
    ? cleanString(c360Sucursal?.value)
    : cleanString(state.session?.sucursal);
  const fecha = state.selectedFecha;

  // Subtítulo: fecha + sucursal si hay datos cargados
  if (fecha) {
    const parts = [formatDateDisplay(fecha)];
    const sucNombre = cleanString(state.session?.sucursalNombre || state.session?.sucursal || sucursal);
    if (sucNombre) parts.push(sucNombre);
    c360SummarySubtitle.textContent = parts.join(" · ");
  } else {
    c360SummarySubtitle.textContent = "Sin preventa cargada";
  }

  renderSummaryBody();
  c360SummaryModal.hidden = false;
  const summaryPanel = c360SummaryModal.querySelector(".c360-summary-panel");
  gsap.set(c360SummaryModal, { autoAlpha: 0 });
  gsap.set(summaryPanel, { x: "100%" });
  gsap.to(c360SummaryModal, { autoAlpha: 1, duration: 0.25, ease: "power2.out" });
  gsap.to(summaryPanel, { x: 0, duration: 0.38, ease: "power3.out" });
  state.summaryFocusCleanup?.();
  state.summaryFocusCleanup = setupModalFocus(c360SummaryModal, c360SummaryClose, closeSummaryModal);
}

function closeSummaryModal() {
  const summaryPanel = c360SummaryModal.querySelector(".c360-summary-panel");
  const cleanupFocus = state.summaryFocusCleanup;
  state.summaryFocusCleanup = null;
  gsap.to(summaryPanel, { x: "100%", duration: 0.3, ease: "power3.in" });
  gsap.to(c360SummaryModal, { autoAlpha: 0, duration: 0.3, ease: "power2.in",
    onComplete: () => {
      c360SummaryModal.hidden = true;
      gsap.set(c360SummaryModal, { clearProps: "all" });
      gsap.set(summaryPanel, { clearProps: "all" });
      cleanupFocus?.();
    }
  });
}

function renderSummaryBody() {
  const hasTrucks = state.trucks.length > 0;

  if (!hasTrucks) {
    c360SummaryBody.innerHTML = `
      <div class="c360-summary-empty">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>
        <p>Carga una preventa para ver el resumen del día.</p>
      </div>`;
    return;
  }

  // ── Cálculo de KPIs ──────────────────────────────
  const total        = state.trucks.length;
  const guardados    = state.revisiones.size;
  const completos    = Array.from(state.revisiones.values()).filter(r => r.esCompleto).length;
  const conObs       = Array.from(state.revisiones.values()).filter(r =>
    Array.isArray(r.observaciones) && r.observaciones.length > 0
  ).length;
  const pendientes   = total - guardados;
  const pctGuardados = total > 0 ? Math.round((guardados / total) * 100) : 0;

  // ── Controlados por turno ──────────────────────────
  let mañanaCount = 0, tardeCount = 0, nocheCount = 0;
  state.revisiones.forEach(rev => {
    const shift = getRevisionShift(rev.updatedAt);
    if      (shift === "mañana") mañanaCount++;
    else if (shift === "tarde")  tardeCount++;
    else if (shift === "noche")  nocheCount++;
  });
  const now    = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  let activeShift = null;
  if      (nowMin >= 420  && nowMin < 840)  activeShift = "mañana";
  else if (nowMin >= 840  && nowMin < 1410) activeShift = "tarde";
  else if (nowMin >= 1410 || nowMin < 420)  activeShift = "noche";

  const pctTurno = c => total > 0 ? Math.round(c / total * 100) : 0;

  const turnoCard = (label, range, count, mod, isActive) => `
    <div class="c360-turno-card ${isActive ? "is-active" : ""} c360-turno-card--${mod}">
      <div class="c360-turno-header">
        <div>
          <p class="c360-turno-label">${label}</p>
          <p class="c360-turno-range">${range}</p>
        </div>
        ${isActive ? '<span class="c360-turno-badge">En curso</span>' : ""}
      </div>
      <div class="c360-turno-count">
        <span class="c360-turno-num">${count}</span>
        <span class="c360-turno-sep"> / </span>
        <span class="c360-turno-total">${total}</span>
      </div>
      <div class="c360-kpi-bar-track">
        <div class="c360-kpi-bar-fill" style="width:${pctTurno(count)}%"></div>
      </div>
    </div>`;

  // ── Ritmo ──────────────────────────────────────────
  const ritmo = calcRitmo(state.revisiones);
  let ritmoHtml = "";
  if (ritmo !== null && pendientes > 0) {
    const shiftEnd  = getActiveShiftEnd();
    const endDate   = new Date();
    endDate.setHours(shiftEnd.endH, shiftEnd.endM, 0, 0);
    if (endDate <= now) endDate.setDate(endDate.getDate() + 1);
    const horasRestantes = (endDate - now) / 3_600_000;
    const alcanza        = ritmo * horasRestantes >= pendientes;
    const minsPorCamion  = ritmo > 0 ? Math.round(60 / ritmo) : null;

    ritmoHtml = `
      <div class="c360-summary-section">
        <p class="c360-summary-section-title eyebrow">Ritmo de revisión</p>
        <div class="c360-ritmo-card ${alcanza ? "c360-ritmo-card--ok" : "c360-ritmo-card--warn"}">
          <div class="c360-ritmo-main">
            <span class="c360-ritmo-value">${ritmo.toFixed(1)}</span>
            <span class="c360-ritmo-unit">camiones/hora</span>
          </div>
          <p class="c360-ritmo-sub">
            ${minsPorCamion !== null ? `≈ ${minsPorCamion} min por camión · ` : ""}${alcanza
              ? `A este ritmo se termina antes del fin del ${shiftEnd.label.toLowerCase()}.`
              : `A este ritmo <strong>no alcanza</strong> para terminar en el ${shiftEnd.label.toLowerCase()}.`}
          </p>
        </div>
      </div>`;
  } else if (ritmo !== null && pendientes === 0) {
    ritmoHtml = `
      <div class="c360-summary-section">
        <p class="c360-summary-section-title eyebrow">Ritmo de revisión</p>
        <div class="c360-ritmo-card c360-ritmo-card--ok">
          <div class="c360-ritmo-main">
            <span class="c360-ritmo-value">${ritmo.toFixed(1)}</span>
            <span class="c360-ritmo-unit">camiones/hora</span>
          </div>
          <p class="c360-ritmo-sub">Todos los camiones completados.</p>
        </div>
      </div>`;
  }

  c360SummaryBody.innerHTML = `
    <div class="c360-kpi-grid">

      <div class="c360-kpi-card">
        <span class="c360-kpi-icon">🚛</span>
        <span class="c360-kpi-value">${total}</span>
        <span class="c360-kpi-label">Camiones programados</span>
      </div>

      <div class="c360-kpi-card c360-kpi-card--progress">
        <span class="c360-kpi-icon">📋</span>
        <span class="c360-kpi-value">${guardados}<span class="c360-kpi-of">/${total}</span></span>
        <span class="c360-kpi-label">Revisados</span>
        <div class="c360-kpi-bar-track">
          <div class="c360-kpi-bar-fill" style="width:${pctGuardados}%"></div>
        </div>
        <span class="c360-kpi-pct">${pctGuardados}%</span>
      </div>

      <div class="c360-kpi-card ${completos === total && total > 0 ? "c360-kpi-card--green" : ""}">
        <span class="c360-kpi-icon">✅</span>
        <span class="c360-kpi-value">${completos}</span>
        <span class="c360-kpi-label">Completos sin observaciones</span>
      </div>

      <div class="c360-kpi-card ${conObs > 0 ? "c360-kpi-card--warn" : ""}">
        <span class="c360-kpi-icon">⚠️</span>
        <span class="c360-kpi-value">${conObs}</span>
        <span class="c360-kpi-label">Con observaciones</span>
      </div>

      <div class="c360-kpi-card ${pendientes === 0 ? "c360-kpi-card--green" : ""}">
        <span class="c360-kpi-icon">⏳</span>
        <span class="c360-kpi-value">${pendientes}</span>
        <span class="c360-kpi-label">Pendientes</span>
      </div>

    </div>

    <div class="c360-summary-section">
      <p class="c360-summary-section-title eyebrow">Controlados por turno</p>
      <div class="c360-turnos-grid">
        ${turnoCard("Turno mañana", "07:00 – 14:00", mañanaCount, "manana", activeShift === "mañana")}
        ${turnoCard("Turno tarde",  "14:00 – 23:30", tardeCount,  "tarde",  activeShift === "tarde")}
        ${turnoCard("Turno noche",  "23:30 – 07:00", nocheCount,  "noche",  activeShift === "noche")}
      </div>
    </div>

    ${ritmoHtml}

    ${guardados > 0 ? renderSummaryObsList() : ""}
  `;
}

function renderSummaryObsList() {
  const trucks = state.trucks.filter(t => {
    const rev = state.revisiones.get(t.camionBase);
    return rev && Array.isArray(rev.observaciones) && rev.observaciones.length > 0;
  });
  if (!trucks.length) return "";

  const rows = trucks.map(t => {
    const rev = state.revisiones.get(t.camionBase);
    const obsList = rev.observaciones.map(o =>
      `<li class="c360-obs-item">${escapeHtml(o)}</li>`
    ).join("");
    return `
      <div class="c360-obs-truck">
        <div class="c360-obs-truck-header">
          <span class="c360-obs-truck-num">Camión ${escapeHtml(t.camionBase)}</span>
          <span class="c360-obs-truck-count">${rev.observaciones.length} obs.</span>
        </div>
        <ul class="c360-obs-list">${obsList}</ul>
      </div>`;
  }).join("");

  return `
    <div class="c360-summary-section">
      <p class="c360-summary-section-title eyebrow">Observaciones registradas</p>
      ${rows}
    </div>`;
}

// ── Modal de confirmación ────────────────────────────
function showSaveConfirmModal(observations, onConfirm) {
  const overlay    = document.querySelector("#c360SaveModal");
  const obsList    = document.querySelector("#c360ModalObsList");
  const cancelBtn  = document.querySelector("#c360ModalCancel");
  const confirmBtn = document.querySelector("#c360ModalConfirm");

  // Si por algún motivo no hay modal en el DOM, guardar directamente
  if (!overlay) { onConfirm(); return; }

  obsList.innerHTML = observations.map(o => `<li>${escapeHtml(o)}</li>`).join("");
  overlay.hidden = false;
  animateModalIn(overlay);
  const cleanupFocus = setupModalFocus(overlay, cancelBtn, close);

  function close() {
    animateModalOut(overlay, () => {
      cancelBtn.removeEventListener("click", handleCancel);
      confirmBtn.removeEventListener("click", handleConfirm);
      overlay.removeEventListener("click", handleOverlay);
      cleanupFocus();
    });
  }
  function handleCancel()  { close(); }
  function handleConfirm() { close(); onConfirm(); }
  function handleOverlay(e) { if (e.target === overlay) close(); }

  cancelBtn.addEventListener("click",  handleCancel);
  confirmBtn.addEventListener("click", handleConfirm);
  overlay.addEventListener("click",    handleOverlay);
}

// ── Borrar revisión ──────────────────────────────────
async function performDelete(camionBase) {
  const sucursal = state.session?.isAdmin
    ? cleanString(c360Sucursal?.value)
    : cleanString(state.session?.sucursal);
  const fecha = state.selectedFecha;
  if (!sucursal || !fecha) return;

  try {
    await requestApi("/api/control360", {
      method: "DELETE",
      body: JSON.stringify({ sucursal, fecha, camionBase }),
    });

    // Borrar del estado local
    state.revisiones.delete(camionBase);
    state.detail.delete(camionBase);

    // Si el camión borrado estaba activo, cerrar panel de detalle
    if (state.activeTruck === camionBase) {
      state.activeTruck = null;
      c360DetailPanel.hidden = true;
    }

    state.doneExpanded = true;
    applyRevisionStatesToRail();
  } catch (err) {
    // Mostrar error inline si el panel de detalle sigue abierto
    const errEl = document.querySelector("#c360SaveError");
    if (errEl) {
      errEl.textContent = err.message || "No se pudo borrar la revisión.";
      errEl.hidden = false;
    }
  }
}

function showDeleteConfirmModal(camionBase) {
  const overlay    = document.querySelector("#c360DeleteModal");
  const bodyEl     = document.querySelector("#c360DeleteModalBody");
  const cancelBtn  = document.querySelector("#c360DeleteModalCancel");
  const confirmBtn = document.querySelector("#c360DeleteModalConfirm");
  if (!overlay) { void performDelete(camionBase); return; }

  if (bodyEl) {
    bodyEl.textContent = `Se eliminará la revisión del camión ${camionBase}. El camión volverá a estado pendiente y deberá revisarse nuevamente.`;
  }
  overlay.hidden = false;
  animateModalIn(overlay);
  const cleanupFocus = setupModalFocus(overlay, cancelBtn, close);

  function close() {
    animateModalOut(overlay, () => {
      cancelBtn?.removeEventListener("click", handleCancel);
      confirmBtn?.removeEventListener("click", handleConfirm);
      overlay.removeEventListener("click", handleOverlay);
      cleanupFocus();
    });
  }
  function handleCancel()  { close(); }
  function handleConfirm() { close(); void performDelete(camionBase); }
  function handleOverlay(e) { if (e.target === overlay) close(); }

  cancelBtn?.addEventListener("click",  handleCancel);
  confirmBtn?.addEventListener("click", handleConfirm);
  overlay.addEventListener("click",    handleOverlay);
}

// ── Animación de éxito al guardar ───────────────────
function showSaveSuccessAnimation(camionBase) {
  const esCompleto = isTruckComplete(camionBase);
  const sourceRect = c360DetailPanel.getBoundingClientRect();

  // 1. Inyectar overlay verde sobre el panel de detalle
  const overlay = document.createElement("div");
  overlay.className = "c360-save-success-overlay";
  overlay.innerHTML = `
    <div class="c360-save-success-inner">
      <div class="c360-save-success-icon">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          aria-hidden="true"
          stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="20 6 9 17 4 12"></polyline>
        </svg>
      </div>
      <span class="c360-save-success-label">${esCompleto ? "¡Camión listo!" : "¡Guardado!"}</span>
      <span class="c360-save-success-sub">${esCompleto ? "Revisión completa" : "Con observaciones"}</span>
    </div>`;
  c360DetailPanel.appendChild(overlay);

  if (!canRunC360Gsap()) {
    c360DetailPanel.hidden = true;
    overlay.remove();
    state.activeTruck = null;
    state.doneExpanded = false;
    applyRevisionStatesToRail();
    return;
  }

  const ghost = createArchiveGhost(camionBase, sourceRect);
  const inner = overlay.querySelector(".c360-save-success-inner");
  const icon  = overlay.querySelector(".c360-save-success-icon");
  const label = overlay.querySelector(".c360-save-success-label");
  const sub   = overlay.querySelector(".c360-save-success-sub");

  // Fijar estado inicial para animar con GSAP (reemplaza los CSS keyframes del overlay)
  gsap.set([icon, label, sub], { autoAlpha: 0, y: 10, scale: 0.85 });

  const tl = gsap.timeline({ defaults: { overwrite: true } });

  tl
    .from(overlay, { autoAlpha: 0, scale: 0.94, duration: 0.28, ease: "back.out(1.8)" })
    .to(icon,  { autoAlpha: 1, scale: 1, y: 0, duration: 0.38, ease: "elastic.out(1, 0.55)" }, "+=0.04")
    .to(label, { autoAlpha: 1, scale: 1, y: 0, duration: 0.28, ease: "back.out(1.6)" },         "<0.08")
    .to(sub,   { autoAlpha: 1, scale: 1, y: 0, duration: 0.22, ease: "power2.out" },             "<0.08")
    .to(inner, {
      scale: 0.86,
      y: -8,
      autoAlpha: 0,
      duration: 0.26,
      ease: "power2.inOut",
    }, "+=0.52")
    .to(ghost, {
      autoAlpha: 1,
      scale: 1,
      y: -8,
      duration: 0.32,
      ease: "back.out(1.45)",
    }, "-=0.08")
    .to(c360DetailPanel, {
      autoAlpha: 0,
      y: -18,
      scale: 0.82,
      duration: 0.4,
      ease: "power3.inOut",
    }, "-=0.18")
    .add(() => {
      c360DetailPanel.hidden = true;
      gsap.set(c360DetailPanel, { clearProps: "all" });
      overlay.remove();
      state.activeTruck = null;
      state.doneExpanded = false;
      applyRevisionStatesToRail();
      positionArchiveGhostAtSource(ghost, sourceRect);
    })
    .add(() => animateTruckArchiveToDone(camionBase, ghost), "+=0.08");
}

function createArchiveGhost(camionBase, sourceRect) {
  if (!sourceRect) {
    return null;
  }

  const ghost = document.createElement("div");
  ghost.className = "c360-archive-ghost";
  ghost.innerHTML = `
    <span class="c360-archive-ghost-check" aria-hidden="true">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        aria-hidden="true"
        stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="20 6 9 17 4 12"></polyline>
      </svg>
    </span>
    <span class="c360-archive-ghost-text">Archivando camión ${escapeHtml(camionBase)}</span>
  `;
  document.body.appendChild(ghost);
  positionArchiveGhostAtSource(ghost, sourceRect);
  gsap.set(ghost, { scale: 0.72, autoAlpha: 0 });
  return ghost;
}

function positionArchiveGhostAtSource(ghost, sourceRect) {
  if (!ghost || !sourceRect) {
    return;
  }
  gsap.set(ghost, {
    position: "fixed",
    left: sourceRect.left + sourceRect.width / 2,
    top: sourceRect.top + Math.min(sourceRect.height * 0.46, 220),
    xPercent: -50,
    yPercent: -50,
    zIndex: 11000,
  });
}

function animateTruckArchiveToDone(camionBase, ghost) {
  if (!canRunC360Gsap() || !ghost) {
    return;
  }

  let doneToggle = document.querySelector("#c360DoneToggle");
  if (!doneToggle) {
    gsap.to(ghost, { autoAlpha: 0, scale: 0.7, duration: 0.22, ease: "power2.in" });
    return;
  }

  const currentRect = ghost.getBoundingClientRect();
  const startX = currentRect.left + currentRect.width / 2;
  const startY = currentRect.top + currentRect.height / 2;
  gsap.set(ghost, {
    left: startX,
    top: startY,
    xPercent: -50,
    yPercent: -50,
    x: 0,
    y: 0,
  });

  const railTop = c360TruckSection.getBoundingClientRect().top + window.scrollY - 18;
  window.scrollTo({ top: Math.max(0, railTop), behavior: "smooth" });

  let endX = startX;
  let endY = startY;

  const tl = gsap.timeline({ defaults: { overwrite: "auto" } });

  // ── 1. Rebote de preparación (Disney anticipation) ──
  // Va primero, visible y dramático, mientras el scroll smooth termina
  tl.to(ghost, {
    scale: 1.12,
    y: -32,
    duration: 0.28,
    ease: "back.out(2.5)",
  })

  // ── 2. Leer destino DESPUÉS del rebote ─────────────
  // El scroll smooth (~300ms) ya terminó; las coords son correctas
  .add(() => {
    doneToggle = document.querySelector("#c360DoneToggle");
    if (!doneToggle) return;
    const targetRect = doneToggle.getBoundingClientRect();
    endX = targetRect.left + targetRect.width / 2;
    endY = targetRect.top + targetRect.height / 2;
    doneToggle.classList.add("is-archive-target");
    gsap.to(doneToggle, {
      scale: 1.1,
      boxShadow: "0 22px 46px rgba(38, 168, 78, 0.28), 0 0 0 6px rgba(38, 168, 78, 0.14)",
      duration: 0.3,
      ease: "power2.out",
    });
  }, "+=0.14")

  // ── 3. Vuelo en arco parabólico ────────────────────
  // X e Y con eases distintos crean la curva sin MotionPath.
  // Las function values se evalúan aquí, cuando endX/endY ya son correctos.
  .addLabel("fly")
  .to(ghost, {
    x: () => endX - startX,
    ease: "power2.inOut",
    duration: 0.78,
  }, "fly")
  // Y: sube rápido con power2.out, baja rápido con power3.in → parábola
  .to(ghost, {
    y: () => (endY - startY) / 2 - 80,
    ease: "power2.out",
    duration: 0.39,
  }, "fly")
  .to(ghost, {
    y: () => endY - startY,
    ease: "power3.in",
    duration: 0.39,
  }, "fly+=0.39")
  // Escala y rotación durante el vuelo
  .to(ghost, {
    scale: 0.36,
    rotation: -8,
    ease: "power1.inOut",
    duration: 0.78,
  }, "fly")

  // ── Aterrizaje ──────────────────────────────────────
  .to(ghost, {
    autoAlpha: 0,
    scale: 0.08,
    duration: 0.18,
    ease: "power3.in",
  }, "fly+=0.72")
  .add(() => {
    if (!doneToggle) return;
    doneToggle.classList.remove("is-archive-target");
    ghost.remove();
    // Rebote elástico satisfactorio al recibir el ghost
    gsap.fromTo(doneToggle, { scale: 1.1 }, {
      scale: 1,
      duration: 0.55,
      ease: "elastic.out(1.2, 0.45)",
      clearProps: "transform,boxShadow",
    });
    // Ring de impacto
    const ring = document.createElement("div");
    ring.className = "c360-landing-ring";
    doneToggle.style.position = "relative";
    doneToggle.appendChild(ring);
    gsap.fromTo(ring,
      { scale: 0.6, autoAlpha: 0.8 },
      { scale: 1.9, autoAlpha: 0, duration: 0.48, ease: "power2.out",
        onComplete: () => ring.remove() }
    );
    // Camiones pendientes reaparecen escalonados
    gsap.fromTo(
      c360TruckRail.querySelectorAll(".truck-btn:not(.is-done), .truck-rail-empty"),
      { autoAlpha: 0, y: 10, scale: 0.97 },
      { autoAlpha: 1, y: 0, scale: 1, duration: 0.32, stagger: 0.032, ease: "power3.out", clearProps: "all" }
    );
  });
}

function createArchivePath(sourceRect, targetRect) {
  if (!sourceRect || !targetRect) {
    return null;
  }
  const startX = sourceRect.left + sourceRect.width / 2;
  const startY = sourceRect.top + sourceRect.height / 2;
  const endX = targetRect.left + targetRect.width / 2;
  const endY = targetRect.top + targetRect.height / 2;
  const dx = endX - startX;
  const dy = endY - startY;
  const distance = Math.sqrt(dx * dx + dy * dy);
  const angle = Math.atan2(dy, dx) * 180 / Math.PI;
  const path = document.createElement("div");
  path.className = "c360-archive-path";
  document.body.appendChild(path);
  gsap.set(path, {
    position: "fixed",
    left: startX,
    top: startY,
    width: distance,
    rotation: angle,
    x: 0,
    y: -1,
    zIndex: 10999,
  });
  return path;
}

// ── Guardar revisión ─────────────────────────────────
const SAVE_BTN_INNER = `
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
  Guardar revisión`;
const SAVE_READY_BTN_INNER = `
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>
  Camión listo para guardar`;

function getSaveButtonInner(isReady) {
  return isReady ? SAVE_READY_BTN_INNER : SAVE_BTN_INNER;
}

async function performSave(camionBase, sucursal, fecha) {
  const detail = state.detail.get(camionBase);
  if (!detail) return;

  const saveBtn   = document.querySelector("#c360SaveBtn");
  const saveError = document.querySelector("#c360SaveError");

  if (saveBtn)   { saveBtn.disabled = true; saveBtn.textContent = "Guardando…"; }
  if (saveError) saveError.hidden = true;

  const estado     = buildEstado(detail);
  const autoObs    = generateObservations(detail);
  const manualObs  = detail.manualObservations || [];
  const observaciones = [...autoObs, ...manualObs];
  const esCompleto = isTruckComplete(camionBase);

  try {
    const result = await requestApi("/api/control360", {
      method: "POST",
      body: JSON.stringify({ sucursal, fecha, camionBase, estado, observaciones, esCompleto }),
    });

    state.revisiones.set(camionBase, {
      camionBase,
      estado,
      observaciones,
      esCompleto:  result.esCompleto,
      actorNombre: result.actorNombre,
      saveCount:   result.saveCount,
      updatedAt:   result.updatedAt,
    });

    // Limpiar flag de modificaciones locales
    const savedDetail = state.detail.get(camionBase);
    if (savedDetail) savedDetail.userModified = false;

    // Disparar animación de éxito y cerrar el panel
    showSaveSuccessAnimation(camionBase);
  } catch (err) {
    const btnAgain = document.querySelector("#c360SaveBtn");
    if (btnAgain) {
      btnAgain.disabled = false;
      btnAgain.innerHTML = getSaveButtonInner(isTruckComplete(camionBase));
      btnAgain.classList.toggle("is-ready", isTruckComplete(camionBase));
    }
    const errAgain = document.querySelector("#c360SaveError");
    if (errAgain) {
      errAgain.textContent = err.message || "No se pudo guardar la revisión.";
      errAgain.hidden = false;
    }
  }
}

function saveRevision(camionBase) {
  const detail = state.detail.get(camionBase);
  if (!detail) return;

  const sucursal = state.session?.isAdmin
    ? cleanString(c360Sucursal?.value)
    : cleanString(state.session?.sucursal);
  const fecha = state.selectedFecha;
  if (!sucursal || !fecha) return;

  // Solo las auto-generadas disparan la confirmación (las manuales son intencionales)
  const autoObs = generateObservations(detail);

  if (autoObs.length > 0) {
    showSaveConfirmModal(autoObs, () => performSave(camionBase, sucursal, fecha));
    return;
  }

  performSave(camionBase, sucursal, fecha);
}

// ── Panel de guardado ────────────────────────────────
function renderSaveSection(camionBase) {
  const saveSection = document.querySelector("#c360SaveSection");
  if (!saveSection) return;

  const rev       = state.revisiones.get(camionBase);
  const detail    = state.detail.get(camionBase);
  const manualObs = detail?.manualObservations || [];
  const isSynced  = !!rev && !detail?.userModified;
  const isDirty   = !!rev && !!detail?.userModified;
  const isReadyToSave = isTruckComplete(camionBase);
  const showReadyBurst = detail?.showReadyBurst === true;

  // Badge de guardado
  const badgeHtml = rev && isSynced
    ? `<div class="c360-save-badge">
         <svg class="c360-save-badge-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
         Guardado por <strong>${escapeHtml(rev.actorNombre)}</strong>
         · ${escapeHtml(formatSavedTime(rev.updatedAt))}
         · ${rev.saveCount} ${rev.saveCount === 1 ? "vez" : "veces"}
       </div>`
    : isDirty
      ? `<div class="c360-save-badge c360-save-badge--warning">
           <svg class="c360-save-badge-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 9v4"/><path d="M12 17h.01"/><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/></svg>
           Tienes cambios locales sin guardar en este camión
         </div>`
    : "";

  // Lista de observaciones manuales
  const manualObsHtml = manualObs.length > 0
    ? `<div class="c360-manual-obs-section">
         <p class="c360-manual-obs-label">Observaciones manuales</p>
         ${manualObs.map((obs, i) => `
           <div class="c360-manual-obs-item">
             <span class="c360-manual-obs-text">${escapeHtml(obs)}</span>
             <button class="c360-manual-obs-remove" type="button" data-obs-index="${i}" aria-label="Eliminar observación">✕</button>
           </div>`).join("")}
       </div>`
    : "";

  saveSection.innerHTML = `
    ${manualObsHtml}
    <div class="c360-save-row">
      ${badgeHtml}
      <div class="c360-save-actions">
        ${rev ? `
        <button class="c360-delete-control-btn" type="button" id="c360DeleteControlBtn" title="Borrar control" aria-label="Borrar control de este camión">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
        </button>` : ""}
        <button class="c360-add-obs-btn" type="button" id="c360AddObsBtn">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          Añadir observación
        </button>
        <button class="c360-save-btn ${isReadyToSave ? "is-ready" : ""} ${showReadyBurst ? "is-ready-burst" : ""}" type="button" id="c360SaveBtn">
          ${getSaveButtonInner(isReadyToSave)}
        </button>
      </div>
    </div>
    <p class="c360-save-error" id="c360SaveError" hidden></p>
  `;

  document.querySelector("#c360AddObsBtn")?.addEventListener("click", () => {
    if (state.isReadOnly) return;
    showAddObsModal(camionBase);
  });
  document.querySelector("#c360SaveBtn")?.addEventListener("click", () => {
    if (state.isReadOnly) return;
    saveRevision(camionBase);
  });
  document.querySelector("#c360DeleteControlBtn")?.addEventListener("click", () => {
    if (state.isReadOnly) return;
    showDeleteConfirmModal(camionBase);
  });

  saveSection.querySelectorAll(".c360-manual-obs-remove").forEach(btn => {
    btn.addEventListener("click", () => {
      const i = Number(btn.dataset.obsIndex);
      detail.manualObservations.splice(i, 1);
      detail.userModified = true;
      renderSaveSection(camionBase);
    });
  });
}

// ── Modal: añadir observación manual ────────────────
function showAddObsModal(camionBase) {
  const overlay    = document.querySelector("#c360ObsModal");
  const textarea   = document.querySelector("#c360ObsTextarea");
  const cancelBtn  = document.querySelector("#c360ObsCancel");
  const confirmBtn = document.querySelector("#c360ObsConfirm");
  if (!overlay) return;

  textarea.value = "";
  overlay.hidden = false;
  animateModalIn(overlay);
  const cleanupFocus = setupModalFocus(overlay, textarea, close);

  function close() {
    animateModalOut(overlay, () => {
      cancelBtn.removeEventListener("click",  handleCancel);
      confirmBtn.removeEventListener("click", handleConfirm);
      overlay.removeEventListener("click",    handleOverlay);
      textarea.removeEventListener("keydown", handleKey);
      cleanupFocus();
    });
  }

  function handleCancel() { close(); }

  function handleConfirm() {
    const text = cleanString(textarea.value);
    if (!text) { textarea.focus(); return; }
    const detail = state.detail.get(camionBase);
    if (!detail) { close(); return; }
    if (!Array.isArray(detail.manualObservations)) detail.manualObservations = [];
    detail.manualObservations.push(text);
    detail.userModified = true;
    close();
    renderSaveSection(camionBase);
  }

  function handleOverlay(e) { if (e.target === overlay) close(); }

  // Ctrl+Enter / Cmd+Enter confirma
  function handleKey(e) {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) handleConfirm();
  }

  cancelBtn.addEventListener("click",  handleCancel);
  confirmBtn.addEventListener("click", handleConfirm);
  overlay.addEventListener("click",    handleOverlay);
  textarea.addEventListener("keydown", handleKey);
}

// ── Renderizado del panel de detalle ─────────────────
function isLoadComplete(load) {
  return load.verified && load.tickets.length > 0 && load.tickets.every(Boolean);
}

function isExtraDone(cfg, val, detail) {
  if (cfg.type === "counter") return val === cfg.target;
  if (cfg.type === "counter-ok") {
    const max = detail?.palletMaxCapacity ?? null;
    // Con capacidad máxima: se considera OK al llegar o superar la capacidad esperada.
    return max !== null ? val?.count >= max : (val?.count ?? 0) > 0;
  }
  return val === true || val === "igual";
}

function getPalletHalfCapacity(detail) {
  const max = Number(detail?.palletMaxCapacity);
  if (!Number.isFinite(max) || max <= 0) return null;
  return Math.ceil(max / 2);
}

function isTruckComplete(camionBase) {
  const detail = state.detail.get(camionBase);
  if (!detail || !detail.loads.length) return false;
  const allLoads  = detail.loads.every(isLoadComplete);
  const allExtras = EXTRAS_CONFIG.every(cfg => isExtraDone(cfg, detail.extras[cfg.key], detail));
  return allLoads && allExtras;
}

function updateTruckButton(camionBase) {
  const btn = c360TruckRail.querySelector(`.truck-btn[data-truck="${CSS.escape(camionBase)}"]`);
  if (!btn) return;

  const rev            = state.revisiones.get(camionBase);
  const detail         = state.detail.get(camionBase);
  const isSaved        = !!rev;
  const isDirty        = isSaved && !!detail?.userModified;
  const showGreen      = isSaved && !isDirty;

  btn.classList.toggle("is-done",  showGreen);
  btn.classList.toggle("is-saved", isSaved);
  btn.classList.toggle("is-dirty", isDirty);

  const cargasLbl = detail
    ? (detail.loads.length === 1 ? "1 carga" : `${detail.loads.length} cargas`)
    : btn.querySelector(".truck-btn-loads")?.textContent || "";

  const label = isDirty
    ? "Sin guardar"
    : showGreen
      ? ((rev?.esCompleto === true) ? "Completo" : "Guardado")
      : cargasLbl;

  btn.innerHTML = showGreen
    ? `<span class="truck-btn-check">
         <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>
       </span>
       <span class="truck-btn-number">${escapeHtml(camionBase)}</span>
       <span class="truck-btn-loads">${label}</span>`
    : `<span class="truck-btn-number">${escapeHtml(camionBase)}</span>
       <span class="truck-btn-loads">${escapeHtml(cargasLbl)}</span>`;

  if (!showGreen && isDirty) {
    btn.innerHTML = `<span class="truck-btn-number">${escapeHtml(camionBase)}</span>
      <span class="truck-btn-loads">${escapeHtml(label)}</span>`;
  }
}

function updateProgress(camionBase) {
  const detail = state.detail.get(camionBase);
  if (!detail) return;
  refreshTicketTotalWidget(detail);
  const total    = detail.loads.length;
  const complete = detail.loads.filter(isLoadComplete).length;
  const extDone  = EXTRAS_CONFIG.filter(cfg => isExtraDone(cfg, detail.extras[cfg.key], detail)).length;

  if (total === 0) {
    if (!detail.readyStateInitialized) {
      detail.readyStateInitialized = true;
    }
    detail.lastReadyToSave = false;
    if (detail.readyBurstTimer) {
      window.clearTimeout(detail.readyBurstTimer);
      detail.readyBurstTimer = 0;
    }
    detail.showReadyBurst = false;
    detailProgress.innerHTML = "";
    updateTruckButton(camionBase);
    if (state.activeTruck === camionBase) {
      renderSaveSection(camionBase);
    }
    return;
  }

  const allLoads  = complete === total;
  const allExtras = extDone === 3;
  const allDone   = allLoads && allExtras;

  if (!detail.readyStateInitialized) {
    detail.readyStateInitialized = true;
    detail.lastReadyToSave = allDone;
    detail.showReadyBurst = false;
  } else if (!detail.lastReadyToSave && allDone) {
    detail.showReadyBurst = true;
    if (detail.readyBurstTimer) {
      window.clearTimeout(detail.readyBurstTimer);
    }
    detail.readyBurstTimer = window.setTimeout(() => {
      const currentDetail = state.detail.get(camionBase);
      if (!currentDetail) return;
      currentDetail.showReadyBurst = false;
      currentDetail.readyBurstTimer = 0;
      if (state.activeTruck === camionBase) {
        renderSaveSection(camionBase);
      }
    }, 1800);
  } else if (!allDone) {
    if (detail.readyBurstTimer) {
      window.clearTimeout(detail.readyBurstTimer);
      detail.readyBurstTimer = 0;
    }
    detail.showReadyBurst = false;
  }
  detail.lastReadyToSave = allDone;

  detailProgress.innerHTML = `
    <span class="progress-pill ${allLoads  ? "is-done" : ""}">${complete}/${total} cargas</span>
    <span class="progress-pill ${allExtras ? "is-done" : ""}">${extDone}/3 checks</span>
    ${allDone ? '<span class="progress-pill is-complete">✓ Camión OK</span>' : ""}
  `;

  updateTruckButton(camionBase);
  if (state.activeTruck === camionBase) {
    renderSaveSection(camionBase);
  }
}

function renderLoadRow(load, camionBase, loadIndex) {
  const complete = isLoadComplete(load);
  const ticketsHtml = load.verified
    ? load.tickets.map((checked, ti) => `
        <button
          class="ticket-circle ${checked ? "is-checked" : ""}"
          type="button"
          data-load="${loadIndex}"
          data-ticket="${ti}"
          aria-label="Ticket ${ti+1}${checked ? " (marcado)" : ""}"
        >
          <span class="ticket-num">${ti + 1}</span>
        </button>`).join("")
    : "";

  const countChecked = load.tickets.filter(Boolean).length;
  const ticketMeta = load.verified
    ? `<span class="load-ticket-meta ${complete ? "is-done" : ""}">${countChecked}/${load.totalTickets}</span>`
    : `<span class="load-ticket-hint">Toca para verificar</span>`;

  return `
    <div class="load-row ${complete ? "is-complete" : ""} ${load.verified && !complete ? "is-open" : ""}" data-load-index="${loadIndex}">
      <div class="load-row-left">
        <button
          class="load-pill ${load.verified ? "is-verified" : ""} ${complete ? "is-complete" : ""}"
          type="button"
          data-load="${loadIndex}"
          aria-label="Carga ${escapeHtml(load.carga)}, ${load.verified ? "verificada" : "pendiente de verificar"}"
        >
          ${load.verified
            ? `<svg class="load-pill-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>`
            : `<span class="load-pill-dot"></span>`
          }
          ${escapeHtml(load.carga)}
        </button>
        ${ticketMeta}
      </div>
      <div class="ticket-row ${load.verified ? "" : "is-hidden"}">
        ${ticketsHtml}
      </div>
    </div>`;
}

function renderTicketTotal(detail) {
  const totalTickets = Array.isArray(detail?.loads)
    ? detail.loads.reduce((sum, load) => sum + (Number(load?.totalTickets) || 0), 0)
    : 0;
  const palletsCount = Number(detail?.extras?.pallets?.count) || 0;
  const ticketDelta = totalTickets - palletsCount;

  return `
    <div class="c360-ticket-total" aria-label="Total de tickets del camión">
      <span class="c360-ticket-total-face c360-ticket-total-face--default" aria-hidden="false">
        <span class="c360-ticket-total-label">Tickets</span>
        <strong class="c360-ticket-total-value">${totalTickets}</strong>
      </span>
      <span class="c360-ticket-total-face c360-ticket-total-face--hover" aria-hidden="true">
        <span class="c360-ticket-total-label">Resta</span>
        <strong class="c360-ticket-total-value">${ticketDelta}</strong>
      </span>
    </div>`;
}

function refreshTicketTotalWidget(detail) {
  const ticketTotalCard = c360LoadList?.querySelector(".c360-ticket-total");
  if (!ticketTotalCard) return;

  const totalTickets = Array.isArray(detail?.loads)
    ? detail.loads.reduce((sum, load) => sum + (Number(load?.totalTickets) || 0), 0)
    : 0;
  const palletsCount = Number(detail?.extras?.pallets?.count) || 0;
  const ticketDelta = totalTickets - palletsCount;

  const ticketsValueEl = ticketTotalCard.querySelector(".c360-ticket-total-face--default .c360-ticket-total-value");
  const deltaValueEl = ticketTotalCard.querySelector(".c360-ticket-total-face--hover .c360-ticket-total-value");
  if (ticketsValueEl) ticketsValueEl.textContent = String(totalTickets);
  if (deltaValueEl) deltaValueEl.textContent = String(ticketDelta);
}

function renderExtras(camionBase) {
  const detail = state.detail.get(camionBase);
  if (!detail) return;

  c360ExtrasRow.innerHTML = EXTRAS_CONFIG.map((cfg) => {
    const { key, label, icon, type, target } = cfg;
    const val  = detail.extras[key];
    const done = isExtraDone(cfg, val, detail);

    if (type === "counter") {
      const over = val > target;
      const stateClass = done ? "is-done" : over ? "is-over" : "";
      const statusText = done ? `✓ ${target} plásticos` : over ? `¡${val - target} de más!` : `${target - val} faltan`;
      const fillAction = done ? "clear" : "complete";
      const fillLabel = done ? "Borrar" : "Completar";
      const fillAriaLabel = done
        ? `Borrar ${label.toLowerCase()} y comenzar de cero`
        : `Completar ${label.toLowerCase()} al objetivo`;
      return `
        <div class="extra-check extra-check--counter ${stateClass}" data-extra="${key}">
          <span class="extra-icon">${icon}</span>
          <span class="extra-label">${label}</span>
          <div class="extra-counter-control">
            <div class="extra-counter">
              <button class="extra-counter-btn" type="button" data-extra="${key}" data-action="dec" aria-label="Restar uno">−</button>
              <span class="extra-counter-value ${stateClass}">${val}</span>
              <button class="extra-counter-btn" type="button" data-extra="${key}" data-action="inc" aria-label="Sumar uno">+</button>
            </div>
            <button
              class="extra-fill-btn ${done ? "is-clear" : "is-complete"}"
              type="button"
              data-extra="${key}"
              data-fill-type="counter"
              data-fill-action="${fillAction}"
              aria-label="${fillAriaLabel}"
            >${fillLabel}</button>
          </div>
          <span class="extra-counter-status ${stateClass}">${statusText}</span>
        </div>`;
    }

    if (type === "counter-ok") {
      const { count } = val;
      const max    = detail.palletMaxCapacity ?? null;
      const halfCapacity = getPalletHalfCapacity(detail);
      const isOver = max !== null && count > max;
      const isUnder = max !== null && count < max && count > 0;
      const stateClass = done ? "is-done" : isOver ? "is-over" : isUnder ? "is-under" : "";
      const canComplete = halfCapacity !== null;
      const showFillButton = canComplete || done;
      const fillAction = done ? "clear" : "complete";
      const fillLabel = done ? "Borrar" : count > 0 ? "Terminar" : "Completar mitad";
      const fillAriaLabel = done
        ? `Borrar ${label.toLowerCase()} y comenzar de cero`
        : count > 0
          ? `Sumar la otra mitad esperada de ${label.toLowerCase()}`
          : `Completar media capacidad de ${label.toLowerCase()}`;
      let statusText;
      if (done) {
        statusText = isOver
          ? `✓ ${count} pallets — ${count - max} de más`
          : `✓ ${count} pallet${count !== 1 ? "s" : ""} — capacidad completa`;
      } else if (isOver) {
        statusText = `¡Lleva ${count - max} de más! (máx. ${max})`;
      } else if (isUnder) {
        statusText = `Faltan ${max - count} para completar`;
      } else if (max !== null) {
        statusText = count === 0 ? `Mitad sugerida: ${halfCapacity} de ${max}` : `Máx. ${max} pallets`;
      } else {
        statusText = count > 0 ? `${count} pallet${count !== 1 ? "s" : ""}` : "Ingresa la cantidad";
      }
      return `
        <div class="extra-check extra-check--counter extra-check--counter-ok ${stateClass}" data-extra="${key}">
          <span class="extra-icon">${icon}</span>
          <span class="extra-label">${label}</span>
          <div class="extra-counter-control">
            <div class="extra-counter">
              <button class="extra-counter-btn" type="button" data-extra="${key}" data-action="dec" aria-label="Restar uno">−</button>
              <span class="extra-counter-value ${stateClass}">${count}</span>
              <button class="extra-counter-btn" type="button" data-extra="${key}" data-action="inc" aria-label="Sumar uno">+</button>
            </div>
            ${showFillButton ? `
              <button
                class="extra-fill-btn ${done ? "is-clear" : "is-complete"}"
                type="button"
                data-extra="${key}"
                data-fill-type="counter-ok"
                data-fill-action="${fillAction}"
                aria-label="${fillAriaLabel}"
              >${fillLabel}</button>
            ` : ""}
          </div>
          <span class="extra-counter-status ${stateClass}">${statusText}</span>
        </div>`;
    }

  }).join("");

  // Counter simple (plásticos) y counter-ok (pallets) — botones ±
  c360ExtrasRow.querySelectorAll(".extra-counter-btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
      if (state.isReadOnly) return;
      e.stopPropagation();
      const key    = btn.dataset.extra;
      const action = btn.dataset.action;
      const cfg    = EXTRAS_CONFIG.find(c => c.key === key);

      if (cfg.type === "counter") {
        if (action === "inc") detail.extras[key] = Math.min(detail.extras[key] + 1, 99);
        if (action === "dec") detail.extras[key] = Math.max(detail.extras[key] - 1, 0);
      }

      if (cfg.type === "counter-ok") {
        const pallet = detail.extras[key];
        if (action === "inc") pallet.count = Math.min(pallet.count + 1, 999);
        if (action === "dec") pallet.count = Math.max(pallet.count - 1, 0);
      }

      detail.userModified = true;
      renderExtras(camionBase);
      updateProgress(camionBase);
    });
  });

  // Botones de acción por check: Completar / Borrar
  c360ExtrasRow.querySelectorAll(".extra-fill-btn[data-extra]").forEach(btn => {
    btn.addEventListener("click", (e) => {
      if (state.isReadOnly) return;
      e.stopPropagation();
      const key      = btn.dataset.extra;
      const fillType = btn.dataset.fillType;
      const fillAction = btn.dataset.fillAction || "complete";
      if (fillAction === "clear") {
        if (fillType === "counter") {
          detail.extras[key] = 0;
        }
        if (fillType === "counter-ok") {
          detail.extras[key].count = 0;
          detail.extras[key].confirmed = false;
        }
      } else {
        if (fillType === "counter") {
          const cfg = EXTRAS_CONFIG.find(c => c.key === key);
          if (cfg) detail.extras[key] = cfg.target ?? 5;
        }
        if (fillType === "counter-ok") {
          const halfCapacity = getPalletHalfCapacity(detail);
          if (halfCapacity !== null) {
            detail.extras[key].count = Math.min(detail.extras[key].count + halfCapacity, 999);
          }
        }
      }
      detail.userModified = true;
      renderExtras(camionBase);
      if (fillAction !== "clear") {
        const card = c360ExtrasRow.querySelector(`.extra-check[data-extra="${key}"]`);
        card?.classList.add("is-complete-burst");
        window.setTimeout(() => card?.classList.remove("is-complete-burst"), 720);
      }
      updateProgress(camionBase);
      renderSaveSection(camionBase);
    });
  });
}

function renderDetailPanel(camionBase) {
  const detail = initTruckDetail(camionBase);

  detailTruckHeading.textContent = `Camión ${camionBase}`;

  // Renderizar cargas
  c360LoadList.innerHTML = `
    ${renderTicketTotal(detail)}
    ${detail.loads.length
      ? detail.loads.map((load, i) => renderLoadRow(load, camionBase, i)).join("")
      : `<div class="load-empty">No se encontraron cargas para este camión.</div>`
    }
  `;

  // Eventos de carga (verificar / desverificar + tickets)
  c360LoadList.querySelectorAll(".load-pill").forEach(btn => {
    btn.addEventListener("click", () => {
      if (state.isReadOnly) return;
      const i = Number(btn.dataset.load);
      const load = detail.loads[i];
      if (!load || isLoadComplete(load)) return;
      load.verified = !load.verified;
      detail.userModified = true;
      refreshLoadRow(camionBase, i);
      updateProgress(camionBase);
      // Al expandir la fila, reposicionar la vista para mostrar los tickets
      if (load.verified) {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            const row = c360LoadList.querySelector(`[data-load-index="${i}"]`);
            if (!row) return;
            const rect = row.getBoundingClientRect();
            const MARGIN = 80; // margen desde el borde superior del viewport
            const targetY = window.scrollY + rect.top - MARGIN;
            window.scrollTo({ top: Math.max(0, targetY), behavior: "smooth" });
          });
        });
      }
    });
  });

  c360LoadList.querySelectorAll(".ticket-circle").forEach(btn => {
    btn.addEventListener("click", () => {
      if (state.isReadOnly) return;
      const li = Number(btn.dataset.load);
      const ti = Number(btn.dataset.ticket);
      const load = detail.loads[li];
      if (!load || !load.verified) return;
      load.tickets[ti] = !load.tickets[ti];
      detail.userModified = true;
      refreshLoadRow(camionBase, li);
      updateProgress(camionBase);
    });
  });

  // Extras
  renderExtras(camionBase);
  updateProgress(camionBase);

  // Sección de guardado
  renderSaveSection(camionBase);

  c360DetailPanel.hidden = false;
  if (canRunC360Gsap()) {
    const detailItems = c360DetailPanel.querySelectorAll(".detail-header > *, .load-row, .extra-check, .c360-save-section");
    gsap.timeline({ defaults: { ease: "power3.out", overwrite: "auto" } })
      .fromTo(c360DetailPanel, { autoAlpha: 0, y: 28, scale: 0.985 }, {
        autoAlpha: 1,
        y: 0,
        scale: 1,
        duration: 0.42,
      })
      .fromTo(detailItems, { autoAlpha: 0, y: 14 }, {
        autoAlpha: 1,
        y: 0,
        duration: 0.3,
        stagger: 0.035,
        clearProps: "all",
      }, "-=0.22");
  }
  requestAnimationFrame(() => {
    const panelTop = c360DetailPanel.getBoundingClientRect().top + window.scrollY - 12;
    window.scrollTo({ top: panelTop, behavior: "smooth" });
    window.ScrollTrigger?.refresh?.();
  });
}

function refreshLoadRow(camionBase, loadIndex) {
  const detail = state.detail.get(camionBase);
  if (!detail) return;
  const load = detail.loads[loadIndex];
  const existing = c360LoadList.querySelector(`[data-load-index="${loadIndex}"]`);
  if (!existing) return;

  const tmp = document.createElement("div");
  tmp.innerHTML = renderLoadRow(load, camionBase, loadIndex);
  const newRow = tmp.firstElementChild;
  existing.replaceWith(newRow);

  // Re-bind eventos en la fila nueva
  newRow.querySelectorAll(".load-pill").forEach(btn => {
    btn.addEventListener("click", () => {
      if (state.isReadOnly) return;
      const i = Number(btn.dataset.load);
      const l = detail.loads[i];
      if (!l || isLoadComplete(l)) return;
      l.verified = !l.verified;
      detail.userModified = true;
      refreshLoadRow(camionBase, i);
      updateProgress(camionBase);
      // Al expandir la fila, reposicionar la vista para mostrar los tickets
      if (l.verified) {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            const row = c360LoadList.querySelector(`[data-load-index="${i}"]`);
            if (!row) return;
            const rect = row.getBoundingClientRect();
            const MARGIN = 80; // margen desde el borde superior del viewport
            const targetY = window.scrollY + rect.top - MARGIN;
            window.scrollTo({ top: Math.max(0, targetY), behavior: "smooth" });
          });
        });
      }
    });
  });
  newRow.querySelectorAll(".ticket-circle").forEach(btn => {
    btn.addEventListener("click", () => {
      if (state.isReadOnly) return;
      const li = Number(btn.dataset.load);
      const ti = Number(btn.dataset.ticket);
      const l = detail.loads[li];
      if (!l || !l.verified) return;
      l.tickets[ti] = !l.tickets[ti];
      detail.userModified = true;
      refreshLoadRow(camionBase, li);
      updateProgress(camionBase);
    });
  });
}

function cacheTruckRailMotionItems() {
  state.railMotionItems = [];
}

function animateTruckRailScrollState() {
  if (!canRunC360Gsap() || !c360TruckRail) {
    return;
  }
  gsap.set(c360TruckRail.querySelectorAll(".truck-done-toggle-btn, .truck-btn"), {
    clearProps: "transform,opacity,visibility",
  });
}

function scheduleTruckRailMotionUpdate() {
  animateTruckRailScrollState();
}

function bindTruckRailMotion() {
  if (!c360TruckRail) {
    return;
  }
  if (state.railMotionFrame) {
    window.cancelAnimationFrame(state.railMotionFrame);
    state.railMotionFrame = 0;
  }
  cacheTruckRailMotionItems();
  scheduleTruckRailMotionUpdate();
}

function animateTruckRailItems({ doneTransition = "" } = {}) {
  if (!canRunC360Gsap()) {
    return;
  }
  const allItems = c360TruckRail.querySelectorAll(".truck-done-toggle-btn, .truck-btn, .truck-rail-empty");
  const doneItems = c360TruckRail.querySelectorAll(".truck-btn.is-done, .truck-done-separator");
  const pendingItems = c360TruckRail.querySelectorAll(".truck-btn:not(.is-done), .truck-rail-empty");

  if (doneTransition === "expand" && doneItems.length) {
    gsap.timeline({
      defaults: { ease: "power3.out", overwrite: true },
      onComplete: animateTruckRailScrollState,
    })
      .fromTo(doneItems, {
        autoAlpha: 0,
        x: -34,
        y: 4,
        scale: 0.86,
      }, {
        autoAlpha: 1,
        x: 0,
        y: 0,
        scale: 1,
        duration: 0.58,
        stagger: 0.07,
      })
      .fromTo(pendingItems, {
        x: 18,
        scale: 0.985,
      }, {
        x: 0,
        scale: 1,
        duration: 0.42,
        stagger: 0.025,
      }, "-=0.42");
    return;
  }

  if (doneTransition === "collapse") {
    gsap.fromTo(allItems, {
      autoAlpha: 0,
      x: -18,
      y: 4,
      scale: 0.96,
    }, {
      autoAlpha: 1,
      x: 0,
      y: 0,
      scale: 1,
      duration: 0.44,
      ease: "power3.out",
      stagger: 0.035,
      overwrite: true,
      onComplete: animateTruckRailScrollState,
    });
    return;
  }

  gsap.fromTo(allItems, {
    autoAlpha: 0,
    y: 14,
    scale: 0.96,
  }, {
    autoAlpha: 1,
    y: 0,
    scale: 1,
    duration: 0.38,
    ease: "power3.out",
    stagger: 0.04,
    overwrite: true,
    onComplete: animateTruckRailScrollState,
  });
}

// ── Rail de camiones (todo en una sola fila) ──────────
function renderTruckRail(trucks, options = {}) {
  const done    = trucks.filter(t => state.revisiones.has(t.camionBase));
  const pending = trucks.filter(t => !state.revisiones.has(t.camionBase));
  let html = "";

  if (!trucks.length) {
    c360TruckRail.innerHTML = `<div class="truck-rail-empty">No hay viajes base (U/A) cargados para esta preventa</div>`;
    return;
  }

  // ── Botón "X listos" (siempre primero si hay alguno guardado) ──
  if (done.length) {
    const chevronClass = state.doneExpanded ? "is-open" : "";
    html += `
      <button class="truck-done-toggle-btn" id="c360DoneToggle" type="button"
        aria-expanded="${state.doneExpanded}"
        aria-label="${done.length} camiones listos">
        <span class="truck-done-toggle-check" aria-hidden="true">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>
        </span>
        <span class="truck-done-toggle-count">${done.length}</span>
        <span class="truck-done-toggle-label">listo${done.length !== 1 ? "s" : ""}</span>
        <svg class="truck-done-toggle-chevron ${chevronClass}" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 6 15 12 9 18"></polyline></svg>
      </button>`;

    // ── Camiones listos (solo si está expandido) ──
    if (state.doneExpanded) {
      html += done.map(truck => {
        const rev      = state.revisiones.get(truck.camionBase);
        const label    = rev?.esCompleto ? "Completo" : "Guardado";
        const isActive = truck.camionBase === state.activeTruck;
        return `
          <button class="truck-btn is-done is-saved${isActive ? " is-active" : ""}" type="button"
            data-truck="${escapeHtml(truck.camionBase)}"
            aria-label="Camión ${escapeHtml(truck.camionBase)}, ${label}">
            <span class="truck-btn-check" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>
            </span>
            <span class="truck-btn-number">${escapeHtml(truck.camionBase)}</span>
            <span class="truck-btn-loads">${label}</span>
          </button>`;
      }).join("");

      // Separador visual entre zona listos y zona pendientes
      if (pending.length) {
        html += `<div class="truck-done-separator" aria-hidden="true"></div>`;
      }
    }
  }

  // ── Camiones pendientes ──
  if (pending.length) {
    html += pending.map(truck => {
      const lbl      = truck.totalCargas === 1 ? "1 carga" : `${truck.totalCargas} cargas`;
      const isActive = truck.camionBase === state.activeTruck;
      return `
        <button class="truck-btn${isActive ? " is-active" : ""}" type="button"
          data-truck="${escapeHtml(truck.camionBase)}"
          aria-label="Camión ${escapeHtml(truck.camionBase)}, ${lbl}">
          <span class="truck-btn-number">${escapeHtml(truck.camionBase)}</span>
          <span class="truck-btn-loads">${escapeHtml(lbl)}</span>
        </button>`;
    }).join("");
  } else {
    // Todos listos, mostrar mensaje en zona pendientes
    html += `
      <div class="truck-rail-empty truck-rail-all-done">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink:0"><polyline points="20 6 9 17 4 12"></polyline></svg>
        Todos revisados
      </div>`;
  }

  c360TruckRail.innerHTML = html;

  animateTruckRailItems(options);
  bindTruckRailMotion();
  window.ScrollTrigger?.refresh?.();

  // Eventos
  document.querySelector("#c360DoneToggle")?.addEventListener("click", toggleDoneSection);
  c360TruckRail.querySelectorAll(".truck-btn[data-truck]").forEach(btn => {
    btn.addEventListener("click", () => selectTruck(btn.dataset.truck));
  });
}

function selectTruck(camionBase) {
  // Toggle: si ya está activo, cerrar el panel
  if (state.activeTruck === camionBase) {
    state.activeTruck = null;
    document.querySelectorAll(".truck-btn").forEach(btn => btn.classList.remove("is-active"));
    gsap.to(c360DetailPanel, { autoAlpha: 0, y: 12, duration: 0.22, ease: "power2.in",
      onComplete: () => { c360DetailPanel.hidden = true; gsap.set(c360DetailPanel, { clearProps: "all" }); }
    });
    return;
  }
  state.activeTruck = camionBase;
  // Marcar activo en ambos rails (pendientes y listos)
  document.querySelectorAll(".truck-btn").forEach(btn => {
    btn.classList.toggle("is-active", btn.dataset.truck === camionBase);
  });
  renderDetailPanel(camionBase);
}

// ── Cargar preventa ──────────────────────────────────
async function loadPreventa({ preserveVisibleState = false } = {}) {
  const sucursal = getCurrentSucursal();
  const fecha = state.selectedFecha;
  if (!sucursal || !fecha) return;

  persistControl360Prefs();
  if (!preserveVisibleState) {
    state.trucks    = [];
    state.activeTruck = null;
    state.detail    = new Map();
    state.revisiones = new Map();
    state.truckCapacities = new Map();
    c360TruckSection.hidden = true;
    c360DetailPanel.hidden  = true;
  }
  c360DateStatus.hidden   = false;
  c360DateStatus.textContent = preserveVisibleState ? "Actualizando preventa…" : "Cargando preventa…";
  c360LoadButton.disabled = true;
  c360LoadButton.textContent = "Cargando…";

  try {
    const params = new URLSearchParams({ sucursal, fecha });
    const payload = await requestApi(`/api/preventa-beta?${params}`, { method: "GET" });
    state.analyses = payload?.analyses || {};
    state.trucks   = extractBaseTrucks(state.analyses);
    state.activeTruck = null;
    state.detail = new Map();
    state.revisiones = new Map();
    state.truckCapacities = new Map();

    c360TruckEyebrow.textContent = `Preventa ${formatDateDisplay(fecha)}`;
    c360TruckTitle.textContent   = "Viajes base";
    c360TruckCount.textContent   = state.trucks.length
      ? `${state.trucks.length} camión${state.trucks.length !== 1 ? "es" : ""}`
      : "Sin datos";

    renderTruckRail(state.trucks);
    c360TruckSection.hidden = false;
    gsap.from(c360TruckSection, { autoAlpha: 0, y: 20, duration: 0.4, ease: "power3.out" });

    c360DateStatus.textContent = state.trucks.length ? "" : "No hay viajes base (U/A) para esta fecha.";
    c360DateStatus.hidden      = !!state.trucks.length;

    await Promise.allSettled([
      loadTruckCapacities(sucursal),
      loadRevisiones(sucursal, fecha),
    ]);
    persistControl360Snapshot({ sucursal, fecha });
  } catch (err) {
    c360DateStatus.textContent = err.message || "No se pudo cargar la preventa.";
    if (!preserveVisibleState || !state.trucks.length) {
      c360TruckSection.hidden = true;
    }
  } finally {
    c360LoadButton.disabled    = false;
    c360LoadButton.textContent = "Cargar camiones";
  }
}

// ── Sesión y acceso ──────────────────────────────────
function showBlocked(title, message) {
  c360BlockedTitle.textContent   = title || "Sin acceso";
  c360BlockedMessage.textContent = message || "";
  c360Blocked.hidden = false;
  c360Main.hidden    = true;
}

function renderUserBadge(session) {
  const label = [session.nombre, session.rol, session.sucursalNombre || session.sucursal]
    .filter(Boolean).join(" · ");
  if (label) { c360UserBadge.textContent = label; c360UserBadge.hidden = false; }
}

async function loadSucursales(session) {
  if (!session.isAdmin) return;
  try {
    const payload = await requestApi("/api/sucursales", { method: "GET" });
    (Array.isArray(payload?.sucursales) ? payload.sucursales : []).forEach(s => {
      const opt = document.createElement("option");
      opt.value = cleanString(s.codigo);
      opt.textContent = `${cleanString(s.codigo)} · ${cleanString(s.nombre)}`;
      c360Sucursal.appendChild(opt);
    });
    if (state.selectedSucursal && Array.from(c360Sucursal.options).some((option) => option.value === state.selectedSucursal)) {
      c360Sucursal.value = state.selectedSucursal;
    } else if (c360Sucursal.options.length > 0) {
      c360Sucursal.value = c360Sucursal.options[0].value;
      state.selectedSucursal = cleanString(c360Sucursal.value).toUpperCase();
    }
    c360SucursalWrap.hidden = false;
  } catch { /* no crítico */ }
}

// ── Eventos globales ─────────────────────────────────
function setupEventListeners() {
  c360DateButton.addEventListener("click", () => c360DatePopover.hidden ? openCalendar() : closeCalendar());

  c360PrevMonthBtn.addEventListener("click", () => {
    let { year, month } = state.calendarMonth;
    month === 0 ? (month = 11, year--) : month--;
    renderCalendar(year, month);
  });
  c360NextMonthBtn.addEventListener("click", () => {
    let { year, month } = state.calendarMonth;
    month === 11 ? (month = 0, year++) : month++;
    renderCalendar(year, month);
  });
  c360TodayBtn.addEventListener("click", () => selectDate(getTodayIso()));
  c360CloseCalendarBtn.addEventListener("click", closeCalendar);
  c360CalendarGrid.addEventListener("click", e => {
    const btn = e.target.closest(".calendar-day");
    if (btn?.dataset.date) selectDate(btn.dataset.date);
  });
  document.addEventListener("click", e => {
    if (!c360DatePopover.hidden && !c360DateButton.contains(e.target) && !c360DatePopover.contains(e.target))
      closeCalendar();
  });

  c360LoadButton.addEventListener("click", loadPreventa);
  c360Sucursal?.addEventListener("change", () => {
    state.selectedSucursal = cleanString(c360Sucursal.value).toUpperCase();
    persistControl360Prefs();
    void loadPreventa();
  });

  // Cerrar panel de detalle
  document.querySelector("#c360DetailClose")?.addEventListener("click", () => {
    if (state.activeTruck) selectTruck(state.activeTruck);
  });

  // Resumen diario
  c360SummaryButton?.addEventListener("click", openSummaryModal);
  c360SummaryClose?.addEventListener("click", closeSummaryModal);
  c360SummaryModal?.addEventListener("click", e => {
    if (e.target === c360SummaryModal) closeSummaryModal();
  });
}

// ── Bootstrap ────────────────────────────────────────
async function init() {
  loadControl360Prefs();
  const saved = window.MUESTRAS_SESSION?.loadSession?.();
  if (!saved?.token) { redirectToLogin(); return; }
  state.authToken = saved.token;

  let payload;
  try { payload = await requestApi("/api/auth/me", { method: "GET" }); }
  catch { redirectToLogin(); return; }

  const normalized = window.MUESTRAS_SESSION?.normalizeSession?.(payload.session || {}) || payload.session;
  window.MUESTRAS_SESSION?.saveSession?.({ token: saved.token, session: normalized });
  state.session = normalized;
  loadControl360SessionPrefs();

  const role = cleanString(state.session?.rol).toLowerCase();

  // Jefes de sucursal tienen su propio panel dedicado — redirigir
  if (role === "jefe_sucursal" || role === "jefe") {
    window.location.replace("/jefe");
    return;
  }

  state.isReadOnly = false;

  if (!ALLOWED_ROLES.includes(role) && !state.session?.isAdmin) {
    showBlocked("Sin acceso", "Este módulo está disponible únicamente para Expedición o Jefatura de Sucursal.");
    return;
  }

  renderUserBadge(state.session);
  await loadSucursales(state.session);
  setupEventListeners();
  selectDate(state.selectedFecha);
  const initialSucursal = getCurrentSucursal();
  const hydratedSnapshot = hydrateControl360Snapshot({ sucursal: initialSucursal, fecha: state.selectedFecha });
  c360Main.hidden = false;
  setStartupOverlayVisible(true, "Preparando Control 360...");
  await loadPreventa({ preserveVisibleState: hydratedSnapshot });
  finishStartupOverlay();
}

init().catch(() => {
  finishStartupOverlay({ animateIntro: false });
  redirectToLogin();
});
