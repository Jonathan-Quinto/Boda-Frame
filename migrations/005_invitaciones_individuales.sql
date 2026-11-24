-- Cada persona tiene su propia invitación (una pareja = dos invitaciones): no hay acompañantes.
-- Las columnas "cupos" y "acompanantes" se quedan por compatibilidad, siempre en 0.
ALTER TABLE invitados ALTER COLUMN cupos SET DEFAULT 0;
UPDATE invitados SET cupos = 0 WHERE cupos <> 0;
UPDATE invitados SET acompanantes = 0 WHERE acompanantes <> 0;
