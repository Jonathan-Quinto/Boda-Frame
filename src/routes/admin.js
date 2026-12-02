const express = require('express');
const path = require('path');
const rateLimit = require('express-rate-limit');
const pool = require('../db');
const { enviarInvitacion, enviarRecordatorio, enviarRecordatorioFinal } = require('../mailer');
const { requireAdminSession, requireAdminKey, mismoOrigen, claveCorrecta, clavePanel } = require('../middleware/auth');
const { baseUrl, fechaBoda, fechaLimite, numeroEnv, respuestasCerradas, evento } = require('../util');
const { importarCsv } = require('../importar-csv');

// "2027-01-30" menos N días → "2027-01-15"
function diaAntes(iso, dias) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - dias);
  return d.toISOString().slice(0, 10);
}
const { ZONA, LIMITE_DIA, presupuestoHoy, conCandado, anotarEnvio } = require('../envios');
const { revisarCorreo } = require('../correo-check');

const router = express.Router();

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ENVIO_INVITACIONES: fecha y hora (de Panamá) desde la que ya se pueden mandar invitaciones.
// Ej: 2026-12-12T09:00. Si no está, el envío solo ocurre cuando se fuerza a mano.
function fechaEnvio() {
  const v = (process.env.ENVIO_INVITACIONES || '').trim();
  if (!v) return null;
  const conZona = /[zZ]|[+-]\d\d:?\d\d$/.test(v) ? v : `${v}${v.length <= 10 ? 'T00:00' : ''}-05:00`;
  const d = new Date(conZona);
  return Number.isNaN(d.getTime()) ? null : d;
}
const yaEsHoraDeEnviar = () => { const f = fechaEnvio(); return f !== null && Date.now() >= f.getTime(); };

// ¿Ya se hizo el envío masivo? (por fecha, o porque alguien lo forzó a mano)
async function envioMasivoActivo() {
  if (yaEsHoraDeEnviar()) return true;
  const { rows } = await pool.query("SELECT 1 FROM ajustes WHERE clave = 'envio_masivo_hecho'");
  return rows.length > 0;
}

// Manda invitaciones pendientes (aprobados que no la han recibido), sin pasarse del presupuesto.
// Cada fila se "reserva" ANTES de enviar (enviado_en = now() en una sola sentencia), así que
// aunque el workflow se dispare dos veces a la vez o se apruebe a alguien durante el lote,
// nadie recibe la invitación repetida. Si el correo falla, se libera la reserva.
async function enviarInvitacionesPendientes(presupuesto) {
  const r = { enviados: 0, fallidos: [] };
  if (presupuesto > 0) {
    const { rows } = await pool.query(
      `UPDATE invitados SET enviado_en = now()
       WHERE id IN (
         SELECT id FROM invitados WHERE aprobado AND enviado_en IS NULL AND correo_invalido_en IS NULL
         ORDER BY creado_en LIMIT $1 FOR UPDATE SKIP LOCKED)
       RETURNING id, nombre, email, token`,
      [presupuesto]
    );
    for (const invitado of rows) {
      try {
        await enviarInvitacion(invitado);
      } catch (err) {
        await pool.query('UPDATE invitados SET enviado_en = NULL WHERE id = $1', [invitado.id]);
        r.fallidos.push({ email: invitado.email, error: err.message });
        continue;
      }
      r.enviados += 1;
      await anotarEnvio(invitado.id, 'invitacion');
    }
  }
  const { rows: q } = await pool.query('SELECT count(*)::int AS n FROM invitados WHERE aprobado AND enviado_en IS NULL AND correo_invalido_en IS NULL');
  r.quedan = q[0].n;
  return r;
}

// Si algún correo falló, respondemos 422 para que el workflow salga en ROJO y GitHub avise.
// (No es 5xx a propósito: curl no reintenta, y no hace falta porque lo pendiente sale al día siguiente.)
const responder = (res, resultados, fallidos) => res.status(fallidos > 0 ? 422 : 200).json(resultados);

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 10, // 10 intentos por IP cada 15 min
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => res.status(429).render('admin-login', { error: 'Demasiados intentos. Espera 15 minutos y vuelve a probar.' }),
});

