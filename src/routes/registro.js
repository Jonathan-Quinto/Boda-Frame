const express = require('express');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const pool = require('../db');
const { claveCorrecta } = require('../middleware/auth');
const { revisarCorreo } = require('../correo-check');
const { contactoWa, baseUrl, numeroEnv } = require('../util');
const { presupuestoHoy, conCandado, anotarEnvio } = require('../envios');
const { enviarVerificacion } = require('../mailer');

const router = express.Router();

// Pre-registro: Josi manda UN link por WhatsApp (BASE_URL/registro/<REGISTRO_CODIGO>).
//
//  1) La persona deja sus datos.
//  2) Le llega un correo con un código de 6 dígitos y un link (vencen en VERIFICACION_MINUTOS).
//  3) Al escribir el código (o abrir el link) su correo queda verificado.
//  4) Solo entonces aparece en "Por aprobar" del panel. NO recibe invitación ni puede abrir
//     nada hasta que alguien lo apruebe. Si el link se reenvía a quien no está invitado,
//     no pasa nada: solo aparece en la lista de pendientes.
//
// El código en la URL evita que bots o curiosos encuentren la página por casualidad.
// Si REGISTRO_CODIGO no está configurado, el pre-registro queda apagado.
//
// Los correos de verificación cuentan para el tope diario (LIMITE_CORREOS_DIA).

// 30 cada 10 min por IP: las compañías de celular comparten una misma IP entre muchos
// usuarios, así que si Josi manda el link a un grupo grande no queremos dejar a nadie fuera.
const registroLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: 'Demasiados intentos. Espera unos minutos e intenta de nuevo.',
});

// Más estricto para escribir el código (además, cada código acepta solo 5 intentos).
const verificarLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: 'Demasiados intentos. Espera unos minutos e intenta de nuevo.',
});

// Máximo de pre-registros esperando aprobación al mismo tiempo.
const MAX_PENDIENTES = () => numeroEnv('REGISTRO_MAX_PENDIENTES', 300, { min: 1 });
// Cuánto dura el código / link
const MINUTOS = () => numeroEnv('VERIFICACION_MINUTOS', 30, { min: 5 });
const MAX_INTENTOS = 5; // intentos de escribir el código antes de pedir uno nuevo
const MAX_CODIGOS_DIA = 5; // correos de verificación por persona cada 24 h
const ESPERA_REENVIO_SEG = 60;

const limpiar = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const hash = (v) => crypto.createHash('sha256').update(v).digest('hex');
const hashCodigo = (id, codigo) => hash(`${id}:${codigo}`);

function codigoValido(req) {
  const codigo = process.env.REGISTRO_CODIGO;
  return Boolean(codigo) && claveCorrecta(String(req.params.codigo), codigo);
}

function noEncontrada(res) {
  return res.status(404).render('no-encontrado', { contacto: contactoWa() });
}

function pantalla(res, req, estado, { datos = {}, errores = {}, aviso = null, status = 200 } = {}) {
  return res.status(status).render('registro', {
    estado, datos, errores, aviso, codigo: req.params.codigo || '', minutos: MINUTOS(),
  });
}

/**
 * Genera un código nuevo y lo manda por correo. Devuelve:
 * 'enviado' | 'espera' (pidió otro hace menos de 1 min) | 'tope_persona' | 'sin_cupo' (tope diario) | 'error'
 */
async function mandarCodigo(id) {
  const trabajo = async () => {
    const { rows } = await pool.query(
      `SELECT id, nombre, email, verificacion_enviada_en,
              (SELECT count(*)::int FROM envios e WHERE e.invitado_id = i.id AND e.tipo = 'verificacion'
                AND e.enviado_en > now() - interval '24 hours') AS hoy
       FROM invitados i WHERE id = $1 AND NOT aprobado AND correo_verificado_en IS NULL`,
      [id]
    );
    if (!rows.length) return 'error';
    const inv = rows[0];
    if (inv.verificacion_enviada_en && Date.now() - new Date(inv.verificacion_enviada_en).getTime() < ESPERA_REENVIO_SEG * 1000) {
      return 'espera';
    }
    if (inv.hoy >= MAX_CODIGOS_DIA) return 'tope_persona';
    if ((await presupuestoHoy()) <= 0) return 'sin_cupo';

    const codigo = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    const tokenLink = crypto.randomBytes(32).toString('base64url');
    await pool.query(
      `UPDATE invitados SET verificacion_codigo_hash = $2, verificacion_link_hash = $3,
              verificacion_expira_en = now() + make_interval(mins => $4::int),
              verificacion_intentos = 0, verificacion_enviada_en = now()
       WHERE id = $1`,
      [inv.id, hashCodigo(inv.id, codigo), hash(tokenLink), MINUTOS()]
    );
    try {
      await enviarVerificacion(inv, { codigo, link: `${baseUrl()}/registro/verificar/${tokenLink}`, minutos: MINUTOS() });
    } catch (err) {
      console.error('No salió el correo de verificación:', err.message);
      await pool.query('UPDATE invitados SET verificacion_enviada_en = NULL WHERE id = $1', [inv.id]);
      return 'error';
    }
    await anotarEnvio(inv.id, 'verificacion');
    return 'enviado';
  };
  // Si hay un envío en lote corriendo no hacemos esperar a la persona: el tope diario
  // tiene margen (95 de 100) para este correo suelto.
  const r = await conCandado(trabajo, { esperar: false });
  return r && r.ocupado ? trabajo() : r;
}

