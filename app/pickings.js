const state = {
  authToken: "",
  session: null,
  sucursales: [],
  pickings: [],
  editingId: null,
  currentView: "manage",
  actionTarget: null,
  letterFilter: "",
  batchPreview: null,
};

const pickingsMain = document.querySelector("#pickingsMain");
const pickingsBlocked = document.querySelector("#pickingsBlocked");
const pickingsUserBadge = document.querySelector("#pickingsUserBadge");

const pickingsManagePanel = document.querySelector("#pickingsManagePanel");
const pickingsEditorPanel = document.querySelector("#pickingsEditorPanel");
const pickingsManageTab = document.querySelector("#pickingsManageTab");
const pickingsCreateTab = document.querySelector("#pickingsCreateTab");
const clearPickingsFiltersButton = document.querySelector("#clearPickingsFiltersButton");
const newPickingShortcutButton = document.querySelector("#newPickingShortcutButton");

const pickingsStatActive = document.querySelector("#pickingsStatActive");
const pickingsStatInactive = document.querySelector("#pickingsStatInactive");
const pickingsStatVisible = document.querySelector("#pickingsStatVisible");
const pickingsStatUpdated = document.querySelector("#pickingsStatUpdated");

const pickingsSearchInput = document.querySelector("#pickingsSearchInput");
const pickingsFilterSucursal = document.querySelector("#pickingsFilterSucursal");
const pickingsFilterStatus = document.querySelector("#pickingsFilterStatus");
const pickingsResultsSummary = document.querySelector("#pickingsResultsSummary");
const pickingsAlphabet = document.querySelector("#pickingsAlphabet");
const pickingsList = document.querySelector("#pickingsList");

const pickingForm = document.querySelector("#pickingForm");
const pickingSucursal = document.querySelector("#pickingSucursal");
const pickingNombre = document.querySelector("#pickingNombre");
const pickingBatchInput = document.querySelector("#pickingBatchInput");
const pickingEditorTitle = document.querySelector("#pickingEditorTitle");
const pickingEditorHint = document.querySelector("#pickingEditorHint");
const savePickingButton = document.querySelector("#savePickingButton");
const savePickingAndContinueButton = document.querySelector("#savePickingAndContinueButton");
const savePickingBatchButton = document.querySelector("#savePickingBatchButton");
const cancelPickingEditButton = document.querySelector("#cancelPickingEditButton");
const pickingBatchSummary = document.querySelector("#pickingBatchSummary");
const pickingBatchPreview = document.querySelector("#pickingBatchPreview");
const pickingStatus = document.querySelector("#pickingStatus");

const pickingModal = document.querySelector("#pickingModal");
const pickingModalBackdrop = document.querySelector("#pickingModalBackdrop");
const pickingModalTitle = document.querySelector("#pickingModalTitle");
const pickingModalMessage = document.querySelector("#pickingModalMessage");
const pickingModalCancel = document.querySelector("#pickingModalCancel");
const pickingModalConfirm = document.querySelector("#pickingModalConfirm");

function cleanString(value) {
  return String(value || "").trim();
}

