// Utilidades compartidas: datos del evento, URL pública y validaciones pequeñas.
const config = require('../evento.config');

// URL pública del sitio, siempre sin "/" al final (así nunca sale ".com//invitacion").
const baseUrl = () => (process.env.BASE_URL || '').trim().replace(/\/+$/, '');

// Fecha de la boda (AAAA-MM-DD): manda .env, y si no está, el archivo de configuración.
const fechaBoda = () => (process.env.FECHA_BODA || config.fecha).trim();

// Número desde .env con valor por defecto si viene vacío o mal escrito ("7d" → 7).
function numeroEnv(nombre, porDefecto, { min = 0 } = {}) {
  const n = Number(process.env[nombre]);
  if (!Number.isFinite(n) || process.env[nombre] === undefined || process.env[nombre] === '') return porDefecto;
  return Math.max(min, Math.floor(n));
}

// Para meter texto de usuarios dentro de HTML (correos).
function escaparHtml(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Datos del evento listos para las vistas y los correos.
function evento() {
  const fecha = fechaBoda();
  const [a, m, d] = fecha.split('-');
  const horaOPendiente = (h) => (h && h.trim()) || 'Hora por confirmar';
  return {
    ...config,
    fecha,
    fechaCorta: `${d} · ${m} · ${a}`,
    pareja: `${config.novia} & ${config.novio}`,
    responderAntes: (config.responderAntes || '').trim() || 'Por confirmar',
    ceremonia: { ...config.ceremonia, horaTexto: horaOPendiente(config.ceremonia.hora) },
    recepcion: { ...config.recepcion, horaTexto: horaOPendiente(config.recepcion.hora) },
    itinerario: config.itinerario.map((p) => ({ ...p, horaTexto: horaOPendiente(p.hora) })),
    // Para la cuenta regresiva del navegador: inicio del día (o la hora de la ceremonia) en Panamá
    inicioIso: `${fecha}T${(config.horaInicioCalendario || '00:00').trim()}:00-05:00`,
  };
}

module.exports = { baseUrl, fechaBoda, numeroEnv, escaparHtml, evento };
