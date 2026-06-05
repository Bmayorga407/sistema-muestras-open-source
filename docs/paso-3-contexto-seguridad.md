# Paso 3: Contexto de seguridad por rol y sucursal

Objetivo: aislar datos por sucursal de forma consistente en frontend, API y PostgreSQL.

## Qué quedó implementado

- Frontend envía en cada request:
  - `x-app-role`
  - `x-app-sucursal`
- API valida alcance:
  - `expedicionario/supervisor/jefe` sólo pueden operar su sucursal.
  - `admin` puede consultar todas o filtrar por una sucursal.
- API fija contexto SQL por request:
  - `SET LOCAL app.role`
  - `SET LOCAL app.sucursal_id`
- PostgreSQL aplica RLS + `FORCE ROW LEVEL SECURITY` en tablas operativas.

## Variables recomendadas en Vercel

Opcionales para endurecer el entorno:

- `APP_ROLE`
- `APP_SUCURSAL`

Si existen, el backend las prioriza sobre headers del cliente.

## Migración para base ya creada

Si tu proyecto ya tenía tablas creadas antes de este paso, ejecuta en Neon:

```sql
ALTER TABLE usuarios FORCE ROW LEVEL SECURITY;
ALTER TABLE camiones FORCE ROW LEVEL SECURITY;
ALTER TABLE pickings FORCE ROW LEVEL SECURITY;
ALTER TABLE muestras_camiones FORCE ROW LEVEL SECURITY;
ALTER TABLE muestras_camiones_cargas FORCE ROW LEVEL SECURITY;
ALTER TABLE errores_detectados FORCE ROW LEVEL SECURITY;
```

## Verificación rápida

1. `GET /api/health` debe responder `ok: true`.
2. Con sesión no-admin en `CE00`, listar/editar sólo devuelve registros de `CE00`.
3. Si una request no-admin intenta enviar `sucursal=CE10`, API responde `403`.
