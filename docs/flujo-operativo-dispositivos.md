# Flujo operativo por dispositivo

## Objetivo

Separar claramente el uso operativo según dispositivo:

- `Tablet`: ingreso inmediato de muestras y errores en terreno
- `PC`: revisión de dashboard y envío de correo diario

## Flujo definido

### Durante el turno
Dispositivo:
- `Tablet`

Usuario principal:
- `Expedicionario CE00`

Acción:
- revisar camión
- registrar muestra inmediatamente
- registrar errores inmediatamente cuando corresponda

Beneficio:
- evita volver a un PC para digitar después
- reduce retrasos y omisiones
- deja el dashboard alimentado en tiempo real

### Al cierre del turno
Dispositivo:
- `PC`

Usuario principal:
- `Expedicionario CE00`

Acción:
- abrir dashboard diario
- revisar datos ingresados en el turno
- tomar captura o exportar visual del dashboard
- enviar correo informativo a supervisión

## Implicancias de diseño

### Para formularios de ingreso
- diseño pensado primero para tablet
- botones grandes
- campos simples
- poco texto
- flujo rápido de una sola columna cuando sea necesario

### Para dashboard
- pensado principalmente para PC
- mayor densidad de información
- gráficos visibles en una sola vista
- fácil de capturar o exportar

## Decisión de producto

El módulo de ingreso de muestras y errores será:
- `tablet-first`

El módulo de dashboard será:
- `desktop-first`
