# Formulario 1 - Ingreso de muestras

## Objetivo

Registrar cada muestra o control realizado a un camión para alimentar:

- base de muestras
- dashboard diario
- dashboard mensual

En esta etapa el formulario debe estar pensado principalmente para uso en `tablet`.

## Nombre del módulo

`Ingreso de muestras`

## Usuario que lo usa

Principalmente:
- `expedicionario`

También pueden usarlo:
- `supervisor`
- `jefe`
- `admin`

Etapa actual:
- operación enfocada sólo en `CE00`

## Estructura propuesta del formulario

### 1. Sucursal
- Tipo: selección automática o bloqueada según usuario
- Regla:
  - si el usuario es de una sola sucursal, se completa automática
  - si es `admin`, puede elegir cualquier sucursal
  - en esta etapa inicial quedará cargada sólo `CE00`

### 2. Fecha de preventa
- Tipo: fecha
- Obligatorio: sí
- Regla:
  - por defecto mostrar fecha actual
  - permitir edición según permisos

### 3. Turno
- Tipo: selección única
- Opciones iniciales:
  - `Tarde`
  - `Noche`
- Obligatorio: sí

### 4. Número de camión
- Tipo: selección desde base de camiones de la sucursal
- Obligatorio: sí
- Regla:
  - mostrar sólo camiones activos de la sucursal elegida
  - no dejar texto libre en la versión final

### 5. Cargas controladas
- Tipo: bloque repetible
- Obligatorio: al menos una carga
- Regla:
  - una misma muestra puede tener una o varias cargas
  - cada carga debe guardar su identificador y sus tickets

Campos por cada carga:
- `Carga controlada`
- `Tickets de la carga`

### 6. Tipo de muestra
- Tipo: selección única
- Opciones:
  - `Total`
  - `Parcial`
- Obligatorio: sí

### 7. ¿Se detectaron errores?
- Tipo: selección única
- Opciones:
  - `SI`
  - `NO`
- Obligatorio: sí

## Datos que debe guardar el sistema

Además de los campos visibles, el sistema debe guardar:

- `id` de la muestra
- `sucursal_id`
- `camion_id`
- `usuario_id` que registra
- `created_at`
- `updated_at`
- estado del registro

Y además debe guardar el detalle de cargas asociadas a la muestra.

## Reglas clave del formulario

### Regla 1
La sucursal nunca debe quedar ambigua.

### Regla 2
El camión debe venir desde la base de camiones de esa sucursal.

### Regla 3
Si después se detectan errores, esos errores deben vincularse a esta muestra.

### Regla 4
No borrar registros históricos; si algo cambia, se edita con trazabilidad.

### Regla 5
Una muestra puede tener múltiples cargas, sin duplicar la muestra principal del camión.

## Primera versión recomendada

Para avanzar rápido, la primera versión debería:

- replicar exactamente los campos actuales
- agregar sucursal
- agregar usuario que registra de manera interna
- reemplazar el campo manual de camión por selección desde base local
- priorizar una experiencia rápida y táctil para tablet

## Qué alimenta del dashboard

Este formulario alimenta directamente:

- camiones controlados
- porcentaje de camiones revisados
- camiones controlados por turno
- tickets preventa
- tipo de muestra
- base para vincular camiones con errores
- total de cargas por muestra

## Decisión recomendada

El formulario de muestras debe existir antes que el formulario de errores, porque será el registro padre de la operación.
