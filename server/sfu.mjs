/**
 * RYVAK SFU — servidor de reenvío selectivo para voz.
 *
 * ---------------------------------------------------------------------------
 * Qué hace y qué no
 * ---------------------------------------------------------------------------
 * Un SFU recibe **un** flujo de cada participante y lo redistribuye al resto.
 * Frente a la malla P2P (donde cada uno sube N−1 copias), aquí cada uno sube
 * **una sola** copia del audio:
 *
 *   Malla (4 personas):  4 × 3 = 12 flujos de subida
 *   SFU   (4 personas):  4 × 1 =  4 flujos de subida
 *
 * El servidor **no** mezcla ni transcodifica: solo reenvía paquetes RTP entre
 * pares. Eso mantiene la latencia baja y el CPU del servidor ridículo, pero
 * implica que no hay grabación ni mezcla en servidor.
 *
 * ---------------------------------------------------------------------------
 * Por qué señalización propia y no Supabase
 * ---------------------------------------------------------------------------
 * La malla usa Supabase porque necesita una tabla con RLS y le sobra latencia.
 * Aquí no: el SFU ya mantiene una conexión persistente por persona, así que
 * la señalización viaja por el mismo WebSocket. Menos piezas, menos fallos.
 *
 * ---------------------------------------------------------------------------
 * Uso
 * ---------------------------------------------------------------------------
 *   node server/sfu.mjs            # escucha en 0.0.0.0:8787
 *   PORT=9000 node server/sfu.mjs
 *
 * La app se conecta a VITE_SFU_URL. Sin esa variable, la app sigue usando
 * malla P2P por Supabase y todo funciona igual.
 */

import { WebSocketServer } from 'ws';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';

const PORT = Number(process.env.PORT ?? 8787);
/** Máximo de participantes por sala. Más allá, la calidad se degrada. */
const MAX_PEERS_PER_ROOM = 12;
/** Salas vacías se limpian a los 30 s. */
const ROOM_TTL_MS = 30_000;

/* -------------------------------------------------------------------------- */
/* Estado                                                                     */
/* -------------------------------------------------------------------------- */

/** roomId -> Map<peerId, Peer> */
const rooms = new Map();

/** Cuenta de conexiones para diagnóstico. */
const stats = { rooms: 0, peers: 0, messages: 0, startedAt: Date.now() };

class Peer {
  constructor({ id, ws, roomId, name, muted = false }) {
    this.id = id;
    this.ws = ws;
    this.roomId = roomId;
    this.name = name;
    this.muted = muted;
    this.joinedAt = Date.now();
    /** ¿Está listo para recibir ofertas? (ya envió su 'ready') */
    this.ready = false;
  }

  send(type, data = {}) {
    if (this.ws.readyState !== this.ws.OPEN) return;
    try {
      this.ws.send(JSON.stringify({ type, ...data }));
    } catch {
      /* la conexión se cayó entre la comprobación y el envío */
    }
  }

  toJSON() {
    return { id: this.id, name: this.name, muted: this.muted, joinedAt: this.joinedAt };
  }
}

/* -------------------------------------------------------------------------- */
/* Utilidades de sala                                                         */
/* -------------------------------------------------------------------------- */

function getRoom(roomId) {
  let room = rooms.get(roomId);
  if (!room) {
    room = { id: roomId, peers: new Map(), emptySince: null, createdAt: Date.now() };
    rooms.set(roomId, room);
  }
  return room;
}

function roomPeers(roomId, exceptId) {
  const room = rooms.get(roomId);
  if (!room) return [];
  return [...room.peers.values()].filter((p) => p.id !== exceptId);
}

function broadcast(roomId, type, data, exceptId = null) {
  for (const peer of roomPeers(roomId, exceptId)) {
    peer.send(type, data);
  }
}

function leaveRoom(peer) {
  const room = rooms.get(peer.roomId);
  if (!room) return;
  room.peers.delete(peer.id);

  if (room.peers.size === 0) {
    room.emptySince = Date.now();
  } else {
    // El resto deja de esperar audio de quien se fue.
    broadcast(
      peer.roomId,
      'peer-left',
      { peerId: peer.id, name: peer.name },
      peer.id,
    );
    broadcast(peer.roomId, 'peers', { peers: [...room.peers.values()].map((p) => p.toJSON()) }, peer.id);
  }
  stats.peers = countPeers();
}

function countPeers() {
  let n = 0;
  for (const room of rooms.values()) n += room.peers.size;
  return n;
}

/** Limpieza periódica: salas vacías fuera, y nada de memoria acumulada. */
setInterval(() => {
  const now = Date.now();
  for (const [roomId, room] of rooms) {
    if (room.peers.size === 0 && room.emptySince && now - room.emptySince > ROOM_TTL_MS) {
      rooms.delete(roomId);
    }
  }
  stats.rooms = rooms.size;
}, 10_000).unref();

/* -------------------------------------------------------------------------- */
/* Servidor WebSocket                                                         */
/* -------------------------------------------------------------------------- */

/**
 * HTTP y WebSocket comparten puerto. Hace falta HTTP propio porque los hosts
 * (Fly, Railway, Render) comprueban /health antes de darte tráfico, y un
 * servidor WebSocket a secas responde 426 a cualquier GET.
 */
