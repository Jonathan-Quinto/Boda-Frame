/**
 * Aplica las migraciones de la carpeta migrations/, en orden (001, 002, 003...).
 *
 * Se corre solo cada vez que arranca el servidor. Cada archivo se aplica UNA sola vez:
 * la tabla schema_migrations recuerda cuáles ya corrieron. Un candado de Postgres evita
 * que dos copias del servidor (por ejemplo durante un deploy) las corran al mismo tiempo.
 *
 * También se puede correr a mano:  npm run migrar
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const pool = require('./db');

const CANDADO = 727001; // número cualquiera, solo identifica este candado

async function migrar() {
  const carpeta = path.join(__dirname, '..', 'migrations');
  const archivos = fs.readdirSync(carpeta).filter((f) => f.endsWith('.sql')).sort();
  const cliente = await pool.connect();
  try {
    await cliente.query('SELECT pg_advisory_lock($1)', [CANDADO]);
    await cliente.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (archivo TEXT PRIMARY KEY, aplicada_en TIMESTAMPTZ NOT NULL DEFAULT now())'
    );
    const { rows } = await cliente.query('SELECT archivo FROM schema_migrations');
    const hechas = new Set(rows.map((r) => r.archivo));
    for (const archivo of archivos) {
      if (hechas.has(archivo)) continue;
      const sql = fs.readFileSync(path.join(carpeta, archivo), 'utf8');
      try {
        await cliente.query('BEGIN');
        await cliente.query(sql);
        await cliente.query('INSERT INTO schema_migrations (archivo) VALUES ($1)', [archivo]);
        await cliente.query('COMMIT');
      } catch (err) {
        await cliente.query('ROLLBACK');
        err.message = `Migración ${archivo}: ${err.message}`;
        throw err;
      }
    }
    return archivos;
  } finally {
    await cliente.query('SELECT pg_advisory_unlock($1)', [CANDADO]).catch(() => {});
    cliente.release();
  }
}

module.exports = migrar;

// Uso directo: node src/migrar.js
if (require.main === module) {
  migrar()
    .then((archivos) => {
      console.log(`Migraciones al día: ${archivos.join(', ')}`);
      return pool.end();
    })
    .catch((err) => {
      console.error(err.message);
      process.exit(1);
    });
}
