-- Verificación del correo en el pre-registro: al registrarse llega un código de 6 dígitos
-- y un link (los dos vencen). Solo quien verifica su correo aparece en "por aprobar".
ALTER TABLE invitados ADD COLUMN IF NOT EXISTS correo_verificado_en TIMESTAMPTZ;
-- Se guardan solo los HASH del código y del link (nunca el valor real).
ALTER TABLE invitados ADD COLUMN IF NOT EXISTS verificacion_codigo_hash TEXT;
ALTER TABLE invitados ADD COLUMN IF NOT EXISTS verificacion_link_hash TEXT;
ALTER TABLE invitados ADD COLUMN IF NOT EXISTS verificacion_expira_en TIMESTAMPTZ;
ALTER TABLE invitados ADD COLUMN IF NOT EXISTS verificacion_intentos INT NOT NULL DEFAULT 0;
ALTER TABLE invitados ADD COLUMN IF NOT EXISTS verificacion_enviada_en TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_invitados_verif_link ON invitados (verificacion_link_hash)
  WHERE verificacion_link_hash IS NOT NULL;

-- Quien ya estaba en la lista o ya se había pre-registrado ANTES de este cambio no se pierde:
-- queda como verificado (no se le pide nada nuevo).
UPDATE invitados SET correo_verificado_en = COALESCE(registrado_en, creado_en)
WHERE correo_verificado_en IS NULL;
