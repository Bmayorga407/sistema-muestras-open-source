const { getPool } = require("../../api/_lib/db");
const { getUrl, methodNotAllowed, readJsonBody, sendJson } = require("../../api/_lib/http");
const { logApiError } = require("../../api/_lib/logger");
const {
  cleanString,
  createHttpError,
  normalizeRoleCode,
  resolveRequestContext,
  setDbContext,
} = require("../../api/_lib/security");
const { ensureUserAuthColumns, generateTemporaryPassword } = require("../../api/_lib/user-auth");

const MANAGEABLE_ROLES = ["expedicion", "jefe"];
const ROLE_LABELS = {
  expedicion: "Expedición",
  jefe: "Jefe sucursal",
  admin: "Admin",
};
const PRODUCT_IMPORT_FIELDS = ["codigo", "descripcion", "precio", "valor_x_caja", "unidad_venta", "familia"];

function getRoleLabel(role) {
  return ROLE_LABELS[normalizeRoleCode(role)] || cleanString(role);
}

function requireUsersManager(context) {
  const role = normalizeRoleCode(context?.role);
  const isManager = role === "admin" || role === "jefe";
  if (!isManager || !Number.isInteger(Number(context?.userId)) || Number(context?.userId) <= 0) {
    throw createHttpError(403, "Solo admin o jefe sucursal pueden gestionar usuarios");
  }
}

function managerCanManageRole(context, targetRole) {
  const role = normalizeRoleCode(context?.role);
  if (role === "admin") {
    return MANAGEABLE_ROLES.includes(targetRole);
  }
  if (role === "jefe") {
    return targetRole === "expedicion";
  }
  return false;
}

function normalizeUsername(value) {
  return cleanString(value).toLowerCase();
}

