/* ═══════════════════════
   Usuarios  ·  v0.7.0
   ═══════════════════════ */

// ── Constantes ───────────────────────────────────────
const ROLE_LABELS = {
  expedicion: "Expedición",
  jefe: "Jefe sucursal",
  admin: "Admin",
};

const ROLE_CLASS = {
  expedicion: "role-expedicion",
  jefe: "role-jefe",
  admin: "role-admin",
};

// ── Estado global ────────────────────────────────────
const state = {
  authToken:      "",
  session:        null,
  selfData:       null,    // datos del admin/jefe logueado
  users:          [],
  roles:          [],
  sucursales:     [],
  editingUserId:  null,
  deletingUserId: null,
  searchQuery:    "",
  filterSucursal: "",
};

// ── Referencias DOM ──────────────────────────────────
const usersMain           = document.querySelector("#usersMain");
const usersBlocked        = document.querySelector("#usersBlocked");
const usersBlockedTitle   = document.querySelector("#usersBlockedTitle");
const usersBlockedMessage = document.querySelector("#usersBlockedMessage");
const usersScope          = document.querySelector("#usersScope");
const usersUserBadge      = document.querySelector("#usersUserBadge");
const selfEditBtn         = document.querySelector("#selfEditBtn");

const userFilterSucursal  = document.querySelector("#userFilterSucursal");
const userSearch          = document.querySelector("#userSearch");
const userCountBadge      = document.querySelector("#userCountBadge");
const userAddBtn          = document.querySelector("#userAddBtn");

// Add strip
const userAddStrip  = document.querySelector("#userAddStrip");
const userAddForm   = document.querySelector("#userAddForm");
const addNombre     = document.querySelector("#addNombre");
const addUsername   = document.querySelector("#addUsername");
const addRol        = document.querySelector("#addRol");
const addSucursal   = document.querySelector("#addSucursal");
const addSucursalCell = document.querySelector("#addSucursalCell");
const addPassword   = document.querySelector("#addPassword");
const addSaveBtn    = document.querySelector("#addSaveBtn");
const addCancelBtn  = document.querySelector("#addCancelBtn");
const addStatus     = document.querySelector("#addStatus");

// Self edit strip
const selfEditStrip       = document.querySelector("#selfEditStrip");
const selfEditForm        = document.querySelector("#selfEditForm");
const selfNombre          = document.querySelector("#selfNombre");
const selfUsername        = document.querySelector("#selfUsername");
const selfCurrentPassword = document.querySelector("#selfCurrentPassword");
const selfNewPassword     = document.querySelector("#selfNewPassword");
const selfSaveBtn         = document.querySelector("#selfSaveBtn");
const selfCancelBtn       = document.querySelector("#selfCancelBtn");
const selfStatus          = document.querySelector("#selfStatus");

// Table
const usersTableBody = document.querySelector("#usersTableBody");
const usersEmpty     = document.querySelector("#usersEmpty");
const usersStatusEl  = document.querySelector("#usersStatus");

// Modal
const usersModal             = document.querySelector("#usersModal");
const usersModalBackdrop     = document.querySelector("#usersModalBackdrop");
const usersModalEyebrow      = document.querySelector("#usersModalEyebrow");
const usersModalTitle        = document.querySelector("#usersModalTitle");
const usersModalMessage      = document.querySelector("#usersModalMessage");
const usersModalReadonlyField= document.querySelector("#usersModalReadonlyField");
const usersModalReadonlyLabel= document.querySelector("#usersModalReadonlyLabel");
const usersModalReadonly     = document.querySelector("#usersModalReadonly");
const usersModalStatus       = document.querySelector("#usersModalStatus");
const usersModalCopyButton   = document.querySelector("#usersModalCopyButton");
const usersModalCopyFullButton = document.querySelector("#usersModalCopyFullButton");
const usersModalCancel       = document.querySelector("#usersModalCancel");
const usersModalConfirm      = document.querySelector("#usersModalConfirm");

let usersModalResolver = null;

