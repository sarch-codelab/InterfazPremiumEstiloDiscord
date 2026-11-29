import {
  createChannelRemote,
  createSpaceWithChannels,
  fetchChannels,
  fetchReactions,
  fetchMessages,
  fetchSpaces,
  sendRemoteMessage,
  currentSession,
  type RemoteMessage,
  type RemoteUser,
} from './backend';
import { isBackendConfigured } from './supabaseClient';
import { fetchPeers, fetchProfile, resolveImageUrl } from './profile';
import {
  getState,
  hasBackendSession,
  mergeRemote,
  setProfileFromAccount,
  setRemoteUserId,
} from '../store/store';
import type { Server } from '../types';

/**
 * Puente entre el estado en memoria y Supabase.
 *
 * Regla que se rompió antes y no se puede volver a romper: **si hay sesión,
 * lo que ves viene de la base de datos**. El almacenamiento local queda solo
 * como caché de arranque para que la primera pintura no parpadee; nunca como
 * destino final de lo que se escribe.
 *
 * Todo aquí es tolerante a fallos: si Supabase no responde, la app sigue
 * funcionando en local y lo dice, en lugar de fingir que guardó.
 */

export type SyncState = 'off' | 'syncing' | 'ready' | 'error';

let state: SyncState = 'off';
let detail: string | null = null;
const listeners = new Set<() => void>();

function set(next: SyncState, why: string | null = null) {
  state = next;
  detail = why;
  listeners.forEach((l) => l());
}

export function getSyncState(): { state: SyncState; detail: string | null } {
  return { state, detail };
}

