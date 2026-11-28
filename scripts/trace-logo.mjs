/**
 * Traza el wordmark RYVAK de PNG a SVG.
 *
 * Por qué: el logo del diseño es una imagen de 1200x164 px. A 30 px de alto en
 * una barra de navegación se ve borroso, y en pantallas retina peor. El SVG se
 * ve nítido a cualquier tamaño, pesa menos y hereda el color del texto con
 * `currentColor`.
 *
 * El logo tiene dos piezas con color propio y se trazan por separado:
 *   - las letras, en gris claro (heredan color)
 *   - el triángulo de la A, en verde ácido (color fijo)
 *
 * La separación es geométrica, no por color: el triángulo ocupa un rectángulo
 * conocido (x 789..872, y 108..164) y ahí dentro se usa el canal rojo, que en
 * el verde es casi cero. Así no se depende de umbrales de tono que cambian
 * con la compresión del PNG.
 *
 * POLARIDAD — el detalle que rompe todo si se ignora:
 * potrace traza los píxeles OSCUROS de la imagen que recibe. Las máscaras se
 * construyen con el motivo en blanco sobre negro (así se razona mejor con
 * ImageMagick), así que hay que negarlas antes de trazar. Si no se hace, el
 * resultado no es un error visible en un fondo oscuro: potrace traza el marco
 * completo con las letras como agujeros, y al pintarlo del color del texto se
 * ve un rectángulo macizo. Por eso el script se autoverifica al final
 * muestreando píxeles del SVG renderizado.
 *
 * Uso: node scripts/trace-logo.mjs
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import potrace from 'potrace';

const SRC = 'src/assets/brand/wordmark.png';
const OUT = 'src/assets/brand';
const tmp = mkdtempSync(join(tmpdir(), 'ryvak-logo-'));

/** Rectángulo donde vive el triángulo verde, medido sobre el PNG original. */
const TRI = { x: 789, y: 108, w: 84, h: 56 };

const im = (...args) => execFileSync('convert', args, { stdio: 'pipe' });

/* ---------------------------- 1. máscaras -------------------------------- */

// Alfa: todo lo visible.
im(SRC, '-alpha', 'extract', '-threshold', '45%', join(tmp, 'A.png'));

// Triángulo: alfa recortado a su rectángulo, multiplicado por el canal rojo
// invertido (verde puro = R casi 0, así que invertido queda blanco).
im(SRC, '-crop', `${TRI.w}x${TRI.h}+${TRI.x}+${TRI.y}`, '+repage',
  '-channel', 'R', '-separate', '+channel', '-threshold', '55%', '-negate',
  join(tmp, 'greenmask.png'));
im(join(tmp, 'A.png'), '-crop', `${TRI.w}x${TRI.h}+${TRI.x}+${TRI.y}`, '+repage',
  join(tmp, 'Acrop.png'));
im(join(tmp, 'Acrop.png'), join(tmp, 'greenmask.png'),
  '-compose', 'Multiply', '-composite', join(tmp, 'GREEN.png'));

// Letras: el alfa completo con el rectángulo del triángulo borrado.
im(join(tmp, 'A.png'), '-fill', 'black',
  '-draw', `rectangle ${TRI.x},${TRI.y} ${TRI.x + TRI.w},${TRI.y + TRI.h}`,
  join(tmp, 'LETTERS.png'));

// Las dos máscaras quedan con el motivo en blanco. Potrace traza lo oscuro,
// así que se invierten para que lo trazado sea justo el motivo.
im(join(tmp, 'LETTERS.png'), '-negate', join(tmp, 'LETTERS_trace.png'));
im(join(tmp, 'GREEN.png'), '-negate', join(tmp, 'GREEN_trace.png'));

/* ---------------------------- 2. trazar ---------------------------------- */

function trace(file, label) {
  return new Promise((resolve, reject) => {
    potrace.trace(
      file,
      {
        threshold: 128,
        turdSize: 4,      // quita motas sueltas del antialias
        alphaMax: 1,      // esquinas rectas: es una tipografía geométrica
        optCurve: true,
        optTolerance: 0.35,
        color: '#000000',
        background: 'transparent',
      },
      (err, svg) => {
        if (err) return reject(err);
        console.log(`  ${label}: ${(Buffer.byteLength(svg) / 1024).toFixed(1)} KB`);
        resolve(svg);
      },
    );
  });
}

