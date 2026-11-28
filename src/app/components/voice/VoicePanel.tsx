import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Headphones,
  Loader2,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  PhoneOff,
  Settings2,
  Signal,
  TriangleAlert,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  DEFAULT_VOICE_PREFS,
  VoiceEngine,
  isTurnConfigured,
  isVoiceSupported,
  listAudioInputs,
  type AudioDeviceOption,
  type VoicePrefs,
  type VoiceStatus,
} from '../../lib/voice';
import { isBackendConfigured } from '../../lib/supabaseClient';
import { isSfuConfigured, type SfuPeerInfo } from '../../lib/sfu';
import {
  leaveVoicePresence,
  listVoicePresence,
  subscribeVoicePresence,
  subscribeVoiceSignals,
  upsertVoicePresence,
  sendVoiceSignal,
} from '../../lib/backend';
import {
  getRingtoneVolume,
  isRingtoneEnabled,
  ring,
  setRingtoneEnabled,
  setRingtoneVolume,
  startTone,
  stopRing,
} from '../../lib/ringtone';
import { OWN_USER_ID } from '../../store/store';
import { IconButton } from '../ui/IconButton';

interface VoicePanelProps {
  /** Canal de voz al que se entra. */
  roomId: string;
  roomName: string;
  displayName: string;
  onClose: () => void;
}

/**
 * Panel de voz.
 *
 * Regla de honestidad: si no hay backend, se dice y se ofrece una prueba real
 * de micrófono (medidor en vivo). No se simula una llamada falsa.
 */
