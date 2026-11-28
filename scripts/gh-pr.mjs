#!/usr/bin/env node
/**
 * Editar y gestionar pull requests sin depender de `gh` 2.23.
 *
 * ## Por qué existe
 *
 * La versión de `gh` instalada aquí (2.23.0, de 2023) pide `projectCards` en su
 * consulta GraphQL. GitHub retiró Projects clásico, la consulta devuelve
 * `errors` y `gh pr edit` termina con código 1 **sin cambiar nada**. El aviso
 * que imprime habla de "deprecation", como si fuera informativo, así que parece
 * que funcionó cuando no ha tocado nada.
 *
 * Además, `gh pr create --body "..."` interpreta los backticks del texto como
 * sustitución de comandos en bash, así que las descripciones con código salen
 * comidas. Este script lee el cuerpo de un archivo y va por la API REST, que no
 * tiene ninguno de los dos problemas.
 *
 * ## Uso
 *
 *   node scripts/gh-pr.mjs edit 20 --body-file pr.md
 *   node scripts/gh-pr.mjs edit 20 --title "Nuevo título"
 *   node scripts/gh-pr.mjs view 20
 *   node scripts/gh-pr.mjs create --title "..." --body-file pr.md --base main
 *   node scripts/gh-pr.mjs merge 20 --method squash
 *   node scripts/gh-pr.mjs comment 20 --body-file comentario.md
 *
 * `--body-file -` lee de la entrada estándar.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/* ------------------------------- utilidades ------------------------------- */

function die(message) {
  console.error(`✖ ${message}`);
  process.exit(1);
}

/** Repo `owner/name` del remoto `origin`, sin depender de `gh`. */
function repoSlug() {
  if (process.env.GH_REPO) return process.env.GH_REPO;
  let url;
  try {
    url = execFileSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8' }).trim();
  } catch {
    die('No hay remoto `origin`. Define GH_REPO=owner/repo.');
  }
  // git@github.com:owner/repo.git  |  https://github.com/owner/repo.git
  const match = url.match(/github\.com[:/]+([^/]+)\/(.+?)(?:\.git)?$/);
  if (!match) die(`No sé interpretar el remoto: ${url}`);
  return `${match[1]}/${match[2]}`;
}

/**
 * Token para la API.
 *
 * Se pide a `gh` (que ya está autenticado) en lugar de leer archivos de
 * credenciales a mano: si cambia el formato del almacén, esto sigue funcionando.
 */
function token() {
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN;
  try {
    return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim();
  } catch {
    die('Sin token. Ejecuta `gh auth login` o define GH_TOKEN.');
  }
}

/**
 * Petición a la API por `curl`.
 *
 * `fetch` de Node falla aquí (`TypeError: fetch failed`): en este entorno no
 * resuelve el almacén de CA del sistema. `curl` sí, y además viene en cualquier
 * imagen de Linux. El token viaja por un archivo temporal con permisos 600, no
 * en la línea de comandos, donde `ps` lo mostraría.
 */
async function api(method, path, body) {
  const args = [
    '-sS',
    '-X',
    method,
    '-H',
    `Authorization: Bearer ${token()}`,
    '-H',
    'Accept: application/vnd.github+json',
    '-H',
    'X-GitHub-Api-Version: 2022-11-28',
    '-H',
    'User-Agent: ryvak-gh-pr',
    '-w',
    '\n%{http_code}',
  ];

  let bodyFile = null;
  if (body) {
    bodyFile = mkdtempSync(join(tmpdir(), 'gh-pr-'));
    const file = join(bodyFile, 'body.json');
    writeFileSync(file, JSON.stringify(body), { mode: 0o600 });
    args.push('-H', 'Content-Type: application/json', '--data-binary', `@${file}`);
  }

  args.push(`https://api.github.com${path}`);

  let output;
  try {
    output = execFileSync('curl', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  } finally {
    if (bodyFile) rmSync(bodyFile, { recursive: true, force: true });
  }

  const split = output.lastIndexOf('\n');
  const status = Number(output.slice(split + 1).trim());
  const text = output.slice(0, split).trim();

  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }

  if (!Number.isFinite(status) || status < 200 || status >= 300) {
    die(`${method} ${path} → ${status} ${data?.message ?? text}`);
  }
  return data;
}

const REPO = () => repoSlug();

/* ---------------------------------- CLI ---------------------------------- */

function parse(argv) {
  const flags = {};
  const rest = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i += 1;
      }
    } else {
      rest.push(arg);
    }
  }
  return { flags, rest };
}

