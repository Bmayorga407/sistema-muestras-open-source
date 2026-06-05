/* ═══════════════════════════════════════════
   Reportes e Indicadores  ·  v0.2.0
   ═══════════════════════════════════════════ */

const REPORTES_ROLES = new Set(["jefe", "jefe_sucursal", "admin"]);
const MONTH_NAMES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const MONTH_NAMES_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

// ── State ──────────────────────────────────────────────────────────────
const state = {
  authToken: "",
  session: null,
  sucursal: "",
  startDate: "",
  endDate: "",
  activeTab: "revisiones",
  charts: {},
  data: null,
};

// ── DOM refs ────────────────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);
const startupOverlay   = $("rStartupOverlay");
const startupLabel     = $("rStartupLabel");
const userBadge        = $("rUserBadge");
const blockedSection   = $("rBlocked");
const blockedTitle     = $("rBlockedTitle");
const blockedMsg       = $("rBlockedMsg");
const mainSection      = $("rMain");
const dateDisplay      = $("rDateDisplay");
const dateLabel        = $("rDateLabel");
const calDropdown      = $("rCalendarDropdown");
const calPrev          = $("rCalPrev");
const calNext          = $("rCalNext");
const cal1Label        = $("rCal1Label");
const cal1Days         = $("rCal1Days");
const calRangeLabel    = $("rCalRangeLabel");
const calApply         = $("rCalApply");
const sucursalWrap     = $("rSucursalWrap");
const sucursalSelect   = $("rSucursalSelect");
const loadingIndicator = $("rLoadingIndicator");
const noData           = $("rNoData");
const content          = $("rContent");
const noDataTitle      = noData?.querySelector("h3");
const noDataMsg        = noData?.querySelector(".r-muted");
const srLive           = $("rSrLive");

function announce(msg) {
  if (!srLive) return;
  srLive.textContent = "";
  setTimeout(() => { srLive.textContent = msg; }, 50);
}