export function VoicePanel({ roomId, roomName, displayName, onClose }: VoicePanelProps) {
  const engineRef = useRef<VoiceEngine | null>(null);
  const [status, setStatus] = useState<VoiceStatus>('idle');
  const [detail, setDetail] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const [muted, setMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [prefs, setPrefs] = useState<VoicePrefs>({ ...DEFAULT_VOICE_PREFS });
  const [devices, setDevices] = useState<AudioDeviceOption[]>([]);
  const [showSettings, setShowSettings] = useState(false);
  const [peak, setPeak] = useState(0);
  const [peers, setPeers] = useState<SfuPeerInfo[]>([]);
  const [transport, setTransport] = useState<'sfu' | 'mesh' | 'local'>('local');
  const [latency, setLatency] = useState<number | null>(null);
  const [peerLevels, setPeerLevels] = useState<Record<string, number>>({});
  const [sharing, setSharing] = useState(false);
  const [shareOwner, setShareOwner] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [ringVolume, setRingVolume] = useState(getRingtoneVolume);
  const [ringOn, setRingOn] = useState(isRingtoneEnabled);
  /** Quién estaba en la sala cuando entré: se usa para distinguir entradas. */
  const knownPeers = useRef<Set<string>>(new Set());
  const screenRef = useRef<HTMLVideoElement | null>(null);

  const supported = isVoiceSupported();
  const remote = isBackendConfigured();

  useEffect(() => {
    const engine = new VoiceEngine({
      onStatus: (s, d) => {
        setStatus(s);
        setDetail(d ?? null);
      },
      onLevel: (l) => setLevel(l),
      onError: (m) => setDetail(m),
      onPeers: (list, t) => {
        setPeers(list);
        setTransport(t);
      },
      onScreenShare: (id) => {
        setShareOwner(id);
        setSharing(engineRef.current?.isSharingScreen() ?? false);
      },
      onParticipantLevel: (id, l) => {
        setPeerLevels((prev) => (Math.abs((prev[id] ?? 0) - l) > 0.06 ? { ...prev, [id]: l } : prev));
      },
    });
    engineRef.current = engine;
    engine.setPrefs(prefs);

    let unsubPresence: (() => void) | null = null;
    void (async () => {
      // `join` ya pide el micrófono. Volver a llamarlo aquí encendía dos veces
      // el dispositivo y dejaba el primero huérfano.
      // La presencia va antes de anunciarse: el que entra tiene que encontrar
      // ya a los demás en la lista, o su aviso de entrada no le llega a nadie.
      if (remote) {
        await upsertVoicePresence({
          roomId,
          userId: OWN_USER_ID,
          display: displayName,
          muted: false,
        });
      }
      const joined = remote
        ? await engine.join({
            roomId,
            userId: OWN_USER_ID,
            display: displayName,
            sendSignal: (signal) => {
              if (signal.toUser === '*') {
                // Realtime solo entrega filas cuyo `to_user` sea mi id: una fila
                // con '*' no la ve nadie. El aviso de sala se reparte persona a
                // persona.
                void listVoicePresence(roomId).then((res) => {
                  if (!res.ok) return;
                  for (const person of res.data) {
                    if (person.userId === OWN_USER_ID) continue;
                    void sendVoiceSignal({
                      roomId,
                      fromUser: OWN_USER_ID,
                      toUser: person.userId,
                      kind: signal.kind,
                      payload: signal.payload,
                    });
                  }
                });
                return;
              }
              void sendVoiceSignal({
                roomId: signal.roomId,
                fromUser: OWN_USER_ID,
                toUser: signal.toUser,
                kind: signal.kind,
                payload: signal.payload,
              });
            },
            /**
             * La fuente entrega la señal al motor. Antes el panel recibía un
             * handler y no lo usaba (`void signal;`), así que ninguna señal
             * llegaba nunca: dos personas en un canal no se oían.
             */
            subscribeSignals: () => {
              // La suscripción es asíncrona; se devuelve un cleanup que espera.
              let unsub: (() => void) | null = null;
              let disposed = false;
              void subscribeVoiceSignals(roomId, OWN_USER_ID, (signal) => {
                engine.receiveSignal({
                  roomId: signal.roomId,
                  fromUser: signal.fromUser,
                  toUser: OWN_USER_ID,
                  kind: signal.kind as 'offer' | 'answer' | 'ice' | 'join' | 'leave',
                  payload: signal.payload,
                });
              }).then((fn) => {
                if (disposed) fn();
                else unsub = fn;
              });
              return () => {
                disposed = true;
                unsub?.();
              };
            },
          })
        : await engine.startMicrophone();
      if (!joined) return;
      setDevices(await listAudioInputs());
      if (remote) {
        // Quién ya estaba: si hay alguien, esto es una llamada de grupo y suena
        // el golpe corto. Si la sala estaba vacía, no hay llamada todavía.
        const present = await listVoicePresence(roomId);
        if (present.ok) {
          knownPeers.current = new Set(
            present.data.map((p) => p.userId).filter((id) => id !== OWN_USER_ID),
          );
          if (knownPeers.current.size > 0) void startTone();
        }

        /**
         * Aviso de entrada: suena cuando OTRA persona aparece después de mí.
         *
         * Se compara con lo que ya conocía en vez de sonar en cada evento: el
         * propio alta de presencia también emite un INSERT, y sonaría al entrar
         * tú solo.
         */
        unsubPresence = await subscribeVoicePresence(roomId, (event, userId, display) => {
          if (userId === OWN_USER_ID) return;
          if (event === 'enter') {
            if (knownPeers.current.has(userId)) return;
            knownPeers.current.add(userId);
            void ring();
            setDetail(`${display} se unió a la llamada`);
            return;
          }
          knownPeers.current.delete(userId);
          stopRing();
        });

        setTransport(engine.getTransport());
        setPeers(engine.getPeers());
      }
    })();

    return () => {
      stopRing();
      unsubPresence?.();
      void leaveVoicePresence(roomId, OWN_USER_ID);
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, displayName, remote]);

  // Latencia del SFU: se refresca con el mismo ping que ya hace el socket.
  useEffect(() => {
    if (!isSfuConfigured()) return;
    const timer = window.setInterval(() => {
      setLatency(engineRef.current?.getSfuLatency() ?? null);
    }, 3000);
    return () => window.clearInterval(timer);
  }, []);

  // Pico de los últimos segundos, para el indicador de "está entrando audio".
  useEffect(() => {
    if (level > peak) setPeak(level);
    const t = window.setTimeout(() => setPeak((p) => Math.max(0, p - 0.08)), 220);
    return () => clearTimeout(t);
  }, [level, peak]);

  const toggleShare = async () => {
    const engine = engineRef.current;
    if (!engine) return;
    setShareError(null);
    if (engine.isSharingScreen()) {
      await engine.stopScreenShare();
      setSharing(false);
      return;
    }
    if (status !== 'connected') {
      setShareError('Entra al canal antes de compartir.');
      return;
    }
    const ok = await engine.startScreenShare();
    setSharing(ok && engine.isSharingScreen());
    if (!ok) setShareError('No se pudo iniciar la captura. Revisa los permisos del navegador.');
  };

  /**
   * Qué stream va al visor.
   *
   * Si comparto yo, el mío. Si comparte otra persona, el suyo. Antes se
   * miraba solo el remoto, así que al compartir tú el recuadro se quedaba
   * negro: el track existía y se estaba enviando, pero no había nada que lo
   * pintara.
   */
  const incoming = useMemo(() => {
    void sharing;
    void shareOwner;
    void transport;
    const engine = engineRef.current;
    if (!engine) return null;
    const mine = engine.getScreenStream();
    if (mine) return { stream: mine, owner: OWN_USER_ID };
    return engine.getRemoteScreen();
  }, [sharing, shareOwner, transport]);

  // Sin `incoming` en las dependencias a propósito: cuando el motor cambia
  // `srcObject` por dentro (renegociación) el objeto no cambia de identidad y
  // el efecto no volvería a correr. Se ata al elemento del DOM.
  const hasIncoming = incoming !== null;
  useEffect(() => {
    const el = screenRef.current;
    if (!el) return;
    const stream = engineRef.current?.getScreenStream() ?? engineRef.current?.getRemoteScreen()?.stream ?? null;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
      if (stream) void el.play().catch(() => undefined);
    }
  }, [hasIncoming, shareOwner, sharing]);

  // Si el navegador corta la captura por su cuenta (cerrar la ventana
  // compartida, cambiar de pestaña en algunos sistemas), la pista termina
  // sola: hay que reflejarlo y no dejar el panel mintiendo.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || !sharing) return;
    const track = engine.getScreenStream()?.getVideoTracks()[0];
    if (!track) return;
    const onEnded = () => {
      setSharing(false);
      setShareOwner(null);
    };
    track.addEventListener('ended', onEnded);
    return () => track.removeEventListener('ended', onEnded);
  }, [sharing]);

  const toggleMute = () => {
    const engine = engineRef.current;
    if (!engine) return;
    const next = engine.toggleMute();
    setMuted(next);
  };

  const toggleDeafen = () => {
    setDeafened((d) => {
      const next = !d;
      engineRef.current?.setPrefs({ outputVolume: next ? 0 : prefs.outputVolume });
      return next;
    });
  };

  const applyPrefs = (patch: Partial<VoicePrefs>) => {
    setPrefs((p) => {
      const next = { ...p, ...patch };
      engineRef.current?.setPrefs(next);
      return next;
    });
  };

  const statusLabel = useMemo(() => {
    if (!supported) return 'Navegador sin soporte de audio';
    if (status === 'requesting') return 'Pidiendo permiso al micrófono…';
    if (status === 'connected' && remote) return `Conectado a ${roomName}`;
    if (status === 'connected' && !remote) return 'Micrófono activo (prueba local)';
    if (status === 'error') return detail ?? 'Error de audio';
    if (status === 'unsupported') return 'Este navegador no soporta captura de audio';
    return 'Iniciando…';
  }, [status, remote, roomName, detail, supported]);

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-[85] md:inset-x-auto md:right-4 md:bottom-4 md:w-[380px]"
      role="region"
      aria-label={`Voz en ${roomName}`}
    >
      <div className="bg-(--app-bg-2) border border-white/10 md:rounded-2xl shadow-2xl overflow-hidden">
        {/* Cabecera */}
        <div className="flex items-center gap-2 px-3 py-2.5 border-b border-white/10">
          <span
            className={`w-2 h-2 rounded-full ${
              status === 'connected' ? 'bg-[#A3F51E]' : status === 'error' ? 'bg-[#F04452]' : 'bg-[#F5B324]'
            }`}
            aria-hidden
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-(--app-text) truncate flex items-center gap-1.5">
              <Volume2 className="w-3.5 h-3.5 text-[#9D6BFF]" aria-hidden />
              {roomName}
            </p>
            <p className="text-[10px] text-(--app-text)/55 truncate">
              {statusLabel}
              {transport === 'sfu' && latency !== null && (
                <span className="text-[#A3F51E]"> · SFU {latency} ms</span>
              )}
            </p>
          </div>
          <IconButton
            label="Ajustes de voz"
            size="sm"
            active={showSettings}
            onClick={() => setShowSettings((v) => !v)}
          >
            <Settings2 className="w-4 h-4" aria-hidden />
          </IconButton>
          <IconButton label="Salir del canal de voz" size="sm" tone="danger" onClick={onClose}>
            <PhoneOff className="w-4 h-4" aria-hidden />
          </IconButton>
        </div>

        {/* Medidor en vivo: es real, viene del AnalyserNode */}
        <div className="px-3 py-3">
          <div className="flex items-center gap-2">
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 transition-colors ${
                muted ? 'bg-[#F04452]/15' : level > 0.06 ? 'bg-[#A3F51E]/20' : 'bg-(--app-bg-3)'
              }`}
            >
              {muted ? (
                <MicOff className="w-4 h-4 text-[#F04452]" aria-hidden />
              ) : (
                <Mic
                  className={`w-4 h-4 ${level > 0.06 ? 'text-[#A3F51E]' : 'text-(--app-text)/60'}`}
                  aria-hidden
                />
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-end gap-[3px] h-6" aria-hidden>
                {Array.from({ length: 24 }).map((_, i) => {
                  const active = level * 24 > i;
                  return (
                    <span
                      key={i}
                      className="flex-1 rounded-sm transition-[height,background-color] duration-75"
                      style={{
                        height: `${Math.max(12, Math.min(100, (i / 24) * 100 + 15))}%`,
                        backgroundColor: active
                          ? i > 18
                            ? '#F04452'
                            : i > 13
                              ? '#F5B324'
                              : '#A3F51E'
                          : 'rgba(255,255,255,0.08)',
                      }}
                    />
                  );
                })}
              </div>
              <p className="text-[10px] text-(--app-text)/45 mt-1">
                {muted ? 'Micrófono silenciado' : peak > 0.05 ? 'Se te escucha' : 'Habla para probar'}
              </p>
            </div>
          </div>

          {!supported && (
            <p className="mt-2 flex items-start gap-1.5 text-[11px] text-[#F5B324]">
              <TriangleAlert className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" aria-hidden />
              Tu navegador no expone el micrófono. Prueba con Chrome, Edge o Firefox actualizados.
            </p>
          )}

          {transport === 'sfu' && (
            <p className="mt-2 text-[11px] text-[#A3F51E]/80 leading-relaxed">
              Conectado por SFU: subes una sola copia de tu audio sin importar cuánta gente haya.
            </p>
          )}

          {/* Sin TURN, la malla solo conecta entre redes "fáciles". Decirlo
              antes de que la persona se quede sin oír a nadie. */}
          {transport === 'mesh' && !isTurnConfigured() && status === 'connected' && (
            <p className="mt-2 text-[11px] text-[#F5B324]/90 leading-relaxed">
              Conexión directa: si alguien está con datos móviles puede que no se oiga. Falta el
              servidor TURN.
            </p>
          )}

          {supported && !remote && status === 'connected' && (
            <p className="mt-2 text-[11px] text-(--app-text)/55 leading-relaxed">
              El micrófono funciona y el medidor es real. Para hablar con otras personas falta
              conectar el backend: la señalización viaja por Supabase y el audio va directo entre
              navegadores.
            </p>
          )}
        </div>

        {/* Participantes */}
        {peers.length > 0 && (
          <ul className="px-3 pb-2 space-y-1" aria-label="Participantes en el canal">
            {peers.map((peer) => {
              const lvl = peerLevels[peer.id] ?? 0;
              const speaking = lvl > 0.07 && !peer.muted;
              return (
                <li key={peer.id} className="flex items-center gap-2">
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-[9px] font-bold flex-shrink-0 transition-shadow ${
                      speaking ? 'ring-2 ring-[#A3F51E]' : 'ring-1 ring-white/10'
                    }`}
                    style={{ backgroundColor: 'var(--app-bg-3)', color: 'var(--app-text)' }}
                    aria-hidden
                  >
                    {peer.name.slice(0, 2).toUpperCase()}
                  </span>
                  <span className={`text-[11px] truncate flex-1 ${speaking ? 'text-[#A3F51E] font-medium' : 'text-(--app-text)/70'}`}>
                    {peer.name}
                  </span>
                  {peer.muted ? (
                    <MicOff className="w-3 h-3 text-[#F04452] flex-shrink-0" aria-label="Silenciado" />
                  ) : (
                    <span
                      className="w-8 h-1 rounded-full bg-(--app-bg-4) overflow-hidden flex-shrink-0"
                      aria-hidden
                    >
                      <span
                        className="block h-full rounded-full transition-[width] duration-75"
                        style={{
                          width: `${Math.round(Math.min(1, lvl) * 100)}%`,
                          backgroundColor: lvl > 0.7 ? '#F04452' : '#A3F51E',
                        }}
                      />
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {/* Controles */}
        <div className="flex items-center gap-1.5 px-3 pb-3">
          <button
            type="button"
            onClick={toggleMute}
            aria-pressed={muted}
            className={`flex-1 flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
              muted
                ? 'bg-[#F04452] text-white hover:bg-[#D93A47]'
                : 'bg-(--app-bg-3) text-(--app-text) hover:bg-(--app-bg-4)'
            }`}
          >
            {muted ? <MicOff className="w-4 h-4" aria-hidden /> : <Mic className="w-4 h-4" aria-hidden />}
            {muted ? 'Activar' : 'Silenciar'}
          </button>
          <button
            type="button"
            onClick={toggleDeafen}
            aria-pressed={deafened}
            className={`flex-1 flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
              deafened
                ? 'bg-[#F04452] text-white hover:bg-[#D93A47]'
                : 'bg-(--app-bg-3) text-(--app-text) hover:bg-(--app-bg-4)'
            }`}
          >
            {deafened ? <VolumeX className="w-4 h-4" aria-hidden /> : <Headphones className="w-4 h-4" aria-hidden />}
            {deafened ? 'Escuchar' : 'Ensordecer'}
          </button>
          <button
            type="button"
            onClick={() => void toggleShare()}
            aria-pressed={sharing}
            aria-label={sharing ? 'Dejar de compartir pantalla' : 'Compartir pantalla'}
            className={`flex-1 flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
              sharing
                ? 'bg-[#7C3AED] text-white hover:bg-[#6B2ED6]'
                : 'bg-(--app-bg-3) text-(--app-text) hover:bg-(--app-bg-4)'
            }`}
          >
            {sharing ? <MonitorOff className="w-4 h-4" aria-hidden /> : <Monitor className="w-4 h-4" aria-hidden />}
            {sharing ? 'Detener' : 'Pantalla'}
          </button>
        </div>

        {shareError && (
          <p role="alert" className="px-3 pb-2 text-[10px] text-[#F5B324]">{shareError}</p>
        )}

        {/* Pantalla compartida: se ve grande, encima de los controles */}
        {shareOwner !== null && (
          <div className="px-3 pb-3">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#9D6BFF]">
                {shareOwner === OWN_USER_ID ? 'Tu pantalla' : 'Pantalla compartida'}
              </span>
              {incoming && (
                <button
                  type="button"
                  className="text-[10px] text-(--app-text)/60 hover:text-(--app-text)"
                  onClick={() => {
                    const el = screenRef.current;
                    if (!el) return;
                    if (document.fullscreenElement) void document.exitFullscreen();
                    else void el.requestFullscreen?.().catch(() => undefined);
                  }}
                >
                  Pantalla completa
                </button>
              )}
            </div>
            <video
              ref={screenRef}
              muted
              playsInline
              className="w-full rounded-lg bg-black border border-white/10 aspect-video object-contain"
            />
          </div>
        )}

        {/* Ajustes */}
        {showSettings && (
          <div className="border-t border-white/10 px-3 py-3 space-y-3">
            <label className="block">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-(--app-text)/55 mb-1">
                Micrófono
              </span>
              <select
                onChange={(e) => {
                  if (e.target.value) void engineRef.current?.switchInput(e.target.value);
                }}
                aria-label="Seleccionar micrófono"
                className="w-full px-2 py-1.5 rounded-md bg-(--app-bg-1) border border-white/10 text-xs text-(--app-text)"
              >
                <option value="">Predeterminado del sistema</option>
                {devices.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-(--app-text)/55 mb-1">
                Volumen de salida
                <span className="tabular-nums">{Math.round(prefs.outputVolume * 100)}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(prefs.outputVolume * 100)}
                onChange={(e) => applyPrefs({ outputVolume: Number(e.target.value) / 100 })}
                aria-label="Volumen de salida"
                className="w-full accent-[#A3F51E]"
              />
            </label>

            <fieldset className="space-y-1.5">
              <legend className="text-[10px] font-bold uppercase tracking-wider text-(--app-text)/55 mb-1">
                Tono de llamada
              </legend>
              <Toggle
                label="Midnight Circuit"
                hint="Suena cuando alguien se une a tu llamada"
                checked={ringOn}
                onChange={(v) => {
                  setRingtoneEnabled(v);
                  setRingOn(v);
                }}
              />
              <label className="block">
                <span className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-(--app-text)/55 mb-1">
                  Volumen del tono
                  <span className="tabular-nums">{Math.round(ringVolume * 100)}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(ringVolume * 100)}
                  onChange={(e) => {
                    const value = Number(e.target.value) / 100;
                    setRingtoneVolume(value);
                    setRingVolume(value);
                  }}
                  disabled={!ringOn}
                  aria-label="Volumen del tono de llamada"
                  className="w-full accent-[#7C3AED] disabled:opacity-40"
                />
              </label>
            </fieldset>

            <fieldset className="space-y-1.5">
              <legend className="text-[10px] font-bold uppercase tracking-wider text-(--app-text)/55 mb-1">
                Procesamiento de audio
              </legend>
              <Toggle
                label="Supresión de ruido"
                hint="Recomendado para charla; apágalo en shooters competitivos"
                checked={prefs.noiseSuppression}
                onChange={(v) => applyPrefs({ noiseSuppression: v })}
              />
              <Toggle
                label="Cancelación de eco"
                hint="Evita que se oigan a sí mismos por los altavoces"
                checked={prefs.echoCancellation}
                onChange={(v) => applyPrefs({ echoCancellation: v })}
              />
              <Toggle
                label="Ganancia automática"
                hint="Sube el volumen si hablas bajo"
                checked={prefs.autoGainControl}
                onChange={(v) => applyPrefs({ autoGainControl: v })}
              />
            </fieldset>

            <p className="flex items-start gap-1.5 text-[10px] text-(--app-text)/45 leading-relaxed">
              <Signal className="w-3 h-3 flex-shrink-0 mt-0.5" aria-hidden />
              La supresión de ruido puede enmascarar pasos y disparos. En competitivo, apágala y
              usa una buena entrada.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-start gap-2 cursor-pointer">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="w-4 h-4 mt-0.5 accent-[#A3F51E] flex-shrink-0"
      />
      <span className="min-w-0">
        <span className="block text-xs text-(--app-text)">{label}</span>
        <span className="block text-[10px] text-(--app-text)/45 leading-snug">{hint}</span>
      </span>
    </label>
  );
}

/** Estado vacío mientras se carga el motor. */
export function VoicePanelLoading() {
  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/50">
      <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-(--app-bg-2) border border-white/10">
        <Loader2 className="w-4 h-4 animate-spin text-[#9D6BFF]" aria-hidden />
        <span className="text-sm text-(--app-text)">Preparando audio…</span>
      </div>
    </div>
  );
}
