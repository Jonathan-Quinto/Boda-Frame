/**
 * Respaldo manual de la tabla de invitados a un archivo JSON local con fecha.
 * Úsalo antes de cambios grandes, o corre este script periódicamente
 * (puedes automatizarlo con otro workflow de GitHub Actions si quieres).
 *
 * Nota: Supabase también hace respaldos automáticos por su cuenta
 * (revisa Project Settings → Database → Backups), esto es una capa extra,
 * no un reemplazo.
 *
 * Uso:
 *   npm run respaldar
 *   npm run respaldar -- C:\ruta\a\otra\carpeta   (para guardarlo fuera del proyecto)
 *
 * OJO: el archivo trae correos, teléfonos y los links personales de cada invitado.
 * Guárdalo en un lugar privado (no en una carpeta compartida ni en el repo).
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const pool = require('../src/db');

async function main() {
  const { rows } = await pool.query('SELECT * FROM invitados ORDER BY nombre ASC');
  const { rows: envios } = await pool.query('SELECT * FROM envios ORDER BY enviado_en').catch(() => ({ rows: [] }));

  const carpeta = process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, '..', 'respaldos');
  fs.mkdirSync(carpeta, { recursive: true });

  const fecha = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const archivo = path.join(carpeta, `invitados-${fecha}.json`);

  fs.writeFileSync(archivo, JSON.stringify({ creado_en: new Date().toISOString(), invitados: rows, envios }, null, 2), { encoding: 'utf8', mode: 0o600 });

  console.log(`Listo. Respaldo de ${rows.length} invitados guardado en: ${archivo}`);
  await pool.end();
}

main().catch((err) => {
  console.error('Error al respaldar:', err);
  process.exit(1);
});
