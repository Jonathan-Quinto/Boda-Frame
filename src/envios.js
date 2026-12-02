// Control de envíos compartido por el panel, los workflows y el correo de confirmación.
const pool = require('./db');
const { numeroEnv } = require('./util');

const ZONA = 'America/Panama';

// Tope de correos por día (el plan gratis de Resend permite 100/día; dejamos margen).
const LIMITE_DIA = () => numeroEnv('LIMITE_CORREOS_DIA', 95, { min: 1 });

// Cuántos correos le quedan "hoy" (día de Panamá) antes de llegar al tope.
async function presupuestoHoy() {
  const { rows } = await pool.query(
    `SELECT count(*)::int AS hoy FROM envios
     WHERE (enviado_en AT TIME ZONE $1)::date = (now() AT TIME ZONE $1)::date`,
    [ZONA]
  );
  return Math.max(0, LIMITE_DIA() - rows[0].hoy);
}

// Candado de envíos: solo un proceso a la vez puede mandar correos en lote. Así el tope diario
// se respeta aunque el workflow se dispare dos veces o coincidan invitaciones y recordatorios.
const CANDADO_ENVIOS = 727002;
async function conCandado(fn, { esperar = true } = {}) {
  const cliente = await pool.connect();
  try {
    if (esperar) {
      await cliente.query('SELECT pg_advisory_lock($1)', [CANDADO_ENVIOS]);
    } else {
      const { rows } = await cliente.query('SELECT pg_try_advisory_lock($1) AS ok', [CANDADO_ENVIOS]);
      if (!rows[0].ok) return { ocupado: true };
    }
    try {
      return await fn();
    } finally {
      await cliente.query('SELECT pg_advisory_unlock($1)', [CANDADO_ENVIOS]).catch(() => {});
    }
  } finally {
    cliente.release();
  }
}

const anotarEnvio = (invitadoId, tipo) =>
  pool.query('INSERT INTO envios (invitado_id, tipo) VALUES ($1, $2)', [invitadoId, tipo]).catch((err) => {
    console.error('No se pudo anotar el envío (el correo sí salió):', err.message);
  });

// Correo "¡Gracias por confirmar!" con el evento de calendario. Una sola vez por invitado,
// respetando el tope diario. Se llama después de responder al invitado, así no lo hace esperar.
async function mandarConfirmacion(token) {
  const { enviarConfirmacion } = require('./mailer');
  const r = await conCandado(async () => {
    if ((await presupuestoHoy()) <= 0) return null;
    const { rows } = await pool.query(
      `UPDATE invitados SET confirmacion_enviada_en = now()
       WHERE token = $1 AND aprobado AND estado = 'confirmado'
         AND confirmacion_enviada_en IS NULL AND correo_invalido_en IS NULL
       RETURNING id, nombre, email, token`,
      [token]
    );
    if (rows.length === 0) return null;
    try {
      await enviarConfirmacion(rows[0]);
    } catch (err) {
      await pool.query('UPDATE invitados SET confirmacion_enviada_en = NULL WHERE id = $1', [rows[0].id]);
      throw err;
    }
    await anotarEnvio(rows[0].id, 'confirmacion');
    return rows[0];
  }, { esperar: false });
  if (r && r.ocupado) console.warn('Confirmación no enviada: había un envío en lote en curso.');
}

// Correos de los novios que reciben un aviso cada vez que alguien responde (NOTIFICAR_RESPUESTAS_A,
// separados por coma). Vacío = sin avisos. Cada aviso cuenta para el tope diario de correos.
const correosPareja = () => (process.env.NOTIFICAR_RESPUESTAS_A || '')
  .split(/[,;\s]+/).map((c) => c.trim()).filter((c) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c));

// Aviso a los novios: "Fulano confirmó / no podrá ir". No hace esperar al invitado y,
// si se llegó al tope del día, simplemente no sale (la respuesta queda en el panel igual).
async function avisarPareja(token) {
  const destinos = correosPareja();
  if (!destinos.length) return;
  const { enviarAvisoPareja } = require('./mailer');
  await conCandado(async () => {
    if ((await presupuestoHoy()) <= 0) return;
    const { rows } = await pool.query(
      'SELECT id, nombre, email, estado, alergias, mensaje, cancion FROM invitados WHERE token = $1', [token]
    );
    if (!rows.length || rows[0].estado === 'pendiente') return;
    await enviarAvisoPareja(destinos, rows[0]);
    await anotarEnvio(rows[0].id, 'aviso_pareja');
  }); // espera su turno: suele coincidir con el correo de confirmación, que sale al mismo tiempo
}

module.exports = { ZONA, LIMITE_DIA, presupuestoHoy, conCandado, anotarEnvio, mandarConfirmacion, avisarPareja, correosPareja };
