/* ═══════════════════════
   Camiones  ·  v0.8.0
   ═══════════════════════ */

// ── Estado global ────────────────────────────────────
const state = {
  authToken:        "",
  session:          null,
  sucursales:       [],   // [{codigo, nombre}]
  camiones:         [],   // [{id, numeroCamion, tipoCamion, sucursalDestino, sucursalOrigen, capacidadPallets}]
  editingTruckId:   null,
  deletingTruckId:  null,
  addType:          "normal",
  searchQuery:      "",
  activeBlock:      "base",
};

// ── Referencias DOM ──────────────────────────────────
const trucksMain         = document.querySelector("#trucksMain");
const trucksBlocked      = document.querySelector("#trucksBlocked");
const trucksUserBadge    = document.querySelector("#trucksUserBadge");
const truckFilterSucursal= document.querySelector("#truckFilterSucursal");
const truckSearch        = document.querySelector("#truckSearch");
const truckCountBadge    = document.querySelector("#truckCountBadge");
const truckAddBtn        = document.querySelector("#truckAddBtn");

const truckAddStrip      = document.querySelector("#truckAddStrip");
const truckAddForm       = document.querySelector("#truckAddForm");
const addNumero          = document.querySelector("#addNumero");
const addTipo            = document.querySelector("#addTipo");
const addTypeNormal      = document.querySelector("#addTypeNormal");
const addTypeSpecial     = document.querySelector("#addTypeSpecial");
const addTypeCross       = document.querySelector("#addTypeCross");
const addDestinoCell     = document.querySelector("#addDestinoCell");
const addDestino         = document.querySelector("#addDestino");
const addOrigenCell      = document.querySelector("#addOrigenCell");
const addOrigen          = document.querySelector("#addOrigen");
const addPallets         = document.querySelector("#addPallets");
const addSaveBtn         = document.querySelector("#addSaveBtn");
const addSaveContinueBtn = document.querySelector("#addSaveContinueBtn");
const addCancelBtn       = document.querySelector("#addCancelBtn");
const addBatchToggle     = document.querySelector("#addBatchToggle");
const addBatch           = document.querySelector("#addBatch");
const addStatus          = document.querySelector("#addStatus");
const trucksGroupsContainer = document.querySelector("#trucksGroupsContainer");
const truckBlockTabs     = document.querySelector("#truckBlockTabs");
const trucksEmpty        = document.querySelector("#trucksEmpty");
const truckStatus        = document.querySelector("#truckStatus");

// ── Utilidades ───────────────────────────────────────
function cleanString(v) { return String(v || "").trim(); }
function escapeHtml(s) {
  return String(s || "")
    .replace(/&/g,"&amp;").replace(/</g,"&lt;")
    .replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}
function redirectToLogin() { window.location.replace("/login"); }

function compareTruckNumbers(a, b) {
  const n = s => { const v = parseInt(String(s||"0").replace(/\D/g,""), 10); return isNaN(v) ? 0 : v; };
  return n(a) - n(b);
}
function isAdminSession(session) {
  return session?.isAdmin === true || cleanString(session?.rol).toLowerCase() === "admin";
}
function roleIsManager(session) {
  const role = cleanString(session?.rol).toLowerCase();
  return session?.isAdmin === true || role === "admin" || role === "jefe";
}
function parseBatchNumbers(raw) {
  return Array.from(new Set(
    String(raw || "").split(/[\n,;]+/g).map(s => cleanString(s)).filter(Boolean)
  )).slice(0, 300);
}
function parseCapacidad(raw) {
  const v = Number(cleanString(raw));
  return Number.isFinite(v) && v > 0 ? Math.round(v) : null;
}
function getTruckTypeRank(tipoCamion) {
  if (tipoCamion === "normal") return 0;
  if (tipoCamion === "especial") return 1;
  if (tipoCamion === "cross_docking") return 2;
  return 3;
}
function getTruckTypeLabel(tipoCamion) {
  if (tipoCamion === "especial") return "Especial";
  if (tipoCamion === "cross_docking") return "CrossDocking";
  return "Base";
}
function getTruckTypeBadgeClass(tipoCamion) {
  if (tipoCamion === "especial") return "type-special";
  if (tipoCamion === "cross_docking") return "type-cd";
  return "type-normal";
}

