/* ═══════════════════════════════════════════
   Panel Jefe de Sucursal  ·  v0.1.0
   ═══════════════════════════════════════════ */

const JEFE_ALLOWED_ROLES = new Set(["jefe_sucursal", "jefe", "admin"]);

// ── Estado global ────────────────────────────────────
const state = {
  authToken:       "",
  session:         null,
  selectedFecha:   "",
  sucursal:        "",
  analyses:        null,      // preventa del día seleccionado
  trucks:          [],        // todos los camiones del día
  revisiones:      new Map(), // camionBase → revision
  analysesHist:    null,      // preventa de hace 7 días
  trucksHist:      [],
  revisionesHist:  new Map(), // camionBase → revision (histórico)
  fechaHist:       "",        // fecha hace 7 días
};

// ── DOM refs ─────────────────────────────────────────
const startupOverlay   = document.querySelector("#jefeStartupOverlay");
const startupLabel     = document.querySelector("#jefeStartupLabel");
const userBadge        = document.querySelector("#jefeUserBadge");
const toggleAllButton  = document.querySelector("#jefeToggleAllButton");
const jefeBlocked      = document.querySelector("#jefeBlocked");
const blockedTitle     = document.querySelector("#jefeBlockedTitle");
const blockedMsg       = document.querySelector("#jefeBlockedMessage");
const jefeMain         = document.querySelector("#jefeMain");
const scopeLabel       = document.querySelector("#jefeScopeLabel");

const jefeDateButton   = document.querySelector("#jefeDateButton");
const jefeDateLabel    = document.querySelector("#jefeDateLabel");
const jefeDateHidden   = document.querySelector("#jefeDateHidden");
const jefeDatePopover  = document.querySelector("#jefeDatePopover");
const jefePrevMonthBtn = document.querySelector("#jefePrevMonthBtn");
const jefeNextMonthBtn = document.querySelector("#jefeNextMonthBtn");
const jefeTodayBtn     = document.querySelector("#jefeTodayBtn");
const jefeAyerBtn      = document.querySelector("#jefeAyerBtn");
const jefeCloseCalBtn  = document.querySelector("#jefeCloseCalendarBtn");
const jefeCalendarTitle= document.querySelector("#jefeCalendarTitle");
const jefeCalendarGrid = document.querySelector("#jefeCalendarGrid");
const loadButton       = document.querySelector("#jefeLoadButton");
const loadStatus       = document.querySelector("#jefeLoadStatus");

let jefeDateCursor = new Date();

const heroSection      = document.querySelector("#jefeHeroSection");
const heroControlados  = document.querySelector("#jefeHeroControlados");
const heroTotal        = document.querySelector("#jefeHeroTotal");
const heroBar          = document.querySelector("#jefeHeroBar");
const heroSubtitle     = document.querySelector("#jefeHeroSubtitle");
const heroKpis         = document.querySelector("#jefeHeroKpis");

const pendingSection   = document.querySelector("#jefePendingSection");
const pendingCount     = document.querySelector("#jefePendingCount");
const pendingChips     = document.querySelector("#jefePendingChips");

const timelineSection  = document.querySelector("#jefeTimelineSection");
const timelineChart    = document.querySelector("#jefeTimelineChart");
const timelinePeak     = document.querySelector("#jefeTimelinePeak");
const timelineBody     = document.querySelector("#jefeTimelineBody");

const qualitySection   = document.querySelector("#jefeQualitySection");
const qualityTableBody = document.querySelector("#jefeQualityTableBody");
const qualityHint      = document.querySelector("#jefeQualityHint");
const filterObs        = document.querySelector("#jefeFilterObs");

const historicSection  = document.querySelector("#jefeHistoricSection");
const historicGrid     = document.querySelector("#jefeHistoricGrid");
const historicHint     = document.querySelector("#jefeHistoricHint");

const obsSection       = document.querySelector("#jefeObsSection");
const obsCount         = document.querySelector("#jefeObsCount");
const obsList          = document.querySelector("#jefeObsList");
const obsHint          = document.querySelector("#jefeObsHint");

const COLLAPSE_STORAGE_KEY = "jefe-collapse-state-v2";
const COLLAPSIBLE_SECTIONS = ["obs", "quality", "timeline", "historic"];

let collapseState = loadCollapseState();
let timelineResizeObserver = null;
let timelineRenderFrame = 0;
let lastTimelineWidth = 0;

