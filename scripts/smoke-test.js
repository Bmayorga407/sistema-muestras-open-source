#!/usr/bin/env node

function requiredEnv(name) {
  const value = String(process.env[name] || "").trim();
  if (!value) {
    throw new Error(`Falta variable de entorno: ${name}`);
  }
  return value;
}

function toIsoDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

async function requestJson(baseUrl, path, { method = "GET", token = "", body } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  let payload = {};
  try {
    payload = await response.json();
  } catch {
    payload = {};
  }

  if (!response.ok || payload?.ok === false) {
    throw new Error(`${method} ${path} -> ${response.status} ${payload?.error || "Error"}`);
  }

  return payload;
}

async function run() {
  const baseUrl = requiredEnv("SMOKE_BASE_URL").replace(/\/$/, "");
  const username = requiredEnv("SMOKE_ADMIN_USER");
  const password = requiredEnv("SMOKE_ADMIN_PASS");

  const login = await requestJson(baseUrl, "/api/auth/login", {
    method: "POST",
    body: { username, password },
  });
  const token = String(login?.token || "");
  if (!token) {
    throw new Error("Login sin token");
  }

  const me = await requestJson(baseUrl, "/api/auth/me", { token });
  if (!me?.session?.isAdmin) {
    throw new Error("El usuario smoke debe ser admin para cubrir endpoints críticos");
  }

  const users = await requestJson(baseUrl, "/api/auth/users", { token });
  const sucursal = String(users?.sucursales?.[0]?.codigo || "").trim();
  if (!sucursal) {
    throw new Error("No hay sucursales para ejecutar smoke test");
  }

  const now = new Date();
  const fecha = toIsoDate(now);
  const year = now.getFullYear();
  const month = now.getMonth() + 1;

  await requestJson(baseUrl, "/api/admin/camiones", { token });
  await requestJson(baseUrl, "/api/admin/sucursales", { token });
  await requestJson(baseUrl, `/api/camiones?sucursal=${encodeURIComponent(sucursal)}`, { token });
  await requestJson(baseUrl, `/api/samples?sucursal=${encodeURIComponent(sucursal)}&limit=5`, { token });
  await requestJson(baseUrl, `/api/dashboard/daily?sucursal=${encodeURIComponent(sucursal)}&fecha=${encodeURIComponent(fecha)}`, { token });
  await requestJson(baseUrl, `/api/dashboard/monthly?sucursal=${encodeURIComponent(sucursal)}&year=${year}&month=${month}`, { token });
  await requestJson(baseUrl, `/api/dashboard/preventa-target?sucursal=${encodeURIComponent(sucursal)}&fecha=${encodeURIComponent(fecha)}`, { token });
  await requestJson(baseUrl, `/api/reportes?sucursal=${encodeURIComponent(sucursal)}&startDate=${encodeURIComponent(fecha)}&endDate=${encodeURIComponent(fecha)}`, { token });

  console.log("Smoke test OK", JSON.stringify({ baseUrl, sucursal, fecha }));
}

run().catch((error) => {
  console.error("Smoke test FAILED:", error.message || error);
  process.exitCode = 1;
});
