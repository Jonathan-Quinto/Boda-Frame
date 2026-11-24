-- Pre-registro: la gente deja sus datos desde /registro/<código> y queda "por aprobar".
-- Solo los aprobados reciben invitación y pueden abrir su link personal.
ALTER TABLE invitados ADD COLUMN IF NOT EXISTS telefono TEXT;
-- Los invitados que ya estaban (cargados por CSV) quedan aprobados.
ALTER TABLE invitados ADD COLUMN IF NOT EXISTS aprobado BOOLEAN NOT NULL DEFAULT true;
-- 'lista' = cargado por CSV · 'registro' = se registró desde la página
ALTER TABLE invitados ADD COLUMN IF NOT EXISTS origen TEXT NOT NULL DEFAULT 'lista';
ALTER TABLE invitados ADD COLUMN IF NOT EXISTS registrado_en TIMESTAMPTZ;

-- Recordatorios periódicos: cuántos se le han mandado a cada quien.
ALTER TABLE invitados ADD COLUMN IF NOT EXISTS recordatorios_enviados INT NOT NULL DEFAULT 0;
-- Quien ya había recibido el recordatorio único del sistema anterior cuenta como 1.
UPDATE invitados SET recordatorios_enviados = 1
WHERE recordatorio_enviado_en IS NOT NULL AND recordatorios_enviados = 0;

CREATE INDEX IF NOT EXISTS idx_invitados_aprobado ON invitados (aprobado);
