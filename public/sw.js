/**
 * Service worker de RYVAK.
 *
 * Dos responsabilidades:
 *
 *  1. **Caché** de la app para que abra sin red (lo de antes).
 *  2. **Notificaciones push**: despertar el móvil con la app cerrada. Es lo
 *     que convierte la PWA en algo que avisa de verdad.
 *
 * Regla que no se rompe: el push **nunca** muestra datos de otro espacio. El
 * texto llega del servidor, pero si el payload viene vacío o roto se muestra
 * un aviso genérico en vez de una notificación en blanco.
 */

/** Cambiar este número borra la caché anterior al activarse. */
const CACHE = 'ryvak-v3';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.location.origin)) return;

  // Las llamadas a Supabase y el audio no se cachean: datos viejos en un chat
  // son peores que un error visible.
  if (request.url.includes('/storage/v1/') || request.url.includes('/audio/')) return;

  /*
   * Navegación: red primero SIEMPRE y sin guardar el HTML.
   *
   * Antes se cacheaba también el documento, así que tras publicar se seguía
   * abriendo la versión anterior y no había forma de distinguir «no se
   * publicó» de «estás viendo la copia vieja». Los assets llevan hash en el
   * nombre, así que cachearlos sí es seguro; el HTML no.
   */
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match(request).then((cached) => cached ?? caches.match('/app/')))
    );
    return;
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(request, copy));
        return response;
      })
      .catch(() => caches.match(request))
  );
});

/* ------------------------------- push ------------------------------- */

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }

  const title = data.title || 'RYVAK';
  const body = data.body || 'Tienes un mensaje nuevo';
  const url = data.url || '#/';

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/brand/mark-192.png',
      badge: '/brand/mark-192.png',
      // `tag` agrupa: dos mensajes del mismo canal comparten notificación en
      // vez de apilar diez. `renotify` hace que la nueva vuelva a vibrar.
      tag: data.tag || 'ryvak',
      renotify: true,
      data: { url },
      vibrate: [40, 40, 40],
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = event.notification.data?.url || '#/';

  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      // Si ya hay una pestaña abierta, se reutiliza en vez de abrir otra.
      for (const client of all) {
        if ('focus' in client) {
          await client.focus();
          if ('navigate' in client) await client.navigate(target);
          return;
        }
      }
      await self.clients.openWindow(target);
    })()
  );
});
