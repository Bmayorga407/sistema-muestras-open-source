const loginForm = document.querySelector("#loginForm");
const loginUsuario = document.querySelector("#loginUsuario");
const loginPassword = document.querySelector("#loginPassword");
const loginPasswordToggle = document.querySelector("#loginPasswordToggle");
const loginButton = document.querySelector("#loginButton");
const loginStatus = document.querySelector("#loginStatus");
const loginCard = document.querySelector(".login-card");
const loginTransition = document.querySelector("#loginTransition");
const guestOpenButton = document.querySelector("#guestOpenButton");
const guestForm = document.querySelector("#guestForm");
const guestSucursal = document.querySelector("#guestSucursal");
const guestEnterButton = document.querySelector("#guestEnterButton");
const guestCancelButton = document.querySelector("#guestCancelButton");
const guestStatus = document.querySelector("#guestStatus");
let guestSucursalesLoaded = false;

function cleanString(value) {
  return String(value || "").trim();
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\"", "&quot;")
    .replaceAll("'", "&#39;");
}

function clearLoginFields() {
  if (loginUsuario) {
    loginUsuario.value = "";
  }
  if (loginPassword) {
    loginPassword.value = "";
    loginPassword.type = "password";
  }
  loginPasswordToggle?.classList.remove("is-visible");
  loginPasswordToggle?.setAttribute("aria-label", "Mostrar contraseña");
}

function getNextPath() {
  const params = new URLSearchParams(window.location.search);
  const next = cleanString(params.get("next"));
  if (!next.startsWith("/")) {
    return "/";
  }
  return next;
}

function resolvePostLoginPath(role) {
  const normalizedRole = window.MUESTRAS_SESSION?.normalizeRoleCode?.(role) || cleanString(role).toLowerCase();
  if (["admin", "jefe", "expedicion"].includes(normalizedRole)) {
    return "/menu";
  }
  return getNextPath();
}

function togglePasswordVisibility() {
  const isVisible = loginPassword.type === "text";
  loginPassword.type = isVisible ? "password" : "text";
  loginPasswordToggle.classList.toggle("is-visible", !isVisible);
  loginPasswordToggle.setAttribute("aria-label", isVisible ? "Mostrar contraseña" : "Ocultar contraseña");
}

function setLoading(loading, text) {
  loginButton.disabled = loading;
  loginButton.textContent = loading ? "Ingresando…" : "Ingresar";
  if (text) {
    loginStatus.textContent = text;
  }
}

function prefersReducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
}

function markMenuEntryTransition(path) {
  if (path === "/menu") {
    window.sessionStorage?.setItem("muestras-menu-entry", "login");
  }
}

function finishLoginRedirect(path) {
  markMenuEntryTransition(path);
  window.location.replace(path);
}

function playLoginSuccessTransition(path) {
  if (!window.gsap || prefersReducedMotion() || !loginCard || !loginTransition) {
    finishLoginRedirect(path);
    return Promise.resolve();
  }

  loginTransition.hidden = false;
  const formItems = loginCard.querySelectorAll(".login-header > *, .login-form > *");
  const transitionLogo = loginTransition.querySelector(".login-transition-logo");
  const transitionText = loginTransition.querySelector("span");

  window.gsap.set(loginTransition, { autoAlpha: 0, scaleY: 0 });
  window.gsap.set([transitionLogo, transitionText], { autoAlpha: 0, y: 18 });

  return new Promise((resolve) => {
    window.gsap.timeline({
      defaults: { ease: "power3.inOut" },
      onComplete: () => {
        finishLoginRedirect(path);
        resolve();
      },
    })
      .to(formItems, {
        autoAlpha: 0,
        y: -18,
        stagger: 0.035,
        duration: 0.28,
        overwrite: true,
      })
      .to(loginCard, {
        autoAlpha: 0,
        y: -28,
        scale: 0.96,
        duration: 0.34,
        overwrite: true,
      }, "-=0.16")
      .to(loginTransition, {
        autoAlpha: 1,
        scaleY: 1,
        duration: 0.42,
      }, "-=0.12")
      .to([transitionLogo, transitionText], {
        autoAlpha: 1,
        y: 0,
        stagger: 0.06,
        duration: 0.32,
        ease: "power2.out",
      }, "-=0.08");
  });
}

