-- Esquema base preparado para operación multisucursal (PostgreSQL)
-- Enfocado en aislamiento por sucursal + trazabilidad + protección anti doble envío.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE sucursales (
    id BIGSERIAL PRIMARY KEY,
    codigo VARCHAR(20) NOT NULL UNIQUE,
    nombre VARCHAR(120) NOT NULL,
    ciudad VARCHAR(120),
    region VARCHAR(120),
    activa BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE roles (
    codigo VARCHAR(30) PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    alcance_global BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO roles (codigo, nombre, alcance_global)
VALUES
  ('expedicion', 'Expedición', FALSE),
  ('jefe', 'Jefe sucursal', FALSE),
  ('admin', 'Administrador', TRUE)
ON CONFLICT (codigo) DO NOTHING;

CREATE TABLE usuarios (
    id BIGSERIAL PRIMARY KEY,
    auth_uid UUID NOT NULL DEFAULT gen_random_uuid(),
    sucursal_id BIGINT REFERENCES sucursales(id),
    nombre VARCHAR(150) NOT NULL,
    email VARCHAR(150) UNIQUE,
    username VARCHAR(80) UNIQUE,
    password_hash TEXT,
    failed_login_attempts INTEGER NOT NULL DEFAULT 0,
    locked_at TIMESTAMP,
    must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
    rol_codigo VARCHAR(30) NOT NULL REFERENCES roles(codigo),
    puede_editar_maestros BOOLEAN NOT NULL DEFAULT FALSE,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT usuarios_scope_chk CHECK (
      (rol_codigo = 'admin' AND sucursal_id IS NULL) OR
      (rol_codigo <> 'admin' AND sucursal_id IS NOT NULL)
    )
);

CREATE TABLE camiones (
    id BIGSERIAL PRIMARY KEY,
    sucursal_id BIGINT NOT NULL REFERENCES sucursales(id),
    numero_camion VARCHAR(50) NOT NULL,
    patente VARCHAR(20),
    transportista VARCHAR(150),
    tipo_camion VARCHAR(20) NOT NULL DEFAULT 'normal' CHECK (tipo_camion IN ('normal', 'cross_docking', 'especial')),
    origen_sucursal_id BIGINT REFERENCES sucursales(id),
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT camiones_cross_docking_chk CHECK (
      (tipo_camion = 'cross_docking' AND origen_sucursal_id IS NOT NULL) OR
      (tipo_camion IN ('normal', 'especial') AND origen_sucursal_id IS NULL)
    )
);

CREATE TABLE tipos_error (
    id BIGSERIAL PRIMARY KEY,
    codigo VARCHAR(30) NOT NULL UNIQUE,
    nombre VARCHAR(120) NOT NULL,
    descripcion TEXT,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE productos (
    id BIGSERIAL PRIMARY KEY,
    codigo VARCHAR(50) NOT NULL UNIQUE,
    descripcion VARCHAR(255),
    precio NUMERIC(14,2) NOT NULL DEFAULT 0,
    valor_x_caja NUMERIC(14,2) NOT NULL DEFAULT 0,
    unidad_venta VARCHAR(80) NOT NULL DEFAULT '',
    familia VARCHAR(120) NOT NULL DEFAULT '',
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE pickings (
    id BIGSERIAL PRIMARY KEY,
    sucursal_id BIGINT NOT NULL REFERENCES sucursales(id),
    nombre VARCHAR(150) NOT NULL,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (sucursal_id, nombre)
);

CREATE TABLE muestras_camiones (
    id BIGSERIAL PRIMARY KEY,
    sucursal_id BIGINT NOT NULL REFERENCES sucursales(id),
    muestra_codigo VARCHAR(30) NOT NULL,
    camion_id BIGINT NOT NULL REFERENCES camiones(id),
    fecha_preventa DATE NOT NULL,
    turno VARCHAR(20) NOT NULL CHECK (turno IN ('Tarde', 'Noche')),
    tipo_muestra VARCHAR(20) NOT NULL CHECK (tipo_muestra IN ('Total', 'Parcial')),
    detecto_errores BOOLEAN NOT NULL DEFAULT FALSE,
    motivo_parcial TEXT,
    idempotency_key UUID NOT NULL DEFAULT gen_random_uuid(),
    created_by BIGINT REFERENCES usuarios(id),
    created_by_username VARCHAR(80),
    updated_by BIGINT REFERENCES usuarios(id),
    updated_by_username VARCHAR(80),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT muestras_camiones_tipo_chk CHECK (
      (tipo_muestra = 'Parcial' AND COALESCE(BTRIM(motivo_parcial), '') <> '') OR
      (tipo_muestra = 'Total')
    ),
    CONSTRAINT muestras_camiones_codigo_uk UNIQUE (sucursal_id, muestra_codigo),
    CONSTRAINT muestras_camiones_idempotency_uk UNIQUE (sucursal_id, idempotency_key)
);

CREATE TABLE muestras_camiones_cargas (
    id BIGSERIAL PRIMARY KEY,
    sucursal_id BIGINT NOT NULL REFERENCES sucursales(id),
    muestra_id BIGINT NOT NULL REFERENCES muestras_camiones(id) ON DELETE CASCADE,
    orden SMALLINT NOT NULL CHECK (orden >= 1),
    numero_carga VARCHAR(50) NOT NULL,
    tickets_carga INTEGER NOT NULL CHECK (tickets_carga >= 1),
    tickets_contados SMALLINT[] NOT NULL DEFAULT '{}'::SMALLINT[],
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (muestra_id, orden),
    UNIQUE (muestra_id, numero_carga)
);

CREATE TABLE preventa_objetivos (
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

CREATE TABLE preventa_beta_fuentes (
    id BIGSERIAL PRIMARY KEY,
    sucursal_id BIGINT NOT NULL REFERENCES sucursales(id),
    fecha_preventa DATE NOT NULL,
    fuente VARCHAR(30) NOT NULL CHECK (fuente IN ('local', 'supermercado', 'crossdocking', 'ruta')),
    nombre_archivo VARCHAR(255) NOT NULL DEFAULT '',
    summary_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    detail_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    deleted_at TIMESTAMP,
    created_by BIGINT REFERENCES usuarios(id),
    updated_by BIGINT REFERENCES usuarios(id),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (sucursal_id, fecha_preventa, fuente)
);

CREATE TABLE preventa_beta_eventos (
    id BIGSERIAL PRIMARY KEY,
    sucursal_id BIGINT NOT NULL REFERENCES sucursales(id),
    fecha_preventa DATE NOT NULL,
    fuente VARCHAR(30) NOT NULL,
    accion VARCHAR(30) NOT NULL,
    nombre_archivo VARCHAR(255) NOT NULL DEFAULT '',
    detalle_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    actor_user_id BIGINT REFERENCES usuarios(id),
    deleted_at TIMESTAMP,
    deleted_by_user_id BIGINT REFERENCES usuarios(id),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE errores_detectados (
    id BIGSERIAL PRIMARY KEY,
    sucursal_id BIGINT NOT NULL REFERENCES sucursales(id),
    muestra_id BIGINT NOT NULL REFERENCES muestras_camiones(id) ON DELETE CASCADE,
    carga_id BIGINT REFERENCES muestras_camiones_cargas(id) ON DELETE SET NULL,
    pallet_numero INTEGER NOT NULL CHECK (pallet_numero >= 1),
    producto_id BIGINT REFERENCES productos(id),
    codigo_producto VARCHAR(50) NOT NULL,
    descripcion_producto VARCHAR(255) NOT NULL,
    valor_x_caja NUMERIC(14,2) NOT NULL DEFAULT 0,
    cantidad_cajas NUMERIC(12,3) NOT NULL CHECK (cantidad_cajas > 0),
    cantidad_cajas_enteras INTEGER NOT NULL DEFAULT 0,
    cantidad_unidades_sueltas INTEGER NOT NULL DEFAULT 0,
    unidades_por_caja INTEGER NOT NULL DEFAULT 0,
    valor_error NUMERIC(14,2) NOT NULL CHECK (valor_error >= 0),
    tipo_error_id BIGINT NOT NULL REFERENCES tipos_error(id),
    picking_id BIGINT REFERENCES pickings(id),
    picking_nombre VARCHAR(150) NOT NULL,
    created_by BIGINT REFERENCES usuarios(id),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tr_sucursales_updated_at BEFORE UPDATE ON sucursales
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER tr_usuarios_updated_at BEFORE UPDATE ON usuarios
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER tr_camiones_updated_at BEFORE UPDATE ON camiones
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER tr_tipos_error_updated_at BEFORE UPDATE ON tipos_error
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER tr_productos_updated_at BEFORE UPDATE ON productos
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER tr_pickings_updated_at BEFORE UPDATE ON pickings
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER tr_muestras_updated_at BEFORE UPDATE ON muestras_camiones
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER tr_cargas_updated_at BEFORE UPDATE ON muestras_camiones_cargas
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER tr_preventa_objetivos_updated_at BEFORE UPDATE ON preventa_objetivos
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER tr_preventa_beta_fuentes_updated_at BEFORE UPDATE ON preventa_beta_fuentes
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER tr_errores_updated_at BEFORE UPDATE ON errores_detectados
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE FUNCTION ensure_sucursal_consistency()
RETURNS TRIGGER AS $$
DECLARE
  muestra_sucursal BIGINT;
  carga_sucursal BIGINT;
BEGIN
  IF TG_TABLE_NAME = 'muestras_camiones' THEN
    SELECT c.sucursal_id INTO muestra_sucursal
    FROM camiones c
    WHERE c.id = NEW.camion_id;
    IF muestra_sucursal IS NULL OR muestra_sucursal <> NEW.sucursal_id THEN
      RAISE EXCEPTION 'Camión fuera de sucursal: muestra % no coincide con camion %', NEW.sucursal_id, NEW.camion_id;
    END IF;
  ELSIF TG_TABLE_NAME = 'muestras_camiones_cargas' THEN
    SELECT m.sucursal_id INTO muestra_sucursal
    FROM muestras_camiones m
    WHERE m.id = NEW.muestra_id;
    IF muestra_sucursal IS NULL OR muestra_sucursal <> NEW.sucursal_id THEN
      RAISE EXCEPTION 'Carga fuera de sucursal: carga % no coincide con muestra %', NEW.sucursal_id, NEW.muestra_id;
    END IF;
  ELSIF TG_TABLE_NAME = 'errores_detectados' THEN
    SELECT m.sucursal_id INTO muestra_sucursal
    FROM muestras_camiones m
    WHERE m.id = NEW.muestra_id;
    IF muestra_sucursal IS NULL OR muestra_sucursal <> NEW.sucursal_id THEN
      RAISE EXCEPTION 'Error fuera de sucursal: error % no coincide con muestra %', NEW.sucursal_id, NEW.muestra_id;
    END IF;
    IF NEW.carga_id IS NOT NULL THEN
      SELECT c.sucursal_id INTO carga_sucursal
      FROM muestras_camiones_cargas c
      WHERE c.id = NEW.carga_id;
      IF carga_sucursal IS NULL OR carga_sucursal <> NEW.sucursal_id THEN
        RAISE EXCEPTION 'Error fuera de sucursal: error % no coincide con carga %', NEW.sucursal_id, NEW.carga_id;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tr_muestras_sucursal_consistency
BEFORE INSERT OR UPDATE ON muestras_camiones
FOR EACH ROW EXECUTE FUNCTION ensure_sucursal_consistency();

CREATE TRIGGER tr_cargas_sucursal_consistency
BEFORE INSERT OR UPDATE ON muestras_camiones_cargas
FOR EACH ROW EXECUTE FUNCTION ensure_sucursal_consistency();

CREATE TRIGGER tr_errores_sucursal_consistency
BEFORE INSERT OR UPDATE ON errores_detectados
FOR EACH ROW EXECUTE FUNCTION ensure_sucursal_consistency();

CREATE INDEX idx_usuarios_sucursal ON usuarios(sucursal_id);
CREATE INDEX idx_camiones_sucursal ON camiones(sucursal_id, numero_camion);
CREATE INDEX idx_pickings_sucursal ON pickings(sucursal_id, nombre);
CREATE INDEX idx_muestras_sucursal_fecha ON muestras_camiones(sucursal_id, fecha_preventa);
CREATE INDEX idx_muestras_camion_fecha ON muestras_camiones(camion_id, fecha_preventa);
CREATE INDEX idx_muestras_created_by_fecha ON muestras_camiones(created_by, created_at);
CREATE INDEX idx_cargas_sucursal_muestra ON muestras_camiones_cargas(sucursal_id, muestra_id);
CREATE INDEX idx_preventa_objetivos_sucursal_fecha ON preventa_objetivos(sucursal_id, fecha_preventa);
CREATE INDEX idx_preventa_beta_fuentes_sucursal_fecha ON preventa_beta_fuentes(sucursal_id, fecha_preventa);
CREATE INDEX idx_preventa_beta_eventos_sucursal_fecha ON preventa_beta_eventos(sucursal_id, fecha_preventa);
CREATE INDEX idx_errores_sucursal ON errores_detectados(sucursal_id);
CREATE INDEX idx_errores_muestra ON errores_detectados(muestra_id);
CREATE INDEX idx_errores_carga_pallet ON errores_detectados(carga_id, pallet_numero);
CREATE INDEX idx_productos_codigo ON productos(codigo);

CREATE OR REPLACE FUNCTION app_current_role()
RETURNS TEXT
LANGUAGE SQL
STABLE
AS $$
  SELECT COALESCE(current_setting('app.role', true), '');
$$;

CREATE OR REPLACE FUNCTION app_current_sucursal_id()
RETURNS BIGINT
LANGUAGE SQL
STABLE
AS $$
  SELECT NULLIF(current_setting('app.sucursal_id', true), '')::BIGINT;
$$;

CREATE OR REPLACE FUNCTION app_is_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
AS $$
  SELECT app_current_role() = 'admin';
$$;

ALTER TABLE usuarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE camiones ENABLE ROW LEVEL SECURITY;
ALTER TABLE pickings ENABLE ROW LEVEL SECURITY;
ALTER TABLE muestras_camiones ENABLE ROW LEVEL SECURITY;
ALTER TABLE muestras_camiones_cargas ENABLE ROW LEVEL SECURITY;
ALTER TABLE preventa_objetivos ENABLE ROW LEVEL SECURITY;
ALTER TABLE preventa_beta_fuentes ENABLE ROW LEVEL SECURITY;
ALTER TABLE preventa_beta_eventos ENABLE ROW LEVEL SECURITY;
ALTER TABLE errores_detectados ENABLE ROW LEVEL SECURITY;

ALTER TABLE usuarios FORCE ROW LEVEL SECURITY;
ALTER TABLE camiones FORCE ROW LEVEL SECURITY;
ALTER TABLE pickings FORCE ROW LEVEL SECURITY;
ALTER TABLE muestras_camiones FORCE ROW LEVEL SECURITY;
ALTER TABLE muestras_camiones_cargas FORCE ROW LEVEL SECURITY;
ALTER TABLE preventa_objetivos FORCE ROW LEVEL SECURITY;
ALTER TABLE preventa_beta_fuentes FORCE ROW LEVEL SECURITY;
ALTER TABLE preventa_beta_eventos FORCE ROW LEVEL SECURITY;
ALTER TABLE errores_detectados FORCE ROW LEVEL SECURITY;

CREATE POLICY usuarios_scope_policy ON usuarios
FOR ALL
USING (
  app_is_admin() OR
  (sucursal_id = app_current_sucursal_id() AND rol_codigo <> 'admin')
)
WITH CHECK (
  app_is_admin() OR
  (sucursal_id = app_current_sucursal_id() AND rol_codigo <> 'admin')
);

CREATE POLICY camiones_scope_policy ON camiones
FOR ALL
USING (app_is_admin() OR sucursal_id = app_current_sucursal_id())
WITH CHECK (app_is_admin() OR sucursal_id = app_current_sucursal_id());

CREATE POLICY pickings_scope_policy ON pickings
FOR ALL
USING (app_is_admin() OR sucursal_id = app_current_sucursal_id())
WITH CHECK (app_is_admin() OR sucursal_id = app_current_sucursal_id());

CREATE POLICY muestras_scope_policy ON muestras_camiones
FOR ALL
USING (app_is_admin() OR sucursal_id = app_current_sucursal_id())
WITH CHECK (app_is_admin() OR sucursal_id = app_current_sucursal_id());

CREATE POLICY cargas_scope_policy ON muestras_camiones_cargas
FOR ALL
USING (app_is_admin() OR sucursal_id = app_current_sucursal_id())
WITH CHECK (app_is_admin() OR sucursal_id = app_current_sucursal_id());

CREATE POLICY preventa_objetivos_scope_policy ON preventa_objetivos
FOR ALL
USING (app_is_admin() OR sucursal_id = app_current_sucursal_id())
WITH CHECK (app_is_admin() OR sucursal_id = app_current_sucursal_id());

CREATE POLICY preventa_beta_fuentes_scope_policy ON preventa_beta_fuentes
FOR ALL
USING (app_is_admin() OR sucursal_id = app_current_sucursal_id())
WITH CHECK (app_is_admin() OR sucursal_id = app_current_sucursal_id());

CREATE POLICY preventa_beta_eventos_scope_policy ON preventa_beta_eventos
FOR ALL
USING (app_is_admin() OR sucursal_id = app_current_sucursal_id())
WITH CHECK (app_is_admin() OR sucursal_id = app_current_sucursal_id());

CREATE POLICY errores_scope_policy ON errores_detectados
FOR ALL
USING (app_is_admin() OR sucursal_id = app_current_sucursal_id())
WITH CHECK (app_is_admin() OR sucursal_id = app_current_sucursal_id());

-- Contexto esperado por sesión de aplicación:
-- SET app.role = 'expedicion';  -- o jefe, admin
-- SET app.sucursal_id = '1';        -- requerido para no-admin
