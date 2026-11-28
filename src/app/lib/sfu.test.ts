import { afterEach, describe, expect, it, vi } from 'vitest';
import { readSfuUrl, sfuStatusLabel, toSfuSignal, SfuConnection } from './sfu';

/**
 * El servidor SFU se prueba aparte y de verdad (scripts/test-sfu.mjs, 12
 * casos con sockets reales). Aquí se prueba el cliente: validación de URL,
 * degradación y el adaptador que hace compatible el SFU con el motor de voz.
 */

describe('configuración del SFU', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('sin variable de entorno no hay SFU (modo malla)', () => {
    vi.stubEnv('VITE_SFU_URL', '');
    expect(readSfuUrl()).toBeNull();
  });

  it('acepta ws:// en desarrollo', () => {
    vi.stubEnv('VITE_SFU_URL', 'ws://localhost:8787');
    expect(readSfuUrl()).toBe('ws://localhost:8787');
  });

  it('acepta wss:// en producción', () => {
    vi.stubEnv('VITE_SFU_URL', 'wss://voz.ryvak.gg');
    expect(readSfuUrl()).toBe('wss://voz.ryvak.gg');
  });

  it('rechaza http:// porque WebSocket necesita su propio esquema', () => {
    vi.stubEnv('VITE_SFU_URL', 'https://voz.ryvak.gg');
    expect(readSfuUrl()).toBeNull();
  });

  it('rechaza basura en vez de intentar conectar', () => {
    vi.stubEnv('VITE_SFU_URL', 'no es una url');
    expect(readSfuUrl()).toBeNull();
  });

  it('una ruta relativa solo vale en desarrollo, no en el build de produccion', () => {
    vi.stubEnv('VITE_SFU_URL', '/sfu');
    // En Vitest import.meta.env.PROD es false, así que aquí sí se resuelve
    // contra el origen actual (jsdom). El puerto da igual: lo que importa es
    // que sea absoluta y apunte a /sfu.
    expect(readSfuUrl()).toMatch(/^ws:\/\/[^/]+\/sfu$/);
  });

  it('una URL absoluta funciona igual en produccion', () => {
    vi.stubEnv('VITE_SFU_URL', 'wss://voz.ryvak.gg/');
    // La barra final se quita: las salas se montan encima.
    expect(readSfuUrl()).toBe('wss://voz.ryvak.gg');
  });

  it('un esquema raro no se confunde con WebSocket', () => {
    for (const url of ['http://x.com', 'wsst://x', 'ftp://x', 'javascript:alert(1)']) {
      vi.stubEnv('VITE_SFU_URL', url);
      expect(readSfuUrl()).toBeNull();
    }
  });
});

describe('adaptador de señales', () => {
  it('traduce una señal de malla al formato del SFU', () => {
    const out = toSfuSignal({
      roomId: 'voice:gaming-4',
      fromUser: 'me',
      toUser: 'alex',
      kind: 'offer',
      payload: { type: 'offer', sdp: 'x' },
    });
    expect(out.to).toBe('alex');
    expect(out.kind).toBe('offer');
  });
});

describe('etiqueta de estado', () => {
  it('sin SFU dice que va por malla', () => {
    expect(sfuStatusLabel(false, false, null)).toContain('Malla');
  });

  it('configurado pero desconectado lo dice', () => {
    expect(sfuStatusLabel(true, false, null)).toContain('desconectado');
  });

  it('conectado muestra la latencia', () => {
    expect(sfuStatusLabel(true, true, 24)).toBe('SFU · 24 ms');
  });

  it('conectado sin medición todavía no inventa un número', () => {
    expect(sfuStatusLabel(true, true, null)).toBe('SFU conectado');
  });
});

describe('cliente: fallos controlados', () => {
  it('una URL inválida se rechaza sin lanzar', async () => {
    const conn = new SfuConnection('no-es-ws', 'sala', 'Yo');
    await expect(conn.connect()).rejects.toThrow();
  });

  it('cerrar dos veces no lanza', () => {
    const conn = new SfuConnection('ws://localhost:1', 'sala', 'Yo');
    expect(() => {
      conn.close();
      conn.close();
    }).not.toThrow();
  });
});
