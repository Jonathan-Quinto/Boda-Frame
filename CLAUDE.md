# Boda RSVP

Invitación de boda digital con confirmación de asistencia por enlace personal (un `token` por invitado). Ver `README.md`.
- **Stack:** Node.js, plantillas EJS y SQL (`migrations/`). También `public/`, `scripts/` y `fotos-originales/`.

## Estado (18/10/2026)
- Último cambio: 12/10/2026. **No tiene Git.**
- Hay un respaldo en `../boda-rsvp-respaldo-2026-10-12` y una carpeta aparte, `../boda-rsvp-secretos`.
- **`.env` tiene claves:** no leerlo, no mostrarlo, no subirlo ni compartirlo.

## Fotos reales (12/11/2026)
- 6 fotos de la sesión de compromiso (link de pCloud) en `fotos-novios-pcloud/` (originales sin tocar).
- Reparto en `fotos-originales/`:
  - `hero` = _THL2955.
  - `hero-movil` = _THL3074. Es la portada en celular (<700px), con `<picture>` en `invitacion.ejs` y CSS en `boda.css`.
  - `manos` = recorte 4:5 de 3074.
  - `g1` = 2881, `g2` = 3150, `g3` = recorte vertical de 2955, `g4` = 3246, `g5` = 3326.
  - `og` = recorte de 2955.
- Siguen de ejemplo `mesa.jpg` y `vestimenta/v1-v6`.
- Las fotos de ejemplo y el `invitacion.ejs` anterior están en `../boda-rsvp-fotos-ejemplo/`.
- Pies de galería cambiados: "Frente al mar" → "Juntos" y "La fiesta" → "Para siempre". Los novios pueden cambiarlos.

## Datos de Josi (27/11/2026)
- Todo en `evento.config.js`: lugar Summit Rainforest & Golf Resort (mismo lugar ceremonia/recepción), hora visible 4:30 p.m.; la real 5:00 p.m. va en `interno` y `util.evento()` la quita (nunca debe llegar a vistas ni correos).
- Fecha límite 30/01/2027 (`FECHA_LIMITE_RSVP`): después, formulario cerrado (410) y sin invitaciones/recordatorios. Aviso de cierre único 15 días antes (`RECORDATORIO_LIMITE_DIAS_ANTES`, migración 009).
- Guía de vestimenta en `partials/vestimenta.ejs`; fotos del tablero `public/img/vestimenta/hombre-N.jpg` / `mujer-N.jpg` (si faltan, siluetas del color). Foto del lugar `public/img/lugar/ceremonia.jpg` (si falta, marcador).
- Importación CSV: `src/importar-csv.js` (panel `POST /admin/importar` y `npm run importar`). Ejemplo en `samples/`.
- Aviso a los novios por respuesta: `NOTIFICAR_RESPUESTAS_A` (vacío por defecto).
- `v1–v6.jpg` y `mesa.jpg` ya no se usan.
- Diseño (27/11): galería en carrusel automático (boda.js, se pausa al tocarla), vestimenta solo con colores prohibidos, foto del anillo recortada a las manos (respaldo del recorte anterior en el scratchpad de la sesión), sección "solo adultos" quitada (`soloAdultos: false`: aún no se sabe si van niños), banda de foto (g5) antes de preguntas, preguntas en papel claro, barra fija "Confirmar asistencia" en celular (`#barra-confirmar`), panel en tarjetas en celular. Sin horas "por confirmar" en el itinerario ni pregunta de hoteles.

## Reglas generales
- Responde en español, corto y directo. Windows + PowerShell.
- No hagas git push ni borres archivos sin preguntar.

## Cambios 29/11/2026
- Sobre y portada: **Carlos & Joseline** (él primero, pedido de Josi); firmas y pie siguen Joseline y Carlos.
- Vestimenta: 'Vestimenta formal', evitar negro, blanco, crema y verde (reservados para los novios). Texto en `vestimenta.nota`.
- Nueva sección `partials/regalos.ejs` (config `regalos`: Yappy 6772-0192 + Banco General ahorros) con botones Copiar; también en gracias si confirmó que va. No hay deep link de Yappy/BG a una cuenta.

## Producción (02/12/2026)
- Pre-registro con verificación de correo (código de 6 dígitos + link, migración 010). Solo los verificados van a "Por aprobar". Correos desechables rechazados (`correo-check.js`).
- `/health` (con BD), helmet + CSP con nonce (`res.locals.cspNonce` en los 3 scripts en línea: si agregas un `<script>` en línea o un recurso externo, súmalo en `src/index.js`), validación de variables al arrancar (`src/config-check.js`), `render.yaml`, `npm run test-email -- correo`.
- Workflows: secrets `BASE_URL` y `ADMIN_KEY`. Pasos para el usuario en `DEPLOY.md`; datos de Josi en `CONTENIDO-PENDIENTE.md`.
- Prueba local de punta a punta: base `boda_rsvp_prueba` (5433) + SMTP falso (smtp-server en el puerto 2525), con variables exportadas para que dotenv no use el .env real.
