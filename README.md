# Sistema de Muestras

Sistema web para registrar, supervisar y analizar muestras de camiones en una operación logística real.

Este proyecto tiene un valor especial dentro de mi portafolio porque no es una demo: es una herramienta usada diariamente por usuarios reales, incluida mi propia operación diaria, y es mantenida activamente por mí.

## Estado del proyecto

- Herramienta en uso diario.
- Utilizada por usuarios reales en operación.
- Usada también por mí como parte del trabajo diario.
- Mantenida y mejorada continuamente por mí.
- Desplegada como aplicación web privada.
- Repositorio público preparado para portafolio y revisión open source.
- La versión pública omite marcas, catálogos reales, credenciales y datos históricos de operación.

## Problema

El proceso de control de muestras de camiones puede volverse difícil de seguir cuando depende de planillas, formularios separados, registros manuales o información enviada después del turno.

Los principales problemas eran:

- registrar muestras y errores de forma rápida durante la operación;
- evitar doble digitación o registros tardíos;
- mantener trazabilidad por usuario, sucursal, camión, turno y fecha;
- consultar indicadores diarios y mensuales sin armar reportes manuales;
- administrar usuarios y permisos;
- dar visibilidad a supervisión y jefatura sin depender de archivos sueltos.

## Solución

El sistema centraliza el ingreso de muestras, la administración de usuarios, el seguimiento de camiones, los reportes operacionales y los dashboards de supervisión.

La aplicación está diseñada con dos usos principales:

- **Tablet en terreno**: ingreso rápido de muestras y errores durante el turno.
- **PC al cierre o revisión**: dashboard diario, reportes, análisis y envío de información.

## Funcionalidades principales

### Ingreso de muestras

Permite registrar muestras de camiones con fecha de preventa, turno, camión, cargas, tickets y responsable.

### Registro de errores

Permite asociar errores detectados a una muestra, producto, tipo de error, cantidad, valor y responsable relacionado.

### Dashboard diario y mensual

Muestra indicadores de operación como:

- camiones programados;
- camiones controlados;
- porcentaje de revisión;
- tickets preventa;
- tickets controlados;
- porcentaje de tickets controlados;
- cantidad de errores;
- valor de errores detectados;
- actividad por turno;
- actividad por hora;
- rankings y comparativos por período.

### Supervisión

Entrega una vista de seguimiento para revisar actividad, productividad, muestras completas, hallazgos y desempeño del equipo.

### Usuarios y permisos

Incluye administración de usuarios, roles, sucursales, estado de acceso y cambio de contraseñas.

Roles contemplados:

- expedición;
- supervisor / encargado;
- jefe;
- admin.

### Reportes e indicadores

Permite revisar información histórica por mes o rango, con secciones para revisiones, errores y expedicionarios.

## Impacto operacional

El valor de este proyecto está en que vive dentro del flujo real de trabajo.

Impactos principales:

- reduce dependencia de planillas y reportes armados manualmente;
- permite consultar indicadores sin reconstruir datos desde cero;
- mejora trazabilidad de quién registró qué y cuándo;
- facilita revisar productividad, errores y cobertura de control;
- ayuda a detectar problemas operacionales con datos más ordenados;
- concentra información que antes podía estar dispersa.

## Mi rol

Soy el creador y mantenedor principal del sistema.

Mi participación incluye:

- identificar el problema operacional;
- definir el modelo de datos;
- construir formularios, dashboards, reportes y administración;
- ajustar el flujo según uso real;
- mantener el sistema activo;
- corregir problemas detectados en operación;
- mejorar la herramienta a medida que aparecen nuevas necesidades.

Además de construirlo, también lo uso en mi propio trabajo diario. Eso me permite detectar fricciones reales, priorizar mejoras y validar si una solución realmente ayuda en terreno.

## Arquitectura general

```mermaid
flowchart TD
    Usuario["Usuario operativo"] --> Web["Aplicación web"]
    Supervisor["Supervisor / jefe"] --> Web
    Web --> API["API Node.js"]
    API --> DB["PostgreSQL"]
    DB --> Dashboards["Dashboards y reportes"]
    Admin["Admin"] --> Usuarios["Gestión de usuarios y roles"]
    Usuarios --> API
```

## Stack

- JavaScript
- HTML / CSS
- Node.js
- PostgreSQL
- Vercel
- SQL migrations
- Scripts de smoke test

## Uso como proyecto open source

El repositorio está publicado como una versión limpia del sistema, sin datos sensibles ni material de terceros.

Incluye:

- código de la aplicación web;
- API en Node.js;
- esquema y migraciones SQL;
- documentación técnica y operacional;
- ejemplo de variables de entorno en `.env.example`;
- licencia MIT.

## Seguridad y privacidad

El sistema nace de una operación real, por eso la versión pública está preparada con cuidado.

Antes de publicar capturas, datos demo o una versión de prueba se deben anonimizar:

- nombres de usuarios;
- nombres de empresas o marcas;
- sucursales;
- camiones;
- productos;
- valores económicos;
- credenciales;
- variables `.env`;
- datos históricos de operación.

El repositorio público no debe incluir catálogos comerciales reales, logos de terceros, claves de acceso ni datos de uso histórico.

## Verificación

El proyecto incluye un smoke test para validar endpoints críticos después de un despliegue:

```bash
npm run smoke
```

La validación cubre login, sesión, usuarios, camiones, sucursales, muestras y dashboards.

El smoke test requiere variables de entorno y credenciales de un entorno demo o privado.

## Por qué este proyecto importa

Este proyecto demuestra mi forma de construir: partir de un problema real, crear una herramienta usable, ponerla en operación, mantenerla y mejorarla con aprendizaje diario.

Para mí, el valor no está solo en el código. Está en que la herramienta ayuda a personas reales a trabajar con más orden, mejor trazabilidad y menos dependencia de procesos manuales.
