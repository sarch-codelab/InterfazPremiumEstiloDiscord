import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  Pause,
  Play,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Music,
  AlertCircle,
  ChevronDown,
  X,
} from 'lucide-react';
import { formatTime, getPlayer, player, subscribePlayer, TRACKS } from '../lib/audio';

interface MusicPlayerProps {
  /** Cierra el reproductor. Sin esto no había forma de quitarlo de en medio. */
  onClose?: () => void;
}

export function MusicPlayer({ onClose }: MusicPlayerProps) {
  const snap = useSyncExternalStore(subscribePlayer, getPlayer, getPlayer);
  const [listOpen, setListOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const track = TRACKS[snap.trackIndex];

  useEffect(() => {
    player.init();
  }, []);

  const progress = snap.duration > 0 ? (snap.currentTime / snap.duration) * 100 : 0;

  return (
    <section
      aria-label="Reproductor de música"
      className="relative bg-(--app-bg-2) border-t border-white/10 px-2 md:px-4 py-2 md:py-0 md:h-20 flex flex-col md:flex-row md:items-center md:justify-between gap-2 md:gap-4 shadow-2xl"
    >
      <div className="absolute right-1 -top-8 flex items-center gap-1 md:-top-9">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Expandir reproductor' : 'Plegar reproductor'}
          className="w-8 h-8 rounded-full bg-(--app-bg-2) border border-white/10 text-(--app-text)/70 hover:text-(--app-text) flex items-center justify-center"
        >
          <ChevronDown className={`w-4 h-4 transition-transform ${collapsed ? 'rotate-180' : ''}`} aria-hidden />
        </button>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar reproductor"
            className="w-8 h-8 rounded-full bg-(--app-bg-2) border border-white/10 text-(--app-text)/70 hover:text-(--app-text) flex items-center justify-center"
          >
            <X className="w-4 h-4" aria-hidden />
          </button>
        )}
      </div>
      {/* Info de la pista */}
      <div className="flex items-center gap-2 md:gap-3 md:w-64 flex-shrink-0 min-w-0">
        <div
          className="w-10 h-10 md:w-12 md:h-12 rounded-lg bg-gradient-to-br from-[#7C3AED] to-[#A3F51E] flex items-center justify-center shadow-lg flex-shrink-0"
          aria-hidden
        >
          <Music className="w-5 h-5 text-white" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs md:text-sm font-semibold text-(--app-text) truncate">{track.title}</p>
          <p className="text-[10px] md:text-xs text-(--app-text)/60 truncate">{track.artist}</p>
        </div>
        <button
          type="button"
          onClick={() => setListOpen((v) => !v)}
          aria-expanded={listOpen}
          aria-label="Ver lista de reproducción"
          className="md:hidden text-[11px] px-2 py-1 rounded bg-(--app-bg-3) text-(--app-text)/80"
        >
          Lista
        </button>
      </div>

      {collapsed ? null : (
      <>
      {/* Controles */}
      <div className="flex-1 flex flex-col items-center gap-1 max-w-2xl w-full">
        <div className="flex items-center gap-1 md:gap-3">
          <button
            type="button"
            onClick={player.toggleShuffle}
            aria-pressed={snap.shuffle}
            aria-label="Aleatorio"
            className={`hidden md:inline-flex p-2 rounded-md hover:bg-(--app-bg-3)/60 ${
              snap.shuffle ? 'text-[#A3F51E]' : 'text-(--app-text)/60'
            }`}
          >
            <Shuffle className="w-4 h-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={player.prev}
            aria-label="Pista anterior"
            className="p-2 rounded-md text-(--app-text)/70 hover:text-(--app-text) hover:bg-(--app-bg-3)/60"
          >
            <SkipBack className="w-4 h-4 md:w-5 md:h-5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={player.playPause}
            disabled={snap.unavailable}
            aria-label={snap.playing ? 'Pausar' : 'Reproducir'}
            className="w-10 h-10 bg-[#7C3AED] hover:bg-[#6B2ED6] disabled:opacity-40 disabled:pointer-events-none rounded-full flex items-center justify-center shadow-lg transition-colors"
          >
            {snap.playing ? (
              <Pause className="w-5 h-5 text-white" aria-hidden />
            ) : (
              <Play className="w-5 h-5 text-white ml-0.5" aria-hidden />
            )}
          </button>
          <button
            type="button"
            onClick={() => player.next()}
            aria-label="Pista siguiente"
            className="p-2 rounded-md text-(--app-text)/70 hover:text-(--app-text) hover:bg-(--app-bg-3)/60"
          >
            <SkipForward className="w-4 h-4 md:w-5 md:h-5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={player.toggleRepeat}
            aria-pressed={snap.repeat}
            aria-label="Repetir"
            className={`hidden md:inline-flex p-2 rounded-md hover:bg-(--app-bg-3)/60 ${
              snap.repeat ? 'text-[#A3F51E]' : 'text-(--app-text)/60'
            }`}
          >
            <Repeat className="w-4 h-4" aria-hidden />
          </button>
        </div>

        <div className="w-full flex items-center gap-2">
          <span className="text-[10px] md:text-xs text-(--app-text)/70 w-9 text-right tabular-nums">
            {formatTime(snap.currentTime)}
          </span>
          <label htmlFor="track-progress" className="sr-only">
            Posición de la pista
          </label>
          <input
            id="track-progress"
            type="range"
            min={0}
            max={Math.max(1, Math.floor(snap.duration))}
            value={Math.floor(snap.currentTime)}
            onChange={(e) => player.seek(Number(e.target.value))}
            disabled={snap.unavailable}
            aria-valuetext={`${formatTime(snap.currentTime)} de ${formatTime(snap.duration)}`}
            className="flex-1 h-1.5 accent-[#7C3AED] cursor-pointer disabled:opacity-40"
          />
          <span className="text-[10px] md:text-xs text-(--app-text)/70 w-9 tabular-nums">
            {formatTime(snap.duration)}
          </span>
        </div>
        <div
          aria-hidden
          className="hidden md:block w-full h-1 bg-(--app-bg-4) rounded-full overflow-hidden -mt-2"
        >
          <div
            className="h-full bg-gradient-to-r from-[#7C3AED] to-[#A3F51E] transition-[width] duration-200"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Volumen */}
      <div className="hidden md:flex items-center gap-2 md:w-64 justify-end">
        <button
          type="button"
          onClick={player.toggleMute}
          aria-label={snap.muted ? 'Activar sonido' : 'Silenciar'}
          aria-pressed={snap.muted}
          className="p-1.5 rounded-md text-(--app-text)/70 hover:text-(--app-text) hover:bg-(--app-bg-3)/60"
        >
          {snap.muted || snap.volume === 0 ? (
            <VolumeX className="w-5 h-5" aria-hidden />
          ) : (
            <Volume2 className="w-5 h-5" aria-hidden />
          )}
        </button>
        <label htmlFor="volume" className="sr-only">
          Volumen
        </label>
        <input
          id="volume"
          type="range"
          min={0}
          max={100}
          value={Math.round((snap.muted ? 0 : snap.volume) * 100)}
          onChange={(e) => player.setVolume(Number(e.target.value) / 100)}
          className="w-24 h-1.5 accent-[#7C3AED] cursor-pointer"
        />
        <span className="text-xs text-(--app-text)/70 w-8 tabular-nums">
          {Math.round((snap.muted ? 0 : snap.volume) * 100)}%
        </span>
      </div>

      {snap.unavailable && (
        <div
          role="status"
          className="absolute inset-x-0 -top-9 mx-auto w-fit flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#F04452]/20 border border-[#F04452]/40 text-xs text-(--app-text)"
        >
          <AlertCircle className="w-3.5 h-3.5 text-[#F04452]" aria-hidden />
          Las pistas de audio no están disponibles en este entorno.
        </div>
      )}

      {/* Lista de reproducción (móvil y escritorio) */}
      {listOpen && (
        <div className="absolute bottom-full left-0 right-0 mb-1 mx-2 bg-(--app-bg-2) border border-white/10 rounded-xl shadow-2xl p-2 z-30">
          <p className="text-[11px] uppercase tracking-wide text-(--app-text)/60 px-2 py-1">Lista</p>
          <ul className="space-y-0.5">
            {TRACKS.map((t, index) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => {
                    player.selectTrack(index);
                    setListOpen(false);
                  }}
                  aria-current={index === snap.trackIndex}
                  className={`w-full text-left px-2 py-1.5 rounded-md text-sm flex items-center justify-between gap-2 ${
                    index === snap.trackIndex
                      ? 'bg-[#7C3AED]/25 text-(--app-text)'
                      : 'text-(--app-text)/70 hover:bg-(--app-bg-3)/60'
                  }`}
                >
                  <span className="truncate">{t.title}</span>
                  <span className="text-xs text-(--app-text)/50">{t.artist}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      </>
      )}
    </section>
  );
}
