import WebSocket from 'ws';

const URL = process.env.SFU_URL ?? 'ws://localhost:8787';
const results = [];
const check = (name, ok, extra='') => { results.push([name, ok, extra]); console.log((ok?'PASS ':'FAIL ')+name+(extra?' → '+extra:'')); };

function connect(room, name) {
  return new Promise((res, rej) => {
    const ws = new WebSocket(`${URL}/?room=${room}&name=${name}`);
    const msgs = [];
    ws.on('message', (d) => {
      const m = JSON.parse(d.toString());
      msgs.push(m);
      if (m.type === 'welcome') res({ ws, msgs, welcome: m });
    });
    ws.on('error', rej);
    setTimeout(() => rej(new Error('timeout')), 4000);
  });
}
const wait = (ms) => new Promise(r => setTimeout(r, ms));

// 1. handshake
const a = await connect('test-room', 'Ana');
check('welcome con peerId', typeof a.welcome.peerId === 'string' && a.welcome.peerId.length > 10);
check('sala vacía al entrar', a.welcome.peers.length === 0);

// 2. segundo cliente
const b = await connect('test-room', 'Beto');
check('el nuevo ve al anterior', b.welcome.peers.length === 1);
await wait(120);
check('A recibe peer-joined', a.msgs.some(m => m.type === 'peer-joined' && m.peer.name === 'Beto'));

// 3. sdp relay
b.ws.send(JSON.stringify({ type: 'sdp', to: a.welcome.peerId, sdp: { type: 'offer', sdp: 'fake' }, kind: 'offer' }));
await wait(120);
const sdp = a.msgs.find(m => m.type === 'sdp');
check('SDP llega al destinatario', Boolean(sdp) && sdp.from === b.welcome.peerId && sdp.kind === 'offer');

// 4. ice relay
b.ws.send(JSON.stringify({ type: 'ice', to: a.welcome.peerId, candidate: { candidate: 'cand' } }));
await wait(120);
check('ICE se reenvía', a.msgs.some(m => m.type === 'ice'));

// 5. mute broadcast
b.ws.send(JSON.stringify({ type: 'mute', muted: true }));
await wait(120);
check('estado de mute al resto', a.msgs.some(m => m.type === 'peer-muted' && m.muted === true));

// 6. ping/pong
a.msgs.length = 0;
a.ws.send(JSON.stringify({ type: 'ping', t: 123 }));
await wait(120);
const pong = a.msgs.find(m => m.type === 'pong');
check('pong devuelve el mismo t', pong?.t === 123);

// 7. mensaje corrupto no tumba la sala
a.ws.send('esto no es json {{{');
await wait(80);
a.ws.send(JSON.stringify({ type: 'ping', t: 456 }));
await wait(120);
check('basura no rompe el socket', a.msgs.some(m => m.type === 'pong' && m.t === 456));

// 8. sin room -> cierre
await new Promise((res) => {
  const ws = new WebSocket(URL);
  ws.on('close', (code) => { check('sin room se cierra', code === 1008, 'code '+code); res(); });
  ws.on('error', () => res());
});

// 9. limpieza al salir
b.ws.close();
await wait(150);
check('A ve la salida de B', a.msgs.some(m => m.type === 'peer-left'));

// 10. sala llena
const room = 'full-room';
const many = [];
for (let i = 0; i < 12; i++) many.push(await connect(room, 'P'+i));
let rejected = false;
await new Promise((res) => {
  const extra = new WebSocket(`${URL}/?room=${room}&name=Extra`);
  extra.on('message', (d) => {
    const m = JSON.parse(d.toString());
    if (m.type === 'error' && m.code === 'room-full') { rejected = true; }
  });
  extra.on('close', () => { res(); });
  setTimeout(res, 1200);
});
check('sala llena rechaza al 13', rejected);
many.forEach(x => x.ws.close());
a.ws.close();

await wait(200);
const failed = results.filter(r => !r[1]).length;
console.log(`\n${results.length - failed}/${results.length} pruebas OK`);
process.exit(failed ? 1 : 0);
