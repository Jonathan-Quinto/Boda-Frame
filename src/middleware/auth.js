// Dos formas de autenticarse como administrador:
//
// 1) requireAdminSession: para las páginas del panel (dashboard, exportar, reenviar).
//    Se entra con el formulario de /admin/login, que guarda la sesión en una cookie.
//    Si no hay sesión, redirige al login en vez de tirar un error feo.
//
// 2) requireAdminKey: para los endpoints que llaman los workflows automáticos
//    (GitHub Actions no puede "iniciar sesión" con un formulario). La clave va
//    SOLO en el header x-admin-key: nunca en la URL, porque ahí queda guardada
//    en el historial del navegador y en los logs del hosting.
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');

// Compara claves sin filtrar pistas por el tiempo que tarda la comparación.
function claveCorrecta(recibida, esperada) {
  if (!esperada || typeof recibida !== 'string') return false;
  const a = crypto.createHash('sha256').update(recibida).digest();
  const b = crypto.createHash('sha256').update(esperada).digest();
  return crypto.timingSafeEqual(a, b);
}

// Contraseña del panel. Puede ser distinta de la clave de los workflows (ADMIN_PASSWORD);
// si no se define, se usa ADMIN_KEY como antes.
const clavePanel = () => process.env.ADMIN_PASSWORD || process.env.ADMIN_KEY;

function requireAdminSession(req, res, next) {
  if (req.session && req.session.isAdmin) {
    return next();
  }
  if (req.method !== 'GET') return res.status(401).json({ error: 'Tu sesión expiró. Vuelve a entrar al panel.' });
  return res.redirect('/admin/login');
}

// Frena a quien intente adivinar la clave de los workflows.
const keyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiados intentos.' },
});

function requireAdminKey(req, res, next) {
  keyLimiter(req, res, () => {
    if (!claveCorrecta(req.header('x-admin-key'), process.env.ADMIN_KEY)) {
      return res.status(401).json({ error: 'No autorizado' });
    }
    next();
  });
}

// Los POST del panel solo se aceptan si vienen del propio sitio (protección CSRF).
function mismoOrigen(req, res, next) {
  const origen = req.get('origin') || req.get('referer');
  if (!origen) return next(); // navegadores muy viejos no lo mandan; la cookie sameSite=lax ya protege
  try {
    if (new URL(origen).host === req.get('host')) return next();
  } catch (_) { /* origen mal formado */ }
  return res.status(403).json({ error: 'Petición rechazada.' });
}

module.exports = { requireAdminSession, requireAdminKey, mismoOrigen, claveCorrecta, clavePanel };
