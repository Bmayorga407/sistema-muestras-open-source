# Levantamiento de formularios actuales

## Formulario 1: Muestras de camiones

Título detectado:
- `Muestras de camiones.`

Campos actuales:

1. `Fecha de preventa.`
   - Tipo: fecha
   - Obligatorio: sí

2. `Turno.`
   - Tipo: selección única
   - Opciones:
     - `Tarde`
     - `Noche`
   - Obligatorio: sí

3. `Numero de camión.`
   - Tipo: texto / número corto
   - Ayuda: `Ejemplo: 90`
   - Obligatorio: sí

4. `Carga controlada.`
   - Tipo: texto / número corto
   - Obligatorio: sí

5. `Tickets de la carga.`
   - Tipo: texto / número corto
   - Ayuda: `Tickets totales de la carga.`
   - Obligatorio: sí

6. `Tipo de muestra.`
   - Tipo: selección única
   - Opciones:
     - `Total`
     - `Parcial`
   - Obligatorio: sí

7. `¿Se detectaron errores?`
   - Tipo: selección desplegable
   - Opciones:
     - `SI`
     - `NO`
   - Obligatorio: sí

## Formulario 2: Errores durante el control

Título detectado:
- `Errores durante el control.`

Campos actuales:

1. `Fecha de preventa.`
   - Tipo: fecha
   - Obligatorio: sí

2. `Codigo.`
   - Tipo: texto / número corto
   - Obligatorio: sí

3. `Cantidad.`
   - Tipo: texto / número corto
   - Obligatorio: sí

4. `Camión.`
   - Tipo: texto / número corto
   - Ayuda: `Ejemplo: 90`
   - Obligatorio: sí

5. `Carga.`
   - Tipo: texto / número corto
   - Obligatorio: sí

6. `Numero de ticket`
   - Tipo: texto / número corto
   - Obligatorio: sí

7. `Tipo de error`
   - Tipo: selección única
   - Opciones:
     - `Sobrante`
     - `Faltante`
     - `Ticket sin certificar`
   - Obligatorio: sí

8. `Picking.`
   - Tipo: lista desplegable
   - Obligatorio: sí
   - Hoy contiene un catálogo largo de colaboradores.

## Hallazgos importantes

- Hoy los dos formularios se relacionan por contexto operativo, no por una llave técnica explícita.
- El formulario de errores no apunta directamente a un registro único de muestra.
- El valor del error no se ingresa manualmente en el formulario.
- El `Codigo.` del error parece buscarse en una tabla maestra de productos para obtener valor económico.
- La sucursal no aparece en los formularios actuales, porque hoy el proceso es sólo para Concepción.

## Estructura detectada en la planilla

Archivo:
- `Muestras de camiones`

Hojas detectadas:
- `Resumen diario`
- `Cambiar fecha`
- `Respuestas de formulario 2`
- `Respuestas de formulario 1`
- `Maestra`
- `Base de camiones` (oculta)

Campos y conceptos detectados en la planilla:
- `Codigo`
- `Precio`
- `Valor x caja`
- `Descripcion`
- `Valor del error`
- `Control unico`
- `Error numerico`

Conclusión operativa:
- La hoja `Maestra` está funcionando como catálogo de productos.
- La hoja `Base de camiones` parece ser el maestro de camiones.
- El `Resumen diario` ya consolida los KPI y gráficos del informe.
- Las hojas de respuestas son la base cruda desde donde hoy nacen todos los cálculos.

## Implicancias para el nuevo sistema

Para escalar a nivel nacional, el nuevo sistema debe agregar como mínimo:

1. `Sucursal`
2. `Usuario que registra`
3. `ID único de muestra`
4. `ID único de error`
5. `Catálogo de productos/códigos`
6. `Valor unitario` obtenido desde catálogo
7. `Historial de cambios`

## Cambio clave recomendado

En vez de mantener dos formularios totalmente desconectados, conviene que:

- primero se cree la `muestra`
- luego los `errores` se registren vinculados a esa muestra

Así evitamos cruces por fecha + camión + carga, que a escala nacional se vuelven frágiles.
