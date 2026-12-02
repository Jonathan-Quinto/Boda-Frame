// Link general: UNA sola dirección para todos (la que se manda por WhatsApp).
//
//  - Primera visita: la invitación completa con el formulario; en el último paso la
//    persona pone su nombre y correo (el correo es para los recordatorios y el calendario).
//  - Al responder, el celular queda recordado (cookie, ver src/dispositivo.js).
//  - Si vuelve a entrar: ve su agradecimiento con lugar, fecha y hora, sin formulario.
//  - Si en otro celular escribe un correo que ya respondió, NO se pisa la respuesta:
//    se le manda a ese correo su enlace para verla o cambiarla.
const express = require('express');
const rateLimit = require('express-rate-limit');
const pool = require('../db');
const { respuestasCerradas, plazoCerrado, contactoWa, evento } = require('../util');
const { revisarCorreo } = require('../correo-check');
const { leerDispositivo, recordarDispositivo, olvidarDispositivo } = require('../dispositivo');
const { mandarConfirmacion, avisarPareja, presupuestoHoy, conCandado, anotarEnvio } = require('../envios');
const { enviarAcceso } = require('../mailer');

const router = express.Router();

// Por IP, con margen: las operadoras de celular comparten una misma IP entre mucha gente.
const respuestaLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: 'Demasiados intentos. Espera unos minutos e intenta de nuevo.',
});

const contacto = () => contactoWa();
const limpiar = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const texto = (v, max) => { const t = String(v ?? '').trim().slice(0, max); return t.length ? t : null; };
function mostrarInvitacion(res, { datos = {}, errores = {}, aviso = null, status = 200 } = {}) {
  res.status(status).render('invitacion', {
    general: true,
    token: null,
    cerrado: respuestasCerradas(),
    invitado: { nombre: '', estado: datos.asistencia === 'si' ? 'confirmado' : datos.asistencia === 'no' ? 'rechazado' : 'pendiente', ...datos },
    datos,
    errores,
    aviso,
    // Con errores, el formulario se abre directo en el último paso (donde están los datos)
    pasoInicial: Object.keys(errores).length || aviso ? 'final' : null,
    contacto: contacto(),
  });
}

// GET / — la invitación, o el agradecimiento si este celular ya respondió
router.get('/', async (req, res, next) => {
  try {
    const token = leerDispositivo(req);
    if (token) {
      const { rows } = await pool.query(
        'SELECT nombre, estado, alergias, mensaje, cancion FROM invitados WHERE token = $1 AND aprobado', [token]
      );
      if (rows.length && rows[0].estado !== 'pendiente') {
        return res.render('gracias', { nombre: rows[0].nombre, estado: rows[0].estado, invitado: rows[0], token, contacto: contacto() });
      }
      if (!rows.length) olvidarDispositivo(res); // lo borraron del panel: vuelve a ver el formulario
    }
    mostrarInvitacion(res);
  } catch (err) {
    next(err);
  }
});

// Le manda a un correo que ya respondió su enlace (máximo una vez por hora, dentro del tope diario).
async function mandarAcceso(id) {
  await conCandado(async () => {
    if ((await presupuestoHoy()) <= 0) return;
    const { rows } = await pool.query(
      `UPDATE invitados SET acceso_enviado_en = now()
       WHERE id = $1 AND correo_invalido_en IS NULL
         AND (acceso_enviado_en IS NULL OR acceso_enviado_en < now() - interval '1 hour')
       RETURNING id, nombre, email, token`,
      [id]
    );
    if (!rows.length) return;
    await enviarAcceso(rows[0]);
    await anotarEnvio(rows[0].id, 'acceso');
  }, { esperar: false });
}