// ── Utility ─────────────────────────────────────────────────────────────
function toIso(date) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
}
function toMonthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}`;
}
function monthKeyFromIso(iso) {
  const value = String(iso || "").trim();
  return /^\d{4}-\d{2}/.test(value) ? value.slice(0, 7) : "";
}
function parseMonthKey(monthKey) {
  const [y,m] = monthKey.split("-").map(Number);
  return new Date(y, m-1, 1);
}
function addMonths(monthKey, amount) {
  const d = parseMonthKey(monthKey);
  d.setMonth(d.getMonth() + amount);
  return toMonthKey(d);
}
function getMonthStartIso(monthKey) {
  const d = parseMonthKey(monthKey);
  return toIso(new Date(d.getFullYear(), d.getMonth(), 1));
}
function getMonthEndIso(monthKey) {
  const d = parseMonthKey(monthKey);
  const today = new Date();
  if (monthKey === toMonthKey(today)) return toIso(today);
  return toIso(new Date(d.getFullYear(), d.getMonth()+1, 0));
}
function formatDate(iso) {
  if (!iso) return "";
  const [y,m,d] = iso.split("-").map(Number);
  return `${d} ${MONTH_NAMES_SHORT[m-1]} ${y}`;
}
function formatCurrency(n) {
  return "$" + Number(n||0).toLocaleString("es-CL");
}
function formatDateRange(startIso, endIso) {
  if (!startIso || !endIso) return "";
  return startIso === endIso ? formatDate(startIso) : `${formatDate(startIso)} → ${formatDate(endIso)}`;
}
function getOrderedMonthRange(startMonth, endMonth) {
  if (!startMonth) return { start: "", end: "" };
  const fallbackEnd = endMonth || startMonth;
  return startMonth <= fallbackEnd
    ? { start: startMonth, end: fallbackEnd }
    : { start: fallbackEnd, end: startMonth };
}
function formatMonth(monthKey) {
  if (!/^\d{4}-\d{2}$/.test(String(monthKey || ""))) return "";
  const [y,m] = monthKey.split("-").map(Number);
  return `${MONTH_NAMES[m-1]} ${y}`;
}
function formatMonthRange(startMonth, endMonth) {
  if (!startMonth || !endMonth) return "";
  return startMonth === endMonth ? formatMonth(startMonth) : `${formatMonth(startMonth)} → ${formatMonth(endMonth)}`;
}
function formatPeriodLabel(startIso, endIso) {
  const startMonth = monthKeyFromIso(startIso);
  const endMonth = monthKeyFromIso(endIso);
  if (startMonth && endMonth) return formatMonthRange(startMonth, endMonth);
  return formatDateRange(startIso, endIso);
}
function monthRangeToDates(startMonth, endMonth) {
  const { start, end } = getOrderedMonthRange(startMonth, endMonth);
  if (!start || !end) return { startDate: "", endDate: "" };
  return {
    startDate: getMonthStartIso(start),
    endDate: getMonthEndIso(end),
  };
}
function getComparisonLabel() {
  const scope = state.data?.scope;
  const range = formatPeriodLabel(scope?.prevStart, scope?.prevEnd);
  const prefix = getComparisonPrefix(scope?.comparisonMode);
  return range ? `${prefix} ${range}` : "vs período anterior";
}
function getComparisonPrefix(mode) {
  if (mode === "same_weekday_previous_week") return "vs mismo día semana anterior";
  if (mode === "previous_week") return "vs semana anterior";
  if (mode === "previous_month") return "vs mes anterior";
  if (mode === "previous_month_range") return "vs meses anteriores";
  return "vs período anterior";
}
function formatDelta(delta) {
  if (delta === null || delta === undefined) return null;
  const sign = delta >= 0 ? "+" : "";
  return `${sign}${delta}% ${getComparisonLabel()}`;
}
function deltaClass(delta, invertGood = false) {
  if (delta === null) return "r-neutral";
  const positive = delta >= 0;
  if (invertGood) return positive ? "r-down" : "r-up";
  return positive ? "r-up" : "r-down";
}
function setEmptyState(title, message) {
  if (noDataTitle) noDataTitle.textContent = title;
  if (noDataMsg) noDataMsg.textContent = message;
}

// ── Calendar ─────────────────────────────────────────────────────────────
let calViewDate = new Date();
let calSelStart = null;
let calSelEnd   = null;
let calHover    = null;
let calStep     = 0; // 0 = picking start, 1 = picking end

function renderCalendar() {
  const year  = calViewDate.getFullYear();
  cal1Label.textContent = String(year);

  cal1Days.innerHTML = "";
  const currentMonth = toMonthKey(new Date());

  for (let month = 0; month < 12; month++) {
    const monthKey = `${year}-${String(month+1).padStart(2,"0")}`;
    const el = document.createElement("button");
    el.type = "button";
    el.className = "r-cal-day";
    el.textContent = MONTH_NAMES[month].slice(0, 3);
    el.dataset.month = monthKey;
    el.setAttribute("aria-label", monthKey === currentMonth ? `Mes actual, ${formatMonth(monthKey)}` : formatMonth(monthKey));

    if (monthKey === currentMonth) el.classList.add("r-cal-day-today");

    const start = calSelStart;
    const end   = calStep === 1 ? (calHover || calSelEnd) : calSelEnd;

    if (start && end) {
      const lo = start <= end ? start : end;
      const hi = start <= end ? end : start;
      if (monthKey > lo && monthKey < hi) el.classList.add("r-cal-day-in-range");
      if (monthKey === lo) el.classList.add("r-cal-day-start");
      if (monthKey === hi) el.classList.add("r-cal-day-end");
    } else if (start && monthKey === start) {
      el.classList.add("r-cal-day-start");
    }

    el.addEventListener("click", onDayClick);
    el.addEventListener("mouseenter", onDayHover);
    cal1Days.appendChild(el);
  }
}

function onDayClick(e) {
  e.stopPropagation();
  const monthKey = e.currentTarget.dataset.month;
  if (calStep === 0) {
    calSelStart = monthKey;
    calSelEnd   = monthKey;
    calHover    = monthKey;
    calStep = 1;
    calRangeLabel.textContent = `Inicio: ${formatMonth(monthKey)}. Elige mes final o aplica solo ese mes.`;
    calApply.disabled = false;
  } else {
    if (monthKey < calSelStart) { calSelEnd = calSelStart; calSelStart = monthKey; }
    else calSelEnd = monthKey;
    calHover = null;
    calStep = 0;
    calRangeLabel.textContent = formatMonthRange(calSelStart, calSelEnd);
    calApply.disabled = false;
  }
  renderCalendar();
}

function updateRangeClasses() {
  const start = calSelStart;
  const end   = calStep === 1 ? (calHover || calSelEnd) : calSelEnd;
  cal1Days.querySelectorAll(".r-cal-day[data-month]").forEach(el => {
    const monthKey = el.dataset.month;
    el.classList.remove("r-cal-day-in-range", "r-cal-day-start", "r-cal-day-end");
    if (start && end) {
      const lo = start <= end ? start : end;
      const hi = start <= end ? end   : start;
      if (monthKey > lo && monthKey < hi) el.classList.add("r-cal-day-in-range");
      if (monthKey === lo) el.classList.add("r-cal-day-start");
      if (monthKey === hi) el.classList.add("r-cal-day-end");
    } else if (start && monthKey === start) {
      el.classList.add("r-cal-day-start");
    }
  });
}

function onDayHover(e) {
  if (calStep !== 1) return;
  calHover = e.currentTarget.dataset.month;
  updateRangeClasses();
  const lo = calSelStart <= calHover ? calSelStart : calHover;
  const hi = calSelStart <= calHover ? calHover : calSelStart;
  calRangeLabel.textContent = lo === hi
    ? `Inicio: ${formatMonth(lo)}. Elige mes final o aplica solo ese mes.`
    : formatMonthRange(lo, hi);
}

calPrev.addEventListener("click", () => {
  calViewDate = new Date(calViewDate.getFullYear()-1, 0, 1);
  renderCalendar();
});
calNext.addEventListener("click", () => {
  calViewDate = new Date(calViewDate.getFullYear()+1, 0, 1);
  renderCalendar();
});

// Presets
document.querySelectorAll(".r-preset-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    const currentMonth = toMonthKey(new Date());
    const p = btn.dataset.preset;
    let s, e;
    if (p === "current") {
      s = currentMonth; e = currentMonth;
    } else if (p === "previous") {
      s = addMonths(currentMonth, -1); e = s;
    } else if (p === "last3") {
      s = addMonths(currentMonth, -2); e = currentMonth;
    } else if (p === "year") {
      s = `${new Date().getFullYear()}-01`; e = currentMonth;
    } else {
      s = currentMonth; e = currentMonth;
    }

    calSelStart = s; calSelEnd = e; calStep = 0;
    calRangeLabel.textContent = formatMonthRange(s, e);
    calApply.disabled = false;
    document.querySelectorAll(".r-preset-btn").forEach(b => b.classList.remove("r-active"));
    btn.classList.add("r-active");
    calViewDate = parseMonthKey(e);
    renderCalendar();
  });
});

calApply.addEventListener("click", () => {
  if (!calSelStart) return;
  const end = calSelEnd || calSelStart;
  const dates = monthRangeToDates(calSelStart, end);
  state.startDate = dates.startDate;
  state.endDate   = dates.endDate;
  calSelStart = monthKeyFromIso(state.startDate);
  calSelEnd = monthKeyFromIso(state.endDate);
  calHover = null;
  calStep = 0;
  updateDateLabel();
  closeCalendar();
  loadData();
});

dateDisplay.addEventListener("click", (e) => {
  e.stopPropagation();
  const open = !calDropdown.hidden;
  if (open) closeCalendar();
  else openCalendar();
});

function openCalendar() {
  calDropdown.hidden = false;
  dateDisplay.classList.add("r-open");
  dateDisplay.setAttribute("aria-expanded", "true");
  calViewDate = state.startDate ? parseMonthKey(monthKeyFromIso(state.startDate)) : new Date();
  calSelStart = monthKeyFromIso(state.startDate) || toMonthKey(new Date());
  calSelEnd = monthKeyFromIso(state.endDate) || calSelStart;
  calHover = null;
  calStep = 0;
  calRangeLabel.textContent = calSelStart === calSelEnd
    ? formatMonth(calSelStart)
    : formatMonthRange(calSelStart, calSelEnd);
  calApply.disabled = !calSelStart;
  renderCalendar();
}
function closeCalendar() {
  calDropdown.hidden = true;
  dateDisplay.classList.remove("r-open");
  dateDisplay.setAttribute("aria-expanded", "false");
}

document.addEventListener("click", (e) => {
  if (!$("rDatepickerWrap").contains(e.target)) closeCalendar();
});

function updateDateLabel() {
  const startMonth = monthKeyFromIso(state.startDate);
  const endMonth = monthKeyFromIso(state.endDate);
  if (!startMonth || !endMonth) { dateLabel.textContent = "Seleccionar mes"; return; }
  dateLabel.textContent = formatMonthRange(startMonth, endMonth);
}

// ── Tabs ────────────────────────────────────────────────────────────────
const tabButtons = Array.from(document.querySelectorAll(".r-tab-btn"));
let tabSwitchAnim = null;
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function activateTab(btn, focus = false) {
  const tab = btn.dataset.tab;
  if (state.activeTab === tab) {
    if (focus) btn.focus();
    return;
  }

  // 1) Toggle de botones (visual del menú)
  tabButtons.forEach(b => {
    const isActive = b === btn;
    b.classList.toggle("active", isActive);
    b.setAttribute("aria-selected", isActive ? "true" : "false");
    b.setAttribute("tabindex", isActive ? "0" : "-1");
  });

  const allPanels = Array.from(document.querySelectorAll(".r-tab-panel"));
  const nextPanel = $(`rTab${tab.charAt(0).toUpperCase() + tab.slice(1)}`);
  state.activeTab = tab;
  if (focus) btn.focus();
  if (!nextPanel) return;

  // 2) SWAP del panel SINCRÓNICO. No esperamos a que termine ninguna animación.
  //    Esto garantiza que la pantalla SIEMPRE cambie aunque GSAP falle o no esté.
  if (tabSwitchAnim) { tabSwitchAnim.kill(); tabSwitchAnim = null; }
  allPanels.forEach(p => {
    p.classList.toggle("active", p === nextPanel);
    p.setAttribute("aria-hidden", p === nextPanel ? "false" : "true");
    p.style.removeProperty("opacity");
    p.style.removeProperty("transform");
  });

  // 3) GSAP: solo el efecto visual de ENTRADA del panel nuevo
  const hasGsap = typeof window.gsap !== "undefined";
  if (!hasGsap || prefersReducedMotion) return;

  try {
    const tl = window.gsap.timeline({
      onComplete: () => { tabSwitchAnim = null; },
    });
    tl.fromTo(nextPanel,
      { opacity: 0, y: 22 },
      { opacity: 1, y: 0, duration: 0.42, ease: "power3.out", clearProps: "transform" }
    );
    const blocks = Array.from(nextPanel.querySelectorAll(".rv-block"));
    if (blocks.length > 0) {
      tl.fromTo(blocks,
        { opacity: 0, y: 28, scale: 0.985 },
        { opacity: 1, y: 0, scale: 1, duration: 0.55, ease: "power3.out", stagger: 0.07, clearProps: "transform" },
        "-=0.28"
      );
    }
    tabSwitchAnim = tl;
  } catch (err) {
    console.warn("Tab switch animation failed (panels already swapped)", err);
  }
}

tabButtons.forEach(btn => {
  btn.addEventListener("click", () => activateTab(btn));
  btn.addEventListener("keydown", (e) => {
    const idx = tabButtons.indexOf(btn);
    let next = null;
    if (e.key === "ArrowRight") next = tabButtons[(idx + 1) % tabButtons.length];
    else if (e.key === "ArrowLeft") next = tabButtons[(idx - 1 + tabButtons.length) % tabButtons.length];
    else if (e.key === "Home") next = tabButtons[0];
    else if (e.key === "End") next = tabButtons[tabButtons.length - 1];
    if (next) {
      e.preventDefault();
      activateTab(next, true);
    }
  });
});

// ── API ─────────────────────────────────────────────────────────────────
async function loadData() {
  if (!state.startDate || !state.endDate || !state.sucursal) return;

  loadingIndicator.hidden = false;
  noData.hidden = true;
  content.hidden = true;
  setEmptyState("Sin datos para este mes", "No hay registros en el mes o rango de meses seleccionado.");

  try {
    const params = new URLSearchParams({
      sucursal: state.sucursal,
      startDate: state.startDate,
      endDate: state.endDate,
    });
    const res = await fetch(`/api/reportes?${params}`, {
      headers: {
        Authorization: `Bearer ${state.authToken}`,
        "Content-Type": "application/json",
        "x-app-role": state.session?.rol || "",
        "x-app-sucursal": state.sucursal,
      },
    });
    const json = await res.json();
    if (!res.ok || !json.ok) throw new Error(json.detail || json.error || "Error al cargar datos");

    state.data = json;

    if (!json.hasData) {
      setEmptyState("Sin datos para este mes", "No hay registros en el mes o rango de meses seleccionado.");
      noData.hidden = false;
      return;
    }

    content.hidden = false;
    renderAll(json);
    announce(`Datos actualizados para ${formatPeriodLabel(state.startDate, state.endDate) || "el mes seleccionado"}.`);
  } catch (err) {
    console.error(err);
    setEmptyState("No se pudo cargar el reporte", err.message || "Intenta nuevamente o selecciona otro período.");
    noData.hidden = false;
  } finally {
    loadingIndicator.hidden = true;
  }
}

// ── Render ───────────────────────────────────────────────────────────────
function setKpi(id, value) {
  const el = $(id);
  if (!el) return;
  el.textContent = value ?? "—";
  el.classList.remove("r-value-updated");
  void el.offsetWidth;
  el.classList.add("r-value-updated");
}
function setDelta(id, delta, invertGood = false) {
  const el = $(id);
  if (!el) return;
  const txt = formatDelta(delta);
  if (!txt) { el.textContent = ""; return; }
  el.textContent = txt;
  el.className = `r-kpi-delta ${deltaClass(delta, invertGood)}`;
}
function setText(id, value) {
  const el = $(id);
  if (el) el.textContent = value;
}

const barValueLabelsPlugin = {
  id: "barValueLabels",
  afterDatasetsDraw(chart, _args, pluginOptions) {
    if (!pluginOptions?.enabled) return;
    const { ctx } = chart;
    const dataset = chart.data.datasets[0];
    const meta = chart.getDatasetMeta(0);
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "800 12px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    meta.data.forEach((bar, index) => {
      const value = Number(dataset.data[index] || 0);
      if (!value) return;
      const props = bar.tooltipPosition();
      const y = Math.max(props.y - 13, chart.chartArea.top + 12);
      ctx.fillStyle = "rgba(29,29,31,0.78)";
      ctx.fillText(value.toLocaleString("es-CL"), props.x, y);
    });
    ctx.restore();
  },
};

function renderAll(d) {
  renderRevisiones(d.revisiones);
  renderErrores(d.errores);
  renderExpedicionarios(d.expedicionarios);
}

// ── Count-up animado ─────────────────────────────────────────────────────
function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
function animateCountUp(el, target, suffix = "", duration = 900) {
  if (!el) return;
  if (!Number.isFinite(Number(target))) { el.textContent = "—"; return; }
  const from = Number(el.dataset.countup || 0);
  const to = Number(target);
  const start = performance.now();
  const fmt = (v) => {
    if (suffix === "%") return `${v.toFixed(v % 1 === 0 ? 0 : 1)}${suffix}`;
    return Math.round(v).toLocaleString("es-CL") + (suffix || "");
  };
  function frame(now) {
    const t = Math.min(1, (now - start) / duration);
    const v = from + (to - from) * easeOutCubic(t);
    el.textContent = fmt(v);
    if (t < 1) requestAnimationFrame(frame);
    else { el.textContent = fmt(to); el.dataset.countup = String(to); }
  }
  requestAnimationFrame(frame);
}
function setCountUp(id, value, suffix = "") {
  const el = $(id);
  if (!el) return;
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    el.textContent = "—";
    el.dataset.countup = "0";
    return;
  }
  animateCountUp(el, Number(value), suffix);
}
function setProgress(id, pct) {
  const el = $(id);
  if (!el) return;
  const v = Math.max(0, Math.min(100, Number(pct) || 0));
  el.style.width = "0%";
  requestAnimationFrame(() => { el.style.width = `${v}%`; });
}
function setRvDelta(id, delta, invertGood = false) {
  const el = $(id);
  if (!el) return;
  if (delta === null || delta === undefined) { el.textContent = ""; el.className = "rv-kpi-delta"; return; }
  const sign = delta >= 0 ? "+" : "";
  el.textContent = `${sign}${delta}%`;
  el.className = `rv-kpi-delta ${deltaClass(delta, invertGood)}`;
}

// ── Tab: Revisiones (rediseño v0.3.0) ────────────────────────────────────
function renderRevisiones(r) {
  const scope = state.data?.scope || {};
  const selectedRange = formatPeriodLabel(scope.startDate, scope.endDate);
  const comparisonRange = formatPeriodLabel(scope.prevStart, scope.prevEnd);
  setText("rRevisionesNoteText", selectedRange
    ? `Período: ${selectedRange}. Camiones programados por día en preventa, primer viaje. Las muestras parciales también suman al total revisado; sus cajas se calculan por equivalente.`
    : "Camiones programados por día en preventa, primer viaje. Las muestras parciales también suman al total revisado; sus cajas se calculan por equivalente."
  );
  const compareEl = $("rRevisionesCompareText");
  if (compareEl) {
    if (comparisonRange) {
      compareEl.textContent = `Comparación: ${getComparisonPrefix(scope.comparisonMode)} ${comparisonRange}`;
      compareEl.hidden = false;
    } else {
      compareEl.hidden = true;
    }
  }

  // Animación stagger de bloques
  document.querySelectorAll("#rTabRevisiones .rv-block").forEach((el, i) => {
    el.classList.remove("rv-block-in");
    void el.offsetWidth;
    el.style.animationDelay = `${i * 80}ms`;
    el.classList.add("rv-block-in");
  });

  // ── BLOQUE 1: CAMIONES ────────────────────────────────────────────────
  setCountUp("kCamRev", r.camionesRevisados);
  setCountUp("kCamActivos", r.camionesProgramados ?? r.camionesActivos ?? 0);
  setCountUp("kCamError", r.camionesConError);
  const sinRev = Number(r.camionesNoRevisadosCount ?? (Array.isArray(r.camionesNoRevisados) ? r.camionesNoRevisados.length : 0));
  setCountUp("kSinRevisar", sinRev);
  setCountUp("kCobertura", r.porcentajeCobertura ?? 0, "%");
  setProgress("kCoberturaBar", r.porcentajeCobertura);

  setText("kCamRevSub", `${(r.camionesTotal||0).toLocaleString("es-CL")} totales · ${(r.camionesParcial||0).toLocaleString("es-CL")} parciales`);
  setText("kCamActivosSub", r.programacionFuente === "preventa_beta"
    ? "Desde preventa beta."
    : "Desde preventa objetivos.");
  setText("kCamErrorSub", r.camionesRevisados > 0
    ? `${r.porcentajeCamionesConError ?? 0}% de los revisados.`
    : "Sin revisiones para calcular tasa.");
  setText("kSinRevisarSub", r.programacionFuente === "preventa_beta"
    ? "Programados sin muestra registrada."
    : "Sube la preventa beta para ver el detalle por camión.");

  setRvDelta("kCamRevDelta", r.camionesRevisadosDelta);
  setRvDelta("kCamActivosDelta", r.camionesProgramadosDelta);
  setRvDelta("kCamErrorDelta", r.camionesConErrorDelta, true);

  // ── BLOQUE 2: TICKETS ─────────────────────────────────────────────────
  setCountUp("kTickets", r.ticketsRevisados ?? r.ticketsControlados ?? 0);
  setCountUp("kTicketsProg", r.ticketsProgramados ?? 0);
  setCountUp("kTicketsError", r.ticketsConError ?? 0);
  setCountUp("kTicketsPctRev", r.porcentajeTicketsRevisados ?? 0, "%");
  setCountUp("kTicketsPctError", r.porcentajeTicketsConError ?? 0, "%");
  setProgress("kTicketsPctRevBar", r.porcentajeTicketsRevisados);
  setRvDelta("kTicketsDelta", r.ticketsRevisadosDelta);
  setText("kTicketsProgSub", (r.ticketsProgramados ?? 0) === 0
    ? "Sin tickets programados. Sube la preventa."
    : "Tickets programados en preventa.");

  // ── BLOQUE 3: CAJAS ───────────────────────────────────────────────────
  setCountUp("kCajasRev", r.cajasRevisadas ?? 0);
  setCountUp("kCajasProg", r.cajasProgramadas ?? 0);
  setCountUp("kCajasFalt", r.cajasErrorFaltante ?? 0);
  setCountUp("kCajasSob", r.cajasErrorSobrante ?? 0);
  setCountUp("kCajasPctRev", r.porcentajeCajasRevisadas ?? 0, "%");
  setCountUp("kCajasPctError", r.porcentajeCajasConError ?? 0, "%");
  setProgress("kCajasPctRevBar", r.porcentajeCajasRevisadas);
  setText("kCajasProgSub", r.cajasDisponiblesProgramadas
    ? "Cajas programadas en preventa."
    : "Falta cargar la preventa beta.");

  // ── BLOQUE 4: CARGAS ──────────────────────────────────────────────────
  setCountUp("kCargasRev", r.cargasRevisadas ?? 0);
  setCountUp("kCargasProg", r.cargasProgramadas ?? 0);
  setCountUp("kCargasError", r.cargasConError ?? 0);
  setCountUp("kCargasPctRev", r.porcentajeCargasRevisadas ?? 0, "%");
  setCountUp("kCargasPctError", r.porcentajeCargasConError ?? 0, "%");
  setProgress("kCargasPctRevBar", r.porcentajeCargasRevisadas);
  setText("kCargasProgSub", (r.cargasProgramadas ?? 0) === 0
    ? "Sin cargas programadas. Sube la preventa."
    : "Cargas programadas en preventa.");

  // ── BLOQUE 5: COMPORTAMIENTO OPERATIVO ────────────────────────────────
  renderRevTurnoChart(r);
  renderProgVsRevChart(r);
  renderHistHoraChart(r);
  renderHeatmap(r);
}

function renderRevTurnoChart(r) {
  destroyChart("chartRevTurno");
  const turnos = Array.isArray(r.porTurno) ? r.porTurno : [];
  state.charts["chartRevTurno"] = new Chart($("chartRevTurno"), {
    type: "bar",
    data: {
      labels: turnos.map(t => t.turno),
      datasets: [{
        label: "Revisiones",
        data: turnos.map(t => t.cantidad),
        backgroundColor: (ctx) => {
          const area = ctx.chart.chartArea;
          if (!area) return "rgba(227,6,19,0.8)";
          const g = ctx.chart.ctx.createLinearGradient(0, area.bottom, 0, area.top);
          g.addColorStop(0, "rgba(227,6,19,0.72)");
          g.addColorStop(1, "rgba(255,104,94,0.96)");
          return g;
        },
        hoverBackgroundColor: "rgba(184,0,15,0.92)",
        borderRadius: 14,
        borderSkipped: false,
        barPercentage: 0.56,
        categoryPercentage: 0.62,
      },
      {
        label: "Con error",
        data: turnos.map(t => t.conError || 0),
        backgroundColor: "rgba(255,149,0,0.85)",
        hoverBackgroundColor: "rgba(220,128,0,0.95)",
        borderRadius: 14,
        borderSkipped: false,
        barPercentage: 0.56,
        categoryPercentage: 0.62,
      }],
    },
    options: { ...chartDefaults({ legend: true }), scales: { x: {}, y: { beginAtZero: true } } },
  });
}

function renderProgVsRevChart(r) {
  destroyChart("chartProgVsRev");
  const rows = Array.isArray(r.programadoVsRevisado) ? r.programadoVsRevisado : [];
  state.charts["chartProgVsRev"] = new Chart($("chartProgVsRev"), {
    type: "line",
    data: {
      labels: rows.map(d => formatDate(d.fecha)),
      datasets: [{
        label: "Programados",
        data: rows.map(d => d.programados),
        borderColor: "rgba(20,24,35,0.55)",
        backgroundColor: "rgba(20,24,35,0.06)",
        borderDash: [6, 4],
        fill: false,
        tension: 0.32,
        pointBackgroundColor: "rgba(20,24,35,0.7)",
        pointBorderColor: "#fff",
        pointBorderWidth: 2,
        pointRadius: 3,
        pointHoverRadius: 6,
      },
      {
        label: "Revisados",
        data: rows.map(d => d.revisados),
        borderColor: "rgba(227,6,19,0.95)",
        backgroundColor: "rgba(227,6,19,0.10)",
        fill: true,
        tension: 0.32,
        pointBackgroundColor: "rgba(227,6,19,1)",
        pointBorderColor: "#fff",
        pointBorderWidth: 2,
        pointRadius: 3,
        pointHoverRadius: 6,
      }],
    },
    options: chartDefaults({ legend: true }),
  });
}

function renderHistHoraChart(r) {
  destroyChart("chartHistHora");
  const data = Array.isArray(r.histogramaHora) ? r.histogramaHora : [];
  state.charts["chartHistHora"] = new Chart($("chartHistHora"), {
    type: "bar",
    data: {
      labels: data.map(h => `${String(h.hora).padStart(2,"0")}h`),
      datasets: [{
        label: "Muestras",
        data: data.map(h => h.cantidad),
        backgroundColor: (ctx) => {
          const area = ctx.chart.chartArea;
          if (!area) return "rgba(90,120,255,0.8)";
          const g = ctx.chart.ctx.createLinearGradient(0, area.bottom, 0, area.top);
          g.addColorStop(0, "rgba(90,120,255,0.55)");
          g.addColorStop(1, "rgba(138,163,255,0.95)");
          return g;
        },
        hoverBackgroundColor: "rgba(66,94,220,0.95)",
        borderRadius: 6,
        borderSkipped: false,
        barPercentage: 0.85,
        categoryPercentage: 0.85,
      }],
    },
    options: { ...chartDefaults({ legend: false }), scales: { x: { ticks: { autoSkip: true, maxRotation: 0 } }, y: { beginAtZero: true, ticks: { precision: 0 } } } },
  });
}

function renderHeatmap(r) {
  const canvas = $("heatmapRev");
  if (!canvas) return;
  const cells = Array.isArray(r.heatmap) ? r.heatmap : [];
  const fechas = [...new Set(cells.map(c => c.fecha))].sort();
  const matrix = new Map();
  let maxV = 0;
  cells.forEach(c => {
    matrix.set(`${c.fecha}|${c.hora}`, c.cantidad);
    if (c.cantidad > maxV) maxV = c.cantidad;
  });

  const draw = () => {
    const dpr = window.devicePixelRatio || 1;
    const wrap = canvas.parentElement;
    const cssW = wrap.clientWidth || 600;
    const cssH = Math.max(200, wrap.clientHeight || 220);
    canvas.width = Math.max(1, Math.floor(cssW * dpr));
    canvas.height = Math.max(1, Math.floor(cssH * dpr));
    canvas.style.width = cssW + "px";
    canvas.style.height = cssH + "px";
    const ctx = canvas.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.scale(dpr, dpr);

    if (fechas.length === 0) {
      ctx.font = "600 12px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
      ctx.fillStyle = "rgba(29,29,31,0.4)";
      ctx.textAlign = "center";
      ctx.fillText("Sin datos para el período", cssW/2, cssH/2);
      return;
    }

    const padL = 80, padT = 22, padR = 12, padB = 10;
    const W = cssW - padL - padR;
    const H = cssH - padT - padB;
    const cols = 24;
    const rows = fechas.length;
    const cw = W / cols;
    const rh = H / rows;
    const radius = Math.min(4, cw * 0.18, rh * 0.18);

    ctx.font = "600 10px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.fillStyle = "rgba(29,29,31,0.55)";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    for (let h = 0; h < 24; h += 3) {
      const x = padL + cw * (h + 0.5);
      ctx.fillText(`${String(h).padStart(2,"0")}h`, x, padT - 6);
    }

    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    fechas.forEach((f, i) => {
      const y = padT + rh * (i + 0.5);
      ctx.fillStyle = "rgba(29,29,31,0.62)";
      ctx.fillText(formatDate(f), padL - 8, y);
    });

    for (let i = 0; i < rows; i++) {
      for (let h = 0; h < cols; h++) {
        const v = matrix.get(`${fechas[i]}|${h}`) || 0;
        const x = padL + cw * h;
        const y = padT + rh * i;
        const inset = 1.5;
        const w = Math.max(1, cw - inset);
        const hh = Math.max(1, rh - inset);
        if (v === 0) {
          ctx.fillStyle = "rgba(29,29,31,0.05)";
        } else {
          const t = Math.max(0.18, Math.min(1, v / Math.max(1, maxV)));
          ctx.fillStyle = `rgba(227,6,19,${t.toFixed(3)})`;
        }
        const r2 = Math.min(radius, w/2, hh/2);
        ctx.beginPath();
        ctx.moveTo(x + r2, y);
        ctx.arcTo(x + w, y,      x + w, y + hh, r2);
        ctx.arcTo(x + w, y + hh, x,      y + hh, r2);
        ctx.arcTo(x,      y + hh, x,     y,      r2);
        ctx.arcTo(x,      y,     x + w, y,      r2);
        ctx.closePath();
        ctx.fill();
      }
    }
  };

  draw();
  if (state._heatmapResize) window.removeEventListener("resize", state._heatmapResize);
  state._heatmapResize = () => requestAnimationFrame(draw);
  window.addEventListener("resize", state._heatmapResize);
}

// ── Tab: Errores (rediseño v0.5.0) ───────────────────────────────────────
function formatCompactCurrency(n) {
  const v = Number(n || 0);
  const abs = Math.abs(v);
  const sign = v < 0 ? "-" : "";
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(abs >= 10_000_000 ? 1 : 2).replace(/\.?0+$/, "")}M`;
  if (abs >= 1_000) return `${sign}$${Math.round(abs / 1_000).toLocaleString("es-CL")}K`;
  return `${sign}$${abs.toLocaleString("es-CL")}`;
}

