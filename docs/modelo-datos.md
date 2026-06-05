# Modelo de datos inicial

## Entidades principales

### sucursales
Identifica cada sede nacional.

Campos base:
- id
- codigo
- nombre
- ciudad
- region
- activa
- created_at
- updated_at

### usuarios
Personas que ingresan controles, revisan o administran.

Campos base:
- id
- auth_uid
- sucursal_id
- nombre
- email
- rol_codigo
- puede_editar_maestros
- activo
- created_at
- updated_at

Roles iniciales:
- expedicionario
- supervisor
- jefe
- admin

### camiones
Maestro de camiones por sucursal.

Campos base:
- id
- sucursal_id
- numero_camion
- patente
- transportista
- activo
- created_at
- updated_at

Regla:
- el número de camión es único dentro de cada sucursal
- la base es editable sólo por usuarios autorizados

### productos
Catálogo maestro de códigos con su descripción y valor económico.

Campos base:
- id
- codigo
- descripcion
- precio
- valor_x_caja
- unidad_venta
- familia
- activo
- created_at
- updated_at

### muestras_camiones
Registro principal de control o muestra realizada.

Campos base:
- id
- sucursal_id
- muestra_codigo
- camion_id
- fecha_preventa
- turno
- tipo_muestra
- detecto_errores
- motivo_parcial
- idempotency_key
- created_by
- updated_by
- created_at
- updated_at

Observación:
- este registro será la entidad padre para enlazar errores detectados después

### muestras_camiones_cargas
Detalle de cargas asociadas a una misma muestra.

Campos base:
- id
- sucursal_id
- muestra_id
- orden
- numero_carga
- tickets_carga
- tickets_contados
- created_at
- updated_at

### errores_detectados
Detalle de errores encontrados durante la muestra.

Campos base:
- id
- sucursal_id
- muestra_id
- carga_id
- pallet_numero
- producto_id
- codigo_producto
- descripcion_producto
- valor_x_caja
- tipo_error_id
- cantidad_cajas
- cantidad_cajas_enteras
- cantidad_unidades_sueltas
- unidades_por_caja
- valor_error
- picking_id
- picking_nombre
- created_by
- created_at
- updated_at

### pickings
Maestro de responsables de picking por sucursal.

Campos base:
- id
- sucursal_id
- nombre
- activo
- created_at
- updated_at

### tipos_error
Catálogo central de errores.

Campos base:
- id
- codigo
- nombre
- descripcion
- activo
- created_at
- updated_at

## Relación lógica

- Una sucursal tiene muchos camiones.
- Una sucursal tiene muchos usuarios.
- Una sucursal tiene muchas muestras.
- Una muestra pertenece a un camión.
- Una muestra puede tener cero o muchos errores.
- Una muestra puede tener una o muchas cargas.
- Cada error pertenece a un tipo de error.
- Cada error puede vincularse a un producto por código.

## Métricas que salen desde este modelo

Con estas tablas se puede calcular:

- Camiones programados.
- Camiones controlados.
- Camiones con errores.
- Cantidad de errores.
- Porcentaje de camiones revisados.
- Porcentaje de error sobre camiones controlados.
- Tickets preventa.
- Tickets controlados.
- Porcentaje de tickets controlados.
- Valor total de errores.
- Camiones controlados por turno.
- Cantidad de cargas por camión.
- Top picking con más errores.
- Tipos de error detectado.
- Camiones con menos muestras.

## Reglas recomendadas

- Nunca mezclar registros sin `sucursal_id`.
- Nunca borrar datos históricos; usar estados activos/inactivos.
- Guardar timestamps en todos los movimientos.
- Mantener catálogos separados para evitar texto libre.
- Crear vistas para dashboards diario y mensual.
- Calcular `valor_error` desde `cantidad x valor_x_caja` del producto, dejando además el valor guardado para auditoría.
- El formulario de errores debe seleccionar una muestra existente en vez de depender sólo de fecha/camión/carga.
- Los maestros sensibles, como camiones, sólo pueden ser editados por usuarios con `puede_editar_maestros = true`.

## Seguridad multisucursal (listo para backend)

- Todas las tablas operativas tienen `sucursal_id` obligatorio.
- Se aplica **Row Level Security (RLS)** en:
  - `usuarios`
  - `camiones`
  - `pickings`
  - `muestras_camiones`
  - `muestras_camiones_cargas`
  - `errores_detectados`
- Contexto por sesión:
  - `SET app.role = 'expedicionario|supervisor|jefe|admin'`
  - `SET app.sucursal_id = '<id_sucursal>'` (excepto admin)
- `admin` tiene visibilidad transversal.
- `expedicionario/supervisor/jefe` sólo ven y operan su sucursal.

## Anti doble envío (listo para backend)

- `muestras_camiones.idempotency_key` evita duplicados accidentales.
- Restricción única: `UNIQUE (sucursal_id, idempotency_key)`.
- La app puede reenviar el mismo request seguro sin crear doble registro.