// ---------- Login / logout (para el panel humano) ----------

router.get('/login', (req, res) => {
  if (req.session && req.session.isAdmin) return res.redirect('/admin/dashboard');
  res.render('admin-login', { error: null });
});

router.post('/login', loginLimiter, (req, res, next) => {
  if (!claveCorrecta(req.body.password, clavePanel())) {
    return res.status(401).render('admin-login', { error: 'Clave incorrecta.' });
  }
  // Sesión nueva al entrar (evita que alguien "plante" una sesión antes del login)
  req.session.regenerate((err) => {
    if (err) return next(err);
    req.session.isAdmin = true;
    res.redirect('/admin/dashboard');
  });
});

router.post('/logout', mismoOrigen, (req, res) => {
  req.session.destroy(() => res.redirect('/admin/login'));
});

// ---------- Panel (protegido por sesión) ----------

router.get('/dashboard', requireAdminSession, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, nombre, email, telefono, token, estado, acompanantes, cupos, alergias, mensaje, cancion,
              aprobado, origen, enviado_en, respondido_en, registrado_en, recordatorios_enviados,
              correo_invalido_en, correo_error, correo_verificado_en
       FROM invitados ORDER BY nombre ASC`
    );

    // Pre-registros esperando aprobación (los más recientes primero). Solo los que ya
    // verificaron su correo: los demás todavía no demuestran que el correo es suyo.
    const porAprobar = rows
      .filter((r) => !r.aprobado && r.correo_verificado_en)
      .sort((a, b) => new Date(b.registrado_en || 0) - new Date(a.registrado_en || 0));
    const aprobados = rows.filter((r) => r.aprobado);
    const sinVerificar = rows.filter((r) => !r.aprobado && !r.correo_verificado_en).length;

    const conteo = aprobados.reduce(
      (acc, r) => {
        acc[r.estado] = (acc[r.estado] || 0) + 1;
        return acc;
      },
      { pendiente: 0, confirmado: 0, rechazado: 0 }
    );

    // Una invitación = una persona
    const totalAcompanantes = 0;
    const totalAsistentes = conteo.confirmado;
    const capacidadMaxima = aprobados.length;

    // Cuenta cuántas veces se repite cada alergia (para pasárselo resumido al catering)
    const alergiasContadas = {};
    aprobados.forEach((r) => {
      if (r.estado === 'confirmado' && r.alergias && r.alergias.trim()) {
        const key = r.alergias.trim();
        alergiasContadas[key] = (alergiasContadas[key] || 0) + 1;
      }
    });
    const alergias = Object.entries(alergiasContadas).map(([texto, veces]) => ({ texto, veces }));

    const invitados = aprobados.map((r) => ({ ...r, link: `${baseUrl()}/invitacion/${r.token}` }));

    const linkRegistro = process.env.REGISTRO_CODIGO ? `${baseUrl()}/registro/${process.env.REGISTRO_CODIGO}` : null;
    const correosInvalidos = aprobados.filter((r) => r.correo_invalido_en).length;

    res.render('admin-dashboard', {
      conteo, totalAcompanantes, totalAsistentes, capacidadMaxima, alergias, invitados, porAprobar, sinVerificar, linkRegistro, correosInvalidos,
      linkGeneral: `${baseUrl()}/`,
      responderAntes: evento().responderAntes,
    });
  } catch (err) {
    next(err);
  }
});

// ---------- Aprobar un pre-registro (protegido por sesión) ----------
// Lo pasa a la lista oficial. Si el envío masivo de invitaciones YA ocurrió,
// se le manda la suya en el momento (para que no se quede esperando).

router.post('/invitados/:id/aprobar', requireAdminSession, mismoOrigen, async (req, res, next) => {
  try {
    if (!UUID.test(req.params.id)) return res.status(404).json({ error: 'No existe ese invitado' });
    const r = await conCandado(() => aprobar(req.params.id), { esperar: false });
    if (r.ocupado) {
      // Hay un envío en lote corriendo: lo aprobamos sin enviar y el lote (o el de mañana) se la manda.
      const { rowCount } = await pool.query('UPDATE invitados SET aprobado = true, cupos = 0 WHERE id = $1 AND NOT aprobado AND correo_verificado_en IS NOT NULL', [req.params.id]);
      if (rowCount === 0) return res.status(404).json({ error: 'Ya no está pendiente (¿lo aprobó alguien más?)' });
      return res.json({ ok: true, enviada: false, aviso: 'Quedó aprobado. Su invitación sale con el envío que está en curso o con el de mañana.' });
    }
    if (r.status) return res.status(r.status).json(r.json);
    res.json(r.json);
  } catch (err) {
    next(err);
  }
});

// Aprueba un pre-registro y, si ya toca, le manda su invitación. Corre dentro del candado de envíos.
async function aprobar(id) {
  const enviarYa = (await envioMasivoActivo()) && (await presupuestoHoy()) > 0;

  // Aprobar y reservar el envío en la misma sentencia: el lote masivo ya no puede tomarlo.
  const { rows } = await pool.query(
    `UPDATE invitados SET aprobado = true, cupos = 0, enviado_en = CASE WHEN $2 THEN now() ELSE enviado_en END
     WHERE id = $1 AND NOT aprobado AND correo_verificado_en IS NOT NULL
     RETURNING id, nombre, email, token`,
    [id, enviarYa]
  );
  if (rows.length === 0) return { status: 404, json: { error: 'Ya no está pendiente (¿lo aprobó alguien más?)' } };

  if (!enviarYa) return { json: { ok: true, enviada: false } };
  try {
    await enviarInvitacion(rows[0]);
  } catch (err) {
    console.error('Aprobado, pero falló el envío de su invitación:', err.message);
    await pool.query('UPDATE invitados SET enviado_en = NULL WHERE id = $1', [rows[0].id]);
    return { json: { ok: true, enviada: false, aviso: 'Quedó aprobado, pero el correo falló. Saldrá solo mañana, o usa "Reenviar".' } };
  }
  await anotarEnvio(rows[0].id, 'invitacion');
  return { json: { ok: true, enviada: true } };
}

// ---------- Descartar un pre-registro (protegido por sesión) ----------
// Solo borra gente que NO estaba aprobada; a un invitado oficial no se le puede borrar desde aquí.

router.post('/invitados/:id/descartar', requireAdminSession, mismoOrigen, async (req, res, next) => {
  try {
    if (!UUID.test(req.params.id)) return res.status(404).json({ error: 'No existe ese invitado' });
    const { rowCount } = await pool.query('DELETE FROM invitados WHERE id = $1 AND NOT aprobado', [req.params.id]);
    if (rowCount === 0) return res.status(404).json({ error: 'Ya no está pendiente' });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ---------- Importar la lista de invitados desde un CSV (protegido por sesión) ----------
// El panel manda el archivo tal cual (bytes), así se detecta bien si viene en UTF-8 o en el
// formato de Excel en Windows. Devuelve el resumen: importados (con su link), saltados y por qué.

router.post('/importar', requireAdminSession, mismoOrigen,
  express.raw({ type: () => true, limit: '2mb' }),
  async (req, res, next) => {
    try {
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ error: 'No llegó ningún archivo.' });
      }
      const r = await importarCsv(req.body);
      if (r.error) return res.status(400).json({ error: r.error });
      res.json({
        ok: true,
        separador: r.separador === ';' ? 'punto y coma' : r.separador === '\t' ? 'tabulación' : 'coma',
        sinEncabezado: r.sinEncabezado,
        importados: r.importados.map((f) => ({ fila: f.fila, nombre: f.nombre, email: f.email, link: `${baseUrl()}/invitacion/${f.token}` })),
        aprobados: r.actualizados.map((f) => ({ fila: f.fila, nombre: f.nombre, email: f.email })),
        saltadas: r.saltadas,
        motivos: r.motivos,
      });
    } catch (err) {
      next(err);
    }
  });

// CSV de ejemplo (samples/invitados-ejemplo.csv) para probar la importación
router.get('/ejemplo.csv', requireAdminSession, (req, res) => {
  res.download(path.join(__dirname, '..', '..', 'samples', 'invitados-ejemplo.csv'), 'invitados-ejemplo.csv');
});

// ---------- Exportar a CSV (protegido por sesión) ----------

router.get('/exportar.csv', requireAdminSession, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT nombre, email, telefono, estado, alergias, mensaje, cancion, respondido_en, origen
       FROM invitados WHERE aprobado ORDER BY nombre ASC`
    );

    // Comillas para el CSV, y un apóstrofo delante de lo que Excel interpretaría como fórmula
    // (=, +, -, @): así un "mensaje" malicioso no se ejecuta al abrir el archivo.
    const escapar = (v) => {
      let t = String(v ?? '');
      if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
      return `"${t.replace(/"/g, '""')}"`;
    };
    // Fecha legible en hora de Panamá (ej. 05/10/2026, 13:56) en vez del formato largo de JavaScript
    const fecha = (d) => (d ? new Date(d).toLocaleString('es-ES', { timeZone: ZONA, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '');
    const encabezado = ['Nombre', 'Correo', 'Celular', 'Estado', 'Alergias', 'Mensaje', 'Canción', 'Respondió el', 'Origen'];
    const filas = rows.map((r) => [
      r.nombre, r.email, r.telefono, r.estado, r.alergias, r.mensaje, r.cancion, fecha(r.respondido_en),
      r.origen === 'registro' ? 'Pre-registro' : r.origen === 'enlace' ? 'Link general' : 'Lista',
    ].map(escapar).join(','));

    const csv = [encabezado.map(escapar).join(','), ...filas].join('\r\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="invitados-boda.csv"');
    // BOM para que Excel abra los acentos bien
    res.send('﻿' + csv);
  } catch (err) {
    next(err);
  }
});

