import { LogoMark, LogoWordmark } from './brand/Logo';
import { APP_NAME, BRAND } from '../lib/brand';

/**
 * Pantalla de arranque.
 *
 * Es la primera impresión de la marca: símbolo, nombre y lema. Sin
 * gradientes de relleno ni iconos genéricos — el símbolo tiene que
 * reconocerse solo.
 */
export function LoadingScreen() {
  return (
    <div
      className="fixed inset-0 z-[100] bg-(--app-bg-1) flex flex-col items-center justify-center"
      role="status"
      aria-label={`Cargando ${APP_NAME}`}
    >
      {/* Halo de marca: violeta de fondo, sin animación en modo liviano */}
      <div className="relative flex items-center justify-center mb-6">
        <div
          className="absolute w-32 h-32 rounded-full blur-2xl opacity-40"
          style={{ background: BRAND.accent }}
          aria-hidden
        />
        <LogoMark size={88} alt="" className="relative" />
      </div>

      {/* El wordmark dibujado solo donde hay tamaño para leerlo */}
      <h1 className="sr-only">{APP_NAME}</h1>
      <LogoWordmark height={30} className="mt-1" />

      <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.28em] text-(--app-text)/45">
        {BRAND.tagline}
      </p>

      {/* Barra de progreso indeterminada, con el verde ácido como acento */}
      <div className="mt-8 w-40 h-[3px] bg-(--app-bg-3) rounded-full overflow-hidden" aria-hidden>
        <div className="h-full w-2/5 rounded-full animate-loading-bar" style={{ background: BRAND.acid }} />
      </div>
    </div>
  );
}
