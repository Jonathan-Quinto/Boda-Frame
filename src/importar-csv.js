// Importación de la lista de invitados desde un CSV (nombre, correo).
// La usan el panel (botón "Importar CSV") y el script `npm run importar`.
//
// Pensado para el CSV que sale de Excel en español:
//   - UTF-8 con o sin BOM (y, si no viene en UTF-8, lo lee como Windows-1252 sin dañar tildes ni ñ);
//   - separador coma o punto y coma (o tabulación);
//   - encabezados sin importar mayúsculas ni tildes: nombre/Nombre, correo/Correo/email/E-mail;
//   - nombres con coma entre comillas ("Pérez, Luis").
// Cada fila queda con su propio link (el token lo genera la base de datos).
const pool = require('./db');
const { dominioRecibeCorreo, CORRECCIONES } = require('./correo-check');

const MAX_FILAS = 2000;

// Bytes → texto. UTF-8 si se puede; si aparecen caracteres dañados, es Windows-1252 (Excel "CSV delimitado por comas").
function decodificar(entrada) {
  if (typeof entrada === 'string') return entrada.replace(/^﻿/, '');
  const utf8 = entrada.toString('utf8');
  const texto = utf8.includes('�') ? new TextDecoder('windows-1252').decode(entrada) : utf8;
  return texto.replace(/^﻿/, '');
}

// Separador: el que más aparece en la primera línea (fuera de comillas)
function detectarSeparador(linea) {
  const sinComillas = linea.replace(/"[^"]*"/g, '');
  const cuenta = (c) => sinComillas.split(c).length - 1;
  const opciones = [[';', cuenta(';')], [',', cuenta(',')], ['\t', cuenta('\t')]].sort((a, b) => b[1] - a[1]);
  return opciones[0][1] > 0 ? opciones[0][0] : ',';
}

// Parte una línea respetando comillas: "Pérez, Luis",luis@x.com → ['Pérez, Luis', 'luis@x.com']
function partirLinea(linea, sep) {
  const campos = [];
  let actual = '';
  let enComillas = false;
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i];
    if (enComillas) {
      if (c === '"' && linea[i + 1] === '"') { actual += '"'; i++; } else if (c === '"') enComillas = false;
      else actual += c;
    } else if (c === '"') enComillas = true;
    else if (c === sep) { campos.push(actual.trim()); actual = ''; } else actual += c;
  }
  campos.push(actual.trim());
  return campos;
}

// "Correo Electrónico" → "correo electronico"
const normalizar = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
// Espacios sobrantes (incluidos los de no separación que deja Excel)
const limpiarTexto = (s) => String(s ?? '').replace(/[ ​]/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Lee el CSV y devuelve las filas válidas y las descartadas, SIN tocar la base de datos.
 * @param {Buffer|string} entrada
 */
async function analizarCsv(entrada) {
  const lineas = decodificar(entrada).split(/\r\n|\n|\r/).map((l) => l.trimEnd()).filter((l) => l.trim().length > 0);
  if (lineas.length === 0) return { error: 'El archivo está vacío.' };

  const sep = detectarSeparador(lineas[0]);
  const encabezado = partirLinea(lineas[0], sep).map(normalizar);
  const col = (...nombres) => encabezado.findIndex((h) => nombres.some((n) => h === n || h.startsWith(`${n} `)));
  let iNombre = col('nombre', 'nombre completo', 'name', 'invitado');
  let iEmail = col('correo', 'correo electronico', 'email', 'e-mail', 'mail');

  let primera = 1;
  let sinEncabezado = false;
  if (iNombre === -1 || iEmail === -1) {
    // Sin encabezado reconocible: si la primera fila ya parece un invitado (trae un @), se asume nombre, correo
    if (lineas[0].includes('@')) {
      iNombre = 0; iEmail = 1; primera = 0; sinEncabezado = true;
    } else {
      return { error: 'No encontré las columnas "nombre" y "correo" en la primera fila del archivo.' };
    }
  }
  if (lineas.length - primera > MAX_FILAS) return { error: `El archivo tiene más de ${MAX_FILAS} filas. Pártelo en varios.` };

  const validas = [];
  const saltadas = [];
  const vistos = new Map(); // correo → fila donde apareció primero
  const porRevisar = [];

  for (let n = primera; n < lineas.length; n++) {
    const campos = partirLinea(lineas[n], sep);
    const fila = n + 1; // número de fila como lo ve Excel
    const nombre = limpiarTexto(campos[iNombre]).slice(0, 120);
    const crudo = limpiarTexto(campos[iEmail]);
    const email = crudo.replace(/\s+/g, '').toLowerCase();

    if (!nombre && !email) continue; // fila vacía (;;)
    if (!nombre) { saltadas.push({ fila, email: crudo, motivo: 'Falta el nombre' }); continue; }
    if (/[<>{}[\]=]/.test(nombre)) { saltadas.push({ fila, nombre, email: crudo, motivo: 'El nombre tiene símbolos raros' }); continue; }
    if (!email) { saltadas.push({ fila, nombre, motivo: 'Falta el correo' }); continue; }
    if (vistos.has(email)) { saltadas.push({ fila, nombre, email, motivo: `Correo repetido (ya está en la fila ${vistos.get(email)})` }); continue; }
    vistos.set(email, fila);
    porRevisar.push({ fila, nombre, email, crudo });
  }

  // Revisión de correos (formato, errores de dedo y que el dominio reciba correos), con el DNS
  // consultado una sola vez por dominio y varias filas a la vez para que no tarde.
  const porDominio = new Map();
  const revisar = async (email) => {
    const dominio = email.split('@')[1] || '';
    if (!porDominio.has(dominio)) porDominio.set(dominio, dominioRecibeCorreo(dominio));
    const recibe = await porDominio.get(dominio);
    return recibe === false
      ? { ok: false, email, error: `El dominio "${dominio}" no recibe correos` }
      : { ok: true, email };
  };
  const resultados = new Array(porRevisar.length);
  let siguiente = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (siguiente < porRevisar.length) {
      const i = siguiente++;
      const f = porRevisar[i];
      // El formato y los errores de dedo se revisan sin red; el dominio, con caché
      const local = await revisarCorreoLocal(f.email);
      resultados[i] = local.ok ? await revisar(f.email) : local;
    }
  }));
  porRevisar.forEach((f, i) => {
    const r = resultados[i];
    if (r.ok) validas.push({ fila: f.fila, nombre: f.nombre, email: f.email });
    else saltadas.push({ fila: f.fila, nombre: f.nombre, email: f.crudo, motivo: r.sugerencia ? `Correo mal escrito: ¿quisiste decir ${r.sugerencia}?` : r.error });
  });
  saltadas.sort((a, b) => a.fila - b.fila);

  return { separador: sep, sinEncabezado, validas, saltadas };
}

