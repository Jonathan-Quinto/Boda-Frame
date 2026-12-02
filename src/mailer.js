const nodemailer = require('nodemailer');
const { baseUrl, escaparHtml, evento } = require('./util');
const calendario = require('./calendario');

// MODO PRUEBA: con CORREO_SIMULADO=1 los correos NO salen; solo se imprimen en la terminal.
// Útil para ensayar todo el flujo sin gastar envíos ni molestar a nadie.
const simulado = () => process.env.CORREO_SIMULADO === '1';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: Number(process.env.SMTP_PORT) === 465,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

// Revisa al arrancar que el usuario/clave del correo funcionen, para no enterarse el día del envío.
async function verificarCorreo() {
  if (simulado()) return 'Correo en modo simulado (CORREO_SIMULADO=1): no se enviará nada de verdad.';
  if (!process.env.SMTP_HOST) return 'OJO: falta configurar SMTP_HOST; no se podrán enviar correos.';
  await transporter.verify();
  return 'Conexión con el servidor de correo verificada.';
}

function envoltorio(contenidoHtml) {
  return `
    <div style="font-family: Georgia, serif; max-width: 480px; margin: 0 auto; padding: 24px 18px; color:#1D241E; font-size: 16px; line-height: 1.5;">
      ${contenidoHtml}
    </div>
  `;
}

function boton(link, texto) {
  return `<p style="margin: 28px 0;">
        <a href="${link}" style="background:#16332A; color:#FAF3E7; padding:14px 26px; text-decoration:none; border-radius:2px; display:inline-block;">${texto}</a>
      </p>
      <p style="font-size: 13px; color:#54604F; word-break: break-all;">Si el botón no funciona, copia y pega este link:<br>${link}</p>`;
}

async function mandar(invitado, { asunto, html, texto, conCalendario = false }) {
  const correo = {
    from: process.env.SMTP_FROM,
    to: invitado.email,
    subject: asunto,
    html: envoltorio(html),
    text: texto, // versión sin formato: mejora la entrega (menos spam) y la leen relojes y lectores de pantalla
  };
  if (process.env.SMTP_REPLY_TO) correo.replyTo = process.env.SMTP_REPLY_TO;
  // Evento de calendario dentro del correo: Gmail, Outlook y el Mail de iPhone muestran
  // "Agregar al calendario" ahí mismo, y el evento trae sus propios avisos.
  if (conCalendario) {
    correo.icalEvent = { filename: 'boda.ics', method: 'PUBLISH', content: calendario.ics({ link: linkDe(invitado) }) };
  }
  if (simulado()) {
    console.log(`[correo simulado] Para: ${invitado.email} · Asunto: ${asunto}${conCalendario ? ' · con evento de calendario' : ''}`);
    return;
  }
  await transporter.sendMail(correo);
}

const linkDe = (invitado) => `${baseUrl()}/invitacion/${invitado.token}`;

function botonesCalendario(invitado) {
  return `<p style="margin: 8px 0 0; font-size: 14px;">
        📅 <a href="${calendario.linkGoogle({ link: linkDe(invitado) })}" style="color:#16332A;">Agregar a Google Calendar</a>
        &nbsp;·&nbsp; <a href="${baseUrl()}/boda.ics" style="color:#16332A;">Agregar a iPhone / Outlook</a>
      </p>`;
}