// POST / — guarda la respuesta
router.post('/', respuestaLimiter, async (req, res, next) => {
  try {
    // Campo trampa: invisible para las personas, los bots lo llenan
    if (req.body.sitio_web) return res.redirect(303, '/');

    if (respuestasCerradas()) {
      return res.status(410).render('error', {
        titulo: 'El plazo para confirmar cerró',
        mensaje: plazoCerrado()
          ? `Las confirmaciones se recibieron hasta el ${evento().responderAntes}. Si tienes alguna duda, escríbenos por WhatsApp.`
          : 'La boda ya pasó, así que ya no se reciben respuestas. ¡Gracias!',
        volver: '/', contacto: contacto(),
      });
    }

    const datos = {
      nombre: limpiar(req.body.nombre, 80),
      apellido: limpiar(req.body.apellido, 80),
      email: limpiar(req.body.email, 160).toLowerCase(),
      email2: limpiar(req.body.email2, 160).toLowerCase(),
      asistencia: req.body.asistencia,
      alergias: texto(req.body.alergias, 300),
      cancion: texto(req.body.cancion, 200),
      mensaje: texto(req.body.mensaje, 1000),
    };

    const errores = {};
    if (datos.asistencia !== 'si' && datos.asistencia !== 'no') errores.asistencia = 'Elige "Sí" o "No".';
    if (!datos.nombre) errores.nombre = 'Escribe tu nombre.';
    else if (/[<>{}[\]=/@]/.test(datos.nombre)) errores.nombre = 'Usa solo letras en tu nombre.';
    if (!datos.apellido) errores.apellido = 'Escribe tu apellido.';
    else if (/[<>{}[\]=/@]/.test(datos.apellido)) errores.apellido = 'Usa solo letras en tu apellido.';
    const correo = await revisarCorreo(datos.email);
    if (!correo.ok) {
      errores.email = correo.error;
      if (correo.sugerencia) datos.sugerencia = correo.sugerencia;
    } else if (datos.email !== datos.email2) {
      errores.email2 = 'Los dos correos no coinciden.';
    }
    if (Object.keys(errores).length) return mostrarInvitacion(res, { datos, errores, status: 400 });

    const estado = datos.asistencia === 'si' ? 'confirmado' : 'rechazado';
    const respuesta = [estado, estado === 'confirmado' ? datos.alergias : null, datos.mensaje, estado === 'confirmado' ? datos.cancion : null];
    const nombreCompleto = `${datos.nombre} ${datos.apellido}`;

    // ¿Ya existe alguien con ese correo?
    const { rows: previos } = await pool.query(
      'SELECT id, token, estado, aprobado FROM invitados WHERE lower(email) = $1', [datos.email]
    );
    let token;
    if (previos.length && previos[0].aprobado && previos[0].estado !== 'pendiente') {
      // Ya respondió (desde otro celular o lo escribió otra persona): no pisamos su respuesta.
      mandarAcceso(previos[0].id).catch((err) => console.error('No salió el correo de acceso:', err.message));
      return mostrarInvitacion(res, {
        datos, status: 409,
        aviso: `Este correo ya tiene una respuesta guardada. Te enviamos a ${datos.email} un enlace para verla o cambiarla (revisa también Spam o Promociones).`,
      });
    } else if (previos.length) {
      // Estaba en la lista (o pre-registrado) sin responder: se guarda su respuesta.
      const { rows } = await pool.query(
        `UPDATE invitados
         SET estado = $1, alergias = $2, mensaje = $3, cancion = $4, acompanantes = 0,
             respondido_en = now(), aprobado = true, enviado_en = COALESCE(enviado_en, now())
         WHERE id = $5 RETURNING token`,
        [...respuesta, previos[0].id]
      );
      token = rows[0].token;
    } else {
      // Nuevo. enviado_en = ahora: ya tiene la invitación, el envío programado no le escribe.
      const { rows } = await pool.query(
        `INSERT INTO invitados (nombre, email, aprobado, origen, registrado_en, cupos, acompanantes,
                                estado, alergias, mensaje, cancion, respondido_en, enviado_en)
         VALUES ($5, $6, true, 'enlace', now(), 0, 0, $1, $2, $3, $4, now(), now())
         RETURNING token`,
        [...respuesta, nombreCompleto, datos.email]
      );
      token = rows[0].token;
    }

    recordarDispositivo(res, token);
    res.redirect(303, '/');

    if (estado === 'confirmado') {
      mandarConfirmacion(token).catch((err) => console.error('No salió el correo de confirmación:', err.message));
    }
    avisarPareja(token).catch((err) => console.error('No salió el aviso a los novios:', err.message));
  } catch (err) {
    // Doble clic: dos envíos a la vez con el mismo correo. El primero ya quedó guardado.
    if (err.code === '23505') return res.redirect(303, '/');
    next(err);
  }
});

module.exports = router;