const AVISOS = {
  enviado: null,
  espera: 'Ya te mandamos un código hace menos de un minuto. Revisa tu correo (también Spam o Promociones).',
  tope_persona: 'Ya te enviamos varios códigos hoy. Usa el último que te llegó o inténtalo mañana.',
  sin_cupo: 'Hoy ya no podemos enviar más correos. Vuelve a intentarlo mañana con el botón "Enviarme otro código".',
  error: 'No pudimos enviarte el código en este momento. Inténtalo de nuevo en unos minutos.',
};

// ---------- Link del correo: BASE_URL/registro/verificar/<token> ----------
// (Dos segmentos: no choca con /registro/<codigo>.)
router.get('/verificar/:t', verificarLimiter, async (req, res, next) => {
  try {
    const t = String(req.params.t || '');
    if (!/^[A-Za-z0-9_-]{40,60}$/.test(t)) return pantalla(res, req, 'vencido', { status: 400 });
    const { rows } = await pool.query(
      `UPDATE invitados SET correo_verificado_en = now(), verificacion_codigo_hash = NULL,
              verificacion_link_hash = NULL, verificacion_expira_en = NULL
       WHERE verificacion_link_hash = $1 AND verificacion_expira_en > now()
         AND NOT aprobado AND correo_verificado_en IS NULL
       RETURNING nombre, email`,
      [hash(t)]
    );
    if (!rows.length) return pantalla(res, req, 'vencido', { status: 410 });
    pantalla(res, req, 'listo', { datos: { nombre: rows[0].nombre, email: rows[0].email } });
  } catch (err) {
    next(err);
  }
});

// ---------- Formulario ----------
router.get('/:codigo', (req, res) => {
  if (!codigoValido(req)) return noEncontrada(res);
  pantalla(res, req, 'formulario');
});

router.post('/:codigo', registroLimiter, async (req, res, next) => {
  try {
    if (!codigoValido(req)) return noEncontrada(res);

    // Campo trampa: es invisible para las personas, pero los bots lo llenan.
    if (req.body.sitio_web) return pantalla(res, req, 'listo', { datos: { nombre: '' } });

    const datos = {
      nombre: limpiar(req.body.nombre, 80),
      apellido: limpiar(req.body.apellido, 80),
      email: limpiar(req.body.email, 160).toLowerCase(),
      email2: limpiar(req.body.email2, 160).toLowerCase(),
      telefono: limpiar(req.body.telefono, 30),
    };

    const errores = {};
    if (!datos.nombre) errores.nombre = 'Escribe tu nombre.';
    else if (/[<>{}[\]=/@]/.test(datos.nombre)) errores.nombre = 'Usa solo letras en tu nombre.';
    if (!datos.apellido) errores.apellido = 'Escribe tu apellido.';
    else if (/[<>{}[\]=/@]/.test(datos.apellido)) errores.apellido = 'Usa solo letras en tu apellido.';
    // Formato, errores de dedo (gmail.con), correos desechables y que el dominio reciba correos (MX)
    const correo = await revisarCorreo(datos.email);
    if (!correo.ok) {
      errores.email = correo.error;
      if (correo.sugerencia) datos.sugerencia = correo.sugerencia;
    } else if (datos.email !== datos.email2) {
      errores.email2 = 'Los dos correos no coinciden.';
    }
    if (datos.telefono && !/^[+\d][\d\s-]{6,}$/.test(datos.telefono)) errores.telefono = 'Revisa el número (solo dígitos).';

    if (Object.keys(errores).length) return pantalla(res, req, 'formulario', { datos, errores, status: 400 });

    const nombreCompleto = `${datos.nombre} ${datos.apellido}`;

    // Tope de pendientes (verificados + intentos de las últimas 24 h): si el link se filtra
    // a un grupo enorme o a un bot, la lista no crece sin control.
    const { rows: pend } = await pool.query(
      `SELECT count(*)::int AS n FROM invitados
       WHERE NOT aprobado AND (correo_verificado_en IS NOT NULL OR registrado_en > now() - interval '24 hours')`
    );
    if (pend[0].n >= MAX_PENDIENTES()) {
      console.warn(`Pre-registro ignorado: ya hay ${MAX_PENDIENTES()} pendientes.`);
      return pantalla(res, req, 'verificar', { datos });
    }

    // Una sola sentencia (sin consultar antes): un doble clic no da error.
    // Solo se actualizan los datos de alguien que todavía NO verificó su correo;
    // a un invitado aprobado o a un pendiente ya verificado no se le toca nada.
    await pool.query(
      `INSERT INTO invitados (nombre, email, telefono, aprobado, origen, registrado_en)
       VALUES ($1, $2, $3, false, 'registro', now())
       ON CONFLICT (email) DO UPDATE
         SET nombre = EXCLUDED.nombre,
             telefono = COALESCE(EXCLUDED.telefono, invitados.telefono),
             registrado_en = now()
         WHERE NOT invitados.aprobado AND invitados.correo_verificado_en IS NULL`,
      [nombreCompleto, datos.email, datos.telefono || null]
    ).catch((err) => {
      // Mismo correo guardado antes con otra escritura (Ana@ vs ana@): ya está en la lista.
      if (err.code !== '23505') throw err;
    });

    const { rows } = await pool.query(
      'SELECT id, aprobado, correo_verificado_en FROM invitados WHERE lower(email) = $1', [datos.email]
    );
    const fila = rows[0];
    // Ya verificado y esperando aprobación: no hace falta otro código.
    if (fila && !fila.aprobado && fila.correo_verificado_en) return pantalla(res, req, 'listo', { datos });
    // Ya es invitado oficial: no mandamos nada (su invitación le llega igual) y mostramos lo
    // mismo que a todos, para no revelar quién está en la lista.
    if (!fila || fila.aprobado) return pantalla(res, req, 'verificar', { datos });

    const r = await mandarCodigo(fila.id);
    pantalla(res, req, 'verificar', { datos, aviso: AVISOS[r] });
  } catch (err) {
    next(err);
  }
});

