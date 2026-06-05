# Roles y permisos iniciales

## Alcance

Todos los usuarios pertenecen a una sucursal, excepto `admin`, que es transversal a todo el sistema.

## Etapa actual

En esta etapa inicial trabajaremos sólo con la sucursal:
- `CE00`

Roles operativos activos por ahora:
- `expedicionario`
- `encargado` (`supervisor` en código)
- `jefe`

Todos asociados a `CE00`.

## Roles definidos

### expedicionario
Responsable de registrar la operación diaria.

Permisos iniciales:
- ingresar muestras de camiones
- editar registros de muestras según reglas que definamos después
- cambiar la fecha visible del dashboard diario
- consultar datos de su propia sucursal
- no tiene acceso a endpoints de dashboard analítico

### encargado (`supervisor`)
Responsable de supervisión operativa local.

Permisos iniciales:
- todo lo del `expedicionario`
- editar base de camiones de su sucursal
- editar maestros locales que definamos después
- consultar más información operativa de su sucursal
- acceso a endpoints de dashboard diario/mensual de su sucursal

### jefe
Responsable de análisis y gestión de sucursal.

Permisos iniciales:
- todo lo del `encargado`
- acceso a análisis ampliados de su sucursal
- acceso a futuros módulos de gestión y seguimiento
- acceso a endpoints de dashboard diario/mensual de su sucursal

### admin
Administrador general del sistema.

Permisos iniciales:
- acceso total a todas las sucursales
- administración transversal de maestros
- acceso a configuración global
- visualización completa del sistema
- acceso a endpoints de dashboard de cualquier sucursal

## Regla de alcance

- `expedicionario`, `supervisor` y `jefe` sólo ven y operan su sucursal
- `admin` ve y administra todo

## Implementación técnica de alcance

- Frontend:
  - la sesión define `rol` y `sucursal` en `APP_DATA.sesionActual`
  - para roles no-admin, el selector de sucursal queda bloqueado
  - para admin, el selector de sucursal queda habilitado para cambiar contexto
- API:
  - cada request envía `x-app-role` y `x-app-sucursal`
  - backend valida alcance por rol antes de leer/escribir
  - roles no-admin no pueden operar otra sucursal (aunque cambien el payload)
  - backend fija contexto SQL por request:
    - `SET LOCAL app.role = '...'`
    - `SET LOCAL app.sucursal_id = '...'`
- Base de datos:
  - todas las tablas operativas usan `sucursal_id`
  - RLS filtra automáticamente por `app.sucursal_id` para roles no-admin
  - `admin` bypass con política global
  - `FORCE ROW LEVEL SECURITY` evita bypass por owner de tabla

## Configuración inicial recomendada

Primera etapa:
- crear usuarios sólo para `CE00`
- probar operación completa con `expedicionario`, `encargado` y `jefe`
- dejar otras sucursales para una etapa posterior

## Variables opcionales para endurecer entorno

Puedes fijar el contexto desde Vercel para no depender de headers del cliente:

- `APP_ROLE`: `expedicionario|supervisor|jefe|admin`
- `APP_SUCURSAL`: por ejemplo `CE00`

Regla recomendada:
- operación normal por sucursal: fijar `APP_ROLE` + `APP_SUCURSAL`
- sólo entorno admin controlado: usar `APP_ROLE=admin`