function formatMonthShort(monthKey) {
  if (!/^\d{4}-\d{2}$/.test(String(monthKey || ""))) return monthKey || "";
  const [y, m] = monthKey.split("-").map(Number);
  return `${MONTH_NAMES_SHORT[m - 1]} ${String(y).slice(-2)}`;
}

const ERR_TIPO_COLORES = [
  "rgba(227,6,19,0.85)",
  "rgba(255,149,0,0.85)",
  "rgba(52,199,89,0.85)",
  "rgba(90,120,255,0.85)",
  "rgba(150,150,150,0.85)",
];

function renderErrores(e) {
  const scope = state.data?.scope || {};
  const selectedRange = formatPeriodLabel(scope.startDate, scope.endDate);
  setText("rErroresNoteText", selectedRange
    ? `Período: ${selectedRange}. Errores valorizados de muestras totales (excluye parciales y cross-docking).`
    : "Errores valorizados de muestras totales (excluye parciales y cross-docking)."
  );
  const compareEl = $("rErroresCompareText");
  const comparisonRange = formatPeriodLabel(scope.prevStart, scope.prevEnd);
  if (compareEl) {
    if (comparisonRange) {
      compareEl.textContent = `Comparación: ${getComparisonPrefix(scope.comparisonMode)} ${comparisonRange}`;
      compareEl.hidden = false;
    } else {
      compareEl.hidden = true;
    }
  }

  document.querySelectorAll("#rTabErrores .rv-block").forEach((el, i) => {
    el.classList.remove("rv-block-in");
    void el.offsetWidth;
    el.style.animationDelay = `${i * 80}ms`;
    el.classList.add("rv-block-in");
  });

  // ── BLOQUE 1: HERO ────────────────────────────────────────────────────
  const totalErrores = Number(e.totalErrores || 0);
  const valorFaltante = Number(e.valorFaltante || 0);
  const valorSobrante = Number(e.valorSobrante || 0);
  const valorTotal = Number(e.valorTotal || (valorFaltante + valorSobrante));
  const neto = Number(e.netoEnRiesgo || (valorFaltante - valorSobrante));
  const promedioPorError = totalErrores > 0 ? Math.round(valorTotal / totalErrores) : 0;

  // Hero: $ Neto en riesgo
  const heroEl = $("kErrNetoHero");
  if (heroEl) {
    heroEl.textContent = formatCurrency(Math.abs(neto));
    heroEl.classList.toggle("rv-hero-value-up", neto < 0);
    heroEl.classList.toggle("rv-hero-value-down", neto > 0);
  }
  const signEl = $("kErrNetoSign");
  if (signEl) {
    if (neto > 0) {
      signEl.textContent = `Pérdida neta · faltantes superan sobrantes`;
      signEl.className = "rv-kpi-delta r-down";
    } else if (neto < 0) {
      signEl.textContent = `Sobrantes superan faltantes`;
      signEl.className = "rv-kpi-delta r-up";
    } else {
      signEl.textContent = "Balance neutro";
      signEl.className = "rv-kpi-delta";
    }
  }

  // KPI row
  $("kErrValFaltante").textContent = formatCurrency(valorFaltante);
  setText("kErrValFaltanteSub", `${(e.cajasFaltante||0).toLocaleString("es-CL")} cajas faltantes.`);
  $("kErrValSobrante").textContent = formatCurrency(valorSobrante);
  setText("kErrValSobranteSub", `${(e.cajasSobrante||0).toLocaleString("es-CL")} cajas sobrantes.`);

  setCountUp("kErrTotal", totalErrores);
  setRvDelta("kErrTotalDelta", e.totalErroresDelta, true);
  setText("kErrTotalSub", totalErrores > 0
    ? "Eventos registrados en el período."
    : "Sin errores en el período.");

  $("kErrPromedio").textContent = totalErrores > 0 ? formatCurrency(promedioPorError) : "—";
  setText("kErrPromedioSub", totalErrores > 0
    ? `Sobre ${totalErrores.toLocaleString("es-CL")} errores.`
    : "Sin errores que promediar.");

  // Días con error / días del período
  const scopeForDias = state.data?.scope || {};
  const diasPeriodo = scopeForDias.startDate && scopeForDias.endDate
    ? Math.max(1, Math.round((new Date(scopeForDias.endDate) - new Date(scopeForDias.startDate)) / 86400000) + 1)
    : 0;
  const diasConError = Array.isArray(e.porDia)
    ? e.porDia.filter(d => Number(d.cantidad || 0) > 0).length
    : 0;
  const ratioEl = $("kErrDiasRatio");
  if (ratioEl) {
    ratioEl.innerHTML = diasPeriodo > 0
      ? `${diasConError}<span class="rv-kpi-value-sep">/</span>${diasPeriodo}`
      : "—";
  }
  setText("kErrDiasRatioSub", diasPeriodo > 0
    ? `${Math.round((diasConError / diasPeriodo) * 100)}% de los días del período.`
    : "Sin días en el período.");

  // Producto crítico
  const productoTop = $("rProductoTop");
  const productoNombre = $("rProductoTopNombre");
  if (e.productoTopError && productoTop && productoNombre) {
    productoNombre.textContent = e.productoTopError;
    productoTop.hidden = false;
  } else if (productoTop) {
    productoTop.hidden = true;
  }

  // ── BLOQUE 2: TENDENCIA 6 MESES ───────────────────────────────────────
  renderErroresTendencia(e);

  // ── BLOQUE 3: COMPOSICIÓN ─────────────────────────────────────────────
  renderErroresTipoChart(e);
  renderErroresTurnoChart(e);

  // ── BLOQUE 4: CONCENTRACIÓN ───────────────────────────────────────────
  renderErroresProductosChart(e);
  renderErroresPickingChart(e);

  // ── BLOQUE 5: PATRONES ────────────────────────────────────────────────
  renderErroresHeatmap(e);
  renderErroresPorDiaChart(e);
}

