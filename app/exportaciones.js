/* Exportar base de muestras */

const EXPORT_ROLES = new Set(["admin", "jefe", "jefe_sucursal"]);
const MONTH_NAMES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const MONTH_NAMES_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

const state = {
  authToken: "",
  session: null,
  sucursal: "",
  sucursales: [],
  startDate: "",
  endDate: "",
  availableRange: null,
  selectedCounts: null,
  allDatesSelected: false,
  isBusy: false,
};

const $ = (id) => document.getElementById(id);

const startupOverlay = $("xStartupOverlay");
const startupLabel = $("xStartupLabel");
const userBadge = $("xUserBadge");
const blockedSection = $("xBlocked");
const blockedTitle = $("xBlockedTitle");
const blockedMsg = $("xBlockedMsg");
const mainSection = $("xMain");
const backLink = $("xBackLink");
const sucursalWrap = $("xSucursalWrap");
const sucursalSelect = $("xSucursalSelect");
const dateDisplay = $("xDateDisplay");
const dateLabel = $("xDateLabel");
const calDropdown = $("xCalendarDropdown");
const calPrev = $("xCalPrev");
const calNext = $("xCalNext");
const calLabel = $("xCalLabel");
const calDays = $("xCalDays");
const calRangeLabel = $("xCalRangeLabel");
const calApply = $("xCalApply");
const selectAllButton = $("xSelectAllButton");
const allDatesLabel = $("xAllDatesLabel");
const selectAllTitle = selectAllButton?.querySelector("strong");
const exportButton = $("xExportButton");
const controlsCount = $("xControlsCount");
const loadsCount = $("xLoadsCount");
const errorsCount = $("xErrorsCount");
const selectionSummary = $("xSelectionSummary");
const selectionDetail = $("xSelectionDetail");
const statusPanel = $("xStatusPanel");
const statusTitle = $("xStatusTitle");
const statusBody = $("xStatusBody");
const statusSpinner = $("xStatusSpinner");

let calViewDate = new Date();
let calSelStart = null;
let calSelEnd = null;
let calHover = null;
let calStep = 0;
let calPresetLabel = "";
let currentCalendarTween = null;

function cleanString(value) {
  return String(value || "").trim();
}

function canAnimate() {
  return Boolean(window.gsap) && !window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
}