// ── API ──────────────────────────────────────────────
async function requestApi(path, options = {}) {
  const res = await fetch(path, {
    headers: {
      "Content-Type": "application/json",
      ...(state.authToken ? { Authorization: `Bearer ${state.authToken}` } : {}),
      ...(options.headers || {}),
    },
    ...options,
  });
  let payload = {};
  try { payload = await res.json(); } catch { payload = {}; }
  if (res.status === 401) {
    window.MUESTRAS_SESSION?.clearSession?.();
    redirectToLogin();
    throw new Error("Sesión expirada");
  }
  if (!res.ok || payload?.ok === false) throw new Error(payload?.error || "Error en la solicitud");
  return payload;
}

async function ensureAuthenticatedSession() {
  const saved = window.MUESTRAS_SESSION?.loadSession?.();
  if (!saved?.token) { redirectToLogin(); return false; }
  state.authToken = saved.token;
  const payload = await requestApi("/api/auth/me", { method: "GET" });
  const normalized = window.MUESTRAS_SESSION?.normalizeSession?.(payload.session || {}) || payload.session;
  window.MUESTRAS_SESSION?.saveSession?.({ token: saved.token, session: normalized });
  state.session = normalized;
  return true;
}

// ── Cargar datos ─────────────────────────────────────
async function loadCamiones({ preserveFilter = false } = {}) {
  const prevFilter = preserveFilter ? cleanString(truckFilterSucursal.value).toUpperCase() : "";

  const payload = await requestApi("/api/admin/camiones", { method: "GET" });
  state.sucursales = Array.isArray(payload.sucursales) ? payload.sucursales : [];
  state.camiones   = Array.isArray(payload.camiones)   ? payload.camiones   : [];

  const isAdmin    = isAdminSession(state.session);
  const ownSucursal= cleanString(state.session?.sucursal).toUpperCase();

  // ─ Poblar filtro de sucursal ─
  truckFilterSucursal.innerHTML = state.sucursales
    .map(s => `<option value="${escapeHtml(s.codigo)}">${escapeHtml(s.codigo)} · ${escapeHtml(s.nombre)}</option>`)
    .join("");

  const targetFilter = prevFilter || ownSucursal || (state.sucursales[0]?.codigo || "");
  const matchedFilter = state.sucursales.find(s => s.codigo === targetFilter);
  truckFilterSucursal.value = matchedFilter ? targetFilter : (state.sucursales[0]?.codigo || "");

  if (!isAdmin && ownSucursal) {
    truckFilterSucursal.value = ownSucursal;
    truckFilterSucursal.disabled = true;
  }

  // ─ Poblar selects del panel de creación ─
  addDestino.innerHTML = state.sucursales
    .map(s => `<option value="${escapeHtml(s.codigo)}">${escapeHtml(s.codigo)} · ${escapeHtml(s.nombre)}</option>`)
    .join("");

  addOrigen.innerHTML = [
    `<option value="">— Seleccionar —</option>`,
    ...state.sucursales.map(s =>
      `<option value="${escapeHtml(s.codigo)}">${escapeHtml(s.codigo)} · ${escapeHtml(s.nombre)}</option>`)
  ].join("");

  // Default destino al filtro actual
  addDestino.value = truckFilterSucursal.value;

  // Ocultar destino para no-admin (su sucursal es fija)
  addDestinoCell.hidden = !isAdmin;

  renderTruckTable();
}

// ── Animación GSAP ───────────────────────────────────
function canRunGsap() {
  return Boolean(window.gsap) && !window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
}

// ── Datos por bloque ─────────────────────────────────
// sucursalDestino = sucursal dueña del camión
// sucursalOrigen  = sucursal receptora a la que va (solo CD)
function getBlockData(sucursal, query) {
  const match = t => !query || t.numeroCamion.toLowerCase().includes(query);
  const sort  = arr => [...arr].sort((a, b) => compareTruckNumbers(a.numeroCamion, b.numeroCamion));
  return {
    base:     sort(state.camiones.filter(t => t.sucursalDestino === sucursal && t.tipoCamion !== "cross_docking" && match(t))),
    saliente: sort(state.camiones.filter(t => t.sucursalDestino === sucursal && t.tipoCamion === "cross_docking" && match(t))),
    entrante: sort(state.camiones.filter(t => t.sucursalOrigen  === sucursal && t.tipoCamion === "cross_docking" && match(t))),
  };
}