function renderErroresTendencia(e) {
  const serie = Array.isArray(e.tendenciaMensual) ? e.tendenciaMensual : [];
  const selectedMonth = monthKeyFromIso(state.data?.scope?.endDate);

  // Mini stats
  if (serie.length > 0) {
    const conDatos = serie.filter(s => s.cantidad > 0);
    const orderedByCantidad = [...serie].sort((a, b) => a.cantidad - b.cantidad);
    const mejor = conDatos.length ? orderedByCantidad.find(s => s.cantidad > 0) : null;
    const peor = orderedByCantidad[orderedByCantidad.length - 1];
    const promedio = Math.round(serie.reduce((s, x) => s + x.cantidad, 0) / serie.length);
    setText("kTrendMejor", mejor && mejor.cantidad > 0 ? `${formatMonthShort(mejor.mes)} · ${mejor.cantidad}` : "—");
    setText("kTrendPeor", peor && peor.cantidad > 0 ? `${formatMonthShort(peor.mes)} · ${peor.cantidad}` : "—");
    setText("kTrendProm", `${promedio.toLocaleString("es-CL")} / mes`);
  } else {
    setText("kTrendMejor", "—"); setText("kTrendPeor", "—"); setText("kTrendProm", "—");
  }

  destroyChart("chartErrTendencia");
  const labels = serie.map(s => formatMonthShort(s.mes));
  const cantidadData = serie.map(s => s.cantidad);
  const netoData = serie.map(s => s.valorNeto);
  const bgColors = serie.map(s => s.mes === selectedMonth
    ? "rgba(227,6,19,0.92)"
    : "rgba(227,6,19,0.32)");
  const borderColors = serie.map(s => s.mes === selectedMonth ? "rgba(184,0,15,1)" : "transparent");

  state.charts["chartErrTendencia"] = new Chart($("chartErrTendencia"), {
    data: {
      labels,
      datasets: [
        {
          type: "bar",
          label: "Errores",
          data: cantidadData,
          backgroundColor: bgColors,
          borderColor: borderColors,
          borderWidth: 2,
          borderRadius: 10,
          borderSkipped: false,
          barPercentage: 0.62,
          categoryPercentage: 0.68,
          yAxisID: "y",
          order: 2,
        },
        {
          type: "line",
          label: "$ Neto en riesgo",
          data: netoData,
          borderColor: "rgba(255,149,0,0.95)",
          backgroundColor: "rgba(255,149,0,0.12)",
          fill: false,
          tension: 0.34,
          pointBackgroundColor: "rgba(255,149,0,1)",
          pointBorderColor: "#fff",
          pointBorderWidth: 2,
          pointRadius: 4,
          pointHoverRadius: 7,
          yAxisID: "y1",
          order: 1,
        },
      ],
    },
    options: {
      ...chartDefaults({ legend: true }),
      interaction: { mode: "index", intersect: false },
      scales: {
        x: {
          border: { color: "rgba(29,29,31,0.12)" },
          grid: { display: false },
          ticks: { font: { size: 11, weight: "700" }, color: "rgba(29,29,31,0.72)" },
        },
        y: {
          position: "left",
          beginAtZero: true,
          border: { display: false },
          grid: { color: "rgba(29,29,31,0.06)", drawTicks: false },
          ticks: {
            font: { size: 11, weight: "600" },
            color: "rgba(29,29,31,0.6)",
            precision: 0,
          },
          title: { display: true, text: "Errores (cantidad)", color: "rgba(29,29,31,0.55)", font: { size: 11, weight: "700" } },
        },
        y1: {
          position: "right",
          beginAtZero: true,
          border: { display: false },
          grid: { display: false },
          ticks: {
            font: { size: 11, weight: "600" },
            color: "rgba(255,149,0,0.85)",
            callback: (v) => formatCompactCurrency(v),
          },
          title: { display: true, text: "$ Neto en riesgo", color: "rgba(255,149,0,0.85)", font: { size: 11, weight: "700" } },
        },
      },
      plugins: {
        ...chartDefaults({ legend: true }).plugins,
        tooltip: {
          ...chartDefaults({ legend: true }).plugins.tooltip,
          callbacks: {
            label: (ctx) => {
              if (ctx.dataset.yAxisID === "y1") return `$ Neto: ${formatCurrency(ctx.raw)}`;
              return `Errores: ${Number(ctx.raw || 0).toLocaleString("es-CL")}`;
            },
          },
        },
      },
    },
  });
}

