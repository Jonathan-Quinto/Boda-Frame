const express = require('express');
const rateLimit = require('express-rate-limit');
const pool = require('../db');
const { claveCorrecta } = require('../middleware/auth');
const { revisarCorreo } = require('../correo-check');
const { contactoWa } = require('../util');

const router = express.Router();

// Pre-registro: Josi manda UN link por WhatsApp (BASE_URL/registro/<REGISTRO_CODIGO>).
// Quien lo llena queda "por aprobar": NO recibe invitación ni puede abrir nada
// hasta que alguien lo apruebe desde el panel. Así, si el link se reenvía a quien
// no está invitado, no pasa nada: solo aparece en la lista de pendientes.
//
// El código en la URL evita que bots o curiosos encuentren la página por casualidad.
// Si REGISTRO_CODIGO no está en el .env, el pre-registro queda apagado.

// 30 cada 10 min por IP: las compañías de celular comparten una misma IP entre muchos
// usuarios, así que si Josi manda el link a un grupo grande no queremos dejar a nadie fuera.
const registroLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: 'Demasiados intentos. Espera unos minutos e intenta de nuevo.',
});

// Máximo de pre-registros esperando aprobación al mismo tiempo.
const MAX_PENDIENTES = Number(process.env.REGISTRO_MAX_PENDIENTES || 300);

const limpiar = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

function codigoValido(req) {
  const codigo = process.env.REGISTRO_CODIGO;
  return Boolean(codigo) && claveCorrecta(String(req.params.codigo), codigo);
}

function noEncontrada(res) {
  return res.status(404).render('no-encontrado', { contacto: contactoWa() });
}

router.get('/:codigo', (req, res) => {
  if (!codigoValido(req)) return noEncontrada(res);
  res.render('registro', { estado: 'formulario', datos: {}, errores: {}, codigo: req.params.codigo });
});

router.post('/:codigo', registroLimiter, async (req, res, next) => {
  try {
    if (!codigoValido(req)) return noEncontrada(res);

    // Campo trampa: es invisible para las personas, pero los bots lo llenan.
    if (req.body.sitio_web) {
      return res.render('registro', { estado: 'listo', datos: { nombre: '' }, errores: {}, codigo: req.params.codigo });
    }

    const datos = {
      nombre: limpiar(req.body.nombre, 80),
      apellido: limpiar(req.body.apellido, 80),
      email: limpiar(req.body.email, 160).toLowerCase(),
      email2: limpiar(req.body.email2, 160).toLowerCase(),
      telefono: limpiar(req.body.telefono, 30),
    };

    const errores = {};
    if (!datos.nombre) errores.nombre = 'Escribe tu nombre.';
    else if (/[<>{}\[\]=\/\@]/.test(datos.nombre)) errores.nombre = 'Usa solo letras en tu nombre.';
    if (!datos.apellido) errores.apellido = 'Escribe tu apellido.';
    else if (/[<>{}\[\]=\/\@]/.test(datos.apellido)) errores.apellido = 'Usa solo letras en tu apellido.';
    // Formato, errores de dedo (gmail.con) y que el dominio reciba correos
    const correo = await revisarCorreo(datos.email);
    if (!correo.ok) {
      errores.email = correo.error;
      if (correo.sugerencia) datos.sugerencia = correo.sugerencia;
    } else if (datos.email !== datos.email2) {
      errores.email2 = 'Los dos correos no coinciden.';
    }
    if (datos.telefono && !/^[+\d][\d\s-]{6,}$/.test(datos.telefono)) errores.telefono = 'Revisa el número (solo dígitos).';

    if (Object.keys(errores).length) {
      return res.status(400).render('registro', { estado: 'formulario', datos, errores, codigo: req.params.codigo });
    }

    const nombreCompleto = `${datos.nombre} ${datos.apellido}`;

    // Tope de pre-registros pendientes: si el link se filtra a un grupo enorme o a un bot,
    // la lista de "por aprobar" no se llena sin control.
    const { rows: pend } = await pool.query('SELECT count(*)::int AS n FROM invitados WHERE NOT aprobado');
    if (pend[0].n < MAX_PENDIENTES) {
      // Una sola sentencia (sin consultar antes): un doble clic ya no puede dar error.
      // Si el correo ya existía y estaba por aprobar, se actualizan sus datos.
      // Si ya estaba aprobado (invitado oficial), NO se toca nada de su fila.
      await pool.query(
        `INSERT INTO invitados (nombre, email, telefono, aprobado, origen, registrado_en)
         VALUES ($1, $2, $3, false, 'registro', now())
         ON CONFLICT (email) DO UPDATE
           SET nombre = EXCLUDED.nombre,
               telefono = COALESCE(EXCLUDED.telefono, invitados.telefono),
               registrado_en = now()
           WHERE NOT invitados.aprobado`,
        [nombreCompleto, datos.email, datos.telefono || null]
      ).catch((err) => {
        // Mismo correo guardado antes con otra escritura (Ana@ vs ana@): ya está en la lista.
        if (err.code !== '23505') throw err;
      });
    } else {
      console.warn(`Pre-registro ignorado: ya hay ${MAX_PENDIENTES} pendientes por aprobar.`);
    }

    // Mismo mensaje para todos: no revelamos si alguien ya estaba invitado o no.
    res.render('registro', { estado: 'listo', datos, errores: {}, codigo: req.params.codigo });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