// ── Renderizar bloques de camiones ───────────────────
function renderTruckTable(animated = false) {
  const sucursal = cleanString(truckFilterSucursal.value).toUpperCase();
  const data     = getBlockData(sucursal, state.searchQuery.toLowerCase());
  const total    = data.base.length + data.saliente.length + data.entrante.length;

  truckCountBadge.textContent = `${data[state.activeBlock]?.length ?? 0} camión${(data[state.activeBlock]?.length ?? 0) !== 1 ? "es" : ""}`;
  truckCountBadge.hidden = total === 0;

  const available = ["base", "saliente", "entrante"].filter(k => data[k].length > 0);
  if (!available.includes(state.activeBlock)) state.activeBlock = available[0] || "base";

  syncBlockTabs(data, available);
  const newHtml = buildActiveHtml(data);

  if (animated && canRunGsap()) {
    animateOut(trucksGroupsContainer.querySelectorAll(".truck-block"), -10,
      () => swapIn(newHtml, total));
  } else {
    swapIn(newHtml, total, false);
  }
}

// ── Cambiar bloque activo (tabs) ─────────────────────
function switchBlock(newKey) {
  if (newKey === state.activeBlock) return;
  const order = ["base", "saliente", "entrante"];
  const yOut  = order.indexOf(newKey) > order.indexOf(state.activeBlock) ? -12 : 12;
  const yIn   = -yOut;

  state.activeBlock = newKey;
  truckBlockTabs.querySelectorAll(".truck-block-tab").forEach(t =>
    t.classList.toggle("is-active", t.dataset.block === newKey));

  const sucursal = cleanString(truckFilterSucursal.value).toUpperCase();
  const data     = getBlockData(sucursal, state.searchQuery.toLowerCase());
  const total    = data.base.length + data.saliente.length + data.entrante.length;
  const newHtml  = buildActiveHtml(data);

  truckCountBadge.textContent = `${data[newKey]?.length ?? 0} camión${(data[newKey]?.length ?? 0) !== 1 ? "es" : ""}`;

  if (canRunGsap()) {
    animateOut(trucksGroupsContainer.querySelectorAll(".truck-block"), yOut,
      () => swapIn(newHtml, total, true, yIn));
  } else {
    swapIn(newHtml, total, false);
  }
}

// ── Tabs de navegación entre bloques ─────────────────
function syncBlockTabs(data, available) {
  if (available.length <= 1) {
    truckBlockTabs.hidden = true;
    return;
  }
  const labels = { base: "Camiones", saliente: "CD Saliente", entrante: "CD Entrante" };
  truckBlockTabs.hidden = false;
  truckBlockTabs.innerHTML = available.map(k => `
    <button class="truck-block-tab${k === state.activeBlock ? " is-active" : ""}"
      data-block="${k}" type="button">
      ${labels[k]}<span class="truck-tab-count">${data[k].length}</span>
    </button>`).join("");
}

// ── Helpers de animación ─────────────────────────────
function animateOut(blocks, yOut, onDone) {
  const arr = Array.from(blocks);
  if (!arr.length || !canRunGsap()) { onDone(); return; }
  gsap.killTweensOf(arr);
  gsap.timeline({ onComplete: onDone })
    .to(arr, { autoAlpha: 0, scale: 0.91, y: yOut, duration: 0.2, ease: "power3.in" });
}

function swapIn(html, total, animate = canRunGsap(), yIn = 16) {
  trucksGroupsContainer.innerHTML = html;
  trucksEmpty.hidden = total > 0;
  if (!animate) return;
  const blocks = trucksGroupsContainer.querySelectorAll(".truck-block");
  if (!blocks.length) return;
  gsap.killTweensOf(blocks);
  gsap.fromTo(blocks,
    { autoAlpha: 0, scale: 0.88, y: yIn },
    { autoAlpha: 1, scale: 1,    y: 0,   duration: 0.38, ease: "back.out(1.7)" });
}

// ── HTML de bloque activo ────────────────────────────
function buildActiveHtml(data) {
  const cfg = { base: "Origen CD", saliente: "Destino", entrante: "Origen" };
  const rows = data[state.activeBlock] || [];
  return rows.length ? buildBlockHtml(rows, state.activeBlock, cfg[state.activeBlock]) : "";
}

