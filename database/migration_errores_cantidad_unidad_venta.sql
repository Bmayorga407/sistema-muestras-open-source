ALTER TABLE errores_detectados
  ALTER COLUMN cantidad_cajas TYPE NUMERIC(12,3) USING cantidad_cajas::NUMERIC,
  DROP CONSTRAINT IF EXISTS errores_detectados_cantidad_cajas_check,
  ADD CONSTRAINT errores_detectados_cantidad_cajas_check CHECK (cantidad_cajas > 0),
  ADD COLUMN IF NOT EXISTS cantidad_cajas_enteras INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cantidad_unidades_sueltas INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS unidades_por_caja INTEGER NOT NULL DEFAULT 0;

UPDATE errores_detectados
   SET cantidad_cajas_enteras = FLOOR(cantidad_cajas)::INTEGER
 WHERE cantidad_cajas_enteras = 0
   AND cantidad_cajas >= 1;

