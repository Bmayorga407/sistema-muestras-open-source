# Roadmap inicial - Plataforma de muestras de camiones

## Objetivo

Construir una plataforma propia para reemplazar la operación en Google Sheets y soportar múltiples sucursales, manteniendo separación de datos, historial mínimo de 12 meses y dashboards diarios/mensuales.

## Módulos definidos

1. Ingreso de muestras de camiones.
2. Ingreso de errores detectados.
3. Base de datos de muestras.
4. Base de datos de errores.
5. Dashboard diario.
6. Dashboard mensual.
7. Base de datos maestra de camiones por sucursal.

## Propuesta de solución

### Backend
- API centralizada.
- Base de datos relacional.
- Registros auditables con fecha de creación, modificación y usuario.
- Separación por sucursal mediante claves foráneas y filtros obligatorios.

### Frontend
- Aplicación web con login.
- Formularios propios para reemplazar Google Forms.
- Panel con filtros por sucursal, fecha, turno y responsable.

### Datos
- Historial mínimo de 1 año.
- Posibilidad de crecer a más sucursales sin rediseñar tablas.
- Catálogos controlados para errores, turnos, sucursales y estados.

## Fases sugeridas

### Fase 1
- Definir modelo de datos.
- Crear base de datos.
- Crear catálogo de sucursales, usuarios y camiones.

### Fase 2
- Crear formulario de ingreso de muestras.
- Crear formulario de ingreso de errores detectados.
- Guardar trazabilidad completa.

### Fase 3
- Replicar dashboard diario actual de forma literal.
- Agregar filtros por sucursal y fecha.

### Fase 4
- Construir dashboard mensual.
- Agregar comparativos entre sucursales.

## Decisiones base recomendadas

- Una sola base de datos para todas las sucursales.
- Cada registro pertenece explícitamente a una sucursal.
- Cada camión puede existir en una o más sucursales según regla de negocio.
- Los errores se guardan ligados a una muestra o control específico.
- No calcular métricas manualmente: se calculan desde consultas y vistas.

## Primer entregable realista

Antes de construir pantallas, conviene cerrar estas 3 piezas:

1. Estructura de tablas.
2. Definición exacta de cada campo del formulario.
3. Lista de indicadores del dashboard diario y mensual.

Con eso ya podemos pasar a construir el módulo 1 sin improvisar.
