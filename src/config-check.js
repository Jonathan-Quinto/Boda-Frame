// Revisa las variables de entorno al arrancar y muestra TODOS los problemas juntos,
// con un mensaje claro, en vez de fallar después a medio envío.
//
//  - En producción (NODE_ENV=production) un error detiene el arranque.
//  - En local solo DATABASE_URL es obligatoria; lo demás sale como aviso.
//
// Ver .env.example: ahí está cada variable explicada.

const VALORES_DE_EJEMPLO = [
  'cambia-esto', 'tu-api-key', 'usuario:clave@host', 'tudominio.com', 'tu-dominio.com', 'nombre_bd',
];
const esEjemplo = (v) => VALORES_DE_EJEMPLO.some((x) => String(v || '').includes(x));
const vacia = (nombre) => !String(process.env[nombre] || '').trim();

/**
 * @param {{ produccion?: boolean, soloCorreo?: boolean }} opciones
 * @returns {{ errores: string[], avisos: string[] }}
 */
function revisarConfig({ produccion = process.env.NODE_ENV === 'production', soloCorreo = false } = {}) {
  const errores = [];
  const avisos = [];
  // En producción lo "obligatorio" es error; en local, aviso.
  const falta = (msg) => (produccion ? errores : avisos).push(msg);
  const simulado = process.env.CORREO_SIMULADO === '1';

  // --- Correo ---
  if (simulado) {
    (produccion ? avisos : []).push('CORREO_SIMULADO=1: los correos NO salen de verdad. Quítalo en producción.');
  } else {
    for (const v of ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM']) {
      if (vacia(v)) falta(`Falta ${v} (correo). Sin esto no salen invitaciones ni códigos de verificación.`);
      else if (esEjemplo(process.env[v])) falta(`${v} todavía tiene el valor de ejemplo de .env.example.`);
    }
    const from = process.env.SMTP_FROM || '';
    if (from && !/<[^\s@]+@[^\s@]+\.[^\s@>]+>|^[^\s@<]+@[^\s@]+\.[^\s@]+$/.test(from.trim())) {
      falta('SMTP_FROM debe ser un correo, ej. "Joseline & Carlos <boda@tudominio.com>".');
    }
  }

  // --- URL pública (links de los correos) ---
  const base = String(process.env.BASE_URL || '').trim();
  if (!base) falta('Falta BASE_URL (la dirección pública, ej. https://tu-dominio.com). Los links de los correos quedarían rotos.');
  else if (!/^https?:\/\/[^\s/]+/.test(base)) falta(`BASE_URL no parece una dirección web: "${base}".`);
  else if (produccion && (!base.startsWith('https://') || /localhost|127\.0\.0\.1/.test(base))) {
    errores.push(`En producción BASE_URL debe ser https y no localhost (ahora: ${base}).`);
  }

  if (soloCorreo) return { errores, avisos };

  // --- Base de datos: obligatoria siempre ---
  if (vacia('DATABASE_URL')) errores.push('Falta DATABASE_URL (la conexión a Postgres/Supabase).');
  else if (esEjemplo(process.env.DATABASE_URL)) errores.push('DATABASE_URL todavía tiene el valor de ejemplo de .env.example.');

  // --- Claves ---
  if (vacia('ADMIN_KEY')) falta('Falta ADMIN_KEY (la clave de los workflows de GitHub).');
  else if (esEjemplo(process.env.ADMIN_KEY) || process.env.ADMIN_KEY.length < 20) falta('ADMIN_KEY es muy corta o es la de ejemplo (mínimo 20 caracteres).');
  if (vacia('SESSION_SECRET')) falta('Falta SESSION_SECRET (firma la sesión del panel).');
  else if (esEjemplo(process.env.SESSION_SECRET) || process.env.SESSION_SECRET.length < 32) falta('SESSION_SECRET es muy corta o es la de ejemplo (mínimo 32 caracteres).');
  if (!vacia('ADMIN_PASSWORD') && process.env.ADMIN_PASSWORD.length < 10) avisos.push('ADMIN_PASSWORD es corta: usa al menos 10 caracteres.');
  if (!vacia('REGISTRO_CODIGO') && process.env.REGISTRO_CODIGO.length < 12) avisos.push('REGISTRO_CODIGO es corto y fácil de adivinar: usa al menos 12 caracteres.');

  // --- Opcionales recomendadas ---
  if (produccion && vacia('RESEND_WEBHOOK_SECRET')) avisos.push('Sin RESEND_WEBHOOK_SECRET los correos que reboten no se marcan como inválidos.');

  // ENVIO_INVITACIONES la pone la persona a cargo: aquí solo se revisa el formato.
  const envio = String(process.env.ENVIO_INVITACIONES || '').trim();
  if (!envio) avisos.push('ENVIO_INVITACIONES está vacío: el envío masivo solo saldrá si lo fuerzas a mano.');
  else if (!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(envio)) falta(`ENVIO_INVITACIONES tiene un formato raro ("${envio}"). Usa AAAA-MM-DDTHH:MM, ej. 2026-12-12T09:00.`);

  for (const v of ['FECHA_BODA', 'FECHA_LIMITE_RSVP']) {
    if (!vacia(v) && !/^\d{4}-\d{2}-\d{2}$/.test(process.env[v].trim())) falta(`${v} debe ir como AAAA-MM-DD (ahora: "${process.env[v]}").`);
  }
  for (const v of ['LIMITE_CORREOS_DIA', 'RECORDATORIO_CADA_DIAS', 'RECORDATORIO_MAXIMO', 'RECORDATORIO_FINAL_DIAS_ANTES', 'RECORDATORIO_LIMITE_DIAS_ANTES', 'REGISTRO_MAX_PENDIENTES', 'VERIFICACION_MINUTOS', 'TRUST_PROXY']) {
    if (!vacia(v) && !/^\d+$/.test(process.env[v].trim())) avisos.push(`${v} debería ser un número entero (ahora: "${process.env[v]}"). Se usará el valor por defecto.`);
  }

  return { errores, avisos };
}

// Imprime el resultado. Devuelve false si hay errores (quien llama decide si se detiene).
function mostrarRevision(r) {
  for (const a of r.avisos) console.warn(`AVISO de configuración: ${a}`);
  if (r.errores.length) {
    console.error('\n==== No se puede arrancar: faltan o están mal estas variables ====');
    for (const e of r.errores) console.error(` - ${e}`);
    console.error('Revisa .env.example (cada variable está explicada) y las variables del hosting.\n');
    return false;
  }
  return true;
}

module.exports = { revisarConfig, mostrarRevision };
