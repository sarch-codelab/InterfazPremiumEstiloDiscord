/**
 * Capa de rendimiento.
 *
 * Objetivo del producto: ser medible-mente más liviano que la competencia.
 * Aquí se mide y se recorta el trabajo del cliente:
 *
 *  - Modo rendimiento (auto / máximo / equilibrado): menos blur, menos
 *    animaciones, sin backdrop-filter, sin frames decorativos.
 *  - Auto-detección por hardware: `navigator.hardwareConcurrency`,
 *    `deviceMemory`, ahorro de batería y `prefers-reduced-motion`.
 *  - Telemetría local de frames (FPS) y de memoria (Performance API).
 *
 * No hay dependencias: todo usa APIs estándar del navegador y degrada
 * sin lanzar excepciones si no existen.
 */

import { useSyncExternalStore } from 'react';

export type PerfMode = 'auto' | 'max' | 'balanced';
export type ResolvedPerf = 'max' | 'balanced';

const PERF_MODE_KEY = 'app-perf-mode';
const PERF_LEVEL_KEY = 'app-perf-level';

export const PERF_MODE_LABEL: Record<PerfMode, string> = {
  auto: 'Automático',
  max: 'Máximo rendimiento',
  balanced: 'Equilibrado',
};

export const PERF_MODE_HINT: Record<PerfMode, string> = {
  auto: 'Se adapta a tu hardware y a la batería',
  max: 'Apaga efectos, blur y animaciones. Lo más liviano posible',
  balanced: 'Mantiene la estética, reduce el trabajo por frame',
};

/* -------------------------------------------------------------------------- */
/* Detección de hardware                                                      */
/* -------------------------------------------------------------------------- */

interface NavigatorHints {
  hardwareConcurrency?: number;
  deviceMemory?: number;
  connection?: { saveData?: boolean };
}

export interface HardwareProfile {
  cores: number;
  memoryGb: number;
  reducedMotion: boolean;
  saveData: boolean;
  lowEnd: boolean;
}

/** Perfil de hardware. Todo opcional: si falta un dato se asume media. */
export function detectHardware(): HardwareProfile {
  const nav: NavigatorHints =
    typeof navigator === 'undefined' ? {} : (navigator as unknown as NavigatorHints);
  const cores = nav.hardwareConcurrency ?? 4;
  const memoryGb = nav.deviceMemory ?? 4;
  const reducedMotion =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false;
  const saveData = Boolean(nav.connection?.saveData);

  // Umbral conservador: un móvil de gama media declara 4 núcleos y 2-4 GB.
  const lowEnd = cores <= 4 || memoryGb <= 2;

  return { cores, memoryGb, reducedMotion, saveData, lowEnd };
}

/* -------------------------------------------------------------------------- */
/* Store externo del modo de rendimiento (sin React en el módulo)             */
/* -------------------------------------------------------------------------- */

let currentMode: PerfMode = 'auto';
let currentResolved: ResolvedPerf = 'max';
const perfListeners = new Set<() => void>();

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* almacenamiento no disponible: se mantiene en memoria */
  }
}

function resolve(mode: PerfMode, hw: HardwareProfile): ResolvedPerf {
  if (mode === 'max') return 'max';
  if (mode === 'balanced') return 'balanced';
  if (hw.reducedMotion || hw.saveData) return 'max';
  return hw.lowEnd ? 'max' : 'balanced';
}

function applyToDocument(resolved: ResolvedPerf, hw: HardwareProfile) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-perf', resolved);
  root.setAttribute('data-hardware', hw.lowEnd ? 'low' : 'high');
  root.style.setProperty('--perf-blur', resolved === 'max' ? '0px' : '12px');
}

function notify() {
  perfListeners.forEach((listener) => listener());
}

function recompute(hw: HardwareProfile = detectHardware()) {
  currentResolved = resolve(currentMode, hw);
  applyToDocument(currentResolved, hw);
  writeStored(PERF_LEVEL_KEY, currentResolved);
  notify();
}

/** Carga inicial. Seguro de llamar más de una vez. */
export function initPerf(): void {
  const stored = readStored(PERF_MODE_KEY);
  if (stored === 'auto' || stored === 'max' || stored === 'balanced') {
    currentMode = stored;
  }
  recompute();
}

export function getPerfMode(): PerfMode {
  return currentMode;
}

export function getResolvedPerf(): ResolvedPerf {
  return currentResolved;
}

export function setPerfMode(mode: PerfMode): void {
  currentMode = mode;
  writeStored(PERF_MODE_KEY, mode);
  recompute();
}

export function subscribePerf(callback: () => void): () => void {
  perfListeners.add(callback);
  return () => perfListeners.delete(callback);
}

/** Hook: modo elegido + modo efectivo. */
export function usePerf(): { mode: PerfMode; resolved: ResolvedPerf } {
  const mode = useSyncExternalStore(subscribePerf, getPerfMode, getPerfMode);
  const resolved = useSyncExternalStore(subscribePerf, getResolvedPerf, getResolvedPerf);
  return { mode, resolved };
}

/* -------------------------------------------------------------------------- */
/* Medición de FPS (requestAnimationFrame, ventana de 1 s)                    */
/* -------------------------------------------------------------------------- */

export interface FpsSample {
  fps: number;
  /** ms del frame más lento de la ventana. */
  worstFrame: number;
}

/**
 * Mide FPS durante `durationMs`. Devuelve una promesa que se resuelve con la
 * media y el peor frame. Sirve para el panel de rendimiento y para comparar
 * contra la competencia con datos propios.
 */
export function measureFps(durationMs = 1000): Promise<FpsSample> {
  return new Promise((resolveSample) => {
    if (typeof requestAnimationFrame !== 'function') {
      resolveSample({ fps: 0, worstFrame: 0 });
      return;
    }
    let frames = 0;
    let worst = 0;
    let last = performance.now();
    const start = last;

    const tick = (now: number) => {
      const delta = now - last;
      last = now;
      if (delta > worst && frames > 0) worst = delta;
      frames += 1;
      if (now - start < durationMs) {
        requestAnimationFrame(tick);
      } else {
        const seconds = (now - start) / 1000;
        resolveSample({
          fps: Math.round(frames / seconds),
          worstFrame: Math.round(worst * 10) / 10,
        });
      }
    };
    requestAnimationFrame(tick);
  });
}

/* -------------------------------------------------------------------------- */
/* Memoria (solo Chromium; en el resto devuelve null)                         */
/* -------------------------------------------------------------------------- */

interface ChromiumMemory {
  usedJSHeapSize: number;
  jsHeapSizeLimit: number;
}

export function readHeapMb(): number | null {
  const perf = performance as Performance & { memory?: ChromiumMemory };
  if (!perf.memory) return null;
  return Math.round((perf.memory.usedJSHeapSize / 1024 / 1024) * 10) / 10;
}

/* -------------------------------------------------------------------------- */
/* Presupuesto de render de listas                                            */
/* -------------------------------------------------------------------------- */

/**
 * Recorta la lista de mensajes al presupuesto de nodos del modo actual.
 * En modo máximo se muestran menos mensajes por página: menos DOM, menos
 * memoria y menos trabajo de layout. El usuario puede pedir más.
 */
export function pageBudget(resolved: ResolvedPerf, requested: number): number {
  return resolved === 'max' ? Math.min(requested, 20) : requested;
}

/** ¿Conviene animar? Base para decisiones de UI sin consultar el DOM. */
export function canAnimate(resolved: ResolvedPerf): boolean {
  return resolved !== 'max';
}
