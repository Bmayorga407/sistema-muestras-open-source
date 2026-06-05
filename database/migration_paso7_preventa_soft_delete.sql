ALTER TABLE preventa_beta_fuentes
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP;

CREATE INDEX IF NOT EXISTS idx_preventa_beta_fuentes_sucursal_fecha_activa
  ON preventa_beta_fuentes(sucursal_id, fecha_preventa, fuente)
  WHERE deleted_at IS NULL;
