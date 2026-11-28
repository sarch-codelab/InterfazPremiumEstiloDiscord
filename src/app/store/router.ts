import { useEffect, useState } from 'react';

/**
 * Router minimalista basado en hash.
 *
 * Rutas:
 *   #/                        -> Inicio (lista de DMs)
 *   #/dm/:conversationId      -> Conversación DM
 *   #/c/:serverId/:channelId  -> Canal de texto
 *   #/c/:serverId             -> Primer canal del servidor
 *
 * Se usa hash y no History API porque así funciona también con
 * `file://` (el preview.html autónomo) sin necesidad de servidor.
 */

export type Route =
  | { name: 'home' }
  | { name: 'dm'; conversationId: string }
  | { name: 'channel'; serverId: string; channelId?: string }
  | { name: 'notFound'; path: string };

export function parseHash(hash: string): Route {
  const path = hash.replace(/^#/, '') || '/';
  const parts = path.split('/').filter(Boolean);

  if (parts.length === 0) return { name: 'home' };

  if (parts[0] === 'dm' && parts[1]) {
    return { name: 'dm', conversationId: decodeURIComponent(parts[1]) };
  }

  if (parts[0] === 'c' && parts[1]) {
    return {
      name: 'channel',
      serverId: decodeURIComponent(parts[1]),
      channelId: parts[2] ? decodeURIComponent(parts[2]) : undefined,
    };
  }

  return { name: 'notFound', path };
}

export function routeToHash(route: Route): string {
  switch (route.name) {
    case 'home':
      return '#/';
    case 'dm':
      return `#/dm/${encodeURIComponent(route.conversationId)}`;
    case 'channel':
      return route.channelId
        ? `#/c/${encodeURIComponent(route.serverId)}/${encodeURIComponent(route.channelId)}`
        : `#/c/${encodeURIComponent(route.serverId)}`;
    default:
      return '#/';
  }
}

export function navigate(route: Route): void {
  const next = routeToHash(route);
  if (window.location.hash !== next) window.location.hash = next;
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));

  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return route;
}
