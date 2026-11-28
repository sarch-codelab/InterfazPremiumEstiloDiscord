import { APP_NAME } from '../../lib/brand';
import markUrl from '../../../assets/brand/mark.png';
import wordmarkUrl from '../../../assets/brand/wordmark.png';

/**
 * Marca RYVAK.
 *
 * El símbolo funciona solo, sin el nombre (requisito de identidad). El
 * wordmark se usa únicamente donde hay espacio y contexto: cabeceras y
 * pantallas de arranque, nunca en la barra de servidores.
 */

interface LogoProps {
  /** Tamaño del símbolo en px. */
  size?: number;
  className?: string;
  /** Texto alternativo; por defecto el nombre del producto. */
  alt?: string;
}

/** Solo el símbolo. Es el bloque de construcción de todo lo demás. */
export function LogoMark({ size = 32, className = '', alt }: LogoProps) {
  return (
    <img
      src={markUrl}
      width={size}
      height={size}
      alt={alt ?? APP_NAME}
      draggable={false}
      className={`object-contain select-none ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

/** Símbolo + nombre, alineados por la línea base. */
export function LogoLockup({
  size = 28,
  className = '',
  showName = true,
}: {
  size?: number;
  className?: string;
  showName?: boolean;
}) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark size={size} alt="" />
      {showName && (
        <span
          className="font-bold tracking-tight text-(--app-text)"
          style={{
            fontFamily: "'Space Grotesk', system-ui, sans-serif",
            fontSize: size * 0.62,
            letterSpacing: '-0.03em',
          }}
        >
          {APP_NAME}
        </span>
      )}
    </span>
  );
}

/**
 * Wordmark completo (el logo dibujado). Solo para pantallas grandes:
 * a tamaños pequeños el texto por debajo de 22 px no se lee.
 */
export function LogoWordmark({ height = 26, className = '' }: { height?: number; className?: string }) {
  return (
    <img
      src={wordmarkUrl}
      alt={APP_NAME}
      draggable={false}
      className={`object-contain select-none ${className}`}
      style={{ height }}
    />
  );
}
