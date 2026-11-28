/**
 * Genera el tono de llamada de RYVAK: "Midnight Circuit".
 *
 * No es la pista del reproductor: es un tono corto construido con el MISMO
 * motivo (arpegio sobre Am - G - F - E), pero con envolvente de campana y sin
 * el bajo continuo, para que suene a aviso y no a música.
 *
 * Dos versiones:
 *   - ringtone-midnight-circuit.wav  llamada de otra persona, suena hasta
 *     contestar o descartar.
 *   - call-start.wav  llamada de grupo: un solo golpe, corto, porque el grupo
 *     ya está dentro y no hay nada que "contestar".
 *
 * Uso: node scripts/generate-ringtone.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const outDir = join(root, 'public', 'audio');
mkdirSync(outDir, { recursive: true });

const SAMPLE_RATE = 22050;

function writeWav(path, samples) {
  const dataSize = samples.length * 2;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }
  writeFileSync(path, buffer);
}

/** Frecuencia de una nota MIDI. */
const note = (semi) => 440 * Math.pow(2, (semi - 69) / 12);

/**
 * Una tecla del arpegio: campana con tres armónicos y caída exponencial.
 *
 * La caída rápida (exp -6) es lo que la separa de la pista: un tono necesita
 * silencio entre notas o se convierte en acorde continuo.
 */
function bell(out, startSec, semi, gain, duration = 1.1) {
  const freq = note(semi);
  const from = Math.floor(startSec * SAMPLE_RATE);
  const count = Math.floor(duration * SAMPLE_RATE);
  for (let i = 0; i < count; i += 1) {
    const idx = from + i;
    if (idx >= out.length) break;
    const t = i / SAMPLE_RATE;
    const env = Math.exp(-t * 6.5);
    const wave =
      Math.sin(2 * Math.PI * freq * t) * 0.62 +
      Math.sin(2 * Math.PI * freq * 2 * t) * 0.24 +
      Math.sin(2 * Math.PI * freq * 3 * t) * 0.09;
    out[idx] += wave * env * gain;
  }
}

/**
 * Un ciclo del tono: el arpegio de Midnight Circuit sobre Am, en dos tiempos.
 *
 * `pattern` es el mismo del reproductor (0-3-7-12), pero solo la mitad: un
 * ciclo largo cansa y tapa la voz de quien habla.
 */
function ringCycle() {
  const cycle = 1.9;
  const out = new Float32Array(Math.floor(cycle * SAMPLE_RATE));
  const med = note(-12 + 9); // La central, la tónica del motivo
  // Am -> G: dos acordes, descendiendo como en la pista.
  const beats = [
    { at: 0.0, semi: 69 + 0, gain: 0.5 }, // A4
    { at: 0.16, semi: 69 + 3, gain: 0.42 }, // C5
    { at: 0.32, semi: 69 + 7, gain: 0.38 }, // E5
    { at: 0.48, semi: 69 + 12, gain: 0.34 }, // A5
    { at: 1.0, semi: 67 + 0, gain: 0.46 }, // G4
    { at: 1.16, semi: 67 + 4, gain: 0.4 }, // B4
    { at: 1.32, semi: 67 + 7, gain: 0.36 }, // D5
  ];
  for (const b of beats) bell(out, b.at, b.semi, b.gain);
  // Muy leve pedal en la tónica: da cuerpo sin ensuciar.
  for (let i = 0; i < out.length; i += 1) {
    const t = i / SAMPLE_RATE;
    out[i] += Math.sin(2 * Math.PI * med * t) * 0.03 * Math.exp(-(t % 0.95) * 2.4);
  }
  // Fade de entrada y salida para que el bucle no chasquee.
  const fade = 0.02 * SAMPLE_RATE;
  for (let i = 0; i < fade; i += 1) {
    out[i] *= i / fade;
    out[out.length - 1 - i] *= i / fade;
  }
  return out;
}

/** El tono completo: tres ciclos con silencio entre ellos. */
function ringtone() {
  const cycle = ringCycle();
  const gap = Math.floor(0.5 * SAMPLE_RATE);
  const repeats = 3;
  const out = new Float32Array(cycle.length * repeats + gap * (repeats - 1));
  for (let r = 0; r < repeats; r += 1) {
    const offset = r * (cycle.length + gap);
    for (let i = 0; i < cycle.length; i += 1) out[offset + i] = cycle[i];
  }
  return out;
}

/** Aviso de grupo: un ciclo corto, sin repeticiones. */
function callStart() {
  const cycle = ringCycle();
  const keep = Math.floor(cycle.length * 0.55);
  const out = new Float32Array(keep);
  for (let i = 0; i < keep; i += 1) {
    // Caída al final para que no corte en seco.
    const tail = Math.min(1, (keep - i) / (0.18 * SAMPLE_RATE));
    out[i] = cycle[i] * tail;
  }
  return out;
}

/**
 * Aviso de mensaje nuevo.
 *
 * Mismo timbre de campana y misma tónica, pero dos notas y 0,32 s: un mensaje
 * llega muchas veces y un tono largo se convierte en una tortura. La segunda
 * nota sube (A5 -> E6) para que se distinga del tono de llamada, que baja.
 */
function messagePing() {
  const duration = 0.34;
  const out = new Float32Array(Math.floor(duration * SAMPLE_RATE));
  bell(out, 0.0, 69 + 12, 0.34, 0.32); // A5
  bell(out, 0.085, 69 + 19, 0.26, 0.25); // E6
  // Cola de silencio corta con caída: sin esto el corte final se oye como click.
  const tail = Math.floor(0.04 * SAMPLE_RATE);
  for (let i = 0; i < tail; i += 1) {
    out[out.length - 1 - i] *= i / tail;
  }
  return out;
}

writeWav(join(outDir, 'ringtone-midnight-circuit.wav'), ringtone());
writeWav(join(outDir, 'call-start.wav'), callStart());
writeWav(join(outDir, 'message-ping.wav'), messagePing());

const ring = ringtone();
console.log(
  `ringtone-midnight-circuit.wav → ${(ring.length / SAMPLE_RATE).toFixed(2)} s`,
);
const short = callStart();
console.log(`call-start.wav → ${(short.length / SAMPLE_RATE).toFixed(2)} s`);
