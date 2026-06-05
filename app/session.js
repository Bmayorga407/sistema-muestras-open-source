const AUTH_STORAGE_KEY = "muestras-auth-session";
const NAV_TRANSITION_KEY = "muestras-nav-transition";
const SESSION_SCOPED_STORAGE_KEYS = [
  "muestras-control360-session-prefs-v1",
];
const LEGACY_ROLE_MAP = {
  expedicionario: "expedicion",
  supervisor: "expedicion",
};

function cleanString(value) {
  return String(value || "").trim();
}

function normalizeRoleCode(value) {
  const raw = cleanString(value).toLowerCase();
  return LEGACY_ROLE_MAP[raw] || raw;
}

function normalizeSession(rawSession) {
  const rol = normalizeRoleCode(rawSession?.rol);
  const sucursal = cleanString(rawSession?.sucursal).toUpperCase();
  const isGuest = rawSession?.isGuest === true || rol === "guest";
  const isAdmin = !isGuest && rol === "admin";
  const finalRol = isGuest ? "guest" : (rol || "expedicion");

  return {
    userId: Number(rawSession?.userId) || null,
    nombre: cleanString(rawSession?.nombre) || (isGuest ? "Invitado" : ""),
    username: cleanString(rawSession?.username).toLowerCase(),
    rol: finalRol,
    sucursal: isAdmin ? "" : (sucursal || "CE00"),
    sucursalNombre: cleanString(rawSession?.sucursalNombre),
    isAdmin,
    isGuest,
    mustChangePassword: !isGuest && rawSession?.mustChangePassword === true,
  };
}

function loadSession() {
  try {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    const raw = sessionStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw);
    const token = cleanString(parsed?.token);
    const normalized = normalizeSession(parsed?.session || {});

    if (!token && !normalized.isGuest) {
      return null;
    }

    return {
      token,
      session: normalized,
    };
  } catch {
    return null;
  }
}

function saveSession({ token, session }) {
  const cleanToken = cleanString(token);
  const normalized = normalizeSession(session || {});

  if (!cleanToken && !normalized.isGuest) {
    return;
  }

  const payload = {
    token: cleanToken,
    session: normalized,
  };

  localStorage.removeItem(AUTH_STORAGE_KEY);
  sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(payload));
}

function clearSession() {
  localStorage.removeItem(AUTH_STORAGE_KEY);
  sessionStorage.removeItem(AUTH_STORAGE_KEY);
  SESSION_SCOPED_STORAGE_KEYS.forEach((key) => sessionStorage.removeItem(key));
}

function ensureNavigationTransitionStyles() {
  if (document.getElementById("muestras-nav-transition-style")) {
    return;
  }

  const style = document.createElement("style");
  style.id = "muestras-nav-transition-style";
  style.textContent = `
    .muestras-nav-overlay {
      position: fixed;
      inset: 0;
      z-index: 9999;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      background: rgba(245, 247, 251, 0.72);
      backdrop-filter: blur(8px);
      opacity: 0;
      pointer-events: none;
      transition: opacity 180ms ease;
    }

    .muestras-nav-overlay.is-visible {
      opacity: 1;
    }

    .muestras-nav-overlay-card {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      min-height: 54px;
      padding: 0 18px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.96);
      border: 1px solid rgba(20, 28, 45, 0.08);
      box-shadow: 0 18px 38px rgba(15, 23, 42, 0.12);
      color: #1d2330;
      font: 700 0.98rem -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      letter-spacing: -0.01em;
    }

    .muestras-nav-overlay-spinner {
      width: 16px;
      height: 16px;
      border-radius: 999px;
      border: 2px solid rgba(255, 77, 67, 0.18);
      border-top-color: rgba(255, 77, 67, 0.92);
      animation: muestrasNavSpin 700ms linear infinite;
    }

    body.muestras-page-transition-init > *:not(.muestras-nav-overlay):not(.startup-overlay):not(.c360-startup-overlay):not(.dashboard-startup-overlay) {
      opacity: 0;
      transform: translateY(8px);
    }

    body.muestras-page-transition-ready > *:not(.muestras-nav-overlay):not(.startup-overlay):not(.c360-startup-overlay):not(.dashboard-startup-overlay) {
      opacity: 1;
      transform: none;
      transition: opacity 220ms ease, transform 220ms ease;
    }

    @keyframes muestrasNavSpin {
      to { transform: rotate(360deg); }
    }

    @media (prefers-reduced-motion: reduce) {
      .muestras-nav-overlay,
      body.muestras-page-transition-ready > *:not(.muestras-nav-overlay):not(.startup-overlay):not(.c360-startup-overlay):not(.dashboard-startup-overlay) {
        transition: none;
      }

      .muestras-nav-overlay-spinner {
        animation: none;
      }
    }
  `;
  document.head.appendChild(style);
}

