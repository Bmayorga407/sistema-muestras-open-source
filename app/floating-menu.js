const FLOATING_MENU_EXCLUDED_PATHS = new Set(["/login", "/menu"]);
const VERSION_INFO_EXCLUDED_PATHS = new Set(["/login"]);
const FLOATING_MENU_ANCHOR_SELECTORS = [
  ".x-header-actions",
  ".header-actions",
  ".hero-shortcuts",
  ".menu-header-top",
  ".jefe-header-actions",
];

let floatingMenuOpen = false;
let floatingMenuElements = null;
let floatingMenuToggleAnimationTimer = 0;
let versionInfoElements = null;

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

function shouldMountFloatingMenu() {
  const currentPath = window.MUESTRAS_NAV?.normalizeMenuHref?.(window.location.pathname) || window.location.pathname;
  return !FLOATING_MENU_EXCLUDED_PATHS.has(currentPath);
}

function shouldMountVersionInfo() {
  const currentPath = window.MUESTRAS_NAV?.normalizeMenuHref?.(window.location.pathname) || window.location.pathname;
  return !VERSION_INFO_EXCLUDED_PATHS.has(currentPath);
}

function findFloatingMenuAnchor() {
  for (const selector of FLOATING_MENU_ANCHOR_SELECTORS) {
    const element = document.querySelector(selector);
    if (element) {
      return element;
    }
  }
  return document.body;
}

function reorderHeaderActions(anchorHost, anchor) {
  if (!anchorHost || !anchor) {
    return;
  }

  const backLink = anchorHost.querySelector(".menu-back-link");
  const userBadge = anchorHost.querySelector(".session-badge");
  const orderedNodes = [userBadge, backLink, anchor].filter(Boolean);

  orderedNodes.forEach((node) => {
    if (node.parentElement === anchorHost) {
      anchorHost.appendChild(node);
    }
  });
}

function updateFloatingMenuPosition() {
  if (!floatingMenuElements?.toggle || !floatingMenuElements?.panel) {
    return;
  }

  const toggleRect = floatingMenuElements.toggle.getBoundingClientRect();
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const panelWidth = Math.min(272, Math.max(200, viewportWidth - 24));
  const panel = floatingMenuElements.panel;

  panel.style.width = `${panelWidth}px`;

  if (viewportWidth <= 720) {
    const mobileWidth = Math.min(272, viewportWidth - 28);
    const left = Math.max(10, (viewportWidth - mobileWidth) / 2);
    panel.style.left = `${left}px`;
    panel.style.right = "auto";
    panel.style.top = "auto";
    panel.style.bottom = "max(12px, env(safe-area-inset-bottom, 0px) + 8px)";
    panel.style.width = `${mobileWidth}px`;
    return;
  }

  const top = Math.min(toggleRect.bottom + 10, viewportHeight - 100);
  const preferredLeft = Math.max(10, Math.min(toggleRect.right - panelWidth, viewportWidth - panelWidth - 10));
  panel.style.left = `${preferredLeft}px`;
  panel.style.top = `${top}px`;
  panel.style.right = "auto";
  panel.style.bottom = "auto";
}

function canRunMenuGsap() {
  return Boolean(window.gsap) && !window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
}

function closeFloatingMenu() {
  if (!floatingMenuElements) {
    return;
  }

  window.clearTimeout(floatingMenuToggleAnimationTimer);
  floatingMenuElements.toggle.classList.remove("is-activating");
  floatingMenuElements.toggle.classList.add("is-deactivating");
  floatingMenuOpen = false;
  floatingMenuElements.root.classList.remove("is-open");
  floatingMenuElements.toggle.setAttribute("aria-expanded", "false");
  floatingMenuToggleAnimationTimer = window.setTimeout(() => {
    floatingMenuElements?.toggle?.classList.remove("is-deactivating");
  }, 360);

  if (canRunMenuGsap()) {
    const { panel, backdrop } = floatingMenuElements;
    const links = panel.querySelectorAll(".muestras-float-menu-link");
    gsap.killTweensOf([panel, backdrop, ...links]);
    gsap.timeline()
      .to(links, {
        autoAlpha: 0, x: 10,
        stagger: { each: 0.03, from: "end" },
        duration: 0.14, ease: "power2.in",
      })
      .to(panel, { autoAlpha: 0, scale: 0.87, y: -10, duration: 0.22, ease: "power3.in" }, "<0.05")
      .to(backdrop, { autoAlpha: 0, duration: 0.22, ease: "power2.in" }, "<");
  }
}

