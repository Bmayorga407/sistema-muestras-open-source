# Paso 3.5 · Login por usuarios y contexto multisucursal

## Objetivo
Evitar desalineación entre frontend y backend usando una sesión real por usuario.

## Qué se agregó
- `POST /api/auth/login`: valida usuario/clave y entrega token de sesión.
- `GET /api/auth/me`: valida token y devuelve sesión vigente.
- `GET /api/auth/users`: administración de usuarios solo para admin.
- `app/login.html`: pantalla de inicio con usuario + clave.
- `app/session.js`: almacenamiento de sesión en `localStorage`.
- `index` y `dashboard` ahora requieren sesión y permiten cierre de sesión.
- `app/users.html`: módulo admin-only para crear y ajustar usuarios operativos.

## SQL requerido en base de datos
Ejecutar una vez en el entorno configurado:

- script de carga inicial de sucursales y accesos del entorno privado

Este script:
- crea sucursales operativas
- agrega camiones demo o datos de prueba del entorno
- agrega columnas `username` + `password_hash` en `usuarios`
- crea usuarios demo por rol/sucursal

## Usuarios demo iniciales
La versión pública no incluye usuarios, contraseñas ni semillas reales.

## Modelo recomendado de producción
- Mantener **un solo admin**.
- Ese admin no se crea desde la web.
- Desde `/usuarios`, el admin puede:
  - crear expedicionarios
  - crear encargados
  - crear jefes
  - editar/desactivar usuarios
  - cambiar su propio usuario/clave

## Script de emergencia para asegurar el admin
Si necesitas dejar configurado el admin real directo en la base:

```bash
npm run set-admin -- --username admin.demo --password "TU-CLAVE-SEGURA" --name "Administrador Demo"
```

Este script:
- crea el admin si no existe
- o actualiza el único admin existente
- y evita tocar la base si detecta más de un admin

## Variables recomendadas en Vercel
- `DATABASE_URL` (ya configurada)
- `AUTH_SECRET` (nueva, obligatoria para producción)