function renderErroresTipoChart(e) {
  destroyChart("chartTipoError");
  const data = Array.isArray(e.porTipo) ? e.porTipo : [];
  state.charts["chartTipoError"] = new Chart($("chartTipoError"), {
    type: "doughnut",
    data: {
      labels: data.map(t => t.tipo),
      datasets: [{
        data: data.map(t => t.cantidad),
        backgroundColor: ERR_TIPO_COLORES.slice(0, data.length),
        hoverBackgroundColor: ERR_TIPO_COLORES.map(c => c.replace("0.85", "0.96")).slice(0, data.length),
        borderWidth: 0,
        hoverOffset: 10,
        spacing: 2,
      }],
    },
    options: donutDefaults({ legend: true, cutout: "62%" }),
  });
}

function renderErroresTurnoChart(e) {
  destroyChart("chartErrTurno");
  const turnos = Object.keys(e.porTurno || {});
  const tipos = [...new Set(Object.values(e.porTurno || {}).flatMap(t => Object.keys(t)))];
  const datasets = tipos.map((tipo, i) => ({
    label: tipo,
    data: turnos.map(t => e.porTurno[t]?.[tipo] || 0),
    backgroundColor: ERR_TIPO_COLORES[i] || "rgba(150,150,150,0.8)",
    hoverBackgroundColor: (ERR_TIPO_COLORES[i] || "rgba(120,120,120,0.9)").replace("0.85", "0.96"),
    borderRadius: 8,
    borderSkipped: false,
  }));
  state.charts["chartErrTurno"] = new Chart($("chartErrTurno"), {
    type: "bar",
    data: { labels: turnos, datasets },
    options: {
      ...chartDefaults({ legend: true }),
      scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true, ticks: { precision: 0 } } },
    },
  });
}

