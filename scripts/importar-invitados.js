/**
 * Carga (o actualiza) la lista de invitados desde un CSV.
 *
 * Uso:
 *   npm run importar -- invitados.csv
 *   (o: node scripts/importar-invitados.js invitados.csv)
 *
 * Columnas (con encabezado, en cualquier orden):
 *   nombre   → obligatorio
 *   email    → obligatorio (también acepta "correo")
 *
 * Cada persona tiene su propia invitación: una pareja va en dos filas, cada una con su correo.
 * (Si el archivo trae otras columnas, como "cupos", se ignoran.)
 *
 * Ejemplo:
 *   nombre,email
 *   Pepito Pérez,pepito@example.com
 *   Pepita Gómez,pepita@example.com
 *
 * Detalles que resuelve solo:
 *   - Excel en español guarda los CSV con ";" en vez de ",": acepta los dos (y tabulaciones).
 *   - Si el archivo no viene en UTF-8 (Excel en Windows), lo lee igual sin dañar los acentos.
 *   - Correos repetidos dentro del mismo archivo y dominios mal escritos (gmail.con): los avisa.
 *   - Nombres con coma entre comillas ("Pérez, Luis") y la marca invisible (BOM) de Excel.
 *   - Correos con mayúsculas/espacios: Ana@Gmail.com y ana@gmail.com son la misma persona.
 *   - Si alguien se había pre-registrado y aparece en el CSV, queda aprobado.
 *   - Se puede correr varias veces: si el correo ya existe, actualiza el nombre
 *     (NUNCA toca su link, su respuesta ni si ya se le envió la invitación).
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const pool = require('../src/db');
const { revisarCorreo } = require('../src/correo-check');

// Lee el archivo como UTF-8; si trae caracteres dañados, es Windows-1252 (Excel "CSV delimitado por comas").
function leerTexto(ruta) {
  const bytes = fs.readFileSync(ruta);
  const utf8 = bytes.toString('utf8');
  if (!utf8.includes('�')) return utf8;
  console.log('El archivo no está en UTF-8; lo leo como Windows-1252 (formato típico de Excel).');
  return new TextDecoder('windows-1252').decode(bytes);
}

// Detecta el separador mirando la primera línea
function detectarSeparador(linea) {
  const cuenta = (c) => linea.split(c).length - 1;
  const opciones = [[';', cuenta(';')], [',', cuenta(',')], ['\t', cuenta('\t')]];
  opciones.sort((a, b) => b[1] - a[1]);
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
      if (c === '"' && linea[i + 1] === '"') { actual += '"'; i++; }
      else if (c === '"') enComillas = false;
      else actual += c;
    } else if (c === '"') enComillas = true;
    else if (c === sep) { campos.push(actual.trim()); actual = ''; }
    else actual += c;
  }
  campos.push(actual.trim());
  return campos;
}

// "Correo Electrónico" → "correo electronico"
const normalizar = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

async function main() {
  const archivo = process.argv[2];
  if (!archivo) {
    console.error('Uso: npm run importar -- <archivo.csv>');
    process.exit(1);
  }

  const contenido = leerTexto(path.resolve(archivo)).replace(/^﻿/, '');
  const lineas = contenido.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lineas.length < 2) {
    console.error('El archivo está vacío o solo tiene el encabezado.');
    process.exit(1);
  }

  const sep = detectarSeparador(lineas[0]);
  const encabezado = partirLinea(lineas[0], sep).map(normalizar);

  const col = (...nombres) => encabezado.findIndex((h) => nombres.some((n) => h === n || h.startsWith(n)));
  let iNombre = col('nombre', 'name');
  let iEmail = col('email', 'correo', 'e-mail', 'mail');

  // Sin encabezado reconocible: asumimos el orden nombre, email, y la primera fila ES un invitado
  let primera = 1;
  if (iNombre === -1 || iEmail === -1) {
    console.log('No reconocí los nombres de las columnas; asumo el orden: nombre, email (sin encabezado).');
    iNombre = 0; iEmail = 1;
    primera = 0;
  }

  console.log(`Separador detectado: ${sep === '\t' ? 'tabulación' : `"${sep}"`}`);

  let creados = 0;
  let actualizados = 0;
  const omitidos = [];
  const avisos = [];
  const vistos = new Map(); // correo → línea donde apareció primero

  for (let n = primera; n < lineas.length; n++) {
    const campos = partirLinea(lineas[n], sep);
    const nombre = (campos[iNombre] || '').replace(/\s+/g, ' ').trim();
    const email = (campos[iEmail] || '').trim().toLowerCase();

    if (!nombre) { omitidos.push(`línea ${n + 1}: falta el nombre`); continue; }
    // Formato, errores de dedo (gmail.con) y que el dominio reciba correos.
    // Un correo malo no se carga: rebotaría y gastaría envíos del tope diario.
    const revision = await revisarCorreo(email);
    if (!revision.ok) { omitidos.push(`línea ${n + 1}: "${campos[iEmail] || ''}" → ${revision.error}`); continue; }
    if (vistos.has(email)) { omitidos.push(`línea ${n + 1}: ${email} está repetido (ya venía en la línea ${vistos.get(email)})`); continue; }
    vistos.set(email, n + 1);

    // Buscamos sin importar mayúsculas, por si se cargó antes con otra escritura
    const { rows } = await pool.query('SELECT id FROM invitados WHERE lower(email) = $1', [email]);
    if (rows.length > 0) {
      await pool.query(
        'UPDATE invitados SET nombre = $1, email = $2, cupos = 0, acompanantes = 0, aprobado = true WHERE id = $3',
        [nombre, email, rows[0].id]
      );
      actualizados += 1;
    } else {
      await pool.query('INSERT INTO invitados (nombre, email, cupos) VALUES ($1, $2, 0)', [nombre, email]);
      creados += 1;
    }
  }

  console.log(`\nListo. Nuevos: ${creados} · Actualizados: ${actualizados} · Omitidos: ${omitidos.length}`);
  if (omitidos.length) {
    console.log('\nFilas que no se cargaron (revísalas en el archivo):');
    omitidos.forEach((o) => console.log(`  - ${o}`));
  }
  if (avisos.length) {
    console.log('\nCorreos que se cargaron pero conviene revisar:');
    avisos.forEach((o) => console.log(`  - ${o}`));
  }
  await pool.end();
}

main().catch((err) => {
  if (/column "cupos"/.test(err.message)) {
    console.error('Falta la columna "cupos" en la base de datos. Corre primero:  npm run migrar');
  } else {
    console.error('Error importando invitados:', err.message);
  }
  process.exit(1);
});