function openFloatingMenu() {
  if (!floatingMenuElements) {
    return;
  }

  window.clearTimeout(floatingMenuToggleAnimationTimer);
  floatingMenuElements.toggle.classList.remove("is-deactivating");
  floatingMenuElements.toggle.classList.add("is-activating");
  updateFloatingMenuPosition();
  floatingMenuOpen = true;
  floatingMenuElements.root.classList.add("is-open");
  floatingMenuElements.toggle.setAttribute("aria-expanded", "true");
  floatingMenuToggleAnimationTimer = window.setTimeout(() => {
    floatingMenuElements?.toggle?.classList.remove("is-activating");
  }, 420);

  if (canRunMenuGsap()) {
    const { panel, backdrop } = floatingMenuElements;
    const links = panel.querySelectorAll(".muestras-float-menu-link");
    gsap.killTweensOf([panel, backdrop, ...links]);
    gsap.timeline()
      .fromTo(backdrop,
        { autoAlpha: 0 },
        { autoAlpha: 1, duration: 0.28, ease: "power2.out" })
      .fromTo(panel,
        { autoAlpha: 0, scale: 0.82, y: -16, transformPerspective: 900, rotationX: -10, transformOrigin: "top right" },
        { autoAlpha: 1, scale: 1, y: 0, rotationX: 0, duration: 0.44, ease: "back.out(1.8)" }, "<0.04")
      .fromTo(links,
        { autoAlpha: 0, x: -18, scale: 0.94 },
        { autoAlpha: 1, x: 0, scale: 1, duration: 0.28, stagger: 0.048, ease: "power3.out" }, "<0.1");
  }

  const firstLink = floatingMenuElements.panel.querySelector(".muestras-float-menu-link:not(.is-current)");
  firstLink?.focus();
}

// ── Ripple de navegación (la transición hero) ─────────────────
function animateMenuNavigation(href, clickedLink, labelText) {
  const { panel, backdrop, toggle, root } = floatingMenuElements;
  const links = Array.from(panel.querySelectorAll(".muestras-float-menu-link"));
  const otherLinks = links.filter((l) => l !== clickedLink);

  // Origen: centro del botón hamburguesa
  const toggleRect = toggle.getBoundingClientRect();
  const originX = Math.round(toggleRect.left + toggleRect.width / 2);
  const originY = Math.round(toggleRect.top + toggleRect.height / 2);
  const maxRadius = Math.ceil(Math.hypot(
    Math.max(originX, window.innerWidth - originX),
    Math.max(originY, window.innerHeight - originY),
  )) + 60;

  // Overlay frosted-glass que se expande en círculo desde el toggle
  const ripple = document.createElement("div");
  ripple.className = "muestras-nav-ripple";
  ripple.setAttribute("aria-hidden", "true");
  gsap.set(ripple, {
    clipPath: `circle(0px at ${originX}px ${originY}px)`,
  });
  document.body.appendChild(ripple);

  floatingMenuOpen = false;
  root.classList.remove("is-open");
  toggle.setAttribute("aria-expanded", "false");

  const tl = gsap.timeline({
    defaults: { overwrite: "auto" },
    onComplete: () => {
      // El ripple ya cubre toda la pantalla — no mostrar el overlay "Abriendo…"
      // Solo escribimos en sessionStorage para que la nueva página haga el stagger de entrada
      try {
        const key = window.MUESTRAS_SESSION?.NAV_TRANSITION_KEY || "muestras-nav-transition";
        sessionStorage.setItem(key, JSON.stringify({ message: `Abriendo ${labelText}...`, timestamp: Date.now() }));
      } catch { /* noop */ }
      window.setTimeout(() => { window.location.href = href; }, 60);
    },
  });

  tl
    // 1. Pulso en el link clickeado
    .to(clickedLink, { scale: 1.06, duration: 0.1, ease: "power2.out" })
    .to(clickedLink, { scale: 1, duration: 0.1, ease: "power2.in" }, "<0.1")

    // 2. Los otros links se disuelven hacia afuera
    .to(otherLinks, { autoAlpha: 0, x: 8, duration: 0.14, stagger: 0.022, ease: "power2.in" }, "<")

    // 3. Panel colapsa hacia el toggle
    .to(panel, { autoAlpha: 0, scale: 0.84, y: -14, transformOrigin: "top right", duration: 0.24, ease: "power3.in" }, "<0.07")
    .to(backdrop, { autoAlpha: 0, duration: 0.2, ease: "power2.in" }, "<")

    // 4. Círculo frosted-glass se expande desde el hamburguesa — la transición hero
    .to(ripple, {
      clipPath: `circle(${maxRadius}px at ${originX}px ${originY}px)`,
      duration: 0.52,
      ease: "power3.in",
    }, "<0.1");
}