function renderErroresProductosChart(e) {
  destroyChart("chartErrProductos");
  const data = (Array.isArray(e.topProductos) ? e.topProductos : []).slice(0, 10);
  state.charts["chartErrProductos"] = new Chart($("chartErrProductos"), {
    type: "bar",
    data: {
      labels: data.map(p => p.producto.length > 38 ? p.producto.slice(0, 36) + "…" : p.producto),
      datasets: [{
        label: "Errores",
        data: data.map(p => p.cantidad),
        backgroundColor: data.map((_, i) => i === 0 ? "rgba(227,6,19,0.92)" : "rgba(227,6,19,0.48)"),
        hoverBackgroundColor: data.map((_, i) => i === 0 ? "rgba(184,0,15,1)" : "rgba(227,6,19,0.65)"),
        borderRadius: 8,
        borderSkipped: false,
      }],
    },
    options: {
      ...chartDefaults({ legend: false }),
      indexAxis: "y",
      plugins: {
        ...chartDefaults({ legend: false }).plugins,
        tooltip: {
          ...chartDefaults({ legend: false }).plugins.tooltip,
          callbacks: {
            label: (ctx) => {
              const row = data[ctx.dataIndex];
              return [
                `Errores: ${Number(row.cantidad || 0).toLocaleString("es-CL")}`,
                `$ Valor: ${formatCurrency(row.valor || 0)}`,
              ];
            },
          },
        },
      },
    },
  });
}

