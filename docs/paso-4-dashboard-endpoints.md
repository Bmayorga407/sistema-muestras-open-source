# Paso 4: Endpoints de lectura para dashboard

Este paso prepara la capa de datos para dashboard diario y mensual desde PostgreSQL.
Para bases ya creadas, ejecutar migración:
- `database/migration_paso4_preventa_objetivos.sql`

## Endpoints creados

- `GET /api/dashboard/daily?sucursal=CE00&fecha=2026-04-03`
- `GET /api/dashboard/monthly?sucursal=CE00&year=2026&month=4`
- `GET /api/dashboard/preventa-target?sucursal=CE00&fecha=2026-04-03`
- `POST /api/dashboard/preventa-target`

## Vista dashboard (PC)

- Nueva ruta visual: `/dashboard`
- Archivos:
  - `app/dashboard.html`
  - `app/dashboard.css`
  - `app/dashboard.js`
- Comportamiento:
  - bloqueada en tablet/móvil (`max-width: 1024px`)
  - disponible para roles `encargado` (`supervisor`), `jefe`, `admin`
  - `expedicionario` queda sólo con flujo de ingreso en tablet
  - botón para ingresar/editar `camiones programados` + `tickets preventa` por fecha
  - estado `Pendiente por ingresar` cuando falta programación del día
  - gráfico de turno en barras verticales

## Seguridad aplicada

- Solo roles `encargado` (`supervisor`), `jefe` y `admin` pueden consultar dashboard.
- Rol `expedicionario` recibe `403`.
- Para roles no-admin, la sucursal queda forzada al contexto de sesión.
- Contexto SQL por request:
  - `SET LOCAL app.role`
  - `SET LOCAL app.sucursal_id`

## Datos que devuelve `daily`

- Resumen:
  - camiones programados (manual por fecha)
  - `camionesProgramadosPendiente` si no existe programación
  - camiones controlados
  - camiones con errores
  - cantidad de errores
  - % camiones revisados
  - % error camiones controlados
  - tickets preventa (manual por fecha)
  - `ticketsPreventaPendiente` si no existe programación
  - tickets controlados
  - % tickets controlados
  - valor de errores
- Gráficos:
  - camiones por turno
  - tipos de error
  - top picking con más errores
  - camiones con menos muestras

## Datos que devuelve `monthly`

- Resumen:
  - mismos KPIs principales del diario
  - días con muestras en el mes
- Gráficos:
  - muestras por turno
  - tipos de error
  - top picking con más errores
  - camiones con menos muestras
  - muestras por día

## Prueba rápida en producción

1. Configura sesión de prueba con rol `encargado` o superior.
2. Prueba en navegador:
   - `https://muestras-de-camiones.vercel.app/api/dashboard/daily?sucursal=CE00&fecha=2026-04-03`
   - `https://muestras-de-camiones.vercel.app/api/dashboard/monthly?sucursal=CE00&year=2026&month=4`
