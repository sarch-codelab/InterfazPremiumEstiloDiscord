/**
 * Prueba de humo: monta el bundle real de dist/ dentro de un DOM (jsdom)
 * y verifica que React renderiza la interfaz sin lanzar errores.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { JSDOM } from 'jsdom';

const root = resolve(import.meta.dirname, '..');
const assets = join(root, 'dist', 'assets');
const js = readFileSync(
  join(assets, readdirSync(assets).find((f) => f.endsWith('.js'))),
  'utf8',
);

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  runScripts: 'outside-only',
  pretendToBeVisual: true,
  url: 'https://example.test/',
});

// APIs mínimas que usa la interfaz dentro de jsdom
dom.window.matchMedia ||= () => ({
  matches: false,
  media: '',
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent: () => false,
});
dom.window.ResizeObserver ||= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const { window } = dom;
window.eval(js); // ejecuta el bundle: monta React en #root

// Da un tick para que React complete el render inicial
await new Promise((r) => setTimeout(r, 250));

const rootEl = window.document.getElementById('root');
const html = rootEl.innerHTML;
const text = rootEl.textContent.replace(/\s+/g, ' ').trim();

const nodes = rootEl.querySelectorAll('*').length;
console.log(`nodos renderizados: ${nodes}`);
console.log(`texto (${text.length} chars): ${text.slice(0, 220)}…`);

if (nodes < 20 || html.length < 500) {
  console.error('✗ La interfaz parece vacía: React no montó o falló el render');
  process.exit(1);
}
console.log('✓ React montó la interfaz correctamente');
