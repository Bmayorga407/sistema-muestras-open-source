const RECENT_SEARCHES_KEY = "muestras_codigos_recent_v1";
const SAMPLE_ERROR_SHORTCUT_SOURCE = "sample-error-picker";
const SAMPLE_ERROR_SHORTCUT_RESULT_KEY = "muestras-error-code-shortcut-result-v1";

const state = {
  authToken: "",
  session: null,
  products: [],
  sourceLabel: "Base",
  searchMode: "smart",
  currentQuery: "",
  currentResults: [],
  selectedRelatedIndex: -1,
  recentSearches: loadRecentSearches(),
  shortcutMode: false,
  returnTo: "/menu",
  initialQuery: "",
};

const codesMain = document.querySelector("#codesMain");
const codesBlocked = document.querySelector("#codesBlocked");
const codesBlockedTitle = document.querySelector("#codesBlockedTitle");
const codesBlockedMessage = document.querySelector("#codesBlockedMessage");
const codesUserBadge = document.querySelector("#codesUserBadge");
const codesBackLink = document.querySelector("#codesBackLink");
const codesScope = document.querySelector("#codesScope");
const codesStatus = document.querySelector("#codesStatus");
const codesCatalogCount = document.querySelector("#codesCatalogCount");
const codesResultsCount = document.querySelector("#codesResultsCount");
const codesSearchInput = document.querySelector("#codesSearchInput");
const codesClearSearch = document.querySelector("#codesClearSearch");
const searchModeButtons = Array.from(document.querySelectorAll("[data-search-mode]"));
const shortcutBanner = document.querySelector("#shortcutBanner");
const searchHintPills = Array.from(document.querySelectorAll(".search-hints .hint-pill"));
const recentSearchesPanel = document.querySelector("#recentSearchesPanel");
const recentSearches = document.querySelector("#recentSearches");
const resultsTitle = document.querySelector("#resultsTitle");
const resultsMeta = document.querySelector("#resultsMeta");
const featuredResult = document.querySelector("#featuredResult");
const codesResults = document.querySelector("#codesResults");
const codesToast = document.querySelector("#codesToast");

let copiedButtonTimeout = null;
let toastTimeout = null;

const pageParams = new URLSearchParams(window.location.search);
state.shortcutMode = pageParams.get("source") === SAMPLE_ERROR_SHORTCUT_SOURCE;
state.returnTo = cleanString(pageParams.get("returnTo")) || "/menu";
state.initialQuery = cleanString(pageParams.get("q"));

function cleanString(value) {
  return String(value || "").trim();
}

function writeSessionJson(key, value) {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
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

function formatMoney(value) {
  return new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

function configureShortcutMode() {
  if (!state.shortcutMode) {
    return;
  }
  document.body.classList.add("is-shortcut-mode");
  if (codesBackLink) {
    codesBackLink.href = state.returnTo;
    codesBackLink.textContent = "Volver al error";
  }
  if (shortcutBanner) {
    shortcutBanner.hidden = false;
  }
  codesScope.textContent = "Selecciona un código y vuelve al error.";
  if (searchHintPills[0]) {
    searchHintPills[0].textContent = "Enter usa el código";
  }
  if (searchHintPills[1]) {
    searchHintPills[1].textContent = "Flechas cambian selección";
  }
}

function redirectToLogin() {
  const next = encodeURIComponent(`${window.location.pathname}${window.location.search}`);
  window.location.replace(`/login?next=${next}`);
}

function showBlocked(title, message) {
  codesMain.hidden = true;
  codesBlocked.hidden = false;
  codesBlockedTitle.textContent = title;
  codesBlockedMessage.textContent = message;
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
  const roleLabelMap = {
    admin: "Admin",
    jefe: "Jefe sucursal",
    expedicion: "Expedición",
  };
  const role = cleanString(state.session?.rol).toLowerCase();
  const scope = state.session?.isAdmin
    ? "Global"
    : (state.session?.sucursalNombre || state.session?.sucursal || "Sucursal");
  codesUserBadge.textContent = `${state.session?.nombre || "Usuario"} · ${roleLabelMap[role] || role} · ${scope}`;
  codesUserBadge.hidden = false;
  codesScope.textContent = state.shortcutMode
    ? "Selecciona un código y vuelve al error."
    : "Busca un código o una descripción.";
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
      };
    })
    .filter(Boolean)
    .sort((left, right) => left.codigo.localeCompare(right.codigo, "es"));
}

