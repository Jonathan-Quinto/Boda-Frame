// Utilidades compartidas: datos del evento, URL pública y validaciones pequeñas.
const fs = require('fs');
const path = require('path');
const config = require('../evento.config');

const PUBLICO = path.join(__dirname, '..', 'public');
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// URL pública del sitio, siempre sin "/" al final (así nunca sale ".com//invitacion").
const baseUrl = () => (process.env.BASE_URL || '').trim().replace(/\/+$/, '');

// Fecha de la boda (AAAA-MM-DD): manda .env, y si no está, el archivo de configuración.
const fechaBoda = () => (process.env.FECHA_BODA || config.fecha).trim();

// Último día para confirmar (AAAA-MM-DD): manda .env, y si no está, el archivo de configuración.
const fechaLimite = () => (process.env.FECHA_LIMITE_RSVP || config.fechaLimite || '').trim();

// Hoy en Panamá, AAAA-MM-DD
const hoyPanama = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Panama' });

// "2027-01-30" → "30 de enero de 2027"
function fechaEnTexto(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return '';
  return `${Number(m[3])} de ${MESES[Number(m[2]) - 1]} de ${m[1]}`;
}

// ¿Ya cerró el plazo para confirmar? (el último día todavía se puede)
function plazoCerrado() {
  const limite = fechaLimite();
  return /^\d{4}-\d{2}-\d{2}$/.test(limite) && hoyPanama() > limite;
}
const bodaYaPaso = () => hoyPanama() > fechaBoda();
// Ya no se aceptan respuestas: cerró el plazo o pasó la boda
const respuestasCerradas = () => plazoCerrado() || bodaYaPaso();

// Número de WhatsApp para el botón de dudas: manda .env, y si no está, el archivo de configuración.
const contactoWa = () => (process.env.WHATSAPP_CONTACTO || config.whatsapp || '').replace(/\D/g, '') || null;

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

// ¿Existe esta imagen en public/? (para mostrar un marcador mientras no llegue la foto)
const existeImagen = (ruta) => !!ruta && fs.existsSync(path.join(PUBLICO, ruta.replace(/^\/+/, '')));

// Datos del evento listos para las vistas y los correos.
// OJO: "interno" (la hora real de la ceremonia) se quita aquí: nunca llega a una página ni a un correo.
function evento() {
  const { interno, ...publico } = config;
  const fecha = fechaBoda();
  const [a, m, d] = fecha.split('-');
  const horaOPendiente = (h) => (h && h.trim()) || 'Hora por confirmar';
  const limite = fechaLimite();
  const lugarCompleto = `${config.lugar.nombre}, ${config.lugar.region}`;
  return {
    ...publico,
    fecha,
    fechaCorta: `${d} · ${m} · ${a}`,
    pareja: `${config.novia} & ${config.novio}`,
    horaTexto: horaOPendiente(config.hora),
    fechaLimite: limite,
    responderAntes: fechaEnTexto(limite) || 'Por confirmar',
    lugarCompleto,
    // Compatibilidad: ceremonia y recepción son el mismo lugar y a la misma hora visible
    ceremonia: { nombre: config.lugar.nombre, direccion: config.lugar.region, mapa: config.lugar.mapa, horaTexto: horaOPendiente(config.hora) },
    recepcion: { nombre: config.lugar.nombre, direccion: config.lugar.region, mapa: config.lugar.mapa, horaTexto: 'A continuación' },
    // Sin hora = no se muestra ninguna (nada de "por confirmar")
    itinerario: config.itinerario.map((p) => ({ ...p, horaTexto: (p.hora || '').trim() })),
    // Para la cuenta regresiva del navegador: la hora que ven los invitados (4:30 p.m.) en Panamá
    inicioIso: `${fecha}T${(config.horaInicioCalendario || '00:00').trim().padStart(5, '0')}:00-05:00`,
  };
}

module.exports = {
  baseUrl, fechaBoda, fechaLimite, fechaEnTexto, hoyPanama, plazoCerrado, bodaYaPaso, respuestasCerradas,
  contactoWa, numeroEnv, escaparHtml, existeImagen, evento,
};
