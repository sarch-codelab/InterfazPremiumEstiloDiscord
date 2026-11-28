import { APP_NAME } from '../../lib/brand';
import markUrl from '../../../assets/brand/mark.png';
import { TRIANGLE_ORIGIN, WORDMARK_LETTERS, WORDMARK_TRIANGLE } from './wordmarkPaths';

/**
 * Marca RYVAK.
 *
 * El símbolo funciona solo, sin el nombre (requisito de identidad). El
 * wordmark se usa únicamente donde hay espacio y contexto: cabeceras y
 * pantallas de arranque, nunca en la barra de servidores.
 *
 * Las letras del logo son un trazado propio, no una tipografía: escribirlas
 * con Space Grotesk se parecía, pero no era el logo. Están vectorizadas en
 * `scripts/trace-logo.mjs` a partir del PNG del diseño y viven aquí como
 * path inline para que hereden el color del texto y no dependan de un
 * archivo extra.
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

/**
 * Wordmark completo: el trazo real del logo.
 *
 * Los paths vienen de `wordmarkPaths.ts`, generado desde el SVG trazado con
 * `npm run logo`. Antes estaban escritos a mano aquí y se quedó el trazado
 * viejo —el que pinta el marco entero—, así que en la app el logo salía como
 * un rectángulo sólido con RYVAK recortado. Ese fue el "blanco detrás".
 *
 * `currentColor` hace que las letras tomen el color del contenedor, así que
 * el mismo componente sirve en tema oscuro y claro.
 */
export function LogoWordmark({
  height = 26,
  className = '',
  title,
}: {
  height?: number;
  className?: string;
  /** Si se pasa, el logo es una imagen con nombre accesible. */
  title?: string;
}) {
  return (
    <svg
      viewBox="0 0 1200 164"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={`select-none ${className}`}
      style={{ height, width: 'auto', display: 'block' }}
    >
      <path fill="currentColor" fillRule="evenodd" d={WORDMARK_LETTERS} />
      <path
        fill="#A3F51E"
        fillRule="evenodd"
        transform={`translate(${TRIANGLE_ORIGIN.x} ${TRIANGLE_ORIGIN.y})`}
        d={WORDMARK_TRIANGLE}
      />
    </svg>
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
      {showName && <LogoWordmark height={Math.round(size * 0.78)} />}
    </span>
  );
}
