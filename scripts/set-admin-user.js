#!/usr/bin/env node

const { Pool } = require("pg");

function cleanString(value) {
  return String(value || "").trim();
}

function parseArgs(argv) {
  const options = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith("--")) {
      continue;
    }
    const key = token.slice(2);
    const next = argv[index + 1];
    if (!next || next.startsWith("--")) {
      options[key] = "true";
      continue;
    }
    options[key] = next;
    index += 1;
  }
  return options;
}

function fail(message) {
  console.error(`\n[set-admin-user] ${message}\n`);
  process.exit(1);
}

function validateUsername(value) {
  const username = cleanString(value).toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
    fail("El usuario admin debe tener 3 a 40 caracteres: letras, números, punto, guion o guion bajo.");
  }
  return username;
}

function validatePassword(value) {
  const password = cleanString(value);
  if (password.length < 8) {
    fail("La contraseña admin debe tener al menos 8 caracteres.");
  }
  return password;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const connectionString = cleanString(process.env.DATABASE_URL);

  if (!connectionString) {
    fail("Falta DATABASE_URL. Puedes traerla con `vercel env pull .env.local` o exportarla antes de correr este script.");
  }

  const username = validateUsername(args.username);
  const password = validatePassword(args.password);
  const nombre = cleanString(args.name || args.nombre) || "Administrador Global";

  const disableSsl = cleanString(process.env.PGSSLMODE).toLowerCase() === "disable";
  const pool = new Pool({
    connectionString,
    ssl: disableSsl ? false : { rejectUnauthorized: false },
    max: 1,
  });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const duplicate = await client.query(
      `SELECT id, rol_codigo
         FROM usuarios
        WHERE LOWER(username) = $1
        LIMIT 1`,
      [username]
    );

    if (duplicate.rows.length && duplicate.rows[0].rol_codigo !== "admin") {
      fail(`El usuario '${username}' ya existe y no es admin. Elige otro usuario o corrígelo desde la web.`);
    }

    const admins = await client.query(
      `SELECT id
         FROM usuarios
        WHERE rol_codigo = 'admin'
        ORDER BY id`
    );

    if (admins.rows.length > 1) {
      fail("Hay más de un admin en la base. No haré cambios automáticos para no romper el control de accesos.");
    }

    if (admins.rows.length === 0) {
      await client.query(
        `INSERT INTO usuarios (
           sucursal_id,
           nombre,
           rol_codigo,
           puede_editar_maestros,
           activo,
           username,
           password_hash
         )
         VALUES (NULL, $1, 'admin', TRUE, TRUE, $2, crypt($3, gen_salt('bf')))`,
        [nombre, username, password]
      );
      await client.query("COMMIT");
      console.log(`[set-admin-user] Admin creado: ${username}`);
      return;
    }

    const adminId = Number(admins.rows[0].id);
    await client.query(
      `UPDATE usuarios
          SET nombre = $2,
              username = $3,
              password_hash = crypt($4, gen_salt('bf')),
              activo = TRUE,
              puede_editar_maestros = TRUE,
              updated_at = CURRENT_TIMESTAMP
        WHERE id = $1`,
      [adminId, nombre, username, password]
    );

    await client.query("COMMIT");
    console.log(`[set-admin-user] Admin actualizado: ${username}`);
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    fail(error.message || "No se pudo configurar el admin.");
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => fail(error.message || "No se pudo ejecutar el script."));
