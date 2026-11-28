import { describe, expect, it } from 'vitest';
import { DEFAULT_VOICE_PREFS, computeLevel, isVoiceSupported } from './voice';
import { listAudioInputs, measureMicLatency } from './voice';

/**
 * jsdom no implementa WebRTC ni getUserMedia, así que aquí se prueba lo que
 * sí es determinista: el cálculo de nivel (que es lo que alimenta el medidor
 * visible) y las rutas de degradación.
 */

describe('medidor de nivel de audio', () => {
  function mockAnalyser(samples: number[]): AnalyserNode {
    return {
      fftSize: samples.length,
      getByteTimeDomainData: (buf: Uint8Array) => {
        samples.forEach((s, i) => {
          buf[i] = s;
        });
      },
    } as unknown as AnalyserNode;
  }

  it('devuelve 0 con silencio absoluto', () => {
    const analyser = mockAnalyser(new Array(64).fill(128));
    const buffer = new Uint8Array(64);
    expect(computeLevel(analyser, buffer)).toBe(0);
  });

  it('detecta señal y satura en 1', () => {
    const analyser = mockAnalyser(new Array(64).fill(0));
    const buffer = new Uint8Array(64);
    const level = computeLevel(analyser, buffer);
    expect(level).toBeGreaterThan(0.9);
    expect(level).toBeLessThanOrEqual(1);
  });

  it('una señal débil produce un nivel pequeño pero distinto de cero', () => {
    const analyser = mockAnalyser(new Array(64).fill(140));
    const buffer = new Uint8Array(64);
    const level = computeLevel(analyser, buffer);
    expect(level).toBeGreaterThan(0);
    expect(level).toBeLessThan(0.5);
  });
});

describe('degradación sin WebRTC', () => {
  it('isVoiceSupported es false en jsdom', () => {
    expect(isVoiceSupported()).toBe(false);
  });

  it('listAudioInputs devuelve vacío en vez de lanzar', async () => {
    await expect(listAudioInputs()).resolves.toEqual([]);
  });

  it('measureMicLatency devuelve null si no hay soporte', async () => {
    await expect(measureMicLatency()).resolves.toBeNull();
  });
});

describe('preferencias por defecto', () => {
  it('el procesamiento arranca activado (lo esperado en una app de chat)', () => {
    expect(DEFAULT_VOICE_PREFS.noiseSuppression).toBe(true);
    expect(DEFAULT_VOICE_PREFS.echoCancellation).toBe(true);
    expect(DEFAULT_VOICE_PREFS.outputVolume).toBeGreaterThan(0);
    expect(DEFAULT_VOICE_PREFS.outputVolume).toBeLessThanOrEqual(1);
  });
});
