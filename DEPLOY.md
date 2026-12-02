# Lanzamiento a producción: lo que te toca a ti

Meta: **sitio en línea el domingo 6 de diciembre de 2026**. Las invitaciones salen el día que pongas
en `ENVIO_INVITACIONES` (hoy el workflow está programado para el **12/12 a las 9:00 a.m.**).

El código ya está listo y probado en local (pre-registro con verificación, invitación, RSVP,
CSV y recordatorios). Lo que sigue son cuentas, dominio y claves, y eso solo lo puedes hacer tú.
Ve en orden: cada paso usa lo del anterior.

> Generar una clave larga (PowerShell, en la carpeta del proyecto):
> `node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"`

---

## 0. GitHub (repo privado)

1. github.com → **New repository** → nombre `boda-rsvp` → **Private** → Create (sin README).
2. En PowerShell, dentro de `C:\Users\jonat\projects\boda-rsvp`:
   ```powershell
   git status            # no debe aparecer .env (está en .gitignore)
   git remote add origin https://github.com/<tu-usuario>/boda-rsvp.git
   git branch -M main
   git push -u origin main
   ```
3. Revisa en GitHub que **no** estén `.env`, `fotos-originales/` ni `fotos-novios-pcloud/`.

## 1. Dominio en Cloudflare

1. dash.cloudflare.com → crea la cuenta → **Domain Registration → Register Domains**.
2. Busca el nombre (ej. `joselineycarlos.com`) y cómpralo (~10-12 USD/año para .com). Activa la renovación automática.
3. Cloudflare queda como DNS del dominio automáticamente (no hay que cambiar nameservers).

## 2. Resend (correo): dominio verificado con SPF, DKIM y DMARC

1. resend.com → crea la cuenta → **Domains → Add Domain** → escribe tu dominio → región **North Virginia (us-east-1)**.
2. Resend te muestra los registros DNS. La forma fácil es el botón **"Auto configure" / Sign in to Cloudflare**, que los crea solos.
   Si lo haces a mano, en Cloudflare → tu dominio → **DNS → Records → Add record**, copia exactamente lo que diga Resend:
   - **MX** `send` → `feedback-smtp.us-east-1.amazonses.com`, prioridad 10 (rebotes)
   - **TXT** `send` → `v=spf1 include:amazonses.com ~all` (**SPF**)
   - **TXT** `resend._domainkey` → la clave larga `p=...` (**DKIM**)
3. Agrega tú el **DMARC** (Resend no lo crea): **TXT** nombre `_dmarc`, valor:
   `v=DMARC1; p=none; rua=mailto:<tu-correo>`
   (`p=none` solo observa; más adelante puedes subirlo a `quarantine`.)
4. En Resend toca **Verify DNS Records** y espera a que los tres digan **Verified** (minutos, a veces hasta 1 h).
5. **API Keys → Create API Key** → permiso **Sending access**, dominio: el tuyo → copia la clave (`re_...`). Solo se muestra una vez.
6. Prueba desde tu PC: pon en tu `.env` `SMTP_PASS=re_...` y `SMTP_FROM="Joseline & Carlos <boda@tudominio.com>"`, y corre:
   ```powershell
   npm run test-email -- tucorreo@gmail.com
   ```
   Debe decir "Conexión con el servidor de correo verificada" y llegarte un correo con asunto "[Prueba] Nos casamos…".
7. Ojo con el plan gratis de Resend: **100 correos al día y 3,000 al mes**. La app se frena sola en 95 por día (`LIMITE_CORREOS_DIA`).

## 3. Supabase: cambiar la contraseña de la base

Las claves viejas estuvieron en un archivo que podía subirse, así que hay que cambiarlas antes de publicar.

1. supabase.com → tu proyecto → **Project Settings → Database → Reset database password** → genera una nueva y guárdala.
2. **Connect** (arriba) → **Session pooler** → copia la URI (puerto 5432, usuario `postgres.<ref>`) y pon la contraseña nueva.
   Usa el *pooler* y **no** la "Direct connection": Render no tiene IPv6 y la directa no conecta. Tu base está en us-west-2, por eso `render.yaml` usa la región Oregón.
3. Actualiza `DATABASE_URL` en tu `.env` local con esa URI.
4. Genera también claves nuevas para `ADMIN_KEY`, `ADMIN_PASSWORD` y `SESSION_SECRET` (comando de arriba) y un `REGISTRO_CODIGO` nuevo si vas a usar el pre-registro.

## 4. Render: crear el servicio y cargar las variables

1. render.com → entra con GitHub → **New → Blueprint** → elige el repo `boda-rsvp`. Render lee `render.yaml`.
2. Te pide las variables marcadas como secretas. Llénalas:

   | Variable | Valor |
   |----------|-------|
   | `DATABASE_URL` | la URI del Session pooler (paso 3) |
   | `BASE_URL` | por ahora `https://boda-rsvp.onrender.com`; en el paso 5 la cambias por tu dominio |
   | `ADMIN_KEY` | clave nueva (la misma irá a GitHub) |
   | `ADMIN_PASSWORD` | contraseña del panel |
   | `SMTP_PASS` | la API key de Resend (`re_...`) |
   | `SMTP_FROM` | `Joseline & Carlos <boda@tudominio.com>` |
   | `SMTP_REPLY_TO` | el correo donde quieren recibir respuestas (ver CONTENIDO-PENDIENTE.md) |
   | `RESEND_WEBHOOK_SECRET` | lo llenas en el paso 6 (puedes dejarlo vacío al principio) |
   | `REGISTRO_CODIGO` | código del pre-registro (o vacío si no lo usan) |
   | `ENVIO_INVITACIONES` | **la pones tú**, ej. `2026-12-12T09:00` (hora de Panamá) |

   `SESSION_SECRET` se genera solo. `NODE_ENV=production`, `SMTP_HOST`, fechas y recordatorios ya vienen en `render.yaml`.
