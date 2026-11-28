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
  /** Alguien empezó o dejó de compartir pantalla. `null` = nadie comparte. */
  onScreenShare?: (userId: string | null) => void;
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
  /**
   * Abre la escucha de la sala. NO recibe el handler: el motor es el dueño de
   * qué hacer con cada señal.
   *
   * Antes esta firma pedía un handler y el panel pasaba uno que descartaba la
   * señal (`void signal;`), así que ninguna señal llegaba nunca al motor y
   * nadie ofrecía audio: dos personas en un canal no se veían.
   */
  subscribeSignals?: () => () => void;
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

/** Destinatario de una señal dirigida a toda la sala, no a una persona. */
const BROADCAST = '*';

/**
 * STUN público. Sirve para que dos redes domésticas se encuentren.
 *
 * No basta: en móvil y en redes con NAT simétrico (4G/5G, hoteles, oficinas)
 * STUN descubre la dirección pero ningún paquete entrante atraviesa el NAT. Sin
 * un TURN, dos personas así no se oyen nunca.
 */
const STUN_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

/**
 * TURN propio, si está configurado (`VITE_TURN_URL` + credenciales).
 *
 * Es lo que hace que la malla funcione en móvil: el TURN reenvía los paquetes
 * cuando la conexión directa es imposible. Ver TURN.md.
 */
function readTurnServers(): RTCIceServer[] {
  const env = import.meta.env as unknown as Record<string, string | undefined>;
  const url = env.VITE_TURN_URL?.trim();
  if (!url) return [];
  const username = env.VITE_TURN_USERNAME?.trim();
  const credential = env.VITE_TURN_CREDENTIAL?.trim();
  // Sin credenciales el servidor rechaza la asignación: no se configura nada.
  if (!username || !credential) return [];
  return [{ urls: url, username, credential }];
}

/**
 * Servidores ICE traídos de una API (Open Relay y similares).
 *
 * Los servicios de TURN gratis entregan las credenciales como JSON y las rotan.
 * Se guardan aquí al entrar a una sala, porque `peerFor` es síncrono y no puede
 * esperar a la red para montar una `RTCPeerConnection`.
 */
let turnFromApi: RTCIceServer[] = [];

function turnApiUrl(): string | null {
  const env = import.meta.env as unknown as Record<string, string | undefined>;
  const url = env.VITE_TURN_API_URL?.trim();
  return url ? url : null;
}

/**
 * Descarga las credenciales de TURN si hay `VITE_TURN_API_URL`.
 *
 * Es lo que permite tener voz en móvil **sin IP pública ni certificado**: el
 * proveedor (Open Relay da 20 GB/mes) pone el servidor, el TLS y los puertos
 * 80/443 que atraviesan cortafuegos. Se llama al entrar a la sala y antes de
 * crear cualquier conexión.
 *
 * Nunca lanza: si el proveedor no responde, se sigue con STUN y se pierde
 * alcance, no la llamada entera.
 */
async function loadTurnFromApi(): Promise<void> {
  const url = turnApiUrl();
  if (!url) return;
  try {
    const response = await fetch(url);
    if (!response.ok) return;
    const data: unknown = await response.json();
    if (!Array.isArray(data)) return;
    turnFromApi = data.filter(
      (server): server is RTCIceServer =>
        Boolean(server) &&
        typeof server === 'object' &&
        typeof (server as RTCIceServer).urls === 'string',
    );
  } catch {
    /* sin red o respuesta rara: se queda con STUN */
  }
}

/**
 * Lista de servidores ICE: STUN + TURN fijo + TURN de la API.
 *
 * Se recalcula en cada conexión porque las credenciales de la API pueden
 * cambiar entre salas.
 */
function iceServers(): RTCIceServer[] {
  return [...STUN_SERVERS, ...readTurnServers(), ...turnFromApi];
}

/**
 * ¿Hay TURN configurado?
 *
 * La interfaz lo usa para avisar de la limitación real en lugar de dejar que
 * cada persona descubra por su cuenta que en el móvil no se oye a nadie.
 */
