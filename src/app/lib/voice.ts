/**
 * Voz por WebRTC.
 *
 * Diseño:
 *  - **Sin backend configurado** se puede probar en local: el motor crea una
 *    conexión de prueba con el micrófono real y mide el nivel de entrada. Así
 *    se verifica hardware y permisos sin necesitar señalización.
 *  - **Con backend**, las señales (offer/answer/ice) viajan por Supabase
 *    Realtime y el audio va P2P entre navegadores.
 *
 * Límites honestos:
 *  - Malla P2P: óptimo hasta 4 personas. Para más, SFU (LiveKit/mediasoup).
 *  - Sin TURN propio, algunas redes corporativas o simétricas no conectan.
 *    STUN público cubre la mayoría de los casos domésticos.
 */

import { SfuConnection, readSfuUrl, type SfuPeerInfo } from './sfu';

/* -------------------------------------------------------------------------- */
/* Tipos                                                                      */
/* -------------------------------------------------------------------------- */

export type VoiceStatus =
  | 'idle'
  | 'requesting'
  | 'connected'
  | 'reconnecting'
  | 'error'
  | 'unsupported';

export type SignalKind = 'offer' | 'answer' | 'ice' | 'join' | 'leave';

export interface VoiceParticipant {
  userId: string;
  display: string;
  muted: boolean;
  speaking: boolean;
}

export interface VoiceSignal {
  roomId: string;
  fromUser: string;
  toUser: string;
  kind: SignalKind;
  payload: unknown;
}

export interface VoiceEngineEvents {
  onStatus?: (status: VoiceStatus, detail?: string) => void;
  onLevel?: (level: number) => void;
  onRemoteStream?: (userId: string, stream: MediaStream) => void;
  onParticipantLevel?: (userId: string, level: number) => void;
  onSignal?: (signal: VoiceSignal) => void;
  onError?: (message: string) => void;
  /** Lista de participantes, con el transporte que la informa. */
  onPeers?: (peers: SfuPeerInfo[], transport: 'sfu' | 'mesh') => void;
}

export interface VoiceJoinOptions {
  roomId: string;
  userId: string;
  display: string;
  /** Enviar señal a un motor de transporte (Supabase). */
  sendSignal?: (signal: VoiceSignal) => void;
  /** Suscribirse a señales dirigidas a mí. Devuelve el cleanup. */
  onSignalIncoming?: (handler: (signal: VoiceSignal) => void) => () => void;
}

export interface VoicePrefs {
  /** Supresión de ruido del navegador. Se puede apagar para shooters. */
  noiseSuppression: boolean;
  echoCancellation: boolean;
  autoGainControl: boolean;
  /** Volumen de salida 0..1 */
  outputVolume: number;
  /** Puerto de salida (dispositivo). */
  outputDeviceId?: string;
}

export const DEFAULT_VOICE_PREFS: VoicePrefs = {
  noiseSuppression: true,
  echoCancellation: true,
  autoGainControl: true,
  outputVolume: 0.85,
};

/* -------------------------------------------------------------------------- */
/* Utilidades                                                                 */
/* -------------------------------------------------------------------------- */

export function isVoiceSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof RTCPeerConnection !== 'undefined'
  );
}

/** Servidores STUN públicos. Para producción hay que añadir un TURN propio. */
const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

/** Nivel RMS de un analizador, normalizado 0..1. */
export function computeLevel(analyser: AnalyserNode, buffer: Uint8Array): number {
  analyser.getByteTimeDomainData(buffer);
  let sum = 0;
  for (let i = 0; i < buffer.length; i += 1) {
    const v = (buffer[i] - 128) / 128;
    sum += v * v;
  }
  const rms = Math.sqrt(sum / buffer.length);
  // Escala perceptual: el RMS humano es pequeño; se comprime para la barra.
  return Math.min(1, rms * 3.2);
}

/* -------------------------------------------------------------------------- */
/* Motor                                                                      */
/* -------------------------------------------------------------------------- */

