// Evento de calendario de la boda: el mismo para el botón del sitio (/boda.ics),
// el adjunto de los correos y el link de Google Calendar.
const { baseUrl, evento } = require('./util');

const esc = (t) => String(t).replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n');
const utc = (d) => d.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';

// Las líneas de un .ics no deben pasar de 75 bytes: las largas se parten (RFC 5545).
function plegar(linea) {
  const partes = [];
  let actual = '';
  for (const c of linea) {
    if (Buffer.byteLength(actual + c) > (partes.length ? 74 : 75)) { partes.push(actual); actual = ''; }
    actual += c;
  }
  partes.push(actual);
  return partes.join('\r\n ');
}

// Inicio y fin: con hora → 6 horas desde horaInicioCalendario; sin hora → todo el día.
function fechas(ev) {
  const hora = (ev.horaInicioCalendario || '').trim();
  if (/^\d{1,2}:\d{2}$/.test(hora)) {
    const inicio = new Date(ev.inicioIso);
    return { conHora: true, inicio, fin: new Date(inicio.getTime() + 6 * 60 * 60 * 1000) };
  }
  const dia = ev.fecha.replace(/-/g, '');
  const sig = new Date(`${ev.fecha}T12:00:00Z`);
  sig.setUTCDate(sig.getUTCDate() + 1);
  return { conHora: false, dia, diaFin: sig.toISOString().slice(0, 10).replace(/-/g, '') };
}

function textos(ev, link) {
  const lugar = ev.lugarCompleto;
  let detalle = `Ceremonia y recepción: ${ev.lugar.nombre}, ${ev.horaTexto}.\nCómo llegar: ${ev.lugar.mapa}\n${ev.lugar.estacionamiento}`;
  if (ev.soloAdultos) detalle += '\nCelebración solo para adultos.';
  if (link) detalle += `\nTu invitación: ${link}`;
  return { titulo: `Boda de ${ev.pareja}`, lugar, detalle };
}

/**
 * Contenido del archivo .ics, con avisos del propio calendario (así el celular
 * le recuerda la boda al invitado aunque no abra los correos).
 * @param {{link?: string}} [opciones] link personal del invitado para la descripción
 */
function ics({ link } = {}) {
  const ev = evento();
  const f = fechas(ev);
  const t = textos(ev, link);
  const dominio = (baseUrl().replace(/^https?:\/\//, '').split(/[/:]/)[0]) || 'boda-rsvp';

  const lineas = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BodaRSVP//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    // UID fijo: si el invitado lo agrega dos veces (del correo y del sitio), el calendario no lo duplica
    `UID:boda-${ev.fecha}@${dominio}`,
    `DTSTAMP:${utc(new Date())}`,
    `SUMMARY:${esc(t.titulo)}`];
  if (f.conHora) lineas.push(`DTSTART:${utc(f.inicio)}`, `DTEND:${utc(f.fin)}`);
  else lineas.push(`DTSTART;VALUE=DATE:${f.dia}`, `DTEND;VALUE=DATE:${f.diaFin}`);
  lineas.push(`LOCATION:${esc(t.lugar)}`, `DESCRIPTION:${esc(t.detalle)}`);
  if (ev.lugar.mapa) lineas.push(`URL:${ev.lugar.mapa}`);

  // Avisos: 1 semana antes, 1 día antes y (si hay hora) 3 horas antes
  const avisos = [['-P7D', 'La boda es en una semana'], ['-P1D', 'La boda es mañana']];
  if (f.conHora) avisos.push(['-PT3H', 'La boda empieza en 3 horas']);
  for (const [cuando, texto] of avisos) {
    lineas.push('BEGIN:VALARM', 'ACTION:DISPLAY', `TRIGGER:${cuando}`, `DESCRIPTION:${esc(`${texto}: ${ev.pareja}`)}`, 'END:VALARM');
  }
  lineas.push('END:VEVENT', 'END:VCALENDAR');
  return lineas.map(plegar).join('\r\n') + '\r\n';
}

/** Link para agregar el evento directo en Google Calendar. */
function linkGoogle({ link } = {}) {
  const ev = evento();
  const f = fechas(ev);
  const t = textos(ev, link);
  const dates = f.conHora ? `${utc(f.inicio)}/${utc(f.fin)}` : `${f.dia}/${f.diaFin}`;
  const q = new URLSearchParams({ action: 'TEMPLATE', text: t.titulo, details: t.detalle, location: t.lugar, ctz: 'America/Panama' });
  return `https://calendar.google.com/calendar/render?${q}&dates=${dates}`;
}

module.exports = { ics, linkGoogle };
