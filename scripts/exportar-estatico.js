/**
 * Vista previa ESTÁTICA de la invitación (para GitHub Pages u otro hosting de archivos).
 *
 *   npm run exportar-estatico                      → carpeta vista-previa/
 *   npm run exportar-estatico -- https://usuario.github.io/repo   (URL final, para la foto de WhatsApp)
 *
 * Es solo para MIRAR el diseño (ej. que Josi la revise): no hay servidor ni base de datos,
 * así que el formulario de confirmación NO guarda nada; al enviarlo muestra un aviso.
 * Lleva <meta robots noindex> para que Google no la indexe.
 * No incluye el panel, ni claves, ni la lista de invitados.
 */
const fs = require('fs');
const path = require('path');
const ejs = require('ejs');

const urlFinal = String(process.argv[2] || '').trim().replace(/\/+$/, '');
process.env.BASE_URL = urlFinal; // util.baseUrl() lo usa para la imagen de vista previa (og:image)

const { evento, contactoWa, existeImagen } = require('../src/util');
const calendario = require('../src/calendario');

const RAIZ = path.join(__dirname, '..');
const SALIDA = path.join(RAIZ, 'vista-previa');
const PUBLICO = path.join(RAIZ, 'public');

// Archivos de public/ que NO van en la vista previa (panel de administración y restos)
const EXCLUIR = new Set(['admin.css', 'admin.js', 'styles.css']);

function copiarCarpeta(origen, destino) {
  fs.mkdirSync(destino, { recursive: true });
  for (const e of fs.readdirSync(origen, { withFileTypes: true })) {
    if (EXCLUIR.has(e.name) || e.name === 'LEEME.txt') continue;
    const o = path.join(origen, e.name);
    const d = path.join(destino, e.name);
    if (e.isDirectory()) copiarCarpeta(o, d);
    else fs.copyFileSync(o, d);
  }
}

// Rutas absolutas del sitio (/img/..., /vendor/..., /boda.css) → relativas, para que funcionen
// también dentro de una subcarpeta (usuario.github.io/repo/).
const relativizar = (t) => t
  .replace(/(["'(,\s])\/(img|vendor)\//g, '$1./$2/')
  .replace(/(["'])\/(boda\.(?:css|js|ics))/g, '$1./$2');

const AVISO_HTML = `
<div id="aviso-vista-previa" style="position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:99999;background:rgba(22,51,42,.9);color:#FAF3E7;font:11px/1.3 Montserrat,Arial,sans-serif;letter-spacing:.04em;padding:5px 12px;border-radius:20px;white-space:nowrap;pointer-events:none">
  VISTA PREVIA · no guarda respuestas
</div>
<script>
  // Vista previa: el formulario no se envía a ningún lado
  document.addEventListener('submit', function (e) {
    e.preventDefault();
    var b = document.getElementById('aviso-vista-previa');
    if (b) { b.textContent = 'Vista previa: en el sitio real aquí se guarda la confirmación.'; b.style.background = '#7A2E2E'; }
  }, true);
</script>`;

async function main() {
  fs.rmSync(SALIDA, { recursive: true, force: true });
  copiarCarpeta(PUBLICO, SALIDA);

  // Librerías de animación (en el servidor se sirven desde node_modules)
  fs.mkdirSync(path.join(SALIDA, 'vendor'), { recursive: true });
  for (const [nombre, archivo] of [
    ['gsap.min.js', 'gsap/dist/gsap.min.js'], ['ScrollTrigger.min.js', 'gsap/dist/ScrollTrigger.min.js'],
    ['SplitText.min.js', 'gsap/dist/SplitText.min.js'], ['lenis.min.js', 'lenis/dist/lenis.min.js'],
  ]) fs.copyFileSync(require.resolve(archivo), path.join(SALIDA, 'vendor', nombre));

  // CSS con rutas relativas
  const css = path.join(SALIDA, 'boda.css');
  fs.writeFileSync(css, fs.readFileSync(css, 'utf8').replace(/url\((['"]?)\/(img)\//g, 'url($1./$2/'));

  // Calendario
  fs.writeFileSync(path.join(SALIDA, 'boda.ics'), calendario.ics());

  // La invitación, tal como la ve un invitado que abre el link general por primera vez
  let html = await ejs.renderFile(path.join(RAIZ, 'src', 'views', 'invitacion.ejs'), {
    baseUrl: urlFinal,
    evento: evento(),
    linkGoogleCalendar: calendario.linkGoogle(),
    existeImagen,
    plazoCerrado: false,
    cspNonce: '',
    general: true,
    token: null,
    cerrado: false,
    invitado: { nombre: '', estado: 'pendiente' },
    datos: {},
    errores: {},
    aviso: null,
    pasoInicial: null,
    contacto: contactoWa(),
  }, { views: [path.join(RAIZ, 'src', 'views')] });

  html = relativizar(html)
    .replace(/ nonce=""/g, '')
    .replace(/action="\/#rsvp"/g, 'action="#rsvp"')
    .replace('</head>', '<meta name="robots" content="noindex, nofollow">\n</head>')
    .replace(/<\/body>(?![\s\S]*<\/body>)/, `${AVISO_HTML}\n</body>`);
  fs.writeFileSync(path.join(SALIDA, 'index.html'), html);

  // GitHub Pages: sin Jekyll (si no, ignora carpetas o archivos que empiezan con _)
  fs.writeFileSync(path.join(SALIDA, '.nojekyll'), '');
  fs.writeFileSync(path.join(SALIDA, 'robots.txt'), 'User-agent: *\nDisallow: /\n');

  const quedan = (html.match(/(?:src|href|srcset)="\/(?!\/)[^"]*"/g) || []);
  console.log(`Vista previa lista en ${SALIDA}${urlFinal ? ` (para ${urlFinal})` : ''}`);
  if (quedan.length) console.warn('OJO, rutas absolutas que quedaron:', quedan.slice(0, 5));
}

main().catch((err) => { console.error('No se pudo exportar:', err.message); process.exit(1); });