3. **Apply**. En **Logs** debe salir:
   - `Base de datos al día (10 migraciones).`
   - `Conexión con el servidor de correo verificada.`
   Si falta algo, el log lo dice claro ("No se puede arrancar: faltan o están mal estas variables…").
4. Abre `https://boda-rsvp.onrender.com/health` → debe responder `{"ok":true,"db":"ok",...}`.
5. El plan gratis **se duerme** tras 15 min sin visitas: la primera visita tarda ~1 minuto en despertar. Los workflows lo despiertan antes de enviar. Si quieres que nunca se duerma, el plan Starter cuesta 7 USD/mes.

## 5. Apuntar el dominio a Render

1. Render → tu servicio → **Settings → Custom Domains → Add** → `tudominio.com` y luego `www.tudominio.com`.
2. Cloudflare → DNS → **Add record**:
   - **CNAME** `@` → `boda-rsvp.onrender.com`
   - **CNAME** `www` → `boda-rsvp.onrender.com`
   - Nube en **gris (DNS only)** en los dos. Si la pones naranja (proxy), Render no puede emitir el certificado y tendrías que cambiar `TRUST_PROXY` a 2.
3. Vuelve a Render → **Verify**. En unos minutos sale el certificado (candado https).
4. Cambia `BASE_URL` en Render a `https://tudominio.com` (sin `/` al final) → **Save** (se redespliega solo).

## 6. Webhook de rebotes en Resend

1. Resend → **Webhooks → Add Endpoint** → URL `https://tudominio.com/webhooks/resend`.
2. Eventos: `email.bounced` y `email.complained`.
3. Copia el **Signing secret** (`whsec_...`) → Render → variable `RESEND_WEBHOOK_SECRET` → Save.

## 7. Secrets de GitHub (para los envíos automáticos)

1. GitHub → repo → **Settings → Secrets and variables → Actions → New repository secret**:
   - `BASE_URL` = `https://tudominio.com` (sin `/` al final)
   - `ADMIN_KEY` = **la misma** que en Render
2. Pestaña **Actions** → si pide habilitar workflows, acéptalo.
3. Prueba: **Recordatorios diarios → Run workflow**. Debe salir en verde (sin invitados pendientes envía 0, y está bien).
4. **No** corras "Enviar invitaciones" con `ENVIAR` para probar: le manda a todos los aprobados.
5. Si cambias la fecha del envío masivo, cambia **también** el cron de `.github/workflows/enviar-invitaciones.yml`
   (está en hora UTC: 9:00 a.m. de Panamá = 14:00 UTC) para que coincida con `ENVIO_INVITACIONES`.

## 8. Limpieza de claves viejas

- [ ] Borrar `..\boda-rsvp-secretos\.env.respaldo` cuando todo funcione.
- [ ] Confirmar que tu `.env` local ya tiene la contraseña nueva de Supabase.

---

## Pruebas en producción (antes del envío masivo)

Usa el **link general** (`https://tudominio.com/`) y, si lo usan, el de pre-registro (`/registro/<REGISTRO_CODIGO>`).

**Correo (uno por proveedor):** pre-regístrate y confirma con cada uno.
- [ ] **Gmail:** llega a Principal o Promociones (no a Spam). Abre el correo → ⋮ → **Mostrar original** → SPF, DKIM y DMARC en **PASS**.
- [ ] **Outlook / Hotmail:** revisa también **Correo no deseado**. Si cae ahí, márcalo como "No es correo no deseado".
- [ ] **iCloud:** llega y se ve bien en el Mail del iPhone.
- [ ] El código de 6 dígitos funciona, y el botón "Confirmar mi correo" también (en otro registro).
- [ ] Opcional: manda un `npm run test-email` a la dirección que da mail-tester.com → apunta a 9/10 o más.

**Flujo completo:**
- [ ] Panel `/admin/login` → aparece en "Por aprobar" → Aprobar → llega la invitación.
- [ ] Abrir la invitación desde el correo → responder **Sí** con alergias → llega "¡Confirmado!" con el evento de calendario.
- [ ] Panel → Exportar CSV → abre bien en Excel (acentos y alergias).
- [ ] El "Cómo llegar" abre Google Maps en el Summit.

**Celular:**
- [ ] Mandar el link por **WhatsApp**: sale la foto de vista previa.
- [ ] Abrirlo **dentro de WhatsApp** en Android y en iPhone: se ve bien, el formulario funciona y la cuenta regresiva corre.
- [ ] "Agregar al calendario" funciona en iPhone y Android.
- [ ] Volver a abrir el link en el mismo celular → sale el agradecimiento, no el formulario.

**Al final:** borra desde el panel (o en Supabase) los invitados de prueba antes del envío masivo, para no gastarles correos.
