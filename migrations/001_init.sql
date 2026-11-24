-- Habilita la generación de UUIDs
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$ BEGIN
  CREATE TYPE estado_rsvp AS ENUM ('pendiente', 'confirmado', 'rechazado');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS invitados (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre        TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  token         UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  estado        estado_rsvp NOT NULL DEFAULT 'pendiente',
  acompanantes  INT NOT NULL DEFAULT 0,
  alergias      TEXT,
  mensaje       TEXT,
  enviado_en    TIMESTAMPTZ,
  respondido_en TIMESTAMPTZ,
  creado_en     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Búsqueda rápida por token (el link de cada invitado)
CREATE INDEX IF NOT EXISTS idx_invitados_token ON invitados (token);
