# Catálogo maestro de productos

## Objetivo

Esta base será única para todas las sucursales.

Todas las sedes compartirán:
- `codigo`
- `descripcion`
- `precio`
- `valor_x_caja`
- `unidad_venta`
- `familia`

## Origen de datos

Fuente usada:
- catálogo maestro del entorno privado

Columnas detectadas:
- `Codigo`
- `Descripcion`
- `Precio`
- `Valor x caja`

Columnas adicionales de análisis:
- `Unidad venta`
- `Familia`

## Resultado cargado

La versión pública no incluye el catálogo comercial real ni archivos de carga con precios o valores operacionales.

## Uso en el sistema

Este catálogo permitirá que al ingresar un error:

1. se escriba o seleccione el `codigo`
2. el sistema busque su descripción
3. el sistema obtenga el `valor_x_caja`
4. el sistema calcule automáticamente el valor del error
5. el sistema pueda clasificar por `familia` y conservar `unidad_venta` como dato operativo

## Decisión de diseño

El catálogo `productos` no depende de `sucursal_id`, porque los mismos códigos aplican a nivel nacional.

## Regla de negocio confirmada

Los errores se registran por `caja`.

Por eso:
- el valor que debe usar el sistema para calcular errores es `valor_x_caja`
- no se debe usar `precio` para valorizar el error
- `precio` puede mantenerse sólo como dato de referencia, si sigue siendo útil
- cuando se informan unidades sueltas, `unidad_venta` define cuántas unidades equivalen a una caja completa

## Próximo uso recomendado

En el formulario de errores nuevo:
- no pedir el valor manualmente
- buscar el producto por `codigo`
- mostrar la `descripcion`
- calcular automáticamente el valor total
