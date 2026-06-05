# Diseño ajustado con los formularios reales

## Qué cambió respecto al primer borrador

Con los formularios reales vimos que faltaban piezas importantes:

- catálogo de productos por `Codigo`
- cálculo automático de `valor_error`
- vínculo formal entre `muestra` y `error`
- campo `Sucursal` en todos los ingresos

## Propuesta funcional

### Módulo A: ingreso de muestras
Formulario nuevo:
- sucursal
- fecha de preventa
- turno
- número de camión
- carga controlada
- tickets de la carga
- tipo de muestra
- se detectaron errores
- usuario que registra
- observación

Resultado:
- crea una fila en `muestras_camiones`
- genera un identificador único de muestra

### Módulo B: ingreso de errores
Formulario nuevo:
- sucursal
- muestra asociada
- código de producto
- cantidad
- camión
- carga
- número de ticket
- tipo de error
- picking
- usuario que registra
- observación

Resultado:
- busca el producto por código
- trae el valor unitario
- calcula el valor total del error
- guarda el error ligado a la muestra

## Catálogos mínimos

1. `Sucursales`
2. `Camiones`
3. `Usuarios`
4. `Tipos de error`
5. `Productos`
6. `Pickings`

## Riesgo actual que conviene eliminar

Hoy la relación entre muestras y errores parece reconstruirse con fórmulas.
Eso funciona en una sola sucursal, pero cuando entren más de 10 sucursales:

- habrá camiones repetidos entre sedes
- habrá fechas repetidas
- habrá cargas repetidas
- se volverá fácil cruzar datos incorrectamente

La mejora estructural clave es usar IDs y relaciones directas.

## Recomendación de construcción por etapas

### Etapa 1
- Base de datos.
- Catálogo de productos.
- Catálogo de sucursales.
- Catálogo de camiones.

### Etapa 2
- Formulario de muestras.
- Guardado con historial.

### Etapa 3
- Formulario de errores con búsqueda por código.
- Cálculo automático del valor del error.

### Etapa 4
- Dashboard diario igual al actual.

### Etapa 5
- Dashboard mensual.
