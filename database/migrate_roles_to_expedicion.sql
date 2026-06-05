-- Unifica roles operativos:
-- expedicionario + supervisor -> expedicion
-- Mantiene jefe y admin

BEGIN;

INSERT INTO roles (codigo, nombre, alcance_global)
VALUES
  ('expedicion', 'Expedición', FALSE),
  ('jefe', 'Jefe sucursal', FALSE),
  ('admin', 'Administrador', TRUE)
ON CONFLICT (codigo) DO UPDATE
SET
  nombre = EXCLUDED.nombre,
  alcance_global = EXCLUDED.alcance_global;

UPDATE usuarios
SET
  rol_codigo = 'expedicion',
  puede_editar_maestros = TRUE,
  updated_at = CURRENT_TIMESTAMP
WHERE rol_codigo IN ('expedicionario', 'supervisor');

DELETE FROM roles
WHERE codigo IN ('expedicionario', 'supervisor');

COMMIT;
