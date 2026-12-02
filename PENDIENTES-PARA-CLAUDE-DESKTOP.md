> **DESACTUALIZADO (02/12/2026):** usa DEPLOY.md (lanzamiento) y CONTENIDO-PENDIENTE.md (datos de la novia).

# Boda RSVP: lo que falta para dejarla lista

> **Para Claude Desktop:** este archivo te lo paso para que me enseñes, paso a paso y en español, a terminar este proyecto. No me lo resumas todo de golpe: ve punto por punto, explícame *por qué* se hace cada cosa, dime exactamente dónde hacer clic o qué comando correr (uso Windows y PowerShell), y espera a que te confirme antes de pasar al siguiente. Si algo tiene riesgo (claves, borrar, publicar), avísame antes.

## Contexto

- **Qué es:** invitación de boda digital con confirmación de asistencia (RSVP). Cada invitado recibe por correo un link personal (con un `token` único), abre la invitación con su nombre y responde si asiste, alergias, canción y mensaje. Los novios lo administran desde un panel en `/admin/dashboard`.
- **Novios:** Joseline y Carlos. **Boda:** viernes 26 de febrero de 2027, Ciudad de Panamá.
- **Envío automático de invitaciones:** 12 de diciembre de 2026, 9:00 a.m. (hora de Panamá). **Todo tiene que estar listo antes de esa fecha.** (Hoy es 27 de octubre de 2026: quedan ~6 semanas.)
- **Carpeta:** `C:\Users\jonat\projects\boda-rsvp`
- **Tecnología:** Node.js + Express + plantillas EJS, base de datos Postgres en **Supabase**, correos por **Resend** (SMTP), envíos y recordatorios programados con **GitHub Actions**.
- **Archivos clave:**
  - `evento.config.js`: todos los datos del evento (horas, lugares, itinerario, preguntas).
  - `.env`: claves y configuración. **Es secreto: nunca se comparte ni se sube a GitHub.**
  - `public/img/` y `fotos-originales/`: fotos.
  - `.github/workflows/enviar-invitaciones.yml` y `recordatorios.yml`: los envíos automáticos.
  - `ENTREGA.md`: la lista técnica original de entrega.

## Lo que ya funciona

- El código está terminado: invitación, RSVP, panel, exportar a Excel, pre-registro por WhatsApp, recordatorios.
- El servidor arranca en local (`npm run dev` → `http://localhost:3000/admin/login`) y conecta con Supabase.
- Las 6 migraciones de la base de datos están aplicadas.

### Problemas que ya aparecieron (para que los entiendas)

1. **Supabase se pausa solo** si el proyecto no se usa por un tiempo (plan gratis). Hoy estaba pausado y hubo que reactivarlo. Si se pausa cerca del 12 de diciembre, el envío falla.
2. **La red Wi-Fi de la universidad ("Hw_Estudiantes 3") bloquea el puerto de la base de datos** (5432/6543). Desde ahí no conecta; con el hotspot del celular sí. Alternativa en esa red: una base Postgres local en el puerto 5433 (`boda_rsvp`), usando `$env:DATABASE_URL='postgres://postgres@localhost:5433/boda_rsvp'` antes de `npm run dev`.
3. **El correo no funciona todavía:** al arrancar sale `Invalid login: 535 Authentication credentials invalid`, porque falta la cuenta y la API key de Resend.

## Lo que falta

### 1. Datos que tienen que dar los novios (en `evento.config.js`)

- [ ] Hora de la ceremonia (`ceremonia.hora`) y de la recepción (`recepcion.hora`): hoy están vacías.
- [ ] Confirmar que los lugares son los reales: **Parroquia Ntra. Sra. del Carmen** (Calle 49, Bella Vista) y **Hacienda Los Almendros** (Vía Panamá–Chorrera, Km 12), y poner los links de Google Maps exactos.
- [ ] Horas de las 4 partes del itinerario (llegada, ceremonia, recepción, pista).
- [ ] `horaInicioCalendario` (formato 24 h, ej. `'16:00'`) para el archivo de calendario.
- [ ] `responderAntes`: fecha límite para confirmar.
- [ ] Respuestas de las preguntas frecuentes: ¿niños?, ¿parqueo?, ¿hoteles cercanos? (hoy dicen "Por confirmar").
- [ ] **Fotos reales.** Las actuales son de ejemplo. Van en `fotos-originales/` con el mismo nombre (`hero.jpg`, `manos.jpg`, `mesa.jpg`, `g1`–`g5.jpg`, `vestimenta/v1`–`v6.jpg`, `og.jpg` de 1200×630) y luego se corre `npm run imagenes`.
- [ ] Cambiar los textos `alt` de las fotos en `src/views/invitacion.ejs` (hoy describen las de ejemplo).
- [ ] Número de WhatsApp para dudas (`WHATSAPP_CONTACTO` en `.env`, formato `507XXXXXXXX`).
- [ ] Lista de invitados en Excel guardada como **CSV UTF-8** (nombre + correo). Ejemplo en `invitados.ejemplo.csv`.

