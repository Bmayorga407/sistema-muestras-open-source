# Paso 1: API + PostgreSQL

Este paso conecta el formulario con base de datos real para reemplazar `localStorage` cuando hay backend disponible.

## Qué quedó implementado

- API `GET /api/health` para validar si hay conexión real a PostgreSQL.
- API `GET /api/samples?sucursal=CE00` para leer muestras por sucursal.
- API `POST /api/samples` para crear/editar muestra con cargas y errores.
- API `DELETE /api/samples` para eliminar una muestra por `id + sucursal`.
- Frontend con fallback automático:
  - si la API responde OK, usa PostgreSQL;
  - si no, sigue operando en modo local.

## Variables necesarias

- `DATABASE_URL`: cadena de conexión PostgreSQL.
- opcional: `PGSSLMODE=disable` para desarrollo local sin SSL.

## Contrato de payload (POST)

```json
{
  "record": {
    "id": "M-0001",
    "sucursal": "CE00",
    "fechaPreventa": "2026-04-03",
    "turno": "Tarde",
    "camion": "936",
    "loads": [
      { "numeroCarga": "145", "ticketsCarga": "5", "checkedTickets": [1,2,3,4,5] }
    ],
    "tipoMuestra": "Total",
    "detectoErrores": "SI",
    "errores": []
  }
}
```

## Nota de operación

- El frontend ya incluye bloqueo de doble envío.
- En BD queda además soporte por `idempotency_key`.
- El aislamiento multisucursal se refuerza vía `sucursal_id` + RLS en el esquema.