function toIso(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function parseIso(iso) {
  const [year, month, day] = cleanString(iso).split("-").map(Number);
  return new Date(year, month - 1, day);
}

function toMonthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function monthKeyFromIso(iso) {
  const value = cleanString(iso);
  return /^\d{4}-\d{2}/.test(value) ? value.slice(0, 7) : "";
}

function parseMonthKey(monthKey) {
  const [year, month] = cleanString(monthKey).split("-").map(Number);
  return new Date(year, month - 1, 1);
}

function addMonths(monthKey, amount) {
  const date = parseMonthKey(monthKey);
  date.setMonth(date.getMonth() + amount);
  return toMonthKey(date);
}

function getMonthStartIso(monthKey) {
  const date = parseMonthKey(monthKey);
  return toIso(new Date(date.getFullYear(), date.getMonth(), 1));
}

function getMonthEndIso(monthKey) {
  const date = parseMonthKey(monthKey);
  const today = new Date();
  if (monthKey === toMonthKey(today)) return toIso(today);
  return toIso(new Date(date.getFullYear(), date.getMonth() + 1, 0));
}

function getCalendarFocusDate(fallbackIso = "") {
  const today = toIso(new Date());
  if (
    state.availableRange?.minDate
    && state.availableRange?.maxDate
    && today >= state.availableRange.minDate
    && today <= state.availableRange.maxDate
  ) {
    return parseIso(today);
  }
  return fallbackIso ? parseIso(fallbackIso) : new Date();
}

function formatDate(iso) {
  if (!iso) return "";
  const [year, month, day] = iso.split("-").map(Number);
  return `${day} ${MONTH_NAMES_SHORT[month - 1]} ${year}`;
}

function getOrderedMonthRange(startMonth, endMonth) {
  if (!startMonth) return { start: "", end: "" };
  const fallbackEnd = endMonth || startMonth;
  return startMonth <= fallbackEnd
    ? { start: startMonth, end: fallbackEnd }
    : { start: fallbackEnd, end: startMonth };
}

function formatMonth(monthKey) {
  if (!/^\d{4}-\d{2}$/.test(cleanString(monthKey))) return "";
  const [year, month] = monthKey.split("-").map(Number);
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

function formatMonthRange(startMonth, endMonth) {
  if (!startMonth || !endMonth) return "";
  return startMonth === endMonth ? formatMonth(startMonth) : `${formatMonth(startMonth)} → ${formatMonth(endMonth)}`;
}

function monthRangeToDates(startMonth, endMonth) {
  const { start, end } = getOrderedMonthRange(startMonth, endMonth);
  if (!start || !end) return { startDate: "", endDate: "" };
  return {
    startDate: getMonthStartIso(start),
    endDate: getMonthEndIso(end),
  };
}

function isMonthInAvailableRange(monthKey) {
  if (!state.availableRange?.minDate || !state.availableRange?.maxDate) return true;
  const minMonth = monthKeyFromIso(state.availableRange.minDate);
  const maxMonth = monthKeyFromIso(state.availableRange.maxDate);
  return monthKey >= minMonth && monthKey <= maxMonth;
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString("es-CL");
}

function isIsoDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(cleanString(value));
}

function setStatus(type, title, body, { busy = false } = {}) {
  statusPanel.classList.toggle("x-success", type === "success");
  statusPanel.classList.toggle("x-danger", type === "danger");
  statusTitle.textContent = title;
  statusBody.textContent = body;
  statusSpinner.hidden = !busy;

  if (canAnimate()) {
    window.gsap.fromTo(statusPanel, {
      autoAlpha: 0.72,
      y: 8,
      scale: 0.99,
    }, {
      autoAlpha: 1,
      y: 0,
      scale: 1,
      duration: 0.28,
      ease: "power3.out",
      clearProps: "all",
    });
  }
}

function setBusy(isBusy, label = "Generando...") {
  state.isBusy = isBusy;
  exportButton.disabled = isBusy || !state.startDate || !state.endDate || !state.selectedCounts?.controles;
  updateSelectAllControl();
  exportButton.querySelector("span").textContent = isBusy ? label : "Generar Excel";
}

function hideOverlay() {
  if (!startupOverlay) return;
  if (canAnimate()) {
    window.gsap.to(startupOverlay, {
      autoAlpha: 0,
      y: -8,
      duration: 0.28,
      ease: "power2.inOut",
      onComplete: () => {
        startupOverlay.hidden = true;
      },
    });
    return;
  }
  startupOverlay.hidden = true;
}

function runEntranceAnimation() {
  if (!canAnimate()) return;
  const targets = [
    document.querySelector(".x-header"),
    document.querySelector(".x-hero-panel"),
    document.querySelector(".x-controls-panel"),
    ...document.querySelectorAll(".x-stat-card"),
    document.querySelector(".x-status-panel"),
  ].filter(Boolean);

  window.gsap.fromTo(targets, {
    autoAlpha: 0,
    y: 18,
    scale: 0.985,
  }, {
    autoAlpha: 1,
    y: 0,
    scale: 1,
    duration: 0.46,
    stagger: 0.055,
    ease: "power3.out",
    clearProps: "all",
  });
}

function showBlocked(title, message) {
  blockedTitle.textContent = title;
  blockedMsg.textContent = message;
  blockedSection.hidden = false;
  hideOverlay();

  if (canAnimate()) {
    window.gsap.fromTo(blockedSection.querySelector(".x-blocked-inner"), {
      autoAlpha: 0,
      y: 18,
      scale: 0.98,
    }, {
      autoAlpha: 1,
      y: 0,
      scale: 1,
      duration: 0.4,
      ease: "power3.out",
      clearProps: "all",
    });
  }
}

function redirectToLogin() {
  window.location.replace("/login");
}

async function requestApi(path, options = {}) {
  const response = await fetch(path, {
    headers: {
      "Content-Type": "application/json",
      ...(state.authToken ? { Authorization: `Bearer ${state.authToken}` } : {}),
      "x-app-role": state.session?.rol || "",
      "x-app-sucursal": state.sucursal || "",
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
    throw new Error(payload?.detail || payload?.error || "No se pudo completar la solicitud");
  }

  return payload;
}

function buildExportParams({ metaOnly = false, allDates = false } = {}) {
  const params = new URLSearchParams();
  params.set("exportacion", "muestras");
  if (state.sucursal) params.set("sucursal", state.sucursal);
  if (metaOnly) params.set("metaOnly", "1");
  if (allDates) {
    params.set("allDates", "1");
  } else {
    params.set("startDate", state.startDate);
    params.set("endDate", state.endDate);
  }
  return params;
}

async function refreshAvailableRange({ keepDates = true } = {}) {
  setStatus("info", "Buscando fechas con datos", "Revisando la base de muestras para preparar el selector.", { busy: true });
  const payload = await requestApi(`/api/reportes?${buildExportParams({ metaOnly: true })}`);
  state.availableRange = payload.availableRange || null;

  if (!state.availableRange?.minDate) {
    state.startDate = "";
    state.endDate = "";
    state.allDatesSelected = false;
    state.selectedCounts = { controles: 0, cargas: 0, errores: 0 };
    updateDateLabel();
    updateSummary();
    setStatus("danger", "Sin datos para exportar", "No hay controles de muestras registrados para esta selección.");
    return;
  }

  if (!keepDates || !state.startDate || !state.endDate) {
    const today = toIso(new Date());
    const focusIso = today >= state.availableRange.minDate && today <= state.availableRange.maxDate
      ? today
      : state.availableRange.maxDate;
    const focusMonth = monthKeyFromIso(focusIso);
    const dates = monthRangeToDates(focusMonth, focusMonth);
    state.startDate = dates.startDate;
    state.endDate = dates.endDate;
    calSelStart = focusMonth;
    calSelEnd = focusMonth;
    calViewDate = parseMonthKey(focusMonth);
  }

  updateDateLabel();
  await refreshSelectedCounts();
}

async function refreshSelectedCounts() {
  if (!state.startDate || !state.endDate) {
    updateSummary();
    return;
  }

  const payload = await requestApi(`/api/reportes?${buildExportParams({ metaOnly: true })}`);
  const counts = payload.selectedRange?.counts || { controles: 0, cargas: 0, errores: 0 };
  state.selectedCounts = counts;
  updateSummary();

  if (counts.controles > 0) {
    const scope = state.sucursal ? state.sucursal : "todas las sucursales";
    setStatus(
      "success",
      "Período listo",
      `${formatNumber(counts.controles)} controles preparados para ${scope}.`
    );
  } else {
    setStatus(
      "danger",
      "Sin controles en el período",
      "Cambia las fechas o usa seleccionar todo para tomar el rango completo con datos."
    );
  }
}

function updateSummary() {
  const counts = state.selectedCounts || { controles: 0, cargas: 0, errores: 0 };
  controlsCount.textContent = formatNumber(counts.controles);
  loadsCount.textContent = formatNumber(counts.cargas);
  errorsCount.textContent = formatNumber(counts.errores);

  if (state.startDate && state.endDate) {
    const scopeLabel = state.sucursal ? state.sucursal : "Todas";
    const monthLabel = formatMonthRange(monthKeyFromIso(state.startDate), monthKeyFromIso(state.endDate));
    selectionSummary.textContent = hasFullDateRangeApplied() ? "Rango completo" : "Período seleccionado";
    if (selectionDetail) {
      selectionDetail.textContent = `${monthLabel} · ${scopeLabel} · KPIs + 3 hojas + diccionario`;
    }
  } else {
    selectionSummary.textContent = "Archivo pendiente";
    if (selectionDetail) {
      selectionDetail.textContent = "Selecciona uno o más meses para generar el Excel.";
    }
  }

  exportButton.disabled = state.isBusy || !state.startDate || !state.endDate || counts.controles <= 0;

  if (canAnimate()) {
    window.gsap.fromTo(".x-stat-card strong", {
      autoAlpha: 0.72,
      y: 6,
    }, {
      autoAlpha: 1,
      y: 0,
      duration: 0.22,
      stagger: 0.025,
      ease: "power2.out",
      clearProps: "all",
    });
  }
}

function updateDateLabel() {
  const startMonth = monthKeyFromIso(state.startDate);
  const endMonth = monthKeyFromIso(state.endDate);
  dateLabel.textContent = startMonth && endMonth
    ? formatMonthRange(startMonth, endMonth)
    : "Seleccionar mes";
  calSelStart = startMonth || null;
  calSelEnd = endMonth || null;
  updateCalendarFeedback();
  updateSelectAllControl();
}

function updateCalendarFeedback() {
  calRangeLabel.classList.remove("x-range-ready", "x-range-pending");

  if (!calSelStart) {
    calRangeLabel.textContent = "Elige un mes de inicio";
    calApply.textContent = "Aplicar";
    calApply.disabled = true;
    return;
  }

  const tentativeEnd = calStep === 1 ? (calHover || calSelEnd || calSelStart) : (calSelEnd || calSelStart);
  const { start, end } = getOrderedMonthRange(calSelStart, tentativeEnd);
  const sameMonth = start === end;
  const presetAsRange = calPresetLabel === "Últimos 3 meses" || calPresetLabel === "Año actual";

  calApply.disabled = false;
  calApply.textContent = sameMonth && !presetAsRange ? "Aplicar mes" : "Aplicar meses";

  if (calStep === 1 && sameMonth) {
    calRangeLabel.textContent = `Inicio: ${formatMonth(start)}. Elige mes final o aplica solo ese mes.`;
    calRangeLabel.classList.add("x-range-pending");
  } else if (calStep === 1) {
    calRangeLabel.textContent = `Meses a aplicar: ${formatMonthRange(start, end)}`;
    calRangeLabel.classList.add("x-range-pending");
  } else if (calPresetLabel) {
    const suffix = sameMonth ? formatMonth(start) : formatMonthRange(start, end);
    calRangeLabel.textContent = `${calPresetLabel} ${presetAsRange ? "listos" : "listo"}: ${suffix}`;
    calRangeLabel.classList.add("x-range-ready");
  } else {
    calRangeLabel.textContent = sameMonth
      ? `Mes listo: ${formatMonth(start)}`
      : `Meses listos: ${formatMonthRange(start, end)}`;
    calRangeLabel.classList.add("x-range-ready");
  }
}

function hasFullDateRangeApplied() {
  return Boolean(
    state.availableRange?.minDate
    && state.availableRange?.maxDate
    && state.startDate === state.availableRange.minDate
    && state.endDate === state.availableRange.maxDate
  );
}

function updateSelectAllControl() {
  const hasRange = Boolean(state.availableRange?.minDate && state.availableRange?.maxDate);
  const fullRangeApplied = hasFullDateRangeApplied();
  selectAllButton.disabled = state.isBusy || !hasRange;
  selectAllButton.classList.toggle("x-selected", fullRangeApplied);
  selectAllButton.setAttribute("aria-pressed", fullRangeApplied ? "true" : "false");

  if (selectAllTitle) {
    selectAllTitle.textContent = fullRangeApplied ? "Desmarcar todo" : "Seleccionar todo";
  }

  if (!hasRange) {
    allDatesLabel.textContent = "Sin fechas con datos";
  } else if (fullRangeApplied) {
    allDatesLabel.textContent = "Rango completo aplicado";
  } else {
    allDatesLabel.textContent = `${formatDate(state.availableRange.minDate)} → ${formatDate(state.availableRange.maxDate)}`;
  }
}

function renderCalendar() {
  const year = calViewDate.getFullYear();
  calLabel.textContent = String(year);
  calDays.innerHTML = "";

  const currentMonth = toMonthKey(new Date());
  for (let month = 0; month < 12; month += 1) {
    const monthKey = `${year}-${String(month + 1).padStart(2, "0")}`;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "x-cal-day x-month-button";
    button.textContent = MONTH_NAMES[month].slice(0, 3);
    button.dataset.month = monthKey;
    button.setAttribute("aria-label", monthKey === currentMonth ? `Mes actual, ${formatMonth(monthKey)}` : formatMonth(monthKey));

    if (!isMonthInAvailableRange(monthKey)) {
      button.disabled = true;
      button.classList.add("x-cal-day-disabled");
    }

    if (monthKey === currentMonth) {
      button.classList.add("x-cal-day-today");
      button.title = "Mes actual";
    }

    const start = calSelStart;
    const end = calStep === 1 ? (calHover || calSelEnd) : calSelEnd;
    if (start && end) {
      const lo = start <= end ? start : end;
      const hi = start <= end ? end : start;
      if (monthKey > lo && monthKey < hi) button.classList.add("x-cal-day-in-range");
      if (monthKey === lo) button.classList.add("x-cal-day-start");
      if (monthKey === hi) button.classList.add("x-cal-day-end");
    } else if (start && monthKey === start) {
      button.classList.add("x-cal-day-start");
    }

    button.addEventListener("click", onDayClick);
    button.addEventListener("mouseenter", onDayHover);
    calDays.appendChild(button);
  }
}

function updateRangeClasses() {
  const start = calSelStart;
  const end = calStep === 1 ? (calHover || calSelEnd) : calSelEnd;
  calDays.querySelectorAll(".x-cal-day[data-month]").forEach((button) => {
    const monthKey = button.dataset.month;
    button.classList.remove("x-cal-day-in-range", "x-cal-day-start", "x-cal-day-end");
    if (start && end) {
      const lo = start <= end ? start : end;
      const hi = start <= end ? end : start;
      if (monthKey > lo && monthKey < hi) button.classList.add("x-cal-day-in-range");
      if (monthKey === lo) button.classList.add("x-cal-day-start");
      if (monthKey === hi) button.classList.add("x-cal-day-end");
    } else if (start && monthKey === start) {
      button.classList.add("x-cal-day-start");
    }
  });
}

function onDayClick(event) {
  event.preventDefault();
  event.stopPropagation();
  if (event.currentTarget.disabled) return;
  const monthKey = event.currentTarget.dataset.month;
  state.allDatesSelected = false;
  calPresetLabel = "";
  updateSelectAllControl();

  if (calStep === 0) {
    calSelStart = monthKey;
    calSelEnd = monthKey;
    calHover = monthKey;
    calStep = 1;
  } else {
    if (monthKey < calSelStart) {
      calSelEnd = calSelStart;
      calSelStart = monthKey;
    } else {
      calSelEnd = monthKey;
    }
    calHover = null;
    calStep = 0;
  }
  renderCalendar();
  updateCalendarFeedback();
}

function onDayHover(event) {
  if (calStep !== 1) return;
  if (event.currentTarget.disabled) return;
  calHover = event.currentTarget.dataset.month;
  updateRangeClasses();
  updateCalendarFeedback();
}

function openCalendar() {
  renderCalendar();
  updateCalendarFeedback();
  calDropdown.hidden = false;
  dateDisplay.classList.add("x-open");
  dateDisplay.setAttribute("aria-expanded", "true");

  if (canAnimate()) {
    currentCalendarTween?.kill();
    window.gsap.set(calDropdown, { autoAlpha: 0, y: -10, scale: 0.98 });
    currentCalendarTween = window.gsap.to(calDropdown, {
      autoAlpha: 1,
      y: 0,
      scale: 1,
      duration: 0.2,
      ease: "power3.out",
      clearProps: "transform,visibility",
    });
  }
}

function closeCalendar() {
  dateDisplay.classList.remove("x-open");
  dateDisplay.setAttribute("aria-expanded", "false");

  if (canAnimate() && !calDropdown.hidden) {
    currentCalendarTween?.kill();
    currentCalendarTween = window.gsap.to(calDropdown, {
      autoAlpha: 0,
      y: -8,
      scale: 0.98,
      duration: 0.16,
      ease: "power2.in",
      onComplete: () => {
        calDropdown.hidden = true;
        window.gsap.set(calDropdown, { clearProps: "all" });
      },
    });
    return;
  }

  calDropdown.hidden = true;
}

function applyPreset(preset) {
  const currentMonth = toMonthKey(new Date());
  let start = currentMonth;
  let end = currentMonth;
  calPresetLabel = "Mes actual";

  if (preset === "previous") {
    start = addMonths(currentMonth, -1);
    end = start;
    calPresetLabel = "Mes anterior";
  } else if (preset === "last3") {
    start = addMonths(currentMonth, -2);
    calPresetLabel = "Últimos 3 meses";
  } else if (preset === "year") {
    start = `${new Date().getFullYear()}-01`;
    calPresetLabel = "Año actual";
  }

  const minMonth = monthKeyFromIso(state.availableRange?.minDate);
  const maxMonth = monthKeyFromIso(state.availableRange?.maxDate);
  if (minMonth && maxMonth) {
    if (end < minMonth || start > maxMonth) {
      start = maxMonth;
      end = maxMonth;
    } else {
      if (start < minMonth) start = minMonth;
      if (end > maxMonth) end = maxMonth;
    }
  }

  calSelStart = start;
  calSelEnd = end;
  calHover = null;
  calStep = 0;
  calViewDate = parseMonthKey(end);
  renderCalendar();
  updateCalendarFeedback();
}

async function applyCalendarRange() {
  if (!calSelStart) return;
  const end = calSelEnd || calSelStart;
  const dates = monthRangeToDates(calSelStart, end);
  state.startDate = dates.startDate;
  state.endDate = dates.endDate;
  state.allDatesSelected = false;
  updateDateLabel();
  closeCalendar();
  await refreshSelectedCounts();
}

async function selectAllDates() {
  if (!state.availableRange?.minDate || state.isBusy) return;
  state.startDate = state.availableRange.minDate;
  state.endDate = state.availableRange.maxDate;
  state.allDatesSelected = true;
  calSelStart = monthKeyFromIso(state.startDate);
  calSelEnd = monthKeyFromIso(state.endDate);
  calHover = null;
  calStep = 0;
  calPresetLabel = "";
  calViewDate = getCalendarFocusDate(state.startDate);
  updateDateLabel();
  renderCalendar();

  if (canAnimate()) {
    window.gsap.fromTo(selectAllButton, {
      scale: 0.985,
    }, {
      scale: 1,
      duration: 0.34,
      ease: "back.out(2)",
      clearProps: "all",
    });
  }

  await refreshSelectedCounts();
}

function clearAllDatesSelection() {
  if (state.isBusy) return;
  state.startDate = "";
  state.endDate = "";
  state.allDatesSelected = false;
  state.selectedCounts = { controles: 0, cargas: 0, errores: 0 };
  calSelStart = null;
  calSelEnd = null;
  calHover = null;
  calStep = 0;
  calPresetLabel = "";
  calViewDate = getCalendarFocusDate();
  updateCalendarFeedback();
  updateDateLabel();
  updateSummary();
  renderCalendar();
  setStatus("info", "Selección limpia", "Elige un mes o vuelve a seleccionar todo.");

  if (canAnimate()) {
    window.gsap.fromTo(selectAllButton, {
      scale: 0.985,
    }, {
      scale: 1,
      duration: 0.26,
      ease: "power2.out",
      clearProps: "all",
    });
  }
}

function createWorksheet(sheet) {
  if (Array.isArray(sheet.sections)) {
    return createSectionWorksheet(sheet);
  }

  const headers = sheet.headers || [];
  const rows = Array.isArray(sheet.rows) ? sheet.rows : [];
  const matrix = [
    headers,
    ...rows.map((row) => headers.map((header) => row?.[header] ?? "")),
  ];
  const worksheet = window.XLSX.utils.aoa_to_sheet(matrix);
  worksheet["!cols"] = headers.map((header, index) => {
    const maxContent = rows.reduce((max, row) => {
      const value = cleanString(row?.[header]);
      return Math.max(max, value.length);
    }, header.length);
    return { wch: Math.min(Math.max(maxContent + 2, index === 0 ? 16 : 12), 42) };
  });
  if (headers.length > 0) {
    worksheet["!autofilter"] = {
      ref: window.XLSX.utils.encode_range({
        s: { r: 0, c: 0 },
        e: { r: Math.max(matrix.length - 1, 0), c: headers.length - 1 },
      }),
    };
  }
  return worksheet;
}

function createSectionWorksheet(sheet) {
  const sections = Array.isArray(sheet.sections) ? sheet.sections : [];
  const matrix = [];
  const merges = [];

  sections.forEach((section, sectionIndex) => {
    const headers = Array.isArray(section.headers) ? section.headers : [];
    const rows = Array.isArray(section.rows) ? section.rows : [];
    if (sectionIndex > 0) matrix.push([]);

    const titleRow = matrix.length;
    matrix.push([section.title || `Tabla ${sectionIndex + 1}`]);
    if (headers.length > 1) {
      merges.push({
        s: { r: titleRow, c: 0 },
        e: { r: titleRow, c: headers.length - 1 },
      });
    }

    matrix.push(headers);
    rows.forEach((row) => {
      matrix.push(headers.map((header) => row?.[header] ?? ""));
    });
  });

  const worksheet = window.XLSX.utils.aoa_to_sheet(matrix);
  if (merges.length > 0) worksheet["!merges"] = merges;

  const maxColumns = matrix.reduce((max, row) => Math.max(max, row.length), 0);
  worksheet["!cols"] = Array.from({ length: maxColumns }, (_, index) => {
    const maxContent = matrix.reduce((max, row) => {
      const value = cleanString(row[index]);
      return Math.max(max, value.length);
    }, index === 0 ? 18 : 12);
    return { wch: Math.min(Math.max(maxContent + 2, index === 0 ? 20 : 12), 46) };
  });

  return worksheet;
}

function safeSheetName(name) {
  return cleanString(name).slice(0, 31) || "Hoja";
}

function buildFileName(payload) {
  const scope = cleanString(payload?.scope?.sucursalCodigo) || "todas";
  const start = payload?.selectedRange?.startDate || state.startDate;
  const end = payload?.selectedRange?.endDate || state.endDate;
  return `base_muestras_${scope.toLowerCase()}_${start}_${end}.xlsx`;
}

async function exportWorkbook() {
  if (state.isBusy || !state.startDate || !state.endDate) return;
  if (!window.XLSX) {
    setStatus("danger", "Excel no disponible", "No se pudo cargar la librería local para generar el archivo.");
    return;
  }

  setBusy(true, "Preparando...");
  setStatus("info", "Preparando Excel", "Leyendo controles, cargas, errores y KPIs desde la base.", { busy: true });

  try {
    const params = buildExportParams({ allDates: state.allDatesSelected });
    const payload = await requestApi(`/api/reportes?${params}`);
    if (!payload.hasData) {
      setStatus("danger", "No hay datos para exportar", "El período seleccionado no tiene controles de muestras.");
      return;
    }

    const workbook = window.XLSX.utils.book_new();
    (payload.sheets || []).forEach((sheet) => {
      window.XLSX.utils.book_append_sheet(workbook, createWorksheet(sheet), safeSheetName(sheet.name));
    });

    window.XLSX.writeFile(workbook, buildFileName(payload));
    const counts = payload.selectedRange?.counts || state.selectedCounts || {};
    setStatus(
      "success",
      "Excel generado",
      `${formatNumber(counts.controles)} controles, ${formatNumber(counts.cargas)} cargas y ${formatNumber(counts.errores)} errores exportados.`
    );

    if (canAnimate()) {
      window.gsap.fromTo(exportButton, {
        scale: 0.96,
      }, {
        scale: 1,
        duration: 0.42,
        ease: "elastic.out(1, 0.45)",
        clearProps: "all",
      });
    }
  } catch (error) {
    setStatus("danger", "No se pudo generar", error.message || "Intenta nuevamente con otro período.");
  } finally {
    setBusy(false);
  }
}

async function loadSucursales() {
  const payload = await requestApi("/api/sucursales");
  state.sucursales = Array.isArray(payload.sucursales) ? payload.sucursales : [];
  const isAdmin = state.session?.isAdmin === true || cleanString(state.session?.rol).toLowerCase() === "admin";
  sucursalSelect.innerHTML = isAdmin ? `<option value="">Todas las sucursales</option>` : "";
  state.sucursales.forEach((sucursal) => {
    const option = document.createElement("option");
    option.value = cleanString(sucursal.codigo).toUpperCase();
    option.textContent = sucursal.nombre || sucursal.codigo;
    sucursalSelect.appendChild(option);
  });

  if (!isAdmin) {
    state.sucursal = cleanString(state.sucursales[0]?.codigo || state.session?.sucursal).toUpperCase();
    sucursalSelect.value = state.sucursal;
    sucursalSelect.disabled = true;
  } else {
    sucursalSelect.disabled = false;
  }

  sucursalWrap.hidden = false;
}

function setupEvents() {
  dateDisplay.addEventListener("click", (event) => {
    event.stopPropagation();
    if (calDropdown.hidden) openCalendar();
    else closeCalendar();
  });

  calDropdown.addEventListener("click", (event) => {
    event.stopPropagation();
  });

  document.addEventListener("click", (event) => {
    if (!calDropdown.hidden && !event.target.closest("#xDatepickerWrap")) {
      closeCalendar();
    }
  });

  calPrev.addEventListener("click", () => {
    calViewDate = new Date(calViewDate.getFullYear() - 1, 0, 1);
    renderCalendar();
  });

  calNext.addEventListener("click", () => {
    calViewDate = new Date(calViewDate.getFullYear() + 1, 0, 1);
    renderCalendar();
  });

  document.querySelectorAll(".x-preset-btn").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".x-preset-btn").forEach((item) => item.classList.remove("x-active"));
      button.classList.add("x-active");
      applyPreset(button.dataset.preset);
    });
  });

  calApply.addEventListener("click", () => {
    applyCalendarRange();
  });

  selectAllButton.addEventListener("click", () => {
    if (hasFullDateRangeApplied()) {
      clearAllDatesSelection();
    } else {
      selectAllDates();
    }
  });

  exportButton.addEventListener("click", () => {
    exportWorkbook();
  });

  sucursalSelect.addEventListener("change", async () => {
    state.sucursal = cleanString(sucursalSelect.value).toUpperCase();
    state.allDatesSelected = false;
    try {
      await refreshAvailableRange({ keepDates: true });
    } catch (error) {
      setStatus("danger", "No se pudo actualizar", error.message || "Intenta nuevamente.");
    }
  });

  backLink.addEventListener("click", (event) => {
    if (!canAnimate()) return;
    event.preventDefault();
    const href = backLink.href;
    try {
      sessionStorage.setItem("muestras-menu-entry", "module");
    } catch {
      // noop
    }
    const targets = [
      document.querySelector(".x-header"),
      ...document.querySelectorAll(".x-main > *"),
    ].filter(Boolean);
    window.gsap.to(targets, {
      autoAlpha: 0,
      y: 14,
      scale: 0.985,
      duration: 0.2,
      stagger: { each: 0.025, from: "end" },
      ease: "power2.in",
      onComplete: () => {
        window.MUESTRAS_SESSION?.startNavigationTransition?.("Volviendo al menú...");
        window.location.href = href;
      },
    });
  });
}

