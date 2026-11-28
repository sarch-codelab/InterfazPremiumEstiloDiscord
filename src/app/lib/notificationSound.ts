/**
 * Sonido de mensaje nuevo.
 *
 * Faltaba: llegaban los mensajes y no se oía nada, sólo aparecía el punto de no
 * leído. Es el mismo timbre de campana que el tono de llamada (Midnight
 * Circuit) pero dos notas y 0,34 s, porque un aviso de mensaje puede llegar
 * varias veces seguidas y un tono largo se hace insoportable.
 *
 * Reglas:
 *  - Nunca lanza. Un sonido que rompe la app al recibir un mensaje es peor que
 *    no tener sonido.
 *  - Volumen y silencio propios, separados del volumen de la voz y del tono de
 *    llamada: quien baja uno no quiere bajar los demás.
 *  - Los navegadores no dejan sonar audio antes de que el usuario interactúe
 *    con la página. Si la reproducción falla, se ignora sin ruido en consola.
 */

const SOURCE = '/audio/message-ping.wav';
const VOLUME_KEY = 'ryvak-message-volume';
const ENABLED_KEY = 'ryvak-message-sound-enabled';

let volume = readVolume();
let enabled = readEnabled();
/** Un solo elemento, como en el tono de llamada: recrearlo mete latencia. */
let element: HTMLAudioElement | null = null;

function readVolume(): number {
  try {
    const raw = localStorage.getItem(VOLUME_KEY);
    if (raw === null) return 0.45;
    const value = Number(raw);
    return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.45;
  } catch {
    return 0.45;
  }
}

function readEnabled(): boolean {
  try {
    return localStorage.getItem(ENABLED_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function getMessageVolume(): number {
  return volume;
}

export function isMessageSoundEnabled(): boolean {
  return enabled;
}

export function setMessageVolume(value: number): void {
  volume = Math.min(1, Math.max(0, value));
  try {
    localStorage.setItem(VOLUME_KEY, String(volume));
  } catch {
    /* almacenamiento bloqueado: se queda sólo en memoria */
  }
  if (element) element.volume = volume;
}

export function setMessageSoundEnabled(on: boolean): void {
  enabled = on;
  try {
    localStorage.setItem(ENABLED_KEY, on ? 'on' : 'off');
  } catch {
    /* idem */
  }
}

/**
 * Suena el aviso. Devuelve `false` si el navegador lo bloqueó o está silenciado.
 *
 * `restart` es importante: si llegan dos mensajes seguidos hay que volver a
 * empezar el sonido, no ignorarlo porque el primero sigue sonando.
 */
export async function playMessageSound(): Promise<boolean> {
  if (!enabled || volume <= 0) return false;
  try {
    if (!element) {
      element = new Audio(SOURCE);
      element.preload = 'auto';
    }
    element.volume = volume;
    element.currentTime = 0;
    await element.play();
    return true;
  } catch {
    // Autoplay bloqueado por el navegador, o archivo sin cargar: silencio.
    return false;
  }
}

/** Solo para pruebas: olvida el elemento cacheado y el estado persistido. */
export function resetMessageSoundForTests(): void {
  element = null;
  volume = 0.45;
  enabled = true;
  try {
    localStorage.removeItem(VOLUME_KEY);
    localStorage.removeItem(ENABLED_KEY);
  } catch {
    /* idem */
  }
}