function normalizeBoolean(value) {
  if (typeof value === "boolean") {
    return value;
  }
  const raw = cleanString(value).toLowerCase();
  if (raw === "true" || raw === "1" || raw === "si" || raw === "sí") {
    return true;
  }
  if (raw === "false" || raw === "0" || raw === "no") {
    return false;
  }
  return null;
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

function normalizeMoney(value, fieldLabel) {
  const original = cleanString(value);
  const direct = Number(original);
  if (original && Number.isFinite(direct) && direct >= 0) {
    return Number(direct.toFixed(2));
  }
  const raw = original.replace(/\./g, "").replace(",", ".");
  if (!raw) {
    return 0;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw createHttpError(400, `${fieldLabel} inválido`);
  }
  return Number(parsed.toFixed(2));
}

function normalizeProductRow(row, index) {
  const line = index + 1;
  const codigo = normalizeProductCode(row?.codigo);
  if (!codigo) {
    throw createHttpError(400, `Falta el código en la fila ${line}`);
  }
  const descripcion = cleanString(row?.descripcion);
  if (!descripcion) {
    throw createHttpError(400, `Falta la descripción en la fila ${line}`);
  }
  const precio = normalizeMoney(row?.precio, `Precio en fila ${line}`);
  const valorCaja = normalizeMoney(row?.valor_x_caja, `Valor por caja en fila ${line}`);
  const hasUnidadVenta = row?.__hasUnidadVenta === false
    ? false
    : Object.prototype.hasOwnProperty.call(row || {}, "unidad_venta")
      || Object.prototype.hasOwnProperty.call(row || {}, "unidadVenta");
  const hasFamilia = row?.__hasFamilia === false
    ? false
    : Object.prototype.hasOwnProperty.call(row || {}, "familia");
  const unidadVenta = hasUnidadVenta ? cleanString(row?.unidad_venta || row?.unidadVenta) : "";
  const familia = hasFamilia ? cleanString(row?.familia) : "";
  return {
    codigo,
    descripcion,
    precio,
    valorCaja,
    unidadVenta,
    familia,
    hasUnidadVenta,
    hasFamilia,
  };
}

async function ensureProductCatalogColumns(client) {
  await client.query(
    `ALTER TABLE productos
      ADD COLUMN IF NOT EXISTS unidad_venta VARCHAR(80) NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS familia VARCHAR(120) NOT NULL DEFAULT ''`
  );
}

async function listProductsPayload(client) {
  await ensureProductCatalogColumns(client);
  const summaryResult = await client.query(
    `SELECT
       COUNT(*)::INT AS total_productos,
       COUNT(*) FILTER (WHERE activo = TRUE)::INT AS activos,
       MAX(updated_at) AS actualizado
     FROM productos`
  );
  const productsResult = await client.query(
    `SELECT
       id,
       codigo,
       descripcion,
       precio,
       valor_x_caja,
       unidad_venta,
       familia,
       activo,
       created_at,
       updated_at
     FROM productos
     ORDER BY codigo`
  );

  return {
    ok: true,
    summary: {
      totalProductos: Number(summaryResult.rows[0]?.total_productos || 0),
      activos: Number(summaryResult.rows[0]?.activos || 0),
      updatedAt: summaryResult.rows[0]?.actualizado || null,
      fields: PRODUCT_IMPORT_FIELDS.slice(),
    },
    products: productsResult.rows.map((row) => ({
      id: Number(row.id),
      codigo: row.codigo,
      descripcion: row.descripcion || "",
      precio: Number(row.precio || 0),
      valorCaja: Number(row.valor_x_caja || 0),
      unidadVenta: row.unidad_venta || "",
      familia: row.familia || "",
      activo: row.activo === true,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })),
  };
}

async function importProducts(client, rows, mode) {
  if (!Array.isArray(rows) || !rows.length) {
    throw createHttpError(400, "Debes cargar al menos una fila");
  }

  const normalizedRows = rows.map((row, index) => normalizeProductRow(row, index));
  const seenCodes = new Set();
  normalizedRows.forEach((row) => {
    if (seenCodes.has(row.codigo)) {
      throw createHttpError(400, `El código ${row.codigo} está repetido en el archivo`);
    }
    seenCodes.add(row.codigo);
  });

  let inserted = 0;
  let updated = 0;
  await ensureProductCatalogColumns(client);

  for (const row of normalizedRows) {
    const existing = await client.query(
      `SELECT id
         FROM productos
        WHERE codigo = $1
        LIMIT 1`,
      [row.codigo]
    );

    if (existing.rows.length) {
      await client.query(
        `UPDATE productos
            SET descripcion = $2,
                precio = $3,
                valor_x_caja = $4,
                unidad_venta = CASE WHEN $7::BOOLEAN THEN $5 ELSE unidad_venta END,
                familia = CASE WHEN $8::BOOLEAN THEN $6 ELSE familia END,
                activo = TRUE,
                updated_at = CURRENT_TIMESTAMP
          WHERE codigo = $1`,
        [row.codigo, row.descripcion, row.precio, row.valorCaja, row.unidadVenta, row.familia, row.hasUnidadVenta, row.hasFamilia]
      );
      updated += 1;
      continue;
    }

    await client.query(
      `INSERT INTO productos (codigo, descripcion, precio, valor_x_caja, unidad_venta, familia, activo)
       VALUES ($1, $2, $3, $4, $5, $6, TRUE)`,
      [row.codigo, row.descripcion, row.precio, row.valorCaja, row.unidadVenta, row.familia]
    );
    inserted += 1;
  }

  return {
    ok: true,
    inserted,
    updated,
    total: normalizedRows.length,
    mode,
    message:
      mode === "prices"
        ? `Precios actualizados: ${updated} modificados y ${inserted} nuevos`
        : `Códigos cargados: ${inserted} nuevos y ${updated} actualizados`,
  };
}

function validateUsername(value) {
  const username = normalizeUsername(value);
  if (!username) {
    throw createHttpError(400, "El usuario es obligatorio");
  }
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
    throw createHttpError(400, "El usuario debe tener 3 a 40 caracteres: letras, números, punto, guion o guion bajo");
  }
  return username;
}

function validatePassword(value, { required = true } = {}) {
  const password = cleanString(value);
  if (!password) {
    if (required) {
      throw createHttpError(400, "La contraseña es obligatoria");
    }
    return "";
  }
  if (password.length < 8) {
    throw createHttpError(400, "La contraseña debe tener al menos 8 caracteres");
  }
  return password;
}

function validateCurrentPassword(value) {
  const password = cleanString(value);
  if (!password) {
    throw createHttpError(400, "Debes ingresar tu contraseña actual");
  }
  return password;
}

function validateNombre(value) {
  const nombre = cleanString(value);
  if (!nombre) {
    throw createHttpError(400, "El nombre es obligatorio");
  }
  if (nombre.length > 150) {
    throw createHttpError(400, "El nombre es demasiado largo");
  }
  return nombre;
}

