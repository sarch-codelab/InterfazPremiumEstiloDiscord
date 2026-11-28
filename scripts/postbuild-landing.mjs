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
copyFileSync(landingSrc, join(dist, 'index.html'));
copyFileSync(landingSrc, join(dist, 'landing.html'));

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