export class VoiceEngine {
  private peers = new Map<string, RTCPeerConnection>();
  private audioEls = new Map<string, HTMLAudioElement>();
  private localStream: MediaStream | null = null;
  private prefs: VoicePrefs = { ...DEFAULT_VOICE_PREFS };
  private events: VoiceEngineEvents;
  private options: VoiceJoinOptions | null = null;

  private micAnalyser: AnalyserNode | null = null;
  private micBuffer: Uint8Array | null = null;
  private remoteAnalysers = new Map<string, { ctx: AudioContext; analyser: AnalyserNode; buffer: Uint8Array }>();
  private audioCtx: AudioContext | null = null;
  private rafId: number | null = null;
  private unsubSignals: (() => void) | null = null;
  private muted = false;

  /** Transporte activo: SFU si hay servidor, malla si no, local si nada. */
  private transport: 'sfu' | 'mesh' | 'local' = 'local';
  private sfu: SfuConnection | null = null;
  private sfuPeerId: string | null = null;
  private sfuPeers: SfuPeerInfo[] = [];

  constructor(events: VoiceEngineEvents = {}) {
    this.events = events;
  }

  getLocalStream(): MediaStream | null {
    return this.localStream;
  }

  isMuted(): boolean {
    return this.muted;
  }

  setPrefs(prefs: Partial<VoicePrefs>) {
    this.prefs = { ...this.prefs, ...prefs };
    // Se aplican al stream vivo sin reconectar.
    this.localStream?.getAudioTracks().forEach((track) => {
      const constraints = track.getConstraints();
      void constraints;
      track
        .applyConstraints({
          noiseSuppression: this.prefs.noiseSuppression,
          echoCancellation: this.prefs.echoCancellation,
          autoGainControl: this.prefs.autoGainControl,
        })
        .catch(() => undefined);
    });
    this.audioEls.forEach((el) => {
      el.volume = this.prefs.outputVolume;
    });
  }