function toggleFloatingMenu() {
  if (floatingMenuOpen) {
    closeFloatingMenu();
    return;
  }
  openFloatingMenu();
}

function getCurrentModuleTitle(session) {
  const currentPath = window.MUESTRAS_NAV?.normalizeMenuHref?.(window.location.pathname) || window.location.pathname;
  const items = window.MUESTRAS_NAV?.getMenuItemsForRole?.(session?.rol) || [];
  const match = items.find((item) => window.MUESTRAS_NAV.normalizeMenuHref(item.href) === currentPath);
  return cleanString(match?.title) || "Menú";
}

function renderFloatingMenuCards(session) {
  const currentPath = window.MUESTRAS_NAV?.normalizeMenuHref?.(window.location.pathname) || window.location.pathname;
  const items = window.MUESTRAS_NAV?.getMenuItemsForRole?.(session?.rol) || [];
  return items
    .map((item, index) => {
      const href = window.MUESTRAS_NAV.normalizeMenuHref(item.href);
      const isCurrent = href === currentPath;
      return `
        <a
          class="muestras-float-menu-link${isCurrent ? " is-current" : ""}"
          href="${escapeHtml(item.href)}"
          data-menu-href="${escapeHtml(item.href)}"
          style="--menu-index:${index}"
          ${isCurrent ? "aria-current=\"page\"" : ""}
        >
          <span class="muestras-float-menu-link-label">${escapeHtml(item.title)}</span>
          ${isCurrent ? "<span class=\"muestras-float-menu-here\" aria-hidden=\"true\"></span>" : ""}
        </a>
      `;
    })
    .join("");
}

function attachFloatingMenuEvents(session) {
  if (!floatingMenuElements) {
    return;
  }

  const links = Array.from(floatingMenuElements.panel.querySelectorAll(".muestras-float-menu-link"));
  links.forEach((link) => {
    const href = cleanString(link.getAttribute("data-menu-href"));
    if (!href) {
      return;
    }

    const prefetch = () => {
      window.MUESTRAS_NAV?.prefetchMenuUrl?.(href);
      window.MUESTRAS_NAV?.prefetchMenuAssets?.(href);
    };

    link.addEventListener("pointerenter", prefetch, { once: true });
    link.addEventListener("focus", prefetch, { once: true });
    link.addEventListener("touchstart", prefetch, { once: true, passive: true });
    link.addEventListener("click", (event) => {
      if (
        link.classList.contains("is-current")
        || event.defaultPrevented
        || event.button !== 0
        || event.metaKey
        || event.ctrlKey
        || event.shiftKey
        || event.altKey
      ) {
        if (link.classList.contains("is-current")) {
          event.preventDefault();
          closeFloatingMenu();
        }
        return;
      }

      event.preventDefault();
      const labelText = cleanString(link.querySelector(".muestras-float-menu-link-label")?.textContent) || "módulo";
      if (canRunMenuGsap()) {
        animateMenuNavigation(href, link, labelText);
      } else {
        closeFloatingMenu();
        window.MUESTRAS_SESSION?.startNavigationTransition?.(`Abriendo ${labelText}...`);
        window.setTimeout(() => { window.location.href = href; }, 110);
      }
    });
  });

  floatingMenuElements.toggle.addEventListener("click", toggleFloatingMenu);
  floatingMenuElements.toggle.addEventListener("click", (event) => {
    event.stopPropagation();
  });
  floatingMenuElements.close.addEventListener("click", closeFloatingMenu);
  floatingMenuElements.backdrop.addEventListener("click", closeFloatingMenu);

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && floatingMenuOpen) {
      closeFloatingMenu();
      floatingMenuElements.toggle.focus();
    }
  });

  document.addEventListener("click", (event) => {
    if (!floatingMenuOpen || !floatingMenuElements) {
      return;
    }

    if (
      floatingMenuElements.root.contains(event.target)
      || floatingMenuElements.anchor?.contains(event.target)
    ) {
      return;
    }

    closeFloatingMenu();
  });

  window.addEventListener("resize", () => {
    if (floatingMenuOpen) {
      updateFloatingMenuPosition();
    }
  });

  window.addEventListener("scroll", () => {
    if (floatingMenuOpen) {
      updateFloatingMenuPosition();
    }
  }, { passive: true });

  window.setTimeout(() => {
    (window.MUESTRAS_NAV?.getMenuItemsForRole?.(session?.rol) || []).forEach((item) => {
      window.MUESTRAS_NAV?.prefetchMenuUrl?.(item.href);
      window.MUESTRAS_NAV?.prefetchMenuAssets?.(item.href);
    });
  }, 240);
}

