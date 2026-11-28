import { describe, expect, it } from 'vitest';
// @ts-expect-error — el endpoint es JS de Vercel, sin tipos propios.
import { findPreviewImage, isPrivateHost, safeUrl } from '../../../api/imagen.js';

/**
 * El proxy del banner corre en el servidor, así que puede pedir URLs
 * arbitrarias: tiene que negarse a tocar la red interna y saber sacar la
 * imagen de un HTML real (es lo que hace que un pin de Pinterest funcione).
 */
describe('proxy de imágenes', () => {
  it('no deja pedir direcciones internas', () => {
    expect(isPrivateHost('localhost')).toBe(true);
    expect(isPrivateHost('127.0.0.1')).toBe(true);
    expect(isPrivateHost('10.0.0.5')).toBe(true);
    expect(isPrivateHost('192.168.1.10')).toBe(true);
    expect(isPrivateHost('169.254.169.254')).toBe(true); // metadatos de nube
    expect(isPrivateHost('172.20.0.1')).toBe(true);
    expect(isPrivateHost('cdn.pinterest.com')).toBe(false);
  });

  it('solo acepta http(s)', () => {
    expect(safeUrl('https://pin.it/1WFJhGyD4')).not.toBeNull();
    expect(safeUrl('file:///etc/passwd')).toBeNull();
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl('http://127.0.0.1:5432')).toBeNull();
    expect(safeUrl('no es una url')).toBeNull();
  });

  it('saca la imagen de una página que la anuncia con og:image', () => {
    const html = `
      <html><head>
        <meta property="og:image" content="https://i.pinimg.com/736x/aa/bb.jpg" />
        <meta name="twitter:image" content="https://ignorada.example/x.jpg" />
      </head></html>`;
    expect(findPreviewImage(html, 'https://www.pinterest.com/pin/1/')).toBe(
      'https://i.pinimg.com/736x/aa/bb.jpg',
    );
  });

  it('resuelve rutas relativas contra la página', () => {
    const html = '<meta property="og:image" content="/media/banner.png">';
    expect(findPreviewImage(html, 'https://ejemplo.com/pin/9')).toBe(
      'https://ejemplo.com/media/banner.png',
    );
  });

  it('sin og:image devuelve null en vez de inventarse una', () => {
    expect(findPreviewImage('<html><body>nada</body></html>', 'https://ejemplo.com')).toBeNull();
  });
});
