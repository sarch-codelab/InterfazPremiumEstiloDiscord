import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { WORDMARK_LETTERS, WORDMARK_TRIANGLE } from './wordmarkPaths';

/**
 * El wordmark que pinta la app tiene que ser el del SVG trazado.
 *
 * Esto no es paranoia: el path estuvo copiado a mano en dos sitios y en
 * `Logo.tsx` quedó el trazado viejo, el que rellena el marco entero. En la
 * app el logo salía como un rectángulo blanco con RYVAK recortado, y ningún
 * test lo miraba. Ahora se compara carácter a carácter contra el archivo.
 */
describe('wordmark de la app', () => {
  const svg = readFileSync(join(process.cwd(), 'src/assets/brand/wordmark.svg'), 'utf8');
  const letters = svg.match(/<path fill="currentColor"[^>]*\sd="([^"]+)"/)?.[1];
  const triangle = svg.match(/<path fill="#A3F51E"[^>]*\sd="([^"]+)"/)?.[1];

  it('las letras son exactamente las del SVG', () => {
    expect(WORDMARK_LETTERS).toBe(letters);
  });

  it('el triángulo es exactamente el del SVG', () => {
    expect(WORDMARK_TRIANGLE).toBe(triangle);
  });

  it('no es el trazado invertido (el que pinta el marco)', () => {
    // Así empieza el path equivocado: el contorno de la máscara completa.
    // Con él, el logo se ve como un bloque sólido con agujeros.
    expect(WORDMARK_LETTERS.trimStart().startsWith('M 0 82')).toBe(false);
  });

  it('el trazado tiene tamaño razonable, no está vacío ni truncado', () => {
    expect(WORDMARK_LETTERS.length).toBeGreaterThan(3000);
    expect(WORDMARK_LETTERS).toContain('M');
  });
});
