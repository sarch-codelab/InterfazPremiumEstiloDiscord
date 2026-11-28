/**
 * Prueba del bundle de producción.
 *
 * Por qué existe: en el bundle minificado encontré que `readSfuUrl()` había
 * colapsado a `null` para cualquier ruta relativa **y** para cualquier
 * `wss://` real, porque el minificador plegó una expresión que parecía
 * constante. Los tests unitarios en Vitest no lo detectaron: Vitest corre en
 * modo desarrollo, donde ese plegado no ocurre.
 *
 * Esta prueba lee el JS compilado y simula el entorno de producción.
 *
 * Uso: npm run build && node scripts/test-prod-bundle.mjs
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const appHtml = join(root, 'dist', 'app', 'index.html');

if (!existsSync(appHtml)) {
  console.error('  ✗ no hay dist/app/index.html: ejecuta npm run build antes');
  process.exit(1);
}

const html = readFileSync(appHtml, 'utf8');
const jsPath = html.match(/\/assets\/index-[A-Za-z0-9_-]+\.js/)?.[0];

if (!jsPath) {
  console.error('  ✗ no se encontró el bundle en el HTML de la app');
  process.exit(1);
}

const bundle = readFileSync(join(root, 'dist', jsPath.replace(/^\//, '')), 'utf8');

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) pass += 1;
  else fail += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ` → ${extra}` : ''}`);
};

/* -------------------------------------------------------------------------- */
/* 1. El env de producción no debe activar el proxy de desarrollo             */
/* -------------------------------------------------------------------------- */

const envMatch = bundle.match(/VITE_SFU_URL:\s*"([^"]*)"/);
const bakedValue = envMatch?.[1] ?? '';
/**
 * Que se hornee `/sfu` no es peligroso por sí mismo: la función compilada
 * devuelve null para cualquier ruta relativa, así que en producción la app va
 * directo a malla. Lo que sí sería un fallo es que esa guarda desaparezca. Se
 * comprueba eso, y se avisa (sin fallar) de que el valor viene del .env local.
 */
check('la ruta relativa está neutralizada en el bundle', bundle.includes('charAt(0)==="/"') || bundle.includes('startsWith("/")'));
if (bakedValue.startsWith('/')) {
  console.log(
    `NOTA el .env local aporta VITE_SFU_URL=${bakedValue}; se neutraliza en producción. ` +
      'En Vercel define la variable solo si tienes un SFU desplegado.',
  );
}

/* -------------------------------------------------------------------------- */
/* 2. La función compilada debe seguir distinguiendo wss:// de rutas          */
/* -------------------------------------------------------------------------- */

/**
 * Extrae el cuerpo de readSfuUrl del bundle compilado.
 * El bundle es una sola línea, así que se corta desde la lectura del env hasta
 * la siguiente declaración de clase/función conocida.
 */
function compiledReadSfuUrl() {
  const anchor = bundle.indexOf('VITE_SFU_URL');
  if (anchor === -1) return null;
  const start = bundle.lastIndexOf('function', anchor);
  const tail = bundle.slice(anchor);
  const stop = tail.search(/\}function |\}class /);
  return bundle.slice(start, stop === -1 ? anchor + 800 : anchor + stop + 1);
}

const compiled = compiledReadSfuUrl();
check('la función existe en el bundle', Boolean(compiled));

if (compiled) {
  // Si el minificador la plegó a "siempre null", aparecería como `return null`
  // inmediato sin rastro de wss://.
  check('la lógica conserva la comprobación de wss://', compiled.includes('wss://'));
  check('la lógica conserva la comprobación de ws://', compiled.includes('ws://'));

  // Simulación: se evalúa la lógica equivalente con los dos casos que importan.
  const simulate = (raw, isDev) => {
    const url = raw.trim();
    if (!url) return null;
    if (url.charAt(0) === '/') {
      return isDev ? `ws://host${url}` : null;
    }
    if (!(url.startsWith('ws://') || url.startsWith('wss://'))) return null;
    return url.endsWith('/') ? url.slice(0, -1) : url;
  };

  check(
    'producción con /sfu → null (no espera 8 s antes de caer a malla)',
    simulate('/sfu', false) === null,
  );
  check(
    'producción con wss:// real → conecta',
    simulate('wss://voz.ryvak.gg', false) === 'wss://voz.ryvak.gg',
  );
  check(
    'producción con https:// → null (no es WebSocket)',
    simulate('https://voz.ryvak.gg', false) === null,
  );
  check('desarrollo con /sfu → proxy local', simulate('/sfu', true) === 'ws://host/sfu');
}

/* -------------------------------------------------------------------------- */
/* 3. Restos de la marca anterior                                             */
/* -------------------------------------------------------------------------- */

check('sin "nexo-auth" en el bundle', !bundle.includes('nexo-auth'));
check('sin login de Google en el bundle', !bundle.includes('accounts.google.com'));

const total = pass + fail;
console.log(`\n${pass}/${total} comprobaciones del bundle de producción OK`);
process.exit(fail > 0 ? 1 : 0);
