/**
 * `scripts/gh-pr.mjs`: la herramienta que sustituye a `gh pr edit`.
 *
 * Existe por dos fallos concretos de `gh` 2.23 en este entorno:
 *  1. `pr edit` pide `projectCards`, GitHub lo retiró, y falla con código 1
 *     sin tocar nada.
 *  2. `pr create --body "..."` interpreta los backticks como comandos de bash
 *     y la mitad de la descripción desaparece.
 *
 * Aquí se prueba la parte que no necesita red: que el script rechace las
 * entradas incompletas con un mensaje útil en vez de fallar por dentro.
 */
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

function run(args: string[]): { code: number; out: string } {
  try {
    const out = execFileSync('node', ['scripts/gh-pr.mjs', ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { code: 0, out };
  } catch (error) {
    const e = error as { status?: number; stdout?: string; stderr?: string };
    return { code: e.status ?? 1, out: `${e.stdout ?? ''}${e.stderr ?? ''}` };
  }
}

describe('gh-pr.mjs: entradas invalidas', () => {
  it('sin comando lista la ayuda y falla', () => {
    const { code, out } = run([]);
    expect(code).toBe(1);
    expect(out).toContain('edit');
  });

  it('edit sin numero de PR lo dice, no revienta', () => {
    const { code, out } = run(['edit']);
    expect(code).toBe(1);
    expect(out).toContain('Falta el número de PR');
  });

  it('edit sin campos que cambiar no hace una peticion vacia', () => {
    const { code, out } = run(['edit', '20']);
    expect(code).toBe(1);
    expect(out).toContain('No hay nada que cambiar');
  });

  it('un body-file inexistente se detecta antes de llamar a la API', () => {
    const { code, out } = run(['edit', '20', '--body-file', '/no/existe.md']);
    expect(code).toBe(1);
    expect(out).toContain('No existe el archivo');
  });

  it('merge solo acepta los tres metodos de GitHub', () => {
    const { code, out } = run(['merge', '20', '--method', 'magia']);
    expect(code).toBe(1);
    expect(out).toContain('merge, squash o rebase');
  });

  it('create exige titulo', () => {
    const { code, out } = run(['create']);
    expect(code).toBe(1);
    expect(out).toContain('Falta --title');
  });
});