// Fecha, hora y lugar en un bloque (todos los correos lo usan igual). La hora es la que ven los invitados.
function detallesHtml(ev) {
  return `<p style="margin: 18px 0; padding: 14px 16px; background:#F5EEE2; border-left: 3px solid #4A5530;">
        <b>${escaparHtml(ev.diaSemana)} ${escaparHtml(ev.fechaLarga)} · ${escaparHtml(ev.horaTexto)}</b><br>
        ${escaparHtml(ev.lugar.nombre)}<br>
        <span style="color:#54604F;">${escaparHtml(ev.lugar.region)}</span> ·
        <a href="${ev.lugar.mapa}" style="color:#16332A;">Cómo llegar</a>
      </p>`;
}
const detallesTexto = (ev) => `${ev.diaSemana} ${ev.fechaLarga}, ${ev.horaTexto}\n${ev.lugarCompleto}\nCómo llegar: ${ev.lugar.mapa}`;
const limiteTexto = (ev) => (ev.fechaLimite ? `Puedes confirmar hasta el ${ev.responderAntes}.` : '');
const adultosTexto = (ev) => (ev.soloAdultos ? 'Con cariño, la celebración es solo para adultos.' : '');

/**
 * Manda la invitación personalizada a un invitado.
 * @param {{nombre: string, email: string, token: string}} invitado
 */
async function enviarInvitacion(invitado, { prueba = false } = {}) {
  const ev = evento();
  const link = linkDe(invitado);
  const nombre = escaparHtml(invitado.nombre);
  await mandar(invitado, {
    asunto: `${prueba ? '[Prueba] ' : ''}Nos casamos — ${ev.pareja} 💍`,
    html: `
      <p style="font-style: italic; color:#54604F;">Querida/o ${nombre},</p>
      <h1 style="font-weight: 500;">Nos encantaría contar contigo</h1>
      <p>El ${ev.fechaLarga} nos casamos, y este enlace es solo tuyo: ahí encontrarás todos los detalles y podrás confirmar tu asistencia.</p>
      ${detallesHtml(ev)}
      <p>${limiteTexto(ev)} ${adultosTexto(ev)}</p>
      ${boton(link, 'Ver mi invitación')}`,
    texto: `Querida/o ${invitado.nombre}:\n\nEl ${ev.fechaLarga} nos casamos y nos encantaría contar contigo.\n\n${detallesTexto(ev)}\n\n${limiteTexto(ev)} ${adultosTexto(ev)}\n\nEn este enlace, que es solo tuyo, encontrarás todos los detalles y podrás confirmar tu asistencia:\n\n${link}\n\nCon cariño, ${ev.novia} y ${ev.novio}`,
  });
}

/**
 * Recordatorio para quien todavía no ha respondido.
 * @param {{nombre: string, email: string, token: string}} invitado
 */
async function enviarRecordatorio(invitado, { antesDelCierre = false } = {}) {
  const ev = evento();
  const link = linkDe(invitado);
  await mandar(invitado, {
    // El de mediados de enero avisa que el plazo está por cerrar
    asunto: antesDelCierre && ev.fechaLimite
      ? `Confirma antes del ${ev.responderAntes.replace(/ de \d{4}$/, '')} — ${ev.pareja}`
      : `Aún esperamos tu respuesta — ${ev.pareja}`,
    html: `
      <p style="font-style: italic; color:#54604F;">Hola ${escaparHtml(invitado.nombre)},</p>
      <h1 style="font-weight: 500;">¿Nos acompañas?</h1>
      <p>Te escribimos porque aún no hemos recibido tu confirmación para nuestra boda. Nos encantaría contar contigo, y necesitamos organizar los últimos detalles con el número de invitados.</p>
      ${ev.fechaLimite ? `<p><b>${limiteTexto(ev)}</b> Después de esa fecha el formulario se cierra.</p>` : ''}
      ${detallesHtml(ev)}
      ${boton(link, 'Confirmar ahora')}`,
    texto: `Hola ${invitado.nombre}:\n\nAún no hemos recibido tu confirmación para nuestra boda del ${ev.fechaLarga}. Nos encantaría contar contigo. ${limiteTexto(ev)}\n\nPuedes responder aquí:\n\n${link}\n\nCon cariño, ${ev.novia} y ${ev.novio}`,
  });
}

/**
 * Recordatorio final, la semana antes, solo para quienes ya confirmaron.
 * @param {{nombre: string, email: string, token: string}} invitado
 */