function normalizeText(value) {
  return cleanString(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function roleIsManager(session) {
  const role = cleanString(session?.rol).toLowerCase();
  return session?.isAdmin === true || role === "admin" || role === "jefe";
}

function isAdminSession() {
  return state.session?.isAdmin === true || cleanString(state.session?.rol).toLowerCase() === "admin";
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

function fillSelect(select, items, mapFn = (item) => ({ value: item, label: item })) {
  select.innerHTML = "";
  items.forEach((item) => {
    const mapped = mapFn(item);
    const option = document.createElement("option");
    option.value = mapped.value;
    option.textContent = mapped.label;
    select.appendChild(option);
  });
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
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

function parseBatchTokens(raw) {
  return String(raw || "")
    .split(/[\n,;]+/g)
    .map((item) => cleanString(item))
    .filter(Boolean)
    .slice(0, 600);
}

function getPickingInitial(value) {
  const letter = normalizeText(value).charAt(0).toUpperCase();
  return /^[A-Z]$/.test(letter) ? letter : "#";
}

function setSavingState(isSaving, mode = "single") {
  const editing = state.editingId !== null;
  savePickingButton.disabled = isSaving;
  savePickingAndContinueButton.disabled = isSaving || editing;
  savePickingBatchButton.disabled = isSaving || editing;

  if (isSaving) {
    savePickingButton.textContent = editing ? "Guardando cambios..." : "Guardando...";
    savePickingAndContinueButton.textContent = "Guardando...";
    savePickingBatchButton.textContent = mode === "batch" ? "Procesando..." : "Procesar carga masiva";
    return;
  }

  savePickingButton.textContent = editing ? "Guardar cambios" : "Guardar picking";
  savePickingAndContinueButton.textContent = "Guardar y agregar otro";
  savePickingBatchButton.textContent = editing ? "Carga masiva desactivada en edición" : "Procesar carga masiva";
}

function renderUserBadge() {
  if (!state.session) {
    pickingsUserBadge.hidden = true;
    return;
  }
  const scope = state.session.sucursalNombre || state.session.sucursal || "Global";
  pickingsUserBadge.textContent = `${state.session.nombre || "Usuario"} · ${state.session.rol || "admin"} · ${scope}`;
  pickingsUserBadge.hidden = false;
}

function setView(view) {
  state.currentView = view === "create" ? "create" : "manage";
  const isManage = state.currentView === "manage";
  pickingsManagePanel.hidden = !isManage;
  pickingsEditorPanel.hidden = isManage;

  [pickingsManageTab, pickingsCreateTab].forEach((button) => {
    const active = button.dataset.viewTarget === state.currentView;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
  });
}

function useCurrentFilterInEditor() {
  if (!isAdminSession()) {
    return;
  }
  const selectedSucursal = cleanString(pickingsFilterSucursal.value).toUpperCase();
  if (selectedSucursal) {
    pickingSucursal.value = selectedSucursal;
  }
}

function resetEditor({ preserveSucursal = true } = {}) {
  state.editingId = null;
  pickingNombre.value = "";
  pickingBatchInput.value = "";
  pickingEditorTitle.textContent = "Crear picking";
  pickingEditorHint.textContent = "Usa el formulario para crear uno rápido o procesa una lista completa con vista previa.";
  cancelPickingEditButton.hidden = true;
  if (!preserveSucursal && state.sucursales.length) {
    pickingSucursal.value = state.sucursales[0].codigo;
  }
  useCurrentFilterInEditor();
  setSavingState(false);
  renderBatchPreview();
}

function fillEditor(picking) {
  state.editingId = Number(picking.id);
  setView("create");
  pickingSucursal.value = picking.sucursalCodigo;
  pickingNombre.value = picking.nombre;
  pickingBatchInput.value = "";
  pickingEditorTitle.textContent = "Editar picking";
  pickingEditorHint.textContent = "La edición rápida mueve aquí el picking seleccionado. La carga masiva queda pausada mientras editas.";
  cancelPickingEditButton.hidden = false;
  pickingStatus.textContent = `Editando ${picking.nombre} (${picking.sucursalCodigo}).`;
  setSavingState(false);
  renderBatchPreview();
  pickingNombre.focus();
}

function getFilteredRows() {
  const sucursalFilter = cleanString(pickingsFilterSucursal.value).toUpperCase();
  const statusFilter = cleanString(pickingsFilterStatus.value) || "active";
  const searchTerm = normalizeText(pickingsSearchInput.value);

  let rows = state.pickings.filter((item) => {
    if (sucursalFilter && item.sucursalCodigo !== sucursalFilter) {
      return false;
    }
    if (statusFilter === "active" && item.activo !== true) {
      return false;
    }
    if (statusFilter === "inactive" && item.activo === true) {
      return false;
    }
    if (!searchTerm) {
      return true;
    }
    const haystack = [
      item.nombre,
      item.sucursalCodigo,
      item.sucursalNombre,
    ].map((value) => normalizeText(value)).join(" ");
    return haystack.includes(searchTerm);
  });

  rows = rows.sort((a, b) => {
    const byName = a.nombre.localeCompare(b.nombre, "es");
    if (byName !== 0) {
      return byName;
    }
    return a.sucursalCodigo.localeCompare(b.sucursalCodigo, "es");
  });

  const availableLetters = Array.from(new Set(rows.map((item) => getPickingInitial(item.nombre))));
  if (state.letterFilter && !availableLetters.includes(state.letterFilter)) {
    state.letterFilter = "";
  }

  const visibleRows = state.letterFilter
    ? rows.filter((item) => getPickingInitial(item.nombre) === state.letterFilter)
    : rows;

  return {
    rows: visibleRows,
    totalRows: rows,
    availableLetters,
  };
}

function renderStats(rows) {
  const activeCount = state.pickings.filter((item) => item.activo).length;
  const inactiveCount = state.pickings.length - activeCount;
  const latestDate = rows.length
    ? rows.reduce((latest, item) => {
        const current = new Date(item.updatedAt || item.createdAt || 0).getTime();
        return current > latest ? current : latest;
      }, 0)
    : 0;

  pickingsStatActive.textContent = formatNumber(activeCount);
  pickingsStatInactive.textContent = formatNumber(inactiveCount);
  pickingsStatVisible.textContent = formatNumber(rows.length);
  pickingsStatUpdated.textContent = latestDate ? formatDateTime(latestDate) : "Sin datos";
}

function renderAlphabet(availableLetters) {
  if (!availableLetters.length) {
    pickingsAlphabet.innerHTML = "";
    return;
  }

  const letters = ["", ...availableLetters];
  pickingsAlphabet.innerHTML = letters
    .map((letter) => {
      const isActive = state.letterFilter === letter;
      const label = letter || "Todas";
      return `
        <button
          class="alphabet-button ${isActive ? "is-active" : ""}"
          type="button"
          data-letter-filter="${escapeHtml(letter)}"
          aria-pressed="${isActive ? "true" : "false"}"
        >
          ${escapeHtml(label)}
        </button>
      `;
    })
    .join("");
}

function renderResultsSummary(rows, totalRows) {
  const sucursalFilter = cleanString(pickingsFilterSucursal.value).toUpperCase();
  const statusFilter = cleanString(pickingsFilterStatus.value) || "active";
  const searchTerm = cleanString(pickingsSearchInput.value);
  const filters = [];

  if (sucursalFilter) {
    filters.push(`Sucursal ${sucursalFilter}`);
  }
  filters.push(statusFilter === "all" ? "todos los estados" : statusFilter === "inactive" ? "solo inactivos" : "solo activos");
  if (searchTerm) {
    filters.push(`búsqueda "${searchTerm}"`);
  }
  if (state.letterFilter) {
    filters.push(`inicial ${state.letterFilter}`);
  }

  pickingsResultsSummary.textContent = `Mostrando ${formatNumber(rows.length)} de ${formatNumber(totalRows.length)} resultados filtrados · ${filters.join(" · ")}`;
}

function renderPickingsList() {
  const { rows, totalRows, availableLetters } = getFilteredRows();
  renderStats(rows);
  renderAlphabet(availableLetters);
  renderResultsSummary(rows, totalRows);

  if (!rows.length) {
    pickingsList.innerHTML = `
      <article class="empty-state">
        No hay pickings para este filtro. Prueba cambiando la sucursal, el estado o la búsqueda.
      </article>
    `;
    return;
  }

  pickingsList.innerHTML = `
    <div class="pickings-table">
      <div class="pickings-row pickings-row--head">
        <div>Nombre</div>
        <div>Sucursal</div>
        <div>Estado</div>
        <div>Actualizado</div>
        <div>Acciones</div>
      </div>
      ${rows.map((item) => `
        <article class="pickings-row ${item.activo ? "" : "is-inactive"}" data-picking-id="${item.id}">
          <div class="pickings-cell" data-label="Nombre">
            <strong>${escapeHtml(item.nombre)}</strong>
            <small class="picking-name-note">Inicial ${escapeHtml(getPickingInitial(item.nombre))}</small>
          </div>
          <div class="pickings-cell" data-label="Sucursal">
            <strong>${escapeHtml(item.sucursalCodigo)}</strong>
            <small>${escapeHtml(item.sucursalNombre)}</small>
          </div>
          <div class="pickings-cell" data-label="Estado">
            <span class="status-pill ${item.activo ? "is-active" : "is-inactive"}">${item.activo ? "Activo" : "Inactivo"}</span>
          </div>
          <div class="pickings-cell" data-label="Actualizado">
            <span>${escapeHtml(formatDateTime(item.updatedAt || item.createdAt))}</span>
          </div>
          <div class="pickings-cell picking-actions" data-label="Acciones">
            <button class="secondary-button" type="button" data-edit-picking="${item.id}">Editar</button>
            <button
              class="${item.activo ? "danger-button" : "secondary-button"}"
              type="button"
              data-toggle-picking="${item.id}"
              data-next-active="${item.activo ? "false" : "true"}"
            >
              ${item.activo ? "Desactivar" : "Reactivar"}
            </button>
          </div>
        </article>
      `).join("")}
    </div>
  `;
}

function buildBatchPreview() {
  const sucursalCodigo = cleanString(pickingSucursal.value).toUpperCase();
  const rawItems = parseBatchTokens(pickingBatchInput.value);
  const seen = new Map();
  const repeatedInput = [];
  const uniqueItems = [];

  rawItems.forEach((item) => {
    const normalized = normalizeText(item);
    const count = seen.get(normalized) || 0;
    seen.set(normalized, count + 1);
    if (count === 0) {
      uniqueItems.push(item);
    }
  });

  seen.forEach((count, normalized) => {
    if (count > 1) {
      const original = uniqueItems.find((item) => normalizeText(item) === normalized);
      if (original) {
        repeatedInput.push(original);
      }
    }
  });

  const existingByName = new Map(
    state.pickings
      .filter((item) => item.sucursalCodigo === sucursalCodigo)
      .map((item) => [normalizeText(item.nombre), item])
  );

  const creatable = [];
  const reactivable = [];
  const alreadyActive = [];

  uniqueItems.forEach((item) => {
    const existing = existingByName.get(normalizeText(item));
    if (!existing) {
      creatable.push(item);
      return;
    }
    if (existing.activo) {
      alreadyActive.push(item);
      return;
    }
    reactivable.push(item);
  });

  return {
    sucursalCodigo,
    rawCount: rawItems.length,
    uniqueCount: uniqueItems.length,
    creatable,
    reactivable,
    alreadyActive,
    repeatedInput,
    toProcess: [...creatable, ...reactivable],
  };
}

function renderBatchPreview() {
  const preview = buildBatchPreview();
  state.batchPreview = preview;

  if (state.editingId) {
    pickingBatchSummary.innerHTML = `
      <article class="empty-state">
        La carga masiva se pausa mientras editas un picking. Cancela la edición para volver a usarla.
      </article>
    `;
    pickingBatchPreview.innerHTML = "";
    setSavingState(false);
    return;
  }

  if (!preview.rawCount) {
    pickingBatchSummary.innerHTML = `
      <article class="empty-state">
        Pega una lista para ver qué se creará, qué se reactivará y qué se omitirá.
      </article>
    `;
    pickingBatchPreview.innerHTML = "";
    setSavingState(false);
    return;
  }

  const summaryItems = [
    { label: "Detectados", value: preview.rawCount },
    { label: "Únicos", value: preview.uniqueCount },
    { label: "Nuevos", value: preview.creatable.length },
    { label: "Reactivables", value: preview.reactivable.length },
    { label: "Omitidos", value: preview.alreadyActive.length + preview.repeatedInput.length },
  ];

  pickingBatchSummary.innerHTML = summaryItems
    .map((item) => `
      <article class="batch-stat">
        <span class="stat-label">${escapeHtml(item.label)}</span>
        <strong>${escapeHtml(formatNumber(item.value))}</strong>
      </article>
    `)
    .join("");

  const previewGroups = [
    {
      title: "Se crearán",
      items: preview.creatable,
      empty: "No hay pickings nuevos para crear.",
    },
    {
      title: "Se reactivarán",
      items: preview.reactivable,
      empty: "No hay pickings inactivos para reactivar.",
    },
    {
      title: "Se omitirán",
      items: [...preview.alreadyActive, ...preview.repeatedInput.map((item) => `${item} (repetido en texto)`)],
      empty: "No hay elementos omitidos.",
    },
  ];

  pickingBatchPreview.innerHTML = `
    <div class="batch-preview-grid">
      ${previewGroups.map((group) => `
        <article class="batch-preview-card">
          <h4>${escapeHtml(group.title)}</h4>
          ${group.items.length
            ? `<ul class="batch-preview-list">${group.items.slice(0, 12).map((item) => `<li>${escapeHtml(item)}</li>`).join("")}${group.items.length > 12 ? `<li>+ ${escapeHtml(formatNumber(group.items.length - 12))} más</li>` : ""}</ul>`
            : `<p class="muted">${escapeHtml(group.empty)}</p>`}
        </article>
      `).join("")}
    </div>
  `;

  setSavingState(false);
}

async function loadPickings({ preserveFilter = true } = {}) {
  const previousFilter = preserveFilter ? cleanString(pickingsFilterSucursal.value).toUpperCase() : "";
  const payload = await requestApi("/api/admin/sucursales?resource=pickings&includeInactive=true", { method: "GET" });
  state.sucursales = Array.isArray(payload?.sucursales) ? payload.sucursales : [];
  state.pickings = Array.isArray(payload?.pickings) ? payload.pickings : [];
  const ownSucursal = cleanString(state.session?.sucursal).toUpperCase();

  fillSelect(pickingSucursal, state.sucursales, (item) => ({
    value: item.codigo,
    label: `${item.codigo} · ${item.nombre}`,
  }));

  fillSelect(
    pickingsFilterSucursal,
    [{ codigo: "", nombre: "Todas las sucursales" }, ...state.sucursales],
    (item) => ({
      value: item.codigo,
      label: item.codigo ? `${item.codigo} · ${item.nombre}` : item.nombre,
    })
  );

  if (state.sucursales.length) {
    const nextFilter = previousFilter && state.sucursales.some((item) => item.codigo === previousFilter)
      ? previousFilter
      : "";
    pickingsFilterSucursal.value = nextFilter;
  }

  if (!isAdminSession() && ownSucursal) {
    pickingSucursal.value = ownSucursal;
    pickingsFilterSucursal.value = ownSucursal;
    pickingSucursal.disabled = true;
    pickingsFilterSucursal.disabled = true;
  } else {
    pickingSucursal.disabled = false;
    pickingsFilterSucursal.disabled = false;
  }

  if (!cleanString(pickingsFilterStatus.value)) {
    pickingsFilterStatus.value = "active";
  }

  renderPickingsList();
  renderBatchPreview();
}

function openActionModal(picking, nextActive) {
  state.actionTarget = {
    id: picking.id,
    nextActive,
    nombre: picking.nombre,
    sucursalCodigo: picking.sucursalCodigo,
  };

  const actionLabel = nextActive ? "Reactivar" : "Desactivar";
  pickingModalTitle.textContent = `${actionLabel} picking`;
  pickingModalMessage.textContent = nextActive
    ? `Se reactivará ${picking.nombre} en ${picking.sucursalCodigo}. El historial se mantendrá.`
    : `Se desactivará ${picking.nombre} en ${picking.sucursalCodigo}. Podrás reactivarlo más tarde sin perder historial.`;
  pickingModalConfirm.textContent = actionLabel;
  pickingModal.hidden = false;
}

function closeActionModal() {
  state.actionTarget = null;
  pickingModal.hidden = true;
  pickingModalConfirm.textContent = "Confirmar";
}

async function submitSinglePicking({ continueEditing = false } = {}) {
  const nombre = cleanString(pickingNombre.value);
  const sucursalCodigo = cleanString(pickingSucursal.value).toUpperCase();

  if (!sucursalCodigo) {
    pickingStatus.textContent = "Selecciona la sucursal.";
    return;
  }
  if (!nombre) {
    pickingStatus.textContent = "Ingresa el nombre del picking.";
    return;
  }

  setSavingState(true, "single");

  try {
    if (state.editingId) {
      await requestApi("/api/admin/sucursales?resource=pickings", {
        method: "PATCH",
        body: JSON.stringify({
          id: state.editingId,
          nombre,
        }),
      });
      pickingStatus.textContent = "Picking actualizado correctamente.";
    } else {
      await requestApi("/api/admin/sucursales?resource=pickings", {
        method: "POST",
        body: JSON.stringify({
          sucursalCodigo,
          nombre,
        }),
      });
      pickingStatus.textContent = "Picking guardado correctamente.";
    }

    await loadPickings({ preserveFilter: true });
    pickingsFilterSucursal.value = sucursalCodigo;
    state.letterFilter = "";
    renderPickingsList();

    if (continueEditing && !state.editingId) {
      pickingNombre.value = "";
      setView("create");
      pickingNombre.focus();
    } else {
      resetEditor({ preserveSucursal: true });
      setView("manage");
    }
  } catch (error) {
    pickingStatus.textContent = error.message || "No se pudo guardar picking.";
  } finally {
    setSavingState(false);
  }
}

async function submitBatchPickings() {
  const preview = buildBatchPreview();
  const sucursalCodigo = cleanString(pickingSucursal.value).toUpperCase();

  if (!sucursalCodigo) {
    pickingStatus.textContent = "Selecciona la sucursal para la carga masiva.";
    return;
  }
  if (state.editingId) {
    pickingStatus.textContent = "Cancela la edición actual antes de usar la carga masiva.";
    return;
  }
  if (!preview.rawCount) {
    pickingStatus.textContent = "Pega al menos un picking para procesar la carga masiva.";
    return;
  }
  if (!preview.toProcess.length) {
    pickingStatus.textContent = "No hay cambios por aplicar: todos los pickings ya existen o están repetidos en la lista.";
    return;
  }

  setSavingState(true, "batch");

  try {
    for (const item of preview.toProcess) {
      await requestApi("/api/admin/sucursales?resource=pickings", {
        method: "POST",
        body: JSON.stringify({
          sucursalCodigo,
          nombre: item,
        }),
      });
    }

    const createdCount = preview.creatable.length;
    const reactivatedCount = preview.reactivable.length;
    const omittedCount = preview.alreadyActive.length + preview.repeatedInput.length;

    pickingStatus.textContent = `${formatNumber(createdCount)} nuevos, ${formatNumber(reactivatedCount)} reactivados y ${formatNumber(omittedCount)} omitidos.`;
    pickingBatchInput.value = "";
    await loadPickings({ preserveFilter: true });
    pickingsFilterSucursal.value = sucursalCodigo;
    pickingsFilterStatus.value = "active";
    pickingsSearchInput.value = "";
    state.letterFilter = "";
    renderPickingsList();
    renderBatchPreview();
    setView("manage");
  } catch (error) {
    pickingStatus.textContent = error.message || "No se pudo procesar la carga masiva.";
  } finally {
    setSavingState(false);
  }
}

async function updatePickingState() {
  if (!state.actionTarget) {
    return;
  }

  pickingModalConfirm.disabled = true;
  pickingModalConfirm.textContent = state.actionTarget.nextActive ? "Reactivando..." : "Desactivando...";

  try {
    await requestApi("/api/admin/sucursales?resource=pickings", {
      method: "PATCH",
      body: JSON.stringify({
        id: state.actionTarget.id,
        activo: state.actionTarget.nextActive,
      }),
    });
    pickingStatus.textContent = state.actionTarget.nextActive
      ? "Picking reactivado correctamente."
      : "Picking desactivado correctamente.";
    closeActionModal();
    await loadPickings({ preserveFilter: true });
    renderPickingsList();
  } catch (error) {
    pickingStatus.textContent = error.message || "No se pudo actualizar el picking.";
  } finally {
    pickingModalConfirm.disabled = false;
    if (!pickingModal.hidden) {
      pickingModalConfirm.textContent = state.actionTarget?.nextActive ? "Reactivar" : "Desactivar";
    }
  }
}

function clearFilters() {
  pickingsSearchInput.value = "";
  pickingsFilterStatus.value = "active";
  state.letterFilter = "";
  if (isAdminSession()) {
    pickingsFilterSucursal.value = "";
  }
  renderPickingsList();
}

function handleListAction(event) {
  const editButton = event.target.closest("[data-edit-picking]");
  if (editButton) {
    const id = Number(editButton.dataset.editPicking);
    const target = state.pickings.find((item) => Number(item.id) === id);
    if (target) {
      fillEditor(target);
    }
    return;
  }

  const toggleButton = event.target.closest("[data-toggle-picking]");
  if (toggleButton) {
    const id = Number(toggleButton.dataset.togglePicking);
    const nextActive = toggleButton.dataset.nextActive === "true";
    const target = state.pickings.find((item) => Number(item.id) === id);
    if (target) {
      openActionModal(target, nextActive);
    }
  }
}

function handleAlphabetClick(event) {
  const button = event.target.closest("[data-letter-filter]");
  if (!button) {
    return;
  }
  const letter = cleanString(button.dataset.letterFilter);
  state.letterFilter = state.letterFilter === letter ? "" : letter;
  renderPickingsList();
}

async function handleFormSubmit(event) {
  event.preventDefault();
  const submitMode = event?.submitter?.dataset?.saveMode === "continue" ? "continue" : "normal";
  await submitSinglePicking({ continueEditing: submitMode === "continue" });
}

async function init() {
  const hasSession = await ensureAuthenticatedSession();
  if (!hasSession) {
    return;
  }

  if (!roleIsManager(state.session)) {
    pickingsBlocked.hidden = false;
    pickingsMain.hidden = true;
    return;
  }

  renderUserBadge();
  pickingsBlocked.hidden = true;
  pickingsMain.hidden = false;
  setView("manage");

  [pickingsManageTab, pickingsCreateTab].forEach((button) => {
    button.addEventListener("click", () => {
      const nextView = button.dataset.viewTarget;
      if (nextView === "create" && !state.editingId) {
        useCurrentFilterInEditor();
      }
      setView(nextView);
    });
  });

  pickingForm.addEventListener("submit", handleFormSubmit);
  cancelPickingEditButton.addEventListener("click", () => {
    resetEditor({ preserveSucursal: true });
    setView("manage");
  });
  savePickingBatchButton.addEventListener("click", submitBatchPickings);

  pickingsSearchInput.addEventListener("input", renderPickingsList);
  pickingsFilterSucursal.addEventListener("change", () => {
    if (!state.editingId) {
      useCurrentFilterInEditor();
    }
    state.letterFilter = "";
    renderPickingsList();
  });
  pickingsFilterStatus.addEventListener("change", () => {
    state.letterFilter = "";
    renderPickingsList();
  });
  clearPickingsFiltersButton.addEventListener("click", clearFilters);
  newPickingShortcutButton.addEventListener("click", () => {
    resetEditor({ preserveSucursal: true });
    useCurrentFilterInEditor();
    setView("create");
    pickingNombre.focus();
  });
  pickingsAlphabet.addEventListener("click", handleAlphabetClick);
  pickingsList.addEventListener("click", handleListAction);

  pickingSucursal.addEventListener("change", renderBatchPreview);
  pickingBatchInput.addEventListener("input", renderBatchPreview);

  pickingModalBackdrop.addEventListener("click", closeActionModal);
  pickingModalCancel.addEventListener("click", closeActionModal);
  pickingModalConfirm.addEventListener("click", updatePickingState);

  await loadPickings({ preserveFilter: false });
  resetEditor({ preserveSucursal: true });
}

init().catch(() => {
  redirectToLogin();
});
