ALTER TABLE preventa_beta_eventos
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP;

ALTER TABLE preventa_beta_eventos
  ADD COLUMN IF NOT EXISTS deleted_by_user_id BIGINT REFERENCES usuarios(id);