const lettersSvg = await trace(join(tmp, 'LETTERS_trace.png'), 'letras');
const greenSvg = await trace(join(tmp, 'GREEN_trace.png'), 'triángulo');

/* ---------------------------- 3. unir ------------------------------------ */

/** Path y desplazamiento real del SVG que devuelve potrace. */
function read(svg) {
  const d = svg.match(/<path[^>]*\sd="([^"]+)"/)?.[1] ?? '';
  const [, x, y] = svg.match(/viewBox="([\d.-]+) ([\d.-]+)/) ?? [0, 0, 0];
  return { d, x: Number(x), y: Number(y) };
}

const letters = read(lettersSvg);
const green = read(greenSvg);

/**
 * Un solo SVG de 1200x164. El triángulo se traslada a su posición original
 * porque potrace devuelve cada pieza con su propio origen.
 */
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 164" role="img" aria-label="RYVAK">
  <title>RYVAK</title>
  <path fill="currentColor" fill-rule="evenodd" d="${letters.d}"/>
  <path fill="#A3F51E" fill-rule="evenodd" transform="translate(${TRI.x} ${TRI.y})" d="${green.d}"/>
</svg>
`;

writeFileSync(join(OUT, 'wordmark.svg'), svg);
console.log(`  wordmark.svg: ${(Buffer.byteLength(svg) / 1024).toFixed(1)} KB`);

/** Solo el triángulo, aislado, por si hace falta como acento. */
writeFileSync(
  join(OUT, 'triangle.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${TRI.w} ${TRI.h}" role="img" aria-label="RYVAK">
  <path fill="currentColor" d="${green.d}"/>
</svg>
`,
);

// Limpieza: las máscaras no se quedan en el repo.
console.log('  triángulo: triangle.svg');

/* ----------------------- 4. autoverificación ------------------------------ */

/**
 * Un SVG que se genera mal no siempre *parece* mal: si se traza la polaridad
 * invertida, sobre un fondo oscuro se ve un bloque del color del texto y uno
 * podría jurar que es el logo. Esta comprobación mira píxeles de verdad.
 *
 * Se renderiza con `@resvg/resvg-js` (ImageMagick no interpreta bien los
 * path que emite potrace) y se muestrean seis puntos conocidos.
 */
if (process.env.RYVAK_SKIP_VERIFY !== '1') {
  const { Resvg } = await import('@resvg/resvg-js');
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng();

  /** Lee un píxel del PNG vía ImageMagick, en formato `srgba(r,g,b,a)`. */
  const pixel = (x, y) =>
    execFileSync('convert', ['png:-', '-format', `%[pixel:p{${x},${y}}]`, 'info:'], {
      input: png,
    }).toString();

  const probes = [
    ['dentro de la R', 20, 20, 'TEXTO'],
    ['hueco de la R', 60, 80, 'FONDO'],
    ['dentro de la Y', 300, 30, 'TEXTO'],
    ['entre Y y V', 420, 80, 'FONDO'],
    ['triángulo verde', 830, 140, 'VERDE'],
    ['esquina opuesta', 1190, 5, 'FONDO'],
  ];

  const errors = [];
  for (const [label, x, y, want] of probes) {
    const px = pixel(x, y);
    const m = px.match(/srgba?\((\d+),(\d+),(\d+)\s*(?:,\s*([\d.]+))?\)/);
    const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const a = m[4] === undefined ? 1 : Number(m[4]);
    // Alfa 0 es la única señal fiable de "aquí no hay nada pintado".
    const got =
      a < 0.5 ? 'FONDO' : g > 200 && r < 200 ? 'VERDE' : 'TEXTO';
    if (got !== want) errors.push(`${label}: se esperaba ${want}, salió ${got}`);
  }

  if (errors.length) {
    console.error('\n  VERIFICACIÓN FALLIDA:');
    for (const e of errors) console.error(`    - ${e}`);
    console.error('  El SVG no corresponde al arte original. No lo uses.');
    process.exit(1);
  }
  console.log('  verificado: 6/6 muestras de píxel correctas');
}
