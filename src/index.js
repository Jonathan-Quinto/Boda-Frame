require('dotenv').config();
const express = require('express');
const session = require('express-session');
const compression = require('compression');
const path = require('path');

// Si algo truena y nadie lo atrapa, se registra y el proceso se reinicia:
// seguir corriendo en un estado a medias es peor. El hosting lo vuelve a levantar solo.
process.on('unhandledRejection', (err) => {
  console.error('ERROR no atrapado (promesa):', err);
});
process.on('uncaughtException', (err) => {
  console.error('ERROR no atrapado (excepción):', err);
  process.exit(1);
});

const enProduccion = process.env.NODE_ENV === 'production';

// En producción, sin estas claves el sitio no es seguro: mejor no arrancar y avisar claro.
const faltan = ['DATABASE_URL', 'ADMIN_KEY', 'SESSION_SECRET'].filter((v) => !process.env[v]);
if (faltan.length && enProduccion) {
  console.error(`Faltan variables de entorno: ${faltan.join(', ')}. Revisa .env.example.`);
  process.exit(1);
}

const pool = require('./db');
const migrar = require('./migrar');
const { verificarCorreo } = require('./mailer');
const { baseUrl, evento, contactoWa, plazoCerrado, existeImagen } = require('./util');
const invitacionRoutes = require('./routes/invitacion');
const adminRoutes = require('./routes/admin');
const registroRoutes = require('./routes/registro');
const webhooksRoutes = require('./routes/webhooks');
const generalRoutes = require('./routes/general');
const calendario = require('./calendario');

const app = express();

// En producción (Render, Railway, etc.) la app vive detrás de UN proxy. Sin esto, todas
// las visitas parecen venir de la misma IP y el límite de intentos se volvería global.
// Si tu hosting tiene más saltos (ej. Cloudflare + Render), sube TRUST_PROXY a 2.
app.set('trust proxy', Number(process.env.TRUST_PROXY || 1));
app.disable('x-powered-by');

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Disponibles en todas las vistas: URL pública (vista previa de WhatsApp) y datos del evento.
app.locals.baseUrl = baseUrl();
app.locals.evento = evento();
app.locals.linkGoogleCalendar = calendario.linkGoogle();
// Para mostrar un marcador mientras no llegue una foto (lugar, tablero de vestimenta)
app.locals.existeImagen = existeImagen;
// Se calcula en cada visita: el formulario se cierra solo al pasar la fecha límite, sin reiniciar
app.use((req, res, next) => {
  res.locals.plazoCerrado = plazoCerrado();
  next();
});

// Cabeceras de seguridad básicas
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  if (enProduccion) res.setHeader('Strict-Transport-Security', 'max-age=15552000');
  next();
});

app.use(compression());
// Avisos de Resend (rebotes): van ANTES de los lectores de JSON porque la firma
// se comprueba sobre el cuerpo original, tal cual llegó.
app.use('/webhooks', webhooksRoutes);
app.use(express.urlencoded({ extended: true, limit: '20kb' }));
app.use(express.json({ limit: '20kb' }));
// Las imágenes y estilos se guardan 7 días en el celular del invitado: la segunda visita carga al instante.
app.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: enProduccion ? '7d' : 0 }));

// Librerías de animación (instaladas con npm, servidas desde aquí)
for (const [ruta, archivo] of [
  ['gsap.min.js', 'gsap/dist/gsap.min.js'], ['ScrollTrigger.min.js', 'gsap/dist/ScrollTrigger.min.js'],
  ['SplitText.min.js', 'gsap/dist/SplitText.min.js'], ['lenis.min.js', 'lenis/dist/lenis.min.js'],
]) {
  const completo = require.resolve(archivo);
  app.get(`/vendor/${ruta}`, (req, res) => res.sendFile(completo, { maxAge: enProduccion ? '30d' : 0 }));
}

// Sesiones del panel guardadas en Postgres: no se pierden al reiniciar el servidor.
const PgSession = require('connect-pg-simple')(session);
app.use(session({
  store: process.env.DATABASE_URL ? new PgSession({ pool, createTableIfMissing: true }) : undefined,
  name: 'boda.sid',
  secret: process.env.SESSION_SECRET || 'solo-para-desarrollo-local',
  resave: false,
  saveUninitialized: false,
  rolling: true, // la sesión vence tras 4 horas SIN usar el panel
  cookie: {
    maxAge: 1000 * 60 * 60 * 4,
    httpOnly: true,
    sameSite: 'lax',
    secure: enProduccion,
  },
}));

// Para que el hosting sepa si la app está viva (y para "despertarla" antes del envío).
app.get('/salud', (req, res) => res.json({ ok: true }));

// Archivo de calendario como enlace real (no generado en el navegador): así funciona también
// dentro de WhatsApp, Instagram y en iPhone, donde las descargas hechas con JavaScript fallan.
app.get('/boda.ics', (req, res) => {
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="boda.ics"');
  res.send(calendario.ics());
});

// Link general (el que se manda por WhatsApp): BASE_URL/
app.use('/', generalRoutes);
app.use('/invitacion', invitacionRoutes);
app.use('/admin', adminRoutes);
app.use('/registro', registroRoutes);

// Página no existe
app.use((req, res) => {
  res.status(404).render('no-encontrado', { contacto: contactoWa() });
});

// Atrapa cualquier error que un route handler mande con next(err).
// Al invitado le mostramos una página amable; al panel, un JSON que su JavaScript entiende.
app.use((err, req, res, next) => {
  console.error('Error en la petición:', err);
  if (res.headersSent) return next(err);
  if (req.originalUrl.startsWith('/admin') && req.method !== 'GET') {
    return res.status(500).json({ error: 'Algo falló en el servidor. Inténtalo de nuevo en un momento.' });
  }
  res.status(500).render('error', {
    titulo: 'Algo falló',
    mensaje: 'Tuvimos un problema guardando o mostrando esto. Inténtalo de nuevo en unos minutos.',
    volver: null,
    contacto: contactoWa(),
  });
});

const PORT = process.env.PORT || 3000;

// Primero pone la base de datos al día y luego arranca. Si las migraciones fallan,
// NO arranca: con la base a medias todo fallaría después con errores confusos.
migrar()
  .then((archivos) => {
    console.log(`Base de datos al día (${archivos.length} migraciones).`);
    app.listen(PORT, () => {
      console.log(`Servidor de la boda corriendo en http://localhost:${PORT}`);
      verificarCorreo()
        .then((msg) => console.log(msg))
        .catch((err) => console.error('OJO: el servidor de correo rechazó la conexión:', err.message));
    });
  })
  .catch((err) => {
    console.error('No se pudieron aplicar las migraciones:', err.message);
    process.exit(1);
  });