// ---------- Reenviar invitación a UNA persona (protegido por sesión) ----------
// También sirve para PROBAR: créate como invitado y reenvíatela a ti. No dispara nada más.

router.post('/invitados/:id/reenviar', requireAdminSession, mismoOrigen, async (req, res, next) => {
  try {
    if (!UUID.test(req.params.id)) {
      return res.status(404).json({ error: 'No existe ese invitado' });
    }
    const r = await conCandado(async () => {
      if ((await presupuestoHoy()) <= 0) {
        return { status: 429, json: { error: `Ya se mandaron los ${LIMITE_DIA()} correos de hoy. Inténtalo mañana.` } };
      }
      const { rows } = await pool.query(
        'SELECT id, nombre, email, token, enviado_en, correo_invalido_en FROM invitados WHERE id = $1 AND aprobado',
        [req.params.id]
      );
      if (rows.length === 0) return { status: 404, json: { error: 'No existe ese invitado' } };
      if (rows[0].correo_invalido_en) {
        return { status: 409, json: { error: 'Este correo rebotó (no existe o no recibe correos). Corrígelo primero con "Corregir correo".' } };
      }
      await enviarInvitacion(rows[0]);
      // Si nunca la había recibido, queda como enviada. Si ya la tenía, no movemos la fecha
      // (así el reloj de los recordatorios no se reinicia).
      await pool.query('UPDATE invitados SET enviado_en = COALESCE(enviado_en, now()) WHERE id = $1', [rows[0].id]);
      await anotarEnvio(rows[0].id, 'invitacion');
      return { json: { ok: true } };
    }, { esperar: false });
    if (r.ocupado) return res.status(409).json({ error: 'Hay un envío de correos en curso. Inténtalo en unos minutos.' });
    res.status(r.status || 200).json(r.json);
  } catch (err) {
    next(err);
  }
});