function buildBlockHtml(trucks, blockType, originHeader) {
  const config = {
    base:     "Camiones",
    saliente: "CrossDocking saliente",
    entrante: "CrossDocking entrante",
  };
  const rows = trucks.map(t => rowHtml(t, blockType)).join("");
  return `
    <div class="truck-block" data-block="${blockType}">
      <div class="trucks-table-wrap">
        <table class="trucks-table" aria-label="${config[blockType]}">
          <thead>
            <tr>
              <th class="col-num">Número</th>
              <th class="col-type">Tipo</th>
              <th class="col-pallets">Pallets</th>
              <th class="col-origen">${originHeader}</th>
              <th class="col-actions" aria-label="Acciones"></th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>`;
}

function rowHtml(truck, context = "base") {
  if (state.editingTruckId  === truck.id) return editRowHtml(truck);
  if (state.deletingTruckId === truck.id) return deleteConfirmRowHtml(truck);
  return viewRowHtml(truck, context);
}

// ── Fila: vista normal ───────────────────────────────
function viewRowHtml(truck, context = "base") {
  const isCd = truck.tipoCamion === "cross_docking";
  const isSpecial = truck.tipoCamion === "especial";

  const typeBadge = `
    <span class="type-badge ${getTruckTypeBadgeClass(truck.tipoCamion)}">${escapeHtml(getTruckTypeLabel(truck.tipoCamion))}</span>
  `;

  const palletsBadge = truck.capacidadPallets !== null && truck.capacidadPallets !== undefined
    ? `<span class="pallets-value">${truck.capacidadPallets}</span>`
    : `<span class="pallets-missing" title="Sin capacidad configurada">—</span>`;

  // saliente: muestra sucursalOrigen (la receptora a donde va el CD)
  // entrante: muestra sucursalDestino (la sucursal dueña que envía el CD)
  const routeVal = context === "entrante" ? truck.sucursalDestino : truck.sucursalOrigen;
  const origenCell = isCd && routeVal
    ? `<span class="origen-badge">${escapeHtml(routeVal)}</span>`
    : `<span class="cell-muted">—</span>`;
  const specialButton = isCd
    ? ""
    : `
      <button class="row-btn row-btn--special ${isSpecial ? "is-active" : ""}" type="button"
        data-action="toggle-special" data-next-type="${isSpecial ? "normal" : "especial"}" data-id="${truck.id}"
        title="${isSpecial ? `Volver a Base ${escapeHtml(truck.numeroCamion)}` : `Marcar como Especial ${escapeHtml(truck.numeroCamion)}`}">
        ${isSpecial ? "Volver base" : "Hacer especial"}
      </button>
    `;

  return `
    <tr class="truck-row" data-id="${truck.id}">
      <td class="col-num"><span class="truck-num">${escapeHtml(truck.numeroCamion)}</span></td>
      <td class="col-type">${typeBadge}</td>
      <td class="col-pallets">${palletsBadge}</td>
      <td class="col-origen">${origenCell}</td>
      <td class="col-actions">
        <div class="row-actions">
          ${specialButton}
          <button class="row-btn row-btn--edit" type="button"
            data-action="edit" data-id="${truck.id}" title="Editar camión ${escapeHtml(truck.numeroCamion)}">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
            </svg>
            Editar
          </button>
          <button class="row-btn row-btn--delete" type="button"
            data-action="delete" data-id="${truck.id}"
            aria-label="Eliminar camión ${escapeHtml(truck.numeroCamion)}" title="Eliminar">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
              <path d="M10 11v6"/><path d="M14 11v6"/>
              <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
            </svg>
          </button>
        </div>
      </td>
    </tr>`;
}