function getNavigationOverlay() {
  ensureNavigationTransitionStyles();
  let overlay = document.querySelector(".muestras-nav-overlay");
  if (overlay) {
    return overlay;
  }

  overlay = document.createElement("div");
  overlay.className = "muestras-nav-overlay";
  overlay.innerHTML = `
    <div class="muestras-nav-overlay-card">
      <span class="muestras-nav-overlay-spinner" aria-hidden="true"></span>
      <span class="muestras-nav-overlay-label">Cargando módulo...</span>
    </div>
  `;
  document.body.appendChild(overlay);
  return overlay;
}

function showNavigationOverlay(message = "Cargando módulo...") {
  const overlay = getNavigationOverlay();
  const label = overlay.querySelector(".muestras-nav-overlay-label");
  if (label) {
    label.textContent = cleanString(message) || "Cargando módulo...";
  }
  overlay.hidden = false;
  window.requestAnimationFrame(() => {
    overlay.classList.add("is-visible");
  });
}

function hideNavigationOverlay() {
  const overlay = document.querySelector(".muestras-nav-overlay");
  if (!overlay) {
    return;
  }
  overlay.classList.remove("is-visible");
  window.setTimeout(() => {
    overlay.remove();
  }, 220);
}

function resetNavigationTransitionUI() {
  const overlay = document.querySelector(".muestras-nav-overlay");
  if (overlay) {
    overlay.remove();
  }
  document.body.classList.remove("muestras-page-transition-init", "muestras-page-transition-ready");
}

function startNavigationTransition(message = "Cargando módulo...") {
  try {
    sessionStorage.setItem(NAV_TRANSITION_KEY, JSON.stringify({
      message: cleanString(message) || "Cargando módulo...",
      timestamp: Date.now(),
    }));
  } catch {
    // noop
  }
  showNavigationOverlay(message);
}

function consumeNavigationTransition() {
  try {
    const raw = sessionStorage.getItem(NAV_TRANSITION_KEY);
    if (!raw) {
      return;
    }

    sessionStorage.removeItem(NAV_TRANSITION_KEY);
    const parsed = JSON.parse(raw);
    if (Date.now() - Number(parsed?.timestamp || 0) > 5000) {
      return;
    }

    document.body.classList.add("muestras-page-transition-init");
    showNavigationOverlay(parsed?.message || "Cargando módulo...");

    window.requestAnimationFrame(() => {
      document.body.classList.add("muestras-page-transition-ready");
      document.body.classList.remove("muestras-page-transition-init");
    });

    window.setTimeout(() => {
      hideNavigationOverlay();
      document.body.classList.remove("muestras-page-transition-ready");

      // Stagger GSAP en los bloques de contenido principales al llegar a la nueva página
      if (window.gsap && !window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
        const targets = [
          ...document.querySelectorAll(".menu-card"),
          ...document.querySelectorAll(".panel:not(.muestras-nav-overlay)"),
          document.querySelector(".menu-header"),
          document.querySelector(".hero-shortcuts"),
          document.querySelector(".jefe-header"),
          document.querySelector(".dashboard-header"),
        ].filter(Boolean);

        if (targets.length) {
          gsap.fromTo(targets,
            { autoAlpha: 0, y: 18, scale: 0.98 },
            { autoAlpha: 1, y: 0, scale: 1, duration: 0.46, stagger: 0.065, ease: "power3.out", clearProps: "all" }
          );
        }
      }
    }, 180);
  } catch {
    sessionStorage.removeItem(NAV_TRANSITION_KEY);
  }
}

window.MUESTRAS_SESSION = {
  AUTH_STORAGE_KEY,
  NAV_TRANSITION_KEY,
  loadSession,
  saveSession,
  clearSession,
  normalizeSession,
  normalizeRoleCode,
  startNavigationTransition,
  consumeNavigationTransition,
};

consumeNavigationTransition();

window.addEventListener("pageshow", (event) => {
  if (!event.persisted) {
    return;
  }

  try {
    sessionStorage.removeItem(NAV_TRANSITION_KEY);
  } catch {
    // noop
  }

  resetNavigationTransitionUI();
});