// ---------- Corregir el correo de un invitado (protegido por sesión) ----------
// Para cuando un correo rebotó o estaba mal escrito. Mantiene su link y su respuesta,
// quita la marca de "correo inválido" y, si ya se le había enviado, se la manda de nuevo
// en el próximo envío automático (o con "Reenviar").

router.post('/invitados/:id/correo', requireAdminSession, mismoOrigen, async (req, res, next) => {
  try {
    if (!UUID.test(req.params.id)) return res.status(404).json({ error: 'No existe ese invitado' });
    const r = await revisarCorreo(req.body && req.body.email);
    if (!r.ok) return res.status(400).json({ error: r.error });
    const { rowCount } = await pool.query(
      `UPDATE invitados
       SET email = $2,
           enviado_en = CASE WHEN correo_invalido_en IS NOT NULL THEN NULL ELSE enviado_en END,
           correo_invalido_en = NULL, correo_error = NULL
       WHERE id = $1`,
      [req.params.id, r.email]
    );
    if (rowCount === 0) return res.status(404).json({ error: 'No existe ese invitado' });
    res.json({ ok: true, aviso: 'Correo corregido. La invitación le sale en el próximo envío automático, o usa "Reenviar" ahora.' });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Ese correo ya lo tiene otro invitado.' });
    next(err);
  }
});

