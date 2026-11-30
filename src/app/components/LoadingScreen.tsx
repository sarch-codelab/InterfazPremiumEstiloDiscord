import { useEffect, useState } from 'react';
import { LogoMark, LogoWordmark } from './brand/Logo';
import { APP_NAME, BRAND } from '../lib/brand';

/**
 * Pantalla de arranque.
 *
 * Es la primera impresión de la marca: símbolo, nombre y lema. Sin
 * gradientes de relleno ni iconos genéricos — el símbolo tiene que
 * reconocerse solo.
 */
export function LoadingScreen({ quiet = false }: { quiet?: boolean } = {}) {
  /**
   * Si a los 8 s no ha cargado nada, se ofrece una salida.
   *
   * Sin esto, un arranque que se cuelga (red que no responde, almacenamiento
   * bloqueado) dejaba el logo para siempre y no había ni un botón: había que
   * cerrar la pestaña a mano. Un reintento recarga con el arranque limpio.
   */
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(t);
  }, []);

  return (
    /*
     * `quiet`: cuando ya hay otra pantalla de carga debajo.
     *
     * El árbol de arranque pintaba dos a la vez (una en la rama de sesión y
     * otra en `booting`), y la de arriba tapaba a la de abajo con su propio
     * fondo: al desaparecer una, la otra seguía ahí y parecía que no cargaba.
     * Con `quiet` no hay fondo ni animación: no hay nada que enseñar, solo
     * esperar.
     */
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center ${
        quiet ? 'bg-transparent' : 'bg-(--app-bg-1)'
      }`}
      role="status"
      aria-label={`Cargando ${APP_NAME}`}
      aria-live="polite"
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

      {slow && !quiet && (
        <div className="mt-6 flex flex-col items-center gap-2 text-center px-6">
          <p className="text-xs text-(--app-text)/55 max-w-xs leading-relaxed">
            Está tardando más de lo normal. Puede que la conexión no responda.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-lg bg-(--app-bg-3) text-(--app-text) text-xs font-semibold hover:bg-(--app-bg-4) transition-colors"
          >
            Reintentar
          </button>
        </div>
      )}
    </div>
  );
}
