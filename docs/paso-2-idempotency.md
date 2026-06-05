# Paso 2: Guardado idempotente

Objetivo: evitar duplicados por doble toque, mala señal o reintento de red.

## Qué quedó implementado

- Frontend genera una `idempotencyKey` UUID por muestra en curso.
- La misma clave se reutiliza hasta que el guardado se confirma.
- Backend consulta primero por `(sucursal, idempotency_key)`:
  - si existe, devuelve el registro ya creado;
  - si no existe, crea el registro.
- Si hay carrera simultánea y choca el `UNIQUE`, el backend recupera el registro existente y lo retorna igual.

## Resultado esperado

Si la tablet envía 2 veces la misma muestra (mismo intento), solo queda 1 fila guardada.
