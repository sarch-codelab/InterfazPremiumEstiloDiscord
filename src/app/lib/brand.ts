/**
 * Identidad de marca en un solo sitio.
 *
 * Cambiar el nombre del producto debe ser editar este archivo, no buscar y
 * reemplazar en veinte componentes. El valor actual es un marcador de
 * posición: el nombre definitivo se decide con el dueño del producto.
 */

export const BRAND = {
  name: 'Nexo',
  /** Nombre completo para metadatos y PWA. */
  fullName: 'Nexo — chat para gamers',
  tagline: 'Comunidad, squad y torneos. Sin que te baje los FPS.',
  /** Color primario. */
  accent: '#7C5CFF',
  /** Color secundario para acentos de juego. */
  accentAlt: '#FF4655',
} as const;

export const APP_NAME = BRAND.name;