// ── Fila: modo edición inline ────────────────────────
function editRowHtml(truck) {
  const isCd = truck.tipoCamion === "cross_docking";
  const isSpecial = truck.tipoCamion === "especial";

  const origenOptions = state.sucursales
    .map(s => `<option value="${escapeHtml(s.codigo)}" ${s.codigo === truck.sucursalOrigen ? "selected" : ""}>${escapeHtml(s.codigo)}</option>`)
    .join("");

  const palletsVal = truck.capacidadPallets !== null && truck.capacidadPallets !== undefined
    ? truck.capacidadPallets : "";

  return `
    <tr class="truck-row is-editing" data-id="${truck.id}">
      <td class="col-num">
        <input class="table-input" id="edit-numero-${truck.id}" type="text"
          value="${escapeHtml(truck.numeroCamion)}" maxlength="50" placeholder="Número"
          data-action="edit-input" />
      </td>
      <td class="col-type">
        <div class="type-pills">
          <button type="button" class="type-pill ${!isCd && !isSpecial ? "is-active" : ""}"
            data-action="edit-type" data-type="normal" data-id="${truck.id}">Base</button>
          <button type="button" class="type-pill ${isSpecial ? "is-active" : ""}"
            data-action="edit-type" data-type="especial" data-id="${truck.id}">Especial</button>
          <button type="button" class="type-pill ${isCd ? "is-active" : ""}"
            data-action="edit-type" data-type="cross_docking" data-id="${truck.id}">CD</button>
        </div>
        <input type="hidden" id="edit-tipo-${truck.id}" value="${escapeHtml(truck.tipoCamion || "normal")}" />
      </td>
      <td class="col-pallets">
        <input class="table-input table-input--narrow" id="edit-pallets-${truck.id}"
          type="number" min="1" max="999" value="${palletsVal}" placeholder="—"
          data-action="edit-input" />
      </td>
      <td class="col-origen">
        <select class="table-select" id="edit-origen-${truck.id}" ${!isCd ? "disabled" : ""}>
          <option value="">—</option>
          ${origenOptions}
        </select>
      </td>
      <td class="col-actions">
        <div class="row-actions">
          <button class="row-btn row-btn--save" type="button"
            data-action="save-edit" data-id="${truck.id}">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
            Guardar
          </button>
          <button class="row-btn row-btn--cancel" type="button"
            data-action="cancel-edit" data-id="${truck.id}">Cancelar</button>
        </div>
      </td>
    </tr>`;
}

// ── Fila: confirmar eliminación ──────────────────────
function deleteConfirmRowHtml(truck) {
  return `
    <tr class="truck-row is-deleting" data-id="${truck.id}">
      <td class="col-num"><span class="truck-num">${escapeHtml(truck.numeroCamion)}</span></td>
      <td class="col-delete-msg" colspan="3">
        <span class="delete-confirm-text">¿Eliminar este camión?</span>
      </td>
      <td class="col-actions">
        <div class="row-actions">
          <button class="row-btn row-btn--danger" type="button"
            data-action="confirm-delete" data-id="${truck.id}">Sí, eliminar</button>
          <button class="row-btn row-btn--cancel" type="button"
            data-action="cancel-delete" data-id="${truck.id}">No</button>
        </div>
      </td>
    </tr>`;
}

// ── Manejo de eventos en la tabla (delegación) ────────
async function handleTableClick(e) {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;

  const action = btn.dataset.action;
  const id     = Number(btn.dataset.id ?? btn.closest("tr[data-id]")?.dataset.id ?? 0);
  if (!action) return;

  // Editar type dentro de la fila de edición
  if (action === "edit-type") {
    const tipo = btn.dataset.type;
    const row  = btn.closest("tr[data-id]");
    if (!row) return;
    const tipoInput    = row.querySelector(`#edit-tipo-${id}`);
    const origenSelect = row.querySelector(`#edit-origen-${id}`);
    if (tipoInput) tipoInput.value = tipo;
    row.querySelectorAll(".type-pill").forEach(b =>
      b.classList.toggle("is-active", b.dataset.type === tipo)
    );
    if (origenSelect) origenSelect.disabled = tipo !== "cross_docking";
    return;
  }

  if (action === "edit") {
    if (state.editingTruckId !== null && state.editingTruckId !== id) cancelEditOrDelete();
    state.editingTruckId  = id;
    state.deletingTruckId = null;
    renderTruckTable();
    requestAnimationFrame(() => {
      document.querySelector(`#edit-numero-${id}`)?.focus();
    });
    return;
  }

  if (action === "toggle-special") {
    await quickChangeTruckType(id, cleanString(btn.dataset.nextType) || "normal", btn);
    return;
  }

  if (action === "save-edit") {
    await saveEditRow(id);
    return;
  }

  if (action === "cancel-edit") {
    cancelEditOrDelete();
    return;
  }

  if (action === "delete") {
    if (state.editingTruckId !== null) cancelEditOrDelete();
    state.deletingTruckId = id;
    state.editingTruckId  = null;
    renderTruckTable();
    return;
  }

  if (action === "confirm-delete") {
    await executeDelete(id);
    return;
  }

  if (action === "cancel-delete") {
    cancelEditOrDelete();
    return;
  }
}