// ── Utilidades ───────────────────────────────────────
function cleanString(v) { return String(v || "").trim(); }
function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function getRoleLabel(role) {
  const norm = cleanString(role).toLowerCase();
  return ROLE_LABELS[norm] || cleanString(role);
}
function getRoleClass(role) {
  const norm = cleanString(role).toLowerCase();
  return ROLE_CLASS[norm] || "role-expedicion";
}
function isAdminSession(session) {
  return session?.isAdmin === true || cleanString(session?.rol).toLowerCase() === "admin";
}
function isUsersManager(session) {
  const role = cleanString(session?.rol).toLowerCase();
  return session?.isAdmin === true || role === "admin" || role === "jefe";
}
function redirectToLogin() {
  const next = encodeURIComponent(`${window.location.pathname}${window.location.search}`);
  window.location.replace(`/login?next=${next}`);
}
function formatDate(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("es-CL", { dateStyle: "short", timeStyle: "short" }).format(d);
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
  if (normalized?.mustChangePassword && !normalized?.isAdmin) {
    window.location.replace("/menu");
    return false;
  }
  return true;
}

// ── Modal ────────────────────────────────────────────
function closeUsersModal(result = { confirmed: false }) {
  usersModal.hidden = true;
  if (usersModalResolver) {
    const r = usersModalResolver;
    usersModalResolver = null;
    r(result);
  }
}

async function openUsersModal(options = {}) {
  if (!usersModal) return { confirmed: false };
  usersModalEyebrow.textContent      = options.eyebrow || "Acción";
  usersModalTitle.textContent        = options.title || "Confirmar acción";
  usersModalMessage.textContent      = options.message || "";
  usersModalConfirm.textContent      = options.confirmText || "Confirmar";
  usersModalCancel.textContent       = options.cancelText || "Cancelar";
  usersModalCancel.hidden            = options.showCancel === false;
  usersModalCopyButton.hidden        = options.showCopy !== true;
  if (usersModalCopyFullButton) {
    usersModalCopyFullButton.hidden = options.showCopyFull !== true;
    usersModalCopyFullButton.dataset.copyValue = options.copyFullValue || "";
  }
  usersModalReadonlyField.hidden     = options.showReadonly !== true;
  usersModalStatus.hidden            = true;
  usersModalStatus.textContent       = "";
  usersModalReadonlyLabel.textContent = options.readonlyLabel || "Dato";
  usersModalReadonly.value           = options.readonlyValue || "";
  usersModal.hidden                  = false;
  setTimeout(() => (options.showReadonly ? usersModalReadonly : usersModalConfirm).focus(), 0);
  return new Promise(resolve => { usersModalResolver = resolve; });
}

// ── Cargar datos ─────────────────────────────────────
async function loadUsers({ preserveFilter = false } = {}) {
  const prevFilter = preserveFilter ? cleanString(userFilterSucursal.value).toUpperCase() : "";

  const payload = await requestApi("/api/auth/users", { method: "GET" });
  state.roles     = Array.isArray(payload.roles)     ? payload.roles     : [];
  state.sucursales= Array.isArray(payload.sucursales) ? payload.sucursales: [];
  state.users     = Array.isArray(payload.users)     ? payload.users     : [];
  state.selfData  = payload.self || null;

  const isAdmin = isAdminSession(state.session);
  const ownCode = cleanString(state.session?.sucursal).toUpperCase();

  // Poblar selects del add strip
  addRol.innerHTML = state.roles
    .filter(r => !isAdmin ? r.codigo !== "admin" : true)
    .map(r => `<option value="${escapeHtml(r.codigo)}">${escapeHtml(r.nombre)}</option>`)
    .join("");

  addSucursal.innerHTML = state.sucursales
    .map(s => `<option value="${escapeHtml(s.codigo)}">${escapeHtml(s.codigo)} · ${escapeHtml(s.nombre)}</option>`)
    .join("");

  // Filtro de sucursal en toolbar
  userFilterSucursal.innerHTML = (isAdmin
    ? [{ codigo: "", nombre: "Todas las sucursales" }, ...state.sucursales]
    : state.sucursales
  ).map(s => `<option value="${escapeHtml(s.codigo)}">${s.codigo ? `${escapeHtml(s.codigo)} · ${escapeHtml(s.nombre)}` : escapeHtml(s.nombre)}</option>`)
   .join("");

  if (!isAdmin && ownCode) {
    userFilterSucursal.value    = ownCode;
    userFilterSucursal.disabled = true;
    state.filterSucursal        = ownCode;
    addSucursal.value           = ownCode;
    addSucursalCell.hidden      = true;
  } else {
    userFilterSucursal.disabled = false;
    addSucursalCell.hidden      = false;
    const targetFilter = prevFilter || state.filterSucursal || "";
    userFilterSucursal.value = targetFilter;
    state.filterSucursal = targetFilter;
    if (!preserveFilter && addSucursal.options.length) {
      addSucursal.value = addSucursal.options[0]?.value || "";
    }
  }

  // Scope text
  usersScope.textContent = isAdmin
    ? `Admin activo: ${state.selfData?.username || state.session?.username || "admin"}. Gestión de usuarios por sucursal.`
    : `Jefe activo: ${state.selfData?.username || state.session?.username || "jefe"}. Gestión de usuarios de tu sucursal.`;

  // Self-edit strip: pre-fill datos
  if (state.selfData) {
    selfNombre.value   = state.selfData.nombre || "";
    selfUsername.value = state.selfData.username || "";
    selfCurrentPassword.value = "";
    selfNewPassword.value = "";
  }

  renderUsersTable();
}