// ---------- Escribir el código de 6 dígitos ----------
router.post('/:codigo/verificar', verificarLimiter, async (req, res, next) => {
  try {
    if (!codigoValido(req)) return noEncontrada(res);
    const email = limpiar(req.body.email, 160).toLowerCase();
    const codigo = String(req.body.codigo_verificacion || '').replace(/\D/g, '');
    const datos = { email, nombre: limpiar(req.body.nombre, 80) };
    const error = (msg, status = 400) => pantalla(res, req, 'verificar', { datos, errores: { codigo: msg }, status });

    if (codigo.length !== 6) return error('El código tiene 6 números.');

    const { rows } = await pool.query(
      `SELECT id, nombre, verificacion_codigo_hash, verificacion_expira_en, verificacion_intentos, correo_verificado_en, aprobado
       FROM invitados WHERE lower(email) = $1`,
      [email]
    );
    const inv = rows[0];
    if (inv && !inv.aprobado && inv.correo_verificado_en) return pantalla(res, req, 'listo', { datos });
    if (!inv || inv.aprobado || !inv.verificacion_codigo_hash) return error('Ese código no es válido. Pide uno nuevo.');
    if (new Date(inv.verificacion_expira_en) < new Date()) return error('El código venció. Pide uno nuevo con el botón de abajo.', 410);
    if (inv.verificacion_intentos >= MAX_INTENTOS) return error('Demasiados intentos con este código. Pide uno nuevo.', 429);

    const esperado = Buffer.from(inv.verificacion_codigo_hash, 'hex');
    const recibido = Buffer.from(hashCodigo(inv.id, codigo), 'hex');
    if (!crypto.timingSafeEqual(esperado, recibido)) {
      await pool.query('UPDATE invitados SET verificacion_intentos = verificacion_intentos + 1 WHERE id = $1', [inv.id]);
      const quedan = MAX_INTENTOS - inv.verificacion_intentos - 1;
      return error(quedan > 0 ? `Código incorrecto. Te quedan ${quedan} intento${quedan === 1 ? '' : 's'}.` : 'Código incorrecto. Pide uno nuevo.');
    }

    await pool.query(
      `UPDATE invitados SET correo_verificado_en = now(), verificacion_codigo_hash = NULL,
              verificacion_link_hash = NULL, verificacion_expira_en = NULL
       WHERE id = $1`,
      [inv.id]
    );
    pantalla(res, req, 'listo', { datos: { ...datos, nombre: inv.nombre } });
  } catch (err) {
    next(err);
  }
});

// ---------- Pedir otro código ----------
router.post('/:codigo/reenviar', registroLimiter, async (req, res, next) => {
  try {
    if (!codigoValido(req)) return noEncontrada(res);
    const email = limpiar(req.body.email, 160).toLowerCase();
    const datos = { email, nombre: limpiar(req.body.nombre, 80) };
    const { rows } = await pool.query(
      'SELECT id, aprobado, correo_verificado_en FROM invitados WHERE lower(email) = $1', [email]
    );
    const inv = rows[0];
    if (inv && !inv.aprobado && inv.correo_verificado_en) return pantalla(res, req, 'listo', { datos });
    // Mismo mensaje si el correo no existe o ya es invitado oficial
    if (!inv || inv.aprobado) return pantalla(res, req, 'verificar', { datos, aviso: 'Si el correo está registrado, te enviamos un código nuevo.' });
    const r = await mandarCodigo(inv.id);
    pantalla(res, req, 'verificar', { datos, aviso: AVISOS[r] || 'Te enviamos un código nuevo.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
