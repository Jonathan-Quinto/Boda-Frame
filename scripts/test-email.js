/**
 * Manda UNA invitación de prueba con la configuración de correo actual (.env o variables del hosting).
 *
 *   npm run test-email -- tucorreo@gmail.com
 *
 * Sirve para probar Resend apenas tengas la API key: revisa la conexión SMTP, manda el correo
 * con asunto "[Prueba] Nos casamos — …" y muestra el error exacto si algo falla.
 *
 * - No toca la base de datos ni la lista de invitados.
 * - El botón del correo apunta a un link de ejemplo (BASE_URL/invitacion/0000…): al abrirlo
 *   sale "invitación no encontrada", y está bien, es solo para ver el correo.
 * - Resend sí lo cuenta en su límite diario (1 correo).
 */
require('dotenv').config();
const { revisarConfig, mostrarRevision } = require('../src/config-check');

async function main() {
  const destino = String(process.argv[2] || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(destino)) {
    console.error('Uso: npm run test-email -- tucorreo@ejemplo.com');
    process.exit(1);
  }

  // Solo revisa lo del correo (SMTP_* y BASE_URL), como si fuera producción.
  if (!mostrarRevision(revisarConfig({ produccion: true, soloCorreo: true }))) process.exit(1);

  const { verificarCorreo, enviarInvitacion } = require('../src/mailer');
  console.log(`Servidor SMTP: ${process.env.SMTP_HOST}:${process.env.SMTP_PORT || 587} · Remitente: ${process.env.SMTP_FROM}`);
  console.log(await verificarCorreo());

  await enviarInvitacion(
    { nombre: 'Invitado de prueba', email: destino, token: '00000000-0000-4000-8000-000000000000' },
    { prueba: true }
  );
  if (process.env.CORREO_SIMULADO === '1') {
    console.log('CORREO_SIMULADO=1: no salió nada de verdad. Quítalo para mandar el correo real.');
  } else {
    console.log(`Listo: invitación de prueba enviada a ${destino}. Revisa la bandeja de entrada, Spam y Promociones.`);
  }
}

main().catch((err) => {
  console.error('\nNo se pudo enviar el correo de prueba:');
  console.error(`  ${err.message}`);
  if (/535|Invalid login|auth/i.test(err.message)) console.error('  → Revisa SMTP_USER (para Resend es "resend") y SMTP_PASS (la API key, empieza con re_).');
  if (/domain|not verified|403/i.test(err.message)) console.error('  → El dominio de SMTP_FROM no está verificado en Resend todavía.');
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT/i.test(err.message)) console.error('  → No se pudo conectar: revisa SMTP_HOST/SMTP_PORT o tu red.');
  process.exit(1);
});
