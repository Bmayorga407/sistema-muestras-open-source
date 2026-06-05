-- Ejecutar en Neon para habilitar programación de preventa por fecha.

CREATE TABLE IF NOT EXISTS preventa_objetivos (
  id BIGSERIAL PRIMARY KEY,
  sucursal_id BIGINT NOT NULL REFERENCES sucursales(id),
  fecha_preventa DATE NOT NULL,
  camiones_programados INTEGER NOT NULL CHECK (camiones_programados >= 0),
  tickets_preventa INTEGER NOT NULL CHECK (tickets_preventa >= 0),
  created_by BIGINT REFERENCES usuarios(id),
  updated_by BIGINT REFERENCES usuarios(id),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (sucursal_id, fecha_preventa)
);

CREATE INDEX IF NOT EXISTS idx_preventa_objetivos_sucursal_fecha
  ON preventa_objetivos(sucursal_id, fecha_preventa);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'tr_preventa_objetivos_updated_at'
  ) THEN
    CREATE TRIGGER tr_preventa_objetivos_updated_at
    BEFORE UPDATE ON preventa_objetivos
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  END IF;
END $$;

ALTER TABLE preventa_objetivos ENABLE ROW LEVEL SECURITY;
ALTER TABLE preventa_objetivos FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'preventa_objetivos'
      AND policyname = 'preventa_objetivos_scope_policy'
  ) THEN
    CREATE POLICY preventa_objetivos_scope_policy ON preventa_objetivos
    FOR ALL
    USING (app_is_admin() OR sucursal_id = app_current_sucursal_id())
    WITH CHECK (app_is_admin() OR sucursal_id = app_current_sucursal_id());
  END IF;
END $$;