  /**
   * Pide el micrófono y arranca la medición de nivel.
   * No abre conexión con nadie: sirve como prueba de dispositivo.
   */
  async startMicrophone(): Promise<boolean> {
    if (!isVoiceSupported()) {
      this.events.onStatus?.('unsupported', 'Este navegador no soporta captura de audio');
      return false;
    }
    this.events.onStatus?.('requesting');
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          noiseSuppression: this.prefs.noiseSuppression,
          echoCancellation: this.prefs.echoCancellation,
          autoGainControl: this.prefs.autoGainControl,
        },
        video: false,
      });
      this.setupMicMeter();
      this.events.onStatus?.('connected');
      return true;
    } catch (error) {
      const message =
        error instanceof DOMException && error.name === 'NotAllowedError'
          ? 'Permiso de micrófono denegado'
          : 'No se encontró un micrófono disponible';
      this.events.onStatus?.('error', message);
      this.events.onError?.(message);
      return false;
    }
  }

  private ensureAudioContext(): AudioContext {
    if (!this.audioCtx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new Ctor();
    }
    if (this.audioCtx.state === 'suspended') void this.audioCtx.resume();
    return this.audioCtx;
  }

  private setupMicMeter() {
    if (!this.localStream) return;
    const ctx = this.ensureAudioContext();
    const source = ctx.createMediaStreamSource(this.localStream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);
    this.micAnalyser = analyser;
    this.micBuffer = new Uint8Array(analyser.fftSize);
    this.startLoop();
  }

  private startLoop() {
    if (this.rafId !== null) return;
    const tick = () => {
      if (this.micAnalyser && this.micBuffer) {
        this.events.onLevel?.(computeLevel(this.micAnalyser, this.micBuffer));
      }
      for (const [userId, entry] of this.remoteAnalysers) {
        this.events.onParticipantLevel?.(userId, computeLevel(entry.analyser, entry.buffer));
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  /** Enciende o apaga el micrófono sin desconectar de la sala. */
  toggleMute(): boolean {
    this.muted = !this.muted;
    this.localStream?.getAudioTracks().forEach((t) => {
      t.enabled = !this.muted;
    });
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.localStream?.getAudioTracks().forEach((t) => {
      t.enabled = !muted;
    });
  }

  /** Cambia de micrófono en caliente (dispositivo nuevo). */
  async switchInput(deviceId: string): Promise<boolean> {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: { exact: deviceId },
          noiseSuppression: this.prefs.noiseSuppression,
          echoCancellation: this.prefs.echoCancellation,
          autoGainControl: this.prefs.autoGainControl,
        },
      });
      const track = stream.getAudioTracks()[0];
      if (!track) return false;

      // Reemplaza el track en todas las conexiones sin renegociar a mano.
      this.peers.forEach((pc) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'audio');
        if (sender) void sender.replaceTrack(track);
      });
      this.localStream?.getTracks().forEach((t) => t.stop());
      this.localStream = stream;
      this.setupMicMeter();
      this.setMuted(this.muted);
      return true;
    } catch {
      return false;
    }
  }

  /* ------------------------- sesión de sala ---------------------------- */

  /**
   * Entra a una sala.
   *
   * Elige transporte automáticamente:
   *  - Si hay `VITE_SFU_URL`, usa el SFU (cada uno sube una sola copia).
   *  - Si no, usa la malla P2P por Supabase.
   *  - Sin ninguno de los dos, queda como prueba local de micrófono.
   */
  async join(options: VoiceJoinOptions): Promise<boolean> {
    this.options = options;
    const started = await this.startMicrophone();
    if (!started) return false;

    const sfuUrl = readSfuUrl();
    if (sfuUrl) {
      const ok = await this.joinViaSfu(sfuUrl, options);
      if (ok) return true;
      // Si el SFU falla, se degrada a malla en lugar de dejar al usuario sin voz.
      this.events.onError?.('No se pudo conectar al SFU; usando conexión directa');
    }

    if (options.onSignalIncoming) {
      this.unsubSignals = options.onSignalIncoming((signal) => {
        void this.handleSignal(signal);
      });
    }

    // Aviso de entrada: va a la sala, no a una persona concreta.
    this.broadcast({ kind: 'join', to: '*', payload: { display: options.display } });
    this.transport = 'mesh';
    return true;
  }

  /** Transporte activo. La UI lo usa para mostrar dónde está conectado. */
  getTransport(): 'sfu' | 'mesh' | 'local' {
    return this.transport;
  }

  getSfuLatency(): number | null {
    return this.sfu?.latencyMs ?? null;
  }

  getPeers(): SfuPeerInfo[] {
    return this.sfuPeers;
  }

  /** Mi id asignado por el SFU (útil para depurar y para la UI). */
  getSfuPeerId(): string | null {
    return this.sfuPeerId;
  }

  /* --------------------------- transporte SFU -------------------------- */

  private async joinViaSfu(url: string, options: VoiceJoinOptions): Promise<boolean> {
    this.sfu = new SfuConnection(url, options.roomId, options.display, {
      onWelcome: (peerId, peers) => {
        this.sfuPeerId = peerId;
        this.sfuPeers = peers;
        this.events.onPeers?.(peers, 'sfu');
        // Quien llega ofrece audio a los que ya están (no al revés).
        for (const peer of peers) {
          void this.offerToSfuPeer(peer.id);
        }
        this.sfu?.ready();
      },
      onPeers: (peers) => {
        this.sfuPeers = peers;
        this.events.onPeers?.(peers, 'sfu');
      },
      onPeerJoined: (peer) => {
        this.sfuPeers = [...this.sfuPeers.filter((p) => p.id !== peer.id), peer];
        this.events.onPeers?.(this.sfuPeers, 'sfu');
      },
      onPeerLeft: (peerId) => {
        this.sfuPeers = this.sfuPeers.filter((p) => p.id !== peerId);
        this.events.onPeers?.(this.sfuPeers, 'sfu');
        this.closePeer(peerId);
      },
      onPeerReady: (peerId) => {
        // El otro ya montó su PeerConnection: se le ofrece audio.
        void this.offerToSfuPeer(peerId);
      },
      onPeerMuted: (peerId, muted) => {
        this.sfuPeers = this.sfuPeers.map((p) => (p.id === peerId ? { ...p, muted } : p));
        this.events.onPeers?.(this.sfuPeers, 'sfu');
      },
      onPeerSpeaking: (peerId, level) => {
        this.events.onParticipantLevel?.(peerId, level);
      },
      onSdp: (from, sdp, kind) => {
        void this.handleSfuSdp(from, sdp, kind);
      },
      onIce: (from, candidate) => {
        const pc = this.peers.get(from);
        if (pc) void pc.addIceCandidate(candidate).catch(() => undefined);
      },
      onError: (code) => {
        this.events.onError?.(
          code === 'room-full'
            ? 'La sala de voz está completa'
            : code === 'server-shutdown'
              ? 'El servidor de voz se está apagando'
              : `Error del SFU: ${code}`,
        );
      },
      onSocketState: (state) => {
        if (state === 'open') this.events.onStatus?.('connected');
        if (state === 'closed' && this.transport === 'sfu') {
          this.events.onStatus?.('reconnecting');
        }
      },
    });

    try {
      await this.sfu.connect();
      this.transport = 'sfu';
      return true;
    } catch {
      this.sfu.close();
      this.sfu = null;
      return false;
    }
  }

  /** Crea la conexión con un par del SFU y le envía una oferta. */
  private async offerToSfuPeer(peerId: string): Promise<void> {
    if (!this.localStream || !this.sfu) return;
    const pc = this.peerFor(peerId, 'sfu');
    if (pc.signalingState !== 'stable') return;

    const offer = await pc.createOffer({ offerToReceiveAudio: true });
    await pc.setLocalDescription(offer);
    this.sfu.sendSdp(peerId, offer, 'offer');
  }

  private async handleSfuSdp(
    from: string,
    sdp: RTCSessionDescriptionInit,
    kind: 'offer' | 'answer',
  ): Promise<void> {
    const pc = this.peerFor(from, 'sfu');
    try {
      if (kind === 'offer') {
        await pc.setRemoteDescription(sdp);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.sfu?.sendSdp(from, answer, 'answer');
      } else {
        if (pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(sdp);
        }
      }
    } catch (error) {
      this.events.onError?.(`Negociación fallida: ${(error as Error).message}`);
    }
  }

  private peerFor(userId: string, transport: 'sfu' | 'mesh' = this.transport === 'sfu' ? 'sfu' : 'mesh'): RTCPeerConnection {
    const existing = this.peers.get(userId);
    if (existing) return existing;

    // Por SFU no hace falta STUN: siempre se habla con el mismo servidor.
    const pc = new RTCPeerConnection({
      iceServers: transport === 'sfu' ? [] : ICE_SERVERS,
    });

    this.localStream?.getTracks().forEach((track) => {
      pc.addTrack(track, this.localStream as MediaStream);
    });

    pc.onicecandidate = (event) => {
      if (!event.candidate) return;
      if (transport === 'sfu') {
        this.sfu?.sendIce(userId, event.candidate.toJSON());
      } else {
        this.broadcast({ kind: 'ice', to: userId, payload: event.candidate.toJSON() });
      }
    };

    pc.ontrack = (event) => {
      const [stream] = event.streams;
      if (!stream) return;
      this.attachRemoteAudio(userId, stream);
      this.events.onRemoteStream?.(userId, stream);
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') {
        this.events.onError?.(`La conexión con ${userId} falló`);
        this.closePeer(userId);
      }
      if (pc.connectionState === 'disconnected') {
        this.events.onStatus?.('reconnecting');
      }
    };

    this.peers.set(userId, pc);
    return pc;
  }

  private attachRemoteAudio(userId: string, stream: MediaStream) {
    let el = this.audioEls.get(userId);
    if (!el) {
      el = new Audio();
      el.autoplay = true;
      el.volume = this.prefs.outputVolume;
      this.audioEls.set(userId, el);
    }
    el.srcObject = stream;
    void el.play().catch(() => undefined);

    // Medidor de nivel del remoto.
    try {
      const ctx = this.ensureAudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      this.remoteAnalysers.set(userId, {
        ctx,
        analyser,
        buffer: new Uint8Array(analyser.fftSize),
      });
    } catch {
      /* el medidor es opcional */
    }
  }

  /** Inicia una oferta hacia otro participante (quien llega la dispara). */
  async callPeer(userId: string): Promise<void> {
    if (!this.localStream || userId === this.options?.userId) return;
    const pc = this.peerFor(userId);
    const offer = await pc.createOffer({ offerToReceiveAudio: true });
    await pc.setLocalDescription(offer);
    this.broadcast({ kind: 'offer', to: userId, payload: offer });
  }

  private async handleSignal(signal: VoiceSignal): Promise<void> {
    if (signal.fromUser === this.options?.userId) return;
    const pc = this.peerFor(signal.fromUser);

    try {
      if (signal.kind === 'offer') {
        await pc.setRemoteDescription(signal.payload as RTCSessionDescriptionInit);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.broadcast({ kind: 'answer', to: signal.fromUser, payload: answer });
      } else if (signal.kind === 'answer') {
        if (pc.signalingState !== 'stable') {
          await pc.setRemoteDescription(signal.payload as RTCSessionDescriptionInit);
        }
      } else if (signal.kind === 'ice') {
        await pc.addIceCandidate(signal.payload as RTCIceCandidateInit);
      } else if (signal.kind === 'leave') {
        this.closePeer(signal.fromUser);
      }
    } catch (error) {
      this.events.onError?.(`Señal ${signal.kind} falló: ${(error as Error).message}`);
    }
  }

  private broadcast(partial: { kind: SignalKind; to: string; payload: unknown }) {
    if (!this.options) return;
    const signal: VoiceSignal = {
      roomId: this.options.roomId,
      fromUser: this.options.userId,
      toUser: partial.to,
      kind: partial.kind,
      payload: partial.payload,
    };
    this.options.sendSignal?.(signal);
  }

  private closePeer(userId: string) {
    const pc = this.peers.get(userId);
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.close();
      this.peers.delete(userId);
    }
    const el = this.audioEls.get(userId);
    if (el) {
      el.srcObject = null;
      this.audioEls.delete(userId);
    }
    this.remoteAnalysers.delete(userId);
  }

  /** Sale de la sala y libera el micrófono. Imprescindible: deja el LED apagado. */
  leave(): void {
    Object.keys(Object.fromEntries(this.peers)).forEach((id) => this.closePeer(id));
    this.peers.clear();
    this.audioEls.forEach((el) => {
      el.srcObject = null;
    });
    this.audioEls.clear();
    this.remoteAnalysers.clear();

    this.localStream?.getTracks().forEach((t) => t.stop());
    this.localStream = null;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.unsubSignals?.();
    this.unsubSignals = null;
    this.sfu?.close();
    this.sfu = null;
    this.sfuPeerId = null;
    this.sfuPeers = [];
    this.transport = 'local';
    void this.audioCtx?.close().catch(() => undefined);
    this.audioCtx = null;
    this.micAnalyser = null;
    this.micBuffer = null;
    this.options = null;
    this.events.onStatus?.('idle');
  }

  /** Libera todo. Se llama al desmontar. */
  destroy(): void {
    this.leave();
    this.events = {};
  }
}

/* -------------------------------------------------------------------------- */
/* Utilidades de dispositivos                                                 */
/* -------------------------------------------------------------------------- */

export interface AudioDeviceOption {
  deviceId: string;
  label: string;
}

export async function listAudioInputs(): Promise<AudioDeviceOption[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'audioinput')
      .map((d, i) => ({
        deviceId: d.deviceId,
        label: d.label || `Micrófono ${i + 1}`,
      }));
  } catch {
    return [];
  }
}

/**
 * Prueba rápida de latencia de bucle local.
 * No mide la red: mide que el pipeline de audio responda (hardware + permisos).
 */
export async function measureMicLatency(): Promise<number | null> {
  if (!isVoiceSupported()) return null;
  const start = performance.now();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    return Math.round(performance.now() - start);
  } catch {
    return null;
  }
}