export function subscribeSync(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** El espacio al que pertenecen los canales de la app. */
function primarySpace(servers: Server[]): Server | undefined {
  return servers[0];
}

/**
 * Trae espacios, canales y mensajes, y los vuelca en el estado.
 *
 * Se llama al arrancar con sesión y después de cada escritura. El identificador
 * de canal se conserva tal cual (`c-anal-general`), así que el mapa de mensajes
 * ya está indexado por la misma clave que usa la UI.
 */
/**
 * La cuenta con la que se está ahora mismo, o `null`.
 *
 * Existe para que la interfaz no tenga que importar `currentSession` desde el
 * backend solo para saber su propio id: hay una única fuente de verdad sobre
 * quién eres y vive aquí.
 */
let cachedAccount: RemoteUser | null = null;

export function getAccount(): RemoteUser | null {
  return cachedAccount;
}

export function rememberAccount(user: RemoteUser | null): void {
  cachedAccount = user;
}

export async function pullAll(): Promise<boolean> {
  if (!isBackendConfigured() || !hasBackendSession()) {
    set('off');
    return false;
  }

  set('syncing');
  try {
    const session = await currentSession();
    cachedAccount = session;

    // El perfil sale de `nx_profiles`, que es donde el usuario guarda su foto,
    // su banner y su nombre. Antes se ponía `avatar: session.avatarUrl`, que
    // pisa lo que hubiera guardado: subías una foto, recargabas y volvía la
    // de la cuenta. Los datos de la sesión quedan solo como relleno inicial.
    if (session) {
      // Antes de tocar el perfil: es lo que hace que tus mensajes guarden tu
      // uuid como autor en vez de 'me'.
      setRemoteUserId(session.id);
      const remote = await fetchProfile(session.id);
      // Con perfil remoto manda lo guardado; si esa fila no existe todavía, se
      // usa la foto de la cuenta tal cual viene (ya es una URL completa).
      const [avatar, banner] = remote.ok
        ? await Promise.all([
            resolveImageUrl(remote.data.avatarUrl),
            resolveImageUrl(remote.data.bannerUrl),
          ])
        : [session.avatarUrl, null];

      setProfileFromAccount({
        displayName:
          remote.ok && remote.data.displayName ? remote.data.displayName : session.displayName,
        handle: remote.ok && remote.data.handle ? remote.data.handle : session.handle,
        avatar,
        banner,
      });

      // Sin esto, tu foto salía en tu tarjeta y con iniciales en el chat, los
      // miembros y las menciones. Es tolerante a fallos: si la función no está
      // desplegada todavía, se sigue con las iniciales.
      const peers = await fetchPeers();
      if (peers.ok) {
        const peerMap = Object.fromEntries(
          Object.entries(peers.data).map(([id, peer]) => [
            id,
            {
              name: peer.name,
              handle: peer.handle,
              image: peer.image,
              accent: peer.accent ?? undefined,
            },
          ]),
        );
        mergeRemote({ peers: peerMap });
      }
    }
    const spacesResult = await fetchSpaces();

    if (!spacesResult.ok) {
      /*
       * Si no se pudo preguntar, no se enseña nada.
       *
       * Dejar el estado anterior aquí es lo que produjo la pantalla del
       * pantallazo: el navegador guardaba el espacio de un ensayo anterior y,
       * al fallar la consulta, seguía en el menú —con sus canales y su chat—
       * como si siguieras dentro. Mejor decir «no se pudo cargar» que fingir
       * que estás en un espacio que no es tuyo.
       */
      mergeRemote({ servers: [], ownerId: cachedAccount?.id ?? null });
      set('error', spacesResult.error);
      return false;
    }

    // Espacios remotos -> servidores de la UI. Si la cuenta todavía no tiene
    // ninguno, se crea el suyo de verdad: un estado sembrado solo en el
    // navegador es lo que hacía que la base quedara vacía para siempre.
    let remoteSpaces = spacesResult.data;
    if (remoteSpaces.length === 0 && session) {
      // Se reintenta una vez: el fallo típico era de red o de una política
      // recién aplicada, no algo que vaya a fallar siempre.
      let created = await createSpaceWithChannels({
        name: 'Mi espacio',
        icon: 'M',
        accent: '#7C3AED',
      });
      if (!created.ok)
        created = await createSpaceWithChannels({
          name: 'Mi espacio',
          icon: 'M',
          accent: '#7C3AED',
        });
      if (created.ok) {
        remoteSpaces = [created.data.space];
      } else {
        /*
         * Se vacía la lista ANTES de salir.
         *
         * Antes esto se descartaba sin más y la interfaz decía "tu cuenta está
         * vacía" para siempre, sin explicar que la creación había fallado. Y
         * lo peor: al salir por aquí sin tocar el estado, seguía en pantalla el
         * espacio que hubiera guardado el navegador, que es de otra sesión.
         */
        mergeRemote({ servers: [], ownerId: session.id });
        set('error', `No se pudo crear tu espacio: ${created.error}`);
        return false;
      }
    }
    /*
     * Los espacios que llegan de la base **son** tus espacios.
     *
     * `mergeRemote` cambia la lista entera por la remota, que es lo correcto:
     * antes, si la base no devolvía nada, la interfaz seguía enseñando espacios
     * guardados de una sesión anterior. Eso producía lo peor posible: un
     * espacio en el menú en el que no eres miembro, con nombre y canales
     * visibles y un chat en el que no puedes escribir.
     *
     * Si la lista viene vacía y hay sesión, arriba se crea «Mi espacio». Si no
     * hay sesión, ni se llega aquí.
     */
    if (remoteSpaces.length > 0) {
      mergeRemote({ servers: remoteSpaces, ownerId: session?.id ?? null });
    } else {
      /*
       * Con sesión y sin ningún espacio, la lista tiene que quedar VACÍA.
       *
       * Faltaba el INSERT en `nx_spaces`, así que una cuenta nueva (la de
       * Discord) no podía crear el suyo y aquí no había nada que hacer. La
       * pantalla seguía enseñando el último espacio guardado en el navegador
       * —`ryvak-state`—, que podía ser el de otra persona: canales reales,
       * nombre real y un chat donde no se puede escribir. Eso es exactamente
       * lo que se veía. Ahora, sin espacios en la base, la interfaz vuelve a
       * su estado de ejemplo en vez de fingir que estás dentro.
       */
      mergeRemote({ servers: [], ownerId: session?.id ?? null });
    }

    // Canales reales de cada espacio: sus ids son los que indexan los
    // mensajes, así que sin esto se estaría consultando con ids inventados.
    for (const space of remoteSpaces) {
      const channels = await fetchChannels(space.id);
      if (!channels.ok) {
        set('error', `No se pudieron leer los canales: ${channels.error}`);
        return false;
      }
      if (channels.data.length === 0) {
        // Espacio huérfano (creado a medias): se le pone #general para que
        // haya donde escribir en vez de dejar una pantalla en blanco.
        const made = await createChannelRemote({
          spaceId: space.id,
          name: 'general',
          kind: 'text',
        });
        if (made.ok) mergeRemote({ channels: { [space.id]: [made.data] } });
        else set('error', `No se pudo crear #general: ${made.error}`);
        continue;
      }
      mergeRemote({ channels: { [space.id]: channels.data } });
    }

    // Mensajes de cada canal que la UI conoce. En serie y no en paralelo: son
    // pocas consultas y así el orden es predecible si algo falla.
    const current = getState();
    for (const server of current.servers) {
      for (const channel of server.channels) {
        const result = await fetchMessages(channel.id, 50);
        if (!result.ok) continue;
        mergeRemote({ messages: { [channel.id]: result.data } });

        /*
         * Las reacciones ya vienen dentro de cada mensaje (`nx_reactions`), pero
         * se piden aparte para los mensajes que no bajaron con el join y para
         * que un cambio de esquema no deje la interfaz sin ellas en silencio.
         */
        const reactions = await fetchReactions(result.data.map((m) => m.id));
        if (reactions.ok) {
          mergeRemote({
            messages: {
              [channel.id]: result.data.map((m) => ({ ...m, reactions: reactions.data[m.id] ?? [] })),
            },
          });
        }
      }
    }

    set('ready');
    return true;
  } catch (error) {
    set('error', (error as Error).message);
    return false;
  }
}

/**
 * Vuelve a leer los espacios del usuario y sus canales.
 *
 * Se usa al canjear una invitación: el espacio nuevo ya existe en la base, pero
 * la interfaz no lo conoce. Se recorre lo mismo que en el arranque para que no
 * haya dos caminos distintos de carga que se desincronicen.
 */
export async function reloadSpaces(): Promise<boolean> {
  const spacesResult = await fetchSpaces();
  if (!spacesResult.ok) {
    set('error', spacesResult.error);
    return false;
  }

  mergeRemote({ servers: spacesResult.data });

  for (const space of spacesResult.data) {
    const channels = await fetchChannels(space.id);
    if (!channels.ok) continue;
    if (channels.data.length > 0) mergeRemote({ channels: { [space.id]: channels.data } });
  }

  set('ready');
  return true;
}

/**
 * Escribe un mensaje en Supabase.
 *
 * Devuelve el mensaje confirmado, o `null` si no hay sesión o la escritura
 * falló. Quien llama decide qué hacer con el pendiente; lo que no se hace es
 * marcarlo como enviado sin haberlo enviado.
 */
/**
 * Trae los mensajes de una conversación concreta y los deja en el store.
 *
 * Los mensajes directos no se cargaban nunca desde la base: `sync` recorre los
 * canales de los espacios y un DM no pertenece a ninguno, así que al recargar
 * la conversación salía vacía aunque los mensajes estuvieran guardados.
 */
export async function loadConversationMessages(conversationId: string): Promise<number> {
  if (!isBackendConfigured() || !hasBackendSession()) return 0;
  const result = await fetchMessages(conversationId, 50);
  if (!result.ok || result.data.length === 0) return 0;
  mergeRemote({ messages: { [conversationId]: result.data } });
  return result.data.length;
}

export async function pushMessage(input: {
  conversationId: string;
  content: string;
  authorName: string;
}): Promise<RemoteMessage | null> {
  if (!isBackendConfigured() || !hasBackendSession()) return null;

  const session = await currentSession();
  if (!session) return null;

  /*
   * ¿Es un mensaje directo o de canal?
   *
   * Se distinguían mal: todo se guardaba con el `space_id` del primer espacio,
   * incluidos los DM. Eso metía una conversación privada dentro de un espacio,
   * y con las políticas de lectura actuales el otro participante **no podía
   * leerla**: para él era un mensaje de un espacio al que no pertenece. Ahora
   * los DM se guardan sin espacio (`space_id = null`), que es la rama de las
   * políticas que deja leer a los dos participantes por `conversation_id`.
   */
  const state = getState();
  const isDm = state.dms.some((dm) => dm.id === input.conversationId);

  const space = primarySpace(state.servers);
  const result = await sendRemoteMessage({
    conversationId: input.conversationId,
    authorId: session.id,
    authorName: input.authorName,
    content: input.content,
    clientId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    spaceId: isDm ? null : (space?.isRemote ? space.id : null),
  });

  if (!result.ok) {
    set('error', result.error);
    return null;
  }
  set('ready');
  return result.data;
}
