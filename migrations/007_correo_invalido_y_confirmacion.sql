-- Correos que rebotaron (Resend avisa por webhook): a esos invitados ya no se les manda
-- nada hasta que alguien corrija el correo en el panel. Así no gastan el tope diario.
ALTER TABLE invitados ADD COLUMN IF NOT EXISTS correo_invalido_en TIMESTAMPTZ;
ALTER TABLE invitados ADD COLUMN IF NOT EXISTS correo_error TEXT;

-- Correo de "¡Gracias por confirmar!" con el evento de calendario: se manda una sola vez.
ALTER TABLE invitados ADD COLUMN IF NOT EXISTS confirmacion_enviada_en TIMESTAMPTZ;

-- Webhooks ya procesados (Resend puede reintentar el mismo aviso).
CREATE TABLE IF NOT EXISTS webhooks_procesados (
  id          TEXT PRIMARY KEY,
  recibido_en TIMESTAMPTZ NOT NULL DEFAULT now()
);
