// Recordar el dispositivo: después de responder, el celular guarda una cookie con el
// identificador del invitado. Si vuelve a abrir el link general, ve su agradecimiento
// con lugar, fecha y hora, en vez del formulario.
//
// Ojo: la cookie vive en ESE navegador. En otro celular (o si borra los datos del navegador)
// verá el formulario otra vez; si pone el mismo correo, no se duplica: se le manda su enlace.

const NOMBRE = 'boda_inv';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function leerDispositivo(req) {
  const crudo = req.headers.cookie || '';
  for (const parte of crudo.split(';')) {
    const [k, ...v] = parte.trim().split('=');
    if (k === NOMBRE) {
      const token = decodeURIComponent(v.join('=')).toLowerCase();
      return UUID.test(token) ? token : null;
    }
  }
  return null;
}

function recordarDispositivo(res, token) {
  res.cookie(NOMBRE, token, {
    maxAge: 400 * 24 * 60 * 60 * 1000, // ~13 meses (el máximo que aceptan los navegadores)
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  });
}

function olvidarDispositivo(res) {
  res.clearCookie(NOMBRE, { path: '/' });
}

module.exports = { leerDispositivo, recordarDispositivo, olvidarDispositivo };