function mountFloatingMenu() {
  if (!shouldMountFloatingMenu() || document.getElementById("muestrasFloatingMenu")) {
    return;
  }

  const saved = window.MUESTRAS_SESSION?.loadSession?.();
  const session = saved?.session;
  if (!saved || !session || !window.MUESTRAS_NAV) {
    return;
  }
  if (!saved.token && !session.isGuest) {
    return;
  }

  const root = document.createElement("div");
  root.id = "muestrasFloatingMenu";
  root.className = "muestras-float-menu";
  const headingTitle = escapeHtml(getCurrentModuleTitle(session));
  root.innerHTML = `
    <div class="muestras-float-menu-backdrop" aria-hidden="true"></div>
    <section class="muestras-float-menu-panel" id="muestrasFloatingMenuPanel" aria-label="Menú de módulos">
      <div class="muestras-float-menu-panel-chrome">
        <div class="muestras-float-menu-topbar">
          <h2 class="muestras-float-menu-heading" title="${headingTitle}">${headingTitle}</h2>
          <button class="muestras-float-menu-close" type="button" aria-label="Cerrar menú">×</button>
        </div>
        <nav class="muestras-float-menu-list" aria-label="Ir a">
          ${renderFloatingMenuCards(session)}
        </nav>
      </div>
    </section>
  `;

  document.body.appendChild(root);

  const anchorHost = findFloatingMenuAnchor();
  const anchor = document.createElement("div");
  anchor.className = "muestras-float-menu-anchor";
  const branchLabel = escapeHtml(session.sucursalNombre || session.sucursal || (session.isAdmin ? "Global" : ""));
  anchor.innerHTML = `
    <button
      class="muestras-float-menu-toggle"
      type="button"
      aria-label="Menú de módulos${branchLabel ? ` · ${branchLabel}` : ""}"
      aria-expanded="false"
      aria-controls="muestrasFloatingMenuPanel"
    >
      <span class="muestras-float-menu-toggle-icon" aria-hidden="true">
        <span></span><span></span><span></span>
      </span>
    </button>
  `;

  anchorHost.insertBefore(anchor, anchorHost.firstChild);
  reorderHeaderActions(anchorHost, anchor);

  floatingMenuElements = {
    root,
    anchor,
    toggle: anchor.querySelector(".muestras-float-menu-toggle"),
    panel: root.querySelector(".muestras-float-menu-panel"),
    backdrop: root.querySelector(".muestras-float-menu-backdrop"),
    close: root.querySelector(".muestras-float-menu-close"),
  };

  updateFloatingMenuPosition();
  attachFloatingMenuEvents(session);
}

function mountVersionInfo() {
  if (!shouldMountVersionInfo() || document.getElementById("muestrasVersionInfo")) {
    return;
  }

  const saved = window.MUESTRAS_SESSION?.loadSession?.();
  const session = saved?.session || null;
  const isAdmin = session?.isAdmin === true || cleanString(session?.rol).toLowerCase() === "admin";
  const release = window.MUESTRAS_NAV?.APP_RELEASE_INFO;
  const history = Array.isArray(window.MUESTRAS_NAV?.APP_RELEASE_HISTORY)
    ? window.MUESTRAS_NAV.APP_RELEASE_HISTORY
    : [release];
  if (!release?.version) {
    return;
  }

  const footer = document.createElement("footer");
  footer.id = "muestrasVersionInfo";
  footer.className = "muestras-version-info";
  footer.innerHTML = `
    <div class="muestras-version-compact">
      <span>Versión ${escapeHtml(release.version)}</span>
      ${isAdmin ? `
        <button
          class="muestras-version-button"
          type="button"
          aria-label="Ver historial de versiones"
          aria-expanded="false"
          aria-controls="muestrasVersionPanel"
        >i</button>
      ` : ""}
    </div>
    ${isAdmin && history.length ? `
      <div class="muestras-version-popover" id="muestrasVersionPanel" hidden>
        <div class="muestras-version-popover-head">
          <strong>Historial de versiones</strong>
          <button class="muestras-version-close" type="button" aria-label="Cerrar historial">×</button>
        </div>
        <div class="muestras-version-timeline">
          ${history.map((item) => `
            <article class="muestras-version-entry">
              <div class="muestras-version-entry-head">
                <span class="muestras-version-pill">v${escapeHtml(item.version)}</span>
                <div class="muestras-version-copy">
                  <strong>${escapeHtml(item.title || "Ajustes")}</strong>
                  <span>${escapeHtml(item.date || "Actualización")}</span>
                </div>
              </div>
              <ul class="muestras-version-list" aria-label="Cambios de versión ${escapeHtml(item.version)}">
                ${(Array.isArray(item.updates) ? item.updates : []).map((update) => `<li>${escapeHtml(update)}</li>`).join("")}
              </ul>
            </article>
          `).join("")}
        </div>
      </div>
    ` : ""}
  `;

  document.body.appendChild(footer);

  if (!isAdmin) {
    return;
  }

  versionInfoElements = {
    root: footer,
    button: footer.querySelector(".muestras-version-button"),
    panel: footer.querySelector(".muestras-version-popover"),
    close: footer.querySelector(".muestras-version-close"),
  };

  const closeVersionPanel = () => {
    if (!versionInfoElements) return;
    versionInfoElements.panel.hidden = true;
    versionInfoElements.button.setAttribute("aria-expanded", "false");
  };

  const toggleVersionPanel = (event) => {
    event.stopPropagation();
    const nextOpen = versionInfoElements.panel.hidden;
    versionInfoElements.panel.hidden = !nextOpen;
    versionInfoElements.button.setAttribute("aria-expanded", String(nextOpen));
  };

  versionInfoElements.button?.addEventListener("click", toggleVersionPanel);
  versionInfoElements.close?.addEventListener("click", closeVersionPanel);
  document.addEventListener("click", (event) => {
    if (!versionInfoElements || versionInfoElements.panel.hidden) return;
    if (versionInfoElements.root.contains(event.target)) return;
    closeVersionPanel();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeVersionPanel();
  });
}