function handleTableKeydown(e) {
  // Escape: cancelar edición o confirmación de borrado
  if (e.key === "Escape" &&
    (state.editingTruckId !== null || state.deletingTruckId !== null)) {
    cancelEditOrDelete();
    return;
  }
  // Enter en un input de la fila de edición: guardar
  if (e.key === "Enter" && state.editingTruckId !== null &&
    e.target.matches(".table-input")) {
    e.preventDefault();
    saveEditRow(state.editingTruckId);
  }
}

function cancelEditOrDelete() {
  state.editingTruckId  = null;
  state.deletingTruckId = null;
  renderTruckTable();
}

async function quickChangeTruckType(truckId, nextType, triggerBtn) {
  const truck = state.camiones.find((item) => item.id === truckId);
  if (!truck || truck.tipoCamion === "cross_docking") return;

  const normalizedNextType = nextType === "especial" ? "especial" : "normal";
  if (triggerBtn) {
    triggerBtn.disabled = true;
    triggerBtn.textContent = normalizedNextType === "especial" ? "Marcando…" : "Actualizando…";
  }

  try {
    await requestApi("/api/admin/camiones", {
      method: "PUT",
      body: JSON.stringify({
        id: truckId,
        numeroCamion: truck.numeroCamion,
        tipoCamion: normalizedNextType,
        sucursalDestino: truck.sucursalDestino,
        sucursalOrigen: "",
        capacidadPallets: truck.capacidadPallets,
      }),
    });
    setStatus(
      normalizedNextType === "especial"
        ? `Camión ${truck.numeroCamion} marcado como Especial.`
        : `Camión ${truck.numeroCamion} volvió a Base.`
    );
    await loadCamiones({ preserveFilter: true });
  } catch (error) {
    setStatus(error.message || "No se pudo actualizar el tipo de camión.", true);
    if (triggerBtn) {
      triggerBtn.disabled = false;
      triggerBtn.textContent = normalizedNextType === "especial" ? "Hacer especial" : "Volver base";
    }
  }
}

// ── Guardar edición inline ───────────────────────────
async function saveEditRow(truckId) {
  const truck = state.camiones.find(t => t.id === truckId);
  if (!truck) return;
  const row = trucksGroupsContainer.querySelector(`tr[data-id="${truckId}"]`);
  if (!row) return;

  const numero  = cleanString(row.querySelector(`#edit-numero-${truckId}`)?.value);
  const tipo    = cleanString(row.querySelector(`#edit-tipo-${truckId}`)?.value) || "normal";
  const pallets = parseCapacidad(row.querySelector(`#edit-pallets-${truckId}`)?.value);
  const origen  = cleanString(row.querySelector(`#edit-origen-${truckId}`)?.value);

  if (!numero) {
    row.querySelector(`#edit-numero-${truckId}`)?.focus();
    setStatus("El número de camión es obligatorio.", true);
    return;
  }

  const saveBtn = row.querySelector("[data-action='save-edit']");
  if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = "Guardando…"; }

  try {
    await requestApi("/api/admin/camiones", {
      method: "PUT",
      body: JSON.stringify({
        id:               truckId,
        numeroCamion:     numero,
        tipoCamion:       tipo,
        sucursalDestino:  truck.sucursalDestino,
        sucursalOrigen:   tipo === "cross_docking" ? origen : "",
        capacidadPallets: pallets,
      }),
    });
    setStatus("Camión actualizado correctamente.");
    state.editingTruckId = null;
    await loadCamiones({ preserveFilter: true });

    // Flash de confirmación en la fila actualizada
    if (canRunGsap()) {
      const saved = trucksGroupsContainer.querySelector(`tr[data-id="${truckId}"]`);
      if (saved) {
        gsap.fromTo(saved,
          { backgroundColor: "#dcfce7", y: -4, opacity: 0 },
          { backgroundColor: "transparent", y: 0, opacity: 1,
            duration: 0.45, ease: "back.out(2.5)", clearProps: "backgroundColor,y,opacity" });
      }
    }
  } catch (err) {
    setStatus(err.message || "No se pudo actualizar.", true);
    if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = "Guardar"; }
  }
}