// ── Utilidades ───────────────────────────────────────
function cleanString(v) { return String(v || "").trim(); }
function escapeHtml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function getTodayIso() {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,"0")}-${String(n.getDate()).padStart(2,"0")}`;
}
function parseIsoDate(value) {
  const [y, m, d] = String(value || "").split("-").map(Number);
  return new Date(y, m - 1, d);
}
function toIsoDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
}
function formatMonthTitle(date) {
  return new Intl.DateTimeFormat("es-CL", { month: "long", year: "numeric" }).format(date);
}

// ── Calendar ─────────────────────────────────────────
function openJefeDatePicker() {
  if (!jefeDatePopover || !jefeDateButton) return;
  jefeDatePopover.hidden = false;
  jefeDateButton.setAttribute("aria-expanded", "true");
}
function closeJefeDatePicker() {
  if (!jefeDatePopover || !jefeDateButton) return;
  jefeDatePopover.hidden = true;
  jefeDateButton.setAttribute("aria-expanded", "false");
}
function renderJefeCalendar() {
  if (!jefeCalendarGrid || !jefeCalendarTitle) return;
  const monthDate = new Date(jefeDateCursor.getFullYear(), jefeDateCursor.getMonth(), 1);
  jefeCalendarTitle.textContent = formatMonthTitle(monthDate);
  jefeCalendarGrid.innerHTML = "";
  const firstDay = (monthDate.getDay() + 6) % 7;
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevMonthDays = new Date(year, month, 0).getDate();
  const selectedValue = cleanString(jefeDateHidden?.value);
  const todayIso = getTodayIso();
  for (let i = 0; i < 42; i++) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "calendar-day";
    let dayNumber, value;
    if (i < firstDay) {
      dayNumber = prevMonthDays - (firstDay - i - 1);
      value = toIsoDate(new Date(year, month - 1, dayNumber));
      btn.classList.add("is-outside");
    } else if (i >= firstDay + daysInMonth) {
      dayNumber = i - firstDay - daysInMonth + 1;
      value = toIsoDate(new Date(year, month + 1, dayNumber));
      btn.classList.add("is-outside");
    } else {
      dayNumber = i - firstDay + 1;
      value = toIsoDate(new Date(year, month, dayNumber));
    }
    btn.textContent = String(dayNumber);
    if (value === todayIso) btn.classList.add("is-today");
    if (value === selectedValue) btn.classList.add("is-selected");
    btn.addEventListener("click", () => setJefeDate(value));
    jefeCalendarGrid.appendChild(btn);
  }
}
function setJefeDate(iso, close = true) {
  if (!jefeDateHidden || !jefeDateLabel) return;
  jefeDateHidden.value = iso;
  jefeDateLabel.textContent = iso ? `${iso.slice(8)}/${iso.slice(5,7)}/${iso.slice(0,4)}` : "Seleccionar fecha";
  jefeDateCursor = parseIsoDate(iso);
  if (close) closeJefeDatePicker();
  renderJefeCalendar();
}
function setupJefeDatePicker() {
  if (!jefeDateButton || !jefeDatePopover) return;
  closeJefeDatePicker();
  jefeDateButton.addEventListener("click", e => {
    e.stopPropagation();
    if (jefeDatePopover.hidden) { openJefeDatePicker(); renderJefeCalendar(); return; }
    closeJefeDatePicker();
  });
  jefePrevMonthBtn?.addEventListener("click", () => {
    jefeDateCursor = new Date(jefeDateCursor.getFullYear(), jefeDateCursor.getMonth() - 1, 1);
    renderJefeCalendar();
  });
  jefeNextMonthBtn?.addEventListener("click", () => {
    jefeDateCursor = new Date(jefeDateCursor.getFullYear(), jefeDateCursor.getMonth() + 1, 1);
    renderJefeCalendar();
  });
  jefeTodayBtn?.addEventListener("click", () => setJefeDate(getTodayIso()));
  jefeAyerBtn?.addEventListener("click", () => setJefeDate(addDaysToIso(getTodayIso(), -1)));
  jefeCloseCalBtn?.addEventListener("click", () => closeJefeDatePicker());
  document.addEventListener("click", e => {
    if (!e.target.closest("[data-jefe-datepicker]")) closeJefeDatePicker();
  });
}

function addDaysToIso(iso, days) {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function formatDateDisplay(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  const months = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
  return `${Number(d)} de ${months[Number(m)-1]} de ${y}`;
}
// Lee HH:MM directo del string almacenado, sin conversión UTC
// (el servidor etiqueta timestamps locales como Z, lo que causa desfase de horas)
function formatMins(mins) {
  if (mins === null || mins < 0) return "—";
  if (mins >= 60) return `${Math.floor(mins / 60)}h ${mins % 60}m`;
  return `${mins}m`;
}
function formatTimeFromIso(isoOrString) {
  if (!isoOrString) return "—";
  const m = cleanString(isoOrString).match(/(\d{2}):(\d{2})(?::\d{2})?/);
  return m ? `${m[1]}:${m[2]}` : "—";
}
function getHourFromIso(isoOrString) {
  if (!isoOrString) return null;
  // Captura la hora del patrón "YYYY-MM-DD HH:" o "YYYY-MM-DDTHH:"
  const m = cleanString(isoOrString).match(/\d{4}-\d{2}-\d{2}[T ](\d{2}):/);
  return m ? parseInt(m[1], 10) : null;
}
function compareTruckNumbers(a, b) {
  const n = s => { const v = parseInt(String(s||"0").replace(/\D/g,""),10); return isNaN(v)?0:v; };
  return n(a) - n(b);
}
function loadCollapseState() {
  try {
    const raw = window.sessionStorage?.getItem(COLLAPSE_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}
function saveCollapseState() {
  try {
    window.sessionStorage?.setItem(COLLAPSE_STORAGE_KEY, JSON.stringify(collapseState));
  } catch {
    // Ignoramos fallos de storage para no bloquear el panel.
  }
}
function getCollapseElements(sectionKey) {
  const trigger = document.querySelector(`.jefe-collapse-trigger[data-section="${sectionKey}"]`);
  const bodyId = trigger?.getAttribute("aria-controls");
  const body = bodyId ? document.getElementById(bodyId) : null;
  const section = trigger?.closest(".jefe-collapsible") || null;
  return { trigger, body, section };
}
function isSectionVisible(sectionKey) {
  const { section } = getCollapseElements(sectionKey);
  return Boolean(section && !section.hidden);
}
function isSectionExpanded(sectionKey) {
  const { body } = getCollapseElements(sectionKey);
  return Boolean(body && !body.classList.contains("is-collapsed"));
}
function scheduleTimelineRender() {
  if (!timelineChart || !timelineBody || timelineSection.hidden || timelineBody.classList.contains("is-collapsed")) return;
  if (timelineRenderFrame) cancelAnimationFrame(timelineRenderFrame);
  timelineRenderFrame = requestAnimationFrame(() => {
    timelineRenderFrame = 0;
    renderTimeline();
  });
}
function updateToggleAllButton() {
  if (!toggleAllButton) return;
  const visibleSections = COLLAPSIBLE_SECTIONS.filter(isSectionVisible);
  if (visibleSections.length === 0) {
    toggleAllButton.hidden = true;
    return;
  }
  const allExpanded = visibleSections.every(isSectionExpanded);
  toggleAllButton.textContent = allExpanded ? "Colapsar todo" : "Expandir todo";
  toggleAllButton.setAttribute("aria-label", toggleAllButton.textContent);
  toggleAllButton.hidden = false;
}
function setSectionExpanded(sectionKey, expanded, { persist = true } = {}) {
  const { trigger, body, section } = getCollapseElements(sectionKey);
  if (!trigger || !body || !section || section.hidden) return;

  body.classList.toggle("is-collapsed", !expanded);
  trigger.setAttribute("aria-expanded", String(expanded));

  if (sectionKey === "timeline") {
    if (expanded) scheduleTimelineRender();
    else if (timelineChart) timelineChart.innerHTML = "";
  }

  if (persist) {
    collapseState = { ...collapseState, [sectionKey]: expanded };
    saveCollapseState();
  }

  updateToggleAllButton();
}
function applyCollapseState() {
  const hasObsPreference = typeof collapseState.obs === "boolean";
  const shouldAutoOpenObs = !obsSection.hidden && Number(obsCount.textContent || "0") > 0 && !hasObsPreference;

  COLLAPSIBLE_SECTIONS.forEach(sectionKey => {
    const savedExpanded = typeof collapseState[sectionKey] === "boolean" ? collapseState[sectionKey] : false;
    const expanded = sectionKey === "obs" && shouldAutoOpenObs ? true : savedExpanded;
    setSectionExpanded(sectionKey, expanded, { persist: false });
  });

  updateToggleAllButton();
}
function setupTimelineResizeObserver() {
  if (!timelineChart || timelineResizeObserver || typeof window.ResizeObserver !== "function") return;

  timelineResizeObserver = new window.ResizeObserver(entries => {
    const width = Math.round(entries[0]?.contentRect?.width || 0);
    if (width <= 0 || width === lastTimelineWidth) return;
    lastTimelineWidth = width;
    scheduleTimelineRender();
  });
  timelineResizeObserver.observe(timelineChart);
}

// ── Auth / API ───────────────────────────────────────
function redirectToLogin() { window.location.replace("/login"); }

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
  try { payload = await response.json(); } catch { payload = {}; }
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

// ── Startup overlay ──────────────────────────────────
function setStartupVisible(visible, label = "") {
  if (visible) {
    startupLabel.textContent = label;
    startupOverlay.classList.remove("is-leaving");
    startupOverlay.hidden = false;
  } else {
    startupOverlay.classList.add("is-leaving");
    setTimeout(() => { startupOverlay.hidden = true; }, 240);
  }
}

function showBlocked(title, msg) {
  blockedTitle.textContent   = title || "Sin acceso";
  blockedMsg.textContent     = msg   || "";
  jefeBlocked.hidden         = false;
  jefeMain.hidden            = true;
}

// ── Extrae camiones base desde analyses ─────────────
function extractTrucks(analyses) {
  const map = new Map();
  (analyses?.local?.records || []).forEach(r => {
    if (cleanString(r.tripKind) !== "first") return;
    const base = cleanString(r.camionBase);
    if (!base) return;
    if (!map.has(base)) map.set(base, { camionBase: base, loads: 0, createdAt: r.createdAt || r.updatedAt || null });
    map.get(base).loads++;
  });
  return Array.from(map.values()).sort((a,b) => compareTruckNumbers(a.camionBase, b.camionBase));
}

function parseLocalDatetime(str) {
  if (!str) return null;
  const m = cleanString(str).match(/(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  return new Date(+m[1], +m[2]-1, +m[3], +m[4], +m[5], +(m[6]||0));
}

// ── Calidad: tickets verificados / total ─────────────
function calcQuality(revision) {
  const estado = revision?.estado || {};
  const loads  = Array.isArray(estado.loads) ? estado.loads : [];
  let total = 0, verified = 0;
  loads.forEach(load => {
    const tickets = Array.isArray(load.tickets) ? load.tickets : [];
    total    += tickets.length;
    verified += tickets.filter(Boolean).length;
  });
  return { total, verified, pct: total > 0 ? Math.round((verified / total) * 100) : null };
}

// ── Extras: plasticos, consumo, pallets ─────────────
function parseExtras(revision) {
  const estado = revision?.estado || {};
  const extras = estado.extras || {};
  const palletsCount     = Number(extras.pallets?.count || 0);
  const palletsConfirmed = extras.pallets?.confirmed === true;
  return {
    plasticos: Number(extras.plasticos) || 0,
    consumo:   extras.consumo === true,
    // Mostrar count si fue ingresado (aunque no haya confirmado con OK)
    pallets: palletsCount > 0 ? { count: palletsCount, confirmed: palletsConfirmed } : null,
  };
}

/// ── Turnos ───────────────────────────────────────────
// Turno tarde:  14:00 – 23:29 del día seleccionado
// Turno noche:  23:30 del día seleccionado – 06:59 del día siguiente
function getRevisionShift(updatedAt) {
  // Solo la HORA: Mañana 07-13:59 · Tarde 14-23:29 · Noche 23:30-06:59
  if (!updatedAt) return null;
  const m = cleanString(updatedAt).match(/[T ](\d{2}):(\d{2})/);
  if (!m) return null;
  const mins = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  if (mins >= 420  && mins < 840)  return "mañana";
  if (mins >= 840  && mins < 1410) return "tarde";
  if (mins >= 1410 || mins < 420)  return "noche";
  return null;
}

function renderShifts() {
  const turnosSection = document.querySelector("#jefeTurnosSection");
  const turnosGrid    = document.querySelector("#jefeTurnosGrid");
  if (!turnosSection || !turnosGrid) return;

  const total = state.trucks.length;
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

  const pct = c => total > 0 ? Math.round(c / total * 100) : 0;

  const card = (label, range, count, mod, isActive) => `
    <div class="jefe-turno-card ${isActive ? "is-active" : ""} jefe-turno-card--${mod}">
      <div class="jefe-turno-header">
        <div>
          <p class="eyebrow">${label}</p>
          <p class="jefe-turno-range">${range}</p>
        </div>
        ${isActive ? '<span class="jefe-turno-badge">En curso</span>' : ""}
      </div>
      <div class="jefe-turno-count">
        <span class="jefe-turno-num">${count}</span>
        <span class="jefe-turno-sep"> / </span>
        <span class="jefe-turno-total">${total}</span>
      </div>
      <p class="jefe-turno-pct">${pct(count)}% del total en este turno</p>
      <div class="jefe-turno-bar-track">
        <div class="jefe-turno-bar-fill" style="width:${pct(count)}%"></div>
      </div>
    </div>`;

  turnosGrid.innerHTML =
    card("Turno mañana", "07:00 – 14:00", mañanaCount, "manana", activeShift === "mañana") +
    card("Turno tarde",  "14:00 – 23:30", tardeCount,  "tarde",  activeShift === "tarde")  +
    card("Turno noche",  "23:30 – 07:00", nocheCount,  "noche",  activeShift === "noche");

  turnosSection.hidden = false;
}

// ── Render: Hero ─────────────────────────────────────
function renderHero() {
  const total       = state.trucks.length;
  const controlados = state.revisiones.size;
  const pendientes  = total - controlados;
  const conObs      = Array.from(state.revisiones.values()).filter(r => Array.isArray(r.observaciones) && r.observaciones.length > 0).length;
  const pct         = total > 0 ? Math.round((controlados / total) * 100) : 0;
  const isComplete  = total > 0 && controlados === total;

  heroControlados.textContent = controlados;
  heroTotal.textContent       = total;
  heroBar.style.width         = `${pct}%`;
  heroBar.classList.toggle("is-complete", isComplete);

  const now = new Date();

  // Promedio de tickets verificados entre todas las revisiones
  let pctSum = 0, pctCount = 0;
  state.revisiones.forEach(rev => {
    const q = calcQuality(rev);
    if (q.pct !== null) { pctSum += q.pct; pctCount++; }
  });
  const avgTicketsPct = pctCount > 0 ? Math.round(pctSum / pctCount) : null;

  // Tiempo promedio entre carga del camión y su control (en minutos)
  let timeSum = 0, timeCount = 0;
  state.trucks.forEach(t => {
    const rev  = state.revisiones.get(t.camionBase);
    if (!rev) return;
    const load = parseLocalDatetime(t.createdAt);
    const ctrl = parseLocalDatetime(rev.updatedAt);
    if (load && ctrl && ctrl > load) {
      timeSum += (ctrl - load) / 60000;
      timeCount++;
    }
  });
  const avgTimeMins = timeCount > 0 ? Math.round(timeSum / timeCount) : null;

  if (isComplete && total > 0) {
    heroSubtitle.textContent = "Todos los camiones controlados ✅";
  } else if (pendientes > 0) {
    heroSubtitle.textContent = `${pendientes} camión${pendientes !== 1 ? "es" : ""} pendiente${pendientes !== 1 ? "s" : ""} · ${pct}% completado`;
  } else {
    heroSubtitle.textContent = `Sin camiones cargados para esta fecha.`;
  }

  const kpis = [
    { label: "Pendientes",    value: pendientes,  cls: pendientes > 0 ? "is-red" : "" },
    { label: "Completados",   value: controlados, cls: isComplete ? "is-green" : "" },
    { label: "Progreso",      value: `${pct}%`,      cls: pct >= 80 ? "is-green" : pct >= 50 ? "is-orange" : pct > 0 ? "is-red" : "" },
    { label: "Con obs.",      value: conObs,         cls: conObs > 0 ? "is-orange" : "" },
    { label: "Tickets %",     value: avgTicketsPct !== null ? `${avgTicketsPct}%` : "—", cls: avgTicketsPct === null ? "" : avgTicketsPct >= 80 ? "is-green" : avgTicketsPct >= 50 ? "is-orange" : "is-red" },
    ...(avgTimeMins !== null ? [{ label: "T. promedio", value: formatMins(avgTimeMins), cls: "" }] : []),
  ];

  heroKpis.innerHTML = kpis.map(k => `
    <div class="jefe-kpi-chip ${k.cls || ""}">
      <span>${escapeHtml(k.label)}</span>
      <strong>${escapeHtml(String(k.value))}</strong>
    </div>
  `).join("");

  heroSection.hidden = false;
}

// ── Render: Camiones pendientes como chips compactos ──
function renderTruckLists() {
  const now     = new Date();
  let pending   = state.trucks.filter(t => !state.revisiones.has(t.camionBase));

  // Ordenar por antigüedad (createdAt más viejo = más urgente)
  pending.sort((a, b) => {
    const da = parseLocalDatetime(a.createdAt);
    const db = parseLocalDatetime(b.createdAt);
    if (da && db) return da - db;
    if (da) return -1;
    if (db) return 1;
    return compareTruckNumbers(a.camionBase, b.camionBase);
  });

  pendingCount.textContent = pending.length;

  if (pending.length === 0) {
    pendingChips.innerHTML = `
      <div class="jefe-pending-all-done">
        <span class="jefe-pending-done-icon">✅</span>
        <span>Todos los camiones controlados</span>
      </div>`;
  } else {
    pendingChips.innerHTML = pending.map(t => {
      const dt       = parseLocalDatetime(t.createdAt);
      const horasH   = dt ? Math.floor((now - dt) / 3600000) : null;
      const urgente  = horasH !== null && horasH >= 3;
      const shift    = getRevisionShift(t.createdAt);
      const shiftTag = shift === "mañana" ? "M" : shift === "tarde" ? "T" : shift === "noche" ? "N" : "";
      const shiftHtml = shiftTag ? `<span class="jefe-shift-chip jefe-shift-chip--${shift}">${shiftTag}</span>` : "";
      const horaLabel = horasH !== null ? ` · ${horasH}h` : "";
      return `<span class="jefe-truck-chip ${urgente ? "is-urgent" : ""}">${shiftHtml}${escapeHtml(t.camionBase)}${escapeHtml(horaLabel)}</span>`;
    }).join("");
  }

  pendingSection.hidden = false;
}

// ── Render: Timeline 00-23h con promedio y tooltip ──
function renderTimeline() {
  const hours = Array(24).fill(0);
  state.revisiones.forEach(rev => {
    const h = getHourFromIso(rev.updatedAt);
    if (h !== null && h >= 0 && h <= 23) hours[h]++;
  });

  const totalControls   = hours.reduce((a, b) => a + b, 0);
  const activeHoursCount = hours.filter(h => h > 0).length;
  const avgPerHour       = activeHoursCount > 0 ? totalControls / activeHoursCount : 0;
  const maxVal        = Math.max(...hours, 1);

  // Peak hour
  let peakHour = -1, peakVal = 0;
  for (let h = 0; h <= 23; h++) {
    if (hours[h] > peakVal) { peakVal = hours[h]; peakHour = h; }
  }

  if (timelinePeak) {
    timelinePeak.textContent = peakVal > 0
      ? `Peak: ${String(peakHour).padStart(2,"0")}:00 · ${peakVal} control${peakVal !== 1 ? "es" : ""}`
      : "";
  }

  // Mostrar la sección, pero si el panel está cerrado no dibujamos el SVG:
  // su offsetWidth es 0 y genera un render degenerado que puede "colarse"
  // visualmente bajo el panel. El draw se hace al abrir (toggle listener).
  timelineSection.hidden = false;
  if (timelineBody && timelineBody.classList.contains("is-collapsed")) {
    timelineChart.innerHTML = "";
    return;
  }

  // Ancho adaptable: llena el contenedor disponible
  const containerW  = timelineChart.offsetWidth || 900;
  const topPadding  = 20;  // espacio para etiquetas sobre barras altas (evita overflow:visible)
  const labelHeight = 22;
  const chartHeight = 160;
  const barGap      = 5;
  const barWidth    = Math.max(18, Math.floor((containerW - barGap * 23) / 24));
  const svgWidth    = 24 * (barWidth + barGap) - barGap;
  const svgHeight   = topPadding + chartHeight + labelHeight + 10;
  const extraRight  = 44;

  // Línea de promedio (coordenadas ajustadas con topPadding)
  const avgH    = avgPerHour > 0 ? Math.round((avgPerHour / maxVal) * chartHeight) : 0;
  const avgY    = topPadding + chartHeight - avgH;
  const avgLine = avgPerHour > 0 ? `
    <line x1="0" y1="${avgY}" x2="${svgWidth}" y2="${avgY}"
          stroke="#94a3b8" stroke-width="1.5" stroke-dasharray="5,4" opacity="0.8"/>
    <text x="${svgWidth + 5}" y="${avgY + 4}" font-size="10" font-weight="700" fill="#94a3b8">Prom.</text>
  ` : "";

  // Barras con hit-area transparente para tooltip
  const bars = [];
  for (let h = 0; h <= 23; h++) {
    const x      = h * (barWidth + barGap);
    const val    = hours[h];
    const barH   = val > 0 ? Math.max(Math.round((val / maxVal) * chartHeight), 6) : 0;
    const y      = topPadding + chartHeight - barH;
    const isPeak = h === peakHour && peakVal > 0;
    const fill   = isPeak ? "#ff3b30" : val > 0 ? "#1d6fe8" : "rgba(15,23,42,0.06)";

    bars.push(`
      <g class="tl-bar" data-hour="${h}" data-val="${val}" style="cursor:pointer">
        <rect x="${x}" y="${val > 0 ? y : topPadding + chartHeight - 3}" width="${barWidth}"
              height="${val > 0 ? barH : 3}" fill="${fill}" rx="4"/>
        ${val > 0 ? `<text x="${x + barWidth/2}" y="${y - 4}" text-anchor="middle"
              font-size="10" font-weight="800" fill="${isPeak ? "#ff3b30" : "#1d1d1f"}">${val}</text>` : ""}
        <text x="${x + barWidth/2}" y="${topPadding + chartHeight + labelHeight + 2}" text-anchor="middle"
              font-size="10" font-weight="${isPeak ? 800 : 600}"
              fill="${isPeak ? "#ff3b30" : "#94a3b8"}">${String(h).padStart(2,"0")}h</text>
        <rect x="${x}" y="${topPadding}" width="${barWidth}" height="${chartHeight}" fill="transparent"/>
      </g>
    `);
  }

  timelineChart.innerHTML = `
    <svg width="${svgWidth + extraRight}" height="${svgHeight}"
         viewBox="0 0 ${svgWidth + extraRight} ${svgHeight}"
         style="font-family:inherit;display:block;width:100%">
      ${avgLine}
      ${bars.join("")}
    </svg>
  `;

  // ── Tooltips ─────────────────────────────────────────
  const tooltip  = document.querySelector("#jefeTimelineTooltip");
  const tipHour  = document.querySelector("#jefeTooltipHour");
  const tipCount = document.querySelector("#jefeTooltipCount");
  const wrap     = timelineChart.closest(".jefe-timeline-wrap");
  if (!tooltip || !wrap) return;

  timelineChart.querySelectorAll(".tl-bar").forEach(bar => {
    const h   = parseInt(bar.dataset.hour, 10);
    const val = parseInt(bar.dataset.val,  10);

    bar.addEventListener("mouseenter", e => {
      const avgLabel = avgPerHour > 0 ? `  ·  Prom. ${avgPerHour.toFixed(1)}/h` : "";
      tipHour.textContent  = `${String(h).padStart(2,"0")}:00 – ${String((h + 1) % 24).padStart(2,"0")}:00${avgLabel}`;
      tipCount.textContent = val > 0
        ? `${val} control${val !== 1 ? "es" : ""}`
        : "Sin controles";
      tooltip.hidden = false;
      positionTooltip(e);
    });
    bar.addEventListener("mousemove", positionTooltip);
    bar.addEventListener("mouseleave", () => { tooltip.hidden = true; });
  });

  function positionTooltip(e) {
    const rect = wrap.getBoundingClientRect();
    tooltip.style.left = `${e.clientX - rect.left}px`;
    tooltip.style.top  = `${e.clientY - rect.top - 8}px`;
  }
}

// ── Render: Tabla de calidad ─────────────────────────
function renderQualityTable(filterByObs = false) {
  const rows = state.trucks
    .filter(t => state.revisiones.has(t.camionBase))
    .filter(t => !filterByObs || (state.revisiones.get(t.camionBase)?.observaciones || []).length > 0);

  if (rows.length === 0) {
    qualityTableBody.innerHTML = `<tr><td colspan="6" class="muted" style="padding:16px 14px;text-align:center">Sin datos de revisión para mostrar.</td></tr>`;
    qualitySection.hidden = false;
    return;
  }

  qualityTableBody.innerHTML = rows.map(t => {
    const rev     = state.revisiones.get(t.camionBase);
    const quality = calcQuality(rev);
    const extras  = parseExtras(rev);
    const obs     = Array.isArray(rev?.observaciones) ? rev.observaciones : [];
    const actor    = escapeHtml(rev?.actorNombre || "—");
    const hora     = formatTimeFromIso(rev?.updatedAt);
    const hasObs   = obs.length > 0;
    const shift    = getRevisionShift(rev?.updatedAt);
    const shiftTag = shift === "mañana" ? "M" : shift === "tarde" ? "T" : shift === "noche" ? "N" : "";
    const shiftChip = shiftTag ? `<span class="jefe-shift-chip jefe-shift-chip--${shift}">${shiftTag}</span>` : "";

    // Barra de tickets
    let barFill = ""; let pctLabel = "—";
    if (quality.pct !== null) {
      const c = quality.pct >= 80 ? "" : quality.pct >= 50 ? "is-mid" : "is-low";
      barFill  = `<div class="jefe-quality-bar-fill ${c}" style="width:${quality.pct}%"></div>`;
      pctLabel = `${quality.pct}%`;
    } else {
      barFill  = `<div class="jefe-quality-bar-fill" style="width:100%"></div>`;
      pctLabel = "—";
    }

    // Chip de pallets: confirmed=verde, sin confirmar=gris con número
    const palletsChip = extras.pallets !== null
      ? `<span class="jefe-extra-chip ${extras.pallets.confirmed ? "is-done" : "is-partial"}">📦 ${extras.pallets.count}</span>`
      : `<span class="jefe-extra-chip">📦 —</span>`;

    const extraChips = [
      extras.plasticos > 0 ? `<span class="jefe-extra-chip is-done">♻️ ${extras.plasticos}</span>` : `<span class="jefe-extra-chip">♻️ —</span>`,
      extras.consumo       ? `<span class="jefe-extra-chip is-done">🧃 ✓</span>`                   : `<span class="jefe-extra-chip">🧃 —</span>`,
      palletsChip,
    ].join("");

    return `
      <tr class="${hasObs ? "has-obs" : ""}">
        <td>${escapeHtml(t.camionBase)}</td>
        <td><div class="jefe-reviewer-cell">${shiftChip}${actor}</div></td>
        <td style="white-space:nowrap">${hora}</td>
        <td>
          <div class="jefe-quality-bar-wrap">
            <div class="jefe-quality-bar-track">${barFill}</div>
            <span class="jefe-quality-pct">${pctLabel}</span>
          </div>
        </td>
        <td><div class="jefe-extras-chips">${extraChips}</div></td>
        <td>
          <span class="jefe-obs-count-chip ${hasObs ? "has-obs" : "no-obs"}">
            ${hasObs ? `⚠️ ${obs.length}` : "—"}
          </span>
        </td>
      </tr>
    `;
  }).join("");

  qualitySection.hidden = false;
}

// ── Render: Comparativa histórica ───────────────────
function renderHistoric() {
  const todayTotal      = state.trucks.length;
  const todayCtrl       = state.revisiones.size;
  const todayPct        = todayTotal > 0 ? Math.round((todayCtrl / todayTotal) * 100) : 0;

  const histTotal       = state.trucksHist.length;
  const histCtrl        = state.revisionesHist.size;
  const histPct         = histTotal > 0 ? Math.round((histCtrl / histTotal) * 100) : 0;

  const todayDate       = formatDateDisplay(state.selectedFecha);
  const histDate        = formatDateDisplay(state.fechaHist);

  // Diferencia
  let diffText = "";
  if (histTotal > 0 && todayTotal > 0) {
    const diff = todayPct - histPct;
    if (diff > 0)      diffText = `+${diff}pp vs semana pasada`;
    else if (diff < 0) diffText = `${diff}pp vs semana pasada`;
    else               diffText = "Igual que semana pasada";
  }

  historicGrid.innerHTML = `
    <div class="jefe-historic-card is-today">
      <p class="jefe-historic-card-eyebrow">Hoy</p>
      <p class="jefe-historic-card-title">${escapeHtml(todayDate)}</p>
      <div class="jefe-historic-num">${todayCtrl}<span style="font-size:1.4rem;font-weight:500;color:var(--muted)">/${todayTotal}</span></div>
      <div class="jefe-historic-bar-track">
        <div class="jefe-historic-bar-fill" style="width:${todayPct}%"></div>
      </div>
      <p class="jefe-historic-sub">${todayPct}% controlado${diffText ? ` · ${diffText}` : ""}</p>
    </div>
    <div class="jefe-historic-card">
      <p class="jefe-historic-card-eyebrow">Semana pasada</p>
      <p class="jefe-historic-card-title">${escapeHtml(histDate)}</p>
      <div class="jefe-historic-num">${histCtrl}<span style="font-size:1.4rem;font-weight:500;color:var(--muted)">/${histTotal}</span></div>
      <div class="jefe-historic-bar-track">
        <div class="jefe-historic-bar-fill" style="width:${histPct}%"></div>
      </div>
      <p class="jefe-historic-sub">${histTotal > 0 ? `${histPct}% controlado` : "Sin datos"}</p>
    </div>
  `;

  historicSection.hidden = false;
}

// ── Render: Hints de headers (previews en paneles colapsados) ──
// Un resumen rápido dentro de cada header que permite al jefe decidir
// si abre o no el panel sin tener que expandirlo primero.
function renderHeaderHints() {
  // ── Calidad: promedio de tickets verificados + camiones con extras ──
  if (qualityHint) {
    const revisionesArr = Array.from(state.revisiones.values());
    if (revisionesArr.length === 0) {
      qualityHint.hidden = true;
      qualityHint.textContent = "";
    } else {
      let pctSum = 0, pctCount = 0, conExtras = 0;
      revisionesArr.forEach(rev => {
        const q = calcQuality(rev);
        if (q.pct !== null) { pctSum += q.pct; pctCount++; }
        const ex = parseExtras(rev);
        if (ex.plasticos > 0 || ex.consumo || ex.pallets) conExtras++;
      });
      const avgPct = pctCount > 0 ? Math.round(pctSum / pctCount) : null;

      let text = avgPct !== null ? `Prom. ${avgPct}% tickets` : "Sin tickets";
      if (conExtras > 0) text += ` · ${conExtras} con extras`;

      const cls = avgPct === null ? "is-neutral"
                : avgPct >= 80   ? "is-green"
                : avgPct >= 50   ? "is-orange"
                : "is-red";

      qualityHint.className = `jefe-peak-hint ${cls}`;
      qualityHint.textContent = text;
      qualityHint.hidden = false;
    }
  }

  // ── Comparativa: delta de % controlado vs semana pasada ──
  if (historicHint) {
    const todayTotal = state.trucks.length;
    const todayCtrl  = state.revisiones.size;
    const histTotal  = state.trucksHist.length;
    const histCtrl   = state.revisionesHist.size;

    if (histTotal === 0 || todayTotal === 0) {
      historicHint.hidden = true;
      historicHint.textContent = "";
    } else {
      const todayPct = Math.round((todayCtrl / todayTotal) * 100);
      const histPct  = Math.round((histCtrl  / histTotal)  * 100);
      const diff     = todayPct - histPct;

      let arrow, cls, txt;
      if (diff > 0)       { arrow = "▲"; cls = "is-green"; txt = `+${diff}pp vs sem. pasada`; }
      else if (diff < 0)  { arrow = "▼"; cls = "is-red";   txt = `${diff}pp vs sem. pasada`; }
      else                { arrow = "=";  cls = "is-neutral"; txt = "Igual que sem. pasada"; }

      historicHint.className = `jefe-peak-hint ${cls}`;
      historicHint.innerHTML = `<span class="jefe-hint-arrow">${arrow}</span>${escapeHtml(txt)}`;
      historicHint.hidden = false;
    }
  }

  // ── Observaciones: primer hallazgo (camión + hora) ──
  if (obsHint) {
    const trucksConObs = state.trucks.filter(t => {
      const rev = state.revisiones.get(t.camionBase);
      return rev && Array.isArray(rev.observaciones) && rev.observaciones.length > 0;
    });

    if (trucksConObs.length === 0) {
      obsHint.hidden = true;
      obsHint.textContent = "";
    } else {
      // Tomamos el último revisado (el más reciente) como "último hallazgo".
      let latest = trucksConObs[0];
      let latestAt = state.revisiones.get(latest.camionBase)?.updatedAt || "";
      trucksConObs.forEach(t => {
        const at = state.revisiones.get(t.camionBase)?.updatedAt || "";
        if (at > latestAt) { latest = t; latestAt = at; }
      });
      const hora = formatTimeFromIso(latestAt);
      obsHint.className = "jefe-peak-hint is-orange";
      obsHint.textContent = `Última: Camión ${latest.camionBase} · ${hora}`;
      obsHint.hidden = false;
    }
  }
}

// ── Render: Observaciones ────────────────────────────
function renderObservations() {
  const trucksConObs = state.trucks.filter(t => {
    const rev = state.revisiones.get(t.camionBase);
    return rev && Array.isArray(rev.observaciones) && rev.observaciones.length > 0;
  });

  obsCount.textContent = trucksConObs.length;

  if (trucksConObs.length === 0) {
    obsSection.hidden = true;
    return;
  }

  obsList.innerHTML = trucksConObs.map(t => {
    const rev   = state.revisiones.get(t.camionBase);
    const actor = escapeHtml(rev?.actorNombre || "—");
    const hora  = formatTimeFromIso(rev?.updatedAt);
    const items = (rev?.observaciones || []).map(o =>
      `<div class="jefe-obs-item">${escapeHtml(o)}</div>`
    ).join("");
    return `
      <div class="jefe-obs-card">
        <div class="jefe-obs-card-head">
          <span class="jefe-obs-truck-num">Camión ${escapeHtml(t.camionBase)}</span>
          <span class="jefe-obs-reviewer">Revisado por ${actor} · ${hora}</span>
        </div>
        <div class="jefe-obs-items">${items}</div>
      </div>
    `;
  }).join("");

  obsSection.hidden = false;
}

// ── Cargar datos ─────────────────────────────────────
async function loadDay(fecha) {
  const sucursal = state.sucursal;
  if (!sucursal || !fecha) return;

  loadButton.disabled    = true;
  loadButton.textContent = "Cargando…";
  loadStatus.hidden      = false;
  loadStatus.textContent = "Cargando preventa…";

  // Ocultar secciones
  heroSection.hidden     = true;
  pendingSection.hidden  = true;
  timelineSection.hidden = true;
  qualitySection.hidden  = true;
  historicSection.hidden = true;
  obsSection.hidden      = true;
  updateToggleAllButton();

  // Reset de hints en headers para que no queden valores viejos visibles
  // mientras se carga el día nuevo.
  if (qualityHint)  { qualityHint.hidden  = true; qualityHint.textContent  = ""; }
  if (historicHint) { historicHint.hidden = true; historicHint.textContent = ""; }
  if (obsHint)      { obsHint.hidden      = true; obsHint.textContent      = ""; }
  if (timelinePeak) { timelinePeak.textContent = ""; }
  if (timelineChart) { timelineChart.innerHTML = ""; }
  lastTimelineWidth = 0;

  state.trucks           = [];
  state.revisiones       = new Map();
  state.trucksHist       = [];
  state.revisionesHist   = new Map();
  state.fechaHist        = addDaysToIso(fecha, -7);

  try {
    // Preventa del día seleccionado
    const params = new URLSearchParams({ sucursal, fecha });
    const preventaPayload = await requestApi(`/api/preventa-beta?${params}`, { method: "GET" });
    state.analyses = preventaPayload?.analyses || {};
    state.trucks   = extractTrucks(state.analyses);

    loadStatus.textContent = "Cargando revisiones…";

    // Revisiones del día seleccionado
    const revPayload = await requestApi(`/api/control360?${params}`, { method: "GET" });
    state.revisiones = new Map();
    (revPayload.revisiones || []).forEach(r => {
      state.revisiones.set(cleanString(r.camionBase), r);
    });

    loadStatus.textContent = "Cargando comparativa histórica…";

    // Preventa + revisiones de hace 7 días (en paralelo)
    const paramsHist = new URLSearchParams({ sucursal, fecha: state.fechaHist });
    const [preventaHistPayload, revHistPayload] = await Promise.allSettled([
      requestApi(`/api/preventa-beta?${paramsHist}`, { method: "GET" }),
      requestApi(`/api/control360?${paramsHist}`,    { method: "GET" }),
    ]);

    if (preventaHistPayload.status === "fulfilled") {
      state.analysesHist = preventaHistPayload.value?.analyses || {};
      state.trucksHist   = extractTrucks(state.analysesHist);
    }
    if (revHistPayload.status === "fulfilled") {
      (revHistPayload.value.revisiones || []).forEach(r => {
        state.revisionesHist.set(cleanString(r.camionBase), r);
      });
    }

    loadStatus.hidden = true;

    // Renderizar todas las secciones
    renderHero();
    renderShifts();
    renderTruckLists();
    renderTimeline();
    renderQualityTable(filterObs.checked);
    renderHistoric();
    renderObservations();
    renderHeaderHints();
    applyCollapseState();

  } catch (err) {
    loadStatus.textContent = err.message || "No se pudo cargar el día.";
    loadStatus.hidden      = false;
    updateToggleAllButton();
  } finally {
    loadButton.disabled    = false;
    loadButton.textContent = "Cargar día";
  }
}

// ── User badge ───────────────────────────────────────
function renderUserBadge(session) {
  if (!session) return;
  const parts = [session.nombre || session.username, session.sucursalNombre || session.sucursal].filter(Boolean);
  userBadge.textContent = parts.join(" · ");
  userBadge.hidden      = false;
}

// ── Init ─────────────────────────────────────────────
async function init() {
  setStartupVisible(true, "Verificando sesión...");

  const saved = window.MUESTRAS_SESSION?.loadSession?.();
  if (!saved?.token) { redirectToLogin(); return; }

  state.authToken = saved.token;

  let payload;
  try {
    setStartupVisible(true, "Cargando datos de sesión...");
    payload = await requestApi("/api/auth/me", { method: "GET" });
  } catch {
    redirectToLogin();
    return;
  }

  const normalized = window.MUESTRAS_SESSION?.normalizeSession?.(payload.session || {}) || payload.session;
  window.MUESTRAS_SESSION?.saveSession?.({ token: saved.token, session: normalized });
  state.session = normalized;

  const role = cleanString(state.session?.rol).toLowerCase();

  if (!JEFE_ALLOWED_ROLES.has(role)) {
    setStartupVisible(false);
    showBlocked("Sin acceso", "Este panel está disponible únicamente para Jefes de Sucursal.");
    return;
  }

  // Sucursal: admin puede ver cualquiera (usamos la de sesión como default)
  state.sucursal = state.session?.isAdmin
    ? cleanString(state.session?.sucursal)
    : cleanString(state.session?.sucursal);

  // Si el admin no tiene sucursal, redirigir a supervisión
  if (!state.sucursal && state.session?.isAdmin) {
    window.location.replace("/supervision");
    return;
  }

  renderUserBadge(state.session);

  const sucNombre = cleanString(state.session?.sucursalNombre || state.session?.sucursal || "—");
  scopeLabel.textContent = `Sucursal ${sucNombre}`;

  // Fecha default: hoy
  state.selectedFecha = getTodayIso();
  setJefeDate(state.selectedFecha, false);

  // Mostrar main
  jefeMain.hidden = false;
  setStartupVisible(false);

  setupTimelineResizeObserver();

  // Cargar el día automáticamente
  await loadDay(state.selectedFecha);

  // ── Colapsables ──────────────────────────────────────
  document.querySelectorAll(".jefe-collapse-trigger").forEach(btn => {
    btn.addEventListener("click", () => {
      const sectionKey = cleanString(btn.getAttribute("data-section"));
      if (!sectionKey) return;
      setSectionExpanded(sectionKey, !isSectionExpanded(sectionKey));
    });
  });

  toggleAllButton?.addEventListener("click", () => {
    const visibleSections = COLLAPSIBLE_SECTIONS.filter(isSectionVisible);
    if (visibleSections.length === 0) return;
    const shouldExpand = !visibleSections.every(isSectionExpanded);
    visibleSections.forEach(sectionKey => {
      setSectionExpanded(sectionKey, shouldExpand);
    });
  });

  // ── Eventos de fecha ─────────────────────────────────
  setupJefeDatePicker();

  loadButton.addEventListener("click", () => {
    const fecha = cleanString(jefeDateHidden?.value);
    if (!fecha) return;
    state.selectedFecha = fecha;
    loadDay(fecha);
  });

  // ── Filtro de observaciones ──────────────────────────
  filterObs.addEventListener("change", () => {
    renderQualityTable(filterObs.checked);
  });
}

init().catch(() => {
  setStartupVisible(false);
  redirectToLogin();
});