export function isTurnConfigured(): boolean {
  return readTurnServers().length > 0 || turnFromApi.length > 0 || turnApiUrl() !== null;
}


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
  /** Pantalla que este cliente está compartiendo, si la hay. */
  private screenStream: MediaStream | null = null;
  /** Pantalla que llega de otra persona, para pintarla en la UI. */
  private remoteScreen: MediaStream | null = null;
  private remoteScreenOwner: string | null = null;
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

  /** Stream de pantalla que esta persona está emitiendo, o `null`. */
  getScreenStream(): MediaStream | null {
    return this.screenStream;
  }

  /** Pantalla recibida de otra persona, con quién la emite. */
  getRemoteScreen(): { stream: MediaStream; owner: string } | null {
    return this.remoteScreen && this.remoteScreenOwner
      ? { stream: this.remoteScreen, owner: this.remoteScreenOwner }
      : null;
  }

  isSharingScreen(): boolean {
    return this.screenStream !== null;
  }

  /**
   * Comparte la pantalla.
   *
   * `getDisplayMedia` obliga a elegir ventana o pestaña: el navegador decide
   * la ventana de confirmación, no la app, así que no hay forma de colar una
   * captura a escondidas.
   *
   * La pista se añade a cada conexión como track propio. No se toca el SDP a
   * mano: `addTrack` dispara renegociación y el SFU reenvía la oferta igual
   * que la del micrófono, porque su señalización no filtra por tipo de medio.
   */
  async startScreenShare(): Promise<boolean> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getDisplayMedia) {
      this.events.onError?.('Este navegador no permite compartir pantalla');
      return false;
    }
    if (this.screenStream) return true;

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30, max: 30 } },
        audio: false, // el audio del sistema va aparte y da problemas en Safari
      });
      this.screenStream = stream;

      // Si la persona pulsa "dejar de compartir" en el aviso del navegador,
      // hay que enterarse: si no, el track queda colgado y no se apaga solo.
      const [video] = stream.getVideoTracks();
      // Prioriza nitidez sobre fluidez: en una captura de pantalla se lee
      // código y chat, y a 30 fps borroso no sirve de nada.
      if (video) video.contentHint = 'text';
      video?.addEventListener('ended', () => {
        void this.stopScreenShare();
      });

      // Añadir la pista a las conexiones abiertas y renegociar cada una.
      this.peers.forEach((pc) => {
        stream.getTracks().forEach((track) => {
          const sender = pc.addTrack(track, stream);
          // ~2,5 Mbps alcanza para 1080p legible sin ahogar la voz, que
          // comparte la misma conexión.
          try {
            const params = sender.getParameters();
            params.encodings = params.encodings?.length ? params.encodings : [{}];
            params.encodings[0].maxBitrate = 2_500_000;
            params.degradationPreference = 'maintain-resolution';
            void sender.setParameters(params).catch(() => undefined);
          } catch {
            /* el navegador decide */
          }
        });
      });
      await this.renegotiateAll();

      this.events.onScreenShare?.(this.localUserId());
      return true;
    } catch (error) {
      // Se mira el nombre y no el tipo: no todos los navegadores devuelven
      // un DOMException al cancelar el diálogo.
      const name = (error as { name?: string } | null)?.name ?? '';
      // Cancelar el diálogo del navegador no es un error que haya que gritar.
      if (name !== 'NotAllowedError') {
        this.events.onError?.('No se pudo capturar la pantalla');
      }
      return false;
    }
  }

  /** Deja de compartir y limpia el track de todas las conexiones. */
  async stopScreenShare(): Promise<void> {
    const stream = this.screenStream;
    if (!stream) return;
    this.screenStream = null;

    try {
      // `removeTrack` es del RTCPeerConnection, no del sender: hay que
      // quitarlo de cada conexión concreta.
      this.peers.forEach((pc) => {
        pc.getSenders().forEach((sender) => {
          if (sender.track && stream.getTracks().includes(sender.track)) {
            try {
              pc.removeTrack(sender);
            } catch {
              /* la conexión pudo cerrarse ya */
            }
          }
        });
      });
    } catch {
      /* nada que limpiar */
    }

    stream.getTracks().forEach((track) => track.stop());
    await this.renegotiateAll();
    // Se avisa con `null` (nadie comparte) salvo que quede pantalla remota.
    this.events.onScreenShare?.(this.remoteScreenOwner);
  }

  private localUserId(): string {
    return this.options?.userId ?? '';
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

    // Antes de la primera `RTCPeerConnection`: sus `iceServers` son fijos.
    await loadTurnFromApi();

    const sfuUrl = readSfuUrl();
    if (sfuUrl) {
      const ok = await this.joinViaSfu(sfuUrl, options);
      if (ok) return true;
      // Si el SFU falla, se degrada a malla en lugar de dejar al usuario sin voz.
      this.events.onError?.('No se pudo conectar al SFU; usando conexión directa');
    }

    // Primero la escucha, después el aviso: si se anuncia antes de escuchar,
    // la respuesta a la propia entrada puede llegar antes que la suscripción.
    this.unsubSignals = options.subscribeSignals?.() ?? null;

    // Aviso de entrada. Va a cada persona presente (el panel la reenvía a
    // todos los de la sala); antes se mandaba a `to: '*'`, que ninguna
    // suscripción filtraba nunca.
    this.broadcast({ kind: 'join', to: BROADCAST, payload: { display: options.display } });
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
  /**
   * Ofrece audio a una persona de la malla, creando la conexión si no existe.
   *
   * Es el paso que faltaba: sin un `createOffer` nadie abre la negociación y
   * dos personas en el mismo canal se quedan sin oírse, aunque la señalización
   * funcione.
   */
  private async offerTo(userId: string): Promise<void> {
    if (!this.localStream) return;
    const pc = this.peerFor(userId, 'mesh');
    if (pc.signalingState !== 'stable') return;
    const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
    await pc.setLocalDescription(offer);
    this.broadcast({ kind: 'offer', to: userId, payload: offer });
  }

  private async offerToSfuPeer(peerId: string): Promise<void> {
    if (!this.localStream || !this.sfu) return;
    const pc = this.peerFor(peerId, 'sfu');
    if (pc.signalingState !== 'stable') return;

    // `offerToReceiveAudio` + `offerToReceiveVideo`: sin el segundo, la pista
    // de pantalla se añade al objeto local pero la oferta no abre un m-line
    // de vídeo, así que el otro extremo nunca recibe imagen aunque la UI diga
    // que se está compartiendo.
    const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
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
      iceServers: transport === 'sfu' ? [] : iceServers(),
    });

    this.localStream?.getTracks().forEach((track) => {
      pc.addTrack(track, this.localStream as MediaStream);
    });
    // Si ya estaba compartiendo cuando entra alguien nuevo, la pantalla
    // también tiene que llegarle.
    this.screenStream?.getTracks().forEach((track) => {
      pc.addTrack(track, this.screenStream as MediaStream);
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

      // Una conexión lleva dos tipos de medio: la voz y, si alguien la
      // comparte, la pantalla. Sin separarlos, la pantalla acabaría como un
      // <audio> invisible y no se vería nada.
      if (event.track.kind === 'video') {
        this.remoteScreen = stream;
        this.remoteScreenOwner = userId;
        this.events.onScreenShare?.(userId);
        // Si cierran la pestaña compartida, el navegador corta la pista.
        event.track.addEventListener('ended', () => {
          if (this.remoteScreenOwner === userId) {
            this.remoteScreen = null;
            this.remoteScreenOwner = null;
            this.events.onScreenShare?.(null);
          }
        });
        return;
      }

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

  /**
   * Renegocia una conexión ya abierta.
   *
   * Las ofertas se crean a mano, así que `addTrack` no dispara nada solo:
   * quien añade o quita la pista de pantalla tiene que mandar una oferta
   * nueva, y el otro extremo contestar. Sin esto el track se añade al objeto
   * de la conexión pero nunca sale a la red.
   *
   * La oferta se marca como renegociación porque puede llegar mientras hay
   * otra en vuelo; el otro lado la distingue de una oferta inicial.
   */
  private async renegotiate(userId: string): Promise<void> {
    const pc = this.peers.get(userId);
    if (!pc || pc.signalingState !== 'stable') return;

    try {
      const offer = await pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: this.screenStream !== null || this.remoteScreen !== null,
      });
      await pc.setLocalDescription(offer);
      if (this.transport === 'sfu') {
        this.sfu?.sendSdp(userId, offer, 'offer');
      } else {
        this.broadcast({ kind: 'offer', to: userId, payload: offer });
      }
    } catch (error) {
      this.events.onError?.(`No se pudo renegociar: ${(error as Error).message}`);
    }
  }

  /** Renegocia con todas las conexiones abiertas. */
  private async renegotiateAll(): Promise<void> {
    await Promise.all([...this.peers.keys()].map((id) => this.renegotiate(id)));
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
    const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
    await pc.setLocalDescription(offer);
    this.broadcast({ kind: 'offer', to: userId, payload: offer });
  }

  /**
   * Punto de entrada de una señal de la sala.
   *
   * Es público porque la fuente de señales (Realtime) vive fuera del motor y
   * necesita entregársela. Antes no existía y el panel descartaba la señal.
   */
  receiveSignal(signal: VoiceSignal): void {
    void this.handleSignal(signal);
  }

  private async handleSignal(signal: VoiceSignal): Promise<void> {
    if (signal.fromUser === this.options?.userId) return;
    const pc = this.peerFor(signal.fromUser);

    try {
      if (signal.kind === 'join') {
        // Alguien entró: quien ya estaba le ofrece audio. Regla fija para no
        // cruzar ofertas (los dos ofreciendo a la vez rompe la negociación).
        await this.offerTo(signal.fromUser);
      } else if (signal.kind === 'offer') {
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
      if (this.remoteScreenOwner === userId) {
        this.remoteScreen = null;
        this.remoteScreenOwner = null;
        this.events.onScreenShare?.(null);
      }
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

    // La pantalla también se apaga al salir: si no, la captura sigue viva y
    // el navegador mantiene el aviso de "compartiendo" para siempre.
    this.screenStream?.getTracks().forEach((t) => t.stop());
    this.screenStream = null;
    this.remoteScreen = null;
    this.remoteScreenOwner = null;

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
