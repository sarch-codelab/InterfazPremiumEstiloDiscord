/**
 * Identidad de marca RYVAK.
 *
 * Un solo sitio para el nombre, los colores y el lema. Cambiar algo aquí
 * cambia el producto entero: no hay que buscar en veinte componentes.
 *
 * **Built for players.** — el lema no describe la app, describe a quien la usa.
 */

export const BRAND = {
  name: 'RYVAK',
  fullName: 'RYVAK — Built for players.',
  tagline: 'Built for players.',
  /** Elevator pitch corto para metadatos y onboarding. */
  promise: 'Comunidad, squad y torneos. Sin que te baje los FPS.',

  /** Violeta eléctrico: identidad. */
  accent: '#7C3AED',
  /** Verde ácido: acento distintivo, solo para momentos puntuales. */
  acid: '#A3F51E',
  /** Escala de violeta. */
  violet: {
    50: '#F2EBFF',
    300: '#B794FF',
    400: '#9D6BFF',
    500: '#7C3AED',
    600: '#6B2ED6',
    700: '#561FB0',
  },
  /** Negro carbón, no negro puro: el puro cansa la vista y aplana el relieve. */
  carbon: {
    900: '#0A0A0B',
    800: '#121214',
    700: '#1A1A1D',
    600: '#242428',
    500: '#33333A',
  },
} as const;

export const APP_NAME = BRAND.name;

/**
 * Tipografía geométrica y contundente.
 *
 * Space Grotesk para titulares (geometría con carácter), Inter para texto
 * corrido (legibilidad a 14 px). Ambas van con fallback de sistema para que
 * no haya salto de layout si falla la carga.
 */
export const FONTS = {
  display: "'Space Grotesk', 'Inter', system-ui, sans-serif",
  body: "'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif",
  mono: "'JetBrains Mono', ui-monospace, 'SF Mono', Menlo, monospace",
} as const;