function validateRole(value, context) {
  const role = normalizeRoleCode(value);
  if (!MANAGEABLE_ROLES.includes(role) || !managerCanManageRole(context, role)) {
    throw createHttpError(400, "Rol inválido para gestión");
  }
  return role;
}

function ensureUserScope(context, userSucursalCode) {
  if (context?.isAdmin) {
    return;
  }
  const contextSucursal = cleanString(context?.sucursalCode).toUpperCase();
  const targetSucursal = cleanString(userSucursalCode).toUpperCase();
  if (!contextSucursal || contextSucursal !== targetSucursal) {
    throw createHttpError(403, "Solo puedes gestionar usuarios de tu sucursal");
  }
}

async function syncRoleCatalog(client) {
  await client.query(
    `INSERT INTO roles (codigo, nombre, alcance_global)
     VALUES
       ('expedicion', 'Expedición', FALSE),
       ('jefe', 'Jefe sucursal', FALSE),
       ('admin', 'Administrador', TRUE)
     ON CONFLICT (codigo) DO UPDATE
       SET nombre = EXCLUDED.nombre,
           alcance_global = EXCLUDED.alcance_global`
  );
}

async function findSucursal(client, codigo) {
  const normalized = cleanString(codigo).toUpperCase();
  if (!normalized) {
    throw createHttpError(400, "Debes seleccionar una sucursal");
  }

  const result = await client.query(
    `SELECT id, codigo, nombre
       FROM sucursales
      WHERE codigo = $1
        AND activa = TRUE
      LIMIT 1`,
    [normalized]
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
  const ownSucursal = await findSucursal(client, context.sucursalCode);
  await setDbContext(client, context, Number(ownSucursal.id));
  return ownSucursal;
}

async function listPayload(client, context) {
  await ensureUserAuthColumns(client);
  const selfResult = await client.query(
    `SELECT id, nombre, username, rol_codigo, activo, must_change_password
       FROM usuarios
      WHERE id = $1
      LIMIT 1`,
    [context.userId]
  );

  const usersResult = context.isAdmin
    ? await client.query(
        `SELECT
           u.id,
           u.nombre,
           u.username,
           u.rol_codigo,
           u.activo,
           u.failed_login_attempts,
           u.locked_at,
           u.must_change_password,
           u.created_at,
           u.updated_at,
           s.codigo AS sucursal_codigo,
           s.nombre AS sucursal_nombre
         FROM usuarios u
         LEFT JOIN sucursales s ON s.id = u.sucursal_id
         WHERE u.rol_codigo <> 'admin'
         ORDER BY s.codigo, u.rol_codigo, u.nombre`
      )
    : await client.query(
        `SELECT
           u.id,
           u.nombre,
           u.username,
           u.rol_codigo,
           u.activo,
           u.failed_login_attempts,
           u.locked_at,
           u.must_change_password,
           u.created_at,
           u.updated_at,
           s.codigo AS sucursal_codigo,
           s.nombre AS sucursal_nombre
         FROM usuarios u
         JOIN sucursales s ON s.id = u.sucursal_id
         WHERE u.rol_codigo <> 'admin'
           AND s.codigo = $1
         ORDER BY s.codigo, u.rol_codigo, u.nombre`,
        [cleanString(context.sucursalCode).toUpperCase()]
      );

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
        [cleanString(context.sucursalCode).toUpperCase()]
      );

  return {
    ok: true,
    self: selfResult.rows[0]
      ? {
          id: Number(selfResult.rows[0].id),
          nombre: selfResult.rows[0].nombre,
          username: selfResult.rows[0].username,
          rol: normalizeRoleCode(selfResult.rows[0].rol_codigo),
          rolLabel: getRoleLabel(selfResult.rows[0].rol_codigo),
          activo: selfResult.rows[0].activo === true,
          mustChangePassword: selfResult.rows[0].must_change_password === true,
        }
      : null,
    roles: MANAGEABLE_ROLES.filter((role) => managerCanManageRole(context, role)).map((role) => ({
      codigo: role,
      nombre: getRoleLabel(role),
    })),
    sucursales: sucursalesResult.rows.map((row) => ({
      codigo: row.codigo,
      nombre: row.nombre,
    })),
    users: usersResult.rows.map((row) => ({
      id: Number(row.id),
      nombre: row.nombre,
      username: row.username,
      rol: normalizeRoleCode(row.rol_codigo),
      rolLabel: getRoleLabel(row.rol_codigo),
      activo: row.activo === true,
      failedLoginAttempts: Number(row.failed_login_attempts || 0),
      lockedAt: row.locked_at,
      mustChangePassword: row.must_change_password === true,
      sucursal: row.sucursal_codigo || "",
      sucursalNombre: row.sucursal_nombre || "",
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })),
  };
}

