const express = require('express');
const rateLimit = require('express-rate-limit');
const pool = require('../db');
const { respuestasCerradas, plazoCerrado, contactoWa, evento } = require('../util');
const { mandarConfirmacion, avisarPareja } = require('../envios');
const { recordarDispositivo } = require('../dispositivo');

const router = express.Router();

// Evita que alguien le dé envío compulsivo al formulario. Cuenta POR INVITACIÓN (token),
// no por IP: así una familia que comparte la misma wifi, o los celulares que comparten
// IP de la operadora, nunca se bloquean entre sí.
const rsvpLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `rsvp:${String(req.params.token || '').slice(0, 36).toLowerCase()}`,
  handler: (req, res) => mostrarError(res, 429, {
    titulo: 'Un momento',
    mensaje: 'Recibimos muchos intentos seguidos desde esta invitación. Espera unos minutos y vuelve a intentarlo.',
    volver: `/invitacion/${req.params.token}#rsvp`,
  }),
});

// Las vistas de error van con el diseño de la boda y un botón para volver.
function mostrarError(res, status, { titulo, mensaje, volver }) {
  return res.status(status).render('error', { titulo, mensaje, volver, contacto: contactoWa() });
}


// Los tokens son UUID. Validamos el formato ANTES de consultar la base de datos:
// si llega algo que no es un UUID (link cortado al copiarlo), Postgres daría error
// y el invitado vería "Algo falló" en vez de la página bonita de "no encontrada".
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UUID_AL_INICIO = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

function noEncontrada(res) {
  return res.status(404).render('no-encontrado', { contacto: contactoWa() });
}

// Revisa el token de la URL. Devuelve el token limpio, o null si ya respondió (redirect / 404).
function revisarToken(req, res) {
  const crudo = String(req.params.token || '');
  if (UUID.test(crudo)) return crudo.toLowerCase();

  // WhatsApp y algunos correos a veces pegan basura al final del link
  // (un punto, un paréntesis, "%20"...). Si el inicio es un token válido, lo rescatamos.
  const inicio = crudo.match(UUID_AL_INICIO);
  if (inicio && req.method === 'GET') {
    res.redirect(301, `/invitacion/${inicio[0].toLowerCase()}`);
    return null;
  }

  noEncontrada(res);
  return null;
}

// Limpia texto libre: quita espacios sobrantes y corta al largo máximo.
function texto(valor, max) {
  const t = String(valor ?? '').trim().slice(0, max);
  return t.length ? t : null;
}

// GET /invitacion/:token — abre la invitación personalizada de ese invitado
router.get('/:token', async (req, res, next) => {
  try {
    const token = revisarToken(req, res);
    if (!token) return;

    const { rows } = await pool.query(
      // Solo invitados aprobados: alguien del pre-registro sin aprobar no puede abrir nada
      'SELECT nombre, estado, alergias, mensaje, cancion FROM invitados WHERE token = $1 AND aprobado',
      [token]
    );

    if (rows.length === 0) return noEncontrada(res);

    // Entró con su enlace (p. ej. desde el correo): este celular queda recordado
    recordarDispositivo(res, token);
    res.render('invitacion', {
      general: false,
      token,
      cerrado: respuestasCerradas(),
      invitado: rows[0],
      contacto: contactoWa(),
    });
  } catch (err) {
    next(err);
  }
});

// POST /invitacion/:token — guarda la respuesta de ESE invitado (identificado por el token, nadie más puede tocar esta fila)
router.post('/:token', rsvpLimiter, async (req, res, next) => {
  try {
    const token = revisarToken(req, res);
    if (!token) return;

    const { asistencia, alergias, mensaje, cancion } = req.body;

    if (asistencia !== 'si' && asistencia !== 'no') {
      return mostrarError(res, 400, {
        titulo: 'Falta tu respuesta',
        mensaje: 'No llegamos a ver si asistirás. Vuelve a tu invitación y elige "Sí" o "No".',
        volver: `/invitacion/${token}#rsvp`,
      });
    }
    // Después de la fecha límite ya no se aceptan respuestas ni cambios (el conteo queda fijo).
    if (respuestasCerradas()) {
      return mostrarError(res, 410, {
        titulo: 'El plazo para confirmar cerró',
        mensaje: plazoCerrado()
          ? `Las confirmaciones se recibieron hasta el ${evento().responderAntes}. Si tienes alguna duda, escríbenos por WhatsApp.`
          : 'La boda ya pasó, así que ya no se pueden cambiar las respuestas. ¡Gracias por acompañarnos!',
        volver: `/invitacion/${token}`,
      });
    }

    const estado = asistencia === 'si' ? 'confirmado' : 'rechazado';

    // Cada invitación es personal (una persona = una invitación): no hay acompañantes.
    const { rows } = await pool.query(
      `UPDATE invitados
       SET estado = $1,
           acompanantes = 0,
           alergias = $2,
           mensaje = $3,
           cancion = $4,
           respondido_en = now()
       WHERE token = $5 AND aprobado
       RETURNING nombre, estado, alergias, mensaje, cancion`,
      [
        estado,
        estado === 'confirmado' ? texto(alergias, 300) : null,
        texto(mensaje, 1000),
        estado === 'confirmado' ? texto(cancion, 200) : null,
        token,
      ]
    );

    if (rows.length === 0) return noEncontrada(res);

    // Redirigimos a la página de gracias (en vez de mostrarla aquí mismo): así, si el invitado
    // recarga, el celular no le pregunta "¿Reenviar formulario?".
    recordarDispositivo(res, token);
    res.redirect(303, `/invitacion/${token}/gracias`);

    if (estado === 'confirmado') {
      mandarConfirmacion(token).catch((err) => console.error('No salió el correo de confirmación:', err.message));
    }
    avisarPareja(token).catch((err) => console.error('No salió el aviso a los novios:', err.message));
  } catch (err) {
    next(err);
  }
});

// GET /invitacion/:token/gracias — resumen de lo que respondió
router.get('/:token/gracias', async (req, res, next) => {
  try {
    const token = String(req.params.token || '').toLowerCase();
    if (!UUID.test(token)) return noEncontrada(res);
    const { rows } = await pool.query(
      'SELECT nombre, estado, alergias, mensaje, cancion FROM invitados WHERE token = $1 AND aprobado',
      [token]
    );
    if (rows.length === 0) return noEncontrada(res);
    // Si todavía no ha respondido, su lugar es la invitación
    if (rows[0].estado === 'pendiente') return res.redirect(`/invitacion/${token}#rsvp`);

    res.render('gracias', {
      nombre: rows[0].nombre,
      estado: rows[0].estado,
      invitado: rows[0],
      token,
      contacto: contactoWa(),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
