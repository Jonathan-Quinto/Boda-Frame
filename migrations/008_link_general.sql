-- Link general (uno solo para todos, por WhatsApp): si alguien escribe un correo que ya
-- respondió, en vez de pisar esa respuesta se le manda a ese correo su enlace para verla
-- o cambiarla. Esta marca evita mandarle ese correo más de una vez por hora.
ALTER TABLE invitados ADD COLUMN IF NOT EXISTS acceso_enviado_en TIMESTAMPTZ;
