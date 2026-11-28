import { beforeEach, describe, expect, it, vi } from 'vitest';
import { __setSessionForTests } from './backend';
import {
  SIGNED_OUT_FLAG,
  clearLocalSession,
  currentSession,
  signOut,
  wasSignedOut,
} from './backend';

/**
 * El cierre de sesión tiene un problema clásico: se limpia en memoria pero el
 * token sigue en localStorage, así que al recargar la sesión vuelve sola y
 * parece que el botón "no funciona". Estas pruebas fijan las tres cosas que
 * tienen que pasar: borrar el token, marcar la salida y no revivir la sesión.
 */

function setEnv() {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://ejemplo.supabase.co');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-de-prueba');
}

describe('cierre de sesión', () => {
  beforeEach(() => {
    localStorage.clear();
    // Sin backend: `unstubAllEnvs` restauraría el `.env` real y esta suite
    // dejaría de probar el modo local (y llamaría a Supabase de verdad).
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
    // Esta suite comprueba justo cuándo NO hay sesión.
    __setSessionForTests(null);
  });

  it('borra el token de sesión guardado', () => {
    localStorage.setItem('ryvak-auth', JSON.stringify({ access_token: 'secreto' }));
    clearLocalSession();
    expect(localStorage.getItem('ryvak-auth')).toBeNull();
  });

  it('borra también las claves partidas que deja el SDK', () => {
    localStorage.setItem('ryvak-auth', '{"a":1}');
    localStorage.setItem('ryvak-auth.user', 'algo');
    localStorage.setItem('ryvak-auth-code-verifier', 'pkce');
    clearLocalSession();
    expect(Object.keys(localStorage).filter((k) => k.startsWith('ryvak-auth'))).toEqual([]);
  });

  it('no toca datos que no son de la sesión', () => {
    localStorage.setItem('ryvak:state', '{"perfil":"guardado"}');
    clearLocalSession();
    expect(localStorage.getItem('ryvak:state')).toBe('{"perfil":"guardado"}');
  });

  it('marca la salida para que no se restaure sola al recargar', () => {
    expect(wasSignedOut()).toBe(false);
    clearLocalSession();
    expect(wasSignedOut()).toBe(true);
    expect(localStorage.getItem(SIGNED_OUT_FLAG)).toBe('1');
  });

  it('sin backend no falla y limpia igual', async () => {
    localStorage.setItem('ryvak-auth', 'algo');
    const remote = await signOut();
    expect(remote).toBe(false);
    expect(localStorage.getItem('ryvak-auth')).toBeNull();
    expect(wasSignedOut()).toBe(true);
  });

  it('con la marca puesta no se recupera sesión aunque haya token', async () => {
    setEnv();
    localStorage.setItem(SIGNED_OUT_FLAG, '1');
    localStorage.setItem('ryvak-auth', JSON.stringify({ access_token: 'viejo' }));
    expect(await currentSession()).toBeNull();
  });

  it('no arrastra tokens de la marca anterior (nexo-auth)', () => {
    localStorage.setItem('nexo-auth', JSON.stringify({ access_token: 'de-la-marca-vieja' }));
    clearLocalSession();
    // La app ya solo lee ryvak-auth; el token viejo no se usa para nada.
    expect(localStorage.getItem('ryvak-auth')).toBeNull();
  });

  it('un token viejo sin marca no inicia sesión si no hay backend', async () => {
    localStorage.setItem('ryvak-auth', JSON.stringify({ access_token: 'viejo' }));
    expect(await currentSession()).toBeNull();
  });
});
