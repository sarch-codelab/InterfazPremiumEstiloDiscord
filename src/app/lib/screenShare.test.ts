import { beforeEach, describe, expect, it, vi } from 'vitest';
import { VoiceEngine } from './voice';

/**
 * Compartir pantalla no se puede probar "de verdad" en jsdom: no hay WebRTC ni
 * `getDisplayMedia`. Lo que sí se puede fijar con dobles es la parte que se
 * rompe en silencio y que no da ningún error visible al usuario:
 *
 *  1. que la pista de vídeo llegue a TODAS las conexiones abiertas,
 *  2. que además se mande una oferta nueva (sin renegociar, el track se queda
 *     en el objeto local y no sale nunca a la red), y
 *  3. que al detener se quite la pista y se vuelva a renegociar.
 *
 * Ese es exactamente el fallo clásico: la UI dice "compartiendo" y el otro
 * lado no ve nada.
 */

interface FakeSender {
  track: { kind: string; stop: () => void; addEventListener: () => void } | null;
  getParameters: () => { encodings: Record<string, unknown>[]; degradationPreference?: string };
  setParameters: () => Promise<void>;
}

class FakePeerConnection {
  static instances: FakePeerConnection[] = [];
  signalingState = 'stable';
  localDescription: unknown = null;
  sentTracks: unknown[] = [];
  senders: FakeSender[] = [];
  removedTracks: unknown[] = [];
  ontrack: ((event: unknown) => void) | null = null;
  onicecandidate: unknown = null;
  onconnectionstatechange: unknown = null;

  constructor() {
    FakePeerConnection.instances.push(this);
  }

  addTrack(track: unknown): FakeSender {
    const sender: FakeSender = {
      track: track as FakeSender['track'],
      getParameters: () => ({ encodings: [{}] }),
      setParameters: () => Promise.resolve(),
    };
    this.senders.push(sender);
    this.sentTracks.push(track);
    return sender;
  }

  removeTrack(sender: FakeSender) {
    this.removedTracks.push(sender.track);
    this.senders = this.senders.filter((s) => s !== sender);
  }

  /** Devuelve los mismos objetos que `addTrack`: como en el navegador. */
  getSenders(): FakeSender[] {
    return this.senders;
  }

  /** Opciones de la última oferta: aquí se ve si se pidió vídeo o no. */
  static lastOfferOptions: RTCOfferOptions | null = null;

  createOffer(options?: RTCOfferOptions) {
    FakePeerConnection.lastOfferOptions = options ?? null;
    return Promise.resolve({ type: 'offer', sdp: 'v=0-mock' });
  }

  createAnswer() {
    return Promise.resolve({ type: 'answer', sdp: 'v=0-mock' });
  }

  setLocalDescription(desc: unknown) {
    this.localDescription = desc;
    return Promise.resolve();
  }

  setRemoteDescription() {
    return Promise.resolve();
  }

  close() {}
}

function fakeDisplayStream() {
  const stopped = vi.fn();
  const videoTrack = {
    kind: 'video',
    contentHint: '',
    stop: stopped,
    addEventListener: () => undefined,
  };
  return {
    stream: { getVideoTracks: () => [videoTrack], getTracks: () => [videoTrack] } as unknown as MediaStream,
    stopped,
    videoTrack,
  };
}

