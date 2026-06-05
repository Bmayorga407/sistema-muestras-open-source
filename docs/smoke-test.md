# Smoke Test 1.0

Validación rápida post-deploy para confirmar login, administración y dashboard.

## Requisitos

- Usuario admin operativo.
- URL de producción o preview desplegada.

## Ejecutar

```bash
SMOKE_BASE_URL="https://muestras-de-camiones.vercel.app" \
SMOKE_ADMIN_USER="admin.demo" \
SMOKE_ADMIN_PASS="replace-with-demo-password" \
npm run smoke
```

## Qué valida

- `POST /api/auth/login`
- `GET /api/auth/me`
- `GET /api/auth/users`
- `GET /api/admin/camiones`
- `GET /api/admin/sucursales`
- `GET /api/camiones`
- `GET /api/samples`
- `GET /api/dashboard/daily`
- `GET /api/dashboard/monthly`
- `GET /api/dashboard/preventa-target`

Si falla, el comando termina con código de error y muestra el endpoint que falló.
