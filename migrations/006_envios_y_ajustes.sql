-- Registro de cada correo enviado: sirve para respetar el tope diario de Resend
-- contando TODOS los envíos (invitaciones, reenvíos, recordatorios), no solo marcas de tiempo.
CREATE TABLE IF NOT EXISTS envios (
  id          BIGSERIAL PRIMARY KEY,
  invitado_id UUID REFERENCES invitados(id) ON DELETE SET NULL,
  tipo        TEXT NOT NULL, -- 'invitacion' | 'recordatorio' | 'recordatorio_final'
  enviado_en  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_envios_fecha ON envios (enviado_en);

-- Ajustes sueltos del sistema (ej. si ya se hizo el envío masivo).
CREATE TABLE IF NOT EXISTS ajustes (
  clave TEXT PRIMARY KEY,
  valor TEXT
);

-- El mismo correo con distinta escritura (Ana@Gmail.com / ana@gmail.com) es la misma persona.
-- Si ya hubiera duplicados así, no frenamos el arranque: solo se avisa en la terminal.
DO $$ BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS invitados_email_lower ON invitados (lower(email));
EXCEPTION
  WHEN unique_violation THEN RAISE NOTICE 'Hay correos repetidos con distinta mayúscula; revísalos en el panel.';
END $$;