// ── Renderizar tabla ─────────────────────────────────
function renderUsersTable() {
  const query   = state.searchQuery.toLowerCase();
  const sucFilt = state.filterSucursal.toUpperCase();

  let rows = state.users.filter(u => {
    if (sucFilt && u.sucursal !== sucFilt) return false;
    if (query) {
      const haystack = `${u.nombre} ${u.username}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });

  // Ordenar: activos primero, luego por nombre
  rows.sort((a, b) => {
    if (a.activo !== b.activo) return a.activo ? -1 : 1;
    return cleanString(a.nombre).localeCompare(cleanString(b.nombre), "es");
  });

  userCountBadge.textContent = `${rows.length} usuario${rows.length !== 1 ? "s" : ""}`;
  userCountBadge.hidden = rows.length === 0;

  if (!rows.length) {
    usersTableBody.innerHTML = "";
    usersEmpty.hidden = false;
    return;
  }
  usersEmpty.hidden = true;
  usersTableBody.innerHTML = rows.map(u => rowHtml(u)).join("");
}

function rowHtml(user) {
  if (state.editingUserId  === user.id) return editRowHtml(user);
  if (state.deletingUserId === user.id) return deleteConfirmRowHtml(user);
  return viewRowHtml(user);
}

// ── Fila: vista normal ───────────────────────────────
function viewRowHtml(user) {
  const rolClass = getRoleClass(user.rol);
  const rolLabel = getRoleLabel(user.rol);

  // Estado badges
  const estadoBadges = [];
  if (user.activo) {
    estadoBadges.push(`<span class="estado-badge estado-activo">Activo</span>`);
  } else {
    estadoBadges.push(`<span class="estado-badge estado-inactivo">Inactivo</span>`);
  }
  if (user.lockedAt) {
    estadoBadges.push(`<span class="estado-badge estado-locked">Bloqueado</span>`);
  }
  if (user.mustChangePassword) {
    estadoBadges.push(`<span class="estado-badge estado-must-change">🔑 Cambio pendiente</span>`);
  }

  // Botones de acción
  const unlockBtn = user.lockedAt
    ? `<button class="row-btn row-btn--unlock" type="button" data-action="unlock" data-id="${user.id}" data-name="${escapeHtml(user.nombre)}" title="Desbloquear">
         <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>
         Desbloquear
       </button>`
    : "";

  const updatedStr = user.updatedAt ? `<div class="user-last-updated">${escapeHtml(formatDate(user.updatedAt))}</div>` : "";

  return `
    <tr class="user-row${user.activo ? "" : " is-inactive"}" data-id="${user.id}">
      <td class="col-nombre">
        <div class="user-name">${escapeHtml(user.nombre)}</div>
        ${updatedStr}
      </td>
      <td class="col-username">
        <span class="user-handle">@${escapeHtml(user.username)}</span>
      </td>
      <td class="col-rol">
        <span class="role-badge ${rolClass}">${escapeHtml(rolLabel)}</span>
      </td>
      <td class="col-sucursal">
        <div class="suc-cell">
          <span class="suc-code">${escapeHtml(user.sucursal)}</span>
          <div class="suc-name">${escapeHtml(user.sucursalNombre || "")}</div>
        </div>
      </td>
      <td class="col-estado">
        <div class="estado-badges">${estadoBadges.join("")}</div>
      </td>
      <td class="col-actions">
        <div class="row-actions">
          <button class="row-btn row-btn--edit" type="button"
            data-action="edit" data-id="${user.id}" title="Editar usuario">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            Editar
          </button>
          <button class="row-btn row-btn--keypass" type="button"
            data-action="temp-password" data-id="${user.id}" data-name="${escapeHtml(user.nombre)}" title="Generar clave temporal">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="15" r="4"/><line x1="12" y1="12" x2="22" y2="2"/><line x1="19" y1="5" x2="21" y2="7"/><line x1="15" y1="9" x2="17" y2="11"/></svg>
            Clave
          </button>
          ${unlockBtn}
          <button class="row-btn row-btn--delete" type="button"
            data-action="delete" data-id="${user.id}" aria-label="Eliminar ${escapeHtml(user.nombre)}" title="Eliminar">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
          </button>
        </div>
      </td>
    </tr>`;
}

// ── Fila: modo edición inline ────────────────────────
function editRowHtml(user) {
  const isAdmin = isAdminSession(state.session);

  const rolOptions = state.roles
    .filter(r => !isAdmin ? r.codigo !== "admin" : true)
    .map(r => `<option value="${escapeHtml(r.codigo)}" ${r.codigo === user.rol ? "selected" : ""}>${escapeHtml(r.nombre)}</option>`)
    .join("");

  const sucOptions = state.sucursales
    .map(s => `<option value="${escapeHtml(s.codigo)}" ${s.codigo === user.sucursal ? "selected" : ""}>${escapeHtml(s.codigo)} · ${escapeHtml(s.nombre)}</option>`)
    .join("");

  const sucField = `
    <div class="edit-field" ${!isAdmin ? 'style="display:none"' : ""}>
      <label class="edit-label" for="edit-suc-${user.id}">Sucursal</label>
      <select class="table-select" id="edit-suc-${user.id}" ${!isAdmin ? "disabled" : ""}>${sucOptions}</select>
    </div>`;

  return `
    <tr class="user-row is-editing" data-id="${user.id}">
      <td class="edit-cell-full" colspan="6">
        <div class="user-edit-inline">

          <div class="edit-field">
            <label class="edit-label" for="edit-nombre-${user.id}">Nombre</label>
            <input class="table-input" id="edit-nombre-${user.id}" type="text" maxlength="150"
              value="${escapeHtml(user.nombre)}" placeholder="Nombre completo" />
          </div>

          <div class="edit-field edit-field--narrow">
            <label class="edit-label" for="edit-username-${user.id}">Usuario</label>
            <input class="table-input" id="edit-username-${user.id}" type="text" maxlength="40"
              autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false"
              value="${escapeHtml(user.username)}" />
          </div>

          <div class="edit-field edit-field--narrow">
            <label class="edit-label" for="edit-rol-${user.id}">Rol</label>
            <select class="table-select" id="edit-rol-${user.id}">${rolOptions}</select>
          </div>

          ${sucField}

          <div class="edit-field edit-field--narrow">
            <label class="edit-label" for="edit-password-${user.id}">Nueva contraseña</label>
            <input class="table-input" id="edit-password-${user.id}" type="password" maxlength="100"
              autocomplete="new-password" placeholder="Sin cambios" />
          </div>

          <div class="edit-field edit-field--toggle">
            <label class="edit-label">Activo</label>
            <div class="edit-toggle-row">
              <input type="checkbox" id="edit-activo-${user.id}" ${user.activo ? "checked" : ""} />
              <label class="edit-toggle-label" for="edit-activo-${user.id}">Activo</label>
            </div>
          </div>

          <div class="edit-field edit-field--actions">
            <label class="edit-label">&nbsp;</label>
            <div class="strip-btns">
              <button class="row-btn row-btn--save" type="button"
                data-action="save-edit" data-id="${user.id}">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                Guardar
              </button>
              <button class="row-btn row-btn--cancel" type="button"
                data-action="cancel-edit" data-id="${user.id}">Cancelar</button>
            </div>
          </div>

        </div>
      </td>
    </tr>`;
}

// ── Fila: confirmar eliminación ──────────────────────
function deleteConfirmRowHtml(user) {
  return `
    <tr class="user-row is-deleting" data-id="${user.id}">
      <td class="col-nombre"><span class="user-name">${escapeHtml(user.nombre)}</span></td>
      <td class="col-delete-msg" colspan="4">
        <span class="delete-confirm-text">¿Eliminar este usuario? Esta acción no se puede deshacer.</span>
      </td>
      <td class="col-actions">
        <div class="row-actions">
          <button class="row-btn row-btn--danger" type="button"
            data-action="confirm-delete" data-id="${user.id}">Sí, eliminar</button>
          <button class="row-btn row-btn--cancel" type="button"
            data-action="cancel-delete" data-id="${user.id}">No</button>
        </div>
      </td>
    </tr>`;
}

// ── Delegación de eventos en tabla ───────────────────
async function handleTableClick(e) {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;

  const action = btn.dataset.action;
  const id     = Number(btn.dataset.id ?? btn.closest("tr[data-id]")?.dataset.id ?? 0);
  if (!action) return;

  if (action === "edit") {
    if (state.editingUserId !== null && state.editingUserId !== id) cancelEditOrDelete();
    state.editingUserId  = id;
    state.deletingUserId = null;
    renderUsersTable();
    requestAnimationFrame(() => {
      document.querySelector(`#edit-nombre-${id}`)?.focus();
    });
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
    if (state.editingUserId !== null) cancelEditOrDelete();
    state.deletingUserId = id;
    state.editingUserId  = null;
    renderUsersTable();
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

  if (action === "temp-password") {
    await generateTempPassword(id, btn.dataset.name, btn);
    return;
  }

  if (action === "unlock") {
    await unlockUser(id, btn.dataset.name, btn);
    return;
  }
}

function handleTableKeydown(e) {
  if (e.key === "Escape" &&
      (state.editingUserId !== null || state.deletingUserId !== null)) {
    cancelEditOrDelete();
    return;
  }
  if (e.key === "Enter" && state.editingUserId !== null &&
      e.target.matches(".table-input, .table-select")) {
    e.preventDefault();
    saveEditRow(state.editingUserId);
  }
}

function cancelEditOrDelete() {
  state.editingUserId  = null;
  state.deletingUserId = null;
  renderUsersTable();
}

// ── Guardar edición inline ───────────────────────────
async function saveEditRow(userId) {
  const user = state.users.find(u => u.id === userId);
  if (!user) return;
  const row = usersTableBody.querySelector(`tr[data-id="${userId}"]`);
  if (!row) return;

  const nombre   = cleanString(row.querySelector(`#edit-nombre-${userId}`)?.value);
  const username = cleanString(row.querySelector(`#edit-username-${userId}`)?.value);
  const rol      = cleanString(row.querySelector(`#edit-rol-${userId}`)?.value);
  const sucursal = cleanString(
    row.querySelector(`#edit-suc-${userId}`)?.value || user.sucursal
  );
  const password = cleanString(row.querySelector(`#edit-password-${userId}`)?.value);
  const activo   = row.querySelector(`#edit-activo-${userId}`)?.checked ?? user.activo;

  if (!nombre) {
    row.querySelector(`#edit-nombre-${userId}`)?.focus();
    setStatus("El nombre es obligatorio.", true);
    return;
  }
  if (!username) {
    row.querySelector(`#edit-username-${userId}`)?.focus();
    setStatus("El nombre de usuario es obligatorio.", true);
    return;
  }

  const saveBtn = row.querySelector("[data-action='save-edit']");
  if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = "Guardando…"; }

  try {
    await requestApi("/api/auth/users", {
      method: "PATCH",
      body: JSON.stringify({
        action:   "update-user",
        userId,
        nombre,
        username,
        rol,
        sucursal,
        activo,
        password: password || undefined,
      }),
    });
    setStatus("Usuario actualizado correctamente.");
    state.editingUserId = null;
    await loadUsers({ preserveFilter: true });
  } catch (err) {
    setStatus(err.message || "No se pudo actualizar.", true);
    if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = "Guardar"; }
  }
}

