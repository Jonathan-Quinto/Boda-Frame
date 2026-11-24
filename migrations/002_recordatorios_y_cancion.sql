-- Campos nuevos: sugerencia de canción, y control de recordatorios (para no mandarlos dos veces)
ALTER TABLE invitados ADD COLUMN IF NOT EXISTS cancion TEXT;
ALTER TABLE invitados ADD COLUMN IF NOT EXISTS recordatorio_enviado_en TIMESTAMPTZ;
ALTER TABLE invitados ADD COLUMN IF NOT EXISTS recordatorio_final_enviado_en TIMESTAMPTZ;
