const { getPool } = require("../_lib/db");
const { getUrl, methodNotAllowed, readJsonBody, sendJson } = require("../_lib/http");
const { logApiError } = require("../_lib/logger");
const {
  cleanString,
  createHttpError,
  normalizeRoleCode,
  resolveRequestContext,
  setDbContext,
} = require("../_lib/security");

function requireAdmin(context) {
  if (!context?.isAdmin || normalizeRoleCode(context.role) !== "admin") {
    throw createHttpError(403, "Solo admin puede gestionar sucursales");
  }
}

function requirePickingsManager(context) {
  const role = normalizeRoleCode(context?.role);
  if (role !== "admin" && role !== "jefe") {
    throw createHttpError(403, "Solo admin o jefe sucursal pueden gestionar pickings");
  }
}

function resolveScopedSucursalCode(context, requestedCode = "") {
  if (context?.isAdmin) {
    return cleanString(requestedCode).toUpperCase();
  }
  return cleanString(context?.sucursalCode).toUpperCase();
}

function normalizeCentroNumero(value) {
  const raw = cleanString(value).replace(/\D+/g, "");
  if (!raw) {
    throw createHttpError(400, "Debes indicar el número del centro");
  }
  if (raw.length > 3) {
    throw createHttpError(400, "El número del centro es demasiado largo");
  }
  return raw.padStart(2, "0");
}

function normalizeNombreSucursal(value) {
  const nombre = cleanString(value);
  if (!nombre) {
    throw createHttpError(400, "Debes indicar el nombre de la sucursal");
  }
  if (nombre.length > 120) {
    throw createHttpError(400, "El nombre de la sucursal es demasiado largo");
  }
  return nombre;
}

function normalizeCodigoSucursal(value) {
  const codigo = cleanString(value).toUpperCase();
  if (!codigo) {
    throw createHttpError(400, "Debes indicar el código de sucursal");
  }
  if (!/^CE\d{2,3}$/.test(codigo)) {
    throw createHttpError(400, "Código de sucursal inválido. Usa formato CE00 o CE000");
  }
  return codigo;
}

async function findSucursalByCodigo(client, codigo) {
  const result = await client.query(
    `SELECT id, codigo, nombre, activa
       FROM sucursales
      WHERE codigo = $1
      LIMIT 1`,
    [codigo]
  );
  if (!result.rows.length) {
    throw createHttpError(404, "Sucursal no encontrada");
  }
  return result.rows[0];
}

async function setScopedDbContext(client, context) {
  if (context.isAdmin) {
    await setDbContext(client, context);
    return null;
  }
  const ownSucursal = await findSucursalByCodigo(client, cleanString(context.sucursalCode).toUpperCase());
  await setDbContext(client, context, Number(ownSucursal.id));
  return ownSucursal;
}