async function enviarRecordatorioFinal(invitado) {
  const ev = evento();
  const link = linkDe(invitado);
  await mandar(invitado, {
    asunto: `¡Ya casi! Detalles de la boda — ${ev.pareja}`,
    html: `
      <p style="font-style: italic; color:#54604F;">Hola ${escaparHtml(invitado.nombre)},</p>
      <h1 style="font-weight: 500;">¡Nos vemos muy pronto!</h1>
      <p>Ya casi es el día. Aquí tienes de nuevo todos los detalles (hora, ubicación y código de vestimenta) para que no se te olvide nada.</p>
      ${detallesHtml(ev)}
      <p>${escaparHtml(ev.lugar.estacionamiento)} Código de vestimenta: ${escaparHtml(ev.vestimenta.codigo.split('·').pop().trim())} (sin negro, blanco, crema ni verde).</p>
      ${boton(link, 'Ver detalles otra vez')}
      ${botonesCalendario(invitado)}`,
    texto: `Hola ${invitado.nombre}:\n\n¡Ya casi es el día!\n\n${detallesTexto(ev)}\n\n${ev.lugar.estacionamiento} Código de vestimenta: ${ev.vestimenta.codigo.split('·').pop().trim()} (sin negro, blanco, crema ni verde).\n\nTodos los detalles:\n${link}\n\nNos vemos pronto, ${ev.novia} y ${ev.novio}`,
    conCalendario: true,
  });
}

/**
 * "¡Gracias por confirmar!": sale una sola vez, cuando la persona dice que SÍ asiste.
 * Trae el evento de calendario (con avisos 1 semana, 1 día y 3 horas antes).
 * @param {{nombre: string, email: string, token: string}} invitado
 */
async function enviarConfirmacion(invitado) {
  const ev = evento();
  const link = linkDe(invitado);
  await mandar(invitado, {
    asunto: `¡Confirmado! Te esperamos el ${ev.fechaLarga} — ${ev.pareja}`,
    html: `
      <p style="font-style: italic; color:#54604F;">Hola ${escaparHtml(invitado.nombre)},</p>
      <h1 style="font-weight: 500;">¡Gracias por confirmar!</h1>
      <p>Ya guardamos tu lugar. Agrega la boda a tu calendario para que tu celular te la recuerde, y si algo cambia puedes actualizar tu respuesta en tu invitación${ev.fechaLimite ? ` hasta el ${ev.responderAntes}` : ''}.</p>
      ${detallesHtml(ev)}
      ${botonesCalendario(invitado)}
      ${boton(link, 'Ver mi invitación')}`,
    texto: `Hola ${invitado.nombre}:\n\n¡Gracias por confirmar! Ya guardamos tu lugar.\n\n${detallesTexto(ev)}\n\nAgrégalo a Google Calendar: ${calendario.linkGoogle({ link })}\n\nTu invitación (por si algo cambia): ${link}\n\nCon cariño, ${ev.novia} y ${ev.novio}`,
    conCalendario: true,
  });
}

/**
 * Alguien abrió el link general en otro celular y escribió un correo que ya había respondido.
 * Le mandamos a ESE correo su enlace, así solo el dueño del correo puede ver o cambiar la respuesta.
 * @param {{nombre: string, email: string, token: string}} invitado
 */
async function enviarAcceso(invitado) {
  const ev = evento();
  const link = linkDe(invitado);
  await mandar(invitado, {
    asunto: `Tu respuesta para la boda — ${ev.pareja}`,
    html: `
      <p style="font-style: italic; color:#54604F;">Hola ${escaparHtml(invitado.nombre)},</p>
      <h1 style="font-weight: 500;">Aquí está tu respuesta</h1>
      <p>Alguien (seguramente tú, desde otro celular) intentó responder de nuevo con este correo. Tu respuesta ya estaba guardada: con este botón puedes verla o cambiarla.</p>
      ${boton(link, 'Ver o cambiar mi respuesta')}
      <p style="font-size: 13px; color:#54604F;">Si no fuiste tú, ignora este correo: tu respuesta sigue igual.</p>`,
    texto: `Hola ${invitado.nombre}:\n\nAlguien intentó responder de nuevo con este correo. Tu respuesta ya estaba guardada; puedes verla o cambiarla aquí:\n\n${link}\n\nSi no fuiste tú, ignora este correo.\n\n${ev.novia} y ${ev.novio}`,
  });
}