async function loadProducts() {
  codesStatus.textContent = "Cargando...";
  const payload = await requestApi("/api/samples?view=products-catalog", { method: "GET" });
  const apiProducts = Array.isArray(payload?.products) ? payload.products : [];
  if (apiProducts.length) {
    state.products = apiProducts.map((product) => ({
      codigo: product.codigo,
      descripcion: product.descripcion || "Sin descripción",
      precio: Number(product.precio || 0),
      valorCaja: Number(product.valorCaja || 0),
      unidadVenta: cleanString(product.unidadVenta),
      familia: cleanString(product.familia),
    }));
    state.sourceLabel = "BD";
  } else {
    state.products = getFallbackProducts();
    state.sourceLabel = "Base";
  }
  codesCatalogCount.textContent = new Intl.NumberFormat("es-CL").format(state.products.length);
  codesStatus.textContent = `${state.products.length} códigos listos`;
}

function loadRecentSearches() {
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed)
      ? parsed
        .map((item) => ({
          query: cleanString(item?.query),
          mode: ["smart", "exact", "prefix"].includes(item?.mode) ? item.mode : "smart",
        }))
        .filter((item) => item.query)
        .slice(0, 8)
      : [];
  } catch {
    return [];
  }
}

function saveRecentSearches() {
  try {
    window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(state.recentSearches.slice(0, 8)));
  } catch {
    // noop
  }
}

function pushRecentSearch(query, mode = state.searchMode) {
  const normalizedQuery = cleanString(query);
  if (!normalizedQuery) return;
  state.recentSearches = [
    { query: normalizedQuery, mode },
    ...state.recentSearches.filter((item) => !(item.query === normalizedQuery && item.mode === mode)),
  ].slice(0, 8);
  saveRecentSearches();
  renderRecentSearches();
}

function renderRecentSearches() {
  if (!state.recentSearches.length) {
    recentSearchesPanel.hidden = true;
    recentSearches.innerHTML = "";
    return;
  }

  recentSearchesPanel.hidden = false;
  recentSearches.innerHTML = state.recentSearches
    .map((item) => `
      <button
        type="button"
        class="recent-chip"
        data-recent-query="${escapeHtml(item.query)}"
        data-recent-mode="${escapeHtml(item.mode)}"
      >
        ${escapeHtml(item.query)}
      </button>
    `)
    .join("");
}

function useSelectedProduct(product) {
  if (!product || !state.shortcutMode) {
    return;
  }
  pushRecentSearch(state.currentQuery || product.codigo, state.searchMode);
  const saved = writeSessionJson(SAMPLE_ERROR_SHORTCUT_RESULT_KEY, {
    codigo: cleanString(product.codigo),
    descripcion: cleanString(product.descripcion),
  });
  if (!saved) {
    showToast("No pudimos devolver el código");
    return;
  }
  window.location.href = state.returnTo;
}

function scoreProduct(product, query, mode) {
  const code = normalizeText(product.codigo);
  const description = normalizeText(product.descripcion);
  const family = normalizeText(product.familia);
  const words = query.split(/\s+/).filter(Boolean);
  const codeExact = code === query;
  const descriptionExact = description === query;
  const familyExact = family === query;
  const codePrefix = code.startsWith(query);
  const descriptionPrefix = description.startsWith(query);
  const familyPrefix = family.startsWith(query);
  const codeIncludes = code.includes(query);
  const descriptionIncludes = description.includes(query);
  const familyIncludes = family.includes(query);
  const searchableText = `${description} ${family}`;
  const matchedWords = words.filter((word) => searchableText.includes(word)).length;

  if (mode === "exact") {
    if (codeExact) return 140;
    if (descriptionExact) return 100;
    if (familyExact) return 72;
    return 0;
  }

  if (mode === "prefix") {
    if (codeExact) return 140;
    if (codePrefix) return 110;
    if (descriptionPrefix) return 90;
    if (familyPrefix) return 62;
    return 0;
  }

  if (codeExact) return 150;
  if (descriptionExact) return 115;
  if (familyExact) return 92;
  if (codePrefix) return 95;
  if (codeIncludes) return 78;
  if (descriptionPrefix) return 70;
  if (familyPrefix) return 62;
  if (descriptionIncludes) return 52;
  if (familyIncludes) return 46;
  if (words.length && matchedWords === words.length) return 44;
  if (matchedWords > 0) return 34;
  return 0;
}

