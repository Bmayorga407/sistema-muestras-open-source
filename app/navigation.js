const MENU_PREFETCH_ASSETS = {
  "/dashboard": [
    { href: "/dashboard.css?v=0.7.45", as: "style" },
    { href: "/dashboard.js?v=0.7.44", as: "script" },
  ],
  "/codigos": [
    { href: "/codigos.css?v=0.2.2", as: "style" },
    { href: "/productos.js?v=0.6.5", as: "script" },
    { href: "/codigos.js?v=0.2.3", as: "script" },
  ],
  "/preventa-beta": [
    { href: "/preventa-beta.css?v=0.4.3", as: "style" },
    { href: "/vendor/xlsx.full.min.js?v=0.20.2", as: "script" },
    { href: "/preventa-beta.js?v=0.4.4", as: "script" },
  ],
  "/control360": [
    { href: "/control360.css?v=0.4.20", as: "style" },
    { href: "/control360.js?v=0.4.21", as: "script" },
  ],
  "/jefe": [
    { href: "/jefe.css?v=0.2.4", as: "style" },
    { href: "/jefe.js?v=0.2.4", as: "script" },
  ],
  "/productos": [
    { href: "/productos-admin.css?v=0.2.3", as: "style" },
    { href: "/productos.js?v=0.6.5", as: "script" },
    { href: "/vendor/xlsx.full.min.js?v=0.20.2", as: "script" },
    { href: "/productos-admin.js?v=0.3.4", as: "script" },
  ],
  "/camiones": [
    { href: "/camiones.css?v=0.8.1", as: "style" },
    { href: "/camiones.js?v=0.8.1", as: "script" },
  ],
  "/pickings": [
    { href: "/pickings.css?v=1.1.0", as: "style" },
    { href: "/pickings.js?v=1.1.0", as: "script" },
  ],
  "/sucursales": [
    { href: "/sucursales.css?v=0.7.0", as: "style" },
    { href: "/sucursales.js?v=0.7.0", as: "script" },
  ],
  "/usuarios": [
    { href: "/users.css?v=0.7.0", as: "style" },
    { href: "/users.js?v=0.7.1", as: "script" },
  ],
  "/supervision": [
    { href: "/supervision.css?v=0.4.0", as: "style" },
    { href: "/supervision.js?v=0.4.0", as: "script" },
  ],
  "/reportes": [
    { href: "/reportes.css?v=0.3.8", as: "style" },
    { href: "/reportes.js?v=0.2.11", as: "script" },
  ],
  "/exportaciones": [
    { href: "/exportaciones.css?v=0.1.2", as: "style" },
    { href: "/vendor/xlsx.full.min.js?v=0.20.2", as: "script" },
    { href: "/exportaciones.js?v=0.1.2", as: "script" },
  ],
  "/": [
    { href: "/styles.css?v=0.7.2", as: "style" },
    { href: "/styles-v2.css?v=2.0.3", as: "style" },
    { href: "/data.js?v=0.6.5", as: "script" },
    { href: "/productos.js?v=0.6.5", as: "script" },
    { href: "/app.js?v=0.8.5", as: "script" },
  ],
};

const APP_RELEASE_INFO = {
  version: "1.1.0",
  date: "Abril 2026",
  title: "Rediseño del análisis de revisiones",
  updates: [
    "Análisis avanzado · Revisiones rediseñado con bloques separados para camiones, tickets, cajas y cargas.",
    "Nuevos KPIs de cobertura por tickets y cajas, con equivalente para muestras parciales.",
    "Comportamiento operativo: programado vs revisado por día, frecuencia horaria y mapa día × hora.",
  ],
};

