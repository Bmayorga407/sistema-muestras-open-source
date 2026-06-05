const SUPERVISION_ALLOWED_ROLES = new Set(["jefe", "admin"]);

const state = {
  authToken: "",
  context: null,
  mode: "monthly",
  sucursales: [],
  currentPayload: null,
  selectedUserId: null,
  leaderboardTab: "productividad",
};

// ── DOM refs ──────────────────────────────────────────────────────────────────
const supervisionMain = document.querySelector("#supervisionMain");
const supervisionBlocked = document.querySelector("#supervisionBlocked");
const supervisionScope = document.querySelector("#supervisionScope");
const supervisionStatus = document.querySelector("#supervisionStatus");
const supervisionUserBadge = document.querySelector("#supervisionUserBadge");
const supervisionNoData = document.querySelector("#supervisionNoData");
const supervisionReport = document.querySelector("#supervisionReport");
const supervisionSucursal = document.querySelector("#supervisionSucursal");
const supervisionMonthlyWrap = document.querySelector("#supervisionMonthlyWrap");
const supervisionMonthlyDate = document.querySelector("#supervisionMonthlyDate");
const supervisionRefreshButton = document.querySelector("#supervisionRefreshButton");

// KPI cards
const summaryActivos = document.querySelector("#summaryActivos");
const summaryActivosHint = document.querySelector("#summaryActivosHint");
const summaryMuestras = document.querySelector("#summaryMuestras");
const summaryMuestrasHint = document.querySelector("#summaryMuestrasHint");
const summaryPctCompletas = document.querySelector("#summaryPctCompletas");
const summaryErrorCard = document.querySelector("#summaryErrorCard");
const summaryPctErrores = document.querySelector("#summaryPctErrores");
const summaryValorErrores = document.querySelector("#summaryValorErrores");

// Ritmo
const summaryTarde = document.querySelector("#summaryTarde");
const summaryNoche = document.querySelector("#summaryNoche");
const summaryCargas = document.querySelector("#summaryCargas");
const summaryTicketsPorMuestra = document.querySelector("#summaryTicketsPorMuestra");
const summaryMuestrasPorDia = document.querySelector("#summaryMuestrasPorDia");

const summaryCargasHint   = document.querySelector("#summaryCargasHint");
const summaryDiasActivos  = document.querySelector("#summaryDiasActivos");
const summaryInactivosChip = document.querySelector("#summaryInactivosChip");

// Gráfico horario
const hourlyChart = document.querySelector("#hourlyChart");
const hourlyPeak = document.querySelector("#hourlyPeak");
const hourlyTooltip = document.querySelector("#hourlyTooltip");
const detailHourlyChart = document.querySelector("#detailHourlyChart");
const detailControl360HourlyChart = document.querySelector("#detailControl360HourlyChart");

// Leaderboards
const topProductividadList = document.querySelector("#topProductividadList");
const topHallazgosList = document.querySelector("#topHallazgosList");

// KPI Popover
const kpiPopoverBackdrop = document.querySelector("#kpiPopoverBackdrop");
const kpiPopover = document.querySelector("#kpiPopover");
const kpiPopoverEyebrow = document.querySelector("#kpiPopoverEyebrow");
const kpiPopoverClose = document.querySelector("#kpiPopoverClose");
const kpiPopoverTitle = document.querySelector("#kpiPopoverTitle");
const kpiPopoverDesc = document.querySelector("#kpiPopoverDesc");
const kpiPopoverFormula = document.querySelector("#kpiPopoverFormula");
const kpiPopoverFormulaLabel = document.querySelector("#kpiPopoverFormulaLabel");
const kpiPopoverFormulaText = document.querySelector("#kpiPopoverFormulaText");
const kpiPopoverResult = document.querySelector("#kpiPopoverResult");

// Tabla + detalle
const teamTableBody = document.querySelector("#teamTableBody");
const workspaceGrid = document.querySelector("#supervisionWorkspace");
const userDetailPanel = document.querySelector("#userDetailPanel");
const detailUserName = document.querySelector("#detailUserName");
const detailUserMeta = document.querySelector("#detailUserMeta");
const detailMuestras = document.querySelector("#detailMuestras");
const detailTickets = document.querySelector("#detailTickets");
const detailPctErrores = document.querySelector("#detailPctErrores");
const detailValorErrores = document.querySelector("#detailValorErrores");
const detailEvolution       = document.querySelector("#detailEvolution");
const detailErrorTypes      = document.querySelector("#detailErrorTypes");
const detailMuestrasVs      = document.querySelector("#detailMuestrasVs");
const detailTicketsVs       = document.querySelector("#detailTicketsVs");
const detailPctErroresVs    = document.querySelector("#detailPctErroresVs");
const detailValorErroresVs  = document.querySelector("#detailValorErroresVs");

// ── Helpers ──────────────────────────────────────────────────────────────────
function initials(name) {
  return String(name || "").split(" ").slice(0, 2).map(w => w[0] || "").join("").toUpperCase();
}

function cleanString(value) {
  return String(value || "").trim();
}

function formatNumber(value) {
  return new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 }).format(Number(value || 0));
}

function formatDecimal(value, decimals = 1) {
  return new Intl.NumberFormat("es-CL", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number(value || 0));
}

function formatMoney(value) {
  return new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
}

function formatPercent(value) {
  return `${Number(value || 0).toFixed(0)}%`;
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatLastRegistration(value, formattedValue) {
  const raw = cleanString(formattedValue);
  if (raw) {
    const [datePart = "", timePart = ""] = raw.split(" ");
    return { date: datePart || "Sin registro", time: timePart || "" };
  }
  if (!value) {
    return { date: "Sin registro", time: "" };
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return { date: "Sin registro", time: "" };
  }
  return {
    date: new Intl.DateTimeFormat("es-CL", {
      day: "2-digit", month: "2-digit", year: "numeric",
      timeZone: "America/Santiago",
    }).format(date),
    time: new Intl.DateTimeFormat("es-CL", {
      hour: "2-digit", minute: "2-digit", hour12: false,
      timeZone: "America/Santiago",
    }).format(date),
  };
}

function formatDateShort(value) {
  if (!value) return "-";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("es-CL", { day: "2-digit", month: "2-digit" }).format(date);
}

function getTodayIso() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  return new Date(now.getTime() - offset * 60000).toISOString().slice(0, 10);
}

function getCurrentMonthIso() {
  return getTodayIso().slice(0, 7);
}

function redirectToLogin() {
  window.location.replace("/login");
}

function redirectToMenu() {
  window.location.replace("/menu");
}

