import { useEffect, useState } from 'react';

/**
 * Router minimalista basado en hash.
 *
 * Rutas:
 *   #/                        -> Inicio (lista de DMs)
 *   #/dm/:conversationId      -> Conversación DM
 *   #/c/:serverId/:channelId  -> Canal de texto
 *   #/c/:serverId             -> Primer canal del servidor
 *   #/lfg                     -> Buscar grupo
 *   #/torneos                 -> Torneos
 *   #/perfil                  -> Perfil de jugador
 *   #/seguridad               -> Centro de seguridad
 *   #/rendimiento             -> Panel de rendimiento
 *   #/auth                    -> Entrar o crear cuenta
 *
 * Se usa hash y no History API porque así funciona también con
 * `file://` (el preview.html autónomo) sin necesidad de servidor.
 */

export type SectionName = 'lfg' | 'tournaments' | 'profile' | 'safety' | 'perf';

export type Route =
  | { name: 'auth' }
  | { name: 'home' }
  | { name: 'dm'; conversationId: string }
  | { name: 'channel'; serverId: string; channelId?: string }
  | { name: 'join'; code: string }
  | { name: 'section'; section: SectionName }
  | { name: 'notFound'; path: string };

const SECTION_HASHES: Record<SectionName, string> = {
  lfg: '#/lfg',
  tournaments: '#/torneos',
  profile: '#/perfil',
  safety: '#/seguridad',
  perf: '#/rendimiento',
};

export function parseHash(hash: string): Route {
  const path = hash.replace(/^#/, '') || '/';
  const parts = path.split('/').filter(Boolean);

  if (parts.length === 0) return { name: 'home' };

  if (parts[0] === 'auth') return { name: 'auth' };

  // Invitación: `#/join/ABC123`. El código va en la URL para poder pegarla en
  // cualquier sitio; la app lo canjea cuando hay sesión.
  if ((parts[0] === 'join' || parts[0] === 'unirse') && parts[1]) {
    return { name: 'join', code: decodeURIComponent(parts[1]).toUpperCase() };
  }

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

  const sectionEntry = (Object.entries(SECTION_HASHES) as [SectionName, string][]).find(
    ([, value]) => value === `#/${parts[0]}`,
  );
  if (sectionEntry) return { name: 'section', section: sectionEntry[0] };

  // Compatibilidad: acepta rutas en español sin acento y en inglés.
  const aliases: Record<string, SectionName> = {
    lfg: 'lfg',
    buscar: 'lfg',
    torneos: 'tournaments',
    tournaments: 'tournaments',
    perfil: 'profile',
    profile: 'profile',
    seguridad: 'safety',
    safety: 'safety',
    rendimiento: 'perf',
    performance: 'perf',
  };
  const alias = aliases[parts[0]];
  if (alias) return { name: 'section', section: alias };

  return { name: 'notFound', path };
}

export function routeToHash(route: Route): string {
  switch (route.name) {
    case 'auth':
      return '#/auth';
    case 'home':
      return '#/';
    case 'dm':
      return `#/dm/${encodeURIComponent(route.conversationId)}`;
    case 'channel':
      return route.channelId
        ? `#/c/${encodeURIComponent(route.serverId)}/${encodeURIComponent(route.channelId)}`
        : `#/c/${encodeURIComponent(route.serverId)}`;
    case 'section':
      return SECTION_HASHES[route.section];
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

/** Nombre de la sección para la barra lateral, o null. */
export function routeSection(route: Route): SectionName | null {
  return route.name === 'section' ? route.section : null;
}
