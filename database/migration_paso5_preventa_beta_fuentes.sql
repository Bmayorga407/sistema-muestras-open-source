CREATE TABLE IF NOT EXISTS preventa_beta_fuentes (
  id BIGSERIAL PRIMARY KEY,
  sucursal_id BIGINT NOT NULL REFERENCES sucursales(id),
  fecha_preventa DATE NOT NULL,
  fuente VARCHAR(30) NOT NULL CHECK (fuente IN ('supermercado', 'crossdocking', 'ruta')),
  nombre_archivo VARCHAR(255) NOT NULL DEFAULT '',
  summary_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  detail_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by BIGINT REFERENCES usuarios(id),
  updated_by BIGINT REFERENCES usuarios(id),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (sucursal_id, fecha_preventa, fuente)
);

CREATE INDEX IF NOT EXISTS idx_preventa_beta_fuentes_sucursal_fecha
  ON preventa_beta_fuentes(sucursal_id, fecha_preventa);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'tr_preventa_beta_fuentes_updated_at'
  ) THEN
    CREATE TRIGGER tr_preventa_beta_fuentes_updated_at
    BEFORE UPDATE ON preventa_beta_fuentes
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  END IF;
END
$$;

ALTER TABLE preventa_beta_fuentes ENABLE ROW LEVEL SECURITY;
ALTER TABLE preventa_beta_fuentes FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'preventa_beta_fuentes'
      AND policyname = 'preventa_beta_fuentes_scope_policy'
  ) THEN
    CREATE POLICY preventa_beta_fuentes_scope_policy ON preventa_beta_fuentes
    FOR ALL
    USING (app_is_admin() OR sucursal_id = app_current_sucursal_id())
    WITH CHECK (app_is_admin() OR sucursal_id = app_current_sucursal_id());
  END IF;
END
$$;