function renderErroresPickingChart(e) {
  destroyChart("chartErrPicking");
  const data = Array.isArray(e.porPicking) ? e.porPicking : [];
  state.charts["chartErrPicking"] = new Chart($("chartErrPicking"), {
    type: "bar",
    data: {
      labels: data.map(p => p.picking),
      datasets: [{
        label: "Errores",
        data: data.map(p => p.cantidad),
        backgroundColor: "rgba(90,120,255,0.78)",
        hoverBackgroundColor: "rgba(66,94,220,0.92)",
        borderRadius: 8,
        borderSkipped: false,
      }],
    },
    options: { ...chartDefaults({ legend: false }), indexAxis: "y" },
  });
}

function renderErroresPorDiaChart(e) {
  destroyChart("chartErrDia");
  const data = Array.isArray(e.porDia) ? e.porDia : [];
  state.charts["chartErrDia"] = new Chart($("chartErrDia"), {
    type: "line",
    data: {
      labels: data.map(d => formatDate(d.fecha)),
      datasets: [{
        label: "Errores",
        data: data.map(d => d.cantidad),
        borderColor: "rgba(227,6,19,0.92)",
        backgroundColor: "rgba(227,6,19,0.10)",
        fill: true,
        tension: 0.36,
        pointBackgroundColor: "rgba(227,6,19,1)",
        pointBorderColor: "#fff",
        pointBorderWidth: 2,
        pointRadius: 3,
        pointHoverRadius: 6,
      }],
    },
    options: chartDefaults({ legend: false }),
  });
}

function renderErroresHeatmap(e) {
  const canvas = $("heatmapErr");
  if (!canvas) return;
  const cells = Array.isArray(e.heatmapDowHora) ? e.heatmapDowHora : [];
  const diasOrden = [1, 2, 3, 4, 5, 6, 0]; // Lun..Dom (DOW: 0=Dom)
  const diasLabels = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
  const matrix = new Map();
  let maxV = 0;
  cells.forEach(c => {
    matrix.set(`${c.dow}|${c.hora}`, c.cantidad);
    if (c.cantidad > maxV) maxV = c.cantidad;
  });

  const draw = () => {
    const dpr = window.devicePixelRatio || 1;
    const wrap = canvas.parentElement;
    const cssW = wrap.clientWidth || 600;
    const cssH = Math.max(220, wrap.clientHeight || 240);
    canvas.width = Math.max(1, Math.floor(cssW * dpr));
    canvas.height = Math.max(1, Math.floor(cssH * dpr));
    canvas.style.width = cssW + "px";
    canvas.style.height = cssH + "px";
    const ctx = canvas.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.scale(dpr, dpr);

    if (cells.length === 0) {
      ctx.font = "600 12px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
      ctx.fillStyle = "rgba(29,29,31,0.4)";
      ctx.textAlign = "center";
      ctx.fillText("Sin errores en el período", cssW / 2, cssH / 2);
      return;
    }

    const padL = 56, padT = 22, padR = 12, padB = 12;
    const W = cssW - padL - padR;
    const H = cssH - padT - padB;
    const cols = 24;
    const rows = 7;
    const cw = W / cols;
    const rh = H / rows;
    const radius = Math.min(5, cw * 0.18, rh * 0.18);

    ctx.font = "600 10px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.fillStyle = "rgba(29,29,31,0.55)";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    for (let h = 0; h < 24; h += 3) {
      const x = padL + cw * (h + 0.5);
      ctx.fillText(`${String(h).padStart(2, "0")}h`, x, padT - 6);
    }

    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    diasOrden.forEach((dow, i) => {
      const y = padT + rh * (i + 0.5);
      ctx.fillStyle = "rgba(29,29,31,0.7)";
      ctx.font = "700 11px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
      ctx.fillText(diasLabels[i], padL - 10, y);
    });

    for (let i = 0; i < rows; i++) {
      const dow = diasOrden[i];
      for (let h = 0; h < cols; h++) {
        const v = matrix.get(`${dow}|${h}`) || 0;
        const x = padL + cw * h;
        const y = padT + rh * i;
        const inset = 2;
        const w = Math.max(1, cw - inset);
        const hh = Math.max(1, rh - inset);
        if (v === 0) {
          ctx.fillStyle = "rgba(29,29,31,0.045)";
        } else {
          const t = Math.max(0.2, Math.min(1, v / Math.max(1, maxV)));
          ctx.fillStyle = `rgba(227,6,19,${t.toFixed(3)})`;
        }
        const r2 = Math.min(radius, w / 2, hh / 2);
        ctx.beginPath();
        ctx.moveTo(x + r2, y);
        ctx.arcTo(x + w, y, x + w, y + hh, r2);
        ctx.arcTo(x + w, y + hh, x, y + hh, r2);
        ctx.arcTo(x, y + hh, x, y, r2);
        ctx.arcTo(x, y, x + w, y, r2);
        ctx.closePath();
        ctx.fill();

        if (v > 0 && maxV > 0 && v / maxV >= 0.55 && cw > 22 && rh > 18) {
          ctx.fillStyle = "rgba(255,255,255,0.92)";
          ctx.font = "700 10px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(v), x + w / 2, y + hh / 2);
        }
      }
    }
  };

  draw();
  if (state._heatmapErrResize) window.removeEventListener("resize", state._heatmapErrResize);
  state._heatmapErrResize = () => requestAnimationFrame(draw);
  window.addEventListener("resize", state._heatmapErrResize);
}

// ── Tab: Expedicionarios ─────────────────────────────────────────────────
function renderExpedicionarios(exp) {
  setKpi("kExpTotal", exp.length);
  const top = exp[0];
  if (top) {
    setKpi("kExpTop", top.nombre);
    $("kExpTopSub").textContent = `${top.erroresEncontrados} errores · ${formatCurrency(top.valorErrores)}`;
  }
  const avg = exp.length > 0
    ? (exp.reduce((s,e) => s + e.erroresEncontrados, 0) / exp.length).toFixed(1)
    : 0;
  setKpi("kExpPromedio", avg);

  // Horizontal bar: errores
  destroyChart("chartExpErrores");
  state.charts["chartExpErrores"] = new Chart($("chartExpErrores"), {
    type: "bar",
    data: {
      labels: exp.map(e => e.nombre),
      datasets: [{
        label: "Errores descubiertos",
        data: exp.map(e => e.erroresEncontrados),
        backgroundColor: exp.map((_, i) => i === 0 ? "rgba(227,6,19,0.9)" : "rgba(227,6,19,0.45)"),
        hoverBackgroundColor: exp.map((_, i) => i === 0 ? "rgba(184,0,15,0.95)" : "rgba(227,6,19,0.58)"),
        borderRadius: 8,
        borderSkipped: false,
      }],
    },
    options: { ...chartDefaults({ legend: false }), indexAxis: "y" },
  });

  // Horizontal bar: muestras
  destroyChart("chartExpMuestras");
  state.charts["chartExpMuestras"] = new Chart($("chartExpMuestras"), {
    type: "bar",
    data: {
      labels: exp.map(e => e.nombre),
      datasets: [{
        label: "Muestras realizadas",
        data: exp.map(e => e.muestras),
        backgroundColor: "rgba(90,120,255,0.62)",
        hoverBackgroundColor: "rgba(66,94,220,0.78)",
        borderRadius: 8,
        borderSkipped: false,
      }],
    },
    options: { ...chartDefaults({ legend: false }), indexAxis: "y" },
  });

  // Table
  const tbody = $("rExpTableBody");
  tbody.innerHTML = exp.map((e, i) => {
    const rowClass = i === 0 ? "r-rank-1" : i === 1 ? "r-rank-2" : i === 2 ? "r-rank-3" : "";
    const tasaClass = (e.tasaError||0) > 50 ? "r-badge-high" : "r-badge-low";
    return `<tr class="${rowClass}">
      <td>${i+1}</td>
      <td>${e.nombre}</td>
      <td>${e.muestras}</td>
      <td>${e.erroresEncontrados}</td>
      <td>${formatCurrency(e.valorErrores)}</td>
      <td class="${tasaClass}">${e.tasaError !== null ? e.tasaError+"%" : "—"}</td>
    </tr>`;
  }).join("");
}