### 2. Cuentas y claves

- [ ] **Cambiar las claves actuales** (`ADMIN_KEY`, `SESSION_SECRET` y la contraseña de la base de Supabase): estuvieron en un archivo que podía subirse. Se generan con:
      `node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"`
      La de Supabase: Project Settings → Database → Reset password (y actualizar `DATABASE_URL`).
- [ ] Poner un `REGISTRO_CODIGO` nuevo y largo (el anterior quedó escrito en `.env.example`).
- [ ] Borrar la copia vieja `..\boda-rsvp-secretos\.env.respaldo` cuando ya no haga falta.
- [ ] **Resend:** crear la cuenta, verificar un dominio propio (registros SPF, DKIM y DMARC en verde), y poner en `.env` la API key (`SMTP_PASS`, empieza con `re_`) y `SMTP_FROM` con ese dominio. *Pregunta pendiente: ¿qué dominio se usará?*
- [ ] **Hosting (Render o Railway):** crear el servicio web, cargar todas las variables de `.env.example`, con `NODE_ENV=production` y `BASE_URL` = la URL real, sin `/` al final (hoy apunta a localhost).
- [ ] **GitHub:** el proyecto **todavía no tiene Git**. Hay que inicializarlo, subirlo como repositorio **privado** y crear los secrets `ADMIN_URL`, `ADMIN_URL_RECORDATORIOS`, `ADMIN_URL_RECORDATORIO_FINAL` y `ADMIN_KEY`. Sin esto no corren los envíos ni los recordatorios. Revisar antes que `.gitignore` excluya `.env`.
- [ ] Supabase: activar respaldos automáticos y decidir cómo evitar que se pause antes del envío (por ejemplo, abrir el sitio o el panel cada pocos días, o un plan pago).

### 3. Prueba general (antes del 12 de diciembre)

- [ ] Al desplegar, los logs deben decir **"Base de datos al día (6 migraciones)"** y **"Conexión con el servidor de correo verificada"**.
- [ ] Importar la lista: `npm run importar -- lista.csv` y revisar omitidos y avisos.
- [ ] Crear un invitado de prueba con mi correo (Gmail y Outlook) y mandarlo con **Reenviar** desde el panel.
- [ ] Revisar que llegue a la bandeja principal (no a spam), que los acentos se vean bien y que el link abra.
- [ ] En el celular: abrir el sobre, confirmar, agregar al calendario y cambiar la respuesta.
- [ ] En el panel: ver la respuesta, exportar el CSV y abrirlo en Excel.
- [ ] Compartir el link por WhatsApp y comprobar que salga la foto de vista previa.
- [ ] Hacer un respaldo: `npm run respaldar C:\ruta\privada`.

### 4. Día del envío (12 de diciembre)

- [ ] 8:30 a.m.: abrir el sitio para que el servidor esté despierto.
- [ ] **No** disparar el workflow a mano: esperar al automático de las 9:00 a.m.
- [ ] Revisar en GitHub → Actions: `enviados`, `fallidos`, `quedan`.
- [ ] Revisar en Resend las entregas y los rebotes.
- [ ] Al día siguiente a las 8:00 salen solas las que no alcanzaron por el tope de 100 correos por día.

### 5. Después

- [ ] Borrar el bloque `schedule` de `enviar-invitaciones.yml` para que no se repita en 2027.
- [ ] Revisar GitHub → Actions de vez en cuando para confirmar que los recordatorios siguen activos (GitHub los apaga tras 60 días sin actividad en repos públicos).
- [ ] Semana del 19 de febrero: confirmar que salió el recordatorio final y pasar al catering el resumen de alergias del panel.

## Orden sugerido

1. Pedir ya a los novios los datos, las fotos y la lista (es lo que más tarda).
2. Mientras tanto: Git + GitHub privado → Resend con dominio → hosting.
3. Cambiar claves al configurar el hosting (así se ponen una sola vez).
4. Prueba general completa a más tardar a inicios de diciembre.

## Cómo quiero que me enseñes

- Empieza preguntándome en qué punto estoy y qué tengo ya (dominio, cuentas, datos de los novios).
- Un paso a la vez, con el comando o la ruta exacta.
- Si no sé un concepto (DNS, SPF/DKIM, secrets de GitHub, variables de entorno, workflow), explícamelo corto y con un ejemplo.
- Nunca me pidas que te pegue el contenido de `.env` ni mis claves.
