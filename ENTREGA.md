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

- [x] Lugar: Summit Rainforest & Golf Resort (ceremonia y recepción), con mapa y "Cómo llegar" (27/11/2026)
- [x] Hora visible 4:30 p.m. (invitación, cuenta regresiva, correos, .ics). La real (5:00 p.m.) está en `interno` y no se muestra
- [x] Fecha límite 30/01/2027 (`FECHA_LIMITE_RSVP`); después el formulario se cierra. Aviso de cierre el 15/01
- [x] Solo adultos, estacionamiento, WhatsApp de Josi (6772-0192) y correos de contacto en el pie
- [x] Guía de vestimenta (sin verde, blanco, negro ni crema) con tablero Hombres/Mujeres
- [x] Importar la lista desde el panel (CSV: nombre, correo). Ejemplo en `samples/invitados-ejemplo.csv`
- [ ] Foto del lugar: guardar en `public/img/lugar/ceremonia.jpg` (mientras, sale un marcador)
- [ ] Tablero final de vestimenta de Josi: `public/img/vestimenta/hombre-1..4.jpg` y `mujer-1..4.jpg` (ver LEEME.txt)
- [ ] Horas del resto del itinerario (brindis, cena, pista)
- [ ] Hoteles cercanos (pregunta frecuente)
- [ ] ¿Avisos de cada respuesta a los novios? `NOTIFICAR_RESPUESTAS_A` (gasta del tope diario de correos)
- [ ] Revisar los textos alternativos (`alt`) de las fotos en `src/views/invitacion.ejs`

## 2. Cuentas y claves

- [x] Git iniciado y primer commit (24/11/2026). Las fotos originales y los `.csv` no se suben.
- [ ] **GitHub:** crear repo **privado** y subir. Secrets: `BASE_URL` y `ADMIN_KEY`
      (los envíos y recordatorios corren desde ahí). Pasos exactos en [DEPLOY.md](DEPLOY.md).
- [ ] **Cambiar las claves actuales** (`ADMIN_KEY`, `SESSION_SECRET`, contraseña de Supabase):
      `node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"`.
- [ ] **Resend:** cuenta, dominio verificado (SPF, DKIM, DMARC en verde), `SMTP_PASS` y `SMTP_FROM`.
- [ ] **Resend → Webhooks:** endpoint `BASE_URL/webhooks/resend` con `email.bounced` y
      `email.complained`; copiar el "Signing secret" a `RESEND_WEBHOOK_SECRET`.
- [ ] **Hosting (Render o Railway):** variables de `.env.example`, `NODE_ENV=production` y `BASE_URL` real.
- [ ] **Supabase:** respaldos automáticos y evitar que se pause (plan gratis se pausa por inactividad).

## 3. Prueba general

- [ ] Logs del hosting: "Base de datos al día (9 migraciones)" y "Conexión con el servidor de correo verificada".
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
