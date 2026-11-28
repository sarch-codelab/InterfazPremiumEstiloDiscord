import { describe, expect, it } from 'vitest';
import { isAnimatedGif } from './profile';
// @ts-expect-error — el endpoint es JS de Vercel, sin tipos propios.
import { findGifUrl, firstGifFrame, pinimgGifCandidates, stripExif } from '../../../api/imagen.js';

/**
 * Un GIF pegado salía quieto. Eran dos cosas y las dos están aquí:
 *
 *  1. La recompresión del navegador pasaba el GIF por `<canvas>`, que solo
 *     pinta el fotograma actual: el resultado era una imagen fija.
 *  2. Todo se guardaba como `.webp` y el CDN servía `image/webp`, así que el
 *     navegador ni lo intentaba decodificar como GIF.
 *
 * Estas pruebas fijan la detección y el recorte del primer fotograma (lo único
 * que se hace cuando el GIF no cabe en el perfil).
 */

/** GIF mínimo de dos fotogramas, byte a byte. */
function twoFrameGif(): Uint8Array {
  return new Uint8Array([
    // Cabecera + LSD (sin tabla global)
    0x47,
    0x49,
    0x46,
    0x38,
    0x39,
    0x61, // GIF89a
    0x01,
    0x00,
    0x01,
    0x00, // 1x1
    0x00,
    0x00,
    0x00, // flags / bg / aspect
    // Fotograma 1: control gráfico + imagen
    0x21,
    0xf9,
    0x04,
    0x00,
    0x0a,
    0x00,
    0x00,
    0x00,
    0x2c,
    0x00,
    0x00,
    0x00,
    0x00,
    0x01,
    0x00,
    0x01,
    0x00,
    0x00,
    0x02,
    0x02,
    0x44,
    0x01,
    0x00,
    // Fotograma 2
    0x21,
    0xf9,
    0x04,
    0x00,
    0x0a,
    0x00,
    0x00,
    0x00,
    0x2c,
    0x00,
    0x00,
    0x00,
    0x00,
    0x01,
    0x00,
    0x01,
    0x00,
    0x00,
    0x02,
    0x02,
    0x44,
    0x01,
    0x00,
    0x3b,
  ]);
}

describe('GIF animado', () => {
  it('reconoce uno con dos fotogramas', () => {
    expect(isAnimatedGif(twoFrameGif())).toBe(true);
  });

  it('no confunde una imagen normal con un GIF', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0]);
    expect(isAnimatedGif(png)).toBe(false);
  });

  it('un GIF de un solo fotograma no es animado', () => {
    const gif = twoFrameGif();
    // Se corta tras el primer fotograma + terminador.
    const single = new Uint8Array([...gif.subarray(0, 23), 0x3b]);
    expect(isAnimatedGif(single)).toBe(false);
  });

  it('al reducirlo se queda el primer fotograma, no se corrompe', () => {
    const full = twoFrameGif();
    const reduced = firstGifFrame(Buffer.from(full));
    expect(reduced).not.toBeNull();
    expect(reduced.length).toBeLessThan(full.length);
    // Sigue siendo un GIF válido y termina donde debe.
    expect(reduced.subarray(0, 6).toString('latin1')).toBe('GIF89a');
    expect(reduced[reduced.length - 1]).toBe(0x3b);
    // Y ya no se detecta como animado: se quedó con uno.
    expect(isAnimatedGif(new Uint8Array(reduced))).toBe(false);
  });

  it('quita el EXIF de un JPEG sin romperlo', () => {
    const jpeg = Buffer.from([
      0xff,
      0xd8,
      0xff,
      0xe1,
      0x00,
      0x08,
      0x45,
      0x78,
      0x69,
      0x66,
      0x00,
      0x00, // APP1 EXIF
      0xff,
      0xda,
      0x00,
      0x02,
      0xaa,
      0xbb, // SOS + datos
    ]);
    const out = stripExif(jpeg);
    expect(out[0]).toBe(0xff);
    expect(out[1]).toBe(0xd8);
    // El bloque EXIF de 10 bytes ya no está.
    expect(out.length).toBeLessThan(jpeg.length);
    expect(out.includes(0xe1)).toBe(false);
  });
});

describe('encontrar el GIF que la página esconde', () => {
  it('prefiere el .gif que anuncia el JSON al og:image', () => {
    const html = `
      <meta property="og:image" content="https://i.pinimg.com/736x/71/5a/3d/abc.jpg">
      <script>{"contentUrl":"https://i.pinimg.com/originals/71/5a/3d/abc.gif"}</script>`;
    expect(findGifUrl(html, 'https://www.pinterest.com/pin/1/')).toBe(
      'https://i.pinimg.com/originals/71/5a/3d/abc.gif',
    );
  });

  it('ignora un .gif que no es de un CDN de imágenes', () => {
    const html = '<img src="https://www.pinterest.com/static/icons/hover.gif">';
    expect(findGifUrl(html, 'https://www.pinterest.com/')).toBeNull();
  });

  it('de una miniatura de Pinterest deduce el original .gif', () => {
    expect(pinimgGifCandidates('https://i.pinimg.com/736x/71/5a/3d/abc.jpg')).toEqual([
      'https://i.pinimg.com/originals/71/5a/3d/abc.gif',
      'https://i.pinimg.com/736x/71/5a/3d/abc.gif',
    ]);
  });

  it('no inventa candidatos para otros dominios', () => {
    expect(pinimgGifCandidates('https://cdn.ejemplo.com/736x/a/b.jpg')).toEqual([]);
    expect(pinimgGifCandidates('no es una url')).toEqual([]);
  });
});