async function handleGet(req, res) {
  let context = null;
  try {
    context = resolveRequestContext(req);
    requireUsersManager(context);
  } catch (error) {
    return sendJson(res, Number(error?.statusCode) || 401, {
      ok: false,
      error: error.message || "No autorizado",
    });
  }

  const client = await getPool().connect();
  try {
    await setScopedDbContext(client, context);
    await syncRoleCatalog(client);
    const view = cleanString(getUrl(req).searchParams.get("view")).toLowerCase();
    if (view === "products-catalog") {
      return sendJson(res, 200, await listProductsPayload(client));
    }
    return sendJson(res, 200, await listPayload(client, context));
  } catch (error) {
    logApiError({ req, context, area: "auth.users.get", error });
    return sendJson(res, Number(error?.statusCode) || 500, {
      ok: false,
      error: error.message || "No se pudo cargar la administración de usuarios",
      detail: error.message,
    });
  } finally {
    client.release();
  }
}

async function handlePost(req, res) {
  let context = null;
  try {
    context = resolveRequestContext(req);
    requireUsersManager(context);
  } catch (error) {
    return sendJson(res, Number(error?.statusCode) || 401, {
      ok: false,
      error: error.message || "No autorizado",
    });
  }

  const body = await readJsonBody(req).catch(() => ({}));
  const nombre = validateNombre(body.nombre);
  const username = validateUsername(body.username);
  const password = validatePassword(body.password, { required: true });
  const rol = validateRole(body.rol, context);

  const client = await getPool().connect();
  try {
    await setScopedDbContext(client, context);
    await syncRoleCatalog(client);
    await ensureUserAuthColumns(client);
    const sucursal = await findSucursal(client, body.sucursal);
    ensureUserScope(context, sucursal.codigo);
    const puedeEditarMaestros = rol === "expedicion" || rol === "jefe";

    await client.query(
      `INSERT INTO usuarios (
         sucursal_id,
         nombre,
         rol_codigo,
         puede_editar_maestros,
         activo,
         username,
         password_hash,
         failed_login_attempts,
         locked_at,
         must_change_password
       )
       VALUES ($1, $2, $3, $4, TRUE, $5, crypt($6, gen_salt('bf')), 0, NULL, TRUE)`,
      [Number(sucursal.id), nombre, rol, puedeEditarMaestros, username, password]
    );

    return sendJson(res, 201, {
      ok: true,
      message: "Usuario creado correctamente",
    });
  } catch (error) {
    logApiError({ req, context, area: "auth.users.post", error });
    const duplicateUsername = error?.code === "23505";
    return sendJson(res, Number(error?.statusCode) || 500, {
      ok: false,
      error: duplicateUsername
        ? "Ese nombre de usuario ya existe"
        : error.message || "No se pudo crear el usuario",
      detail: error.message,
    });
  } finally {
    client.release();
  }
}