// ── Eliminar ─────────────────────────────────────────
async function executeDelete(userId) {
  const row        = usersTableBody.querySelector(`tr[data-id="${userId}"]`);
  const confirmBtn = row?.querySelector("[data-action='confirm-delete']");
  if (confirmBtn) { confirmBtn.disabled = true; confirmBtn.textContent = "Eliminando…"; }

  try {
    await requestApi("/api/auth/users", {
      method: "DELETE",
      body: JSON.stringify({ userId }),
    });
    setStatus("Usuario eliminado correctamente.");
    state.deletingUserId = null;
    await loadUsers({ preserveFilter: true });
  } catch (err) {
    setStatus(err.message || "No se pudo eliminar.", true);
    if (confirmBtn) { confirmBtn.disabled = false; confirmBtn.textContent = "Sí, eliminar"; }
  }
}

// ── Clave temporal ───────────────────────────────────
async function generateTempPassword(userId, userName, triggerBtn) {
  const targetUser = state.users.find(u => u.id === userId);
  const targetUsername = cleanString(targetUser?.username);
  const result = await openUsersModal({
    eyebrow: "Confirmar clave temporal",
    title: `Crear clave temporal para ${userName || "usuario"}`,
    message: "Esto reemplazará la contraseña actual. El usuario deberá ingresar con la nueva clave temporal y cambiarla obligatoriamente.",
    confirmText: "Crear clave temporal",
    cancelText: "Cancelar",
  });
  if (!result.confirmed) return;

  setStatus(`Generando clave temporal para ${userName || "usuario"}…`);
  if (triggerBtn) {
    triggerBtn.disabled = true;
    triggerBtn.textContent = "Generando…";
  }
  try {
    const payload = await requestApi("/api/auth/users", {
      method: "PATCH",
      body: JSON.stringify({ action: "generate-temporary-password", userId }),
    });
    const tempPassword = cleanString(payload?.temporaryPassword);
    if (!tempPassword) throw new Error("No se recibió la clave temporal.");
    const fullAccessText = `Usuario: ${targetUsername || userName || "usuario"}\nContraseña temporal: ${tempPassword}`;

    const copied = await copyToClipboard(tempPassword);
    setStatus(copied
      ? `Clave temporal creada para ${userName || "usuario"} y copiada al portapapeles.`
      : `Clave temporal creada para ${userName || "usuario"}.`
    );

    await openUsersModal({
      eyebrow: "Clave temporal",
      title:   `Clave para ${userName || "usuario"}`,
      message: "Comparte esta clave. Al ingresar, el usuario deberá cambiarla obligatoriamente.",
      showReadonly:   true,
      readonlyLabel:  "Clave temporal",
      readonlyValue:  tempPassword,
      showCopy:       true,
      showCopyFull:   true,
      copyFullValue:  fullAccessText,
      showCancel:     false,
      confirmText:    "Cerrar",
    });

    await loadUsers({ preserveFilter: true });
  } catch (err) {
    setStatus(err.message || "No se pudo generar la clave temporal.", true);
    if (triggerBtn) {
      triggerBtn.disabled = false;
      triggerBtn.textContent = "Clave";
    }
  }
}