function bodyFrom(flags) {
  if (!flags['body-file']) return undefined;
  if (flags['body-file'] === true) die('--body-file necesita una ruta (o `-`).');
  if (flags['body-file'] === '-') return readFileSync(0, 'utf8');
  if (!existsSync(flags['body-file'])) die(`No existe el archivo: ${flags['body-file']}`);
  return readFileSync(flags['body-file'], 'utf8');
}

/** Avisa de lo que se va a enviar: así se ve si el cuerpo llegó vacío. */
function describe(payload) {
  for (const [key, value] of Object.entries(payload)) {
    if (typeof value === 'string') {
      const lines = value.split('\n').length;
      console.log(`  ${key}: ${value.length} caracteres, ${lines} líneas`);
    }
  }
}

/* -------------------------------- comandos -------------------------------- */

async function edit({ flags, rest }) {
  const number = rest[0];
  if (!number) die('Falta el número de PR.');

  const payload = {};
  if (flags.title) payload.title = String(flags.title);
  const body = bodyFrom(flags);
  if (body !== undefined) payload.body = body;
  if (flags.base) payload.base = String(flags.base);
  if (flags.state) payload.state = String(flags.state);

  if (Object.keys(payload).length === 0) die('No hay nada que cambiar (usa --title o --body-file).');

  console.log(`Editando PR #${number} en ${REPO()}:`);
  describe(payload);

  const pr = await api('PATCH', `/repos/${REPO()}/pulls/${number}`, payload);

  // Verificación: que la API diga lo mismo que se envió, no solo un 200.
  if (payload.body !== undefined && pr.body !== payload.body) {
    die('La API respondió 200 pero el cuerpo no es el enviado.');
  }
  if (payload.title !== undefined && pr.title !== payload.title) {
    die('La API respondió 200 pero el título no es el enviado.');
  }

  console.log(`✔ ${pr.state} — ${pr.html_url}`);
  return pr;
}

async function view({ rest }) {
  const number = rest[0];
  if (!number) die('Falta el número de PR.');
  const pr = await api('GET', `/repos/${REPO()}/pulls/${number}`);
  console.log(`#${pr.number} ${pr.title}`);
  console.log(`${pr.state} · ${pr.html_url}`);
  console.log(`\n${pr.body ?? '(sin descripción)'}`);
}

async function create({ flags }) {
  if (!flags.title) die('Falta --title.');
  const payload = {
    title: String(flags.title),
    head: String(flags.head ?? execFileSync('git', ['branch', '--show-current'], { encoding: 'utf8' }).trim()),
    base: String(flags.base ?? 'main'),
  };
  const body = bodyFrom(flags);
  if (body !== undefined) payload.body = body;
  if (flags.draft) payload.draft = true;

  console.log(`Creando PR ${payload.head} → ${payload.base}:`);
  describe(payload);

  const pr = await api('POST', `/repos/${REPO()}/pulls`, payload);
  console.log(`✔ ${pr.html_url}`);
  return pr;
}

async function merge({ flags, rest }) {
  const number = rest[0];
  if (!number) die('Falta el número de PR.');
  const method = String(flags.method ?? 'merge');
  if (!['merge', 'squash', 'rebase'].includes(method)) die('--method debe ser merge, squash o rebase.');

  const result = await api('PUT', `/repos/${REPO()}/pulls/${number}/merge`, {
    merge_method: method,
  });
  if (!result.merged) die(`No se pudo fusionar: ${result.message}`);
  console.log(`✔ fusionado (${method}) — ${result.sha}`);
}

async function comment({ flags, rest }) {
  const number = rest[0];
  if (!number) die('Falta el número de PR.');
  const body = bodyFrom(flags);
  if (!body) die('Falta --body-file.');

  const result = await api('POST', `/repos/${REPO()}/issues/${number}/comments`, { body });
  console.log(`✔ comentario en ${result.html_url}`);
}

async function list({ flags }) {
  const state = String(flags.state ?? 'open');
  const prs = await api('GET', `/repos/${REPO()}/pulls?state=${state}&per_page=30`);
  for (const pr of prs) {
    console.log(`#${pr.number} [${pr.state}] ${pr.title}`);
  }
}

/* -------------------------------- despacho -------------------------------- */

const argv = process.argv.slice(2);
const command = argv[0];
const parsed = parse(argv.slice(1));

const commands = { edit, view, create, merge, comment, list };
if (!command || command === '--help' || command === '-h') {
  console.log('Comandos: edit, view, create, merge, comment, list');
  console.log('Detalle en la cabecera de scripts/gh-pr.mjs');
  process.exit(command ? 0 : 1);
}
if (!commands[command]) die(`Comando desconocido: ${command}`);

await commands[command](parsed);
