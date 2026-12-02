/**
 * Carga (o actualiza) la lista de invitados desde un CSV, desde la terminal.
 * (Lo mismo se puede hacer desde el panel: botón "Importar" en /admin/dashboard.)
 *
 * Uso:
 *   npm run importar -- invitados.csv
 *
 * Formato (ver samples/invitados-ejemplo.csv): dos columnas con encabezado, en cualquier orden:
 *   nombre  → obligatorio
 *   correo  → obligatorio (también acepta "email")
 *
 * Acepta lo que sale de Excel en español: UTF-8 con BOM, punto y coma o coma, tildes y ñ,
 * encabezados con mayúsculas. Cada persona tiene su propia invitación (y su link).
 *
 * Diferencia con el panel: aquí, si el correo ya existe, se ACTUALIZA el nombre
 * (nunca su link, su respuesta ni si ya se le envió la invitación). El panel lo salta.
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const pool = require('../src/db');
const { importarCsv } = require('../src/importar-csv');

async function main() {
  const archivo = process.argv[2];
  if (!archivo) {
    console.error('Uso: npm run importar -- <archivo.csv>');
    process.exit(1);
  }
  const r = await importarCsv(fs.readFileSync(path.resolve(archivo)), { actualizarExistentes: true });
  if (r.error) {
    console.error(r.error);
    process.exit(1);
  }
  console.log(`Separador detectado: ${r.separador === '\t' ? 'tabulación' : `"${r.separador}"`}${r.sinEncabezado ? ' (sin encabezado: se asumió nombre, correo)' : ''}`);
  console.log(`\nListo. Nuevos: ${r.importados.length} · Actualizados: ${r.actualizados.length} · Saltados: ${r.saltadas.length}`);
  if (r.saltadas.length) {
    console.log('\nFilas que no se cargaron (revísalas en el archivo):');
    r.saltadas.forEach((s) => console.log(`  - fila ${s.fila}: ${s.nombre || ''} <${s.email || ''}> → ${s.motivo}`));
  }
  await pool.end();
}

main().catch((err) => {
  console.error('Error importando invitados:', err.message);
  process.exit(1);
});