/**
 * Verificación del correo en el pre-registro: código de 6 dígitos + link, los dos vencen.
 * @param {{nombre: string, email: string}} invitado
 * @param {{codigo: string, link: string, minutos: number}} v
 */
async function enviarVerificacion(invitado, { codigo, link, minutos }) {
  const ev = evento();
  const codigoSeparado = `${codigo.slice(0, 3)} ${codigo.slice(3)}`;
  await mandar(invitado, {
    asunto: `Tu código de verificación: ${codigo} — ${ev.pareja}`,
    html: `
      <p style="font-style: italic; color:#54604F;">Hola ${escaparHtml(invitado.nombre)},</p>
      <h1 style="font-weight: 500;">Confirma tu correo</h1>
      <p>Para recibir la invitación a nuestra boda, escribe este código en la página donde te registraste:</p>
      <p style="font-size: 32px; letter-spacing: 6px; font-weight: bold; margin: 18px 0; color:#16332A;">${codigoSeparado}</p>
      <p>O, si prefieres, toca este botón:</p>
      ${boton(link, 'Confirmar mi correo')}
      <p style="font-size: 13px; color:#54604F;">El código y el botón vencen en ${minutos} minutos. Si no fuiste tú, ignora este correo.</p>`,
    texto: `Hola ${invitado.nombre}:\n\nPara recibir la invitación a la boda de ${ev.pareja}, escribe este código en la página donde te registraste:\n\n${codigo}\n\nO abre este enlace:\n${link}\n\nEl código y el enlace vencen en ${minutos} minutos. Si no fuiste tú, ignora este correo.\n\n${ev.novia} y ${ev.novio}`,
  });
}

/**
 * Aviso a los novios cada vez que alguien responde (solo si NOTIFICAR_RESPUESTAS_A tiene correos).
 * @param {string[]} destinos
 * @param {{nombre: string, email: string, estado: string, alergias?: string, mensaje?: string, cancion?: string}} inv
 */
async function enviarAvisoPareja(destinos, inv) {
  const si = inv.estado === 'confirmado';
  const filas = [
    ['Correo', inv.email],
    si && inv.alergias ? ['Alergias', inv.alergias] : null,
    si && inv.cancion ? ['Canción', inv.cancion] : null,
    inv.mensaje ? ['Mensaje', inv.mensaje] : null,
  ].filter(Boolean);
  await mandar({ email: destinos.join(', ') }, {
    asunto: `${si ? '✅' : '❌'} ${inv.nombre} ${si ? 'confirmó' : 'no podrá ir'}`,
    html: `
      <h1 style="font-weight: 500; font-size: 22px;">${escaparHtml(inv.nombre)} ${si ? 'confirmó que va' : 'avisó que no podrá ir'}</h1>
      ${filas.map(([k, v]) => `<p style="margin:4px 0;"><b>${k}:</b> ${escaparHtml(v)}</p>`).join('')}
      <p style="font-size: 13px; color:#54604F; margin-top: 20px;">La lista completa está en el panel: ${baseUrl()}/admin</p>`,
    texto: `${inv.nombre} ${si ? 'confirmó que va' : 'avisó que no podrá ir'}.\n\n${filas.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\nPanel: ${baseUrl()}/admin`,
  });
}

module.exports = { enviarAvisoPareja, enviarInvitacion, enviarVerificacion, enviarRecordatorio, enviarRecordatorioFinal, enviarConfirmacion, enviarAcceso, verificarCorreo };
