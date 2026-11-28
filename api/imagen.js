/**
 * Proxy de imágenes para el banner por enlace.
 *
 * ## Por qué existe
 *
 * Al pegar el enlace de una página (Pinterest, Imgur, Tenor…) el navegador no
 * puede leer su HTML: CORS lo bloquea. Y aunque lo leyera, muchos sitios no
 * dan la imagen directa, solo una página con la imagen dentro. Este endpoint
 * corre en el servidor, no tiene CORS, y devuelve o bien la imagen ya lista o
 * bien la URL final a la que apunta un enlace de página.
 *
 * ## Qué devuelve
 *
 *  - `{ kind: 'image', url }` cuando el enlace ya es una imagen.
 *  - `{ kind: 'page', url, image }` cuando es una página con `og:image`.
 *  - `{ kind: 'error', error }` cuando no hay forma.
 *
 * No guarda nada ni sigue redirecciones a hosts privados: es un lector, no un
 * almacén, y el archivo se sube al bucket desde el navegador como siempre.
 */

const MAX_BYTES = 12 * 1024 * 1024;
const TIMEOUT_MS = 9000;
const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36';

/** Hosts a los que no se les pide nada: red privada y metadatos de nube. */
export function isPrivateHost(host) {
  const h = host.toLowerCase();
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.internal')) return true;
  if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) {
    return true;
  }
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  if (h === '0.0.0.0' || h === '[::1]') return true;
  return false;
}

/** Solo http(s) y nunca hacia la red interna: esto corre en el servidor. */
export function safeUrl(raw) {
  try {
    const url = new URL(raw);
    if (!/^https?:$/.test(url.protocol)) return null;
    if (isPrivateHost(url.hostname)) return null;
    return url;
  } catch {
    return null;
  }
}

/** Busca `og:image` / `twitter:image` en el HTML. */
export function findPreviewImage(html, base) {
  const patterns = [
    /<meta[^>]+property=["']og:image:secure_url["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+name=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i,
  ];
  for (const re of patterns) {
    const match = html.match(re);
    if (!match) continue;
    let found = match[1].replace(/&amp;/g, '&');
    if (found.startsWith('//')) found = `https:${found}`;
    try {
      return new URL(found, base).toString();
    } catch {
      continue;
    }
  }
  return null;
}

/**
 * Descarga la imagen y la devuelve tal cual (`?raw=1`).
 *
 * El navegador **no** puede bajar la imagen directamente de Pinterest o Imgur:
 * esos CDN no mandan `access-control-allow-origin`, así que un `fetch` desde la
 * app falla por CORS aunque el enlace sea correcto. Pasándola por aquí, el
 * navegador la pide al mismo origen y siempre funciona. De paso se evita el
 * «hotlink protection» de algunos sitios, que bloquea la descarga si no viene
 * de una página suya.
 */
async function streamImage(target, res) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(target, {
      redirect: 'follow',
      signal: abort.signal,
      headers: { 'user-agent': UA, accept: 'image/*' },
    });
    const type = (response.headers.get('content-type') || '').split(';')[0].trim();
    if (!response.ok || !type.startsWith('image/')) {
      res.status(502).json({ kind: 'error', error: 'Esa dirección no devuelve una imagen' });
      return;
    }
    const length = Number(response.headers.get('content-length') || 0);
    if (length && length > MAX_BYTES) {
      res.status(413).json({ kind: 'error', error: 'La imagen pesa demasiado (máximo 12 MB)' });
      return;
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length > MAX_BYTES) {
      res.status(413).json({ kind: 'error', error: 'La imagen pesa demasiado (máximo 12 MB)' });
      return;
    }
    res.setHeader('content-type', type);
    res.setHeader('cache-control', 'no-store');
    res.status(200).send(buffer);
  } catch {
    res.status(502).json({ kind: 'error', error: 'No se pudo descargar la imagen' });
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  const raw = typeof req.query?.url === 'string' ? req.query.url : '';
  const target = safeUrl(raw);
  if (!target) {
    res.status(400).json({ kind: 'error', error: 'Enlace no válido' });
    return;
  }

  // `raw=1`: devolver los bytes, no una descripción. Es lo que usa la app para
  // subir el banner al bucket sin chocar con CORS.
  if (req.query?.raw === '1') {
    await streamImage(target, res);
    return;
  }

  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(target, {
      redirect: 'follow',
      signal: abort.signal,
      headers: { 'user-agent': UA, accept: 'image/*,text/html;q=0.9,*/*;q=0.8' },
    });
    if (!response.ok) {
      res.status(200).json({ kind: 'error', error: `El sitio respondió ${response.status}` });
      return;
    }

    const type = (response.headers.get('content-type') || '').split(';')[0].trim();
    const finalUrl = response.url || target.toString();

    if (type.startsWith('image/')) {
      // Se comprueba el tamaño antes de descargarla entera: un GIF de 50 MB no
      // es un banner.
      const length = Number(response.headers.get('content-length') || 0);
      if (length && length > MAX_BYTES) {
        res.status(200).json({ kind: 'error', error: 'La imagen pesa demasiado (máximo 12 MB)' });
        return;
      }
      res.status(200).json({ kind: 'image', url: finalUrl, contentType: type });
      return;
    }

    if (type.startsWith('text/html') || type === '') {
      const html = (await response.text()).slice(0, 400_000);
      const image = findPreviewImage(html, finalUrl);
      if (image) {
        res.status(200).json({ kind: 'page', url: finalUrl, image });
      } else {
        res.status(200).json({
          kind: 'error',
          error: 'La página no publica una imagen para compartir. Prueba con el enlace directo.',
        });
      }
      return;
    }

    res.status(200).json({ kind: 'error', error: 'Ese enlace no es una imagen ni una página' });
  } catch (error) {
    const why = error.name === 'AbortError' ? 'El sitio tardó demasiado' : 'No se pudo leer el enlace';
    res.status(200).json({ kind: 'error', error: why });
  } finally {
    clearTimeout(timer);
  }
}
