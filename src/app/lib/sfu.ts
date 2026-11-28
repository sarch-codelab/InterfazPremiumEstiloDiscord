/**
 * Cliente del SFU de voz.
 *
 * Cuando hay un servidor SFU configurado (VITE_SFU_URL), la app lo usa en
 * lugar de la malla P2P: cada participante mantiene **una** conexión por
 * persona con el servidor, que reenvía el audio.
 *
 * Si no hay SFU, este módulo no se usa: `voice.ts` sigue con la malla.
 *
 * Diferencias con la malla:
 *   Malla:  n(n−1)/2 conexiones, cada cliente sube n−1 copias
 *   SFU:    n conexiones al servidor, cada cliente sube 1 copia
 */

import type { VoiceSignal } from './voice';

export type SfuServerMessage =
  | { type: 'welcome'; peerId: string; roomId: string; peers: SfuPeerInfo[] }
  | { type: 'peers'; peers: SfuPeerInfo[] }
  | { type: 'peer-joined'; peer: SfuPeerInfo }
  | { type: 'peer-left'; peerId: string; name: string }
  | { type: 'peer-ready'; peerId: string }
  | { type: 'peer-muted'; peerId: string; muted: boolean }
  | { type: 'peer-speaking'; peerId: string; level: number }
  | { type: 'sdp'; from: string; sdp: RTCSessionDescriptionInit; kind: 'offer' | 'answer' }
  | { type: 'ice'; from: string; candidate: RTCIceCandidateInit }
  | { type: 'pong'; t: number }
  | { type: 'error'; code: string; max?: number };

export interface SfuPeerInfo {
  id: string;
  name: string;
  muted: boolean;
  joinedAt: number;
}

export interface SfuHandlers {
  onWelcome?: (peerId: string, peers: SfuPeerInfo[]) => void;
  onPeers?: (peers: SfuPeerInfo[]) => void;
  onPeerJoined?: (peer: SfuPeerInfo) => void;
  onPeerLeft?: (peerId: string) => void;
  onPeerReady?: (peerId: string) => void;
  onPeerMuted?: (peerId: string, muted: boolean) => void;
  onPeerSpeaking?: (peerId: string, level: number) => void;
  onSdp?: (from: string, sdp: RTCSessionDescriptionInit, kind: 'offer' | 'answer') => void;
  onIce?: (from: string, candidate: RTCIceCandidateInit) => void;
  onError?: (code: string, max?: number) => void;
  /** Cambios de estado del socket, para la UI. */
  onSocketState?: (state: 'connecting' | 'open' | 'closed' | 'error') => void;
}

/**
 * URL del SFU desde el entorno. `null` = usar malla P2P.
 *
 * Acepta dos formas:
 *   wss://voz.ryvak.gg   servidor propio (producción)
 *   /sfu                 mismo origen; Vite lo proxya en desarrollo
 *
 * La forma relativa es la que evita el contenido mixto: si la página es HTTPS,
 * el navegador bloquea `ws://`, pero acepta `wss://` al mismo host sin CORS ni
 * certificados extra. El proxy se encarga del salto al proceso local.
 */
export function readSfuUrl(): string | null {
  const env = import.meta.env as unknown as Record<string, string | undefined>;
  const raw = env.VITE_SFU_URL;
  if (!raw) return null;

  const url = raw.trim();
  if (!url) return null;

  /**
   * Ruta relativa (/sfu): solo en desarrollo, donde Vite la proxya a
   * server/sfu.mjs. En un build de producción no existe ese proxy, así que
   * usarla haría esperar 8 segundos antes de caer a malla. Se compara con
   * `charAt` en vez de `startsWith` porque el minificador puede plegar una
   * expresión demasiado lista y cambiar el significado.
   */
  const isRelative = url.charAt(0) === '/';
  if (isRelative) {
    if (!import.meta.env.DEV) return null;
    if (typeof window === 'undefined' || !window.location) return null;
    const scheme = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${scheme}//${window.location.host}${url.replace(/\/+$/, '')}`;
  }

  /** Absoluta: tiene que ser WebSocket, no HTTP. */
  const isWebSocket = url.startsWith('ws://') || url.startsWith('wss://');
  if (!isWebSocket) return null;

  // Sin barra final, para que la URL de las salas quede limpia.
  return url.endsWith('/') ? url.slice(0, -1) : url;
}

export function isSfuConfigured(): boolean {
  return readSfuUrl() !== null;
}

/**
 * Conexión con el SFU.
 *
 * Uso:
 *   const sfu = new SfuConnection(url, roomId, name, handlers);
 *   await sfu.connect();
 *   // ... al salir
 *   sfu.close();
 */
export class SfuConnection {
  private ws: WebSocket | null = null;
  private handlers: SfuHandlers;
  private url: string;
  private roomId: string;
  private name: string;
  private pingTimer: number | undefined;
  private pingSentAt = 0;
  /** Latencia medida por ping/pong, en ms. */
  latencyMs: number | null = null;
  peerId: string | null = null;

  constructor(url: string, roomId: string, name: string, handlers: SfuHandlers = {}) {
    this.url = url;
    this.roomId = roomId;
    this.name = name;
    this.handlers = handlers;
  }

