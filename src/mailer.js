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

/**
 * Manda la invitación personalizada a un invitado.
 * @param {{nombre: string, email: string, token: string}} invitado
 */
async function enviarInvitacion(invitado) {
  const ev = evento();
  const link = linkDe(invitado);
  const nombre = escaparHtml(invitado.nombre);
  await mandar(invitado, {
    asunto: `Nos casamos — ${ev.pareja} 💍`,
    html: `
      <p style="font-style: italic; color:#54604F;">Querida/o ${nombre},</p>
      <h1 style="font-weight: 500;">Nos encantaría contar contigo</h1>
      <p>El ${ev.fechaLarga} nos casamos, y este enlace es solo tuyo: ahí encontrarás todos los detalles y podrás confirmar tu asistencia.</p>
      ${boton(link, 'Ver mi invitación')}`,
    texto: `Querida/o ${invitado.nombre}:\n\nEl ${ev.fechaLarga} nos casamos y nos encantaría contar contigo. En este enlace, que es solo tuyo, encontrarás todos los detalles y podrás confirmar tu asistencia:\n\n${link}\n\nCon cariño, ${ev.novia} y ${ev.novio}`,
  });
}

/**
 * Recordatorio para quien todavía no ha respondido.
 * @param {{nombre: string, email: string, token: string}} invitado
 */
async function enviarRecordatorio(invitado) {
  const ev = evento();
  const link = linkDe(invitado);
  await mandar(invitado, {
    asunto: `Aún esperamos tu respuesta — ${ev.pareja}`,
    html: `
      <p style="font-style: italic; color:#54604F;">Hola ${escaparHtml(invitado.nombre)},</p>
      <h1 style="font-weight: 500;">¿Nos acompañas?</h1>
      <p>Te escribimos porque aún no hemos recibido tu confirmación para nuestra boda. Nos encantaría contar contigo, y necesitamos organizar los últimos detalles con el número de invitados.</p>
      ${boton(link, 'Confirmar ahora')}`,
    texto: `Hola ${invitado.nombre}:\n\nAún no hemos recibido tu confirmación para nuestra boda del ${ev.fechaLarga}. Nos encantaría contar contigo. Puedes responder aquí:\n\n${link}\n\nCon cariño, ${ev.novia} y ${ev.novio}`,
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
      ${boton(link, 'Ver detalles otra vez')}
      ${botonesCalendario(invitado)}`,
    texto: `Hola ${invitado.nombre}:\n\n¡Ya casi es el día! Aquí tienes de nuevo todos los detalles (hora, ubicación y código de vestimenta):\n\n${link}\n\nNos vemos pronto, ${ev.novia} y ${ev.novio}`,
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
      <p>Ya guardamos tu lugar. Agrega la boda a tu calendario para que tu celular te la recuerde, y si algo cambia puedes actualizar tu respuesta en tu invitación.</p>
      ${botonesCalendario(invitado)}
      ${boton(link, 'Ver mi invitación')}`,
    texto: `Hola ${invitado.nombre}:\n\n¡Gracias por confirmar! Ya guardamos tu lugar para el ${ev.fechaLarga}.\n\nAgrégalo a Google Calendar: ${calendario.linkGoogle({ link })}\n\nTu invitación (por si algo cambia): ${link}\n\nCon cariño, ${ev.novia} y ${ev.novio}`,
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

module.exports = { enviarInvitacion, enviarRecordatorio, enviarRecordatorioFinal, enviarConfirmacion, enviarAcceso, verificarCorreo };
