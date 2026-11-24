# Entrega: lista para dejar el sitio publicado

El código está listo. Lo que queda son datos y cuentas que solo pueden poner los novios
o quien administre el sitio. Marca cada paso al terminarlo.

## Cómo funciona ahora (24/11/2026)

- **Un solo link** para todos: `BASE_URL/`. Se manda por WhatsApp.
- La persona abre la invitación, responde y en el último paso pone **nombre y correo**.
  El correo se revisa (errores de dedo como `gmail.con`, dominios que no existen, y se escribe dos veces).
- El celular queda **recordado**: si vuelve a abrir el link, ve su agradecimiento con lugar, fecha y hora.
- Si confirma, le llega un correo con la boda para **agregar al calendario** (con avisos 1 semana, 1 día y 3 horas antes).
- Si un correo **rebota**, queda marcado como inválido en el panel y no recibe más correos hasta corregirlo.
- La semana antes, a los confirmados les llega el **recordatorio final** (también con calendario).

## 1. Datos que tienen que dar los novios

Todo va en [evento.config.js](evento.config.js), salvo las fotos.

- [ ] Hora de la ceremonia y de la recepción
- [ ] Confirmar lugares y links de Google Maps
- [ ] Horas del itinerario
- [ ] Hora de inicio para el calendario (`horaInicioCalendario`, ej. `'16:00'`): sin ella el evento sale "todo el día" y sin el aviso de 3 horas antes
- [ ] Fecha límite para responder (`responderAntes`)
- [ ] Respuestas de preguntas frecuentes (niños, parqueo, hoteles)
- [ ] Fotos que siguen de ejemplo: `mesa.jpg` y `vestimenta/v1`–`v6`. Después, `npm run imagenes`
- [ ] Revisar los textos alternativos (`alt`) de las fotos en `src/views/invitacion.ejs`
- [ ] Número de WhatsApp para dudas (`WHATSAPP_CONTACTO`)
- [ ] Los cambios que pida la novia

## 2. Cuentas y claves

- [x] Git iniciado y primer commit (24/11/2026). Las fotos originales y los `.csv` no se suben.
- [ ] **GitHub:** crear repo **privado** y subir. Secrets: `ADMIN_URL_RECORDATORIOS`,
      `ADMIN_URL_RECORDATORIO_FINAL` y `ADMIN_KEY` (los recordatorios corren desde ahí).
- [ ] **Cambiar las claves actuales** (`ADMIN_KEY`, `SESSION_SECRET`, contraseña de Supabase):
      `node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"`.
- [ ] **Resend:** cuenta, dominio verificado (SPF, DKIM, DMARC en verde), `SMTP_PASS` y `SMTP_FROM`.
- [ ] **Resend → Webhooks:** endpoint `BASE_URL/webhooks/resend` con `email.bounced` y
      `email.complained`; copiar el "Signing secret" a `RESEND_WEBHOOK_SECRET`.
- [ ] **Hosting (Render o Railway):** variables de `.env.example`, `NODE_ENV=production` y `BASE_URL` real.
- [ ] **Supabase:** respaldos automáticos y evitar que se pause (plan gratis se pausa por inactividad).

## 3. Prueba general

- [ ] Logs del hosting: "Base de datos al día (8 migraciones)" y "Conexión con el servidor de correo verificada".
- [ ] Abrir el link en el celular (desde WhatsApp), responder "Sí" con tu correo de Gmail.
- [ ] Revisar que llegue el correo de confirmación (no en spam) y agregar la boda al calendario.
- [ ] Volver a abrir el link: debe salir el agradecimiento, no el formulario.
- [ ] Desde otro celular, poner el mismo correo: debe avisar y mandarte tu enlace por correo.
- [ ] Probar un correo mal escrito (`algo@gmail.con`): debe sugerir el correcto.
- [ ] En el panel: ver la respuesta, exportar CSV y abrirlo en Excel.
- [ ] Compartir el link por WhatsApp y comprobar que salga la foto de vista previa.
- [ ] Respaldo: `npm run respaldar C:\ruta\privada`.

## 4. Después

- [ ] Revisar GitHub → Actions de vez en cuando (recordatorios activos).
- [ ] Semana del 19 de febrero: confirmar que salió el recordatorio final y pasar al catering el resumen de alergias.