// ── Desbloquear ──────────────────────────────────────
async function unlockUser(userId, userName, triggerBtn) {
  const result = await openUsersModal({
    eyebrow:     "Desbloquear acceso",
    title:       `Desbloquear a ${userName || "usuario"}`,
    message:     "Solo restablece los intentos disponibles. La contraseña no cambia.",
    confirmText: "Desbloquear",
    cancelText:  "Cancelar",
  });
  if (!result.confirmed) return;

  if (triggerBtn) { triggerBtn.disabled = true; triggerBtn.textContent = "Desbloqueando…"; }
  try {
    await requestApi("/api/auth/users", {
      method: "PATCH",
      body: JSON.stringify({ action: "unlock-user", userId }),
    });
    setStatus(`${userName || "Usuario"} desbloqueado correctamente.`);
    await loadUsers({ preserveFilter: true });
  } catch (err) {
    setStatus(err.message || "No se pudo desbloquear.", true);
    if (triggerBtn) { triggerBtn.disabled = false; triggerBtn.textContent = "Desbloquear"; }
  }
}

// ── Panel de creación rápida ─────────────────────────
function openAddStrip() {
  addNombre.value   = "";
  addUsername.value = "";
  addPassword.value = "";
  if (addStatus) addStatus.hidden = true;
  if (addRol.options.length) addRol.selectedIndex = 0;
  const isAdmin = isAdminSession(state.session);
  if (isAdmin && addSucursal.options.length) addSucursal.selectedIndex = 0;
  userAddStrip.hidden = false;
  userAddBtn.innerHTML = "✕ Cancelar";
  userAddBtn.classList.add("is-open");
  requestAnimationFrame(() => addNombre.focus());
}

