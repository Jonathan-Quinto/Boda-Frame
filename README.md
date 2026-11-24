# Boda RSVP

Invitación de boda digital con confirmación de asistencia (RSVP) por enlace personal.
Cada invitado recibe por correo su propio link (con un identificador único, el `token`),
abre la invitación con su nombre en el sobre y confirma si asiste, sus alergias, una
canción y un mensaje para los novios. Sin login y sin escribir su nombre dos veces.

Los novios administran todo desde un **panel** (`/admin/dashboard`): quién confirmó,
alergias agrupadas para el catering, exportar a Excel, aprobar pre-registros y reenviar
invitaciones.

> ¿Vas a entregar o configurar el sitio? Lee primero **[ENTREGA.md](ENTREGA.md)**:
> es la lista paso a paso para dejarlo publicado.

## Cómo funciona

1. Cargas la lista de invitados (nombre + correo) desde un CSV, o la gente se
   pre-registra con un link que mandas por WhatsApp y tú la apruebas.
2. A cada invitado se le genera un `token` único e imposible de adivinar.
3. En la fecha y hora que elijas, un workflow de GitHub Actions envía los correos,
   respetando el tope diario del proveedor (lo que no alcance sale al día siguiente).
4. El invitado abre su link, ve la invitación y responde. Si algo cambia, vuelve al
   mismo link y actualiza.
5. Recordatorios automáticos a quien no ha respondido, y uno final a los confirmados
   la semana antes.

## Personalizar el evento

**Todos los datos del evento están en [evento.config.js](evento.config.js)**: nombres,
fecha, ciudad, ceremonia y recepción (con hora y link de Google Maps), itinerario,
preguntas frecuentes, fecha límite para responder y hashtag. Lo que diga "Por confirmar"
se muestra así hasta que lo cambies. Reinicia el servidor después de editarlo.

Las fotos están en `public/img/`. Para cambiarlas:

1. Pon las originales (las del fotógrafo) en `fotos-originales/`, con el mismo nombre
   (`hero.jpg`, `g1.jpg`, `vestimenta/v1.jpg`, …).
2. Corre `npm run imagenes`. Genera versiones livianas y una de 800 px para celulares.

| Archivo | Dónde sale | Formato recomendado |
|---|---|---|
| `hero.jpg` | Portada | Horizontal, 1600 px o más |
| `manos.jpg` | Junto a la carta | Horizontal 3:2 |
| `mesa.jpg` | Foto ancha en "Dónde y cuándo" | Horizontal 3:2 |
| `g1`–`g5.jpg` | Galería "Nuestros momentos" | g1–g3 verticales 2:3, g4–g5 horizontales 3:2 |
| `vestimenta/v1`–`v6.jpg` | Código de vestimenta | Verticales, 720 px |
| `og.jpg` | Vista previa al compartir por WhatsApp | 1200 × 630 exactos |

Los textos de los correos están en [src/mailer.js](src/mailer.js) y el código de
vestimenta en [src/views/partials/vestimenta.ejs](src/views/partials/vestimenta.ejs).

## Instalar y probar en local

```bash
npm install
cp .env.example .env   # y llena los valores
npm run dev
```

Abre `http://localhost:3000/admin/login`. Para ensayar sin mandar correos reales,
pon `CORREO_SIMULADO=1` en `.env`: los correos solo se imprimen en la terminal.

Las migraciones de la base de datos se aplican solas al arrancar (cada una una sola
vez). Para correrlas a mano: `npm run migrar`. Si agregas una nueva, usa el siguiente
número (`007_...sql`).

## Cargar invitados

CSV con columnas `nombre` y `email` (sale directo de Excel o Google Sheets):

```bash
npm run importar -- invitados.csv
```

- Una persona por fila: una pareja va en dos filas, cada una con su correo.
- Acepta `,` o `;`, archivos de Excel en UTF-8 o Windows-1252, y nombres con comas entre comillas.
- Avisa correos repetidos, inválidos o con dominios mal escritos (`gmail.con`).
- Se puede correr varias veces: si el correo ya existe, actualiza el nombre sin tocar su link ni su respuesta.

