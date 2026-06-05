function cleanString(value) {
  return String(value || "").trim();
}

function parseTripSuffix(camViaje) {
  const normalized = cleanString(camViaje).toUpperCase().replace(/\s+/g, "");
  const matched = normalized.match(/^(\d+)([A-Z]*)$/);
  return {
    camionBase: matched?.[1] || "",
    suffix: matched?.[2] || "",
  };
}

function resolveTripKind(record, specialTruckSet = new Set()) {
  const stored = cleanString(record?.tripKind);
  if (specialTruckSet.size) {
    const camionBase = cleanString(record?.camionBase) || parseTripSuffix(record?.camViaje).camionBase;
    const suffix = parseTripSuffix(record?.camViaje).suffix;
    if (camionBase && specialTruckSet.has(camionBase) && suffix === "A") {
      return "reload";
    }
  }
  return stored === "first" ? "first" : "reload";
}

function buildLegacyDashboardGroup(row) {
  return {
    primerosViajesProgramados: Number(row?.camiones_programados || row?.primeros_viajes_programados || 0),
    segundosViajesProgramados: Number(row?.segundos_viajes_programados || row?.segundosViajesProgramados || 0),
    ticketsPreventa: Number(row?.tickets_preventa || row?.ticketsPreventa || 0),
    hasAnyData: true,
    source: "manual",
  };
}

function getDetailRecords(row) {
  return Array.isArray(row?.detail_json) ? row.detail_json : [];
}

function buildPreventaDashboardGroup(records = [], specialTruckSet = new Set()) {
  const acceptedLoads = new Map();

  records.forEach((record) => {
    const loadKey = cleanString(record?.carga);
    if (loadKey && !acceptedLoads.has(loadKey)) {
      acceptedLoads.set(loadKey, record);
    }
  });

  const firstTrips = new Set();
  const reloadTrips = new Set();
  let totalTickets = 0;

  acceptedLoads.forEach((record) => {
    const tripCode = cleanString(record?.camViaje).toUpperCase();
    if (resolveTripKind(record, specialTruckSet) === "first") {
      if (tripCode) {
        firstTrips.add(tripCode);
      }
    } else if (tripCode) {
      reloadTrips.add(tripCode);
    }
    totalTickets += Number(record?.tickets) || 0;
  });

  return {
    firstTrips: firstTrips.size,
    reloadTrips: reloadTrips.size,
    tickets: totalTickets,
  };
}

function extractTargetsFromAnalyses(analyses = {}, specialTruckSet = new Set()) {
  const localRecords = Object.entries(analyses)
    .filter(([key]) => cleanString(key).toLowerCase() !== "crossdocking")
    .flatMap(([, analysis]) => (Array.isArray(analysis?.records) ? analysis.records : []));
  const crossRecords = Array.isArray(analyses?.crossdocking?.records) ? analyses.crossdocking.records : [];
  const localGroup = buildPreventaDashboardGroup(localRecords, specialTruckSet);
  const crossGroup = buildPreventaDashboardGroup(crossRecords);

  return {
    primerosViajesProgramados: localGroup.firstTrips,
    segundosViajesProgramados: localGroup.reloadTrips,
    ticketsPreventa: localGroup.tickets + crossGroup.tickets,
    hasAnyData: localRecords.length > 0 || crossRecords.length > 0,
  };
}

function buildPreventaTargetsByDate(rows = [], legacyRows = [], specialTruckSet = new Set()) {
  const targetsByDate = new Map();

  legacyRows.forEach((row) => {
    const fecha = cleanString(row?.fecha || row?.fecha_preventa);
    if (!fecha) {
      return;
    }
    targetsByDate.set(fecha, buildLegacyDashboardGroup(row));
  });

  const grouped = new Map();

  rows.forEach((row) => {
    const fecha = row?.fecha || row?.fecha_preventa;
    const fuente = cleanString(row?.fuente).toLowerCase();
    if (!fecha || !fuente) {
      return;
    }
    const current = grouped.get(fecha) || {};
    current[fuente] = {
      records: getDetailRecords(row),
    };
    grouped.set(fecha, current);
  });

  grouped.forEach((analyses, fecha) => {
    const extracted = extractTargetsFromAnalyses(analyses, specialTruckSet);
    if (extracted.hasAnyData) {
      targetsByDate.set(fecha, {
        ...extracted,
        source: "preventa",
      });
    } else if (!targetsByDate.has(fecha)) {
      targetsByDate.set(fecha, {
        ...extracted,
        source: "preventa",
      });
    }
  });

  return targetsByDate;
}

function buildPreventaFirstTripKeysByDate(rows = [], specialTruckSet = new Set()) {
  const grouped = new Map();

  rows.forEach((row) => {
    const fecha = cleanString(row?.fecha || row?.fecha_preventa);
    const fuente = cleanString(row?.fuente).toLowerCase();
    if (!fecha || !fuente || fuente === "crossdocking") {
      return;
    }

    const acceptedLoads = new Map();
    getDetailRecords(row).forEach((record) => {
      const loadKey = cleanString(record?.carga);
      if (loadKey && !acceptedLoads.has(loadKey)) {
        acceptedLoads.set(loadKey, record);
      }
    });

    const daySet = grouped.get(fecha) || new Set();
    acceptedLoads.forEach((record) => {
      if (resolveTripKind(record, specialTruckSet) !== "first") {
        return;
      }
      const parsed = parseTripSuffix(record?.camViaje);
      const camion = cleanString(record?.camionBase) || parsed.camionBase || cleanString(record?.camViaje).toUpperCase();
      if (camion) {
        daySet.add(camion);
      }
    });
    grouped.set(fecha, daySet);
  });

  return grouped;
}

function buildPreventaCamionMetricsByDate(rows = [], specialTruckSet = new Set()) {
  const grouped = new Map();

  rows.forEach((row) => {
    const fecha = cleanString(row?.fecha || row?.fecha_preventa);
    const fuente = cleanString(row?.fuente).toLowerCase();
    if (!fecha || !fuente || fuente === "crossdocking") {
      return;
    }

    const acceptedLoads = new Map();
    getDetailRecords(row).forEach((record) => {
      const loadKey = cleanString(record?.carga);
      if (loadKey && !acceptedLoads.has(loadKey)) {
        acceptedLoads.set(loadKey, record);
      }
    });

    const dayMap = grouped.get(fecha) || new Map();
    acceptedLoads.forEach((record) => {
      if (resolveTripKind(record, specialTruckSet) !== "first") {
        return;
      }
      const parsed = parseTripSuffix(record?.camViaje);
      const camion = cleanString(record?.camionBase) || parsed.camionBase || cleanString(record?.camViaje).toUpperCase();
      if (!camion) return;
      const entry = dayMap.get(camion) || { tickets: 0, cajas: 0, cargas: new Set() };
      entry.tickets += Number(record?.tickets) || 0;
      entry.cajas += Number(record?.cajas) || 0;
      const carga = cleanString(record?.carga);
      if (carga) entry.cargas.add(carga);
      dayMap.set(camion, entry);
    });
    grouped.set(fecha, dayMap);
  });

  return grouped;
}

module.exports = {
  buildPreventaFirstTripKeysByDate,
  buildPreventaTargetsByDate,
  buildPreventaCamionMetricsByDate,
  extractTargetsFromAnalyses,
};
