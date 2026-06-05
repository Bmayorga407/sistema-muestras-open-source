ALTER TABLE camiones
  DROP CONSTRAINT IF EXISTS camiones_tipo_camion_chk;

ALTER TABLE camiones
  DROP CONSTRAINT IF EXISTS camiones_tipo_camion_check;

ALTER TABLE camiones
  ADD CONSTRAINT camiones_tipo_camion_chk
  CHECK (tipo_camion IN ('normal', 'cross_docking', 'especial'));

ALTER TABLE camiones
  DROP CONSTRAINT IF EXISTS camiones_cross_docking_chk;

ALTER TABLE camiones
  ADD CONSTRAINT camiones_cross_docking_chk
  CHECK (
    (tipo_camion = 'cross_docking' AND origen_sucursal_id IS NOT NULL) OR
    (tipo_camion IN ('normal', 'especial') AND origen_sucursal_id IS NULL)
  );