function closeAddStrip() {
  userAddStrip.hidden  = true;
  if (addStatus) addStatus.hidden = true;
  userAddBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Nuevo usuario`;
  userAddBtn.classList.remove("is-open");
}

async function saveNewUser(event) {
  event.preventDefault();
  const nombre   = cleanString(addNombre.value);
  const username = cleanString(addUsername.value);
  const rol      = cleanString(addRol.value);
  const password = cleanString(addPassword.value);
  const isAdmin  = isAdminSession(state.session);
  const sucursal = isAdmin
    ? cleanString(addSucursal.value)
    : cleanString(state.session?.sucursal);

  if (!nombre)   { showAddStatus("El nombre es obligatorio.", true); addNombre.focus(); return; }
  if (!username) { showAddStatus("El nombre de usuario es obligatorio.", true); addUsername.focus(); return; }
  if (!sucursal) { showAddStatus("Selecciona una sucursal.", true); return; }
  if (password.length > 0 && password.length < 8) {
    showAddStatus("La contraseña debe tener al menos 8 caracteres.", true);
    addPassword.focus();
    return;
  }
  if (!password) { showAddStatus("La contraseña es obligatoria para un nuevo usuario.", true); addPassword.focus(); return; }

  addSaveBtn.disabled = true;
  addSaveBtn.textContent = "Guardando…";

  try {
    await requestApi("/api/auth/users", {
      method: "POST",
      body: JSON.stringify({ nombre, username, rol, sucursal, password }),
    });
    setStatus("Usuario creado correctamente.");
    closeAddStrip();
    await loadUsers({ preserveFilter: true });
  } catch (err) {
    showAddStatus(err.message || "No se pudo crear el usuario.", true);
  } finally {
    addSaveBtn.disabled = false;
    addSaveBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg> Guardar`;
  }
}

