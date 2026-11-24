// Avisos de Resend: cuando un correo rebota (el buzón no existe) o lo marcan como spam,
// el invitado queda con "correo inválido" y ya no se le mandan recordatorios.
// Así un correo malo no gasta el tope diario ni daña la reputación del dominio.
//
// Configurar en Resend → Webhooks → Add endpoint:
//   URL:     BASE_URL/webhooks/resend
//   Eventos: email.bounced y email.complained
// y copiar el "Signing secret" (whsec_...) en RESEND_WEBHOOK_SECRET.
const express = require('express');
const crypto = require('crypto');
const pool = require('../db');

const router = express.Router();

// Resend firma los avisos con el formato de Svix. Se verifica la firma para que nadie
// pueda marcar correos como inválidos llamando a esta URL.
function firmaValida(req, cuerpo) {
  const secreto = process.env.RESEND_WEBHOOK_SECRET || '';
  const id = req.get('svix-id');
  const ts = req.get('svix-timestamp');
  const firmas = req.get('svix-signature');
  if (!secreto || !id || !ts || !firmas) return false;

  // Avisos de hace más de 5 minutos se rechazan (evita que reenvíen uno viejo)
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 5 * 60) return false;

  const clave = Buffer.from(secreto.replace(/^whsec_/, ''), 'base64');
  const esperada = crypto.createHmac('sha256', clave).update(`${id}.${ts}.${cuerpo}`).digest();
  return firmas.split(' ').some((f) => {
    const [version, valor] = f.split(',');
    if (version !== 'v1' || !valor) return false;
    const recibida = Buffer.from(valor, 'base64');
    return recibida.length === esperada.length && crypto.timingSafeEqual(recibida, esperada);
  });
}

router.post('/resend', express.raw({ type: '*/*', limit: '100kb' }), async (req, res, next) => {
  try {
    const cuerpo = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
    if (!firmaValida(req, cuerpo)) return res.status(401).json({ error: 'firma inválida' });

    let aviso;
    try { aviso = JSON.parse(cuerpo); } catch { return res.status(400).json({ error: 'JSON inválido' }); }

    // Resend puede mandar el mismo aviso más de una vez: lo procesamos solo la primera.
    const { rowCount: nuevo } = await pool.query(
      'INSERT INTO webhooks_procesados (id) VALUES ($1) ON CONFLICT DO NOTHING', [req.get('svix-id')]
    );
    if (!nuevo) return res.json({ ok: true, repetido: true });

    const datos = aviso.data || {};
    const destinatarios = [].concat(datos.to || []).map((e) => String(e).trim().toLowerCase());

    let motivo = null;
    if (aviso.type === 'email.bounced') {
      // Los rebotes "temporales" (buzón lleno, servidor caído) no marcan el correo como malo
      const tipo = String((datos.bounce && datos.bounce.type) || '').toLowerCase();
      if (tipo !== 'transient' && tipo !== 'temporary') {
        motivo = `Rebotó: ${(datos.bounce && datos.bounce.message) || 'el buzón no existe'}`.slice(0, 300);
      }
    } else if (aviso.type === 'email.complained') {
      motivo = 'Lo marcó como spam: no se le envía nada más.';
    }

    if (motivo && destinatarios.length) {
      const { rowCount } = await pool.query(
        `UPDATE invitados SET correo_invalido_en = now(), correo_error = $2
         WHERE lower(email) = ANY($1) AND correo_invalido_en IS NULL`,
        [destinatarios, motivo]
      );
      if (rowCount) console.warn(`Correo marcado como inválido (${aviso.type}): ${destinatarios.join(', ')}`);
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