// ── Chart helpers ────────────────────────────────────────────────────────
function destroyChart(id) {
  if (state.charts[id]) { state.charts[id].destroy(); delete state.charts[id]; }
}

function chartDefaults({ legend = false } = {}) {
  return {
    responsive: true,
    maintainAspectRatio: true,
    animation: { duration: 650, easing: "easeOutQuart" },
    interaction: { mode: "nearest", intersect: false },
    plugins: {
      legend: {
        display: legend,
        position: "bottom",
        labels: { font: { size: 11, weight: "600" }, color: "rgba(29,29,31,0.62)", boxWidth: 10, padding: 14, usePointStyle: true, pointStyle: "rectRounded" },
      },
      tooltip: {
        backgroundColor: "rgba(29,29,31,0.92)",
        titleFont: { size: 12, weight: "700" },
        bodyFont:  { size: 11 },
        padding: 10, cornerRadius: 8,
        displayColors: true,
      },
    },
    scales: {
      x: {
        border: { color: "rgba(29,29,31,0.12)" },
        grid: { color: "rgba(29,29,31,0.045)", drawTicks: false },
        ticks: { font: { size: 11, weight: "500" }, color: "rgba(29,29,31,0.62)", padding: 8 },
      },
      y: {
        border: { color: "rgba(29,29,31,0.12)" },
        grid: { color: "rgba(29,29,31,0.045)", drawTicks: false },
        ticks: { font: { size: 11, weight: "500" }, color: "rgba(29,29,31,0.58)", padding: 8 },
        beginAtZero: true,
      },
    },
  };
}

function revisionTurnoChartOptions() {
  const defaults = chartDefaults({ legend: false });
  return {
    ...defaults,
    maintainAspectRatio: true,
    layout: { padding: { top: 24, right: 8, bottom: 4, left: 4 } },
    plugins: {
      ...defaults.plugins,
      barValueLabels: { enabled: true },
      tooltip: {
        enabled: true,
        displayColors: false,
        backgroundColor: "rgba(255,255,255,0.96)",
        titleColor: "rgba(29,29,31,0.9)",
        bodyColor: "rgba(29,29,31,0.72)",
        borderColor: "rgba(20,24,35,0.08)",
        borderWidth: 1,
        titleFont: { size: 12, weight: "800" },
        bodyFont: { size: 12, weight: "650" },
        padding: 12,
        cornerRadius: 12,
        callbacks: {
          title: (items) => `Turno ${items?.[0]?.label || ""}`,
          label: (item) => `${Number(item.raw || 0).toLocaleString("es-CL")} revisiones`,
        },
      },
    },
    scales: {
      x: {
        border: { display: false },
        grid: { display: false },
        ticks: {
          color: "rgba(29,29,31,0.72)",
          font: { size: 12, weight: "800" },
          padding: 10,
        },
      },
      y: {
        beginAtZero: true,
        border: { display: false },
        grid: { color: "rgba(29,29,31,0.055)", drawTicks: false },
        ticks: {
          precision: 0,
          color: "rgba(29,29,31,0.44)",
          font: { size: 11, weight: "650" },
          padding: 8,
        },
      },
    },
  };
}

function donutDefaults({ legend = true, cutout = "70%" } = {}) {
  return {
    responsive: true,
    maintainAspectRatio: true,
    cutout,
    animation: { animateRotate: true, animateScale: true, duration: 700, easing: "easeOutQuart" },
    interaction: { mode: "nearest", intersect: true },
    plugins: {
      legend: {
        display: legend,
        position: "bottom",
        labels: {
          font: { size: 11, weight: "650" },
          color: "rgba(29,29,31,0.62)",
          boxWidth: 10,
          padding: 14,
          usePointStyle: true,
          pointStyle: "rectRounded",
        },
      },
      tooltip: {
        backgroundColor: "rgba(29,29,31,0.92)",
        titleFont: { size: 12, weight: "700" },
        bodyFont: { size: 11 },
        padding: 10,
        cornerRadius: 8,
      },
    },
  };
}

// ── Init ─────────────────────────────────────────────────────────────────
function hideOverlay() {
  startupOverlay.classList.add("r-hidden");
  setTimeout(() => { startupOverlay.hidden = true; }, 380);
}

function showBlocked(title, msg) {
  blockedTitle.textContent = title;
  blockedMsg.textContent   = msg;
  blockedSection.hidden    = false;
  hideOverlay();
}

async function init() {
  startupLabel.textContent = "Verificando sesión…";

  const saved = window.MUESTRAS_SESSION?.loadSession?.();
  if (!saved?.token) { window.location.replace("/login"); return; }

  state.authToken = saved.token;

  let mePayload;
  try {
    startupLabel.textContent = "Cargando datos de sesión…";
    const res = await fetch("/api/auth/me", {
      headers: { Authorization: `Bearer ${saved.token}` },
    });
    mePayload = await res.json();
    if (!res.ok) throw new Error(mePayload?.error || "Sin sesión");
  } catch {
    window.location.replace("/login");
    return;
  }

  const freshToken = mePayload?.token || saved.token;
  const normalized = window.MUESTRAS_SESSION?.normalizeSession?.(mePayload.session || {}) || mePayload.session;
  state.authToken = freshToken;
  window.MUESTRAS_SESSION?.saveSession?.({ token: freshToken, session: normalized });
  state.session = normalized;

  const role = String(state.session?.rol || "").toLowerCase();
  const isAdmin = state.session?.isAdmin === true || role === "admin";
  if (!isAdmin && !REPORTES_ROLES.has(role)) {
    showBlocked("Sin acceso", "Esta sección está disponible para jefatura y administración.");
    return;
  }

  state.sucursal = String(state.session?.sucursal || "").toUpperCase();

  // Admin global: cargar selector de sucursales
  if (isAdmin) {
    try {
      const res = await fetch("/api/sucursales", {
        headers: { Authorization: `Bearer ${state.authToken}` },
      });
      const data = await res.json();
      const sucursales = Array.isArray(data?.sucursales) ? data.sucursales : [];
      sucursales.forEach(s => {
        const opt = document.createElement("option");
        opt.value = String(s.codigo || "").toUpperCase();
        opt.textContent = s.nombre || s.codigo;
        sucursalSelect.appendChild(opt);
      });
      if (sucursales.length > 0) {
        sucursalSelect.value = sucursales[0].codigo.toUpperCase();
        state.sucursal = sucursalSelect.value;
      }
    } catch { /* usa sucursal vacía */ }
    sucursalWrap.hidden = false;
    sucursalSelect.addEventListener("change", () => {
      state.sucursal = sucursalSelect.value;
      if (state.sucursal && state.startDate) loadData();
    });
  }

  if (userBadge) {
    userBadge.textContent = state.session.nombre || state.session.username || "";
    userBadge.hidden = false;
  }

  const today = toIso(new Date());
  const currentMonth = monthKeyFromIso(today);
  const currentMonthDates = monthRangeToDates(currentMonth, currentMonth);
  state.startDate = currentMonthDates.startDate;
  state.endDate   = currentMonthDates.endDate;
  calSelStart = currentMonth; calSelEnd = currentMonth;
  calRangeLabel.textContent = formatMonth(currentMonth);
  calApply.disabled = false;
  updateDateLabel();

  mainSection.hidden = false;
  hideOverlay();
  loadData();
}

init();