async function ensureSession() {
  startupLabel.textContent = "Verificando sesión...";
  const saved = window.MUESTRAS_SESSION?.loadSession?.();
  if (!saved?.token) {
    redirectToLogin();
    return false;
  }

  state.authToken = saved.token;
  const payload = await requestApi("/api/auth/me", { method: "GET" });
  const freshToken = payload?.token || saved.token;
  const normalized = window.MUESTRAS_SESSION?.normalizeSession?.(payload.session || {}) || payload.session;
  window.MUESTRAS_SESSION?.saveSession?.({ token: freshToken, session: normalized });
  state.authToken = freshToken;
  state.session = normalized;

  const role = cleanString(state.session?.rol).toLowerCase();
  if (!EXPORT_ROLES.has(role) && state.session?.isAdmin !== true) {
    showBlocked("Sin acceso", "La exportación completa de base está disponible solo para administración y jefe de sucursal.");
    return false;
  }

  if (userBadge) {
    userBadge.textContent = state.session.nombre || state.session.username || "Admin";
    userBadge.hidden = false;
  }
  return true;
}

async function init() {
  try {
    setupEvents();
    const hasSession = await ensureSession();
    if (!hasSession) return;

    startupLabel.textContent = "Cargando sucursales...";
    await loadSucursales();

    mainSection.hidden = false;
    hideOverlay();
    runEntranceAnimation();

    startupLabel.textContent = "Buscando datos...";
    await refreshAvailableRange({ keepDates: false });
  } catch (error) {
    hideOverlay();
    showBlocked("No se pudo cargar", error.message || "Intenta abrir el módulo nuevamente.");
  }
}

init();
