/**
 * Genera un HTML único y autónomo (sin peticiones al disco ni a la red, salvo
 * la fuente opcional de Google Fonts) que se puede abrir con doble clic.
 *
 * Incrusta: CSS, JS, imágenes del bundle (PNG/JPG importados desde img/),
 * favicon, apple-touch-icon y el manifest PWA. El service worker se omite
 * porque no puede registrarse desde el protocolo file://.
 *
 * Uso:  npm run build:standalone   ->   escribe  preview.html  en la raíz
 */
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const assetsDir = join(dist, 'assets');

const html = readFileSync(join(dist, 'index.html'), 'utf8');
const files = readdirSync(assetsDir);

/**
 * Se toman las rutas que el HTML declara, NO el primer .js del directorio:
 * con imports dinámicos (el SDK de Supabase) hay varios chunks y elegir el
 * primero incrusta un trozo suelto en lugar del punto de entrada.
 */
function entryAsset(pattern, label) {
  const match = html.match(pattern);
  if (!match) throw new Error(`No se encontró el ${label} en dist/index.html`);
  const name = match[1].split('/').pop();
  if (!name || !files.includes(name)) {
    throw new Error(`El ${label} declarado en index.html no existe en dist/assets`);
  }
  return name;
}

const jsFile = entryAsset(/<script[^>]*src="([^"]+)"[^>]*>/, 'script de entrada');
const cssFile = entryAsset(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/, 'stylesheet');

let js = readFileSync(join(assetsDir, jsFile), 'utf8');
let css = readFileSync(join(assetsDir, cssFile), 'utf8');

const kb = (n) => `${(n / 1024).toFixed(1)} KB`;

// ---------------------------------------------------------------------------
// 1. Imágenes del bundle -> data URIs
// ---------------------------------------------------------------------------
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const imageFiles = files.filter((f) => MIME[f.slice(f.lastIndexOf('.'))]);
let inlinedBytes = 0;

for (const name of imageFiles) {
  const ext = name.slice(name.lastIndexOf('.'));
  const dataUri = `data:${MIME[ext]};base64,${readFileSync(join(assetsDir, name)).toString('base64')}`;
  inlinedBytes += statSync(join(assetsDir, name)).size;

  // Vite emite la ruta del asset de dos formas: con base "/" y relativa.
  const variants = [`/assets/${name}`, `./assets/${name}`, `assets/${name}`];
  let replaced = false;
  for (const v of variants) {
    if (js.includes(v)) {
      js = js.split(v).join(dataUri);
      replaced = true;
    }
  }
  if (!js.includes(dataUri) && replaced === false) {
    console.warn(`  ! ${name} no se referencia en el JS (se omite)`);
  }
}

// ---------------------------------------------------------------------------
// 2. Favicon / apple-touch-icon / manifest desde public/
// ---------------------------------------------------------------------------
const publicDir = join(dist);
const icon192 = join(publicDir, 'brand', 'mark-192.png');
const icon512 = join(publicDir, 'brand', 'mark-512.png');
const manifestFile = join(publicDir, 'manifest.webmanifest');

const toDataUri = (p, mime) => `data:${mime};base64,${readFileSync(p).toString('base64')}`;

const icon192Uri = toDataUri(icon192, 'image/png');

// Manifest con iconos embebidos (así se puede "instalar" también desde file://)
const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
manifest.icons = manifest.icons.map((icon) => ({
  ...icon,
  src: toDataUri(icon.src.includes('512') ? icon512 : icon192, 'image/png'),
}));
const manifestUri = `data:application/manifest+json;base64,${Buffer.from(
  JSON.stringify(manifest),
).toString('base64')}`;

// ---------------------------------------------------------------------------
// 2b. Audio: se deja fuera del preview autónomo.
// Incrustar 2.6 MB de WAV como base64 añade ~3.5 MB al archivo y el reproductor
// ya está diseñado para degradar sin sonido (muestra un aviso y sigue usable).
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// 3. Ensamblado del HTML
// ---------------------------------------------------------------------------
const styleTag = `<style>\n${css}\n</style>`;
const scriptTag = `<script type="module">\n${js}\n</script>`;

let out = html
  .replace(/<link rel="stylesheet"[^>]*>/, () => styleTag)
  .replace(/<script type="module"[^>]*><\/script>/, '')
  .replace(/<link rel="manifest"[^>]*>/, () => `<link rel="manifest" href="${manifestUri}" />`)
  .replace(/<link rel="apple-touch-icon"[^>]*>/, () => `<link rel="apple-touch-icon" href="${icon192Uri}" />`)
  .replace(/<link rel="icon"[^>]*>/, () => `<link rel="icon" type="image/png" href="${icon192Uri}" />`)
  // Reemplazos con función: el bundle contiene "$" y String.replace lo
  // interpretaría como patrón especial ($&, $', ...)
  .replace('</body>', () => `  ${scriptTag}\n  </body>`);

if (!out.includes(scriptTag)) throw new Error('No se pudo inlinear el JS en el HTML');
if (/src="\/assets\//.test(out) || /href="\/assets\//.test(out)) {
  throw new Error('Quedaron referencias a /assets/ sin inlinear');
}
if (!out.includes(styleTag)) throw new Error('No se pudo inlinear el CSS en el HTML');

writeFileSync(join(root, 'preview.html'), out, 'utf8');

console.log(`✓ preview.html generado (${kb(Buffer.byteLength(out))})`);
console.log(`  CSS inline:   ${kb(Buffer.byteLength(css))}`);
console.log(`  JS  inline:   ${kb(Buffer.byteLength(js))}`);
console.log(`  Imágenes:     ${imageFiles.length} assets, ${kb(inlinedBytes)} incrustados`);
console.log(`  PWA:          manifest + favicon + apple-touch-icon embebidos`);
