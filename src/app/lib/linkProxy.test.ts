import { afterEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error — el endpoint es JS de Vercel, sin tipos propios.
import handler from '../../../api/imagen.js';

/**
 * El proxy del banner, de punta a punta.
 *
 * Lo que hay que fijar:
 *  - un enlace que ya ES una imagen devuelve esa URL,
 *  - un enlace de página devuelve la imagen que anuncia (`og:image`),
 *  - `?raw=1` devuelve los bytes (es lo que evita el bloqueo por CORS),
 *  - nunca se le piden datos a la red interna,
 *  - un sitio que tarda o falla da un error legible, no una excepción.
 *
 * `fetch` se simula: aquí no hay red y lo que se prueba es el criterio.
 */

function response(
  body: string | Uint8Array,
  init: { type?: string; url?: string; status?: number } = {},
) {
  return {
    ok: (init.status ?? 200) < 400,
    status: init.status ?? 200,
    url: init.url ?? '',
    headers: {
      get: (key: string) => {
        if (key === 'content-type') return init.type ?? null;
        if (key === 'content-length')
          return String(typeof body === 'string' ? body.length : body.byteLength);
        return null;
      },
    },
    text: async () => (typeof body === 'string' ? body : new TextDecoder().decode(body)),
    arrayBuffer: async () =>
      typeof body === 'string'
        ? new TextEncoder().encode(body).buffer
        : body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength),
  };
}

function makeRes() {
  const res = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: undefined as unknown,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    setHeader(key: string, value: string) {
      res.headers[key] = value;
    },
    json(body: unknown) {
      res.body = body;
    },
    send(body: unknown) {
      res.body = body;
    },
  };
  return res;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('proxy del banner', () => {
  it('un enlace que ya es imagen devuelve la imagen', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => response('x', { type: 'image/gif', url: 'https://media.tenor.com/a.gif' })),
    );
    const res = makeRes();
    await handler({ query: { url: 'https://media.tenor.com/a.gif' } }, res);
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({
      kind: 'image',
      url: 'https://media.tenor.com/a.gif',
      contentType: 'image/gif',
    });
  });

  it('un pin de Pinterest se resuelve por su og:image', async () => {
    const html =
      '<html><head><meta property="og:image" content="https://i.pinimg.com/736x/aa.jpg"></head></html>';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        response(html, { type: 'text/html', url: 'https://www.pinterest.com/pin/1/' }),
      ),
    );
    const res = makeRes();
    await handler({ query: { url: 'https://pin.it/1WFJhGyD4' } }, res);
    expect(res.body).toEqual({
      kind: 'page',
      url: 'https://www.pinterest.com/pin/1/',
      image: 'https://i.pinimg.com/736x/aa.jpg',
    });
  });

  it('con raw=1 devuelve los bytes y su tipo, para saltarse el CORS', async () => {
    const bytes = new Uint8Array([137, 80, 78, 71]);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => response(bytes, { type: 'image/png' })),
    );
    const res = makeRes();
    await handler({ query: { url: 'https://i.pinimg.com/x.png', raw: '1' } }, res);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('image/png');
    expect(res.body).toBeInstanceOf(Buffer);
  });

  it('no descarga de la red interna', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const res = makeRes();
    await handler({ query: { url: 'http://169.254.169.254/latest/meta-data/', raw: '1' } }, res);
    expect(res.statusCode).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('una página sin imagen lo dice, no inventa una', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => response('<html>nada</html>', { type: 'text/html' })),
    );
    const res = makeRes();
    await handler({ query: { url: 'https://ejemplo.com/pagina' } }, res);
    expect((res.body as { kind: string }).kind).toBe('error');
    expect((res.body as { error: string }).error).toMatch(/no publica una imagen/i);
  });

  it('si el sitio falla, se devuelve un error legible', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => response('nope', { status: 500 })),
    );
    const res = makeRes();
    await handler({ query: { url: 'https://ejemplo.com/x' } }, res);
    expect((res.body as { error: string }).error).toMatch(/500/);
  });
});