  /** Abre el socket. Resuelve cuando el servidor manda `welcome`. */
  connect(): Promise<string> {
    return new Promise((resolvePromise, reject) => {
      let settled = false;

      try {
        const query = new URLSearchParams({ room: this.roomId, name: this.name });
        this.ws = new WebSocket(`${this.url}/?${query.toString()}`);
      } catch (error) {
        reject(error instanceof Error ? error : new Error('URL de SFU inválida'));
        return;
      }

      const settle = (fn: () => void) => {
        if (settled) return;
        settled = true;
        if (timeout) window.clearTimeout(timeout);
        fn();
      };

      const timeout = window.setTimeout(() => {
        settle(() => reject(new Error('El SFU no respondió a tiempo')));
        this.close();
      }, 8000);

      this.ws.onopen = () => {
        this.handlers.onSocketState?.('open');
        this.startPing();
      };

      this.ws.onmessage = (event) => {
        let msg: SfuServerMessage;
        try {
          msg = JSON.parse(event.data as string) as SfuServerMessage;
        } catch {
          return;
        }
        this.dispatch(msg, (peerId) => settle(() => resolvePromise(peerId)), reject, settle);
      };

      this.ws.onerror = () => {
        this.handlers.onSocketState?.('error');
        settle(() => reject(new Error('No se pudo conectar al SFU')));
      };

      this.ws.onclose = () => {
        this.handlers.onSocketState?.('closed');
        this.stopPing();
        settle(() => reject(new Error('El SFU cerró la conexión')));
      };
    });
  }

  private dispatch(
    msg: SfuServerMessage,
    onWelcome: (peerId: string) => void,
    reject: (reason: Error) => void,
    settle: (fn: () => void) => void,
  ) {
    switch (msg.type) {
      case 'welcome':
        this.peerId = msg.peerId;
        this.handlers.onWelcome?.(msg.peerId, msg.peers);
        onWelcome(msg.peerId);
        break;
      case 'peers':
        this.handlers.onPeers?.(msg.peers);
        break;
      case 'peer-joined':
        this.handlers.onPeerJoined?.(msg.peer);
        break;
      case 'peer-left':
        this.handlers.onPeerLeft?.(msg.peerId);
        break;
      case 'peer-ready':
        this.handlers.onPeerReady?.(msg.peerId);
        break;
      case 'peer-muted':
        this.handlers.onPeerMuted?.(msg.peerId, msg.muted);
        break;
      case 'peer-speaking':
        this.handlers.onPeerSpeaking?.(msg.peerId, msg.level);
        break;
      case 'sdp':
        this.handlers.onSdp?.(msg.from, msg.sdp, msg.kind);
        break;
      case 'ice':
        this.handlers.onIce?.(msg.from, msg.candidate);
        break;
      case 'pong':
        this.latencyMs = Math.round(performance.now() - msg.t);
        this.pingSentAt = 0;
        break;
      case 'error':
        this.handlers.onError?.(msg.code, msg.max);
        if (msg.code === 'room-full' || msg.code === 'server-shutdown') {
          settle(() => reject(new Error(`SFU: ${msg.code}`)));
        }
        break;
      default:
        break;
    }
  }

  private startPing() {
    this.pingTimer = window.setInterval(() => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      this.pingSentAt = performance.now();
      this.send({ type: 'ping', t: this.pingSentAt });
    }, 3000);
  }

  private stopPing() {
    if (this.pingTimer) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = undefined;
    }
  }

  private send(payload: Record<string, unknown>) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(payload));
    } catch {
      /* si falla, el onclose se encarga */
    }
  }

  /** Avisa de que el PeerConnection está montado y listo para ofertas. */
  ready() {
    this.send({ type: 'ready' });
  }

  sendSdp(to: string, sdp: RTCSessionDescriptionInit, kind: 'offer' | 'answer') {
    this.send({ type: 'sdp', to, sdp, kind });
  }

  sendIce(to: string, candidate: RTCIceCandidateInit) {
    this.send({ type: 'ice', to, candidate });
  }

  setMuted(muted: boolean) {
    this.send({ type: 'mute', muted });
  }

  /** Nivel de voz propio, para que los demás vean quién habla. Se limita. */
  sendSpeaking(level: number) {
    this.send({ type: 'speaking', level: Math.round(Math.min(1, Math.max(0, level)) * 100) / 100 });
  }

  close() {
    this.stopPing();
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.onerror = null;
      this.ws.onmessage = null;
      try {
        this.ws.close(1000, 'salida');
      } catch {
        /* ya estaba cerrado */
      }
      this.ws = null;
    }
    this.handlers.onSocketState?.('closed');
  }
}

/* -------------------------------------------------------------------------- */
/* Adaptador: hace que el SFU se parezca a la malla                           */
/* -------------------------------------------------------------------------- */

/**
 * Traduce señales del formato de malla al del SFU.
 * Así `VoiceEngine` no necesita saber en qué modo está.
 */
export function toSfuSignal(signal: VoiceSignal): {
  to: string;
  kind: string;
  payload: unknown;
} {
  return { to: signal.toUser, kind: signal.kind, payload: signal.payload };
}

/** Mensaje de diagnóstico para la UI. */
export function sfuStatusLabel(configured: boolean, connected: boolean, latency: number | null): string {
  if (!configured) return 'Malla P2P (sin SFU)';
  if (!connected) return 'SFU desconectado';
  return latency !== null ? `SFU · ${latency} ms` : 'SFU conectado';
}
