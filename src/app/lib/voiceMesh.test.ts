/**
 * La malla P2P: señalización y negociación.
 *
 * Estas pruebas existen por un bug real: dos personas en un canal de voz no se
 * oían aunque todo pareciera conectado. La cadena tenía tres eslabones rotos
 * y ninguno daba error:
 *
 *  1. VoicePanel recibía el handler de señales y lo descartaba (`void signal`).
 *  2. El aviso de entrada iba con `to_user = '*'`, y Realtime filtra por
 *     `to_user = <mi id>`: la fila no la veía nadie.
 *  3. handleSignal no tenía rama para `join`, así que nadie abría una oferta.
 *
 * Aquí se comprueba el comportamiento: que entrar en una sala con gente
 * produzca una oferta de verdad.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VoiceEngine, type VoiceSignal } from './voice';

type FakeState = 'stable' | 'have-local-offer' | 'have-remote-offer';

class FakePeerConnection {
  static instances: FakePeerConnection[] = [];

  signalingState: FakeState = 'stable';
  onicecandidate: ((e: { candidate: { toJSON: () => unknown } | null }) => void) | null = null;
  ontrack: unknown = null;
  remoteDescriptions: unknown[] = [];
  candidates: unknown[] = [];
  offers = 0;
  closed = false;

  constructor(public config: { iceServers?: unknown[] }) {
    FakePeerConnection.instances.push(this);
  }

  addTrack = vi.fn();

  async createOffer(): Promise<{ type: string; sdp: string }> {
    this.offers += 1;
    return { type: 'offer', sdp: `fake-offer-${this.offers}` };
  }

  async createAnswer(): Promise<{ type: string; sdp: string }> {
    return { type: 'answer', sdp: 'fake-answer' };
  }

  async setLocalDescription(desc: { type: string }): Promise<void> {
    this.signalingState = desc.type === 'offer' ? 'have-local-offer' : 'stable';
  }

  async setRemoteDescription(desc: unknown): Promise<void> {
    this.remoteDescriptions.push(desc);
    const type = (desc as { type?: string }).type;
    this.signalingState = type === 'offer' ? 'have-remote-offer' : 'stable';
  }

  async addIceCandidate(c: unknown): Promise<void> {
    this.candidates.push(c);
  }

  close(): void {
    this.closed = true;
  }

  getSenders(): unknown[] {
    return [];
  }
}

function fakeMic(): MediaStream {
  const track = { kind: 'audio', enabled: true, stop: vi.fn() };
  return {
    getTracks: () => [track],
    getAudioTracks: () => [track],
    getVideoTracks: () => [],
  } as unknown as MediaStream;
}

function createEngine() {
  const engine = new VoiceEngine({});
  (engine as unknown as { localStream: MediaStream }).localStream = fakeMic();
  return engine;
}

describe('malla P2P: la senal entrante llega al motor', () => {
  beforeEach(() => {
    FakePeerConnection.instances = [];
    vi.stubGlobal('RTCPeerConnection', FakePeerConnection);
  });

  it('receiveSignal existe (el panel lo necesita para entregar la senal)', () => {
    const engine = new VoiceEngine({});
    expect(typeof engine.receiveSignal).toBe('function');
  });

  it('receiveSignal no lanza sin microfono', () => {
    const engine = new VoiceEngine({});
    expect(() =>
      engine.receiveSignal({
        roomId: 'voice:c1',
        fromUser: 'otro',
        toUser: 'yo',
        kind: 'join',
        payload: {},
      }),
    ).not.toThrow();
  });
});

describe('malla P2P: un join abre la oferta', () => {
  beforeEach(() => {
    FakePeerConnection.instances = [];
    vi.stubGlobal('RTCPeerConnection', FakePeerConnection);
  });

  it('un join de otra persona provoca una oferta dirigida a ella', async () => {
    const engine = createEngine();

    const sent: VoiceSignal[] = [];
    type BroadcastArg = { kind: string; to: string; payload: unknown };
    const target = engine as unknown as { broadcast: (p: BroadcastArg) => void };
    const original = target.broadcast.bind(engine);
    target.broadcast = (p: BroadcastArg) => {
      sent.push({
        roomId: 'voice:c1',
        fromUser: 'yo',
        toUser: p.to,
        kind: p.kind as VoiceSignal['kind'],
        payload: p.payload,
      });
      original(p);
    };

    engine.receiveSignal({
      roomId: 'voice:c1',
      fromUser: 'ana',
      toUser: 'yo',
      kind: 'join',
      payload: {},
    });

    await new Promise((r) => setTimeout(r, 10));

    const offers = sent.filter((s) => s.kind === 'offer');
    expect(offers).toHaveLength(1);
    expect(offers[0].toUser).toBe('ana');
    expect(FakePeerConnection.instances).toHaveLength(1);
    expect(FakePeerConnection.instances[0].offers).toBe(1);
  });
});

describe('servidores ICE: TURN para NAT estricto', () => {
  beforeEach(() => {
    FakePeerConnection.instances = [];
    vi.stubGlobal('RTCPeerConnection', FakePeerConnection);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  async function serversFor(env: Record<string, string>): Promise<RTCIceServer[]> {
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
    const engine = createEngine();
    engine.receiveSignal({
      roomId: 'voice:c1',
      fromUser: 'ana',
      toUser: 'yo',
      kind: 'offer',
      payload: { type: 'offer', sdp: 'x' },
    });
    await new Promise((r) => setTimeout(r, 10));
    return FakePeerConnection.instances[0].config.iceServers as RTCIceServer[];
  }

  it('sin TURN configurado solo hay STUN', async () => {
    const servers = await serversFor({});
    expect(servers.length).toBeGreaterThan(0);
    expect(servers.every((s) => String(s.urls).startsWith('stun:'))).toBe(true);
  });

  it('con VITE_TURN_URL y credenciales el TURN entra en la lista', async () => {
    const servers = await serversFor({
      VITE_TURN_URL: 'turns:turn.ryvak.gg:5349',
      VITE_TURN_USERNAME: 'ryvak',
      VITE_TURN_CREDENTIAL: 'secreto',
    });
    const turn = servers.filter((s) => String(s.urls).startsWith('turn'));
    expect(turn).toHaveLength(1);
    expect(turn[0].username).toBe('ryvak');
    expect(turn[0].credential).toBe('secreto');
  });

  it('un TURN sin credenciales se ignora (si no, el ICE fallaria en silencio)', async () => {
    const servers = await serversFor({ VITE_TURN_URL: 'turns:turn.ryvak.gg:5349' });
    expect(servers.some((s) => String(s.urls).startsWith('turn'))).toBe(false);
  });
});
