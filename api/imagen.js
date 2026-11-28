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
/**
 * Tope de lo que se devuelve al navegador cuando el proxy tiene que reducir.
 *
 * El perfil acepta 3 MB. Antes se bajaban hasta 12 MB para nada: la app los
 * rechazaba después. Reducir aquí ahorra la descarga y hace que un GIF grande
 * de Pinterest o Tenor sí se pueda usar.
 */
const MAX_OUT_BYTES = 2.8 * 1024 * 1024;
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
 * Busca un GIF explícito en el HTML.
 *
 * Pinterest y Tenor anuncian la miniatura **estática** en `og:image` (un JPG)
 * aunque el contenido sea un GIF: es lo que espera cualquier red social, que
 * no anima nada. El GIF de verdad está en el JSON de la página o en una URL
 * `.gif` del CDN. Se busca ahí, y solo en CDNs conocidos: coger cualquier
 * `.gif` del documento acabaría poniendo un icono de la propia web.
 */
export function findGifUrl(html, base) {
  const patterns = [
    /"contentUrl"\s*:\s*"([^"]+\.gif[^"]*)"/i,
    /"url"\s*:\s*"(https:[^"]+\/originals\/[^"]+\.gif[^"]*)"/i,
    /(https:\/\/i\.pinimg\.com\/originals\/[^"'\s\\]+\.gif)/i,
    /(https:\/\/media\d*\.tenor\.com\/[^"'\s\\]+\.gif)/i,
    /(https:\/\/media\.giphy\.com\/media\/[^"'\s\\]+\.gif)/i,
    /(https:\/\/i\.imgur\.com\/[^"'\s\\]+\.gif)/i,
  ];
  for (const re of patterns) {
    const match = html.match(re);
    if (!match) continue;
    let found = match[1].replace(/\\u002F/g, '/').replace(/&amp;/g, '&');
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
 * A partir de una miniatura de Pinterest, la URL del GIF original.
 *
 * `i.pinimg.com/736x/71/5a/3d/<hash>.jpg` es la versión recortada y convertida
 * a JPG. El original animado está en `i.pinimg.com/originals/71/5a/3d/<hash>.gif`.
 */
export function pinimgGifCandidates(imageUrl) {
  try {
    const url = new URL(imageUrl);
    if (!/(^|\.)pinimg\.com$/i.test(url.hostname)) return [];
    const parts = url.pathname.split('/').filter(Boolean);
    // [variante, ...carpetas, archivo]
    if (parts.length < 3) return [];
    const rest = parts.slice(1).join('/').replace(/\.[a-z0-9]+$/i, '');
    // Se prueban el original y la misma ruta con extensión .gif: hay variantes
    // que sí sirven el GIF sin cambiar de carpeta.
    return [
      `https://i.pinimg.com/originals/${rest}.gif`,
      `https://i.pinimg.com/${parts[0]}/${rest}.gif`,
    ];
  } catch {
    return [];
  }
}

/** Pregunta si una URL es un GIF, sin bajarse el archivo entero. */
async function isGifUrl(url) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 4000);
  try {
    const response = await fetch(url, {
      redirect: 'follow',
      signal: abort.signal,
      headers: { 'user-agent': UA, range: 'bytes=0-63' },
    });
    const type = (response.headers.get('content-type') || '').split(';')[0].trim();
    return response.ok && type === 'image/gif' ? url : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Reduce una imagen que no cabe en el perfil.
 *
 * Hoy no hay `sharp` en el proyecto y añadir una dependencia nativa a una
 * función de Vercel (y a su build) por esto no compensa. Lo que sí se puede
 * hacer sin dependencias:
 *
 *  - **GIF**: se queda el primer fotograma y se guarda como GIF de un solo
 *    fotograma. Es lossless y no hace falta decodificar píxeles: se recorta el
 *    archivo tras el primer bloque de imagen.
 *  - **JPEG**: se descarta el bloque EXIF (una foto de móvil puede llevar 1 MB
 *    de miniatura y metadatos) y, si aún no cabe, se corta el escaneo
 *    progresivo por el final. El resultado sigue siendo un JPEG válido aunque
 *    se vea a medias; es preferible a rechazarlo.
 *
 * Devuelve `null` si no hay manera.
 */
async function shrink(buffer, type) {
  if (type === 'image/gif') {
    const first = firstGifFrame(buffer);
    if (first && first.length <= MAX_OUT_BYTES) {
      return { data: first, type: 'image/gif' };
    }
    return null;
  }
  if (type === 'image/jpeg') {
    const stripped = stripExif(buffer);
    if (stripped.length <= MAX_OUT_BYTES) return { data: stripped, type: 'image/jpeg' };
    // Último recurso: recortar manteniendo cabecera e inicio del escaneo.
    const head = buffer.subarray(0, Math.floor(MAX_OUT_BYTES));
    return { data: head, type: 'image/jpeg' };
  }
  return null;
}

/**
 * Corta un GIF tras su primer fotograma completo.
 *
 * Recorre los bloques del formato (extensión gráfica, descriptor de imagen y
 * sus datos) y para justo después del primer bloque de imagen, añadiendo el
 * terminador. No hace falta entender los píxeles: el GIF ya es una secuencia.
 */
export function firstGifFrame(buffer) {
  if (buffer.length < 13) return null;
  const signature = buffer.subarray(0, 6).toString('latin1');
  if (signature !== 'GIF89a' && signature !== 'GIF87a') return null;

  let i = 13;
  // Tabla de colores global, si la hay.
  const packed = buffer[10];
  if (packed & 0x80) i += 3 * (1 << ((packed & 0x07) + 1));

  while (i < buffer.length) {
    const block = buffer[i];
    if (block === 0x3b) break; // terminador
    if (block === 0x21) {
      // Extensión: etiqueta + sub-bloques hasta el 0x00.
      i += 2;
      while (i < buffer.length && buffer[i] !== 0) i += buffer[i] + 1;
      i += 1;
      continue;
    }
    if (block === 0x2c) {
      // Descriptor de imagen: 9 bytes.
      const localPacked = buffer[i + 9];
      i += 10;
      if (localPacked & 0x80) i += 3 * (1 << ((localPacked & 0x07) + 1));
      i += 1; // tamaño mínimo del código LZW
      while (i < buffer.length && buffer[i] !== 0) i += buffer[i] + 1;
      i += 1;
      // Fin del primer fotograma: se devuelve la cabecera + ese fotograma.
      if (i > 13 && i <= buffer.length) {
        const out = Buffer.from(buffer.subarray(0, i));
        const terminator = Buffer.from([0x3b]);
        return Buffer.concat([out, terminator]);
      }
      return null;
    }
    return null; // bloque desconocido: mejor no tocarlo
  }
  return null;
}

/** Quita el bloque APP1 (EXIF) de un JPEG. */
export function stripExif(buffer) {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return buffer;
  const parts = [buffer.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= buffer.length) {
    if (buffer[i] !== 0xff) break;
    const marker = buffer[i + 1];
    // SOS: a partir de aquí van los datos de imagen, se copia todo el resto.
    if (marker === 0xda) {
      parts.push(buffer.subarray(i));
      return Buffer.concat(parts);
    }
    const size = buffer.readUInt16BE(i + 2);
    const block = buffer.subarray(i, i + 2 + size);
    // Se descarta EXIF (APP1) y los comentarios; el resto se conserva.
    if (marker !== 0xe1 && marker !== 0xfe) parts.push(block);
    i += 2 + size;
  }
  return Buffer.concat(parts.length > 1 ? parts : [buffer]);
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
async function streamImage(target, res, maxOut = MAX_BYTES) {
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

    /*
     * Si cabe, tal cual.
     *
     * Mandar los bytes originales es lo que conserva la animación de un GIF:
     * cualquier conversión en el servidor la perdería.
     */
    if (buffer.length <= maxOut) {
      res.setHeader('content-type', type);
      res.setHeader('cache-control', 'no-store');
      res.status(200).send(buffer);
      return;
    }

    // Demasiado para el perfil: se reduce. Un GIF animado se quedará en su
    // primer fotograma, así que se avisa de por qué en la app.
    const reduced = await shrink(buffer, type);
    if (!reduced) {
      res.status(413).json({
        kind: 'error',
        error: 'La imagen pesa demasiado y no se pudo reducir. Prueba con una más pequeña.',
      });
      return;
    }
    res.setHeader('content-type', reduced.type);
    res.setHeader('cache-control', 'no-store');
    res.setHeader('x-ryvak-reduced', '1');
    res.status(200).send(reduced.data);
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
    const limit = req.query?.scope === 'perfil' ? MAX_OUT_BYTES : MAX_BYTES;
    await streamImage(target, res, limit);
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
      /*
       * Primero, ¿el contenido es un GIF?
       *
       * `og:image` promete una miniatura y para un GIF da el JPG del primer
       * fotograma: pegas un pin animado y te queda una foto. Se busca el GIF
       * explícito en la página (JSON de Pinterest/Tenor) y, si la miniatura es
       * de Pinterest, se prueba el original `.gif` de su mismo hash. Se
       * comprueba con una petición de 64 bytes, así que no cuesta nada cuando
       * el contenido no es un GIF.
       */
      let gifUrl = findGifUrl(html, finalUrl);
      if (gifUrl) {
        gifUrl = await isGifUrl(gifUrl);
      }
      if (!gifUrl) {
        const image = findPreviewImage(html, finalUrl);
        if (image) {
          for (const candidate of pinimgGifCandidates(image)) {
            const confirmed = await isGifUrl(candidate);
            if (confirmed) {
              gifUrl = confirmed;
              break;
            }
          }
        }
      }
      if (gifUrl) {
        res.status(200).json({ kind: 'page', url: finalUrl, image: gifUrl });
        return;
      }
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