function findProducts(query, mode) {
  const normalizedQuery = normalizeText(query);
  if (!normalizedQuery) {
    return [];
  }

  return state.products
    .map((product) => ({
      product,
      score: scoreProduct(product, normalizedQuery, mode),
    }))
    .filter((item) => item.score > 0)
    .sort((left, right) => {
      if (right.score !== left.score) return right.score - left.score;
      return left.product.codigo.localeCompare(right.product.codigo, "es");
    })
    .slice(0, 26)
    .map((item) => item.product);
}

function setSearchMode(mode) {
  state.searchMode = ["smart", "exact", "prefix"].includes(mode) ? mode : "smart";
  searchModeButtons.forEach((button) => {
    const active = button.dataset.searchMode === state.searchMode;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
  });
  syncSearch();
}

function updateResultsMeta(results, query) {
  codesResultsCount.textContent = new Intl.NumberFormat("es-CL").format(results.length);

  if (!query) {
    resultsMeta.textContent = state.shortcutMode ? "Lista para seleccionar" : "Sin búsqueda";
    return;
  }

  const modeLabelMap = {
    smart: "Búsqueda inteligente",
    exact: "Coincidencia exacta",
    prefix: "Empieza con",
  };
  resultsMeta.textContent = `${results.length} resultado${results.length === 1 ? "" : "s"} · ${modeLabelMap[state.searchMode]}`;
}

function renderFeaturedResult(product, query) {
  if (!query) {
    featuredResult.className = "featured-card empty-state";
    featuredResult.innerHTML = "Aquí aparecerá el producto principal.";
    return;
  }

  if (!product) {
    featuredResult.className = "featured-card empty-state";
    featuredResult.innerHTML = "No encontramos coincidencias para esa búsqueda.";
    return;
  }

  featuredResult.className = "featured-card has-result";
  featuredResult.innerHTML = `
    <div class="featured-main">
      <span class="featured-code">${escapeHtml(product.codigo)}</span>
      <h3>${escapeHtml(product.descripcion)}</h3>
      <p class="featured-description">${state.shortcutMode ? "Toca usar código para volver al error." : `Resultado principal para “${escapeHtml(query)}”.`}</p>
      <div class="featured-tags">
        <span class="value-chip">Precio ${escapeHtml(formatMoney(product.precio))}</span>
        <span class="value-chip">Caja ${escapeHtml(formatMoney(product.valorCaja))}</span>
        <span class="value-chip">Unidad ${escapeHtml(product.unidadVenta || "-")}</span>
        <span class="value-chip">Familia ${escapeHtml(product.familia || "-")}</span>
      </div>
    </div>
    <div class="featured-actions">
      ${state.shortcutMode ? `
        <button
          type="button"
          class="copy-button primary-action-button"
          data-use-code="true"
          data-code="${escapeHtml(product.codigo)}"
          data-description="${escapeHtml(product.descripcion)}"
        >
          Usar código
        </button>
      ` : ""}
      <button
        type="button"
        class="copy-button"
        data-copy="code"
        data-code="${escapeHtml(product.codigo)}"
        data-description="${escapeHtml(product.descripcion)}"
      >
        Copiar código
      </button>
      <button
        type="button"
        class="copy-button"
        data-copy="description"
        data-code="${escapeHtml(product.codigo)}"
        data-description="${escapeHtml(product.descripcion)}"
      >
        Copiar descripción
      </button>
      <button
        type="button"
        class="copy-button"
        data-copy="code-description"
        data-code="${escapeHtml(product.codigo)}"
        data-description="${escapeHtml(product.descripcion)}"
      >
        Copiar código y descripción
      </button>
    </div>
  `;
}

