ALTER TABLE camiones
  DROP CONSTRAINT IF EXISTS camiones_sucursal_id_numero_camion_key;

CREATE UNIQUE INDEX IF NOT EXISTS idx_camiones_destino_numero_tipo
  ON camiones(sucursal_id, numero_camion, tipo_camion);
