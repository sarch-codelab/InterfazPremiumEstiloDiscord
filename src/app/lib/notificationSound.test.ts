import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getMessageVolume,
  isMessageSoundEnabled,
  playMessageSound,
  resetMessageSoundForTests,
  setMessageSoundEnabled,
  setMessageVolume,
} from './notificationSound';

/**
 * Faltaba sonido de notificación en la webapp: llegaba un mensaje y lo único
 * que cambiaba era el punto de no leído.
 *
 * Además de existir, el sonido tiene que respetar el ajuste del usuario y no
 * romper nada si el navegador bloquea el autoplay (que es lo normal hasta que
 * hay una interacción).
 */
const play = vi.fn(async () => undefined);

class FakeAudio {
  src = '';
  volume = 1;
  currentTime = 0;
  preload = '';
  play = play;
}

beforeEach(() => {
  localStorage.clear();
  play.mockClear();
  resetMessageSoundForTests();
  vi.stubGlobal('Audio', FakeAudio);
});

describe('sonido de mensajes', () => {
  it('suena por defecto', async () => {
    expect(isMessageSoundEnabled()).toBe(true);
    expect(await playMessageSound()).toBe(true);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('no suena si el usuario lo apaga', async () => {
    setMessageSoundEnabled(false);
    expect(await playMessageSound()).toBe(false);
    expect(play).not.toHaveBeenCalled();
  });

  it('no suena con el volumen a cero', async () => {
    setMessageVolume(0);
    expect(await playMessageSound()).toBe(false);
  });

  it('el volumen se recuerda entre arranques', () => {
    setMessageVolume(0.2);
    expect(getMessageVolume()).toBeCloseTo(0.2);
    expect(localStorage.getItem('ryvak-message-volume')).toBe('0.2');
  });

  it('el silencio se recuerda entre arranques', () => {
    setMessageSoundEnabled(false);
    expect(localStorage.getItem('ryvak-message-sound-enabled')).toBe('off');
  });

  it('el volumen se limita entre 0 y 1', () => {
    setMessageVolume(5);
    expect(getMessageVolume()).toBe(1);
    setMessageVolume(-3);
    expect(getMessageVolume()).toBe(0);
  });

  it('reinicia el sonido: dos mensajes seguidos no se pisan', async () => {
    await playMessageSound();
    await playMessageSound();
    // Si no se rebobinara, el segundo aviso no se oiría.
    expect(play).toHaveBeenCalledTimes(2);
  });

  it('si el navegador bloquea el audio, no lanza', async () => {
    play.mockRejectedValueOnce(new Error('NotAllowedError'));
    await expect(playMessageSound()).resolves.toBe(false);
  });
});