async function fetchJson(path, options = {}) {
  const response = await fetch(path, {
    headers: {
      "Content-Type": "application/json",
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

  if (!response.ok || payload?.ok === false) {
    throw new Error(payload?.error || "No se pudo completar la solicitud");
  }

  return payload;
}

async function tryReuseSession() {
  const sessionStore = window.MUESTRAS_SESSION;
  const current = sessionStore?.loadSession?.();
  if (!current?.token) {
    return;
  }

  try {
    const payload = await fetchJson("/api/auth/me", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${current.token}`,
      },
    });

    const normalizedSession = sessionStore.normalizeSession(payload.session || {});
    sessionStore.saveSession({ token: current.token, session: normalizedSession });
    window.location.replace(resolvePostLoginPath(normalizedSession.rol));
  } catch {
    sessionStore.clearSession();
  }
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  let shouldResetLoading = true;
  const username = cleanString(loginUsuario.value).toLowerCase();
  const password = cleanString(loginPassword.value);

  if (!username || !password) {
    loginStatus.textContent = "Completa usuario y clave para continuar.";
    return;
  }

  setLoading(true, "Validando credenciales…");
  try {
    const payload = await fetchJson("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });

    window.MUESTRAS_SESSION.clearSession?.();
    window.MUESTRAS_SESSION.saveSession({
      token: payload.token,
      session: payload.session,
    });

    loginStatus.textContent = "Ingreso correcto. Abriendo menú…";
    shouldResetLoading = false;
    await playLoginSuccessTransition(resolvePostLoginPath(payload?.session?.rol));
  } catch (error) {
    loginStatus.textContent = error.message || "No se pudo iniciar sesión";
    loginPassword.focus();
  } finally {
    if (shouldResetLoading) {
      setLoading(false);
    }
  }
});

async function loadGuestSucursales() {
  if (guestSucursalesLoaded) {
    return;
  }
  try {
    const payload = await fetchJson("/api/sucursales", {
      method: "GET",
      headers: { "x-app-role": "guest" },
    });
    const sucursales = Array.isArray(payload?.sucursales) ? payload.sucursales : [];
    if (!sucursales.length) {
      guestSucursal.innerHTML = '<option value="" disabled selected>Sin sucursales disponibles</option>';
      guestEnterButton.disabled = true;
      guestStatus.textContent = "No hay sucursales activas para invitados.";
      return;
    }

    guestSucursal.innerHTML = ['<option value="" disabled selected>Elige una sucursal</option>']
      .concat(
        sucursales.map((item) => {
          const codigo = cleanString(item?.codigo).toUpperCase();
          const nombre = cleanString(item?.nombre) || codigo;
          return `<option value="${escapeHtml(codigo)}" data-nombre="${escapeHtml(nombre)}">${escapeHtml(codigo)} · ${escapeHtml(nombre)}</option>`;
        })
      )
      .join("");
    guestSucursalesLoaded = true;
    guestStatus.textContent = "Solo verás el Dashboard. Próximamente más módulos.";
  } catch (error) {
    guestSucursal.innerHTML = '<option value="" disabled selected>No se pudieron cargar las sucursales</option>';
    guestEnterButton.disabled = true;
    guestStatus.textContent = error.message || "Error cargando sucursales.";
  }
}

function setGuestPanelOpen(open) {
  if (!guestForm || !guestOpenButton) return;
  guestForm.hidden = !open;
  guestOpenButton.hidden = open;
  if (open) {
    loadGuestSucursales();
    window.setTimeout(() => guestSucursal?.focus(), 50);
  }
}

guestOpenButton?.addEventListener("click", () => setGuestPanelOpen(true));
guestCancelButton?.addEventListener("click", () => setGuestPanelOpen(false));

guestSucursal?.addEventListener("change", () => {
  guestEnterButton.disabled = !cleanString(guestSucursal.value);
});

guestForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const codigo = cleanString(guestSucursal.value).toUpperCase();
  if (!codigo) {
    guestStatus.textContent = "Selecciona una sucursal para continuar.";
    return;
  }

  const option = guestSucursal.options[guestSucursal.selectedIndex];
  const sucursalNombre = cleanString(option?.dataset?.nombre);

  guestEnterButton.disabled = true;
  guestEnterButton.textContent = "Entrando…";

  window.MUESTRAS_SESSION.clearSession?.();
  window.MUESTRAS_SESSION.saveSession({
    token: "",
    session: {
      rol: "guest",
      sucursal: codigo,
      sucursalNombre,
      nombre: "Invitado",
      isGuest: true,
    },
  });

  await playLoginSuccessTransition("/menu");
});

loginPasswordToggle?.addEventListener("click", togglePasswordVisibility);
window.addEventListener("pageshow", () => {
  clearLoginFields();
  window.setTimeout(clearLoginFields, 120);
});

(async function init() {
  clearLoginFields();
  await tryReuseSession();
  clearLoginFields();
  window.setTimeout(clearLoginFields, 120);
  setLoading(false, "Ingresa tus credenciales.");
  loginUsuario?.focus();
})();
