const state = {
  authToken: "",
  session: null,
  sucursales: [],
  editingCode: "",
  currentView: "manage",
  actionTarget: null,
  deleteTarget: null,
};

const branchesMain = document.querySelector("#branchesMain");
const branchesBlocked = document.querySelector("#branchesBlocked");
const branchesUserBadge = document.querySelector("#branchesUserBadge");

const branchesManagePanel = document.querySelector("#branchesManagePanel");
const branchesEditorPanel = document.querySelector("#branchesEditorPanel");
const branchesManageTab = document.querySelector("#branchesManageTab");
const branchesCreateTab = document.querySelector("#branchesCreateTab");
const clearBranchFiltersButton = document.querySelector("#clearBranchFiltersButton");
const newBranchShortcutButton = document.querySelector("#newBranchShortcutButton");

const branchesStatActive = document.querySelector("#branchesStatActive");
const branchesStatInactive = document.querySelector("#branchesStatInactive");
const branchesStatVisible = document.querySelector("#branchesStatVisible");
const branchesStatImpact = document.querySelector("#branchesStatImpact");

const branchSearchInput = document.querySelector("#branchSearchInput");
const branchFilterStatus = document.querySelector("#branchFilterStatus");
const branchSortSelect = document.querySelector("#branchSortSelect");
const branchesResultsSummary = document.querySelector("#branchesResultsSummary");
const branchesList = document.querySelector("#branchesList");

const branchEditorTitle = document.querySelector("#branchEditorTitle");
const branchEditorHint = document.querySelector("#branchEditorHint");
const branchForm = document.querySelector("#branchForm");
const branchCenterNumber = document.querySelector("#branchCenterNumber");
const branchName = document.querySelector("#branchName");
const branchCodePreview = document.querySelector("#branchCodePreview");
const saveBranchButton = document.querySelector("#saveBranchButton");
const saveBranchAndContinueButton = document.querySelector("#saveBranchAndContinueButton");
const cancelBranchEditButton = document.querySelector("#cancelBranchEditButton");
const branchStatus = document.querySelector("#branchStatus");

const branchActionModal = document.querySelector("#branchActionModal");
const branchActionBackdrop = document.querySelector("#branchActionBackdrop");
const branchActionTitle = document.querySelector("#branchActionTitle");
const branchActionMessage = document.querySelector("#branchActionMessage");
const branchActionCancel = document.querySelector("#branchActionCancel");
const branchActionConfirm = document.querySelector("#branchActionConfirm");

const branchDeleteModal = document.querySelector("#branchDeleteModal");
const branchDeleteBackdrop = document.querySelector("#branchDeleteBackdrop");
const branchDeleteMessage = document.querySelector("#branchDeleteMessage");
const branchDeleteImpact = document.querySelector("#branchDeleteImpact");
const branchDeleteWarnings = document.querySelector("#branchDeleteWarnings");
const branchDeleteConfirmLabel = document.querySelector("#branchDeleteConfirmLabel");
const branchDeleteConfirmInput = document.querySelector("#branchDeleteConfirmInput");
const branchDeleteAcknowledge = document.querySelector("#branchDeleteAcknowledge");
const branchDeleteStatus = document.querySelector("#branchDeleteStatus");
const branchDeleteCancel = document.querySelector("#branchDeleteCancel");
const branchDeleteConfirm = document.querySelector("#branchDeleteConfirm");

function cleanString(value) {
  return String(value || "").trim();
}