async function ensurePickingsTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS pickings (
      id BIGSERIAL PRIMARY KEY,
      sucursal_id BIGINT NOT NULL REFERENCES sucursales(id),
      nombre VARCHAR(150) NOT NULL,
      activo BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (sucursal_id, nombre)
    )
  `);
}

function normalizePickingId(value) {
  const id = Number.parseInt(String(value), 10);
  if (!Number.isInteger(id) || id <= 0) {
    throw createHttpError(400, "Picking inválido");
  }
  return id;
}

function normalizePickingName(value) {
  const nombre = cleanString(value);
  if (!nombre) {
    throw createHttpError(400, "Debes indicar el nombre del picking");
  }
  if (nombre.length > 150) {
    throw createHttpError(400, "El nombre del picking es demasiado largo");
  }
  return nombre;
}

function normalizeOptionalBoolean(value) {
  if (typeof value === "boolean") {
    return value;
  }
  const raw = cleanString(value).toLowerCase();
  if (!raw) {
    return null;
  }
  if (raw === "true" || raw === "1" || raw === "si" || raw === "sí") {
    return true;
  }
  if (raw === "false" || raw === "0" || raw === "no") {
    return false;
  }
  return null;
}

async function getImpactBySucursalId(client, sucursalId) {
  const result = await client.query(
    `SELECT
       (SELECT COUNT(*)::INTEGER FROM usuarios WHERE sucursal_id = $1) AS usuarios,
       (SELECT COUNT(*)::INTEGER FROM camiones WHERE sucursal_id = $1) AS camiones_destino,
       (SELECT COUNT(*)::INTEGER FROM camiones WHERE origen_sucursal_id = $1) AS camiones_cross_origen,
       (SELECT COUNT(*)::INTEGER FROM muestras_camiones WHERE sucursal_id = $1) AS muestras,
       (SELECT COUNT(*)::INTEGER FROM muestras_camiones_cargas WHERE sucursal_id = $1) AS cargas,
       (SELECT COUNT(*)::INTEGER FROM errores_detectados WHERE sucursal_id = $1) AS errores,
       (SELECT COUNT(*)::INTEGER FROM preventa_objetivos WHERE sucursal_id = $1) AS preventa_objetivos,
       (SELECT COUNT(*)::INTEGER FROM pickings WHERE sucursal_id = $1) AS pickings`,
    [Number(sucursalId)]
  );

  const row = result.rows[0] || {};
  const impact = {
    usuarios: Number(row.usuarios || 0),
    camionesDestino: Number(row.camiones_destino || 0),
    camionesCrossOrigen: Number(row.camiones_cross_origen || 0),
    muestras: Number(row.muestras || 0),
    cargas: Number(row.cargas || 0),
    errores: Number(row.errores || 0),
    preventaObjetivos: Number(row.preventa_objetivos || 0),
    pickings: Number(row.pickings || 0),
  };

  impact.total =
    impact.usuarios +
    impact.camionesDestino +
    impact.camionesCrossOrigen +
    impact.muestras +
    impact.cargas +
    impact.errores +
    impact.preventaObjetivos +
    impact.pickings;

  return impact;
}

async function listPayload(client) {
  const result = await client.query(
    `SELECT id, codigo, nombre, activa, created_at, updated_at
       FROM sucursales
      ORDER BY activa DESC, codigo ASC`
  );

  const sucursales = [];
  for (const row of result.rows) {
    const impact = await getImpactBySucursalId(client, row.id);
    sucursales.push({
      id: Number(row.id),
      codigo: row.codigo,
      nombre: row.nombre,
      activa: row.activa === true,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      impact,
    });
  }

  return {
    ok: true,
    sucursales,
  };
}

async function listPickingsPayload(client, context, { sucursalCodigo = "", includeInactive = false } = {}) {
  await ensurePickingsTable(client);
  const sucursalFilter = resolveScopedSucursalCode(context, sucursalCodigo);
  const sucursalesResult = context.isAdmin
    ? await client.query(
        `SELECT codigo, nombre
           FROM sucursales
          WHERE activa = TRUE
          ORDER BY codigo`
      )
    : await client.query(
        `SELECT codigo, nombre
           FROM sucursales
          WHERE activa = TRUE
            AND codigo = $1
          ORDER BY codigo`,
        [sucursalFilter]
      );
  const pickingsResult = await client.query(
    `SELECT
       p.id,
       p.nombre,
       p.activo,
       s.codigo AS sucursal_codigo,
       s.nombre AS sucursal_nombre,
       p.created_at,
       p.updated_at
     FROM pickings p
     JOIN sucursales s ON s.id = p.sucursal_id
     WHERE s.activa = TRUE
       AND ($1::TEXT = '' OR s.codigo = $1)
       AND ($2::BOOLEAN = TRUE OR p.activo = TRUE)
     ORDER BY s.codigo, p.nombre`,
    [sucursalFilter, includeInactive === true]
  );

  return {
    ok: true,
    sucursales: sucursalesResult.rows.map((row) => ({
      codigo: row.codigo,
      nombre: row.nombre,
    })),
    pickings: pickingsResult.rows.map((row) => ({
      id: Number(row.id),
      sucursalCodigo: row.sucursal_codigo,
      sucursalNombre: row.sucursal_nombre,
      nombre: row.nombre,
      activo: row.activo === true,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })),
  };
}

async function handleGet(context, res, req) {
  const client = await getPool().connect();
  try {
    await setScopedDbContext(client, context);
    const url = getUrl(req);
    const resource = cleanString(url.searchParams.get("resource")).toLowerCase();
    if (resource === "pickings") {
      const sucursalCodigo = cleanString(url.searchParams.get("sucursal")).toUpperCase();
      const includeInactive = normalizeOptionalBoolean(url.searchParams.get("includeInactive")) === true;
      return sendJson(res, 200, await listPickingsPayload(client, context, { sucursalCodigo, includeInactive }));
    }
    return sendJson(res, 200, await listPayload(client));
  } catch (error) {
    logApiError({ req, context, area: "admin.sucursales.get", error });
    return sendJson(res, Number(error?.statusCode) || 500, {
      ok: false,
      error: error.message || "No se pudo cargar sucursales",
    });
  } finally {
    client.release();
  }
}

async function handlePickingsPost(context, req, res) {
  const body = await readJsonBody(req).catch(() => ({}));
  const sucursalCodigo = normalizeCodigoSucursal(resolveScopedSucursalCode(context, body.sucursalCodigo || body.sucursal));
  const nombre = normalizePickingName(body.nombre);

  const client = await getPool().connect();
  try {
    await setScopedDbContext(client, context);
    await ensurePickingsTable(client);
    const sucursal = await findSucursalByCodigo(client, sucursalCodigo);
    const result = await client.query(
      `INSERT INTO pickings (sucursal_id, nombre, activo)
       VALUES ($1, $2, TRUE)
       ON CONFLICT (sucursal_id, nombre)
       DO UPDATE SET activo = TRUE, updated_at = CURRENT_TIMESTAMP
       RETURNING id, nombre, activo, created_at, updated_at`,
      [Number(sucursal.id), nombre]
    );

    return sendJson(res, 200, {
      ok: true,
      message: "Picking guardado correctamente",
      picking: {
        id: Number(result.rows[0].id),
        sucursalCodigo: sucursal.codigo,
        sucursalNombre: sucursal.nombre,
        nombre: result.rows[0].nombre,
        activo: result.rows[0].activo === true,
        createdAt: result.rows[0].created_at,
        updatedAt: result.rows[0].updated_at,
      },
    });
  } catch (error) {
    logApiError({ req, context, area: "admin.sucursales.pickings.post", error });
    return sendJson(res, Number(error?.statusCode) || 500, {
      ok: false,
      error: error.message || "No se pudo guardar picking",
    });
  } finally {
    client.release();
  }
}

async function handlePickingsPatch(context, req, res) {
  const body = await readJsonBody(req).catch(() => ({}));
  const pickingId = normalizePickingId(body.id);
  const nombreRaw = cleanString(body.nombre);
  const nombre = nombreRaw ? normalizePickingName(nombreRaw) : "";
  const activo = normalizeOptionalBoolean(body.activo);

  if (!nombre && activo === null) {
    throw createHttpError(400, "Debes enviar nombre o estado activo");
  }

  const client = await getPool().connect();
  try {
    await setScopedDbContext(client, context);
    await ensurePickingsTable(client);
    const currentResult = await client.query(
      `SELECT p.id, p.sucursal_id, s.codigo AS sucursal_codigo, s.nombre AS sucursal_nombre
         FROM pickings p
         JOIN sucursales s ON s.id = p.sucursal_id
        WHERE p.id = $1
        LIMIT 1`,
      [pickingId]
    );
    if (!currentResult.rows.length) {
      throw createHttpError(404, "Picking no encontrado");
    }
    const current = currentResult.rows[0];
    if (!context.isAdmin && cleanString(current.sucursal_codigo).toUpperCase() !== cleanString(context.sucursalCode).toUpperCase()) {
      throw createHttpError(403, "Solo puedes editar pickings de tu sucursal");
    }

    const updates = [];
    const values = [];
    let index = 1;
    if (nombre) {
      updates.push(`nombre = $${index}`);
      values.push(nombre);
      index += 1;
    }
    if (activo !== null) {
      updates.push(`activo = $${index}`);
      values.push(activo);
      index += 1;
    }
    updates.push("updated_at = CURRENT_TIMESTAMP");
    values.push(pickingId);

    const updated = await client.query(
      `UPDATE pickings
          SET ${updates.join(", ")}
        WHERE id = $${index}
      RETURNING id, nombre, activo, created_at, updated_at`,
      values
    );

    return sendJson(res, 200, {
      ok: true,
      message: "Picking actualizado correctamente",
      picking: {
        id: Number(updated.rows[0].id),
        sucursalCodigo: current.sucursal_codigo,
        sucursalNombre: current.sucursal_nombre,
        nombre: updated.rows[0].nombre,
        activo: updated.rows[0].activo === true,
        createdAt: updated.rows[0].created_at,
        updatedAt: updated.rows[0].updated_at,
      },
    });
  } catch (error) {
    logApiError({ req, context, area: "admin.sucursales.pickings.patch", error });
    return sendJson(res, Number(error?.statusCode) || 500, {
      ok: false,
      error: error.message || "No se pudo actualizar picking",
    });
  } finally {
    client.release();
  }
}

async function handlePickingsDelete(context, req, res) {
  const body = await readJsonBody(req).catch(() => ({}));
  const pickingId = normalizePickingId(body.id);

  const client = await getPool().connect();
  try {
    await setScopedDbContext(client, context);
    await ensurePickingsTable(client);
    if (!context.isAdmin) {
      const found = await client.query(
        `SELECT p.id
           FROM pickings p
           JOIN sucursales s ON s.id = p.sucursal_id
          WHERE p.id = $1
            AND s.codigo = $2
          LIMIT 1`,
        [pickingId, cleanString(context.sucursalCode).toUpperCase()]
      );
      if (!found.rows.length) {
        throw createHttpError(403, "Solo puedes eliminar pickings de tu sucursal");
      }
    }
    const result = await client.query(
      `UPDATE pickings
          SET activo = FALSE,
              updated_at = CURRENT_TIMESTAMP
        WHERE id = $1
      RETURNING id`,
      [pickingId]
    );
    if (!result.rowCount) {
      throw createHttpError(404, "Picking no encontrado");
    }
    return sendJson(res, 200, {
      ok: true,
      message: "Picking eliminado correctamente",
    });
  } catch (error) {
    logApiError({ req, context, area: "admin.sucursales.pickings.delete", error });
    return sendJson(res, Number(error?.statusCode) || 500, {
      ok: false,
      error: error.message || "No se pudo eliminar picking",
    });
  } finally {
    client.release();
  }
}

async function handlePost(context, req, res) {
  const body = await readJsonBody(req).catch(() => ({}));
  const centroNumero = normalizeCentroNumero(body.centroNumero);
  const nombreSucursal = normalizeNombreSucursal(body.nombreSucursal);
  const codigo = `CE${centroNumero}`;

  const client = await getPool().connect();
  try {
    await setDbContext(client, context);
    const result = await client.query(
      `INSERT INTO sucursales (codigo, nombre, activa)
       VALUES ($1, $2, TRUE)
       ON CONFLICT (codigo)
       DO UPDATE SET
         nombre = EXCLUDED.nombre,
         activa = TRUE,
         updated_at = CURRENT_TIMESTAMP
       RETURNING id, codigo, nombre, activa`,
      [codigo, nombreSucursal]
    );

    return sendJson(res, 200, {
      ok: true,
      message: "Sucursal guardada correctamente",
      sucursal: {
        id: Number(result.rows[0].id),
        codigo: result.rows[0].codigo,
        nombre: result.rows[0].nombre,
        activa: result.rows[0].activa === true,
      },
    });
  } catch (error) {
    logApiError({ req, context, area: "admin.sucursales.post", error });
    return sendJson(res, Number(error?.statusCode) || 500, {
      ok: false,
      error: error.message || "No se pudo guardar sucursal",
    });
  } finally {
    client.release();
  }
}

async function handlePatch(context, req, res) {
  const body = await readJsonBody(req).catch(() => ({}));
  const codigo = normalizeCodigoSucursal(body.codigo);
  const nombreRaw = cleanString(body.nombreSucursal);
  const nombreSucursal = nombreRaw ? normalizeNombreSucursal(nombreRaw) : "";
  const activa = normalizeOptionalBoolean(body.activa);

  if (!nombreSucursal && activa === null) {
    throw createHttpError(400, "Debes enviar nombreSucursal o estado activa");
  }

  const client = await getPool().connect();
  try {
    await setDbContext(client, context);
    const sucursal = await findSucursalByCodigo(client, codigo);

    const updates = [];
    const values = [];
    let index = 1;

    if (nombreSucursal) {
      updates.push(`nombre = $${index}`);
      values.push(nombreSucursal);
      index += 1;
    }

    if (activa !== null) {
      updates.push(`activa = $${index}`);
      values.push(activa);
      index += 1;
    }

    updates.push("updated_at = CURRENT_TIMESTAMP");
    values.push(Number(sucursal.id));

    const updated = await client.query(
      `UPDATE sucursales
          SET ${updates.join(", ")}
        WHERE id = $${index}
      RETURNING id, codigo, nombre, activa`,
      values
    );

    return sendJson(res, 200, {
      ok: true,
      message: "Sucursal actualizada correctamente",
      sucursal: {
        id: Number(updated.rows[0].id),
        codigo: updated.rows[0].codigo,
        nombre: updated.rows[0].nombre,
        activa: updated.rows[0].activa === true,
      },
    });
  } catch (error) {
    logApiError({ req, context, area: "admin.sucursales.patch", error });
    return sendJson(res, Number(error?.statusCode) || 500, {
      ok: false,
      error: error.message || "No se pudo actualizar sucursal",
    });
  } finally {
    client.release();
  }
}

async function handleDelete(context, req, res) {
  const body = await readJsonBody(req).catch(() => ({}));
  const codigo = normalizeCodigoSucursal(body.codigo);
  const confirmCode = cleanString(body.confirmCode).toUpperCase();
  const acknowledgeImpact = body.acknowledgeImpact === true;

  if (confirmCode !== `ELIMINAR ${codigo}`) {
    throw createHttpError(400, `Confirmación inválida. Debes escribir: ELIMINAR ${codigo}`);
  }

  const client = await getPool().connect();
  try {
    await setDbContext(client, context);
    await client.query("BEGIN");

    const sucursal = await findSucursalByCodigo(client, codigo);
    const impact = await getImpactBySucursalId(client, Number(sucursal.id));

    if (impact.total > 0 && !acknowledgeImpact) {
      throw createHttpError(
        409,
        "Esta sucursal tiene datos vinculados. Debes confirmar que entiendes la pérdida de datos antes de eliminar."
      );
    }

    await client.query(`DELETE FROM errores_detectados WHERE sucursal_id = $1`, [Number(sucursal.id)]);
    await client.query(`DELETE FROM muestras_camiones_cargas WHERE sucursal_id = $1`, [Number(sucursal.id)]);
    await client.query(`DELETE FROM preventa_objetivos WHERE sucursal_id = $1`, [Number(sucursal.id)]);
    await client.query(`DELETE FROM muestras_camiones WHERE sucursal_id = $1`, [Number(sucursal.id)]);
    await client.query(`DELETE FROM pickings WHERE sucursal_id = $1`, [Number(sucursal.id)]);
    await client.query(`DELETE FROM camiones WHERE sucursal_id = $1 OR origen_sucursal_id = $1`, [Number(sucursal.id)]);
    await client.query(`DELETE FROM usuarios WHERE sucursal_id = $1`, [Number(sucursal.id)]);
    await client.query(`DELETE FROM sucursales WHERE id = $1`, [Number(sucursal.id)]);

    await client.query("COMMIT");

    return sendJson(res, 200, {
      ok: true,
      message: "Sucursal eliminada correctamente",
      impact,
    });
  } catch (error) {
    logApiError({ req, context, area: "admin.sucursales.delete", error });
    await client.query("ROLLBACK").catch(() => {});
    return sendJson(res, Number(error?.statusCode) || 500, {
      ok: false,
      error: error.message || "No se pudo eliminar sucursal",
    });
  } finally {
    client.release();
  }
}

module.exports = async function handler(req, res) {
  let context = null;
  const url = getUrl(req);
  const resource = cleanString(url.searchParams.get("resource")).toLowerCase();
  try {
    context = resolveRequestContext(req);
    if (resource === "pickings") {
      requirePickingsManager(context);
    } else {
      requireAdmin(context);
    }
  } catch (error) {
    return sendJson(res, Number(error?.statusCode) || 401, {
      ok: false,
      error: error.message || "No autorizado",
    });
  }

  if (resource === "pickings") {
    if (req.method === "GET") {
      return handleGet(context, res, req);
    }
    if (req.method === "POST") {
      return handlePickingsPost(context, req, res);
    }
    if (req.method === "PATCH") {
      try {
        return await handlePickingsPatch(context, req, res);
      } catch (error) {
        return sendJson(res, Number(error?.statusCode) || 500, {
          ok: false,
          error: error.message || "No se pudo actualizar picking",
        });
      }
    }
    if (req.method === "DELETE") {
      try {
        return await handlePickingsDelete(context, req, res);
      } catch (error) {
        return sendJson(res, Number(error?.statusCode) || 500, {
          ok: false,
          error: error.message || "No se pudo eliminar picking",
        });
      }
    }
    return methodNotAllowed(res, ["GET", "POST", "PATCH", "DELETE"]);
  }

  if (req.method === "GET") {
    return handleGet(context, res, req);
  }
  if (req.method === "POST") {
    return handlePost(context, req, res);
  }
  if (req.method === "PATCH") {
    return handlePatch(context, req, res);
  }
  if (req.method === "DELETE") {
    try {
      return await handleDelete(context, req, res);
    } catch (error) {
      return sendJson(res, Number(error?.statusCode) || 500, {
        ok: false,
        error: error.message || "No se pudo eliminar sucursal",
      });
    }
  }

  return methodNotAllowed(res, ["GET", "POST", "PATCH", "DELETE"]);
};