// ── Eliminar ─────────────────────────────────────────
async function executeDelete(truckId) {
  const row = trucksGroupsContainer.querySelector(`tr[data-id="${truckId}"]`);
  const confirmBtn = row?.querySelector("[data-action='confirm-delete']");
  if (confirmBtn) { confirmBtn.disabled = true; confirmBtn.textContent = "Eliminando…"; }

  try {
    await requestApi("/api/admin/camiones", {
      method: "DELETE",
      body: JSON.stringify({ id: truckId }),
    });
    setStatus("Camión eliminado correctamente.");
    state.deletingTruckId = null;

    // Animar fila hacia afuera antes de recargar
    if (canRunGsap() && row) {
      await new Promise(resolve => {
        gsap.timeline({ onComplete: resolve })
          .to(row.querySelectorAll("td"), {
            color: "transparent", duration: 0.12, ease: "power2.in",
          })
          .to(row, {
            scaleX: 0.88, x: 40, autoAlpha: 0,
            transformOrigin: "right center",
            duration: 0.26, ease: "power3.in",
          }, "<0.06");
      });
    }

    await loadCamiones({ preserveFilter: true });
  } catch (err) {
    setStatus(err.message || "No se pudo eliminar.", true);
    if (confirmBtn) { confirmBtn.disabled = false; confirmBtn.textContent = "Sí, eliminar"; }
  }
}

// ── Panel de creación rápida ─────────────────────────
function openAddPanel() {
  addNumero.value  = "";
  addPallets.value = "";
  addBatch.value   = "";
  addBatch.hidden  = true;
  addBatchToggle.textContent = "▶ Cargar múltiples números";
  addStatus.hidden = true;
  state.addType = "normal";
  syncAddType();
  addDestino.value = truckFilterSucursal.value;
  truckAddStrip.hidden = false;
  truckAddBtn.textContent = "✕ Cancelar";
  truckAddBtn.classList.add("is-open");
  requestAnimationFrame(() => addNumero.focus());
}

function closeAddPanel() {
  truckAddStrip.hidden = true;
  addStatus.hidden     = true;
  truckAddBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Nuevo camión`;
  truckAddBtn.classList.remove("is-open");
}

function syncAddType() {
  const isCd = state.addType === "cross_docking";
  addTipo.value = state.addType;
  addTypeNormal.classList.toggle("is-active", state.addType === "normal");
  addTypeSpecial.classList.toggle("is-active", state.addType === "especial");
  addTypeCross.classList.toggle("is-active",   isCd);
  addOrigenCell.hidden = !isCd;
}

// ── Guardar nuevo camión ─────────────────────────────
async function saveNewTruck(event) {
  event.preventDefault();
  const mode  = event.submitter?.dataset?.mode === "continue" ? "continue" : "normal";
  const tipo  = state.addType;
  const batch = addBatch.hidden ? "" : addBatch.value;
  const batchNumbers = parseBatchNumbers(batch);
  const single       = cleanString(addNumero.value);
  const numbers      = batchNumbers.length ? batchNumbers : (single ? [single] : []);

  if (!numbers.length) {
    showAddStatus("Escribe al menos un número de camión.", true);
    addNumero.focus();
    return;
  }

  const sucursalDestino = isAdminSession(state.session)
    ? cleanString(addDestino.value)
    : cleanString(state.session?.sucursal);

  if (!sucursalDestino) {
    showAddStatus("Selecciona la sucursal destino.", true);
    return;
  }

  const sucursalOrigen = tipo === "cross_docking" ? cleanString(addOrigen.value) : "";
  if (tipo === "cross_docking" && !sucursalOrigen) {
    showAddStatus("Selecciona la sucursal origen para CrossDocking.", true);
    return;
  }

  const capacidadPallets = parseCapacidad(addPallets.value);

  addSaveBtn.disabled = addSaveContinueBtn.disabled = true;
  addSaveBtn.textContent = "Guardando…";

  try {
    let okCount = 0;
    for (const numero of numbers) {
      await requestApi("/api/admin/camiones", {
        method: "POST",
        body: JSON.stringify({
          numeroCamion: numero,
          tipoCamion:   tipo,
          sucursalDestino,
          sucursalOrigen,
          capacidadPallets,
        }),
      });
      okCount++;
    }

    const msg = okCount === 1
      ? "Camión guardado correctamente."
      : `${okCount} camiones guardados correctamente.`;
    setStatus(msg);

    // Cambiar filtro a la sucursal donde se guardó
    if (truckFilterSucursal.value !== sucursalDestino &&
        state.sucursales.some(s => s.codigo === sucursalDestino)) {
      truckFilterSucursal.value = sucursalDestino;
    }

    await loadCamiones({ preserveFilter: true });

    if (mode === "continue") {
      addNumero.value = "";
      addBatch.value  = "";
      showAddStatus(msg, false);
      addNumero.focus();
    } else {
      closeAddPanel();
    }
  } catch (err) {
    showAddStatus(err.message || "No se pudo guardar.", true);
  } finally {
    addSaveBtn.disabled = addSaveContinueBtn.disabled = false;
    addSaveBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg> Guardar`;
  }
}