describe('compartir pantalla', () => {
  beforeEach(() => {
    FakePeerConnection.instances = [];
    vi.stubGlobal('RTCPeerConnection', FakePeerConnection);
  });

  /** Deja el motor con una conexión abierta y una señalización capturada. */
  async function engineWithPeer() {
    const engine = new VoiceEngine({});
    const offers: unknown[] = [];

    (engine as unknown as { transport: string }).transport = 'sfu';
    (engine as unknown as { sfu: unknown }).sfu = {
      sendSdp: (_to: string, sdp: unknown) => offers.push(sdp),
      sendIce: () => undefined,
      close: () => undefined,
    };

    // Se usa el camino real de creación para que el motor enganche sus
    // propios manejadores (`ontrack`, ICE) igual que en producción.
    const pc = (engine as unknown as { peerFor: (id: string, t: string) => FakePeerConnection }).peerFor(
      'peer-1',
      'sfu',
    );

    return { engine, pc, offers };
  }

  it('añade la pista y renegocia al empezar', async () => {
    const { engine, pc, offers } = await engineWithPeer();
    const display = fakeDisplayStream();
    Object.assign(navigator, {
      mediaDevices: { getDisplayMedia: () => Promise.resolve(display.stream) },
    });

    const ok = await engine.startScreenShare();

    expect(ok).toBe(true);
    expect(engine.isSharingScreen()).toBe(true);
    // La pista llegó a la conexión...
    expect(pc.sentTracks).toContain(display.videoTrack);
    // ...y salió una oferta nueva, que es lo que de verdad la publica.
    expect(offers).toHaveLength(1);
    // El texto de la captura tiene que verse nítido.
    expect(display.videoTrack.contentHint).toBe('text');
  });

  it('avisa a la UI de quién comparte', async () => {
    const { engine } = await engineWithPeer();
    const onScreenShare = vi.fn();
    const display = fakeDisplayStream();
    (engine as unknown as { events: Record<string, unknown> }).events = { onScreenShare };
    (engine as unknown as { options: unknown }).options = { userId: 'yo' };
    Object.assign(navigator, {
      mediaDevices: { getDisplayMedia: () => Promise.resolve(display.stream) },
    });

    await engine.startScreenShare();

    expect(onScreenShare).toHaveBeenCalledWith('yo');
  });

  it('al detener apaga la pista, renegocia y limpia el estado', async () => {
    const { engine, pc, offers } = await engineWithPeer();
    const display = fakeDisplayStream();
    Object.assign(navigator, {
      mediaDevices: { getDisplayMedia: () => Promise.resolve(display.stream) },
    });
    await engine.startScreenShare();
    offers.length = 0;

    await engine.stopScreenShare();

    expect(display.stopped).toHaveBeenCalled();
    expect(engine.isSharingScreen()).toBe(false);
    expect(engine.getScreenStream()).toBeNull();
    // Se quitó el track de la conexión y se avisó al otro lado.
    expect(pc.removedTracks).toContain(display.videoTrack);
    expect(offers).toHaveLength(1);
  });

  it('cancelar el diálogo del navegador no deja el motor en "compartiendo"', async () => {
    const { engine } = await engineWithPeer();
    const onError = vi.fn();
    (engine as unknown as { events: Record<string, unknown> }).events = { onError };
    Object.assign(navigator, {
      mediaDevices: {
        getDisplayMedia: () => Promise.reject(Object.assign(new Error('cancelado'), { name: 'NotAllowedError' })),
      },
    });

    const ok = await engine.startScreenShare();

    expect(ok).toBe(false);
    expect(engine.isSharingScreen()).toBe(false);
    // Cancelar es una decisión, no un fallo: no se le grita al usuario.
    expect(onError).not.toHaveBeenCalled();
  });

  it('una pista de vídeo remota se trata como pantalla, no como audio', async () => {
    const { engine, pc } = await engineWithPeer();
    const onScreenShare = vi.fn();
    const onRemoteStream = vi.fn();
    (engine as unknown as { events: Record<string, unknown> }).events = { onScreenShare, onRemoteStream };

    const remote = {
      getVideoTracks: () => [],
      getTracks: () => [],
    } as unknown as MediaStream;
    pc.ontrack?.({ track: { kind: 'video', addEventListener: () => undefined }, streams: [remote] });

    expect(onScreenShare).toHaveBeenCalledWith('peer-1');
    // No se confunde con la voz: no se manda a la ruta de audio.
    expect(onRemoteStream).not.toHaveBeenCalled();
    expect(engine.getRemoteScreen()?.owner).toBe('peer-1');
  });
});

describe('la oferta tiene que abrir un m-line de vídeo', () => {
  beforeEach(() => {
    FakePeerConnection.instances = [];
    FakePeerConnection.lastOfferOptions = null;
    vi.stubGlobal('RTCPeerConnection', FakePeerConnection);
  });

  it('la renegociación pide vídeo cuando hay pantalla', async () => {
    const engine = new VoiceEngine({});
    const offers: unknown[] = [];
    (engine as unknown as { transport: string }).transport = 'sfu';
    (engine as unknown as { sfu: unknown }).sfu = {
      sendSdp: (_to: string, sdp: unknown) => offers.push(sdp),
      sendIce: () => undefined,
      close: () => undefined,
    };
    (engine as unknown as { peerFor: (id: string, t: string) => FakePeerConnection }).peerFor('p1', 'sfu');

    Object.assign(navigator, {
      mediaDevices: { getDisplayMedia: () => Promise.resolve(fakeDisplayStream().stream) },
    });

    await engine.startScreenShare();

    // Sin `offerToReceiveVideo` la pista viaja en local y nadie la ve: era
    // exactamente el sintoma de "comparto pero no se ve nada".
    expect(FakePeerConnection.lastOfferOptions?.offerToReceiveVideo).toBe(true);
  });
});
