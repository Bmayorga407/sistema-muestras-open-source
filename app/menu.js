const state = {
  authToken: "",
  session: null,
};

const menuScope = document.querySelector("#menuScope");
const menuCards = document.querySelector("#menuCards");
const menuLogoutButton = document.querySelector("#menuLogoutButton");
const forcePasswordPanel = document.querySelector("#forcePasswordPanel");
const forcePasswordForm = document.querySelector("#forcePasswordForm");
const forceCurrentPassword = document.querySelector("#forceCurrentPassword");
const forceNewPassword = document.querySelector("#forceNewPassword");
const forceConfirmPassword = document.querySelector("#forceConfirmPassword");
const forcePasswordButton = document.querySelector("#forcePasswordButton");
const forcePasswordStatus = document.querySelector("#forcePasswordStatus");
const passwordToggleButtons = Array.from(document.querySelectorAll("[data-password-toggle]"));
const menuEntryWash = document.querySelector("#menuEntryWash");
const MENU_ENTRY_KEY = "muestras-menu-entry";

function cleanString(value) {
  return String(value || "").trim();
}

function isAdminSession(session) {
  const role = cleanString(session?.rol).toLowerCase();
  return session?.isAdmin === true || role === "admin";
}

function shouldForcePasswordChange(session) {
  return session?.mustChangePassword === true && !isAdminSession(session);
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

function scheduleIdleTask(callback) {
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(() => callback(), { timeout: 1600 });
    return;
  }
  window.setTimeout(callback, 220);
}

function shouldRunLoginMenuEntry() {
  const source = window.sessionStorage?.getItem(MENU_ENTRY_KEY);
  if (source === "login" || source === "module") {
    window.sessionStorage?.removeItem(MENU_ENTRY_KEY);
    return { run: true, fromModule: source === "module" };
  }
  return { run: false, fromModule: false };
}

function runMenuEntryAnimation({ fromLogin = false, fromModule = false } = {}) {
  if ((!fromLogin && !fromModule) || !window.gsap || window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
    return;
  }

  const header = document.querySelector(".menu-header");
  const headerItems = document.querySelectorAll(".menu-header-top > *, .menu-header > .eyebrow, .menu-header > h1, #menuScope");
  const cards = document.querySelectorAll(".menu-card");
  const passwordItems = document.querySelectorAll(".password-panel-copy > *, .password-form > *");
  const visiblePanelItems = !menuCards.hidden && cards.length ? cards : passwordItems;

  const tl = window.gsap.timeline({
    defaults: { ease: "power3.out" },
  });

  if (fromModule) {
    // Viene de un módulo: la página fue ocultada con visibility:hidden por el
    // inline script del <head>. Restauramos y animamos directo — sin wash de color,
    // sin flash, las cards explotan desde el centro (el momento WOW).
    document.documentElement.style.visibility = "";
    window.gsap.set([header, ...headerItems, ...visiblePanelItems], { autoAlpha: 0 });

    tl
      .fromTo(header, {
        autoAlpha: 0, y: -28, scale: 0.96,
      }, {
        autoAlpha: 1, y: 0, scale: 1, duration: 0.44, clearProps: "all",
      })
      .fromTo(headerItems, {
        autoAlpha: 0, y: 14,
      }, {
        autoAlpha: 1, y: 0, stagger: 0.042, duration: 0.32, clearProps: "all",
      }, "-=0.3")
      // Cards se descomprimen desde escala 0 — par visual del colapso de salida
      .fromTo(visiblePanelItems, {
        autoAlpha: 0, scale: 0,
        transformPerspective: 800, rotationX: -10,
      }, {
        autoAlpha: 1, scale: 1, rotationX: 0,
        stagger: { each: 0.065, from: "center" },
        duration: 0.56,
        ease: "back.out(2)",
        clearProps: "all",
      }, "-=0.2");
  } else {
    // Viene del login: wash rojo cae y sube, animación original
    if (menuEntryWash) menuEntryWash.hidden = false;
    window.gsap.set([header, ...headerItems, ...visiblePanelItems], { autoAlpha: 0 });
    window.gsap.set(menuEntryWash, { autoAlpha: 1, scaleY: 1, transformOrigin: "top center" });
    tl
      .to(menuEntryWash, {
        scaleY: 0,
        duration: 0.46,
        ease: "power3.inOut",
        onComplete: () => { if (menuEntryWash) menuEntryWash.hidden = true; },
      })
      .fromTo(header, {
        autoAlpha: 0, y: -22, scale: 0.985,
      }, {
        autoAlpha: 1, y: 0, scale: 1, duration: 0.42, clearProps: "all",
      }, "-=0.14")
      .fromTo(headerItems, {
        autoAlpha: 0, y: 12,
      }, {
        autoAlpha: 1, y: 0, stagger: 0.045, duration: 0.3, clearProps: "all",
      }, "-=0.24")
      .fromTo(visiblePanelItems, {
        autoAlpha: 0, y: 30, scale: 0.975,
      }, {
        autoAlpha: 1, y: 0, scale: 1, stagger: 0.065, duration: 0.42, clearProps: "all",
      }, "-=0.06");
  }
}

function prefetchMenuUrl(url) {
  window.MUESTRAS_NAV?.prefetchMenuUrl?.(url);
}

function prefetchMenuAssets(url) {
  window.MUESTRAS_NAV?.prefetchMenuAssets?.(url);
}