// ── Mensajes de estado ───────────────────────────────
let _statusTimer = null;
function setStatus(msg, isError = false) {
  truckStatus.textContent  = msg;
  truckStatus.style.color  = isError ? "var(--accent)" : "";
  truckStatus.hidden       = false;
  clearTimeout(_statusTimer);
  _statusTimer = setTimeout(() => { truckStatus.hidden = true; }, 4500);
}

function showAddStatus(msg, isError = false) {
  addStatus.textContent = msg;
  addStatus.style.color = isError ? "var(--accent)" : "var(--muted)";
  addStatus.hidden      = false;
}

// ── Badge de usuario ─────────────────────────────────
function renderUserBadge() {
  if (!state.session) return;
  const scope = state.session.sucursalNombre || state.session.sucursal || "Global";
  trucksUserBadge.textContent = `${state.session.nombre || "Usuario"} · ${state.session.rol || "admin"} · ${scope}`;
  trucksUserBadge.hidden = false;
}

// ── Bootstrap ────────────────────────────────────────
async function init() {
  const hasSession = await ensureAuthenticatedSession().catch(() => false);
  if (!hasSession) return;

  if (!roleIsManager(state.session)) {
    trucksBlocked.hidden = false;
    trucksMain.hidden    = true;
    return;
  }

  renderUserBadge();
  trucksMain.hidden    = false;
  trucksBlocked.hidden = true;

  // ─ Filtro de sucursal ─
  truckFilterSucursal.addEventListener("change", () => {
    state.editingTruckId  = null;
    state.deletingTruckId = null;
    state.activeBlock     = "base";
    addDestino.value = truckFilterSucursal.value;
    renderTruckTable(true);
  });

  truckBlockTabs.addEventListener("click", e => {
    const tab = e.target.closest("[data-block]");
    if (tab) switchBlock(tab.dataset.block);
  });

  // ─ Búsqueda ─
  truckSearch.addEventListener("input", () => {
    state.searchQuery = cleanString(truckSearch.value);
    renderTruckTable();
  });

  // ─ Botón de añadir ─
  truckAddBtn.addEventListener("click", () => {
    if (!truckAddStrip.hidden) {
      closeAddPanel();
    } else {
      state.editingTruckId  = null;
      state.deletingTruckId = null;
      openAddPanel();
    }
  });

  // ─ Formulario de creación ─
  truckAddForm.addEventListener("submit", saveNewTruck);
  addCancelBtn.addEventListener("click", closeAddPanel);

  // ─ Toggle de tipo en el panel de creación ─
  addTypeNormal.addEventListener("click", () => { state.addType = "normal";        syncAddType(); });
  addTypeSpecial.addEventListener("click", () => { state.addType = "especial";     syncAddType(); });
  addTypeCross.addEventListener( "click", () => { state.addType = "cross_docking"; syncAddType(); });

  // ─ Toggle de carga múltiple ─
  addBatchToggle.addEventListener("click", () => {
    const nowVisible = !addBatch.hidden;
    addBatch.hidden = nowVisible;
    addBatchToggle.textContent = nowVisible
      ? "▶ Cargar múltiples números"
      : "▼ Ocultar carga múltiple";
    if (!nowVisible) addBatch.focus();
  });

  // ─ Escape en el panel de creación ─
  truckAddForm.addEventListener("keydown", e => {
    if (e.key === "Escape") closeAddPanel();
  });

  // ─ Delegación de eventos en la tabla ─
  trucksGroupsContainer.addEventListener("click",   handleTableClick);
  trucksGroupsContainer.addEventListener("keydown", handleTableKeydown);

  await loadCamiones();
}

init().catch(() => redirectToLogin());
