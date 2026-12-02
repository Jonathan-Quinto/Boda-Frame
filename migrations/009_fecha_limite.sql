-- Fecha límite para confirmar (30/01/2027): un recordatorio especial unos días antes del cierre
-- (por defecto a mediados de enero) para quien todavía no responde. Se manda una sola vez.
ALTER TABLE invitados ADD COLUMN IF NOT EXISTS recordatorio_limite_enviado_en TIMESTAMPTZ;