// ── API ───────────────────────────────────────────────────────────────────────
async function requestApi(path, options = {}) {
  const response = await fetch(path, {
    method: options.method || "GET",
    headers: {
      "Content-Type": "application/json",
      ...(state.authToken ? { Authorization: `Bearer ${state.authToken}` } : {}),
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

  if (response.status === 401) {
    window.MUESTRAS_SESSION?.clearSession?.();
    redirectToLogin();
    throw new Error(payload?.error || "Sesión expirada");
  }

  if (!response.ok || payload?.ok === false) {
    throw new Error(payload?.error || "No se pudo consultar supervisión");
  }

  return payload;
}

// ── Session & setup ───────────────────────────────────────────────────────────
function syncSessionBadge() {
  if (!state.context) {
    supervisionUserBadge.hidden = true;
    return;
  }
  const scope = state.context.isAdmin ? "Global" : (state.context.sucursal || "CE00");
  supervisionUserBadge.textContent = `${state.context.nombre || "Usuario"} · ${state.context.rol} · ${scope}`;
  supervisionUserBadge.hidden = false;
}

function setMode() {
  state.mode = "monthly";
  if (supervisionMonthlyWrap) supervisionMonthlyWrap.hidden = false;
}

function renderSucursalOptions() {
  const current = cleanString(supervisionSucursal.value).toUpperCase();
  const options = state.sucursales.length
    ? state.sucursales
    : [{ codigo: state.context?.sucursal || "CE00", nombre: state.context?.sucursalNombre || state.context?.sucursal || "Sucursal" }];
  supervisionSucursal.innerHTML = options
    .map((item) => `<option value="${item.codigo}">${item.codigo} · ${item.nombre}</option>`)
    .join("");
  const fallback = current || (state.context?.isAdmin ? options[0]?.codigo : state.context?.sucursal);
  if (fallback) supervisionSucursal.value = fallback;
  if (!state.context?.isAdmin) supervisionSucursal.disabled = true;
  if (typeof window._syncSucursalDropdown === "function") window._syncSucursalDropdown();
}

async function refreshSucursalesCatalog() {
  if (!state.context?.isAdmin) {
    state.sucursales = [{
      codigo: state.context?.sucursal || "CE00",
      nombre: state.context?.sucursalNombre || state.context?.sucursal || "Sucursal",
    }];
    return;
  }
  try {
    const payload = await requestApi("/api/sucursales");
    state.sucursales = Array.isArray(payload?.sucursales)
      ? payload.sucursales.map((item) => ({
          codigo: cleanString(item.codigo).toUpperCase(),
          nombre: cleanString(item.nombre),
        }))
      : [];
  } catch {
    state.sucursales = [];
  }
}

// ── KPIs derivados (helper) ───────────────────────────────────────────────────
function computeDerivedKpis(summary, totalDiasActividad) {
  const muestras = Number(summary.muestrasRegistradas || 0);
  const tickets = Number(summary.ticketsControlados || 0);
  const totales = Number(summary.muestrasTotales || 0);
  const parciales = Number(summary.muestrasParciales || 0);
  const activos = Number(summary.expedicionariosActivos || 0);

  const ticketsPorMuestra = muestras > 0
    ? formatDecimal(tickets / muestras, 1)
    : "—";

  const totalSamples = totales + parciales;
  const pctCompletas = totalSamples > 0
    ? `${Math.round((totales / totalSamples) * 100)}%`
    : "—";

  const promMuestras = activos > 0
    ? formatDecimal(muestras / activos, 1)
    : "—";

  const muestrasPorDia = totalDiasActividad > 0
    ? formatDecimal(muestras / totalDiasActividad, 1)
    : "—";

  const diasActivosProm = activos > 0 && totalDiasActividad > 0
    ? formatDecimal(totalDiasActividad / activos, 1)
    : "—";

  return { ticketsPorMuestra, pctCompletas, promMuestras, muestrasPorDia, diasActivosProm };
}

// ── Render summary ─────────────────────────────────────────────────────────────
function renderSummary(summary = {}, totalDiasActividad = 0) {
  const derived = computeDerivedKpis(summary, totalDiasActividad);

  // Expedicionarios activos
  summaryActivos.textContent = `${formatNumber(summary.expedicionariosActivos)} / ${formatNumber(summary.totalExpedicionarios)}`;
  summaryActivosHint.textContent = summary.expedicionariosActivos > 0
    ? `${formatNumber(summary.expedicionariosActivos)} con actividad registrada.`
    : "Sin actividad registrada en el periodo.";

  // Muestras
  summaryMuestras.textContent = formatNumber(summary.muestrasRegistradas);
  summaryMuestrasHint.textContent = `${derived.promMuestras} muestras por expedicionario activo.`;

  // % completas
  if (summaryPctCompletas) {
    summaryPctCompletas.textContent = derived.pctCompletas;
  }

  // % error (color adaptativo)
  const pctErr = Number(summary.porcentajeMuestrasConError || 0);
  summaryPctErrores.textContent = formatPercent(pctErr);
  if (summaryErrorCard) {
    summaryErrorCard.classList.remove("is-ok", "is-warn", "is-alert");
    if (pctErr < 10) summaryErrorCard.classList.add("is-ok");
    else if (pctErr < 30) summaryErrorCard.classList.add("is-warn");
    else summaryErrorCard.classList.add("is-alert");
  }

  // Valor errores
  summaryValorErrores.textContent = formatMoney(summary.valorErrores);

  // Ritmo
  summaryTarde.textContent = formatNumber(summary.muestrasTarde);
  summaryNoche.textContent = formatNumber(summary.muestrasNoche);
  summaryCargas.textContent = formatNumber(summary.cargasRegistradas);
  if (summaryCargasHint) {
    const c = Number(summary.cargasRegistradas || 0);
    summaryCargasHint.textContent = c > 0
      ? `${formatNumber(c)} viaje${c !== 1 ? "s" : ""} en el período.`
      : "Sin cargas registradas.";
  }
  // KPIs derivados
  if (summaryTicketsPorMuestra) summaryTicketsPorMuestra.textContent = derived.ticketsPorMuestra;
  if (summaryMuestrasPorDia)    summaryMuestrasPorDia.textContent    = derived.muestrasPorDia;
  if (summaryDiasActivos)       summaryDiasActivos.textContent       = derived.diasActivosProm;

  // Chip de inactivos
  if (summaryInactivosChip) {
    const inactivos = Math.max(0, Number(summary.totalExpedicionarios || 0) - Number(summary.expedicionariosActivos || 0));
    if (inactivos > 0) {
      summaryInactivosChip.textContent = `${inactivos} sin actividad este mes`;
      summaryInactivosChip.hidden = false;
    } else {
      summaryInactivosChip.hidden = true;
    }
  }
}

// ── Leaderboard ───────────────────────────────────────────────────────────────
function renderLeaderboard(container, rows, { valueKey, subtextBuilder }) {
  if (!container) return;
  container.innerHTML = "";
  if (!Array.isArray(rows) || rows.length === 0) {
    container.innerHTML = `<p class="muted">Sin datos en este periodo.</p>`;
    return;
  }
  const max = rows.reduce((m, row) => Math.max(m, Number(row?.[valueKey] || 0)), 0) || 1;
  container.innerHTML = rows.map((row, i) => {
    const value = Number(row?.[valueKey] || 0);
    const width = value > 0 ? Math.max(6, Math.round((value / max) * 100)) : 0;
    const displayValue = valueKey === "valorErrores" ? formatMoney(value) : formatNumber(value);
    return `
      <article class="lb-item" data-user-id="${row.userId}">
        <div class="lb-meta">
          <div class="lb-avatar">${initials(row.nombre)}</div>
          <span class="lb-name">
            <span class="rank-num">${i + 1}</span>
            ${escapeHtml(row.nombre.split(" ")[0])}
          </span>
          <span class="lb-val">${displayValue}</span>
        </div>
        <div class="lb-bar-wrap"><div class="lb-bar" style="width:${width}%"></div></div>
        <div class="lb-sub">${subtextBuilder(row)}</div>
      </article>
    `;
  }).join("");
}

function initLeaderboardTabs() {
  // Tabs eliminados — ambas listas se muestran simultáneamente.
  if (topHallazgosList) topHallazgosList.hidden = false;
}

// ── Tabla ─────────────────────────────────────────────────────────────────────
function renderTeamTable(rows) {
  if (!teamTableBody) return;
  teamTableBody.innerHTML = "";
  if (!Array.isArray(rows) || rows.length === 0) {
    teamTableBody.innerHTML = `<tr><td colspan="8" class="muted" style="text-align:center;padding:20px">Sin expedicionarios para mostrar.</td></tr>`;
    return;
  }
  teamTableBody.innerHTML = rows.map((row) => {
    const lastReg = formatLastRegistration(row.ultimoRegistro, row.ultimoRegistroTexto);
    const tm = row.muestras > 0
      ? formatDecimal(row.ticketsControlados / row.muestras, 1)
      : "—";
    const pctErr = Number(row.porcentajeMuestrasConError || 0);
    const errClass = pctErr >= 30 ? "ok" : pctErr >= 15 ? "warn" : "alert";
    const isInactive = row.muestras === 0;
    const noReg = lastReg.date === "Sin registro";
    return `
      <tr data-user-id="${row.userId}"${isInactive ? ' class="inactive-row"' : ''}>
        <td>
          <div class="user-name">
            <div class="user-avatar-sm">${initials(row.nombre)}</div>
            <div class="user-cell">
              <span>${escapeHtml(row.nombre)}</span>
              <span class="user-handle">@${escapeHtml(row.username || "sin_usuario")}</span>
            </div>
          </div>
        </td>
        <td class="num-cell">${formatNumber(row.muestras)}</td>
        <td class="num-cell">${formatNumber(row.ticketsControlados)}</td>
        <td class="num-cell">${tm}</td>
        <td class="err-cell ${errClass}">${formatPercent(pctErr)}</td>
        <td class="num-cell">${formatMoney(row.valorErrores)}</td>
        <td class="num-cell">${formatNumber(row.diasActividad)}</td>
        <td>${noReg
          ? `<span class="no-reg">Sin registro</span>`
          : `<div class="date-cell"><span class="date-main">${lastReg.date}</span><span class="date-time">${lastReg.time || "—"}</span></div>`
        }</td>
      </tr>
    `;
  }).join("");
}

// ── Panel de detalle ──────────────────────────────────────────────────────────
function renderDetailPanel(payload) {
  const detailByUser = payload?.detailByUser || {};
  const team = Array.isArray(payload?.team) ? payload.team : [];
  const candidateId = state.selectedUserId && detailByUser[String(state.selectedUserId)]
    ? state.selectedUserId
    : team.find((item) => item.muestras > 0)?.userId || team[0]?.userId || null;

  state.selectedUserId = candidateId;

  if (!candidateId || !detailByUser[String(candidateId)]) {
    userDetailPanel.hidden = true;
    workspaceGrid?.classList.remove("has-detail");
    return;
  }

  userDetailPanel.hidden = false;
  workspaceGrid?.classList.add("has-detail");

  const detail = detailByUser[String(candidateId)];
  const summary = detail.summary || {};
  const evolution = Array.isArray(detail.evolution) ? detail.evolution : [];
  const errorTypes = Array.isArray(detail.errorTypes) ? detail.errorTypes : [];

  detailUserName.textContent = summary.nombre || "Expedicionario";
  const lastReg = formatLastRegistration(summary.ultimoRegistro, summary.ultimoRegistroTexto);
  detailUserMeta.textContent = [
    `@${summary.username || "sin_usuario"}`,
    `${formatNumber(summary.diasActividad)} días activos`,
    `Último registro: ${lastReg.date}${lastReg.time ? ` · ${lastReg.time}` : ""}`,
  ].join(" · ");

  detailMuestras.textContent = formatNumber(summary.muestras);
  detailTickets.textContent = formatNumber(summary.ticketsControlados);
  detailPctErrores.textContent = formatPercent(summary.porcentajeMuestrasConError);
  detailValorErrores.textContent = formatMoney(summary.valorErrores);

  // Comparativa vs promedio del equipo
  const teamActivos = team.filter(u => u.muestras > 0);
  const n = teamActivos.length;
  if (n > 1 && detailMuestrasVs) {
    const avgM   = teamActivos.reduce((s, u) => s + u.muestras, 0) / n;
    const avgT   = teamActivos.reduce((s, u) => s + u.ticketsControlados, 0) / n;
    const avgErr = teamActivos.reduce((s, u) => s + Number(u.porcentajeMuestrasConError || 0), 0) / n;
    const avgVal = teamActivos.reduce((s, u) => s + Number(u.valorErrores || 0), 0) / n;

    const fmtDiff = (val, avg, isLowerBetter = false) => {
      const diff = val - avg;
      if (Math.abs(diff) < 0.5) return "igual al equipo";
      const better = isLowerBetter ? diff < 0 : diff > 0;
      const sign = diff > 0 ? "+" : "";
      return `${better ? "▲" : "▼"} ${sign}${Math.round(diff)} vs equipo`;
    };
    const fmtPctDiff = (val, avg) => {
      const diff = val - avg;
      if (Math.abs(diff) < 0.5) return "igual al equipo";
      const sign = diff > 0 ? "+" : "";
      return `${diff > 0 ? "▲" : "▼"} ${sign}${Math.round(diff)}pp vs equipo`;
    };

    const show = (el, text, good) => {
      if (!el) return;
      el.textContent = text;
      el.className = `dk-vs${good === true ? " good" : good === false ? " bad" : ""}`;
      el.hidden = false;
    };

    const mDiff = summary.muestras - avgM;
    show(detailMuestrasVs,     fmtDiff(summary.muestras, avgM),                          mDiff > 0.5 ? true : mDiff < -0.5 ? false : null);
    const tDiff = summary.ticketsControlados - avgT;
    show(detailTicketsVs,      fmtDiff(summary.ticketsControlados, avgT),                tDiff > 0.5 ? true : tDiff < -0.5 ? false : null);
    const eDiff = Number(summary.porcentajeMuestrasConError || 0) - avgErr;
    show(detailPctErroresVs,   fmtPctDiff(Number(summary.porcentajeMuestrasConError || 0), avgErr), eDiff > 0.5 ? true : eDiff < -0.5 ? false : null);
    const vDiff = Number(summary.valorErrores || 0) - avgVal;
    show(detailValorErroresVs, `${vDiff >= 500 ? "▲" : vDiff <= -500 ? "▼" : "="} prom. ${formatMoney(avgVal)}`,  vDiff > 500 ? true : vDiff < -500 ? false : null);
  } else {
    [detailMuestrasVs, detailTicketsVs, detailPctErroresVs, detailValorErroresVs].forEach(el => { if (el) el.hidden = true; });
  }

  // Evolución diaria
  const evoMax = evolution.reduce((m, item) => Math.max(m, Number(item.muestras || 0)), 0) || 1;
  detailEvolution.innerHTML = evolution.length
    ? evolution.map((item) => {
        const width = item.muestras > 0 ? Math.max(6, Math.round((item.muestras / evoMax) * 100)) : 0;
        return `
          <article class="detail-evolution-item">
            <div class="detail-evolution-meta">
              <span class="detail-evolution-date">${formatDateShort(item.fecha)}</span>
              <span class="detail-evolution-stats">${formatNumber(item.muestras)} muestras · ${formatNumber(item.ticketsControlados)} tickets · ${formatNumber(item.erroresDetectados)} errores</span>
            </div>
            <div class="detail-track">
              <div class="detail-fill" style="width:${width}%"></div>
            </div>
          </article>
        `;
      }).join("")
    : `<p class="muted">Sin actividad en el período seleccionado.</p>`;

  // Tipos de error
  const errMax = errorTypes.reduce((m, item) => Math.max(m, Number(item.cantidad || 0)), 0) || 1;
  detailErrorTypes.innerHTML = errorTypes.length
    ? errorTypes.map((item) => {
        const width = item.cantidad > 0 ? Math.max(6, Math.round((item.cantidad / errMax) * 100)) : 0;
        return `
          <article class="detail-errortype-item">
            <div class="detail-errortype-meta">
              <span class="detail-errortype-name">${item.tipo}</span>
              <span class="detail-errortype-stats">${formatNumber(item.cantidad)} errores · ${formatMoney(item.valorErrores)}</span>
            </div>
            <div class="detail-track">
              <div class="detail-fill" style="width:${width}%"></div>
            </div>
          </article>
        `;
      }).join("")
    : `<p class="muted">Sin errores registrados en el período.</p>`;

  // Gráfico horario individual
  renderHourlyChart(
    Array.isArray(detail.hourlyDistribution) ? detail.hourlyDistribution : null,
    detailHourlyChart,
    { compact: true, periodDays: payload?.summary?.periodDays || 1, metricLabel: "Muestras" }
  );

  renderHourlyChart(
    Array.isArray(detail.control360HourlyDistribution) ? detail.control360HourlyDistribution : null,
    detailControl360HourlyChart,
    {
      compact: true,
      periodDays: payload?.summary?.periodDays || 1,
      metricLabel: "Controles 360",
      emptyMessage: "Sin datos horarios de controles 360 para este período.",
      noActivityMessage: "Sin controles 360 registrados en el período.",
    }
  );

  // Resaltar fila/item seleccionado
  document.querySelectorAll("[data-user-id]").forEach((node) => {
    node.classList.toggle("is-selected", String(node.dataset.userId) === String(candidateId));
  });
}

// ── Tooltip horario ────────────────────────────────────────────────────
function showHourlyTooltip(colEl, hour, val, totalMuestras, maxVal, periodDays, isPeak, metricLabel = "Muestras") {
  if (!hourlyTooltip) return;
  const label = String(hour).padStart(2, "0");
  const pct = totalMuestras > 0 ? ((val / totalMuestras) * 100).toFixed(1) : "0.0";
  const avgDay = periodDays > 1 && val > 0 ? formatDecimal(val / periodDays) : null;
  const vsPeak = !isPeak && maxVal > 0 ? Math.round((val / maxVal) * 100) : null;

  const avgRow = avgDay
    ? `<div class="hourly-tip-row"><span>Promedio/día</span><strong>${avgDay}</strong></div>`
    : "";
  const peakRow = isPeak && val > 0
    ? `<div class="hourly-tip-peak">⚡ Peak del período</div>`
    : val > 0 && vsPeak !== null
      ? `<div class="hourly-tip-row"><span>vs. Peak</span><strong>${vsPeak}%</strong></div>`
      : "";

  hourlyTooltip.innerHTML = `
    <div class="hourly-tip-header">${label}:00 – ${label}:59</div>
    <div class="hourly-tip-body">
      <div class="hourly-tip-row"><span>${escapeHtml(metricLabel)}</span><strong>${formatNumber(val)}</strong></div>
      <div class="hourly-tip-row"><span>Del total</span><strong>${pct}%</strong></div>
      ${avgRow}${peakRow}
    </div>
  `;

  hourlyTooltip.hidden = false;
  const rect = colEl.getBoundingClientRect();
  const tw = hourlyTooltip.offsetWidth;
  const th = hourlyTooltip.offsetHeight;
  let left = rect.left + rect.width / 2 - tw / 2;
  let top = rect.top - th - 10;
  left = Math.max(8, Math.min(left, window.innerWidth - tw - 8));
  if (top < 8) top = rect.bottom + 10;
  hourlyTooltip.style.left = `${left}px`;
  hourlyTooltip.style.top = `${top}px`;
}

function hideHourlyTooltip() {
  if (hourlyTooltip) hourlyTooltip.hidden = true;
}

function initHourlyTooltipEvents() {
  document.addEventListener("mouseover", (e) => {
    const col = e.target.closest(".hourly-col[data-hour]");
    if (!col) return;
    const wrap = col.closest(".hourly-bars-wrap");
    if (!wrap) return;
    showHourlyTooltip(
      col,
      Number(col.dataset.hour),
      Number(col.dataset.val),
      Number(wrap.dataset.total) || 1,
      Number(wrap.dataset.max) || 1,
      Number(wrap.dataset.days) || 1,
      col.dataset.peak === "1",
      wrap.dataset.metricLabel || "Muestras"
    );
  });

  document.addEventListener("mouseout", (e) => {
    const col = e.target.closest(".hourly-col[data-hour]");
    if (!col) return;
    if (e.relatedTarget && col.contains(e.relatedTarget)) return;
    hideHourlyTooltip();
  });
}

// ── Gráfico de frecuencia horaria ─────────────────────────────────────
// container  : elemento DOM donde renderizar (por defecto: hourlyChart global)
// compact    : true → versión reducida para el panel de detalle individual
// periodDays : días del período (para promedio/día en el tooltip)
// showPeakBadge : elemento DOM donde escribir el badge de hora pico
function renderHourlyChart(
  distribution,
  container,
  {
    compact = false,
    periodDays = 1,
    showPeakBadge = null,
    metricLabel = "Muestras",
    emptyMessage = "Sin datos horarios disponibles para este período.",
    noActivityMessage = "Sin actividad registrada en el período.",
  } = {}
) {
  const el = container || hourlyChart;
  if (!el) return;

  if (!Array.isArray(distribution) || distribution.length < 24) {
    el.innerHTML = `<p class="muted hourly-empty">${escapeHtml(emptyMessage)}</p>`;
    if (showPeakBadge) showPeakBadge.textContent = "";
    return;
  }

  const data = distribution.slice(0, 24).map(Number);
  const maxVal = Math.max(...data, 1);
  const totalMuestras = data.reduce((s, v) => s + v, 0);
  const hasActivity = data.some((v) => v > 0);

  if (!hasActivity) {
    el.innerHTML = `<p class="muted hourly-empty">${escapeHtml(noActivityMessage)}</p>`;
    if (showPeakBadge) showPeakBadge.textContent = "";
    return;
  }

  const peakHour = data.reduce((best, val, i) => (val >= data[best] ? i : best), 0);

  if (showPeakBadge) {
    const peakLabel = String(peakHour).padStart(2, "0");
    showPeakBadge.textContent = `Peak: ${peakLabel}:00 · ${formatNumber(maxVal)} ${metricLabel.toLowerCase()}`;
  }

  const getShift = h => h >= 7 && h < 14 ? "manana" : h >= 14 ? "tarde" : "noche";

  const barsHtml = data.map((val, hour) => {
    const barMax = compact ? 60 : 140;
    const heightPx = val > 0 ? Math.max(3, Math.round((val / maxVal) * barMax)) : 0;
    const isPeak = hour === peakHour && val > 0;
    const shift = getShift(hour);
    return `
      <div class="hourly-col" data-hour="${hour}" data-val="${val}" data-peak="${isPeak ? 1 : 0}" data-shift="${shift}">
        <div class="hourly-bar-slot">
          <div
            class="hourly-bar${isPeak ? " is-peak" : ""}"
            style="height:${heightPx}px;--bar-index:${hour}"
          ></div>
        </div>
      </div>
    `;
  }).join("");

  const labelsHtml = data.map((_, hour) => {
    const isPeak = hour === peakHour;
    return `<span class="hourly-label${isPeak ? " is-peak" : ""}">${String(hour).padStart(2, "0")}</span>`;
  }).join("");

  const shiftStrip = !compact ? `
    <div class="hourly-shift-strip">
      <div class="hourly-shift-zone shift-zone--noche" style="flex:7"><span>Noche 00–07h</span></div>
      <div class="hourly-shift-zone shift-zone--manana" style="flex:7"><span>Mañana 07–14h</span></div>
      <div class="hourly-shift-zone shift-zone--tarde" style="flex:10"><span>Tarde 14–24h</span></div>
    </div>
  ` : "";

  el.innerHTML = `
    <div class="hourly-bars-wrap"
         data-total="${totalMuestras}"
         data-max="${maxVal}"
         data-days="${periodDays}"
         data-metric-label="${escapeHtml(metricLabel)}">
      ${barsHtml}
    </div>
    <div class="hourly-labels-row">${labelsHtml}</div>
    ${shiftStrip}
  `;
}

// ── Render principal ──────────────────────────────────────────────────────────
function renderPayload(payload) {
  state.currentPayload = payload;
  const summary = payload.summary || {};
  const team = Array.isArray(payload?.team) ? payload.team : [];

  // Suma total de días de actividad del equipo (para promedio por día)
  const totalDiasActividad = team.reduce((sum, u) => sum + Number(u.diasActividad || 0), 0);

  renderSummary(summary, totalDiasActividad);

  const teamByProductividad = [...team].sort((a, b) => b.muestras - a.muestras);
  const teamByHallazgos    = [...team].sort((a, b) => b.erroresDetectados - a.erroresDetectados);

  renderLeaderboard(topProductividadList, teamByProductividad, {
    valueKey: "muestras",
    subtextBuilder: (row) => {
      const tm = row.muestras > 0 ? formatDecimal(row.ticketsControlados / row.muestras, 1) : "—";
      return `${formatNumber(row.ticketsControlados)} tickets · ${formatNumber(row.cargasRegistradas)} cargas · T/M: ${tm}`;
    },
  });

  renderLeaderboard(topHallazgosList, teamByHallazgos, {
    valueKey: "erroresDetectados",
    subtextBuilder: (row) => `${formatMoney(row.valorErrores)} · ${formatPercent(row.porcentajeMuestrasConError)} con error`,
  });

  renderTeamTable(team);
  renderDetailPanel(payload);
  renderHourlyChart(
    Array.isArray(payload.hourlyDistribution) ? payload.hourlyDistribution : null,
    hourlyChart,
    { compact: false, periodDays: payload.summary?.periodDays || 1, showPeakBadge: hourlyPeak }
  );
}

// ── Fetch ─────────────────────────────────────────────────────────────────────
async function fetchSupervision() {
  const sucursal = cleanString(supervisionSucursal.value).toUpperCase();
  if (!sucursal) {
    supervisionStatus.textContent = "Selecciona sucursal para consultar.";
    return;
  }
  supervisionStatus.textContent = "Consultando supervisión...";
  supervisionRefreshButton.disabled = true;
  supervisionRefreshButton.textContent = "Actualizando...";

  try {
    const year = supervisionMonthlyDate.value.slice(0, 4);
    const month = Number(supervisionMonthlyDate.value.slice(5, 7));
    const path = `/api/dashboard/monthly?view=supervision&sucursal=${encodeURIComponent(sucursal)}&year=${encodeURIComponent(year)}&month=${encodeURIComponent(month)}`;
    const payload = await requestApi(path);

    const scopeText = `Sucursal ${payload.scope?.sucursal || sucursal} · Mes ${String(payload.scope?.month || "").padStart(2, "0")}/${payload.scope?.year || ""}`;
    supervisionScope.textContent = scopeText;

    if (payload.hasData === false) {
      state.currentPayload = null;
      state.selectedUserId = null;
      supervisionNoData.hidden = false;
      supervisionReport.hidden = true;
      workspaceGrid?.classList.remove("has-detail");
      supervisionStatus.textContent = "Sin expedicionarios configurados en la sucursal.";
      return;
    }

    supervisionNoData.hidden = true;
    supervisionReport.hidden = false;
    renderPayload(payload);
    supervisionStatus.textContent = "Dashboard actualizado.";
  } catch (error) {
    state.currentPayload = null;
    state.selectedUserId = null;
    supervisionNoData.hidden = false;
    supervisionReport.hidden = true;
    workspaceGrid?.classList.remove("has-detail");
    supervisionStatus.textContent = error.message || "No se pudo cargar el dashboard.";
  } finally {
    supervisionRefreshButton.disabled = false;
    supervisionRefreshButton.textContent = "Actualizar";
  }
}

// ── Session ───────────────────────────────────────────────────────────────────
async function ensureAuthenticatedSession() {
  const saved = window.MUESTRAS_SESSION?.loadSession?.();
  if (!saved?.token) {
    redirectToLogin();
    return false;
  }
  state.authToken = saved.token;
  const payload = await requestApi("/api/auth/me");
  const normalized = window.MUESTRAS_SESSION?.normalizeSession?.(payload.session || {}) || payload.session;
  window.MUESTRAS_SESSION?.saveSession?.({ token: saved.token, session: normalized });
  state.context = normalized;
  return true;
}

// ── KPI Popovers ──────────────────────────────────────────────────────────────
const KPI_EXPLANATIONS = {
  activos: {
    eyebrow: "Equipo",
    title: "Expedicionarios activos",
    desc: "Muestra cuántos expedicionarios del equipo registraron al menos una muestra durante el período seleccionado, sobre el total configurado en la sucursal.",
    detailLabel: "Detalle",
    getBreakdown() {
      const s = state.currentPayload?.summary || {};
      const activos = Number(s.expedicionariosActivos || 0);
      const total = Number(s.totalExpedicionarios || 0);
      return buildKpiBreakdownHtml({
        rows: [
          ["Con actividad", formatNumber(activos)],
          ["Equipo configurado", formatNumber(total)],
          ["Sin actividad", formatNumber(Math.max(total - activos, 0))],
        ],
        note: total > 0
          ? `${formatNumber(activos)} de ${formatNumber(total)} expedicionarios registraron muestras en el período.`
          : "No hay expedicionarios configurados para calcular este KPI.",
      });
    },
    getValue() {
      const s = state.currentPayload?.summary || {};
      return `${formatNumber(s.expedicionariosActivos)} / ${formatNumber(s.totalExpedicionarios)}`;
    },
  },
  muestras: {
    eyebrow: "Actividad",
    title: "Muestras registradas",
    desc: "Total de controles de camión realizados por el equipo completo en el período. Cada muestra representa una inspección de un camión.",
    detailLabel: "Detalle",
    getBreakdown() {
      const s = state.currentPayload?.summary || {};
      const activos = Number(s.expedicionariosActivos || 0);
      const muestras = Number(s.muestrasRegistradas || 0);
      const derived = computeDerivedKpis(s, 0);
      return buildKpiBreakdownHtml({
        rows: [
          ["Muestras del período", formatNumber(muestras)],
          ["Expedicionarios activos", formatNumber(activos)],
          ["Promedio por activo", derived.promMuestras],
        ],
        note: activos > 0
          ? `El equipo promedió ${derived.promMuestras} muestras por expedicionario activo.`
          : "No hay actividad registrada para calcular promedio.",
      });
    },
    getValue() {
      const s = state.currentPayload?.summary || {};
      const derived = computeDerivedKpis(s, 0);
      return `${formatNumber(s.muestrasRegistradas)} (${derived.promMuestras} por activo)`;
    },
  },
  tickets: {
    eyebrow: "Control",
    title: "Tickets controlados",
    desc: "Total de tickets individuales revisados dentro de los controles. Refleja la exhaustividad de las inspecciones: más tickets por muestra indica controles más completos.",
    detailLabel: "Detalle",
    getBreakdown() {
      const s = state.currentPayload?.summary || {};
      const tickets = Number(s.ticketsControlados || 0);
      const muestras = Number(s.muestrasRegistradas || 0);
      const derived = computeDerivedKpis(s, 0);
      return buildKpiBreakdownHtml({
        rows: [
          ["Tickets revisados", formatNumber(tickets)],
          ["Muestras registradas", formatNumber(muestras)],
          ["Promedio por muestra", derived.ticketsPorMuestra],
        ],
        note: muestras > 0
          ? `Cada muestra incluyó en promedio ${derived.ticketsPorMuestra} tickets revisados.`
          : "Aún no hay muestras para calcular este promedio.",
      });
    },
    getValue() {
      const s = state.currentPayload?.summary || {};
      const derived = computeDerivedKpis(s, 0);
      return `${formatNumber(s.ticketsControlados)} (${derived.ticketsPorMuestra} por muestra)`;
    },
  },
  pctCompletas: {
    eyebrow: "Calidad",
    title: "Muestras completas",
    desc: "Porcentaje de controles clasificados como 'Total', en que se inspeccionó el camión completo. Un control 'Parcial' indica que no fue posible revisar la totalidad del envío.",
    detailLabel: "Detalle",
    getBreakdown() {
      const s = state.currentPayload?.summary || {};
      const completas = Number(s.muestrasTotales || 0);
      const parciales = Number(s.muestrasParciales || 0);
      const consideradas = completas + parciales;
      const pct = consideradas > 0 ? Math.round((completas / consideradas) * 100) : 0;
      return buildKpiBreakdownHtml({
        rows: [
          ["Completas", formatNumber(completas)],
          ["Parciales", formatNumber(parciales)],
          ["Muestras consideradas", formatNumber(consideradas)],
        ],
        note: consideradas > 0
          ? `${formatNumber(completas)} de ${formatNumber(consideradas)} controles fueron completos: ${pct}%.`
          : "Todavía no hay muestras completas o parciales registradas.",
      });
    },
    getValue() {
      const s = state.currentPayload?.summary || {};
      const totales = Number(s.muestrasTotales || 0);
      const parciales = Number(s.muestrasParciales || 0);
      const total = totales + parciales;
      if (total === 0) return "— (sin datos)";
      return `${Math.round((totales / total) * 100)}%  (${formatNumber(totales)} completas de ${formatNumber(total)})`;
    },
  },
  pctErrores: {
    eyebrow: "Calidad",
    title: "% con error",
    desc: "Porcentaje de muestras en las que se detectó al menos un hallazgo (diferencia entre tickets físicos y el sistema). Valor más bajo indica mejor desempeño del equipo.",
    detailLabel: "Detalle",
    getBreakdown() {
      const s = state.currentPayload?.summary || {};
      const conError = Number(s.muestrasConError || 0);
      const total = Number(s.muestrasRegistradas || 0);
      const sinError = Math.max(total - conError, 0);
      const pct = Number(s.porcentajeMuestrasConError || 0);
      return buildKpiBreakdownHtml({
        rows: [
          ["Muestras con error", formatNumber(conError)],
          ["Muestras sin error", formatNumber(sinError)],
          ["Muestras registradas", formatNumber(total)],
        ],
        note: total > 0
          ? `${formatNumber(conError)} de ${formatNumber(total)} muestras presentaron error: ${formatPercent(pct)}.`
          : "No hay muestras registradas para calcular este indicador.",
      });
    },
    getValue() {
      const s = state.currentPayload?.summary || {};
      return `${formatPercent(s.porcentajeMuestrasConError)}  (${formatNumber(s.muestrasConError)} de ${formatNumber(s.muestrasRegistradas)} muestras)`;
    },
  },
  valorErrores: {
    eyebrow: "Impacto económico",
    title: "Valor errores detectados",
    desc: "Suma del valor monetario de todos los errores encontrados en el período. Representa el impacto económico de las discrepancias detectadas durante las inspecciones.",
    detailLabel: "Detalle",
    getBreakdown() {
      const s = state.currentPayload?.summary || {};
      const valor = Number(s.valorErrores || 0);
      const hallazgos = Number(s.erroresDetectados || 0);
      const promedio = hallazgos > 0 ? formatMoney(valor / hallazgos) : "—";
      return buildKpiBreakdownHtml({
        rows: [
          ["Valor acumulado", formatMoney(valor)],
          ["Hallazgos registrados", formatNumber(hallazgos)],
          ["Promedio por hallazgo", promedio],
        ],
        note: hallazgos > 0
          ? `El impacto promedio por hallazgo fue ${promedio}.`
          : "No se registraron hallazgos en el período.",
      });
    },
    getValue() {
      const s = state.currentPayload?.summary || {};
      return `${formatMoney(s.valorErrores)}  (${formatNumber(s.erroresDetectados)} hallazgos)`;
    },
  },
  cargas: {
    eyebrow: "Volumen operacional",
    title: "Cargas registradas",
    desc: "Total de viajes (cargas de camión) controlados por el equipo en el período. Es el indicador directo de volumen operacional del turno.",
    detailLabel: "Detalle",
    getBreakdown() {
      const s = state.currentPayload?.summary || {};
      const cargas = Number(s.cargasRegistradas || 0);
      const muestras = Number(s.muestrasRegistradas || 0);
      const activos = Number(s.expedicionariosActivos || 0);
      const promPorActivo = activos > 0 ? formatDecimal(cargas / activos, 1) : "—";
      return buildKpiBreakdownHtml({
        rows: [
          ["Cargas del período", formatNumber(cargas)],
          ["Muestras registradas", formatNumber(muestras)],
          ["Promedio por expedicionario activo", promPorActivo],
        ],
        note: cargas > 0
          ? `Se registraron ${formatNumber(cargas)} cargas entre ${formatNumber(activos)} expedicionario${activos !== 1 ? "s" : ""} activos.`
          : "No se registraron cargas en el período.",
      });
    },
    getValue() {
      const s = state.currentPayload?.summary || {};
      return formatNumber(s.cargasRegistradas);
    },
  },
};

function buildKpiBreakdownHtml({ rows = [], note = "" } = {}) {
  const safeRows = Array.isArray(rows) ? rows.filter((row) => Array.isArray(row) && row.length >= 2) : [];
  const rowsHtml = safeRows.map(([label, value]) => `
    <div class="kpi-popover-breakdown-row">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
    </div>
  `).join("");
  const noteHtml = note ? `<p class="kpi-popover-breakdown-note">${escapeHtml(note)}</p>` : "";
  return `
    <div class="kpi-popover-breakdown">
      ${rowsHtml}
    </div>
    ${noteHtml}
  `;
}

function showKpiPopover(kpiKey) {
  const def = KPI_EXPLANATIONS[kpiKey];
  if (!def || !kpiPopover) return;

  kpiPopoverEyebrow.textContent = def.eyebrow || "";
  kpiPopoverTitle.textContent = def.title || "";
  kpiPopoverDesc.textContent = def.desc || "";

  if (typeof def.getBreakdown === "function") {
    if (kpiPopoverFormulaLabel) {
      kpiPopoverFormulaLabel.textContent = def.detailLabel || "Detalle";
    }
    kpiPopoverFormulaText.innerHTML = def.getBreakdown();
    kpiPopoverFormula.hidden = false;
  } else {
    kpiPopoverFormula.hidden = true;
  }

  const liveValue = state.currentPayload ? def.getValue() : "—";
  kpiPopoverResult.textContent = liveValue;

  kpiPopoverBackdrop.hidden = false;
  kpiPopover.hidden = false;
  kpiPopoverClose.focus();
}

function hideKpiPopover() {
  if (!kpiPopover) return;
  kpiPopover.hidden = true;
  kpiPopoverBackdrop.hidden = true;
}

function initKpiPopovers() {
  if (!kpiPopover) return;

  // Click on KPI card
  document.querySelector(".kpi-grid")?.addEventListener("click", (event) => {
    const card = event.target.closest(".kpi-card[data-kpi]");
    if (!card) return;
    showKpiPopover(card.dataset.kpi);
  });

  // Close button
  kpiPopoverClose?.addEventListener("click", hideKpiPopover);

  // Backdrop click
  kpiPopoverBackdrop?.addEventListener("click", hideKpiPopover);

  // Escape key
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !kpiPopover.hidden) {
      hideKpiPopover();
    }
  });
}

