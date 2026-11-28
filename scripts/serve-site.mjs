/**
 * Servidor de previsualización del sitio completo.
 *
 * Sirve dist/ tal cual queda tras el build: landing en la raíz y app en /app/.
 * Es el escenario real de producción, así que si algo se rompe aquí se rompe
 * igual en el dominio final.
 *
 * Uso: npm run serve   ->  http://localhost:4173
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..', 'dist');
const PORT = Number(process.env.PORT ?? 4173);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

async function exists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
    let pathname = decodeURIComponent(url.pathname);

    /*
     * `/api/imagen` es una función de Vercel, no un archivo de `dist/`. En
     * producción la ejecuta la plataforma; aquí se engancha a mano para poder
     * probar el banner por enlace con este servidor, que es el que se parece a
     * producción.
     */
    if (pathname === '/api/imagen') {
      const mod = await import('../api/imagen.js');
      const query = Object.fromEntries(url.searchParams.entries());
      const shim = {
        statusCode: 200,
        status(code) {
          this.statusCode = code;
          return this;
        },
        setHeader(key, value) {
          res.setHeader(key, value);
        },
        json(body) {
          res.writeHead(this.statusCode, { 'content-type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify(body));
        },
        send(body) {
          res.writeHead(this.statusCode);
          res.end(body);
        },
      };
      await mod.default({ query }, shim);
      return;
    }

    // Evita salir de dist/
    const safe = normalize(pathname).replace(/^(\.\.[/\\])+/, '');
    let filePath = join(root, safe);

    // Directorio -> index.html
    if (pathname.endsWith('/')) {
      filePath = join(filePath, 'index.html');
    } else if (!(await exists(filePath))) {
      // Ruta sin extensión: prueba con barra (app) y con .html
      if (await exists(join(root, safe, 'index.html'))) {
        filePath = join(root, safe, 'index.html');
      } else if (await exists(`${join(root, safe)}.html`)) {
        filePath = `${join(root, safe)}.html`;
      }
    }

    if (!(await exists(filePath))) {
      res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
      res.end('<h1>404</h1><p>No encontrado. <a href="/">Volver</a></p>');
      return;
    }

    const ext = extname(filePath).toLowerCase();
    const body = await readFile(filePath);
    res.writeHead(200, {
      'content-type': MIME[ext] ?? 'application/octet-stream',
      // El HTML no se cachea para ver cambios; los assets sí (tienen hash).
      'cache-control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
    });
    res.end(body);
  } catch (error) {
    res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(`Error: ${error.message}`);
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`  RYVAK · landing  http://localhost:${PORT}/`);
  console.log(`  RYVAK · app      http://localhost:${PORT}/app/`);
});