// ── Panel mi cuenta (admin) ──────────────────────────
function openSelfEditStrip() {
  selfCurrentPassword.value = "";
  selfNewPassword.value     = "";
  if (state.selfData) {
    selfNombre.value   = state.selfData.nombre || "";
    selfUsername.value = state.selfData.username || "";
  }
  if (selfStatus) selfStatus.hidden = true;
  selfEditStrip.hidden = false;
  selfEditBtn.classList.add("is-open");
  selfEditBtn.textContent = "✕ Cerrar";
  requestAnimationFrame(() => selfNombre.focus());
}

function closeSelfEditStrip() {
  selfEditStrip.hidden = true;
  if (selfStatus) selfStatus.hidden = true;
  selfEditBtn.classList.remove("is-open");
  selfEditBtn.textContent = "Mi cuenta";
}

async function saveSelf(event) {
  event.preventDefault();
  const nombre          = cleanString(selfNombre.value);
  const username        = cleanString(selfUsername.value);
  const currentPassword = cleanString(selfCurrentPassword.value);
  const newPassword     = cleanString(selfNewPassword.value);

  if (!nombre)          { showSelfStatus("El nombre es obligatorio.", true); return; }
  if (!username)        { showSelfStatus("El usuario es obligatorio.", true); return; }
  if (!currentPassword) { showSelfStatus("La contraseña actual es obligatoria.", true); return; }

  selfSaveBtn.disabled = true;
  selfSaveBtn.textContent = "Guardando…";

  try {
    await requestApi("/api/auth/users", {
      method: "PATCH",
      body: JSON.stringify({ action: "update-self", nombre, username, currentPassword, newPassword }),
    });
    state.session = { ...state.session, nombre, username };
    window.MUESTRAS_SESSION?.saveSession?.({ token: state.authToken, session: state.session });
    renderUserBadge();
    showSelfStatus("Tu cuenta fue actualizada correctamente.");
    selfCurrentPassword.value = "";
    selfNewPassword.value     = "";
    if (state.selfData) {
      state.selfData = { ...state.selfData, nombre, username };
    }
  } catch (err) {
    showSelfStatus(err.message || "No se pudo actualizar tu cuenta.", true);
  } finally {
    selfSaveBtn.disabled = false;
    selfSaveBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg> Guardar`;
  }
}

// ── Clipboard ────────────────────────────────────────
async function copyToClipboard(text) {
  const value = cleanString(text);
  if (!value) return false;
  if (navigator.clipboard?.writeText && window.isSecureContext) {
    try { await navigator.clipboard.writeText(value); return true; } catch { /* fallback */ }
  }
  try {
    const el = document.createElement("textarea");
    el.value = value;
    el.setAttribute("readonly", "");
    el.style.cssText = "position:fixed;opacity:0;pointer-events:none";
    document.body.appendChild(el);
    el.focus(); el.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok === true;
  } catch { return false; }
}

// ── Mensajes de estado ───────────────────────────────
let _statusTimer = null;
function setStatus(msg, isError = false) {
  usersStatusEl.textContent = msg;
  usersStatusEl.style.color = isError ? "var(--accent)" : "";
  usersStatusEl.hidden      = false;
  clearTimeout(_statusTimer);
  _statusTimer = setTimeout(() => { usersStatusEl.hidden = true; }, 5000);
}

function showAddStatus(msg, isError = false) {
  addStatus.textContent = msg;
  addStatus.style.color = isError ? "var(--accent)" : "var(--muted)";
  addStatus.hidden      = false;
}

function showSelfStatus(msg, isError = false) {
  selfStatus.textContent = msg;
  selfStatus.style.color = isError ? "var(--accent)" : "var(--muted)";
  selfStatus.hidden      = false;
}

// ── Badge de usuario ─────────────────────────────────
function renderUserBadge() {
  if (!state.session) return;
  const scope = state.session.isAdmin
    ? "Global"
    : (state.session.sucursalNombre || state.session.sucursal || "Sucursal");
  usersUserBadge.textContent = `${state.session.nombre || "Usuario"} · ${getRoleLabel(state.session.rol)} · ${scope}`;
  usersUserBadge.hidden = false;
}

// ── Bootstrap ────────────────────────────────────────
async function init() {
  const hasSession = await ensureAuthenticatedSession().catch(() => false);
  if (!hasSession) return;

  if (!isUsersManager(state.session)) {
    usersMain.hidden    = true;
    usersBlocked.hidden = false;
    usersBlockedTitle.textContent   = "Sin acceso";
    usersBlockedMessage.textContent = "Solo admin o jefe sucursal pueden gestionar usuarios.";
    return;
  }

  renderUserBadge();
  usersMain.hidden    = false;
  usersBlocked.hidden = true;

  // Botón "Mi cuenta" solo para admin
  if (isAdminSession(state.session)) {
    selfEditBtn.hidden = false;
    selfEditBtn.addEventListener("click", () => {
      if (!selfEditStrip.hidden) closeSelfEditStrip();
      else openSelfEditStrip();
    });
    selfEditForm?.addEventListener("submit", saveSelf);
    selfCancelBtn?.addEventListener("click", closeSelfEditStrip);
  }

  // Toolbar
  userFilterSucursal.addEventListener("change", () => {
    state.filterSucursal = cleanString(userFilterSucursal.value).toUpperCase();
    state.editingUserId  = null;
    state.deletingUserId = null;
    renderUsersTable();
  });

  userSearch.addEventListener("input", () => {
    state.searchQuery = cleanString(userSearch.value);
    renderUsersTable();
  });

  // Botón nuevo usuario
  userAddBtn.addEventListener("click", () => {
    if (!userAddStrip.hidden) {
      closeAddStrip();
    } else {
      state.editingUserId  = null;
      state.deletingUserId = null;
      openAddStrip();
    }
  });

  // Add strip form
  userAddForm?.addEventListener("submit", saveNewUser);
  addCancelBtn?.addEventListener("click", closeAddStrip);
  userAddForm?.addEventListener("keydown", e => {
    if (e.key === "Escape") closeAddStrip();
  });

  // Delegación de eventos en tabla
  usersTableBody.addEventListener("click",   handleTableClick);
  usersTableBody.addEventListener("keydown", handleTableKeydown);

  // Modal
  usersModalBackdrop?.addEventListener("click", () => closeUsersModal({ confirmed: false }));
  usersModalCancel?.addEventListener("click",   () => closeUsersModal({ confirmed: false }));
  usersModalConfirm?.addEventListener("click",  () => closeUsersModal({ confirmed: true }));
  usersModalCopyButton?.addEventListener("click", async () => {
    const copied = await copyToClipboard(usersModalReadonly?.value || "");
    usersModalStatus.hidden = false;
    usersModalStatus.textContent = copied ? "Clave copiada al portapapeles." : "No se pudo copiar.";
  });
  usersModalCopyFullButton?.addEventListener("click", async () => {
    const copied = await copyToClipboard(usersModalCopyFullButton.dataset.copyValue || "");
    usersModalStatus.hidden = false;
    usersModalStatus.textContent = copied
      ? "Usuario y clave copiados al portapapeles."
      : "No se pudo copiar.";
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && usersModal && !usersModal.hidden) {
      closeUsersModal({ confirmed: false });
    }
  });

  await loadUsers();
}

init().catch(() => {
  if (usersBlocked) {
    usersMain.hidden    = true;
    usersBlocked.hidden = false;
    if (usersBlockedTitle)   usersBlockedTitle.textContent   = "Error al cargar";
    if (usersBlockedMessage) usersBlockedMessage.textContent = "No pudimos abrir la administración de usuarios.";
  }
});
