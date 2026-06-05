# Primera iteración recomendada

## Objetivo de esta iteración

Construir la base correcta antes de diseñar dashboards complejos.

## Alcance

### 1. Catálogos base
- Sucursales.
- Usuarios.
- Camiones.
- Tipos de error.

### 2. Formulario de ingreso de muestras
Campos mínimos:
- sucursal
- fecha
- turno
- camión
- tickets preventa
- tickets controlados
- responsable
- observación

### 3. Formulario de errores detectados
Campos mínimos:
- sucursal
- muestra asociada
- tipo de error
- cantidad
- valor del error
- responsable de picking
- descripción

### 4. Dashboard diario inicial
Indicadores a replicar:
- camiones programados
- camiones controlados
- camiones con errores
- cantidad de errores
- porcentaje de camiones revisados
- porcentaje de error de camiones controlados
- tickets preventa
- tickets controlados
- porcentaje de tickets controlados
- valor total de errores
- camiones controlados por turno
- top picking con más errores
- tipos de error detectado
- camiones con menos muestras

## Qué todavía no haría

- Comparativos nacionales avanzados.
- Automatizaciones complejas.
- Roles muy detallados.
- Integraciones externas.

## Siguiente paso sugerido

El siguiente paso más sano es bajar el formulario actual a campos exactos y validar si cada dato realmente existe hoy en Google Forms / Google Sheets.

Con esa definición, ya podemos construir el primer módulo de ingreso sin rehacer nada después.