// ── Custom Selects ─────────────────────────────────────────────────────────────
function buildMonthLabel(value) {
  const MESES = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
  if (!value) return "Seleccionar mes";
  const [y, m] = value.split("-");
  return `${MESES[Number(m) - 1]} ${y}`;
}

function initCustomSucursalSelect() {
  const trigger = document.getElementById("csSucursalTrigger");
  const dropdown = document.getElementById("csSucursalDropdown");
  const label = document.getElementById("csSucursalLabel");
  if (!trigger || !dropdown) return;

  function syncLabel() {
    const opt = supervisionSucursal.options[supervisionSucursal.selectedIndex];
    if (opt) label.textContent = opt.text;
  }

  function populateDropdown() {
    dropdown.innerHTML = "";
    Array.from(supervisionSucursal.options).forEach(opt => {
      const item = document.createElement("div");
      item.className = "cs-option" + (opt.value === supervisionSucursal.value ? " selected" : "");
      item.textContent = opt.text;
      item.addEventListener("click", () => {
        supervisionSucursal.value = opt.value;
        supervisionSucursal.dispatchEvent(new Event("change"));
        closeDropdown();
        syncLabel();
      });
      dropdown.appendChild(item);
    });
    syncLabel();
  }

  function openDropdown() {
    populateDropdown();
    dropdown.hidden = false;
    trigger.classList.add("open");
  }

  function closeDropdown() {
    dropdown.hidden = true;
    trigger.classList.remove("open");
  }

  trigger.addEventListener("click", () => {
    if (dropdown.hidden) openDropdown(); else closeDropdown();
  });

  document.addEventListener("mousedown", (e) => {
    if (!trigger.contains(e.target) && !dropdown.contains(e.target)) closeDropdown();
  });

  supervisionSucursal.addEventListener("change", syncLabel);
  window._syncSucursalDropdown = populateDropdown;
}

