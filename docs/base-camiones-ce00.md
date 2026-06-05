# Base de camiones

## Origen

Fuente usada:
- catálogo operacional de camiones

Sucursal asociada:
- configurada por entorno

## Resultado inicial

La versión pública no incluye el catálogo real de camiones ni archivos de carga con datos operacionales.

## Cómo queda el diseño

La tabla `camiones` ya está preparada para crecer a otras sucursales:

- cada camión pertenece a una `sucursal`
- el número de camión no se mezcla entre sedes
- la combinación única es `sucursal_id + numero_camion`

## Permisos de edición

La base de camiones no queda fija.

Pero no todos deberían poder modificarla.

Regla recomendada:
- usuarios normales: pueden usar la base, pero no editarla
- supervisores autorizados: pueden agregar o desactivar camiones
- administradores: pueden editar cualquier maestro

Implementación inicial:
- campo `usuarios.puede_editar_maestros`

Con eso luego podemos controlar:
- crear camiones
- editar datos del camión
- desactivar camiones obsoletos

## Regla de operación recomendada

Para no perder trazabilidad:

- no eliminar camiones antiguos
- marcarlos como `activo = false` cuando ya no se usen
- registrar quién hizo el cambio
- registrar cuándo se hizo el cambio

## Próxima expansión

Cuando trabajemos otras sucursales, repetimos el mismo patrón:

1. crear sucursal
2. cargar catálogo de camiones de esa sede
3. administrar permisos de edición para esa sucursal