## Pre-registro

1. Define `REGISTRO_CODIGO` con algo largo y difícil de adivinar.
2. El link queda `BASE_URL/registro/<código>` y aparece en el panel con botón de copiar.
3. Quien lo llena queda en **Por aprobar**. Al aprobarlo:
   - antes de la fecha de envío, recibe su invitación con el envío programado;
   - después, se la manda en el momento.
4. Quien no está aprobado nunca recibe correos ni puede abrir una invitación.
   El formulario público tampoco puede modificar los datos de un invitado aprobado.

## Envío programado

`.github/workflows/enviar-invitaciones.yml` dispara el envío en la fecha del cron
(en **UTC**: hora de Panamá + 5). El servidor además comprueba `ENVIO_INVITACIONES`:
antes de esa fecha no manda nada.

- **Para probar**, créate como invitado y usa **Reenviar** en el panel. No uses el
  disparo manual del workflow: ese envía a todos.
- El disparo manual solo envía si escribes `ENVIAR` en el campo "confirmar".
- Nadie recibe la invitación dos veces, aunque el workflow se repita o coincida con
  una aprobación.
- Si algún correo falla, el workflow sale en rojo y GitHub te avisa.

Secrets del repo: `ADMIN_URL`, `ADMIN_URL_RECORDATORIOS`,
`ADMIN_URL_RECORDATORIO_FINAL` y `ADMIN_KEY`.

## Recordatorios

`.github/workflows/recordatorios.yml` corre todos los días a las 8:00 de Panamá:

- manda las invitaciones que no alcanzaron a salir por el tope diario;
- a quien no ha respondido, un recordatorio cada `RECORDATORIO_CADA_DIAS` días,
  hasta `RECORDATORIO_MAXIMO`;
- a los confirmados, un recordatorio final `RECORDATORIO_FINAL_DIAS_ANTES` días antes
  (nunca el mismo día de la boda).

Todo respeta `LIMITE_CORREOS_DIA`, que cuenta cada correo enviado.

## Panel de administración

`/admin/dashboard`, con la contraseña `ADMIN_PASSWORD` (o `ADMIN_KEY` si no la definiste):

- conteo de confirmados, pendientes y no asisten;
- alergias de los confirmados, agrupadas y contadas para el catering;
- buscador y filtros, copiar link, reenviar invitación;
- pre-registros por aprobar;
- exportar a CSV (abre bien en Excel, con acentos).

`GET /admin/resumen` devuelve los datos en JSON; requiere la clave en el header
`x-admin-key` (ya no se acepta en la URL).

## Seguridad

- Tokens UUID v4 imposibles de adivinar; los links sin aprobar no abren nada.
- Límite de intentos en login, RSVP (por invitación), pre-registro y endpoints de envío.
- Sesión del panel guardada en Postgres, cookie `httpOnly` + `secure` en producción,
  regenerada al entrar y vencida tras 4 horas sin uso. Los POST del panel verifican el origen.
- Nombres escapados en los correos; el CSV exportado neutraliza fórmulas de Excel.
- Cabeceras de seguridad (`nosniff`, `X-Frame-Options`, HSTS en producción).
- Ningún `.env*` se sube al repo (solo `.env.example`).
- Respaldo: `npm run respaldar [carpeta]`. El archivo trae datos personales y los links
  de cada invitado: guárdalo en un lugar privado. Activa también los respaldos de Supabase.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor local que se reinicia al guardar |
| `npm start` | Servidor de producción |
| `npm run migrar` | Aplica migraciones pendientes |
| `npm run importar -- archivo.csv` | Carga o actualiza invitados |
| `npm run respaldar [carpeta]` | Respaldo en JSON |
| `npm run imagenes` | Optimiza las fotos de `fotos-originales/` |