const APP_RELEASE_HISTORY = [
  APP_RELEASE_INFO,
  {
    version: "1.0.9",
    date: "Abril 2026",
    title: "Ajustes de carga y alineación",
    updates: [
      "Se afina la transición de carga del dashboard para evitar pantallas a medio pintar.",
      "El selector de centro en ingreso queda centrado también para usuarios de expedición.",
    ],
  },
  {
    version: "1.0.8",
    date: "Abril 2026",
    title: "Control 360 y versiones",
    updates: [
      "La versión visible queda más discreta con detalle bajo botón de información.",
      "El contador de checks adicionales de Control 360 vuelve a quedar centrado.",
      "Reportes e Indicadores queda reservado solo para admin.",
    ],
  },
  {
    version: "1.0.7",
    date: "Abril 2026",
    title: "Historial de muestras",
    updates: [
      "Ingreso revisa más historial para evitar falsos camiones sin muestra.",
      "Días sin muestra se calculan con días operativos, excluyendo domingos.",
      "Dashboard e ingreso quedan más alineados en lectura de historial.",
    ],
  },
  {
    version: "1.0.6",
    date: "Abril 2026",
    title: "Fechas y horas operativas",
    updates: [
      "Se corrigen lecturas de fechas y horas operativas.",
      "Se estabiliza el cálculo asociado a preventa y controles.",
    ],
  },
  {
    version: "1.0.5",
    date: "Abril 2026",
    title: "Ingreso y comparaciones",
    updates: [
      "Mejoras en ingreso de muestras.",
      "Ajustes de comparaciones para evitar diferencias inconsistentes.",
    ],
  },
  {
    version: "1.0.4",
    date: "Abril 2026",
    title: "Base de programados",
    updates: [
      "Corrección de base usada para camiones programados.",
      "Alineación de indicadores con la preventa.",
    ],
  },
  {
    version: "1.0.3",
    date: "Abril 2026",
    title: "KPIs de revisiones",
    updates: [
      "Limpieza de KPIs de revisiones.",
      "Lecturas más claras para métricas operativas.",
    ],
  },
  {
    version: "1.0.2",
    date: "Abril 2026",
    title: "Información de versiones",
    updates: [
      "Se agrega información visible de versiones.",
      "Se documentan ajustes recientes dentro de la app.",
    ],
  },
  {
    version: "1.0.1",
    date: "Abril 2026",
    title: "Reportes e indicadores",
    updates: [
      "Ajustes iniciales en reportes e indicadores.",
      "Mejoras en navegación y lectura de módulos.",
    ],
  },
];

const MENU_ITEM_DEF = {
  ingreso: { id: "ingreso", title: "Ingreso de muestras", description: "Registra muestras y errores del turno.", href: "/", pill: "Operación", action: "Abrir ingreso" },
  control360: { id: "control360", title: "Control 360", description: "Seguimiento completo del turno en tiempo real.", href: "/control360", pill: "Expedición", action: "Abrir Control 360" },
  dashboard: { id: "dashboard", title: "Dashboard", description: "Informe diario y mensual con indicadores y errores.", href: "/dashboard", pill: "Análisis", action: "Ver dashboard" },
  consulta: { id: "consulta", title: "Consulta de códigos", description: "Busca por código o descripción y copia al instante.", href: "/codigos", pill: "Consulta", action: "Abrir consulta rápida" },
  supervision: { id: "supervision", title: "Supervisión", description: "Productividad y calidad de expedicionarios por sucursal.", href: "/supervision", pill: "Liderazgo", action: "Ver supervisión" },
  usuariosAdmin: { id: "usuarios", title: "Usuarios", description: "Administra accesos, roles y sucursales operativas.", href: "/usuarios", pill: "Administración", action: "Gestionar usuarios" },
  usuariosJefe: { id: "usuarios", title: "Usuarios", description: "Administra usuarios de tu sucursal.", href: "/usuarios", pill: "Administración", action: "Gestionar usuarios" },
  camionesAdmin: { id: "camiones", title: "Camiones", description: "Crea y edita camiones normales y CrossDocking por sucursal.", href: "/camiones", pill: "Administración", action: "Gestionar camiones" },
  camionesJefe: { id: "camiones", title: "Camiones", description: "Crea y edita camiones de tu sucursal.", href: "/camiones", pill: "Administración", action: "Gestionar camiones" },
  pickingsAdmin: { id: "pickings", title: "Pickings", description: "Crea, reordena y reactiva pickings por sucursal.", href: "/pickings", pill: "Administración", action: "Abrir pickings" },
  pickingsJefe: { id: "pickings", title: "Pickings", description: "Crea y reactiva pickings de tu sucursal.", href: "/pickings", pill: "Administración", action: "Abrir pickings" },
  sucursales: { id: "sucursales", title: "Sucursales", description: "Crea, renombra, desactiva y reactiva sucursales.", href: "/sucursales", pill: "Administración", action: "Abrir sucursales" },
  catalogo: { id: "productos", title: "Códigos y precios", description: "Excel con vista previa antes de importar.", href: "/productos", pill: "Administración", action: "Abrir catálogo" },
  preventa: { id: "preventa", title: "Preventa", description: "Consolida viajes, cargas y cajas por camión desde Excel.", href: "/preventa-beta", pill: "Operación", action: "Abrir preventa" },
  panelJefe: { id: "jefe", title: "Controles 360", description: "Resumen del día, camiones no controlados, calidad y comparativa histórica.", href: "/jefe", pill: "Control", action: "Ver controles" },
  reportes: { id: "reportes", title: "Reportes e Indicadores", description: "KPIs detallados, tendencias y análisis completo de operación.", href: "/reportes", pill: "Análisis", action: "Ver reportes" },
  exportaciones: { id: "exportaciones", title: "Exportar base", description: "Excel bruto de controles de muestras, cargas y errores.", href: "/exportaciones", pill: "Base de datos", action: "Exportar Excel" },
};