function setupMenuPrefetch() {
  const links = Array.from(menuCards.querySelectorAll(".menu-link[href]"));
  if (!links.length) {
    return;
  }

  links.forEach((link) => {
    const href = cleanString(link.getAttribute("href"));
    if (!href) {
      return;
    }

    const triggerPrefetch = () => prefetchMenuUrl(href);
    const triggerPrefetchWithAssets = () => {
      triggerPrefetch();
      prefetchMenuAssets(href);
    };
    link.addEventListener("pointerenter", triggerPrefetchWithAssets, { once: true });
    link.addEventListener("focus", triggerPrefetchWithAssets, { once: true });
    link.addEventListener("touchstart", triggerPrefetchWithAssets, { once: true, passive: true });
    link.addEventListener("click", (event) => {
      if (
        event.defaultPrevented
        || event.button !== 0
        || event.metaKey
        || event.ctrlKey
        || event.shiftKey
        || event.altKey
      ) {
        return;
      }

      event.preventDefault();
      window.MUESTRAS_SESSION?.startNavigationTransition?.("Cargando módulo…");
      window.setTimeout(() => {
        window.location.href = href;
      }, 90);
    });
  });

  scheduleIdleTask(() => {
    links.forEach((link) => {
      const href = link.getAttribute("href");
      prefetchMenuUrl(href);
      prefetchMenuAssets(href);
    });
  });
}

function togglePasswordVisibility(button) {
  const targetId = button.dataset.passwordToggle;
  const input = document.getElementById(targetId);
  if (!input) return;
  const visible = input.type === "text";
  input.type = visible ? "password" : "text";
  button.classList.toggle("is-visible", !visible);
  button.setAttribute("aria-label", visible ? "Mostrar contraseña" : "Ocultar contraseña");
}

function renderMenuCards() {
  const items = window.MUESTRAS_NAV?.getMenuItemsForRole?.(state.session?.rol) || [];

  menuCards.innerHTML = items
    .map(
      (item) => `
        <article class="panel menu-card">
          <span class="menu-pill">${item.pill}</span>
          <div class="menu-title">${item.title}</div>
          <p class="menu-description">${item.description}</p>
          <a class="menu-link" href="${item.href}">${item.action}</a>
        </article>
      `
    )
    .join("");

  menuCards.hidden = false;
  setupMenuPrefetch();
}

async function ensureAuthenticatedSession() {
  const saved = window.MUESTRAS_SESSION?.loadSession?.();
  if (!saved) {
    redirectToLogin();
    return false;
  }

  if (saved.session?.isGuest) {
    state.authToken = "";
    state.session = saved.session;
    return true;
  }

  if (!saved.token) {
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

async function saveForcedPassword(event) {
  event.preventDefault();
  const currentPassword = cleanString(forceCurrentPassword.value);
  const newPassword = cleanString(forceNewPassword.value);
  const confirmPassword = cleanString(forceConfirmPassword.value);

  if (!currentPassword) {
    forcePasswordStatus.textContent = "Ingresa tu contraseña actual.";
    return;
  }
  if (newPassword.length < 8) {
    forcePasswordStatus.textContent = "La nueva contraseña debe tener al menos 8 caracteres.";
    return;
  }
  if (newPassword !== confirmPassword) {
    forcePasswordStatus.textContent = "La confirmación no coincide.";
    return;
  }

  forcePasswordButton.disabled = true;
  forcePasswordButton.textContent = "Guardando…";

  try {
    await requestApi("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    state.session = { ...state.session, mustChangePassword: false };
    window.MUESTRAS_SESSION?.saveSession?.({ token: state.authToken, session: state.session });
    forcePasswordPanel.hidden = true;
    menuCards.hidden = false;
    menuScope.textContent = `Hola ${state.session.nombre || "usuario"}, ya puedes elegir a qué módulo entrar.`;
  } catch (error) {
    forcePasswordStatus.textContent = error.message || "No se pudo actualizar la contraseña.";
  } finally {
    forcePasswordButton.disabled = false;
    forcePasswordButton.textContent = "Guardar nueva contraseña";
  }
}

async function init() {
  const entryResult = shouldRunLoginMenuEntry();
  const hasSession = await ensureAuthenticatedSession();
  if (!hasSession) return;

  const scopeLabel = state.session.sucursalNombre || state.session.sucursal || "Global";
  const rolLabel = state.session.isGuest ? "invitado" : state.session.rol;
  menuScope.textContent = `${state.session.nombre || "Usuario"} · ${scopeLabel} · ${rolLabel}`;
  if (state.session.isGuest && menuLogoutButton) {
    menuLogoutButton.textContent = "Salir";
  }
  renderMenuCards();

  menuLogoutButton?.addEventListener("click", () => {
    window.MUESTRAS_SESSION?.clearSession?.();
    redirectToLogin();
  });

  passwordToggleButtons.forEach((button) => {
    button.addEventListener("click", () => togglePasswordVisibility(button));
  });

  forcePasswordForm?.addEventListener("submit", saveForcedPassword);

  if (shouldForcePasswordChange(state.session)) {
    forcePasswordPanel.hidden = false;
    menuCards.hidden = true;
    menuScope.textContent = "Debes actualizar tu contraseña antes de seguir.";
  }

  runMenuEntryAnimation({ fromLogin: !entryResult.fromModule && entryResult.run, fromModule: entryResult.fromModule });
}

init().catch(() => {
  redirectToLogin();
});