function initCustomMonthPicker() {
  const trigger = document.getElementById("csMonthTrigger");
  const popover = document.getElementById("csMonthPopover");
  const label = document.getElementById("csMonthLabel");
  const input = supervisionMonthlyDate;
  if (!trigger || !popover || !input) return;

  const MESES_SHORT = ["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"];
  let pickerYear = new Date().getFullYear();

  function syncLabel() {
    label.textContent = buildMonthLabel(input.value);
  }

  function renderPopover() {
    const selParts = (input.value || "").split("-");
    const selYear  = Number(selParts[0]) || 0;
    const selMonth = Number(selParts[1]) - 1;
    const now = new Date();

    popover.innerHTML = `
      <div class="mp-header">
        <button class="mp-nav" id="mpPrev">‹</button>
        <div class="mp-year">${pickerYear}</div>
        <button class="mp-nav" id="mpNext">›</button>
      </div>
      <div class="mp-grid">
        ${MESES_SHORT.map((m, i) => {
          const isSel = i === selMonth && pickerYear === selYear;
          const isCurrent = i === now.getMonth() && pickerYear === now.getFullYear();
          return `<div class="mp-month${isSel ? " selected" : ""}${isCurrent && !isSel ? " current-month" : ""}" data-month="${i}">${m}</div>`;
        }).join("")}
      </div>
    `;

    popover.querySelector("#mpPrev").addEventListener("click", () => { pickerYear--; renderPopover(); });
    popover.querySelector("#mpNext").addEventListener("click", () => { pickerYear++; renderPopover(); });
    popover.querySelectorAll(".mp-month").forEach(el => {
      el.addEventListener("click", () => {
        const m = String(Number(el.dataset.month) + 1).padStart(2, "0");
        input.value = `${pickerYear}-${m}`;
        input.dispatchEvent(new Event("change"));
        closePopover();
        syncLabel();
      });
    });
  }

  function openPopover() {
    const parts = (input.value || "").split("-");
    if (parts[0]) pickerYear = Number(parts[0]);
    renderPopover();
    popover.hidden = false;
    trigger.classList.add("open");
  }

  function closePopover() {
    popover.hidden = true;
    trigger.classList.remove("open");
  }

  trigger.addEventListener("click", () => {
    if (popover.hidden) openPopover(); else closePopover();
  });

  document.addEventListener("mousedown", (e) => {
    if (!trigger.contains(e.target) && !popover.contains(e.target)) closePopover();
  });

  input.addEventListener("change", syncLabel);
}