async function handlePatch(req, res) {
  let context = null;
  try {
    context = resolveRequestContext(req);
    requireUsersManager(context);
  } catch (error) {
    return sendJson(res, Number(error?.statusCode) || 401, {
      ok: false,
      error: error.message || "No autorizado",
    });
  }

  const body = await readJsonBody(req).catch(() => ({}));
  const action = cleanString(body.action).toLowerCase();
  const client = await getPool().connect();

  try {
    await setScopedDbContext(client, context);
    await syncRoleCatalog(client);
    await ensureUserAuthColumns(client);

    if (action === "update-self") {
      if (!context.isAdmin) {
        throw createHttpError(403, "Solo admin puede editar su acceso desde este módulo");
      }
      const nombre = validateNombre(body.nombre);
      const username = validateUsername(body.username);
      const currentPassword = validateCurrentPassword(body.currentPassword);
      const newPassword = validatePassword(body.newPassword, { required: false });

      const verify = await client.query(
        `SELECT id
           FROM usuarios
          WHERE id = $1
            AND password_hash = crypt($2, password_hash)
          LIMIT 1`,
        [context.userId, currentPassword]
      );

      if (!verify.rows.length) {
        throw createHttpError(401, "La contraseña actual no coincide");
      }

      await client.query(
        `UPDATE usuarios
            SET nombre = $2,
                username = $3,
                password_hash = CASE
                  WHEN $4 <> '' THEN crypt($4, gen_salt('bf'))
                  ELSE password_hash
                END,
                must_change_password = CASE
                  WHEN $4 <> '' THEN FALSE
                  ELSE must_change_password
                END,
                failed_login_attempts = CASE
                  WHEN $4 <> '' THEN 0
                  ELSE failed_login_attempts
                END,
                locked_at = CASE
                  WHEN $4 <> '' THEN NULL
                  ELSE locked_at
                END,
                updated_at = CURRENT_TIMESTAMP
          WHERE id = $1`,
        [context.userId, nombre, username, newPassword]
      );

      return sendJson(res, 200, {
        ok: true,
        message: "Tu acceso admin fue actualizado",
      });
    }

    if (action === "import-products-add" || action === "import-products-prices") {
      if (!context.isAdmin && normalizeRoleCode(context?.role) !== "jefe") {
        throw createHttpError(403, "No autorizado para gestionar productos");
      }
      const result = await importProducts(
        client,
        Array.isArray(body.rows) ? body.rows : [],
        action === "import-products-prices" ? "prices" : "new-codes"
      );
      return sendJson(res, 200, result);
    }

    const userId = Number(body.userId);
    if (!["update-user", "unlock-user", "generate-temporary-password"].includes(action)) {
      throw createHttpError(400, "Acción no soportada");
    }
    if (!Number.isInteger(userId) || userId <= 0) {
      throw createHttpError(400, "Usuario inválido");
    }

    const found = await client.query(
      `SELECT id, rol_codigo, nombre, sucursal_id
         FROM usuarios
        WHERE id = $1
        LIMIT 1`,
      [userId]
    );

    if (!found.rows.length) {
      throw createHttpError(404, "Usuario no encontrado");
    }

    const foundRole = normalizeRoleCode(found.rows[0].rol_codigo);
    if (foundRole === "admin") {
      throw createHttpError(403, "El admin solo se edita desde su propio acceso");
    }
    if (!managerCanManageRole(context, foundRole)) {
      throw createHttpError(403, "No puedes gestionar ese tipo de usuario");
    }
    if (!context.isAdmin) {
      const sucursalResult = await client.query(
        `SELECT codigo FROM sucursales WHERE id = $1 LIMIT 1`,
        [Number(found.rows[0].sucursal_id)]
      );
      if (!sucursalResult.rows.length) {
        throw createHttpError(404, "Sucursal del usuario no encontrada");
      }
      ensureUserScope(context, sucursalResult.rows[0].codigo);
    }

    if (action === "unlock-user") {
      await client.query(
        `UPDATE usuarios
            SET failed_login_attempts = 0,
                locked_at = NULL,
                updated_at = CURRENT_TIMESTAMP
          WHERE id = $1`,
        [userId]
      );

      return sendJson(res, 200, {
        ok: true,
        message: `Usuario desbloqueado: ${found.rows[0].nombre}`,
      });
    }

    if (action === "generate-temporary-password") {
      const temporaryPassword = generateTemporaryPassword(10);
      await client.query(
        `UPDATE usuarios
            SET password_hash = crypt($2, gen_salt('bf')),
                must_change_password = TRUE,
                failed_login_attempts = 0,
                locked_at = NULL,
                updated_at = CURRENT_TIMESTAMP
          WHERE id = $1`,
        [userId, temporaryPassword]
      );

      return sendJson(res, 200, {
        ok: true,
        message: `Clave temporal creada para ${found.rows[0].nombre}`,
        temporaryPassword,
      });
    }

    const nombre = validateNombre(body.nombre);
    const username = validateUsername(body.username);
    const rol = validateRole(body.rol, context);
    const sucursal = await findSucursal(client, body.sucursal);
    ensureUserScope(context, sucursal.codigo);
    const activo = normalizeBoolean(body.activo);
    if (activo === null) {
      throw createHttpError(400, "Estado activo inválido");
    }
    const newPassword = validatePassword(body.password, { required: false });
    const puedeEditarMaestros = rol === "expedicion" || rol === "jefe";

    await client.query(
      `UPDATE usuarios
          SET nombre = $2,
              username = $3,
              rol_codigo = $4,
              sucursal_id = $5,
              puede_editar_maestros = $6,
              activo = $7,
              password_hash = CASE
                WHEN $8 <> '' THEN crypt($8, gen_salt('bf'))
                ELSE password_hash
              END,
              must_change_password = CASE
                WHEN $8 <> '' THEN FALSE
                ELSE must_change_password
              END,
              failed_login_attempts = CASE
                WHEN $8 <> '' THEN 0
                ELSE failed_login_attempts
              END,
              locked_at = CASE
                WHEN $8 <> '' THEN NULL
                ELSE locked_at
              END,
              updated_at = CURRENT_TIMESTAMP
        WHERE id = $1`,
      [userId, nombre, username, rol, Number(sucursal.id), puedeEditarMaestros, activo, newPassword]
    );

    return sendJson(res, 200, {
      ok: true,
      message: "Usuario actualizado correctamente",
    });
  } catch (error) {
    logApiError({ req, context, area: "auth.users.patch", error });
    const duplicateUsername = error?.code === "23505";
    return sendJson(res, Number(error?.statusCode) || 500, {
      ok: false,
      error: duplicateUsername
        ? "Ese nombre de usuario ya existe"
        : error.message || "No se pudo actualizar el usuario",
      detail: error.message,
    });
  } finally {
    client.release();
  }
}

