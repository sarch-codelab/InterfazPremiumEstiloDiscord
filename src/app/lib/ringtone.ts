/**
 * Tono de llamada "Midnight Circuit".
 *
 * Suena cuando alguien entra a una llamada de voz en la que ya estás. Es el
 * mismo motivo que la pista del reproductor (arpegio sobre Am - G), pero
 * sintetizado como campana corta: un tono, no música.
 *
 * Dos piezas, porque son dos situaciones distintas:
 *
 *  - `ring()`: alguien te llama o se une a tu llamada. Suena hasta que se
 *    descarta. Se repite.
 *  - `startTone()`: empiezas tú una llamada de grupo. Un golpe corto, porque
 *    el grupo ya está dentro y no hay nada que contestar.
 *
 * Reglas deliberadas:
 *  - Nunca lanza. Un tono que rompe la app al entrar a una llamada sería peor
 *    que no tener tono: todo va dentro de try/catch y los fallos son mudos.
 *  - Respeta `prefers-reduced-motion`, que en muchos sistemas también significa
 *    "no me hagas ruido de repente".
 *  - El volumen es ajustable y se persiste aparte del volumen de la voz: bajar
 *    el tono no debe bajar a la gente que habla.
 */

export type RingtoneName = 'ring' | 'start';

const SOURCES: Record<RingtoneName, string> = {
  ring: '/audio/ringtone-midnight-circuit.wav',
  start: '/audio/call-start.wav',
};

const VOLUME_KEY = 'ryvak-ringtone-volume';
const ENABLED_KEY = 'ryvak-ringtone-enabled';

/** Un solo elemento por sonido: recrearlos por llamada filtra latencia. */
const elements = new Map<RingtoneName, HTMLAudioElement>();

/** Volumen 0..1. Se lee una vez; el setter lo persiste. */
let volume = readStoredVolume();
let enabled = readStoredEnabled();

function readStoredVolume(): number {
  try {
    const raw = localStorage.getItem(VOLUME_KEY);
    if (raw === null) return 0.55;
    const value = Number(raw);
    return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.55;
  } catch {
    return 0.55;
  }
}

function readStoredEnabled(): boolean {
  try {
    return localStorage.getItem(ENABLED_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function getRingtoneVolume(): number {
  return volume;
}

export function isRingtoneEnabled(): boolean {
  return enabled;
}

export function setRingtoneVolume(value: number): void {
  volume = Math.min(1, Math.max(0, value));
  try {
    localStorage.setItem(VOLUME_KEY, String(volume));
  } catch {
    /* almacenamiento bloqueado: el valor vive en memoria */
  }
  for (const audio of elements.values()) audio.volume = volume;
}

export function setRingtoneEnabled(value: boolean): void {
  enabled = value;
  try {
    localStorage.setItem(ENABLED_KEY, value ? 'on' : 'off');
  } catch {
    /* idem */
  }
  if (!value) stopRing();
}

function prefersSilence(): boolean {
  try {
    return (
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true ||
      window.matchMedia?.('(prefers-reduced-audio: reduce)').matches === true
    );
  } catch {
    return false;
  }
}

function elementFor(name: RingtoneName): HTMLAudioElement | null {
  if (typeof Audio === 'undefined') return null;
  let audio = elements.get(name);
  if (!audio) {
    audio = new Audio(SOURCES[name]);
    audio.preload = 'auto';
    audio.loop = name === 'ring';
    elements.set(name, audio);
  }
  audio.volume = volume;
  return audio;
}

/**
 * Empieza a sonar. Devuelve `false` si el navegador lo bloqueó.
 *
 * Los navegadores exigen un gesto del usuario antes de reproducir audio. Si
 * nunca ha habido uno (la persona abrió la app y alguien entró a su llamada
 * sin que tocara nada), la promesa se rechaza y aquí se devuelve `false`: quien
 * llama puede avisar en pantalla en vez de fingir que sonó.
 */
export async function ring(): Promise<boolean> {
  if (!enabled || prefersSilence()) return false;
  const audio = elementFor('ring');
  if (!audio) return false;
  try {
    audio.currentTime = 0;
    await audio.play();
    return true;
  } catch {
    return false;
  }
}

/** Un golpe corto, sin repetición. */
export async function startTone(): Promise<boolean> {
  if (!enabled || prefersSilence()) return false;
  const audio = elementFor('start');
  if (!audio) return false;
  try {
    audio.currentTime = 0;
    await audio.play();
    return true;
  } catch {
    return false;
  }
}

export function stopRing(): void {
  const audio = elements.get('ring');
  if (!audio) return;
  try {
    audio.pause();
    audio.currentTime = 0;
  } catch {
    /* si el elemento está en mal estado, se ignora */
  }
}

/** Para pruebas: deja el módulo como recién importado. */
export function __resetRingtoneForTests(): void {
  for (const audio of elements.values()) {
    try {
      audio.pause();
    } catch {
      /* idem */
    }
  }
  elements.clear();
  volume = 0.55;
  enabled = true;
}