// ── Animación de salida: "Volver al menú" ─────────────────────
function animateBackToMenu(triggerEl) {
  // Señal para que menu.js ejecute la animación de entrada "fromModule"
  // y el inline script del <head> oculte la página antes del primer render
  try { sessionStorage.setItem("muestras-menu-entry", "module"); } catch { /* noop */ }

  // Centro del botón que se presionó — punto de colapso
  const btnRect = triggerEl?.getBoundingClientRect?.();
  const btnCX = btnRect ? btnRect.left + btnRect.width / 2 : window.innerWidth / 2;
  const btnCY = btnRect ? btnRect.top + btnRect.height / 2 : window.innerHeight / 2;

  // Contenido principal — selectores amplios para cubrir todos los módulos
  const content = [
    ...document.querySelectorAll(
      ".panel, header, .topbar, .c360-header, .dashboard-header, " +
      ".jefe-header, .hero-toolbar, .hero-header, .controls-panel, " +
      ".chart-card, .kpi-ops-panel, .kpi-impact-panel, " +
      ".config-panel, .form-panel, [class$='-shell'] > *:not(script)"
    ),
  ].filter(Boolean);
  const targets = content.length ? content : Array.from(document.body.children);

  // Capturar posición de cada elemento ANTES de animar (evita layout thrashing)
  const rects = targets.map((el) => el.getBoundingClientRect());

  // Navegar en onComplete: la animación se ve completa.
  // El inline script visibility:hidden del <head> de /menu tapa cualquier
  // gap de carga — no hay flash blanco aunque el servidor tarde un poco.
  gsap.to(targets, {
    x: (i) => btnCX - (rects[i].left + rects[i].width / 2),
    y: (i) => btnCY - (rects[i].top + rects[i].height / 2),
    scale: 0,
    autoAlpha: 0,
    duration: 0.5,
    stagger: { each: 0.035, from: "end" },
    ease: "power3.in",
    overwrite: true,
    onComplete: () => { window.location.href = "/menu"; },
  });
}

function attachBackLinks() {
  if (!canRunMenuGsap()) return;

  // Prefetch en hover sobre cualquier link al menú
  document.body.addEventListener("pointerenter", (event) => {
    if (event.target.closest('a[href="/menu"]')) {
      window.MUESTRAS_NAV?.prefetchMenuUrl?.("/menu");
    }
  }, { capture: true, once: true });

  // Captura de clic con capture:true — corre ANTES que cualquier otro handler,
  // sin importar quién más esté escuchando o cuándo se renderizaron los links.
  document.body.addEventListener("click", (event) => {
    const link = event.target.closest('a[href="/menu"]');
    if (!link) return;
    if (
      event.defaultPrevented
      || event.button !== 0
      || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
    ) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    animateBackToMenu(link);
  }, { capture: true });
}

function initSharedAppChrome() {
  mountFloatingMenu();
  mountVersionInfo();
  attachBackLinks();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initSharedAppChrome, { once: true });
} else {
  initSharedAppChrome();
}