// Revisión sin red (formato y dominios mal escritos), con la misma lista de correo-check.
const FORMATO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
async function revisarCorreoLocal(email) {
  if (!FORMATO.test(email)) return { ok: false, email, error: 'Correo con formato inválido' };
  const [usuario, dominio] = email.split('@');
  if (CORRECCIONES[dominio]) {
    const sugerencia = `${usuario}@${CORRECCIONES[dominio]}`;
    return { ok: false, email, sugerencia, error: `¿Quisiste decir ${sugerencia}?` };
  }
  return { ok: true, email };
}

/**
 * Importa el CSV a la base de datos.
 * @param {Buffer|string} entrada contenido del archivo
 * @param {{actualizarExistentes?: boolean}} opciones
 *   actualizarExistentes = false (panel): si el correo ya estaba en la lista, la fila se salta y no se toca nada.
 *   actualizarExistentes = true (script): actualiza el nombre (NUNCA su link, su respuesta ni sus envíos).
 */
async function importarCsv(entrada, { actualizarExistentes = false } = {}) {
  const analisis = await analizarCsv(entrada);
  if (analisis.error) return analisis;
  const { validas, saltadas } = analisis;
  const importados = [];
  const actualizados = [];

  for (const f of validas) {
    const { rows: previos } = await pool.query('SELECT id, nombre, aprobado FROM invitados WHERE lower(email) = $1', [f.email]);
    if (previos.length) {
      if (actualizarExistentes || !previos[0].aprobado) {
        // Un pre-registro que aparece en la lista oficial queda aprobado
        await pool.query('UPDATE invitados SET nombre = $1, cupos = 0, acompanantes = 0, aprobado = true WHERE id = $2', [f.nombre, previos[0].id]);
        actualizados.push(f);
      } else {
        saltadas.push({ fila: f.fila, nombre: f.nombre, email: f.email, motivo: `Ya estaba en la lista (como "${previos[0].nombre}")` });
      }
      continue;
    }
    try {
      const { rows } = await pool.query(
        "INSERT INTO invitados (nombre, email, cupos, origen) VALUES ($1, $2, 0, 'lista') RETURNING token",
        [f.nombre, f.email]
      );
      importados.push({ ...f, token: rows[0].token });
    } catch (err) {
      if (err.code !== '23505') throw err;
      saltadas.push({ fila: f.fila, nombre: f.nombre, email: f.email, motivo: 'Ya estaba en la lista' });
    }
  }
  saltadas.sort((a, b) => a.fila - b.fila);

  // Resumen de motivos: "Correo repetido: 2", "Ya estaba en la lista: 5"…
  const motivos = {};
  saltadas.forEach((s) => {
    const clave = s.motivo.replace(/ \(.*\)$/, '').replace(/: ¿quisiste decir .*$/, '');
    motivos[clave] = (motivos[clave] || 0) + 1;
  });

  return { separador: analisis.separador, sinEncabezado: analisis.sinEncabezado, importados, actualizados, saltadas, motivos };
}

module.exports = { importarCsv, analizarCsv, partirLinea, detectarSeparador, decodificar };
