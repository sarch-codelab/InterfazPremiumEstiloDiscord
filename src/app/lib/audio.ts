/**
 * Reproductor de audio real basado en la API de Audio de HTML5.
 *
 * Usa una única instancia de `Audio` fuera de React (para que sobreviva a los
 * re-render) y notifica cambios por suscripción. Si una pista no se puede
 * cargar (sin red o archivo ausente) se desbloquea la UI en modo "sin audio"
 * en vez de quedarse colgada.
 */

export interface Track {
  id: string;
  title: string;
  artist: string;
  src: string;
  duration: number;
}

export const TRACKS: Track[] = [
  {
    id: 'aurora-drift',
    title: 'Aurora Drift',
    artist: 'Nebula Waves',
    src: '/audio/aurora-drift.wav',
    duration: 180,
  },
  {
    id: 'midnight-circuit',
    title: 'Midnight Circuit',
    artist: 'Synth Collective',
    src: '/audio/midnight-circuit.wav',
    duration: 180,
  },
];

export interface PlayerSnapshot {
  trackIndex: number;
  playing: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: boolean;
  /** true si el navegador no pudo cargar el archivo de audio. */
  unavailable: boolean;
}

const initial: PlayerSnapshot = {
  trackIndex: 0,
  playing: false,
  currentTime: 0,
  duration: TRACKS[0].duration,
  volume: 0.75,
  muted: false,
  shuffle: false,
  repeat: false,
  unavailable: false,
};

let snapshot: PlayerSnapshot = initial;
const listeners = new Set<() => void>();

function patch(next: Partial<PlayerSnapshot>) {
  snapshot = { ...snapshot, ...next };
  listeners.forEach((l) => l());
}

export function subscribePlayer(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function getPlayer(): PlayerSnapshot {
  return snapshot;
}

/* -------------------------------------------------------------------------- */

let audio: HTMLAudioElement | null = null;

function getAudio(): HTMLAudioElement {
  if (!audio) {
    audio = new Audio();
    audio.preload = 'metadata';
    audio.loop = true; // las pistas son bucles de 30 s
    audio.volume = snapshot.volume;

    audio.addEventListener('timeupdate', () => {
      if (audio) patch({ currentTime: audio.currentTime });
    });
    audio.addEventListener('loadedmetadata', () => {
      if (audio && Number.isFinite(audio.duration)) patch({ duration: audio.duration });
    });
    // Con loop activo el evento 'ended' no se dispara; se deja por si se desactiva.
    audio.addEventListener('error', () => {
      // Sin archivo o sin red: la app sigue siendo usable, el reproductor
      // muestra un aviso y el botón de play queda deshabilitado.
      patch({ playing: false, unavailable: true });
    });
    audio.addEventListener('play', () => patch({ playing: true }));
    audio.addEventListener('pause', () => patch({ playing: false }));
  }
  return audio;
}

function loadTrack(index: number, autoplay: boolean) {
  const track = TRACKS[index];
  if (!track) return;
  const el = getAudio();
  el.src = track.src;
  patch({
    trackIndex: index,
    currentTime: 0,
    duration: track.duration,
    unavailable: false,
    playing: autoplay,
  });
  if (autoplay) {
    // En jsdom (y en navegadores viejos) `play()` puede no devolver promesa:
    // sin este envoltorio, el `.catch` revienta y tumba la prueba entera.
    try {
      void Promise.resolve(el.play()).catch(() => patch({ playing: false }));
    } catch {
      patch({ playing: false });
    }
  }
}

export const player = {
  /** Empieza a sonar sin alternar. Si ya suena, no hace nada. */
  play() {
    if (snapshot.playing) return;
    const el = getAudio();
    if (!el.src) {
      loadTrack(snapshot.trackIndex, true);
      return;
    }
    void el
      .play()
      .then(() => patch({ unavailable: false }))
      .catch(() => patch({ playing: false }));
  },

  playPause() {
    const el = getAudio();
    if (!el.src) {
      loadTrack(snapshot.trackIndex, true);
      return;
    }
    if (snapshot.playing) {
      el.pause();
      patch({ playing: false });
    } else {
      void el
        .play()
        .then(() => patch({ unavailable: false }))
        .catch(() => patch({ playing: false }));
    }
  },

  next(auto = false) {
    if (snapshot.unavailable && !auto) return;
    const count = TRACKS.length;
    const nextIndex = snapshot.shuffle
      ? (() => {
          let i = snapshot.trackIndex;
          while (count > 1 && i === snapshot.trackIndex) i = Math.floor(Math.random() * count);
          return i;
        })()
      : (snapshot.trackIndex + 1) % count;
    loadTrack(nextIndex, snapshot.playing || auto);
  },

  prev() {
    const el = getAudio();
    if (el.currentTime > 3) {
      el.currentTime = 0;
      patch({ currentTime: 0 });
      return;
    }
    const count = TRACKS.length;
    loadTrack((snapshot.trackIndex - 1 + count) % count, snapshot.playing);
  },

  seek(seconds: number) {
    const el = getAudio();
    if (!el.src) return;
    el.currentTime = seconds;
    patch({ currentTime: seconds });
  },

  setVolume(volume: number) {
    const v = Math.min(1, Math.max(0, volume));
    getAudio().volume = v;
    patch({ volume: v, muted: v === 0 });
  },

  toggleMute() {
    const el = getAudio();
    const muted = !snapshot.muted;
    el.muted = muted;
    patch({ muted });
  },

  toggleShuffle() {
    patch({ shuffle: !snapshot.shuffle });
  },

  toggleRepeat() {
    patch({ repeat: !snapshot.repeat });
  },

  selectTrack(index: number) {
    loadTrack(index, true);
  },

  /** Restaura el volumen guardado sin reproducir nada. */
  init() {
    getAudio().volume = snapshot.volume;
  },
};

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
