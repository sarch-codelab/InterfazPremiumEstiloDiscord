/**
 * Genera `src/app/components/brand/wordmarkPaths.ts` desde el SVG trazado.
 *
 * Por qué: el path del wordmark estuvo copiado a mano en dos sitios (la
 * landing y este componente) y en cada uno se quedó una versión distinta. En
 * `Logo.tsx` sobrevivió el trazado viejo —el que pinta el marco entero— así
 * que en la pantalla de acceso el logo salía como un rectángulo blanco con
 * RYVAK recortado, mientras la landing ya estaba bien.
 *
 * Con esto hay una sola fuente (`wordmark.svg`) y un solo camino:
 *
 *   npm run trace:logo     -> regenera el SVG desde el PNG y verifica píxeles
 *   npm run gen:logo       -> vuelca el SVG a TypeScript
 *
 * Se ejecutan juntos con `npm run logo`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const svgPath = join(root, 'src/assets/brand/wordmark.svg');
const outPath = join(root, 'src/app/components/brand/wordmarkPaths.ts');

const svg = readFileSync(svgPath, 'utf8');

const letters = svg.match(/<path fill="currentColor"[^>]*\sd="([^"]+)"/)?.[1];
const triangle = svg.match(/<path fill="#A3F51E"[^>]*\sd="([^"]+)"/)?.[1];

if (!letters || !triangle) {
  throw new Error('wordmark.svg no tiene los dos paths esperados');
}

// El trazado viejo empezaba con el contorno del marco completo. Si vuelve a
// colarse, se detecta aquí y no en producción.
if (letters.trimStart().startsWith('M 0 82')) {
  throw new Error('wordmark.svg tiene el trazado invertido (marco completo en vez de letras)');
}

const file = `/**
 * GENERADO — no editar a mano.
 *
 * Origen: src/assets/brand/wordmark.svg
 * Regenerar: npm run logo
 *
 * El wordmark es un trazado propio, no una tipografía. Las letras toman el
 * color del contenedor (\`currentColor\`) y el triángulo de la A lleva su verde.
 */

/** Letras RYVAK, en el espacio de 1200x164 del arte original. */
export const WORDMARK_LETTERS =
  '${letters}';

/** Triángulo verde de la A. Se dibuja con un desplazamiento a su posición. */
export const WORDMARK_TRIANGLE =
  '${triangle}';

/** Dónde va el triángulo dentro del lienzo de 1200x164. */
export const TRIANGLE_ORIGIN = { x: 789, y: 108 } as const;

/** Proporción alto/ancho del wordmark, para reservar espacio sin saltos. */
export const WORDMARK_RATIO = 164 / 1200;
`;

writeFileSync(outPath, file);
console.log(`  wordmarkPaths.ts: ${(Buffer.byteLength(file) / 1024).toFixed(1)} KB`);
console.log(`  letras: ${letters.length} caracteres`);
