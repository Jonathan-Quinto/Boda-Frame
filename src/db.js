const { Pool } = require('pg');

// Un solo pool de conexiones para toda la app.
// DATABASE_URL viene del .env (ver .env.example)
const url = process.env.DATABASE_URL || '';
const esLocal = /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(url);

const pool = new Pool({
  connectionString: url,
  // La mayoría de proveedores gratuitos (Supabase, Neon, Railway) piden SSL.
  // DB_SSL_VERIFICAR=1 exige además un certificado válido (recomendado si tu proveedor lo soporta).
  ssl: esLocal ? false : { rejectUnauthorized: process.env.DB_SSL_VERIFICAR === '1' },
});

module.exports = pool;
