ALTER TABLE preventa_beta_fuentes
  DROP CONSTRAINT IF EXISTS preventa_beta_fuentes_fuente_check;

ALTER TABLE preventa_beta_fuentes
  ADD CONSTRAINT preventa_beta_fuentes_fuente_check
  CHECK (fuente IN ('local', 'supermercado', 'crossdocking', 'ruta'));

CREATE TABLE IF NOT EXISTS preventa_beta_eventos (
  id BIGSERIAL PRIMARY KEY,
  sucursal_id BIGINT NOT NULL REFERENCES sucursales(id),
  fecha_preventa DATE NOT NULL,
  fuente VARCHAR(30) NOT NULL,
  accion VARCHAR(30) NOT NULL,
  nombre_archivo VARCHAR(255) NOT NULL DEFAULT '',
  detalle_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  actor_user_id BIGINT REFERENCES usuarios(id),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_preventa_beta_eventos_sucursal_fecha
  ON preventa_beta_eventos(sucursal_id, fecha_preventa);

ALTER TABLE preventa_beta_eventos ENABLE ROW LEVEL SECURITY;
ALTER TABLE preventa_beta_eventos FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'preventa_beta_eventos'
      AND policyname = 'preventa_beta_eventos_scope_policy'
  ) THEN
    CREATE POLICY preventa_beta_eventos_scope_policy ON preventa_beta_eventos
    FOR ALL
    USING (app_is_admin() OR sucursal_id = app_current_sucursal_id())
    WITH CHECK (app_is_admin() OR sucursal_id = app_current_sucursal_id());
  END IF;
END
$$;
