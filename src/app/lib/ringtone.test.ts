/**
 * El tono de llamada "Midnight Circuit".
 *
 * Lo importante no es que suene, es cuándo suena. Un tono que se dispara al
 * entrar tú solo, o que no se puede bajar, es peor que no tener tono.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __resetRingtoneForTests,
  getRingtoneVolume,
  isRingtoneEnabled,
  ring,
  setRingtoneEnabled,
  setRingtoneVolume,
  startTone,
  stopRing,
} from './ringtone';

class FakeAudio {
  static created: FakeAudio[] = [];
  src: string;
  volume = 1;
  currentTime = 0;
  loop = false;
  preload = '';
  playCalls = 0;
  pauseCalls = 0;
  shouldFail = false;

  constructor(src?: string) {
    this.src = src ?? '';
    FakeAudio.created.push(this);
  }

  async play(): Promise<void> {
    this.playCalls += 1;
    if (this.shouldFail) throw new Error('bloqueado por el navegador');
  }

  pause(): void {
    this.pauseCalls += 1;
  }
}

beforeEach(() => {
  FakeAudio.created = [];
  __resetRingtoneForTests();
  localStorage.clear();
  vi.stubGlobal('Audio', FakeAudio);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('tono de llamada', () => {
  it('usa la pista de Midnight Circuit', async () => {
    expect(await ring()).toBe(true);
    expect(FakeAudio.created[0].src).toContain('ringtone-midnight-circuit');
  });

  it('el tono de llamada se repite; el de inicio no', async () => {
    await ring();
    await startTone();
    const [ringAudio, startAudio] = FakeAudio.created;
    expect(ringAudio.loop).toBe(true);
    expect(startAudio.loop).toBe(false);
    expect(startAudio.src).toContain('call-start');
  });

  it('si el navegador bloquea el autoplay devuelve false en vez de lanzar', async () => {
    const original = FakeAudio.prototype.play;
    FakeAudio.prototype.play = async function (this: FakeAudio) {
      throw new Error('bloqueado');
    };
    await expect(ring()).resolves.toBe(false);
    FakeAudio.prototype.play = original;
  });

  it('desactivado, no suena', async () => {
    setRingtoneEnabled(false);
    expect(await ring()).toBe(false);
    expect(FakeAudio.created).toHaveLength(0);
    expect(isRingtoneEnabled()).toBe(false);
  });

  it('con reduced-motion no suena: hay gente a la que un ruido repentino le sienta mal', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce') }));
    expect(await ring()).toBe(false);
  });

  it('el volumen se aplica y se recuerda entre sesiones', () => {
    setRingtoneVolume(0.2);
    expect(getRingtoneVolume()).toBeCloseTo(0.2);
    expect(localStorage.getItem('ryvak-ringtone-volume')).toBe('0.2');
    setRingtoneVolume(2);
    expect(getRingtoneVolume()).toBe(1);
    setRingtoneVolume(-1);
    expect(getRingtoneVolume()).toBe(0);
  });

  it('stopRing pausa el tono en curso', async () => {
    await ring();
    stopRing();
    expect(FakeAudio.created[0].pauseCalls).toBe(1);
    expect(FakeAudio.created[0].currentTime).toBe(0);
  });

  it('reutiliza el mismo elemento: no crea uno por aviso', async () => {
    await ring();
    await ring();
    await ring();
    expect(FakeAudio.created.filter((a) => a.src.includes('ringtone'))).toHaveLength(1);
  });
});
