-- Base para productividad por usuario desde go-live.
-- Fecha de corte operativa: 2026-04-06 (no modifica registros históricos).

ALTER TABLE muestras_camiones
  ADD COLUMN IF NOT EXISTS created_by_username VARCHAR(80),
  ADD COLUMN IF NOT EXISTS updated_by_username VARCHAR(80);

CREATE INDEX IF NOT EXISTS idx_muestras_created_by_fecha
  ON muestras_camiones(created_by, created_at);
