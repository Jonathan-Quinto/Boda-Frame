// Revisa un correo ANTES de guardarlo, para que los recordatorios no reboten.
//
// Nadie puede saber al 100 % si un buzón existe sin mandarle un correo, así que se revisa:
//   1) el formato (que tenga @ y dominio);
//   2) errores de dedo en dominios conocidos (gmail.con → gmail.com);
//   3) que el dominio exista y reciba correos (registro MX en el DNS).
// Si el buzón no existe pero el dominio sí (ej. noexiste123@gmail.com), lo detecta
// después el rebote que avisa Resend (ver src/routes/webhooks.js).
const dns = require('dns').promises;

const FORMATO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Dominios mal escritos más comunes → dominio correcto
const CORRECCIONES = {
  'gmail.con': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.cm': 'gmail.com', 'gmail.om': 'gmail.com',
  'gmail.es': 'gmail.com', 'gmial.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gmaill.com': 'gmail.com',
  'gamil.com': 'gmail.com', 'gnail.com': 'gmail.com', 'gmail.comm': 'gmail.com', 'gmai.com': 'gmail.com',
  'hotmail.con': 'hotmail.com', 'hotmail.co': 'hotmail.com', 'hotmail.cm': 'hotmail.com',
  'hotmial.com': 'hotmail.com', 'hotmal.com': 'hotmail.com', 'homail.com': 'hotmail.com', 'hotmai.com': 'hotmail.com',
  'outlook.con': 'outlook.com', 'outlook.co': 'outlook.com', 'outlok.com': 'outlook.com', 'outloo.com': 'outlook.com',
  'yahoo.con': 'yahoo.com', 'yahoo.co': 'yahoo.com', 'yaho.com': 'yahoo.com', 'yahooo.com': 'yahoo.com',
  'icloud.con': 'icloud.com', 'iclod.com': 'icloud.com', 'icoud.com': 'icloud.com',
  'live.con': 'live.com', 'utp.ac.p': 'utp.ac.pa',
};

// El DNS puede tardar; si no responde en 4 s, no bloqueamos a la persona.
function conTiempo(promesa, ms = 4000) {
  return Promise.race([promesa, new Promise((_, no) => setTimeout(() => no(Object.assign(new Error('timeout'), { code: 'ETIMEOUT' })), ms))]);
}

// ¿El dominio recibe correos? true = sí · false = seguro que no · null = no se pudo comprobar
async function dominioRecibeCorreo(dominio) {
  try {
    const mx = await conTiempo(dns.resolveMx(dominio));
    // MX "nulo" (RFC 7505): el dominio declara que NO recibe correos
    if (mx.length === 0 || (mx.length === 1 && mx[0].exchange === '')) return false;
    return true;
  } catch (err) {
    if (err.code === 'ENOTFOUND' || err.code === 'ENODATA') {
      // Sin MX, el correo se entrega al registro A del dominio (si existe)
      try {
        await conTiempo(dns.resolve4(dominio));
        return true;
      } catch (e) {
        if (e.code === 'ENOTFOUND' || e.code === 'ENODATA') return false;
        return null;
      }
    }
    return null; // sin internet, DNS caído, etc.: no culpamos al invitado
  }
}

/**
 * @returns {Promise<{ok: boolean, email: string, error?: string, sugerencia?: string}>}
 */
async function revisarCorreo(entrada) {
  const email = String(entrada ?? '').trim().toLowerCase();
  if (!FORMATO.test(email)) return { ok: false, email, error: 'Revisa tu correo, parece que le falta algo.' };

  const [usuario, dominio] = email.split('@');
  const corregido = CORRECCIONES[dominio];
  if (corregido) {
    const sugerencia = `${usuario}@${corregido}`;
    return { ok: false, email, sugerencia, error: `¿Quisiste decir ${sugerencia}?` };
  }

  const recibe = await dominioRecibeCorreo(dominio);
  if (recibe === false) {
    return { ok: false, email, error: `Este correo no existe: el dominio "${dominio}" no recibe correos.` };
  }
  return { ok: true, email };
}

module.exports = { revisarCorreo, dominioRecibeCorreo, CORRECCIONES };
