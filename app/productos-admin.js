const state = {
  authToken: "",
  session: null,
  products: [],
  catalogSummary: null,
  currentMode: "new-codes",
  visibleCatalogCount: 0,
  drafts: {
    "new-codes": createEmptyDraft(),
    prices: createEmptyDraft(),
  },
};

function createEmptyDraft() {
  return {
    fileName: "Sin archivo",
    rawRows: [],
    validatedRows: [],
    actionableRows: [],
    filter: "actionable",
    summary: {
      totalRows: 0,
      validRows: 0,
      actionableRows: 0,
      newRows: 0,
      updateRows: 0,
      unchangedRows: 0,
      errorRows: 0,
    },
    busy: false,
  };
}

const catalogMain = document.querySelector("#catalogMain");
const catalogBlocked = document.querySelector("#catalogBlocked");
const catalogBlockedTitle = document.querySelector("#catalogBlockedTitle");
const catalogBlockedMessage = document.querySelector("#catalogBlockedMessage");
const catalogUserBadge = document.querySelector("#catalogUserBadge");
const catalogScope = document.querySelector("#catalogScope");
const catalogStatus = document.querySelector("#catalogStatus");
const summaryTotalProductos = document.querySelector("#summaryTotalProductos");
const summaryActivos = document.querySelector("#summaryActivos");
const summaryUpdatedAt = document.querySelector("#summaryUpdatedAt");
const summaryFocusLabel = document.querySelector("#summaryFocusLabel");
const summaryFocusValue = document.querySelector("#summaryFocusValue");

const catalogModeNewCodes = document.querySelector("#catalogModeNewCodes");
const catalogModePrices = document.querySelector("#catalogModePrices");
const catalogModeCatalog = document.querySelector("#catalogModeCatalog");
const catalogTabButtons = Array.from(document.querySelectorAll("[data-catalog-mode]"));

const catalogSearchInput = document.querySelector("#catalogSearchInput");
const catalogStatusFilter = document.querySelector("#catalogStatusFilter");
const catalogSortSelect = document.querySelector("#catalogSortSelect");
const catalogResultsSummary = document.querySelector("#catalogResultsSummary");
const catalogTable = document.querySelector("#catalogTable");

const importModeRefs = {
  "new-codes": {
    templateButton: document.querySelector("#downloadNewCodesTemplate"),
    exampleButton: document.querySelector("#downloadExampleTemplate"),
    fileInput: document.querySelector("#newCodesFile"),
    dropZone: document.querySelector("#newCodesDropZone"),
    fileName: document.querySelector("#newCodesFileName"),
    countLabel: document.querySelector("#newCodesCount"),
    importButton: document.querySelector("#importNewCodesButton"),
    previewFilter: document.querySelector("#newCodesPreviewFilter"),
    summary: document.querySelector("#newCodesValidationSummary"),
    preview: document.querySelector("#newCodesPreview"),
  },
  prices: {
    exportButton: document.querySelector("#downloadPricesTemplate"),
    fileInput: document.querySelector("#pricesFile"),
    dropZone: document.querySelector("#pricesDropZone"),
    fileName: document.querySelector("#pricesFileName"),
    countLabel: document.querySelector("#pricesCount"),
    importButton: document.querySelector("#importPricesButton"),
    previewFilter: document.querySelector("#pricesPreviewFilter"),
    summary: document.querySelector("#pricesValidationSummary"),
    preview: document.querySelector("#pricesPreview"),
  },
};

function cleanString(value) {
  return String(value || "").trim();
}

/** Orden ascendente código (menor → mayor), con criterio numérico cuando aplica. */
function compareCodigoAsc(leftCodigo, rightCodigo) {
  const a = cleanString(leftCodigo);
  const b = cleanString(rightCodigo);
  return a.localeCompare(b, "es", { numeric: true, sensitivity: "base" });
}