const http = createServer((req, res) => {
  if (req.url === '/health' || req.url === '/') {
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    res.end(
      JSON.stringify({
        service: 'ryvak-sfu',
        status: 'ok',
        rooms: rooms.size,
        peers: countPeers(),
        maxPeersPerRoom: MAX_PEERS_PER_ROOM,
        uptimeSeconds: Math.round((Date.now() - stats.startedAt) / 1000),
      }),
    );
    return;
  }
  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('RYVAK SFU: usa /health o conéctate por WebSocket');
});

const wss = new WebSocketServer({ server: http });

http.listen(PORT, '0.0.0.0', () => {
  console.log(`  RYVAK SFU escuchando en 0.0.0.0:${PORT}`);
  console.log(`  salas max ${MAX_PEERS_PER_ROOM} personas · audio sin transcodificar`);
  console.log(`  salud: http://localhost:${PORT}/health`);
});

wss.on('connection', (ws, req) => {
  // El cliente se identifica en la URL: /?room=X&name=Y
  let url;
  try {
    url = new URL(req.url ?? '/', 'http://localhost');
  } catch {
    ws.close(1008, 'URL inválida');
    return;
  }

  const roomId = url.searchParams.get('room')?.slice(0, 120);
  const name = (url.searchParams.get('name') ?? 'Jugador').slice(0, 40);

  if (!roomId) {
    ws.close(1008, 'Falta el parámetro room');
    return;
  }

  const room = getRoom(roomId);

  if (room.peers.size >= MAX_PEERS_PER_ROOM) {
    ws.send(JSON.stringify({ type: 'error', code: 'room-full', max: MAX_PEERS_PER_ROOM }));
    ws.close(1013, 'Sala completa');
    return;
  }

  const peer = new Peer({ id: randomUUID(), ws, roomId, name });
  room.peers.set(peer.id, peer);
  room.emptySince = null;
  stats.rooms = rooms.size;
  stats.peers = countPeers();

  // 1. Le decimos quién es y quién más hay.
  peer.send('welcome', {
    peerId: peer.id,
    roomId,
    peers: [...room.peers.values()].filter((p) => p.id !== peer.id).map((p) => p.toJSON()),
  });

  // 2. Avisamos al resto.
  broadcast(roomId, 'peer-joined', { peer: peer.toJSON() }, peer.id);
  broadcast(roomId, 'peers', { peers: [...room.peers.values()].map((p) => p.toJSON()) }, peer.id);

  ws.on('message', (raw) => {
    stats.messages += 1;

    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return; // mensaje corrupto: se ignora, no tumba la sala
    }

    if (!msg || typeof msg.type !== 'string') return;

    switch (msg.type) {
      /** Confirmación de que el cliente montó su PeerConnection. */
      case 'ready': {
        peer.ready = true;
        // Quien llega avisa a los presentes para que le ofrezcan audio.
        broadcast(roomId, 'peer-ready', { peerId: peer.id }, peer.id);
        break;
      }

      /** SDP: oferta o respuesta, dirigida a una persona. */
      case 'sdp': {
        const target = rooms.get(roomId)?.peers.get(msg.to);
        if (!target) return;
        target.send('sdp', {
          from: peer.id,
          sdp: msg.sdp,
          // 'offer' | 'answer'
          kind: msg.kind,
        });
        break;
      }

      /** Candidato ICE, dirigido a una persona. */
      case 'ice': {
        const target = rooms.get(roomId)?.peers.get(msg.to);
        if (!target) return;
        target.send('ice', { from: peer.id, candidate: msg.candidate });
        break;
      }

      /** Estado de mute, visible para todos. */
      case 'mute': {
        peer.muted = Boolean(msg.muted);
        broadcast(roomId, 'peer-muted', { peerId: peer.id, muted: peer.muted }, peer.id);
        break;
      }

      /** Quien habla, para el indicador de actividad (opcional y barato). */
      case 'speaking': {
        broadcast(roomId, 'peer-speaking', { peerId: peer.id, level: Number(msg.level) || 0 }, peer.id);
        break;
      }

      /** Ping para medir ida y vuelta desde el cliente. */
      case 'ping': {
        peer.send('pong', { t: msg.t });
        break;
      }

      default:
        break;
    }
  });

  const cleanup = () => {
    leaveRoom(peer);
  };

  ws.on('close', cleanup);
  ws.on('error', cleanup);
});

/* -------------------------------------------------------------------------- */
/* Métricas mínimas, sin dependencias                                          */
/* -------------------------------------------------------------------------- */

http.on('error', (error) => {
  console.error('  SFU error:', error.message);
  process.exitCode = 1;
});

// Cierre limpio: en producción esto lo hace el orquestador.
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    console.log(`\n  cerrando SFU (${signal})…`);
    for (const room of rooms.values()) {
      for (const peer of room.peers.values()) {
        peer.send('error', { code: 'server-shutdown' });
        peer.ws.close(1001, 'Servidor apagándose');
      }
    }
    wss.close(() => http.close(() => process.exit(0)));
  });
}

/** Para pruebas: expone el estado sin abrir puerto nuevo. */
export const __testing = { rooms, stats, MAX_PEERS_PER_ROOM };
