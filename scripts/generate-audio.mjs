/**
 * Genera dos pistas de audio WAV originales (sintetizadas) para el reproductor.
 * Son bucles de 30 s: la UI declara 3:00 y el elemento <audio> las repite.
 * Sin dependencias: escribe la cabecera RIFF a mano.
 *
 * Uso: node scripts/generate-audio.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const outDir = join(root, 'public', 'audio');
mkdirSync(outDir, { recursive: true });

const SAMPLE_RATE = 22050;

/** Escribe un búfer de muestras float [-1,1] como PCM 16 bits mono. */
function writeWav(path, samples) {
  const dataSize = samples.length * 2;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // tamaño del bloque fmt
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28); // byte rate
  buffer.writeUInt16LE(2, 32); // block align
  buffer.writeUInt16LE(16, 34); // bits por muestra
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }
  writeFileSync(path, buffer);
  return buffer.length;
}

const note = (semitonesFromA4) => 440 * Math.pow(2, semitonesFromA4 / 12);

function envelope(t, attack, release, length) {
  if (t < attack) return t / attack;
  if (t > length - release) return Math.max(0, (length - t) / release);
  return 1;
}

/** Pista 1: pad ambiental "Aurora Drift" (Am - F - C - G). */
function auroraDrift(duration = 30) {
  const total = SAMPLE_RATE * duration;
  const out = new Float32Array(total);
  const barLength = 4; // segundos por acorde
  const chords = [
    [-12, -5, 0, 4], // Am
    [-16, -9, -4, 0], // F
    [-9, -2, 3, 7], // C
    [-14, -7, -2, 2], // G
  ];

  for (let i = 0; i < total; i++) {
    const t = i / SAMPLE_RATE;
    const bar = Math.floor(t / barLength) % chords.length;
    const inBar = t % barLength;
    // Fade global de 0.6s al inicio/fin para que el bucle no chasquee
    const fade = Math.min(1, t / 0.6, (duration - t) / 0.6);
    const chord = chords[bar];
    let sample = 0;
    chord.forEach((semi, idx) => {
      const freq = note(semi);
      const local = 0.06 + idx * 0.015;
      const amp = 0.09 / (idx + 1);
      // Suma de armónicos suaves con leve detune para el efecto pad
      sample +=
        amp *
        envelope(inBar, local, 0.8, barLength) *
        (Math.sin(2 * Math.PI * freq * t) +
          0.35 * Math.sin(2 * Math.PI * freq * 1.005 * t) +
          0.18 * Math.sin(2 * Math.PI * freq * 2 * t));
    });
    // Pad de ruido filtrado muy leve para 'aire'
    sample += 0.004 * Math.sin(2 * Math.PI * 0.15 * t) * Math.sin(2 * Math.PI * 220 * t);
    out[i] = sample * 0.75 * Math.max(0, fade);
  }
  return out;
}

/** Pista 2: arpegio sintético "Midnight Circuit" (Am - G - F - E). */
function midnightCircuit(duration = 30) {
  const total = SAMPLE_RATE * duration;
  const out = new Float32Array(total);
  const step = 0.18; // segundos por nota
  const pattern = [0, 3, 7, 12, 7, 3, 12, 15];
  const roots = [-12, -14, -16, -17]; // Am, G, F, E
  const noteLength = 0.4;

  for (let i = 0; i < total; i++) {
    const t = i / SAMPLE_RATE;
    const stepIndex = Math.floor(t / step);
    const noteStart = stepIndex * step;
    const local = t - noteStart;
    if (local > noteLength) {
      out[i] = 0;
      continue;
    }
    const root = roots[Math.floor(stepIndex / pattern.length) % roots.length];
    const semi = root + pattern[stepIndex % pattern.length];
    const freq = note(semi);
    const env = Math.exp(-local * 7);
    const wave =
      Math.sin(2 * Math.PI * freq * t) * 0.7 +
      Math.sin(2 * Math.PI * freq * 2 * t) * 0.2 +
      (Math.sin(2 * Math.PI * freq * 3 * t) > 0 ? 0.1 : -0.1);
    // Bajo suave en cada compás
    const bassFreq = note(root - 12);
    const bass = Math.sin(2 * Math.PI * bassFreq * t) * 0.06 * Math.exp(-(t % (step * 8)) * 2);
    const fade = Math.min(1, t / 0.4, (duration - t) / 0.4);
    out[i] = (wave * env * 0.22 + bass) * Math.max(0, fade);
  }
  return out;
}

const tracks = [
  ['aurora-drift.wav', auroraDrift()],
  ['midnight-circuit.wav', midnightCircuit()],
];

for (const [name, samples] of tracks) {
  const bytes = writeWav(join(outDir, name), samples);
  console.log(`✓ public/audio/${name} — ${(bytes / 1024 / 1024).toFixed(1)} MB`);
}
