import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Contrato entre el código y el esquema SQL.
 *
 * Las tablas viven en dos archivos (`schema.sql` y `voice.sql`) que se aplican
 * a mano en el panel de Supabase. Si alguien renombra una tabla aquí y no allá
 * (o al revés), el chat y la voz dejan de funcionar en producción sin que
 * ningún otro test lo note: todo el backend está detrás de `if (!client)`.
 *
 * Este test lee el SQL real y compara con las tablas que el código consulta.
 */

const ROOT = process.cwd();
const SQL_FILES = ['supabase/schema.sql', 'supabase/voice.sql'];

/** Extrae los nombres de tabla creados en los archivos SQL. */
function tablesInSql(): Set<string> {
  const found = new Set<string>();
  for (const file of SQL_FILES) {
    const sql = readFileSync(join(ROOT, file), 'utf8');
    for (const match of sql.matchAll(/create table if not exists public\.(\w+)/gi)) {
      found.add(match[1]);
    }
  }
  return found;
}

/** Extrae las tablas que el cliente consulta con `.from('...')`. */
function tablesInCode(): Set<string> {
  const found = new Set<string>();
  const dirs = ['src/app/lib'];

  for (const dir of dirs) {
    for (const entry of readdirSync(join(ROOT, dir))) {
      if (!entry.endsWith('.ts') || entry.endsWith('.test.ts')) continue;
      const source = readFileSync(join(ROOT, dir, entry), 'utf8');
      for (const match of source.matchAll(/\.from\(\s*'([a-z_]+)'\s*\)/g)) {
        found.add(match[1]);
      }
    }
  }
  return found;
}

describe('contrato con el esquema de Supabase', () => {
  const sql = tablesInSql();
  const code = tablesInCode();

  it('lee las diecinueve tablas del esquema', () => {
    // 19 con `nx_friendships` (amigos y solicitudes).
    expect(sql.size).toBe(19);
  });

  it('toda tabla que usa el código existe en el SQL', () => {
    const missing = [...code].filter((table) => !sql.has(table)).sort();
    // Este es el fallo que tenía `messages` (en vez de `nx_messages`):
    // compilaba, pero en producción devolvía 404 en cada envío.
    expect(missing).toEqual([]);
  });

  it('toda tabla del SQL tiene RLS activada', () => {
    const withRls = new Set<string>();
    for (const file of SQL_FILES) {
      const source = readFileSync(join(ROOT, file), 'utf8');
      for (const match of source.matchAll(/alter table public\.(\w+)\s+enable row level security/gi)) {
        withRls.add(match[1]);
      }
    }
    const unprotected = [...sql].filter((table) => !withRls.has(table)).sort();
    expect(unprotected).toEqual([]);
  });

  it('las tablas de voz que usa la app existen', () => {
    expect(sql.has('nx_voice_signals')).toBe(true);
    expect(sql.has('nx_voice_presence')).toBe(true);
  });
});
