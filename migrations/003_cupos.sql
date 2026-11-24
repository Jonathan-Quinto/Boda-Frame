-- Cupos: cuántos acompañantes puede traer cada invitado (sin contarlo a él/ella).
-- Por defecto 1 (el típico "+1"). Se ajusta por invitado desde el CSV de importación
-- (columna "cupos"), o a mano en Supabase. 0 = viene solo/a.
ALTER TABLE invitados ADD COLUMN IF NOT EXISTS cupos INT NOT NULL DEFAULT 1;

DO $$ BEGIN
  ALTER TABLE invitados ADD CONSTRAINT invitados_cupos_rango CHECK (cupos BETWEEN 0 AND 10);
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- Si alguien ya había confirmado más acompañantes que sus cupos, lo ajustamos al máximo permitido.
UPDATE invitados SET acompanantes = cupos WHERE acompanantes > cupos;
