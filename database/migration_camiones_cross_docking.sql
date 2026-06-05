-- Agrega soporte de camiones CrossDocking amarrados a sucursal destino.

ALTER TABLE camiones
  ADD COLUMN IF NOT EXISTS tipo_camion VARCHAR(20) NOT NULL DEFAULT 'normal';

ALTER TABLE camiones
  ADD COLUMN IF NOT EXISTS origen_sucursal_id BIGINT REFERENCES sucursales(id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'camiones_tipo_camion_chk'
  ) THEN
    ALTER TABLE camiones
      ADD CONSTRAINT camiones_tipo_camion_chk
      CHECK (tipo_camion IN ('normal', 'cross_docking'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'camiones_cross_docking_chk'
  ) THEN
    ALTER TABLE camiones
      ADD CONSTRAINT camiones_cross_docking_chk
      CHECK (
        (tipo_camion = 'cross_docking' AND origen_sucursal_id IS NOT NULL) OR
        (tipo_camion = 'normal' AND origen_sucursal_id IS NULL)
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_camiones_sucursal_tipo ON camiones(sucursal_id, tipo_camion, numero_camion);