function renderResultsList(results) {
  if (results.length <= 1) {
    codesResults.className = "results-list empty-state";
    codesResults.textContent = state.currentQuery
      ? "No hay más coincidencias relacionadas."
      : "Aquí aparecerán las coincidencias relacionadas.";
    return;
  }

  const related = results.slice(1);
  codesResults.className = "results-list";
  codesResults.innerHTML = related
    .map((product, index) => `
      <article class="result-row${state.selectedRelatedIndex === index ? " is-selected" : ""}" data-related-index="${index}">
        <div class="result-main">
          <div class="result-top">
            <span class="result-code">${escapeHtml(product.codigo)}</span>
            <span class="result-rank">Alternativa ${index + 1}</span>
          </div>
          <div class="result-description">${escapeHtml(product.descripcion)}</div>
          <div class="result-meta">
            <span class="value-chip">Precio ${escapeHtml(formatMoney(product.precio))}</span>
            <span class="value-chip">Caja ${escapeHtml(formatMoney(product.valorCaja))}</span>
            <span class="value-chip">Unidad ${escapeHtml(product.unidadVenta || "-")}</span>
            <span class="value-chip">Familia ${escapeHtml(product.familia || "-")}</span>
          </div>
        </div>
        <div class="result-actions">
          ${state.shortcutMode ? `
            <button
              type="button"
              class="copy-button primary-action-button"
              data-use-code="true"
              data-code="${escapeHtml(product.codigo)}"
              data-description="${escapeHtml(product.descripcion)}"
            >
              Usar código
            </button>
          ` : ""}
          <button
            type="button"
            class="copy-button"
            data-copy="code"
            data-code="${escapeHtml(product.codigo)}"
            data-description="${escapeHtml(product.descripcion)}"
          >
            Código
          </button>
          <button
            type="button"
            class="copy-button"
            data-copy="code-description"
            data-code="${escapeHtml(product.codigo)}"
            data-description="${escapeHtml(product.descripcion)}"
          >
            Código y descripción
          </button>
        </div>
      </article>
    `)
    .join("");
}

function renderResults() {
  const query = cleanString(state.currentQuery);
  const results = state.currentResults;
  resultsTitle.textContent = query ? `Resultados para “${query}”` : (state.shortcutMode ? "Busca y selecciona" : "Escribe para buscar");
  updateResultsMeta(results, query);
  renderFeaturedResult(results[0] || null, query);
  renderResultsList(results);
}

function syncSearch() {
  state.currentQuery = cleanString(codesSearchInput.value);
  state.currentResults = findProducts(state.currentQuery, state.searchMode);
  state.selectedRelatedIndex = -1;
  codesClearSearch.hidden = !state.currentQuery;
  renderResults();
}

function getSelectedProduct() {
  if (!state.currentResults.length) {
    return null;
  }
  if (state.selectedRelatedIndex < 0) {
    return state.currentResults[0];
  }
  return state.currentResults[state.selectedRelatedIndex + 1] || state.currentResults[0];
}

function showToast(message) {
  if (!codesToast) return;
  codesToast.textContent = message;
  codesToast.hidden = false;
  if (toastTimeout) {
    window.clearTimeout(toastTimeout);
  }
  toastTimeout = window.setTimeout(() => {
    codesToast.hidden = true;
    toastTimeout = null;
  }, 1600);
}

async function copyResult(target) {
  const mode = target.dataset.copy;
  const code = cleanString(target.dataset.code);
  const description = cleanString(target.dataset.description);
  const text = mode === "description"
    ? description
    : mode === "code"
      ? code
      : `${code} - ${description}`;
  const copiedLabel = mode === "description"
    ? "Descripción copiada"
    : mode === "code"
      ? "Código copiado"
      : "Código y descripción copiados";
  if (!text) return;

  await navigator.clipboard.writeText(text);
  if (state.currentQuery) {
    pushRecentSearch(state.currentQuery);
  }
  if (copiedButtonTimeout) {
    window.clearTimeout(copiedButtonTimeout);
    copiedButtonTimeout = null;
  }
  document.querySelectorAll(".copy-button.is-copied").forEach((button) => {
    button.classList.remove("is-copied");
    if (button.dataset.originalText) {
      button.textContent = button.dataset.originalText;
    }
  });
  target.dataset.originalText = target.textContent;
  target.textContent = copiedLabel;
  target.classList.add("is-copied");
  showToast(copiedLabel);
  copiedButtonTimeout = window.setTimeout(() => {
    target.textContent = target.dataset.originalText || target.textContent;
    target.classList.remove("is-copied");
    copiedButtonTimeout = null;
  }, 1600);
}

