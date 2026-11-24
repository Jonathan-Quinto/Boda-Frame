/**
 * Optimiza las fotos para que la invitación cargue rápido en el celular.
 *
 * Cómo se usa:
 *   1. Pon las fotos originales (las del fotógrafo, sin tocar) en la carpeta fotos-originales/,
 *      con el MISMO nombre que usa la página (hero.jpg, g1.jpg, vestimenta/v1.jpg, ...).
 *   2. Corre:  npm run imagenes
 *   3. Las versiones livianas quedan en public/img/, listas para publicar.
 *
 * Por cada foto genera una versión normal y otra de 800 px de ancho para celulares.
 * El sello (sello-dorado.png) se reduce a 300 px manteniendo la transparencia.
 * Las ilustraciones .svg se limpian de metadatos con SVGO.
 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { optimize } = require('svgo');

const ORIGEN = path.join(__dirname, '..', 'fotos-originales');
const DESTINO = path.join(__dirname, '..', 'public', 'img');

// Ancho máximo según el tipo de foto
const ANCHO_MAX = { 'hero.jpg': 1600, 'og.jpg': 1200 };
const ANCHO_DEFECTO = 1200;
const ANCHO_CELULAR = 800;

function listar(carpeta) {
  return fs.readdirSync(carpeta, { withFileTypes: true }).flatMap((e) => {
    const ruta = path.join(carpeta, e.name);
    return e.isDirectory() ? listar(ruta) : [ruta];
  });
}

const kb = (n) => `${Math.round(n / 1024)} KB`;

async function main() {
  if (!fs.existsSync(ORIGEN)) {
    console.error('No existe la carpeta fotos-originales/. Crea la carpeta y pon ahí las fotos originales.');
    process.exit(1);
  }
  for (const archivo of listar(ORIGEN)) {
    const relativo = path.relative(ORIGEN, archivo);
    const salida = path.join(DESTINO, relativo);
    fs.mkdirSync(path.dirname(salida), { recursive: true });
    const ext = path.extname(archivo).toLowerCase();
    const nombre = path.basename(archivo);

    if (ext === '.svg') {
      const { data } = optimize(fs.readFileSync(archivo, 'utf8'), { multipass: true, floatPrecision: 1 });
      fs.writeFileSync(salida, data);
      console.log(`${relativo}: ${kb(fs.statSync(archivo).size)} → ${kb(data.length)}`);
    } else if (nombre === 'sello-dorado.png') {
      await sharp(archivo).resize({ width: 300 }).png({ palette: true, quality: 90, effort: 10 }).toFile(salida);
      console.log(`${relativo}: ${kb(fs.statSync(archivo).size)} → ${kb(fs.statSync(salida).size)}`);
    } else if (ext === '.jpg' || ext === '.jpeg') {
      const ancho = ANCHO_MAX[nombre] || ANCHO_DEFECTO;
      const { width } = await sharp(archivo).metadata();
      await sharp(archivo).rotate().resize({ width: Math.min(width, ancho) })
        .jpeg({ quality: 78, mozjpeg: true, progressive: true }).toFile(salida);
      let extra = '';
      if (width > ANCHO_CELULAR && nombre !== 'og.jpg') {
        const chica = salida.replace(/\.jpe?g$/i, `-${ANCHO_CELULAR}.jpg`);
        await sharp(archivo).rotate().resize({ width: ANCHO_CELULAR })
          .jpeg({ quality: 76, mozjpeg: true, progressive: true }).toFile(chica);
        extra = ` (celular: ${kb(fs.statSync(chica).size)})`;
      }
      console.log(`${relativo}: ${kb(fs.statSync(archivo).size)} → ${kb(fs.statSync(salida).size)}${extra}`);
    } else {
      fs.copyFileSync(archivo, salida);
    }
  }
  console.log('\nListo. Las imágenes optimizadas están en public/img/.');
}

main().catch((err) => {
  console.error('Error optimizando imágenes:', err.message);
  process.exit(1);
});
