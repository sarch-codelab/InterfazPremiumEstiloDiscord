/**
 * Coloca la landing en la raíz del sitio y la app en /app/.
 *
 * Por qué un paso aparte y no un plugin de Vite: la landing es un HTML
 * estático sin build. Copiarlo después es más simple de leer, más rápido y no
 * obliga a meter otro bundler en el proyecto.
 *
 * Resultado en dist/:
 *
 *   index.html          -> landing (pública, liviana)
 *   landing.html        -> copia por compatibilidad
 *   app/index.html      -> la aplicación
 *   app/assets/*        -> bundle de la app
 *   brand/*             -> logo compartido por ambas
 *
 * Uso: npm run build (ya lo ejecuta)
 */
import { existsSync, mkdirSync, copyFileSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const landingSrc = join(root, 'public', 'landing.html');

if (!existsSync(landingSrc)) {
  console.warn('  ! no existe public/landing.html: se omite la landing');
  process.exit(0);
}

const appDir = join(dist, 'app');

/**
 * 1. El build de Vite deja el HTML de la app en dist/index.html, con todas sus
 *    referencias absolutas a la raíz (/assets/..., /brand/..., /manifest...).
 *    Ese HTML se copia a dist/app/index.html y se sobrescribe el original con
 *    la landing.
 *
 *    Los assets se quedan en la raíz: la app en /app/ los pide como /assets/…,
 *    que es donde Vite los puso. Moverlos a /app/assets rompería las rutas y
 *    duplicaría el bundle.
 */
const rootIndex = join(dist, 'index.html');
if (existsSync(rootIndex)) {
  mkdirSync(appDir, { recursive: true });
  copyFileSync(rootIndex, join(appDir, 'index.html'));
}

// 2. La landing ocupa la raíz.
//
// Antes de copiarla se rellena el wordmark. El SVG del logo vive en un solo
// sitio (`src/assets/brand/wordmark.svg`) y aquí se incrusta en la landing.
// Tener el trazado pegado a mano en el HTML fue justo el fallo anterior: el
// archivo se regeneró bien, la copia manual se quedó con el trazado viejo
// (invertido) y el sitio siguió mostrando el logo roto sin que ningún test lo
// viera. Inyectarlo quita la posibilidad de que se desincronicen.
function injectWordmark(html) {
  const svgPath = join(root, 'src', 'assets', 'brand', 'wordmark.svg');
  if (!existsSync(svgPath)) throw new Error('falta src/assets/brand/wordmark.svg');

  // Se descarta la cabecera <svg ...> del archivo y se reconstruye con la
  // clase y el tamaño que usa la landing. El resto (paths) se copia literal.
  const inner = readFileSync(svgPath, 'utf8')
    .replace(/^[\s\S]*?<svg[^>]*>/, '')
    .replace(/<\/svg>[\s\S]*$/, '')
    .replace(/<title>.*?<\/title>/s, '')
    .trim();

  let out = html;
  for (const [marker, cls] of [
    ['WORDMARK:brand-wordmark', 'brand-wordmark'],
    ['WORDMARK:foot-wordmark', 'foot-wordmark'],
  ]) {
    const tag = `<!--${marker}-->`;
    if (!out.includes(tag)) throw new Error(`la landing perdió el marcador ${tag}`);
    out = out.replace(
      tag,
      `<svg class="${cls}" viewBox="0 0 1200 164" role="img" aria-label="RYVAK" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`,
    );
  }
  return out;
}

const landingHtml = injectWordmark(readFileSync(landingSrc, 'utf8'));
writeFileSync(join(dist, 'index.html'), landingHtml);
writeFileSync(join(dist, 'landing.html'), landingHtml);

// 3. Aviso si la landing referencia algo que no se copió.
const landing = readFileSync(join(dist, 'index.html'), 'utf8');
const refs = [...landing.matchAll(/(?:src|href)="(?!#|https?:|mailto:)([^"]+)"/g)].map((m) => m[1]);
const missing = [...new Set(refs)].filter((rel) => {
  if (rel.startsWith('app/')) return false; // la app se sirve aparte
  return !existsSync(join(dist, rel));
});

/**
 * 2b. Comprobación dura: cada /app/assets/... del HTML debe existir en disco.
 *     Si esto falla, la app abre en blanco en producción, así que el build
 *     debe romperse aquí, no en el navegador del usuario.
 */
const appHtml = join(appDir, 'index.html');
if (existsSync(appHtml)) {
  const html = readFileSync(appHtml, 'utf8');
  const appRefs = [
    ...new Set(
      [...html.matchAll(/["'](\/[^"'?#]+\.(?:js|css|png|jpg|webmanifest|json|woff2?))["']/g)].map((m) => m[1]),
    ),
  ];
  const broken = appRefs.filter((ref) => !existsSync(join(dist, ref.replace(/^\//, ''))));
  if (broken.length > 0) {
    console.error(`  ✗ la app pide archivos que no existen:\n    ${broken.join('\n    ')}`);
    console.error('  Revisa base en vite.config.ts y este script.');
    process.exit(1);
  }
  console.log(`  App: ${appRefs.length} archivos referenciados, todos en su sitio`);
}

console.log('✓ Landing publicada en la raíz (dist/index.html)');
console.log(`  App en /app/ · ${refs.length} referencias revisadas`);
if (missing.length > 0) {
  console.warn(`  ! referencias sin resolver: ${missing.join(', ')}`);
} else {
  console.log('  Assets de la landing: todos presentes');
}

// 4. Guarda un aviso de tamaño para detectar si la landing engorda.
const bytes = Buffer.byteLength(landing);
console.log(`  Peso de la landing: ${(bytes / 1024).toFixed(1)} KB (sin contar fuentes)`);
writeFileSync(join(dist, '.landing-size'), String(bytes));