// ── Init ──────────────────────────────────────────────────────────────────────
async function init() {
  const hasSession = await ensureAuthenticatedSession();
  if (!hasSession) return;

  if (!SUPERVISION_ALLOWED_ROLES.has(state.context.rol)) {
    supervisionBlocked.hidden = false;
    supervisionMain.hidden = true;
    return;
  }

  supervisionBlocked.hidden = true;
  supervisionMain.hidden = false;
  syncSessionBadge();
  supervisionMonthlyDate.value = getCurrentMonthIso();
  initCustomSucursalSelect();
  initCustomMonthPicker();
  const monthLabelEl = document.getElementById("csMonthLabel");
  if (monthLabelEl) monthLabelEl.textContent = buildMonthLabel(supervisionMonthlyDate.value);
  await refreshSucursalesCatalog();
  renderSucursalOptions();
  setMode();
  initLeaderboardTabs();
  initKpiPopovers();
  initHourlyTooltipEvents();

  supervisionSucursal.addEventListener("change", fetchSupervision);
  supervisionMonthlyDate.addEventListener("change", fetchSupervision);
  supervisionRefreshButton.addEventListener("click", fetchSupervision);

  // Click en tabla o leaderboard → abre detalle individual
  supervisionReport.addEventListener("click", (event) => {
    const trigger = event.target.closest("[data-user-id]");
    if (!trigger || !state.currentPayload) return;
    const newId = Number(trigger.dataset.userId) || null;
    if (newId === state.selectedUserId) return;
    state.selectedUserId = newId;
    renderDetailPanel(state.currentPayload);
    // En móvil, hacer scroll al panel de detalle
    if (window.innerWidth < 1100) {
      userDetailPanel?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });

  await fetchSupervision();
}

init().catch(() => {
  redirectToMenu();
});
