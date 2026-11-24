# Entrega: lista para dejar el sitio publicado

El código está listo. Lo que queda son datos y cuentas que solo pueden poner los novios
o quien administre el sitio. Marca cada paso al terminarlo.

## 1. Datos que tienen que dar los novios

Todo va en [evento.config.js](evento.config.js), salvo las fotos.

- [ ] Hora de la ceremonia y de la recepción
- [ ] Confirmar lugares y links de Google Maps (hoy son de ejemplo)
- [ ] Horas del itinerario
- [ ] Respuestas de preguntas frecuentes (niños, parqueo, hoteles)
- [ ] Fecha límite para responder
- [ ] Hora de inicio para el calendario (`horaInicioCalendario`, ej. `'16:00'`)
- [ ] Fotos reales: portada, galería y `og.jpg` (vista previa de WhatsApp). Después, `npm run imagenes`
- [ ] Revisar los textos alternativos (`alt`) de las fotos en `src/views/invitacion.ejs`: hoy describen las fotos de ejemplo
- [ ] Número de WhatsApp para dudas (`WHATSAPP_CONTACTO`)
- [ ] Lista de invitados en Excel, guardada como **CSV UTF-8**

## 2. Cuentas y claves

- [ ] **Cambiar las claves actuales.** `ADMIN_KEY`, `SESSION_SECRET` y la contraseña de la base de
      datos de Supabase estuvieron en un archivo que podía subirse al repo. Genera claves nuevas con:
      `node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"`.
      La de Supabase se cambia en Project Settings → Database → Reset password.
- [ ] Nuevo `REGISTRO_CODIGO` largo (el anterior estaba escrito en `.env.example`).
- [ ] Copia vieja de la configuración: quedó fuera del proyecto, en `../boda-rsvp-secretos/.env.respaldo`.
      Bórrala cuando ya no la necesites.
- [ ] **Resend:** crear la cuenta, verificar el dominio (SPF, DKIM y DMARC en verde) y poner
      `SMTP_PASS` (la API key) y `SMTP_FROM` con ese dominio.
- [ ] **Hosting (Render o Railway):** crear el servicio y poner todas las variables de `.env.example`, con
      `NODE_ENV=production` y `BASE_URL` igual a la URL real (sin `/` al final).
- [ ] **GitHub:** subir el repo como **privado** y crear los secrets `ADMIN_URL`,
      `ADMIN_URL_RECORDATORIOS`, `ADMIN_URL_RECORDATORIO_FINAL` y `ADMIN_KEY`.
- [ ] Activar los respaldos automáticos de Supabase.

## 3. Prueba general (antes del 12 de diciembre)

- [ ] Al desplegar, los logs dicen "Base de datos al día (6 migraciones)" y "Conexión con el servidor de correo verificada".
- [ ] Importar la lista: `npm run importar -- lista.csv`. Revisar omitidos y avisos.
- [ ] Crear un invitado de prueba con tu correo (Gmail y Outlook) y mandarlo con **Reenviar** en el panel.
- [ ] Revisar que llegue a la bandeja principal (no spam), que el nombre tenga bien los acentos y que el link abra.
- [ ] En el celular: abrir el sobre, confirmar, agregar al calendario, cambiar la respuesta.
- [ ] En el panel: ver la respuesta, exportar el CSV y abrirlo en Excel.
- [ ] Compartir el link por WhatsApp y comprobar que salga la foto de vista previa.
- [ ] Hacer un respaldo: `npm run respaldar C:\ruta\privada`.

## 4. Día del envío (12 de diciembre)

- [ ] 8:30 a.m.: abrir el sitio para que el servidor esté despierto.
- [ ] **No** disparar el workflow a mano. Esperar al automático de las 9:00 a.m.
- [ ] Revisar el resultado en GitHub → Actions: `enviados`, `fallidos`, `quedan`.
- [ ] Revisar en Resend las entregas y los rebotes.
- [ ] Al día siguiente a las 8:00 salen solas las invitaciones que no alcanzaron por el tope diario.

## 5. Después

- [ ] Borrar el bloque `schedule` de `enviar-invitaciones.yml` para que no se repita en 2027.
- [ ] Entrar a GitHub → Actions de vez en cuando para confirmar que los recordatorios siguen activos.
- [ ] Semana del 19 de febrero: confirmar que salió el recordatorio final y pasar al catering el resumen de alergias del panel.