function normalizeText(value) {
  return cleanString(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function roleIsAdmin(session) {
  const role = cleanString(session?.rol).toLowerCase();
  return session?.isAdmin === true || role === "admin";
}

function redirectToLogin() {
  window.location.replace("/login");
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

function formatNumber(value) {
  return new Intl.NumberFormat("es-CL").format(Number(value || 0));
}

function formatDateTime(value) {
  if (!value) {
    return "Sin datos";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Sin datos";
  }
  return new Intl.DateTimeFormat("es-CL", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getNormalizedCenterNumber(value) {
  return cleanString(value).replace(/\D+/g, "").slice(0, 3);
}

function getCodePreview(value) {
  const normalized = getNormalizedCenterNumber(value);
  return `CE${normalized.padStart(2, "0") || "00"}`;
}

function getImpactSnapshot(impact) {
  const safe = impact || {};
  const usuarios = Number(safe.usuarios || 0);
  const camiones = Number(safe.camionesDestino || 0) + Number(safe.camionesCrossOrigen || 0);
  const muestras = Number(safe.muestras || 0);
  const errores = Number(safe.errores || 0);
  const pickings = Number(safe.pickings || 0);
  const preventa = Number(safe.preventaObjetivos || 0);
  const cargas = Number(safe.cargas || 0);
  const total = Number(safe.total || 0);
  return {
    usuarios,
    camiones,
    muestras,
    errores,
    pickings,
    preventa,
    cargas,
    total,
  };
}

function renderUserBadge() {
  if (!state.session) {
    branchesUserBadge.hidden = true;
    return;
  }
  const scope = state.session.sucursalNombre || state.session.sucursal || "Global";
  branchesUserBadge.textContent = `${state.session.nombre || "Usuario"} · ${state.session.rol || "admin"} · ${scope}`;
  branchesUserBadge.hidden = false;
}

function setView(view) {
  state.currentView = view === "create" ? "create" : "manage";
  const isManage = state.currentView === "manage";
  branchesManagePanel.hidden = !isManage;
  branchesEditorPanel.hidden = isManage;

  [branchesManageTab, branchesCreateTab].forEach((button) => {
    const active = button.dataset.viewTarget === state.currentView;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
  });
}

function setSavingState(isSaving) {
  const editing = Boolean(state.editingCode);
  saveBranchButton.disabled = isSaving;
  saveBranchAndContinueButton.disabled = isSaving || editing;

  if (isSaving) {
    saveBranchButton.textContent = editing ? "Guardando cambios..." : "Guardando...";
    saveBranchAndContinueButton.textContent = "Guardando...";
    return;
  }

  saveBranchButton.textContent = editing ? "Guardar cambios" : "Guardar sucursal";
  saveBranchAndContinueButton.textContent = "Guardar y crear otra";
}

function updateCodePreview() {
  branchCenterNumber.value = getNormalizedCenterNumber(branchCenterNumber.value);
  branchCodePreview.textContent = getCodePreview(branchCenterNumber.value);
}

function resetBranchEditor() {
  state.editingCode = "";
  branchEditorTitle.textContent = "Crear sucursal";
  branchEditorHint.textContent = "Define el centro y nombre. Si la sucursal existe pero está inactiva, se reactivará al guardarla.";
  cancelBranchEditButton.hidden = true;
  branchCenterNumber.disabled = false;
  branchCenterNumber.value = "";
  branchName.value = "";
  updateCodePreview();
  setSavingState(false);
}

function fillBranchEditor(branch) {
  state.editingCode = branch.codigo;
  branchEditorTitle.textContent = `Editar ${branch.codigo}`;
  branchEditorHint.textContent = "Puedes renombrar la sucursal y mantener su historial. Para cambiar estado, usa la vista de administración.";
  cancelBranchEditButton.hidden = false;
  branchCenterNumber.disabled = true;
  branchCenterNumber.value = branch.codigo.replace(/^CE/i, "");
  branchName.value = branch.nombre;
  updateCodePreview();
  setSavingState(false);
  setView("create");
  branchName.focus();
}

function getFilteredBranches() {
  const searchTerm = normalizeText(branchSearchInput.value);
  const statusFilter = cleanString(branchFilterStatus.value) || "active";
  const sortMode = cleanString(branchSortSelect.value) || "codigo";

  let rows = state.sucursales.filter((branch) => {
    if (statusFilter === "active" && branch.activa !== true) {
      return false;
    }
    if (statusFilter === "inactive" && branch.activa === true) {
      return false;
    }
    if (!searchTerm) {
      return true;
    }
    const haystack = `${normalizeText(branch.codigo)} ${normalizeText(branch.nombre)}`;
    return haystack.includes(searchTerm);
  });

  rows = rows.sort((a, b) => {
    if (sortMode === "nombre") {
      return a.nombre.localeCompare(b.nombre, "es") || a.codigo.localeCompare(b.codigo, "es");
    }
    if (sortMode === "impact") {
      return Number(b.impact?.total || 0) - Number(a.impact?.total || 0) || a.codigo.localeCompare(b.codigo, "es");
    }
    if (sortMode === "updated") {
      const timeA = new Date(a.updatedAt || a.createdAt || 0).getTime();
      const timeB = new Date(b.updatedAt || b.createdAt || 0).getTime();
      return timeB - timeA || a.codigo.localeCompare(b.codigo, "es");
    }
    return a.codigo.localeCompare(b.codigo, "es");
  });

  return rows;
}

function renderStats(rows) {
  const activeCount = state.sucursales.filter((branch) => branch.activa).length;
  const inactiveCount = state.sucursales.length - activeCount;
  const visibleImpact = rows.reduce((sum, branch) => sum + Number(branch.impact?.total || 0), 0);

  branchesStatActive.textContent = formatNumber(activeCount);
  branchesStatInactive.textContent = formatNumber(inactiveCount);
  branchesStatVisible.textContent = formatNumber(rows.length);
  branchesStatImpact.textContent = formatNumber(visibleImpact);
}

function renderResultsSummary(rows) {
  const statusFilter = cleanString(branchFilterStatus.value) || "active";
  const searchTerm = cleanString(branchSearchInput.value);
  const sortMode = cleanString(branchSortSelect.value) || "codigo";
  const filters = [
    statusFilter === "all" ? "todos los estados" : statusFilter === "inactive" ? "solo inactivas" : "solo activas",
    sortMode === "nombre" ? "orden nombre" : sortMode === "impact" ? "orden impacto" : sortMode === "updated" ? "orden actualización" : "orden código",
  ];

  if (searchTerm) {
    filters.push(`búsqueda "${searchTerm}"`);
  }

  branchesResultsSummary.textContent = `Mostrando ${formatNumber(rows.length)} de ${formatNumber(state.sucursales.length)} sucursales · ${filters.join(" · ")}`;
}

function renderBranchList() {
  const rows = getFilteredBranches();
  renderStats(rows);
  renderResultsSummary(rows);

  if (!rows.length) {
    branchesList.innerHTML = `
      <article class="empty-state">
        No hay sucursales para este filtro. Prueba cambiando el estado, el orden o la búsqueda.
      </article>
    `;
    return;
  }

  branchesList.innerHTML = `
    <div class="branches-table">
      <div class="branches-row branches-row--head">
        <div>Código</div>
        <div>Nombre</div>
        <div>Estado</div>
        <div>Impacto</div>
        <div>Actualizado</div>
        <div>Acciones</div>
      </div>
      ${rows.map((branch) => {
        const impact = getImpactSnapshot(branch.impact);
        return `
          <article class="branches-row ${branch.activa ? "" : "is-inactive"}" data-branch-code="${branch.codigo}">
            <div class="branch-cell" data-label="Código">
              <span class="branch-code-pill">${escapeHtml(branch.codigo)}</span>
            </div>
            <div class="branch-cell" data-label="Nombre">
              <strong>${escapeHtml(branch.nombre)}</strong>
              <small class="muted">${branch.activa ? "Disponible para operación" : "Fuera de operación"}</small>
            </div>
            <div class="branch-cell" data-label="Estado">
              <span class="status-pill ${branch.activa ? "is-active" : "is-inactive"}">${branch.activa ? "Activa" : "Inactiva"}</span>
            </div>
            <div class="branch-cell" data-label="Impacto">
              <span class="impact-total">${escapeHtml(formatNumber(impact.total))} vinculados</span>
              <div class="impact-breakdown">
                <span>${escapeHtml(formatNumber(impact.usuarios))} usuarios · ${escapeHtml(formatNumber(impact.camiones))} camiones</span>
                <span>${escapeHtml(formatNumber(impact.muestras))} muestras · ${escapeHtml(formatNumber(impact.errores))} errores</span>
                <span>${escapeHtml(formatNumber(impact.pickings))} pickings · ${escapeHtml(formatNumber(impact.preventa))} preventa</span>
              </div>
            </div>
            <div class="branch-cell" data-label="Actualizado">
              <span>${escapeHtml(formatDateTime(branch.updatedAt || branch.createdAt))}</span>
            </div>
            <div class="branch-cell branch-actions" data-label="Acciones">
              <button type="button" class="secondary-button" data-edit-branch="${branch.codigo}">Editar</button>
              <button
                type="button"
                class="${branch.activa ? "secondary-button" : "primary-button"}"
                data-toggle-branch="${branch.codigo}"
                data-next-active="${branch.activa ? "false" : "true"}"
              >
                ${branch.activa ? "Desactivar" : "Reactivar"}
              </button>
              ${branch.activa
                ? ""
                : `<button type="button" class="danger-button" data-delete-branch="${branch.codigo}">Eliminar definitivo</button>`}
            </div>
          </article>
        `;
      }).join("")}
    </div>
  `;
}

async function loadBranches() {
  const payload = await requestApi("/api/admin/sucursales", { method: "GET" });
  state.sucursales = Array.isArray(payload?.sucursales) ? payload.sucursales : [];
  renderBranchList();
}

function openActionModal(branch, nextActive) {
  state.actionTarget = {
    codigo: branch.codigo,
    nombre: branch.nombre,
    nextActive,
  };
  const actionLabel = nextActive ? "Reactivar" : "Desactivar";
  branchActionTitle.textContent = `${actionLabel} sucursal`;
  branchActionMessage.textContent = nextActive
    ? `Se reactivará ${branch.codigo} (${branch.nombre}) y volverá a estar disponible en los módulos administrativos.`
    : `Se desactivará ${branch.codigo} (${branch.nombre}). El historial se mantiene y podrás reactivarla más adelante.`;
  branchActionConfirm.textContent = actionLabel;
  branchActionModal.hidden = false;
}

function closeActionModal() {
  state.actionTarget = null;
  branchActionModal.hidden = true;
  branchActionConfirm.textContent = "Confirmar";
}

function buildDeleteWarnings(branch) {
  const impact = getImpactSnapshot(branch.impact);
  return [
    `Se eliminará para siempre la sucursal ${branch.codigo} (${branch.nombre}).`,
    `${impact.usuarios} usuarios, ${impact.camiones} camiones y ${impact.pickings} pickings serán eliminados.`,
    `${impact.muestras} muestras, ${impact.cargas} cargas y ${impact.errores} errores se perderán.`,
    `${impact.preventa} objetivos de preventa también serán eliminados.`,
    "Esta acción es irreversible y no debe usarse como flujo normal.",
  ];
}

function syncDeleteConfirmState() {
  if (!state.deleteTarget) {
    branchDeleteConfirm.disabled = true;
    return;
  }

  const expected = `ELIMINAR ${state.deleteTarget.codigo}`;
  const inputOk = cleanString(branchDeleteConfirmInput.value).toUpperCase() === expected;
  branchDeleteConfirm.disabled = !(inputOk && branchDeleteAcknowledge.checked);
}

function openDeleteModal(branch) {
  state.deleteTarget = branch;
  const impact = getImpactSnapshot(branch.impact);

  branchDeleteMessage.textContent = `Este borrado es definitivo. Primero revisa el impacto de eliminar ${branch.codigo}.`;
  branchDeleteConfirmLabel.textContent = `Escribe exactamente: ELIMINAR ${branch.codigo}`;
  branchDeleteConfirmInput.value = "";
  branchDeleteAcknowledge.checked = false;
  branchDeleteStatus.textContent = "";
  branchDeleteConfirm.textContent = "Eliminar definitivamente";
  branchDeleteImpact.innerHTML = [
    { label: "Usuarios", value: impact.usuarios },
    { label: "Camiones", value: impact.camiones },
    { label: "Muestras", value: impact.muestras },
    { label: "Pickings", value: impact.pickings },
  ]
    .map((item) => `
      <article class="delete-impact-item">
        <span class="stat-label">${escapeHtml(item.label)}</span>
        <strong>${escapeHtml(formatNumber(item.value))}</strong>
      </article>
    `)
    .join("");
  branchDeleteWarnings.innerHTML = buildDeleteWarnings(branch)
    .map((item) => `<li>${escapeHtml(item)}</li>`)
    .join("");
  syncDeleteConfirmState();
  branchDeleteModal.hidden = false;
}

function closeDeleteModal() {
  state.deleteTarget = null;
  branchDeleteModal.hidden = true;
}

async function submitBranch({ continueEditing = false } = {}) {
  const centerNumber = getNormalizedCenterNumber(branchCenterNumber.value);
  const nombreSucursal = cleanString(branchName.value);

  if (!state.editingCode && !centerNumber) {
    branchStatus.textContent = "Debes indicar el número del centro.";
    branchCenterNumber.focus();
    return;
  }

  if (!nombreSucursal) {
    branchStatus.textContent = "Debes indicar el nombre de la sucursal.";
    branchName.focus();
    return;
  }

  setSavingState(true);

  try {
    if (state.editingCode) {
      await requestApi("/api/admin/sucursales", {
        method: "PATCH",
        body: JSON.stringify({
          codigo: state.editingCode,
          nombreSucursal,
        }),
      });
      branchStatus.textContent = `Sucursal ${state.editingCode} actualizada correctamente.`;
    } else {
      const result = await requestApi("/api/admin/sucursales", {
        method: "POST",
        body: JSON.stringify({
          centroNumero: centerNumber,
          nombreSucursal,
        }),
      });
      const codigo = cleanString(result?.sucursal?.codigo).toUpperCase();
      branchStatus.textContent = `Sucursal ${codigo || getCodePreview(centerNumber)} guardada correctamente.`;
      branchFilterStatus.value = "all";
      branchSearchInput.value = codigo || getCodePreview(centerNumber);
    }

    await loadBranches();

    if (continueEditing && !state.editingCode) {
      branchCenterNumber.value = "";
      branchName.value = "";
      updateCodePreview();
      setView("create");
      branchCenterNumber.focus();
    } else {
      resetBranchEditor();
      setView("manage");
    }
  } catch (error) {
    branchStatus.textContent = error.message || "No se pudo guardar sucursal.";
  } finally {
    setSavingState(false);
  }
}

async function updateBranchState() {
  if (!state.actionTarget) {
    return;
  }

  const targetCode = state.actionTarget.codigo;
  branchActionConfirm.disabled = true;
  branchActionConfirm.textContent = state.actionTarget.nextActive ? "Reactivando..." : "Desactivando...";

  try {
    await requestApi("/api/admin/sucursales", {
      method: "PATCH",
      body: JSON.stringify({
        codigo: state.actionTarget.codigo,
        activa: state.actionTarget.nextActive,
      }),
    });
    branchStatus.textContent = state.actionTarget.nextActive
      ? `Sucursal ${state.actionTarget.codigo} reactivada correctamente.`
      : `Sucursal ${state.actionTarget.codigo} desactivada correctamente.`;
    closeActionModal();
    await loadBranches();
    if (state.editingCode === targetCode) {
      resetBranchEditor();
      setView("manage");
    }
  } catch (error) {
    branchStatus.textContent = error.message || "No se pudo actualizar la sucursal.";
  } finally {
    branchActionConfirm.disabled = false;
    if (!branchActionModal.hidden) {
      branchActionConfirm.textContent = state.actionTarget?.nextActive ? "Reactivar" : "Desactivar";
    }
  }
}

async function deleteBranch() {
  if (!state.deleteTarget) {
    return;
  }

  const targetCode = state.deleteTarget.codigo;
  const expected = `ELIMINAR ${state.deleteTarget.codigo}`;
  const confirmCode = cleanString(branchDeleteConfirmInput.value).toUpperCase();
  if (confirmCode !== expected) {
    branchDeleteStatus.textContent = `Debes escribir exactamente: ${expected}`;
    return;
  }

  if (!branchDeleteAcknowledge.checked) {
    branchDeleteStatus.textContent = "Debes confirmar que entiendes la pérdida permanente de datos.";
    return;
  }

  branchDeleteConfirm.disabled = true;
  branchDeleteConfirm.textContent = "Eliminando...";

  try {
    await requestApi("/api/admin/sucursales", {
      method: "DELETE",
      body: JSON.stringify({
        codigo: state.deleteTarget.codigo,
        confirmCode,
        acknowledgeImpact: true,
      }),
    });
    branchStatus.textContent = `Sucursal ${state.deleteTarget.codigo} eliminada definitivamente.`;
    closeDeleteModal();
    if (state.editingCode === targetCode) {
      resetBranchEditor();
      setView("manage");
    }
    await loadBranches();
  } catch (error) {
    branchDeleteStatus.textContent = error.message || "No se pudo eliminar sucursal.";
    syncDeleteConfirmState();
  } finally {
    branchDeleteConfirm.disabled = false;
    if (!branchDeleteModal.hidden) {
      branchDeleteConfirm.textContent = "Eliminar definitivamente";
    }
  }
}

function clearFilters() {
  branchSearchInput.value = "";
  branchFilterStatus.value = "active";
  branchSortSelect.value = "codigo";
  renderBranchList();
}

function handleBranchListClick(event) {
  const editButton = event.target.closest("[data-edit-branch]");
  if (editButton) {
    const target = state.sucursales.find((branch) => branch.codigo === editButton.dataset.editBranch);
    if (target) {
      fillBranchEditor(target);
    }
    return;
  }

  const toggleButton = event.target.closest("[data-toggle-branch]");
  if (toggleButton) {
    const target = state.sucursales.find((branch) => branch.codigo === toggleButton.dataset.toggleBranch);
    if (target) {
      openActionModal(target, toggleButton.dataset.nextActive === "true");
    }
    return;
  }

  const deleteButton = event.target.closest("[data-delete-branch]");
  if (deleteButton) {
    const target = state.sucursales.find((branch) => branch.codigo === deleteButton.dataset.deleteBranch);
    if (target) {
      openDeleteModal(target);
    }
  }
}

async function handleBranchSubmit(event) {
  event.preventDefault();
  const submitMode = event?.submitter?.dataset?.saveMode === "continue" ? "continue" : "normal";
  await submitBranch({ continueEditing: submitMode === "continue" });
}

async function init() {
  const hasSession = await ensureAuthenticatedSession();
  if (!hasSession) {
    return;
  }

  if (!roleIsAdmin(state.session)) {
    branchesBlocked.hidden = false;
    branchesMain.hidden = true;
    return;
  }

  renderUserBadge();
  resetBranchEditor();
  branchesBlocked.hidden = true;
  branchesMain.hidden = false;
  setView("manage");

  [branchesManageTab, branchesCreateTab].forEach((button) => {
    button.addEventListener("click", () => setView(button.dataset.viewTarget));
  });

  branchForm.addEventListener("submit", handleBranchSubmit);
  branchCenterNumber.addEventListener("input", updateCodePreview);
  cancelBranchEditButton.addEventListener("click", () => {
    resetBranchEditor();
    setView("manage");
  });

  branchSearchInput.addEventListener("input", renderBranchList);
  branchFilterStatus.addEventListener("change", renderBranchList);
  branchSortSelect.addEventListener("change", renderBranchList);
  clearBranchFiltersButton.addEventListener("click", clearFilters);
  newBranchShortcutButton.addEventListener("click", () => {
    resetBranchEditor();
    setView("create");
    branchCenterNumber.focus();
  });
  branchesList.addEventListener("click", handleBranchListClick);

  branchActionBackdrop.addEventListener("click", closeActionModal);
  branchActionCancel.addEventListener("click", closeActionModal);
  branchActionConfirm.addEventListener("click", updateBranchState);

  branchDeleteBackdrop.addEventListener("click", closeDeleteModal);
  branchDeleteCancel.addEventListener("click", closeDeleteModal);
  branchDeleteConfirmInput.addEventListener("input", syncDeleteConfirmState);
  branchDeleteAcknowledge.addEventListener("change", syncDeleteConfirmState);
  branchDeleteConfirm.addEventListener("click", deleteBranch);

  await loadBranches();
}

init().catch(() => {
  redirectToLogin();
});