async function handleDelete(req, res) {
  let context = null;
  try {
    context = resolveRequestContext(req);
    requireUsersManager(context);
  } catch (error) {
    return sendJson(res, Number(error?.statusCode) || 401, {
      ok: false,
      error: error.message || "No autorizado",
    });
  }

  const body = await readJsonBody(req).catch(() => ({}));
  const userId = Number(body.userId);
  if (!Number.isInteger(userId) || userId <= 0) {
    return sendJson(res, 400, { ok: false, error: "Usuario inválido para eliminar" });
  }

  const client = await getPool().connect();
  try {
    await setScopedDbContext(client, context);
    await syncRoleCatalog(client);

    const found = await client.query(
      `SELECT id, username, rol_codigo, sucursal_id
         FROM usuarios
        WHERE id = $1
        LIMIT 1`,
      [userId]
    );

    if (!found.rows.length) {
      throw createHttpError(404, "Usuario no encontrado");
    }

    const foundRole = normalizeRoleCode(found.rows[0].rol_codigo);
    if (foundRole === "admin") {
      throw createHttpError(403, "No se puede eliminar el usuario admin desde esta pantalla");
    }
    if (!managerCanManageRole(context, foundRole)) {
      throw createHttpError(403, "No puedes eliminar ese tipo de usuario");
    }
    if (!context.isAdmin) {
      const sucursalResult = await client.query(
        `SELECT codigo FROM sucursales WHERE id = $1 LIMIT 1`,
        [Number(found.rows[0].sucursal_id)]
      );
      if (!sucursalResult.rows.length) {
        throw createHttpError(404, "Sucursal del usuario no encontrada");
      }
      ensureUserScope(context, sucursalResult.rows[0].codigo);
    }

    await client.query(`DELETE FROM usuarios WHERE id = $1`, [userId]);

    return sendJson(res, 200, {
      ok: true,
      message: `Usuario ${found.rows[0].username} eliminado correctamente`,
    });
  } catch (error) {
    logApiError({ req, context, area: "auth.users.delete", error });
    return sendJson(res, Number(error?.statusCode) || 500, {
      ok: false,
      error: error.message || "No se pudo eliminar el usuario",
      detail: error.message,
    });
  } finally {
    client.release();
  }
}

module.exports = async function usersHandler(req, res) {
  if (req.method === "GET") {
    return handleGet(req, res);
  }
  if (req.method === "POST") {
    return handlePost(req, res);
  }
  if (req.method === "PATCH") {
    return handlePatch(req, res);
  }
  if (req.method === "DELETE") {
    return handleDelete(req, res);
  }
  return methodNotAllowed(res, ["GET", "POST", "PATCH", "DELETE"]);
};
