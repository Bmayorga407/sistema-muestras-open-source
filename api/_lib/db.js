const { Pool } = require("pg");

let pool = null;

function getPool() {
  if (pool) {
    return pool;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Missing DATABASE_URL");
  }

  const disableSsl = process.env.PGSSLMODE === "disable";
  pool = new Pool({
    connectionString,
    ssl: disableSsl ? false : { rejectUnauthorized: false },
    max: 10,
    // Avoid hanging UI forever when the DB is unreachable (common in local dev).
    connectionTimeoutMillis: 8000,
    query_timeout: 15000,
    idleTimeoutMillis: 30000,
  });

  return pool;
}

module.exports = {
  getPool,
};