const prefetchedMenuUrls = new Set();
const prefetchedMenuAssets = new Set();

function cleanString(value) {
  return String(value || "").trim();
}

function normalizeMenuHref(url) {
  const clean = cleanString(url).replace(/\/+$/, "");
  return clean || "/";
}

function getMenuItemsForRole(rawRole) {
  const role = window.MUESTRAS_SESSION?.normalizeRoleCode?.(rawRole || "expedicion") || cleanString(rawRole).toLowerCase() || "expedicion";

  if (role === "guest") {
    return [
      MENU_ITEM_DEF.dashboard,
    ];
  }

  if (role === "jefe_sucursal") {
    return [
      MENU_ITEM_DEF.panelJefe,
      MENU_ITEM_DEF.dashboard,
      MENU_ITEM_DEF.exportaciones,
      MENU_ITEM_DEF.consulta,
    ];
  }

  if (role === "jefe") {
    return [
      MENU_ITEM_DEF.panelJefe,
      MENU_ITEM_DEF.dashboard,
      MENU_ITEM_DEF.exportaciones,
      MENU_ITEM_DEF.supervision,
      MENU_ITEM_DEF.preventa,
      MENU_ITEM_DEF.usuariosJefe,
      MENU_ITEM_DEF.camionesJefe,
      MENU_ITEM_DEF.pickingsJefe,
      MENU_ITEM_DEF.catalogo,
      MENU_ITEM_DEF.consulta,
    ];
  }

  if (role === "admin") {
    return [
      MENU_ITEM_DEF.ingreso,
      MENU_ITEM_DEF.control360,
      MENU_ITEM_DEF.dashboard,
      MENU_ITEM_DEF.reportes,
      MENU_ITEM_DEF.exportaciones,
      MENU_ITEM_DEF.consulta,
      MENU_ITEM_DEF.supervision,
      MENU_ITEM_DEF.usuariosAdmin,
      MENU_ITEM_DEF.camionesAdmin,
      MENU_ITEM_DEF.pickingsAdmin,
      MENU_ITEM_DEF.sucursales,
      MENU_ITEM_DEF.catalogo,
      MENU_ITEM_DEF.preventa,
    ];
  }

  return [
    MENU_ITEM_DEF.ingreso,
    MENU_ITEM_DEF.control360,
    MENU_ITEM_DEF.preventa,
    MENU_ITEM_DEF.dashboard,
    MENU_ITEM_DEF.consulta,
  ];
}

function prefetchMenuUrl(url) {
  const href = cleanString(url);
  if (!href || prefetchedMenuUrls.has(href)) {
    return;
  }

  prefetchedMenuUrls.add(href);
  const link = document.createElement("link");
  link.rel = "prefetch";
  link.as = "document";
  link.href = href;
  document.head.appendChild(link);
}

function prefetchMenuAssets(url) {
  const normalizedUrl = normalizeMenuHref(url);
  const assets = MENU_PREFETCH_ASSETS[normalizedUrl];
  if (!Array.isArray(assets) || !assets.length) {
    return;
  }

  assets.forEach((asset) => {
    const href = cleanString(asset?.href);
    const as = cleanString(asset?.as);
    const key = `${as}:${href}`;
    if (!href || !as || prefetchedMenuAssets.has(key)) {
      return;
    }

    prefetchedMenuAssets.add(key);
    const link = document.createElement("link");
    link.rel = "prefetch";
    link.as = as;
    link.href = href;
    document.head.appendChild(link);
  });
}

window.MUESTRAS_NAV = {
  APP_RELEASE_INFO,
  APP_RELEASE_HISTORY,
  getMenuItemsForRole,
  normalizeMenuHref,
  prefetchMenuUrl,
  prefetchMenuAssets,
};