function normalizeText(value) {
  return cleanString(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatDateTime(value) {
  if (!value) return "Códigos base ok";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Códigos base ok";
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = String(date.getFullYear());
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${day}/${month}/${year} · ${hours}:${minutes}`;
}

function formatMoney(value) {
  return new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

function formatNumber(value) {
  return new Intl.NumberFormat("es-CL").format(Number(value) || 0);
}

function normalizeRole(value) {
  return window.MUESTRAS_SESSION?.normalizeRoleCode?.(value) || cleanString(value).toLowerCase();
}

function isCatalogManager(session) {
  const role = normalizeRole(session?.rol);
  return role === "admin" || role === "jefe";
}

function redirectToLogin() {
  const next = encodeURIComponent(`${window.location.pathname}${window.location.search}`);
  window.location.replace(`/login?next=${next}`);
}

function showBlocked(title, message) {
  catalogMain.hidden = true;
  catalogBlocked.hidden = false;
  catalogBlockedTitle.textContent = title;
  catalogBlockedMessage.textContent = message;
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

function syncHeader() {
  const session = state.session;
  const role = normalizeRole(session?.rol) === "admin" ? "Admin" : "Jefe sucursal";
  const scope = session?.isAdmin ? "Global" : (session?.sucursalNombre || session?.sucursal || "Sucursal");
  catalogUserBadge.textContent = `${session?.nombre || "Usuario"} · ${role} · ${scope}`;
  catalogUserBadge.hidden = false;
  catalogScope.textContent = normalizeRole(session?.rol) === "admin"
    ? "Catálogo base · todas las sucursales."
    : `Catálogo base · ${scope}.`;
}

function normalizeCsvCell(value) {
  const text = cleanString(value);
  if (/[;"\n,]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function hasXlsxSupport() {
  return typeof window.XLSX !== "undefined";
}

function downloadCsv(filename, rows) {
  const csv = `\uFEFF${rows.map((row) => row.map(normalizeCsvCell).join(";")).join("\n")}`;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function downloadSpreadsheet(filenameBase, rows) {
  if (!hasXlsxSupport()) {
    downloadCsv(`${filenameBase}.csv`, rows);
    return;
  }

  const workbook = window.XLSX.utils.book_new();
  const worksheet = window.XLSX.utils.aoa_to_sheet(rows);
  window.XLSX.utils.book_append_sheet(workbook, worksheet, "Catalogo");
  window.XLSX.writeFile(workbook, `${filenameBase}.xlsx`);
}

function buildEmptyTemplateRows() {
  return [
    ["codigo", "descripcion", "precio", "valor_x_caja", "unidad_venta", "familia"],
    ["", "", "", "", "", ""],
  ];
}

function buildCurrentCatalogRows() {
  return [
    ["codigo", "descripcion", "precio", "valor_x_caja", "unidad_venta", "familia"],
    ...state.products.map((product) => [
      product.codigo,
      product.descripcion,
      String(product.precio ?? 0),
      String(product.valorCaja ?? 0),
      product.unidadVenta || "",
      product.familia || "",
    ]),
  ];
}

function buildExampleRows() {
  return [
    ["codigo", "descripcion", "precio", "valor_x_caja", "unidad_venta", "familia"],
    ["6100", "PRODUCTO DEMO A X06 UNIDADES", "12890", "2148", "Caja", "Demo"],
    ["6101", "PRODUCTO DEMO B X12 UNIDADES", "18600", "1550", "Caja", "Demo"],
    ["6102", "PRODUCTO DEMO C X24 UNIDADES", "15420", "2570", "Caja", "Demo"],
  ];
}

function getFallbackProducts() {
  const source = Array.isArray(window.APP_PRODUCTOS) ? window.APP_PRODUCTOS : [];
  const seen = new Set();
  return source
    .map((product) => {
      const codigo = cleanString(product.codigo || product.codigoOriginal);
      if (!codigo || seen.has(codigo)) return null;
      seen.add(codigo);
      return {
        codigo,
        descripcion: cleanString(product.descripcion) || "Sin descripción",
        precio: Number(product.precio || 0),
        valorCaja: Number(product.valorCaja || 0),
        unidadVenta: cleanString(product.unidadVenta),
        familia: cleanString(product.familia),
        activo: true,
        updatedAt: null,
      };
    })
    .filter(Boolean);
}

function parseCsv(text) {
  const normalized = String(text || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (!normalized) return [];
  const lines = normalized.split("\n").filter(Boolean);
  const separator = (lines[0].match(/;/g) || []).length >= (lines[0].match(/,/g) || []).length ? ";" : ",";

  const parseLine = (line) => {
    const cells = [];
    let current = "";
    let inQuotes = false;
    for (let index = 0; index < line.length; index += 1) {
      const char = line[index];
      const next = line[index + 1];
      if (char === '"') {
        if (inQuotes && next === '"') {
          current += '"';
          index += 1;
        } else {
          inQuotes = !inQuotes;
        }
        continue;
      }
      if (char === separator && !inQuotes) {
        cells.push(current.trim());
        current = "";
        continue;
      }
      current += char;
    }
    cells.push(current.trim());
    return cells;
  };

  const [headerLine, ...bodyLines] = lines;
  const headers = parseLine(headerLine).map((header) => header.trim().toLowerCase());
  return bodyLines
    .map(parseLine)
    .filter((cells) => cells.some((cell) => cleanString(cell)))
    .map((cells) => Object.fromEntries(headers.map((header, index) => [header, cells[index] ?? ""])));
}

function parseSpreadsheet(file, text, arrayBuffer) {
  const lowerName = cleanString(file?.name).toLowerCase();
  const isXlsx = lowerName.endsWith(".xlsx");
  if (isXlsx && hasXlsxSupport()) {
    const workbook = window.XLSX.read(arrayBuffer, { type: "array" });
    const firstSheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[firstSheetName];
    return window.XLSX.utils.sheet_to_json(worksheet, {
      defval: "",
      raw: false,
    }).map((row) => {
      const normalized = {};
      Object.keys(row || {}).forEach((key) => {
        normalized[cleanString(key).toLowerCase()] = row[key];
      });
      return normalized;
    });
  }
  return parseCsv(text);
}

function normalizeProductCode(value) {
  const raw = cleanString(value).replace(",", ".");
  if (!raw) return "";
  const numeric = Number(raw);
  if (Number.isFinite(numeric)) {
    return Number.isInteger(numeric) ? String(numeric) : String(numeric);
  }
  return raw.toUpperCase();
}

function parseMoneyLoose(value) {
  const original = cleanString(value);
  const direct = Number(original);
  if (original && Number.isFinite(direct) && direct >= 0) {
    return { value: Number(direct.toFixed(2)), invalid: false };
  }
  const raw = original.replace(/\./g, "").replace(",", ".");
  if (!raw) {
    return { value: 0, invalid: false };
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return { value: 0, invalid: true };
  }
  return { value: Number(parsed.toFixed(2)), invalid: false };
}

function hasOwnField(row, field) {
  return Object.prototype.hasOwnProperty.call(row || {}, field);
}

function getCatalogMap() {
  return new Map(state.products.map((product) => [normalizeProductCode(product.codigo), product]));
}

function validateDraftRows(rows, mode) {
  const catalogMap = getCatalogMap();
  const seenCodes = new Set();

  const validatedRows = rows.map((row, index) => {
    const line = index + 2;
    const codigo = normalizeProductCode(row?.codigo);
    const descripcion = cleanString(row?.descripcion);
    const precioInfo = parseMoneyLoose(row?.precio);
    const valorInfo = parseMoneyLoose(row?.valor_x_caja);
    const hasUnidadVenta = hasOwnField(row, "unidad_venta") || hasOwnField(row, "unidadVenta");
    const hasFamilia = hasOwnField(row, "familia");
    const rawUnidadVenta = cleanString(row?.unidad_venta || row?.unidadVenta);
    const rawFamilia = cleanString(row?.familia);
    const issues = [];

    if (!codigo) {
      issues.push("Falta código");
    } else if (seenCodes.has(codigo)) {
      issues.push(`Código ${codigo} repetido en el archivo`);
    } else {
      seenCodes.add(codigo);
    }

    if (!descripcion) {
      issues.push("Falta descripción");
    }
    if (precioInfo.invalid) {
      issues.push("Precio inválido");
    }
    if (valorInfo.invalid) {
      issues.push("Valor x caja inválido");
    }

    let status = "error";
    let label = "Con error";
    let note = issues.join(" · ");
    let actionable = false;

    if (!issues.length) {
      const existing = catalogMap.get(codigo);
      const unidadVenta = hasUnidadVenta ? rawUnidadVenta : cleanString(existing?.unidadVenta);
      const familia = hasFamilia ? rawFamilia : cleanString(existing?.familia);
      if (!existing) {
        status = "new";
        label = "Nuevo";
        note = "Se agregará al catálogo";
        actionable = true;
      } else {
        const sameDescription = normalizeText(existing.descripcion) === normalizeText(descripcion);
        const samePrice = Number(existing.precio || 0) === precioInfo.value;
        const sameBox = Number(existing.valorCaja || 0) === valorInfo.value;
        const sameUnit = normalizeText(existing.unidadVenta) === normalizeText(unidadVenta);
        const sameFamily = normalizeText(existing.familia) === normalizeText(familia);
        const changes = [];

        if (!sameDescription) {
          changes.push("descripción");
        }
        if (!samePrice) {
          changes.push("precio");
        }
        if (!sameBox) {
          changes.push("valor x caja");
        }
        if (!sameUnit) {
          changes.push("unidad venta");
        }
        if (!sameFamily) {
          changes.push("familia");
        }

        if (!changes.length) {
          status = "unchanged";
          label = "Sin cambios";
          note = "Ya coincide con el catálogo";
        } else {
          status = "update";
          label = mode === "prices" ? "Actualiza" : "Actualiza";
          note = `Cambiará ${changes.join(", ")}`;
          actionable = true;
        }
      }
    }

    const existing = catalogMap.get(codigo);
    const unidadVenta = hasUnidadVenta ? rawUnidadVenta : cleanString(existing?.unidadVenta);
    const familia = hasFamilia ? rawFamilia : cleanString(existing?.familia);

    return {
      line,
      codigo,
      descripcion,
      precio: precioInfo.value,
      valor_x_caja: valorInfo.value,
      unidad_venta: unidadVenta,
      familia,
      __hasUnidadVenta: hasUnidadVenta,
      __hasFamilia: hasFamilia,
      status,
      label,
      note,
      actionable,
    };
  });

  const summary = {
    totalRows: validatedRows.length,
    validRows: validatedRows.filter((row) => row.status !== "error").length,
    actionableRows: validatedRows.filter((row) => row.actionable).length,
    newRows: validatedRows.filter((row) => row.status === "new").length,
    updateRows: validatedRows.filter((row) => row.status === "update").length,
    unchangedRows: validatedRows.filter((row) => row.status === "unchanged").length,
    errorRows: validatedRows.filter((row) => row.status === "error").length,
  };

  const actionableRows = validatedRows
    .filter((row) => row.actionable)
    .map((row) => ({
      codigo: row.codigo,
      descripcion: row.descripcion,
      precio: row.precio,
      valor_x_caja: row.valor_x_caja,
      unidad_venta: row.unidad_venta,
      familia: row.familia,
      __hasUnidadVenta: row.__hasUnidadVenta,
      __hasFamilia: row.__hasFamilia,
    }));

  return {
    validatedRows,
    actionableRows,
    summary,
  };
}

function setMode(mode) {
  state.currentMode = ["new-codes", "prices", "catalog"].includes(mode) ? mode : "new-codes";
  catalogModeNewCodes.hidden = state.currentMode !== "new-codes";
  catalogModePrices.hidden = state.currentMode !== "prices";
  catalogModeCatalog.hidden = state.currentMode !== "catalog";

  catalogTabButtons.forEach((button) => {
    const active = button.dataset.catalogMode === state.currentMode;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
  });

  renderFocusSummary();
}

function renderFocusSummary() {
  if (state.currentMode === "catalog") {
    summaryFocusLabel.textContent = "Coincidencias";
    summaryFocusValue.textContent = formatNumber(state.visibleCatalogCount);
    return;
  }

  const draft = state.drafts[state.currentMode];
  summaryFocusLabel.textContent = "Para importar";
  summaryFocusValue.textContent = formatNumber(draft.summary.actionableRows);
}

function syncSummary(summary) {
  summaryTotalProductos.textContent = formatNumber(summary?.totalProductos || 0);
  summaryActivos.textContent = formatNumber(summary?.activos || 0);
  summaryUpdatedAt.textContent = formatDateTime(summary?.updatedAt);
  renderFocusSummary();
}

function getFilteredCatalogProducts() {
  const searchTerm = normalizeText(catalogSearchInput.value);
  const statusFilter = cleanString(catalogStatusFilter.value) || "active";
  const sortMode = cleanString(catalogSortSelect.value) || "codigo";

  let rows = state.products.filter((product) => {
    if (statusFilter === "active" && product.activo !== true) {
      return false;
    }
    if (statusFilter === "inactive" && product.activo === true) {
      return false;
    }
    if (!searchTerm) {
      return true;
    }
    return `${normalizeText(product.codigo)} ${normalizeText(product.descripcion)} ${normalizeText(product.familia)}`.includes(searchTerm);
  });

  rows = rows.sort((left, right) => {
    if (sortMode === "descripcion") {
      return left.descripcion.localeCompare(right.descripcion, "es", { numeric: true, sensitivity: "base" })
        || compareCodigoAsc(left.codigo, right.codigo);
    }
    if (sortMode === "precio") {
      return Number(right.precio || 0) - Number(left.precio || 0) || compareCodigoAsc(left.codigo, right.codigo);
    }
    if (sortMode === "updated") {
      const leftTime = new Date(left.updatedAt || 0).getTime();
      const rightTime = new Date(right.updatedAt || 0).getTime();
      return rightTime - leftTime || compareCodigoAsc(left.codigo, right.codigo);
    }
    return compareCodigoAsc(left.codigo, right.codigo);
  });

  return rows;
}

function renderCatalogTable() {
  const rows = getFilteredCatalogProducts();
  state.visibleCatalogCount = rows.length;
  const statusFilter = cleanString(catalogStatusFilter.value) || "active";
  const sortMode = cleanString(catalogSortSelect.value) || "codigo";
  const filters = [
    statusFilter === "all" ? "todos" : statusFilter === "inactive" ? "inactivos" : "activos",
    sortMode === "descripcion" ? "por descripción" : sortMode === "precio" ? "por precio" : sortMode === "updated" ? "por fecha" : "por código",
  ];
  const searchTerm = cleanString(catalogSearchInput.value);
  if (searchTerm) {
    filters.push(`“${searchTerm}”`);
  }
  catalogResultsSummary.textContent = `${formatNumber(rows.length)} de ${formatNumber(state.products.length)} · ${filters.join(" · ")}`;

  if (!rows.length) {
    catalogTable.innerHTML = '<div class="empty-state">Sin resultados con este filtro.</div>';
    renderFocusSummary();
    return;
  }

  catalogTable.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Código</th>
          <th>Descripción</th>
          <th>Precio</th>
          <th>Valor x caja</th>
          <th>Unidad venta</th>
          <th>Familia</th>
          <th>Estado</th>
          <th>Actualizado</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map((product) => `
          <tr class="${product.activo ? "" : "catalog-row-inactive"}">
            <td>${escapeHtml(product.codigo)}</td>
            <td>${escapeHtml(product.descripcion)}</td>
            <td>${formatMoney(product.precio)}</td>
            <td>${formatMoney(product.valorCaja)}</td>
            <td>${escapeHtml(product.unidadVenta || "-")}</td>
            <td>${escapeHtml(product.familia || "-")}</td>
            <td>
              <span class="status-chip ${product.activo ? "is-new" : "is-unchanged"}">${product.activo ? "Activo" : "Inactivo"}</span>
            </td>
            <td>${formatDateTime(product.updatedAt)}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;

  renderFocusSummary();
}

function getDraftPreviewRows(mode) {
  const draft = state.drafts[mode];
  const filter = draft.filter || "actionable";
  if (filter === "errors") {
    return draft.validatedRows.filter((row) => row.status === "error");
  }
  if (filter === "unchanged") {
    return draft.validatedRows.filter((row) => row.status === "unchanged");
  }
  if (filter === "actionable") {
    return draft.validatedRows.filter((row) => row.actionable);
  }
  return draft.validatedRows;
}

function renderDraftSummary(mode) {
  const draft = state.drafts[mode];
  const refs = importModeRefs[mode];
  const stats = [
    { label: "Filas", value: draft.summary.totalRows },
    { label: "Válidas", value: draft.summary.validRows },
    { label: "Nuevas", value: draft.summary.newRows },
    { label: "Actualiza", value: draft.summary.updateRows },
    { label: "Sin cambios", value: draft.summary.unchangedRows },
    { label: "Errores", value: draft.summary.errorRows },
  ];

  refs.summary.innerHTML = stats
    .map((item) => `
      <article class="validation-stat">
        <span>${escapeHtml(item.label)}</span>
        <strong>${escapeHtml(formatNumber(item.value))}</strong>
      </article>
    `)
    .join("");
}

function renderDraftPreview(mode) {
  const draft = state.drafts[mode];
  const refs = importModeRefs[mode];
  refs.fileName.textContent = draft.fileName;
  refs.countLabel.textContent = draft.summary.totalRows
    ? `${formatNumber(draft.summary.totalRows)} filas cargadas · ${formatNumber(draft.summary.actionableRows)} listas`
    : "0 filas cargadas";
  refs.importButton.disabled = draft.summary.actionableRows === 0 || draft.busy;
  refs.importButton.textContent = draft.busy ? "Importando…" : "Importar";
  refs.previewFilter.value = draft.filter;
  renderDraftSummary(mode);

  if (!draft.validatedRows.length) {
    refs.preview.className = "preview-table empty-state";
    refs.preview.textContent = mode === "new-codes"
      ? "Subí un archivo para ver filas nuevas, actualizaciones y errores."
      : "Exportá o subí un archivo para ver qué cambia antes de importar.";
    return;
  }

  const filteredRows = getDraftPreviewRows(mode).slice(0, 14);
  if (!filteredRows.length) {
    refs.preview.className = "preview-table empty-state";
    refs.preview.textContent = "No hay filas para el filtro seleccionado.";
    return;
  }

  refs.preview.className = "preview-table";
  refs.preview.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Línea</th>
          <th>Estado</th>
          <th>Código</th>
          <th>Descripción</th>
          <th>Precio</th>
          <th>Valor x caja</th>
          <th>Unidad venta</th>
          <th>Familia</th>
          <th>Observaciones</th>
        </tr>
      </thead>
      <tbody>
        ${filteredRows.map((row) => `
          <tr>
            <td>${escapeHtml(formatNumber(row.line))}</td>
            <td><span class="status-chip is-${escapeHtml(row.status)}">${escapeHtml(row.label)}</span></td>
            <td>${escapeHtml(row.codigo || "-")}</td>
            <td>${escapeHtml(row.descripcion || "-")}</td>
            <td>${escapeHtml(row.codigo ? formatMoney(row.precio) : "-")}</td>
            <td>${escapeHtml(row.codigo ? formatMoney(row.valor_x_caja) : "-")}</td>
            <td>${escapeHtml(row.codigo ? row.unidad_venta || "-" : "-")}</td>
            <td>${escapeHtml(row.codigo ? row.familia || "-" : "-")}</td>
            <td>${escapeHtml(row.note || "-")}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

function renderAllDrafts() {
  renderDraftPreview("new-codes");
  renderDraftPreview("prices");
  renderFocusSummary();
}

function updateDraftFromRows(mode, rows, fileName) {
  const validation = validateDraftRows(rows, mode);
  state.drafts[mode] = {
    ...state.drafts[mode],
    fileName,
    rawRows: rows,
    validatedRows: validation.validatedRows,
    actionableRows: validation.actionableRows,
    summary: validation.summary,
    busy: false,
  };
  renderAllDrafts();
}

function clearDraft(mode) {
  state.drafts[mode] = {
    ...createEmptyDraft(),
    filter: state.drafts[mode].filter,
  };
  const refs = importModeRefs[mode];
  refs.fileInput.value = "";
  renderAllDrafts();
}

function refreshDraftValidation() {
  ["new-codes", "prices"].forEach((mode) => {
    const draft = state.drafts[mode];
    if (!draft.rawRows.length) {
      return;
    }
    updateDraftFromRows(mode, draft.rawRows, draft.fileName);
  });
}

async function loadCatalog() {
  catalogStatus.textContent = "Cargando…";
  const payload = await requestApi("/api/auth/users?view=products-catalog", { method: "GET" });
  const apiProducts = Array.isArray(payload?.products) ? payload.products : [];
  const fallbackProducts = getFallbackProducts();
  const usingFallback = apiProducts.length === 0 && fallbackProducts.length > 0;
  state.products = usingFallback ? fallbackProducts : apiProducts;
  state.catalogSummary = {
    totalProductos: usingFallback ? fallbackProducts.length : payload?.summary?.totalProductos,
    activos: usingFallback ? fallbackProducts.length : payload?.summary?.activos,
    updatedAt: usingFallback ? null : payload?.summary?.updatedAt,
  };
  syncSummary(state.catalogSummary);
  renderCatalogTable();
  refreshDraftValidation();
  catalogStatus.textContent = `${formatNumber(state.products.length)} códigos en base`;
}

async function importRows(mode) {
  const draft = state.drafts[mode];
  if (!draft.actionableRows.length) {
    catalogStatus.textContent = "No hay filas listas para importar.";
    return;
  }

  state.drafts[mode].busy = true;
  renderDraftPreview(mode);

  try {
    catalogStatus.textContent = mode === "new-codes" ? "Importando códigos…" : "Importando precios…";
    const payload = await requestApi("/api/auth/users", {
      method: "PATCH",
      body: JSON.stringify({
        action: mode === "new-codes" ? "import-products-add" : "import-products-prices",
        rows: draft.actionableRows,
      }),
    });
    clearDraft(mode);
    await loadCatalog();
    setMode("catalog");
    catalogStatus.textContent = payload.message || "Listo · catálogo actualizado.";
  } catch (error) {
    catalogStatus.textContent = error.message || "No se pudo importar.";
  } finally {
    state.drafts[mode].busy = false;
    renderDraftPreview(mode);
  }
}

function bindFileInput(mode) {
  const refs = importModeRefs[mode];
  refs.fileInput.addEventListener("change", async () => {
    const file = refs.fileInput.files?.[0];
    if (!file) {
      return;
    }
    const text = await file.text();
    const buffer = await file.arrayBuffer();
    const rows = parseSpreadsheet(file, text, buffer);
    updateDraftFromRows(mode, rows, file.name);
  });

  ["dragenter", "dragover"].forEach((eventName) => {
    refs.dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      refs.dropZone.classList.add("is-dragging");
    });
  });

  ["dragleave", "dragend", "drop"].forEach((eventName) => {
    refs.dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      refs.dropZone.classList.remove("is-dragging");
    });
  });
}

async function init() {
  const hasSession = await ensureAuthenticatedSession();
  if (!hasSession) return;

  if (!isCatalogManager(state.session)) {
    showBlocked("Sin acceso", "Solo admin o jefe sucursal pueden gestionar el catálogo de códigos y precios.");
    return;
  }

  syncHeader();
  catalogMain.hidden = false;
  catalogBlocked.hidden = true;
  setMode("new-codes");

  catalogTabButtons.forEach((button) => {
    button.addEventListener("click", () => setMode(button.dataset.catalogMode));
  });

  importModeRefs["new-codes"].templateButton.addEventListener("click", () => {
    downloadSpreadsheet("plantilla_nuevos_codigos", buildEmptyTemplateRows());
  });
  importModeRefs["new-codes"].exampleButton.addEventListener("click", () => {
    downloadSpreadsheet("ejemplo_catalogo_codigos_y_precios", buildExampleRows());
  });
  importModeRefs.prices.exportButton.addEventListener("click", () => {
    downloadSpreadsheet("base_precios_actual", buildCurrentCatalogRows());
  });

  importModeRefs["new-codes"].importButton.addEventListener("click", () => importRows("new-codes"));
  importModeRefs.prices.importButton.addEventListener("click", () => importRows("prices"));

  importModeRefs["new-codes"].previewFilter.addEventListener("change", (event) => {
    state.drafts["new-codes"].filter = event.target.value;
    renderDraftPreview("new-codes");
  });
  importModeRefs.prices.previewFilter.addEventListener("change", (event) => {
    state.drafts.prices.filter = event.target.value;
    renderDraftPreview("prices");
  });

  bindFileInput("new-codes");
  bindFileInput("prices");

  catalogSearchInput.addEventListener("input", renderCatalogTable);
  catalogStatusFilter.addEventListener("change", renderCatalogTable);
  catalogSortSelect.addEventListener("change", renderCatalogTable);

  renderAllDrafts();
  await loadCatalog();
}

init().catch((error) => {
  console.error(error);
  showBlocked("No se pudo cargar catálogo", "Revisa la conexión o vuelve a intentarlo.");
});
