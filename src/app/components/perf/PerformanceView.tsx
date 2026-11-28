import { useEffect, useState } from 'react';
import { Activity, Battery, Cpu, Gauge, HardDrive, Loader2, Monitor, Play, Zap } from 'lucide-react';
import { measureMicLatency } from '../../lib/voice';
import {
  PERF_MODE_HINT,
  PERF_MODE_LABEL,
  detectHardware,
  measureFps,
  readHeapMb,
  setPerfMode,
  usePerf,
  type HardwareProfile,
  type PerfMode,
} from '../../lib/perf';

/**
 * Panel de rendimiento.
 *
 * Es a la vez una herramienta y un argumento de venta: muestra en números
 * propios lo que consumes. Sirve para comparar contra la competencia con
 * datos en la mano en lugar de con una opinión.
 */
export function PerformanceView() {
  const { mode, resolved } = usePerf();
  const [hardware, setHardware] = useState<HardwareProfile | null>(null);
  const [fps, setFps] = useState<{ fps: number; worstFrame: number } | null>(null);
  const [measuring, setMeasuring] = useState(false);
  const [heap, setHeap] = useState<number | null>(null);
  const [micMs, setMicMs] = useState<number | null | 'idle'>('idle');

  useEffect(() => {
    setHardware(detectHardware());
    setHeap(readHeapMb());
  }, []);

  const runTest = async () => {
    setMeasuring(true);
    setFps(null);
    // Se mide en dos tandas y se queda la mejor: la primera puede incluir
    // el coste de montar esta misma vista.
    const first = await measureFps(800);
    const second = await measureFps(1200);
    const best = second.fps >= first.fps ? second : first;
    setFps(best);
    setHeap(readHeapMb());
    setMeasuring(false);
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col bg-(--app-bg-1)">
      <header className="h-12 px-4 flex items-center justify-between border-b border-white/10 flex-shrink-0">
        <div className="flex items-center gap-2">
          <Activity className="w-5 h-5 text-[#A3F51E]" aria-hidden />
          <h1 className="font-display font-bold text-(--app-text) text-sm md:text-base tracking-tight">Rendimiento</h1>
        </div>
        <span
          className={`px-2 py-1 rounded-md text-[10px] font-bold ${
            resolved === 'max'
              ? 'bg-[#A3F51E]/15 text-[#A3F51E]'
              : 'bg-[#A3F51E]/15 text-[#A3F51E]'
          }`}
        >
          {resolved === 'max' ? 'Modo liviano' : 'Modo equilibrado'}
        </span>
      </header>

      <div className="flex-1 overflow-y-auto scrollbar-thin">
        <div className="max-w-2xl mx-auto px-3 md:px-6 py-4 space-y-4">
          {/* Selector */}
          <section className="rounded-xl bg-(--app-bg-2) border border-white/10 p-4">
            <h2 className="font-bold text-sm text-(--app-text) mb-3">Modo de rendimiento</h2>
            <div className="space-y-2" role="radiogroup" aria-label="Modo de rendimiento">
              {(Object.keys(PERF_MODE_LABEL) as PerfMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={mode === m}
                  onClick={() => setPerfMode(m)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors flex items-center gap-3 ${
                    mode === m
                      ? 'bg-[#7C3AED]/15 border-[#7C3AED]/50'
                      : 'bg-(--app-bg-1) border-white/10 hover:border-white/20'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-full border-2 flex-shrink-0 ${
                      mode === m ? 'border-[#7C3AED] bg-[#7C3AED]' : 'border-white/25'
                    }`}
                    aria-hidden
                  />
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-medium text-(--app-text)">
                      {PERF_MODE_LABEL[m]}
                      {m === 'auto' && (
                        <span className="ml-2 text-[10px] text-(--app-text)/50">
                          → {resolved === 'max' ? 'liviano' : 'equilibrado'}
                        </span>
                      )}
                    </span>
                    <span className="block text-xs text-(--app-text)/60 mt-0.5">{PERF_MODE_HINT[m]}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* Métricas */}
          <section className="grid grid-cols-2 gap-3">
            <Metric
              icon={Gauge}
              label="FPS ahora"
              value={fps ? `${fps.fps}` : '—'}
              unit={fps ? 'fps' : undefined}
              hint={fps ? `Peor frame ${fps.worstFrame} ms` : 'Ejecuta la prueba'}
              color="#A3F51E"
              highlight
            />
            <Metric
              icon={HardDrive}
              label="Memoria JS"
              value={heap !== null ? `${heap}` : '—'}
              unit={heap !== null ? 'MB' : undefined}
              hint={heap === null ? 'Solo disponible en Chromium' : 'Heap en uso'}
              color="#F5B324"
            />
            <Metric
              icon={Cpu}
              label="Núcleos"
              value={hardware ? String(hardware.cores) : '—'}
              hint="Navegador reporta"
              color="#7C3AED"
            />
            <Metric
              icon={Monitor}
              label="Memoria del equipo"
              value={hardware && hardware.memoryGb ? String(hardware.memoryGb) : '—'}
              unit={hardware?.memoryGb ? 'GB' : undefined}
              hint={hardware && hardware.memoryGb <= 2 ? 'Equipo justo' : 'Estimado'}
              color="#A3F51E"
            />
          </section>

          <button
            type="button"
            onClick={() => void runTest()}
            disabled={measuring}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#A3F51E] text-[#0A0A0B] text-sm font-bold hover:bg-[#8FD916] disabled:opacity-50 transition-colors"
          >
            {measuring ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <Play className="w-4 h-4" aria-hidden />}
            {measuring ? 'Midiendo…' : 'Medir rendimiento ahora'}
          </button>

          {/* Recomendaciones */}
          <section className="rounded-xl bg-(--app-bg-2) border border-white/10 p-4">
            <div className="flex items-center gap-2 mb-2">
              <Zap className="w-4 h-4 text-[#F5B324]" aria-hidden />
              <h2 className="font-bold text-sm text-(--app-text)">Qué hace el modo liviano</h2>
            </div>
            <ul className="space-y-1.5 text-xs text-(--app-text)/70">
              <li>· Desactiva <code className="text-(--app-text)/90">backdrop-filter</code> y las capas con blur</li>
              <li>· Corta animaciones y transiciones decorativas</li>
              <li>· Reduce el número de mensajes en pantalla (menos nodos = menos memoria)</li>
              <li>· Baja el latido del canal en tiempo real cuando está conectado</li>
              <li>· Pausa el reproductor y los efectos de perfil</li>
            </ul>
          </section>

          {hardware && (hardware.reducedMotion || hardware.saveData || hardware.lowEnd) && (
            <section className="rounded-xl bg-[#F5B324]/10 border border-[#F5B324]/30 p-3.5">
              <p className="text-xs text-[#F5B324] font-semibold mb-1 flex items-center gap-1.5">
                <Battery className="w-3.5 h-3.5" aria-hidden />
                Detectamos un equipo modesto
              </p>
              <p className="text-xs text-(--app-text)/70 leading-relaxed">
                {hardware.reducedMotion && 'Tienes activado "reducir movimiento". '}
                {hardware.saveData && 'Modo ahorro de datos activo. '}
                {hardware.lowEnd && 'Pocos núcleos o poca memoria. '}
                Se eligió el modo liviano automáticamente; puedes cambiarlo arriba.
              </p>
            </section>
          )}

          {/* Prueba de voz */}
          <section className="rounded-xl bg-(--app-bg-2) border border-white/10 p-4">
            <h2 className="font-bold text-sm text-(--app-text) mb-1">Latencia de captura de audio</h2>
            <p className="text-xs text-(--app-text)/60 mb-3 leading-relaxed">
              Mide lo que tarda el navegador en abrir tu micrófono. No es la latencia de red, pero
              sí la parte que más falla: permisos, drivers y dispositivos.
            </p>
            <button
              type="button"
              onClick={() => {
                setMicMs(null);
                void measureMicLatency().then(setMicMs);
              }}
              className="w-full px-4 py-2 rounded-lg bg-(--app-bg-3) text-(--app-text) text-xs font-semibold hover:bg-(--app-bg-4) transition-colors"
            >
              Probar micrófono
            </button>
            {micMs === null && <p className="mt-2 text-xs text-(--app-text)/50">Midiendo…</p>}
            {typeof micMs === 'number' && (
              <p className="mt-2 text-xs">
                <span className="font-bold text-[#A3F51E] tabular-nums">{micMs} ms</span>
                <span className="text-(--app-text)/55">
                  {' '}· {micMs < 300 ? 'listo para voz' : micMs < 900 ? 'aceptable' : 'revisa permisos o drivers'}
                </span>
              </p>
            )}
          </section>

          <p className="text-[11px] text-(--app-text)/40 leading-relaxed px-1 pb-6">
            Estas cifras se miden en tu navegador y no se envían a ningún servidor. Para comparar
            con la competencia, abre ambos productos con las mismas pestañas y ejecuta la misma
            prueba.
          </p>
        </div>
      </div>
    </div>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
  unit,
  hint,
  color,
  highlight,
}: {
  icon: typeof Gauge;
  label: string;
  value: string;
  unit?: string;
  hint: string;
  color: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border p-3.5 ${
        highlight ? 'bg-[#A3F51E]/8 border-[#A3F51E]/25' : 'bg-(--app-bg-2) border-white/10'
      }`}
    >
      <Icon className="w-4 h-4 mb-2" style={{ color }} aria-hidden />
      <p className="text-[10px] uppercase tracking-wider text-(--app-text)/50 font-semibold">{label}</p>
      <p className="text-xl font-bold text-(--app-text) tabular-nums leading-tight mt-0.5">
        {value}
        {unit && <span className="text-xs font-medium text-(--app-text)/50 ml-1">{unit}</span>}
      </p>
      <p className="text-[10px] text-(--app-text)/45 mt-0.5">{hint}</p>
    </div>
  );
}