// ---------- JSON crudo (para uso externo; requiere la clave en el header x-admin-key) ----------

router.get('/resumen', requireAdminKey, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT nombre, email, estado, alergias, mensaje, cancion, enviado_en, respondido_en
       FROM invitados WHERE aprobado ORDER BY nombre ASC`
    );
    const conteo = rows.reduce(
      (acc, r) => {
        acc[r.estado] = (acc[r.estado] || 0) + 1;
        return acc;
      },
      { pendiente: 0, confirmado: 0, rechazado: 0 }
    );
    res.json({ conteo, invitados: rows });
  } catch (err) {
    next(err);
  }
});

// ---------- Envío masivo inicial (lo llama el workflow programado, usa clave) ----------
// Solo a aprobados que todavía no la han recibido. Es seguro correrlo varias veces.
// ANTES de la fecha ENVIO_INVITACIONES no manda nada, salvo que se pida explícitamente
// con ?forzar=1 (el workflow manual lo hace solo si escribes ENVIAR al lanzarlo).

router.post('/enviar-invitaciones', requireAdminKey, async (req, res, next) => {
  try {
    const forzar = req.query.forzar === '1';
    if (respuestasCerradas()) {
      return res.json({ enviados: 0, fallidos: [], nota: 'El plazo para confirmar ya cerró: no se mandan invitaciones.' });
    }
    if (!yaEsHoraDeEnviar() && !forzar) {
      const f = fechaEnvio();
      return res.json({
        enviados: 0, fallidos: [],
        nota: f
          ? `Todavía no es la fecha de envío (${process.env.ENVIO_INVITACIONES}, hora de Panamá). No se mandó nada.`
          : 'ENVIO_INVITACIONES no está configurado. No se mandó nada (usa forzar=1 si de verdad quieres enviar).',
      });
    }
    if (forzar) {
      await pool.query("INSERT INTO ajustes (clave, valor) VALUES ('envio_masivo_hecho', now()::text) ON CONFLICT (clave) DO NOTHING");
    }
    const { presupuesto, resultados } = await conCandado(async () => {
      const presupuesto = await presupuestoHoy();
      return { presupuesto, resultados: await enviarInvitacionesPendientes(presupuesto) };
    });
    if (resultados.quedan > 0 && resultados.enviados + resultados.fallidos.length >= presupuesto) {
      resultados.nota = `Se alcanzó el tope de ${LIMITE_DIA()} correos por hoy. Las ${resultados.quedan} restantes salen solas en las mañanas siguientes.`;
    } else if (resultados.fallidos.length) {
      resultados.nota = `${resultados.fallidos.length} correos fallaron. Saldrán en el próximo intento automático (mañana 8:00) o con "Reenviar".`;
    }
    responder(res, resultados, resultados.fallidos.length);
  } catch (err) {
    next(err);
  }
});

// ---------- Recordatorios periódicos a quien no ha respondido (workflow diario, usa clave) ----------
// Le escribe a quien: está aprobado, ya recibió la invitación, sigue "pendiente",
// lleva menos de RECORDATORIO_MAXIMO recordatorios, y pasaron al menos
// RECORDATORIO_CADA_DIAS desde el último correo (invitación o recordatorio).
// Se detiene solo cuando llega la boda.

router.post('/enviar-recordatorios', requireAdminKey, async (req, res, next) => {
  try {
    const cadaDias = numeroEnv('RECORDATORIO_CADA_DIAS', numeroEnv('RECORDATORIO_DIAS', 7, { min: 1 }), { min: 1 });
    const maximo = numeroEnv('RECORDATORIO_MAXIMO', 3);
    if (respuestasCerradas()) {
      return res.json({ enviados: 0, fallidos: [], nota: 'El plazo para confirmar ya cerró: no se mandan invitaciones ni recordatorios.' });
    }
    // Último día en que se puede responder: la fecha límite (o, si no hay, el día antes de la boda)
    const ultimoDia = fechaLimite() || diaAntes(fechaBoda(), 1);
    // Aviso de cierre: RECORDATORIO_LIMITE_DIAS_ANTES días antes de la fecha límite (15 → 15 de enero)
    const diasCierre = numeroEnv('RECORDATORIO_LIMITE_DIAS_ANTES', 15);
    const diaAvisoCierre = fechaLimite() && diasCierre > 0 ? diaAntes(fechaLimite(), diasCierre) : null;

    const { resultados, invitaciones } = await conCandado(async () => {
      // 1) Si ya pasó la fecha de envío, primero las invitaciones que no alcanzaron a salir
      let presupuesto = await presupuestoHoy();
      let invitaciones = { enviados: 0, fallidos: [], quedan: 0 };
      if ((await envioMasivoActivo()) && presupuesto > 0) {
        invitaciones = await enviarInvitacionesPendientes(presupuesto);
        presupuesto -= invitaciones.enviados + invitaciones.fallidos.length;
      }

      // 2) Recordatorios con el presupuesto que quede. Se reservan antes de enviar (como arriba).
      const resultados = { invitaciones, enviados: 0, fallidos: [] };
      if (presupuesto > 0) {
        const { rows: pendientes } = await pool.query(
          `WITH sel AS (
             SELECT id, recordatorio_enviado_en AS antes FROM invitados
             WHERE aprobado
               AND estado = 'pendiente'
               AND enviado_en IS NOT NULL
               AND correo_invalido_en IS NULL
               AND recordatorios_enviados < $2
               AND GREATEST(enviado_en, recordatorio_enviado_en) < now() - make_interval(days => $1::int)
               AND (now() AT TIME ZONE '${ZONA}')::date <= $3::date
               -- el día que toca el aviso de cierre, ese aviso reemplaza al recordatorio normal
               AND NOT ($5::date IS NOT NULL AND (now() AT TIME ZONE '${ZONA}')::date >= $5::date AND recordatorio_limite_enviado_en IS NULL)
             ORDER BY GREATEST(enviado_en, recordatorio_enviado_en)
             LIMIT $4
             FOR UPDATE SKIP LOCKED)
           UPDATE invitados i
           SET recordatorio_enviado_en = now(), recordatorios_enviados = i.recordatorios_enviados + 1
           FROM sel WHERE i.id = sel.id
           RETURNING i.id, i.nombre, i.email, i.token, sel.antes`,
          [cadaDias, maximo, ultimoDia, presupuesto, diaAvisoCierre]
        );

        for (const invitado of pendientes) {
          try {
            await enviarRecordatorio(invitado);
          } catch (err) {
            await pool.query(
              'UPDATE invitados SET recordatorio_enviado_en = $2, recordatorios_enviados = recordatorios_enviados - 1 WHERE id = $1',
              [invitado.id, invitado.antes]
            );
            resultados.fallidos.push({ email: invitado.email, error: err.message });
            continue;
          }
          resultados.enviados += 1;
          await anotarEnvio(invitado.id, 'recordatorio');
        }
        presupuesto -= pendientes.length;
      }

      // 3) Aviso de cierre (una sola vez, desde mediados de enero): "confirma antes del 30 de enero".
      //    No cuenta para RECORDATORIO_MAXIMO. Lo que no alcance por el tope sale al día siguiente.
      resultados.avisoCierre = { enviados: 0, fallidos: [] };
      if (diaAvisoCierre && presupuesto > 0) {
        const { rows: porCerrar } = await pool.query(
          `WITH sel AS (
             SELECT id, recordatorio_enviado_en AS antes FROM invitados
             WHERE aprobado
               AND estado = 'pendiente'
               AND enviado_en IS NOT NULL
               AND enviado_en < now() - interval '2 days'
               AND correo_invalido_en IS NULL
               AND recordatorio_limite_enviado_en IS NULL
               AND (now() AT TIME ZONE '${ZONA}')::date >= $1::date
               AND (now() AT TIME ZONE '${ZONA}')::date <= $2::date
             ORDER BY enviado_en
             LIMIT $3
             FOR UPDATE SKIP LOCKED)
           UPDATE invitados i SET recordatorio_limite_enviado_en = now(), recordatorio_enviado_en = now()
           FROM sel WHERE i.id = sel.id
           RETURNING i.id, i.nombre, i.email, i.token, sel.antes`,
          [diaAvisoCierre, ultimoDia, presupuesto]
        );
        for (const invitado of porCerrar) {
          try {
            await enviarRecordatorio(invitado, { antesDelCierre: true });
          } catch (err) {
            await pool.query(
              'UPDATE invitados SET recordatorio_limite_enviado_en = NULL, recordatorio_enviado_en = $2 WHERE id = $1',
              [invitado.id, invitado.antes]
            );
            resultados.avisoCierre.fallidos.push({ email: invitado.email, error: err.message });
            continue;
          }
          resultados.avisoCierre.enviados += 1;
          await anotarEnvio(invitado.id, 'recordatorio_cierre');
        }
      }
      return { resultados, invitaciones };
    });

    responder(res, resultados, resultados.fallidos.length + invitaciones.fallidos.length + resultados.avisoCierre.fallidos.length);
  } catch (err) {
    next(err);
  }
});

// ---------- Recordatorio final, la semana antes, a quienes SÍ confirmaron (workflow diario, usa clave) ----------
// Una sola vez por invitado, en los RECORDATORIO_FINAL_DIAS_ANTES días previos a la boda
// (fechas en hora de Panamá; el mismo día de la boda ya no se manda).

router.post('/enviar-recordatorio-final', requireAdminKey, async (req, res, next) => {
  try {
    const diasAntes = numeroEnv('RECORDATORIO_FINAL_DIAS_ANTES', 7, { min: 1 });
    const resultados = await conCandado(async () => {
      const presupuesto = await presupuestoHoy();
      const resultados = { enviados: 0, fallidos: [] };

      if (presupuesto > 0) {
        const { rows: confirmados } = await pool.query(
          `UPDATE invitados SET recordatorio_final_enviado_en = now()
           WHERE id IN (
             SELECT id FROM invitados
             WHERE aprobado
               AND estado = 'confirmado'
               AND recordatorio_final_enviado_en IS NULL
               AND correo_invalido_en IS NULL
               AND (now() AT TIME ZONE '${ZONA}')::date >= $1::date - $2::int
               AND (now() AT TIME ZONE '${ZONA}')::date < $1::date
             LIMIT $3
             FOR UPDATE SKIP LOCKED)
           RETURNING id, nombre, email, token`,
          [fechaBoda(), diasAntes, presupuesto]
        );

        for (const invitado of confirmados) {
          try {
            await enviarRecordatorioFinal(invitado);
          } catch (err) {
            await pool.query('UPDATE invitados SET recordatorio_final_enviado_en = NULL WHERE id = $1', [invitado.id]);
            resultados.fallidos.push({ email: invitado.email, error: err.message });
            continue;
          }
          resultados.enviados += 1;
          await anotarEnvio(invitado.id, 'recordatorio_final');
        }
      }
      return resultados;
    });

    responder(res, resultados, resultados.fallidos.length);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