function handleKeyboardNavigation(event) {
  if (event.key === "ArrowDown") {
    if (state.currentResults.length <= 1) return;
    event.preventDefault();
    state.selectedRelatedIndex = state.selectedRelatedIndex < 0
      ? 0
      : Math.min(state.selectedRelatedIndex + 1, state.currentResults.length - 2);
    renderResultsList(state.currentResults);
    return;
  }

  if (event.key === "ArrowUp") {
    if (state.currentResults.length <= 1) return;
    event.preventDefault();
    state.selectedRelatedIndex = Math.max(state.selectedRelatedIndex - 1, -1);
    renderResultsList(state.currentResults);
    return;
  }

  if (event.key !== "Enter") {
    return;
  }

  if (!state.currentResults.length) {
    return;
  }

  event.preventDefault();
  const product = getSelectedProduct();
  if (!product) return;
  if (state.shortcutMode) {
    useSelectedProduct(product);
    return;
  }
  pushRecentSearch(state.currentQuery);
  navigator.clipboard.writeText(`${product.codigo} - ${product.descripcion}`)
    .then(() => showToast("Código y descripción copiados"))
    .catch((error) => console.error(error));
}

function hydrateStoredSession() {
  const saved = window.MUESTRAS_SESSION?.loadSession?.();
  if (!saved?.token) {
    redirectToLogin();
    return false;
  }

  state.authToken = saved.token;
  state.session = window.MUESTRAS_SESSION?.normalizeSession?.(saved.session || {}) || saved.session;
  return true;
}

async function validateAuthenticatedSession() {
  try {
    const hasSession = await ensureAuthenticatedSession();
    if (hasSession) {
      syncHeader();
    }
    return hasSession;
  } catch {
    return false;
  }
}

async function init() {
  const hasSession = hydrateStoredSession();
  if (!hasSession) return;

  configureShortcutMode();
  syncHeader();
  renderRecentSearches();
  codesMain.hidden = false;
  codesBlocked.hidden = true;

  const validationPromise = validateAuthenticatedSession();
  await loadProducts();
  const isSessionStillValid = await validationPromise;
  if (!isSessionStillValid) {
    return;
  }

  if (state.initialQuery) {
    codesSearchInput.value = state.initialQuery;
  }
  syncSearch();
  codesSearchInput.focus();

  codesSearchInput.addEventListener("input", () => {
    syncSearch();
  });
  codesSearchInput.addEventListener("keydown", handleKeyboardNavigation);
  codesClearSearch?.addEventListener("click", () => {
    codesSearchInput.value = "";
    syncSearch();
    codesSearchInput.focus();
  });

  searchModeButtons.forEach((button) => {
    button.addEventListener("click", () => {
      setSearchMode(button.dataset.searchMode);
      codesSearchInput.focus();
    });
  });

  recentSearches.addEventListener("click", (event) => {
    const chip = event.target.closest("[data-recent-query]");
    if (!chip) return;
    codesSearchInput.value = chip.dataset.recentQuery || "";
    setSearchMode(chip.dataset.recentMode || "smart");
    pushRecentSearch(codesSearchInput.value, state.searchMode);
    codesSearchInput.focus();
  });

  featuredResult.addEventListener("click", async (event) => {
    const useButton = event.target.closest("[data-use-code]");
    if (useButton) {
      useSelectedProduct({
        codigo: useButton.dataset.code,
        descripcion: useButton.dataset.description,
      });
      return;
    }
    const button = event.target.closest(".copy-button");
    if (!button) return;
    try {
      await copyResult(button);
    } catch (error) {
      console.error(error);
    }
  });

  codesResults.addEventListener("click", async (event) => {
    const row = event.target.closest("[data-related-index]");
    if (row) {
      state.selectedRelatedIndex = Number(row.dataset.relatedIndex);
      renderResultsList(state.currentResults);
    }

    const useButton = event.target.closest("[data-use-code]");
    if (useButton) {
      useSelectedProduct({
        codigo: useButton.dataset.code,
        descripcion: useButton.dataset.description,
      });
      return;
    }

    const button = event.target.closest(".copy-button");
    if (!button) return;
    try {
      await copyResult(button);
    } catch (error) {
      console.error(error);
    }
  });
}

init().catch((error) => {
  console.error(error);
  showBlocked("No se pudo cargar la consulta", "Revisa la conexión o vuelve a intentarlo.");
});
