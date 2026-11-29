import { useSyncExternalStore } from 'react';
import type { AppState, Friendship, Message, Profile, Reaction, Server, ThemeId, User } from '../types';
import { createInitialState, OWN_USER_ID, STATE_VERSION, STORAGE_KEY } from './seed';
import type { RemoteMessage } from '../lib/backend';
import { pushMessage } from '../lib/sync';
import {
  createChannelRemote,
  createSpace,
  deleteChannelRemote,
  deleteRemoteMessage,
  editRemoteMessage,
  fetchMessages,
  renameChannelRemote,
  renameSpace,
  toggleRemoteReaction,
} from '../lib/backend';
import { isBackendConfigured } from '../lib/supabaseClient';
import { canManage as canManageSpace } from '../lib/roles';

/* -------------------------------------------------------------------------- */
/* Persistencia segura (localStorage puede fallar en modo privado o con       */
/* almacenamiento bloqueado: nunca debe tumbar el render)                     */
/* -------------------------------------------------------------------------- */

export function safeGetItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSetItem(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* cuota llena o almacenamiento bloqueado: se ignora */
  }
}

/** Cambia el nombre de un canal ya pintado (para deshacer si falla). */
function setChannelName(serverId: string, channelId: string, name: string): void {
  setState((s) => ({
    ...s,
    servers: s.servers.map((srv) =>
      srv.id === serverId
        ? { ...srv, channels: srv.channels.map((c) => (c.id === channelId ? { ...c, name } : c)) }
        : srv,
    ),
  }));
}

function loadState(): AppState {
  const raw = safeGetItem(STORAGE_KEY);
  if (!raw) return createInitialState();
  try {
    const parsed = JSON.parse(raw) as AppState;
    if (parsed?.version !== STATE_VERSION) return createInitialState();
    // Saneamiento mínimo: si falta algo crítico, se rehace el estado.
    if (!parsed.users || !parsed.servers?.length || !parsed.messages) {
      return createInitialState();
    }
    return { ...createInitialState(), ...parsed };
  } catch {
    return createInitialState();
  }
}

/* -------------------------------------------------------------------------- */
/* Store minimalista con useSyncExternalStore                                  */
/* -------------------------------------------------------------------------- */

let state: AppState = loadState();

/**
 * ¿Hay una sesión de Supabase detrás? Sin esto, `sync` no puede distinguir
 * "modo local a propósito" de "el usuario ya entró y esto se está guardando
 * solo en el navegador", que es exactamente el fallo que había.
 */
let backendSession = false;

export function setBackendSession(on: boolean): void {
  backendSession = on;
}

/**
 * Refleja el perfil propio en `state.users[OWN_USER_ID]`.
 *
 * Había dos identidades para la misma persona: `state.profile` (tarjeta, panel
 * de usuario) y `state.users['me']` (chat, miembros, DMs, menciones). Solo se
 * actualizaba la primera, así que tu foto y tu nombre salían bien en un sitio
 * y con las iniciales viejas en todos los demás. `users` pasa a ser una copia
 * derivada: no se edita por su cuenta.
 */
function mirrorProfileIntoUsers(s: AppState): AppState {
  const current = s.users[OWN_USER_ID];
  const name = s.profile.name;
  if (!name) return s;

  const initials = name.slice(0, 2).toUpperCase();
  const image = s.profile.avatar;

  // Sin usuario propio todavía: se crea, para que menciones y DMs lo resuelvan.
  const me: User = current
    ? { ...current, name, handle: s.profile.handle || current.handle, initials, image }
    : {
        id: OWN_USER_ID,
        name,
        handle: s.profile.handle || 'tu-usuario',
        initials,
        status: 'online',
        accent: '#F2F0F5',
        image,
      };

  const users: Record<string, User> = { ...s.users, [OWN_USER_ID]: me };

  /**
   * Con sesión, tus mensajes llevan tu uuid real como autor.
   *
   * Aquí es donde se decidía que un mensaje recién enviado fuese "tuyo": el
   * burbuja local nace con `authorId: 'me'`, pero al confirmarse y al recargar
   * desde la base llega con el uuid. La comparación `authorId === 'me'` fallaba
   * y tu propio mensaje dejaba de ofrecer editar y borrar, además de pintarse
   * con el color de otro. En vez de repartir comparaciones por toda la interfaz,
   * tu usuario del mapa pasa a estar guardado bajo tu uuid.
   */
  const remoteId = currentRemoteUserId;
  let nextUsers = users;
  if (remoteId && remoteId !== OWN_USER_ID) {
    const { [OWN_USER_ID]: mine, ...rest } = users;
    if (mine) nextUsers = { ...rest, [remoteId]: { ...mine, id: remoteId } };
  }

  if (
    current &&
    current.name === me.name &&
    current.handle === me.handle &&
    current.initials === me.initials &&
    current.image === me.image &&
    nextUsers === users
  ) {
    return s;
  }

  return { ...s, users: nextUsers };
}

/** Id real de la cuenta con sesión, o null en modo local. */
let currentRemoteUserId: string | null = null;

/**
 * Lo fija `sync.ts` al arrancar, para que el perfil se guarde bajo el uuid.
 *
 * No basta con guardar el id: cuando llega, el perfil ya se había copiado a
 * `users` bajo la clave local `me`, porque el orden real es «perfil → sesión».
 * Los mensajes, en cambio, llegan de la base con tu uuid como autor, así que no
 * encontraban a nadie y se pintaban como «Desconocido» — con la foto y el
 * nombre bien abajo, en tu tarjeta. Al conocer el uuid se mueve tu usuario a su
 * clave de verdad, sin tocar nada más.
 */
export function setRemoteUserId(id: string | null): void {
  if (currentRemoteUserId === id) return;
  currentRemoteUserId = id;
  setState((s) => mirrorProfileIntoUsers(s));
}

export function getRemoteUserId(): string | null {
  return currentRemoteUserId;
}

/**
 * Tu rol por espacio, cacheado en memoria.
 *
 * Lo fija la app al resolverlo (`fetchMyRole`) y lo lee el store para no dejar
 * crear canales en un espacio donde no puedes. **No es seguridad**: el servidor
 * comprueba lo mismo en `nx_channels_write`.
 */
const myRoleCache = new Map<string, SpaceRoleLike>();

export type SpaceRoleLike = 'owner' | 'admin' | 'member';

export function setMyRoleForSpace(spaceId: string, role: SpaceRoleLike | null): void {
  if (role) myRoleCache.set(spaceId, role);
  else myRoleCache.delete(spaceId);
}

export function getMyRoleForSpace(spaceId: string): SpaceRoleLike | null {
  return myRoleCache.get(spaceId) ?? null;
}

/**
 * Aplica un mensaje que llega en vivo desde otra persona.
 *
 * Dos cosas importantes:
 *  - **No duplica**: si el mensaje ya está (porque lo enviaste tú y volvió como
 *    confirmación), se actualiza en su sitio.
 *  - **No resucita borrados**: si no está la conversación no se crea de cero.
 */
export function mergeLiveMessage(conversationId: string, remote: RemoteMessage): void {
  setState((s) => {
    const rows = s.messages[conversationId];
    if (!rows) return s;

    const incoming: Message = {
      id: remote.id,
      authorId: remote.authorId,
      content: remote.content,
      createdAt: remote.createdAt,
      // Se respeta lo que venga; el `[]` fijo borraba las reacciones en cada
      // actualización en vivo de un mensaje.
      reactions: remote.reactions?.map((r) => ({ emoji: r.emoji, userIds: [...r.userIds] })) ?? [],
      editedAt: remote.editedAt ?? undefined,
    };

    const exists = rows.some((m) => m.id === remote.id);
    const next = exists
      ? rows.map((m) => (m.id === remote.id ? { ...incoming, reactions: m.reactions } : m))
      : [...rows, incoming];

    return {
      ...s,
      messages: { ...s.messages, [conversationId]: next.sort((a, b) => a.createdAt - b.createdAt) },
    };
  });
}

/**
 * Aplica una reacción que llegó por el canal en vivo.
 *
 * Llega con el id del mensaje, no de la conversación, así que se busca en todas
 * (son pocas y el coste es un `find`). Quien reacciona puede ser cualquiera,
 * incluido tú desde otra pestaña: por eso se aplica también la tuya y se evita
 * duplicar comprobando el `userIds`.
 */
export function mergeLiveReaction(messageId: string, emoji: string, userId: string, added: boolean): void {
  setState((s) => {
    let changed = false;
    const messages: Record<string, Message[]> = {};

    for (const [conversationId, rows] of Object.entries(s.messages)) {
      if (!rows.some((m) => m.id === messageId)) continue;

      messages[conversationId] = rows.map((m) => {
        if (m.id !== messageId) return m;
        const reactions = m.reactions.map((r) => ({ ...r, userIds: [...r.userIds] }));
        const existing = reactions.find((r) => r.emoji === emoji);

        if (added) {
          if (existing) {
            if (existing.userIds.includes(userId)) return m;
            existing.userIds.push(userId);
          } else {
            reactions.push({ emoji, userIds: [userId] });
          }
        } else {
          if (!existing?.userIds.includes(userId)) return m;
          existing.userIds = existing.userIds.filter((id) => id !== userId);
        }

        changed = true;
        return {
          ...m,
          reactions: reactions.filter((r) => r.userIds.length > 0),
        };
      });
    }

    if (!changed) return s;
    return { ...s, messages };
  });
}

/**
 * Copia el perfil remoto a `state.profile`.
 *
 * Antes esto solo se aplicaba si el nombre local estaba vacío o era el
 * sembrado `JohnDoe`, y cuando eso pasaba descartaba el resto: con un nombre
 * ya puesto **no se cargaban ni la foto ni el banner**, así que el perfil
 * guardado en el servidor no llegaba a verse nunca. Ahora el remoto manda
 * cuando viene de la base, salvo que traiga el campo vacío.
 */
export function setProfileFromAccount(account: {
  displayName: string;
  handle: string;
  avatar: string | null;
  banner?: string | null;
}): void {
  setState((s) =>
    mirrorProfileIntoUsers({
      ...s,
      profile: {
        name: account.displayName || s.profile.name,
        handle: account.handle || s.profile.handle,
        // `null` es una respuesta válida: significa "sin foto". Se aplica.
        avatar: account.avatar,
        banner: account.banner ?? s.profile.banner,
      },
    }),
  );
}

export function hasBackendSession(): boolean {
  return backendSession;
}

/**
 * Vuelca datos venidos de la base en el estado.
 *
 * Dos reglas:
 *  - Los mensajes remotos **reemplazan** a los locales del mismo canal. Si se
 *    mezclaran, quedarían duplicados y los "simulados" seguirían apareciendo
 *    como si el servidor los hubiera confirmado.
 *  - Los espacios remotos traen canales con id real (uuid). Se mapean al
 *    modelo de la UI conservando ese id, para que el resto del código siga
 *    funcionando sin saber de dónde vienen.
 */
export function mergeRemote(input: {
  servers?: import('../lib/backend').RemoteSpace[];
  channels?: Record<string, import('../lib/backend').RemoteChannel[]>;
  ownerId?: string | null;
  messages?: Record<string, RemoteMessage[]>;
  /** Perfiles de los compañeros, ya con la foto firmada. */
  peers?: Record<string, Partial<Pick<User, 'name' | 'handle' | 'image' | 'accent'>>>;
  /** Amigos y solicitudes, tal como los da la base. */
  friends?: {
    id: string;
    name: string;
    handle: string;
    image: string | null;
    accent: string | null;
    status: 'pending' | 'accepted';
    outgoing: boolean;
  }[];
}): void {
  setState((s) => {
    const next = { ...s };

    /*
     * Lista vacía = lista vacía.
     *
     * Antes `length > 0` hacía que un `servers: []` se ignorara en silencio y
     * el estado del navegador siguiera ahí: entrabas con otra cuenta y veías
     * el espacio de la persona anterior, con sus canales reales. Si hay sesión
     * y la base no te da ningún espacio, no tienes ninguno.
     */
    if (input.servers && input.servers.length === 0) {
      next.servers = [];
      next.activeServerId = '';
    }

    if (input.servers && input.servers.length > 0) {
      const remote = input.servers.map((space) => ({
        id: space.id,
        name: space.name,
        icon: space.icon ?? space.name.slice(0, 1).toUpperCase(),
        accent: space.accent ?? '#7C3AED',
        description: space.description ?? null,
        isPublic: space.isPublic,
        isRemote: true,
        channels: [] as { id: string; name: string; type: 'text' | 'voice' }[],
      }));
      // Se conservan los canales ya conocidos para no vaciar la barra lateral
      // mientras llegan desde la base.
      next.servers = remote.map((r, i) => ({
        ...r,
        channels: s.servers[i]?.channels ?? [],
      }));
      next.activeServerId = next.servers[0]?.id ?? s.activeServerId;
    }

    if (input.channels && next.servers) {
      next.servers = next.servers.map((server) => {
        const rows = input.channels?.[server.id];
        if (!rows) return server;
        return {
          ...server,
          channels: rows.map((row) => ({
            id: row.id,
            name: row.name,
            type: row.kind,
            topic: row.topic,
            category: row.category,
          })),
        };
      });
    }

    if (input.peers) {
      // Se aplican sobre `next.users` para no pisar lo que acabe de entrar en
      // este mismo merge. Las iniciales se derivan del nombre: si no, la foto
      // cambiaba pero el hueco de respaldo seguía con las letras del ejemplo.
      const users = { ...next.users };
      for (const [id, peer] of Object.entries(input.peers)) {
        const base = users[id];
        const name = peer.name ?? base?.name ?? '';
        if (!name) continue;
        users[id] = {
          id,
          name,
          handle: peer.handle ?? base?.handle ?? '',
          initials: name.slice(0, 2).toUpperCase(),
          status: base?.status ?? 'offline',
          accent: peer.accent ?? base?.accent ?? '#7C3AED',
          role: base?.role,
          image: 'image' in peer ? (peer.image ?? null) : (base?.image ?? null),
        };
      }
      next.users = users;
    }

    if (input.messages) {
      const merged: Record<string, Message[]> = { ...s.messages };
      for (const [conversationId, rows] of Object.entries(input.messages)) {
        merged[conversationId] = rows.map((row) => ({
          id: row.id,
          authorId: row.authorId,
          content: row.content,
          createdAt: row.createdAt,
          /*
           * Las reacciones vienen del servidor, no se vacían.
           *
           * Aquí había `reactions: []` fijo, así que cada recarga tiraba las
           * que hubiera: el segundo fallo del mismo problema. Ahora manda el
           * servidor, **incluida una lista vacía** (alguien quitó su reacción).
           * Solo si el campo no viene se conserva lo que ya había en memoria.
           */
          reactions:
            row.reactions !== undefined
              ? row.reactions.map((r) => ({ emoji: r.emoji, userIds: [...r.userIds] }))
              : (s.messages[conversationId]?.find((m) => m.id === row.id)?.reactions ?? []),
          editedAt: row.editedAt ?? undefined,
        }));
      }
      next.messages = merged;
    }

    /*
     * Amigos.
     *
     * Aquí **no** se aplica la regla de «lista vacía = lista vacía» como en los
     * servidores: quitar al último amigo tiene que dejar la lista vacía, no
     * conservar el último que había. Solo se ignora si el campo no viene.
     */
    if (input.friends) {
      const rows = input.friends;
      const users: Record<string, User> = { ...next.users };
      for (const row of rows) {
        if (row.id === OWN_USER_ID) continue;
        const prev = users[row.id];
        users[row.id] = {
          id: row.id,
          name: row.name || row.handle || 'Jugador',
          handle: row.handle,
          initials: (row.name || row.handle || 'JG').slice(0, 2).toUpperCase(),
          status: prev?.status ?? 'offline',
          accent: row.accent ?? prev?.accent ?? '#7C3AED',
          image: row.image ?? prev?.image ?? null,
        };
      }
      const toFriendship = (row: (typeof rows)[number]): Friendship => ({
        id: row.id,
        name: users[row.id]?.name ?? row.name,
        handle: row.handle,
        image: row.image,
        accent: row.accent ?? '#7C3AED',
      });
      next.users = users;
      next.friends = rows.filter((r) => r.status === 'accepted').map(toFriendship);
      next.friendRequests = rows.filter((r) => r.status === 'pending' && !r.outgoing).map(toFriendship);
      next.friendOutgoing = rows.filter((r) => r.status === 'pending' && r.outgoing).map(toFriendship);
    }

    return next;
  });
}
const listeners = new Set<() => void>();
let persistTimer: number | undefined;

function persist() {
  // Debounce: escribir en cada tecla es caro.
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = window.setTimeout(() => {
    safeSetItem(STORAGE_KEY, JSON.stringify(state));
  }, 250);
}

function emit() {
  listeners.forEach((l) => l());
}

export function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

export function getState(): AppState {
  return state;
}

function setState(updater: (prev: AppState) => AppState) {
  state = updater(state);
  persist();
  emit();
}

/** Hook principal: devuelve el estado completo. */
export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, getState, getState);
}

/* -------------------------------------------------------------------------- */
/* Selectores                                                                  */
/* -------------------------------------------------------------------------- */

export function useCurrentUser() {
  const s = useAppState();
  return s.users[OWN_USER_ID];
}

export function getActiveServer(s: AppState = state) {
  return s.servers.find((srv) => srv.id === s.activeServerId) ?? s.servers[0];
}

export function findChannel(s: AppState, serverId: string, channelId: string) {
  const server = s.servers.find((srv) => srv.id === serverId);
  return { server, channel: server?.channels.find((c) => c.id === channelId) };
}

export function findDm(s: AppState, conversationId: string) {
  const dm = s.dms.find((d) => d.id === conversationId);
  return { dm, user: dm ? s.users[dm.userId] : undefined };
}

export function unreadCount(s: AppState, conversationId: string): number {
  const last = s.readAt[conversationId] ?? 0;
  return (s.messages[conversationId] ?? []).filter(
    (m) => m.authorId !== OWN_USER_ID && m.createdAt > last,
  ).length;
}

/* -------------------------------------------------------------------------- */
/* Salto pendiente                                                             */
/* -------------------------------------------------------------------------- */

/**
 * Mensaje al que hay que saltar al abrir un canal.
 *
 * Vive fuera del estado de React porque no es dato de la app: es una intención
 * de un instante (vengo de un resultado del buscador, llévame a este mensaje).
 * Si estuviera en el estado, habría que acordarse de limpiarlo y acabaría
 * reabriendo el mismo mensaje al volver al canal.
 */
let pendingJump: string | null = null;

export function setPendingJump(messageId: string | null): void {
  pendingJump = messageId;
}

export function takePendingJump(): string | null {
  const id = pendingJump;
  pendingJump = null;
  return id;
}


/* -------------------------------------------------------------------------- */
/* Acciones                                                                    */
/* -------------------------------------------------------------------------- */

/* -------------------------------------------------------------------------- */
/* Escribiendo…                                                                */
/* -------------------------------------------------------------------------- */

/**
 * Quién está escribiendo en cada conversación, y hasta cuándo.
 *
 * Es estado efímero: no se guarda en `localStorage` ni en la base. Vive aquí y
 * no en el árbol de React porque lo consume el compositor y lo produce el canal
 * en tiempo real, que no son el mismo componente.
 *
 * Se guarda una marca de tiempo y no un booleano porque el evento de «dejó de
 * escribir» puede perderse (pestaña cerrada, red cortada) y entonces el aviso
 * se quedaría para siempre. Cada 3 s se descarta a quien lleve 6 sin avisar.
 */
export interface TypingEntry {
  name: string;
  until: number;
}

const typing = new Map<string, Map<string, TypingEntry>>();
const typingListeners = new Set<() => void>();

export function getTypingUsers(conversationId: string): TypingEntry[] {
  const people = typing.get(conversationId);
  if (!people) return [];
  const now = Date.now();
  return [...people.values()].filter((entry) => entry.until > now);
}

/** Marca a alguien como escribiendo. `ttlMs` corto: el emisor reenvía. */
export function setTypingUser(conversationId: string, userId: string, name: string, ttlMs = 6000): void {
  const people = typing.get(conversationId) ?? new Map<string, TypingEntry>();
  people.set(userId, { name, until: Date.now() + ttlMs });
  typing.set(conversationId, people);
  typingListeners.forEach((listener) => listener());
  startTypingSweeper();
}

/**
 * Revisa cada segundo si alguien caducó.
 *
 * Sin esto, el aviso de «Ana está escribiendo» se quedaba en pantalla para
 * siempre cuando Ana cerraba la pestaña: el dato caducaba pero nadie avisaba a
 * React, así que no volvía a pintarse.
 */
let sweeper: ReturnType<typeof setInterval> | null = null;

function startTypingSweeper(): void {
  if (sweeper !== null) return;
  sweeper = setInterval(() => {
    const now = Date.now();
    let anyActive = false;
    let changed = false;

    for (const [conversationId, people] of typing) {
      for (const [userId, entry] of people) {
        if (entry.until <= now) {
          people.delete(userId);
          changed = true;
        } else {
          anyActive = true;
        }
      }
      if (people.size === 0) typing.delete(conversationId);
    }

    if (changed) typingListeners.forEach((listener) => listener());
    if (!anyActive && sweeper !== null) {
      clearInterval(sweeper);
      sweeper = null;
    }
  }, 1000);
  // En pruebas (y al cerrar sesión) no debe quedar un temporizador vivo.
  if (typeof sweeper === 'object' && sweeper !== null && 'unref' in sweeper) {
    (sweeper as { unref?: () => void }).unref?.();
  }
}

export function clearTypingUser(conversationId: string, userId: string): void {
  const people = typing.get(conversationId);
  if (!people?.delete(userId)) return;
  typingListeners.forEach((listener) => listener());
}

/**
 * Quita un aviso por nombre.
 *
 * El canal efímero de «escribiendo» no lleva id de usuario (sería otro dato
 * personal más viajando), así que el «dejó de escribir» se casa por nombre. Con
 * dos personas llamadas igual se quitan las dos: es un aviso de dos segundos,
 * no una lista de asistencia.
 */
export function clearTypingByName(conversationId: string, name: string): void {
  const people = typing.get(conversationId);
  if (!people) return;
  let changed = false;
  for (const [userId, entry] of people) {
    if (entry.name === name) {
      people.delete(userId);
      changed = true;
    }
  }
  if (changed) typingListeners.forEach((listener) => listener());
}

/** Borra todos los avisos (al cerrar sesión o cambiar de cuenta). */
export function clearAllTyping(): void {
  if (typing.size === 0) return;
  typing.clear();
  typingListeners.forEach((listener) => listener());
}

export function subscribeTyping(listener: () => void): () => void {
  typingListeners.add(listener);
  return () => {
    typingListeners.delete(listener);
  };
}

/** Texto para pintar: «Ana está escribiendo», «Ana y Luis…», «3 personas…». */
export function typingLabel(conversationId: string): string | null {
  const people = getTypingUsers(conversationId);
  if (people.length === 0) return null;
  if (people.length === 1) return `${people[0].name} está escribiendo`;
  if (people.length === 2) return `${people[0].name} y ${people[1].name} están escribiendo`;
  return `${people.length} personas están escribiendo`;
}

export const actions = {
  setTheme(theme: ThemeId) {
    setState((s) => ({ ...s, theme }));
  },

  setActiveServer(serverId: string) {
    setState((s) => ({ ...s, activeServerId: serverId }));
  },

  /**
   * Quita un espacio de la lista, por ejemplo al salir de él.
   *
   * No borra nada en la base: eso lo hace `leaveSpace` antes. Aquí solo se
   * refleja el resultado, y si el espacio era el activo se pasa al primero que
   * quede para no dejar la app apuntando a algo que ya no existe.
   */
  removeServer(serverId: string) {
    setState((s) => {
      const servers = s.servers.filter((srv) => srv.id !== serverId);
      return {
        ...s,
        servers,
        activeServerId: s.activeServerId === serverId ? (servers[0]?.id ?? '') : s.activeServerId,
      };
    });
  },

  updateProfile(profile: Partial<Profile>) {
    // Pasa por el espejo: si no, el nombre y la foto nuevos se quedaban en la
    // tarjeta y el chat seguía pintando las iniciales del usuario de ejemplo.
    setState((s) => mirrorProfileIntoUsers({ ...s, profile: { ...s.profile, ...profile } }));
  },

  /** Crea un canal de texto en el servidor indicado y devuelve su id. */
  /**
   * Crea un servidor.
   *
   * Con sesión se crea en Supabase y se devuelve su id real. Sin sesión no se
   * crea nada: inventar un servidor solo en memoria era parte del problema
   * (la app mostraba cosas que no existían en ningún sitio).
   */
  createServer(name: string, description?: string): string | null {
    const clean = name.trim();
    if (!clean) return null;
    if (!hasBackendSession()) return null;

    const id = `pending-${Date.now()}`;
    const placeholder: Server = {
      id,
      name: clean,
      icon: clean.slice(0, 1).toUpperCase(),
      accent: '#7C3AED',
      channels: [],
      description: description?.trim() || null,
      isRemote: true,
    };
    setState((s) => ({ ...s, servers: [...s.servers, placeholder] }));

    void createSpace({
      name: clean,
      icon: clean.slice(0, 1).toUpperCase(),
      description: description?.trim() || null,
      accent: '#7C3AED',
    }).then(async (result) => {
      if (!result.ok) {
        // No se pudo crear: se quita el fantasma en vez de dejarlo ahí.
        setState((s) => ({ ...s, servers: s.servers.filter((srv) => srv.id !== id) }));
        return;
      }
      const space = result.data;
      // Todo servidor nuevo necesita al menos un canal donde escribir.
      const channel = await createChannelRemote({
        spaceId: space.id,
        name: 'general',
        kind: 'text',
      });

      setState((s) => ({
        ...s,
        servers: s.servers.map((srv) =>
          srv.id === id
            ? {
                ...srv,
                id: space.id,
                channels: channel.ok
                  ? [{ id: channel.data.id, name: channel.data.name, type: channel.data.kind }]
                  : [],
              }
            : srv,
        ),
        activeServerId: s.activeServerId === id ? space.id : s.activeServerId,
      }));
    });

    return id;
  },

  createChannel(serverId: string, name: string, type: 'text' | 'voice' = 'text'): string | null {
    const clean = name
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9-_áéíóúñ]/g, '');
    if (!clean) return null;

    const id = `${serverId.replace('srv-', '')}-${Date.now()}`;
    setState((s) => ({
      ...s,
      servers: s.servers.map((srv) =>
        srv.id === serverId
          ? { ...srv, channels: [...srv.channels, { id, name: clean, type }] }
          : srv,
      ),
    }));

    // Si el servidor vive en la base, el canal también tiene que vivir ahí: un
    // canal solo local no recibe mensajes de nadie más.
    const server = state.servers.find((srv) => srv.id === serverId);

    /*
     * Sin permiso, se revierte y se devuelve `null`.
     *
     * Antes se devolvía siempre el id local, así que la interfaz decía "creado"
     * y el canal desaparecía al recargar porque en la base nunca llegó a
     * existir. Lo que no está en la base no ha pasado.
     */
    if (server?.isRemote && hasBackendSession() && !canManageSpace(getMyRoleForSpace(serverId))) {
      setState((s) => ({
        ...s,
        servers: s.servers.map((srv) =>
          srv.id === serverId ? { ...srv, channels: srv.channels.filter((c) => c.id !== id) } : srv,
        ),
      }));
      return null;
    }

    if (server?.isRemote && hasBackendSession()) {
      void createChannelRemote({ spaceId: serverId, name: clean, kind: type }).then((result) => {
        if (!result.ok) {
          setState((s) => ({
            ...s,
            servers: s.servers.map((srv) =>
              srv.id === serverId
                ? { ...srv, channels: srv.channels.filter((c) => c.id !== id) }
                : srv,
            ),
          }));
          return;
        }
        const remote = result.data;
        setState((s) => ({
          ...s,
          servers: s.servers.map((srv) =>
            srv.id === serverId
              ? {
                  ...srv,
                  channels: srv.channels.map((c) =>
                    c.id === id ? { id: remote.id, name: remote.name, type: remote.kind } : c,
                  ),
                }
              : srv,
          ),
        }));
      });
    }

    return id;
  },

  /**
   * Renombra un canal. Devuelve `false` si no se pudo.
   *
   * Antes solo se cambiaba en pantalla: recargabas y el canal se llamaba otra
   * vez como siempre, porque en la base no se escribía nada. Ahora se guarda, y
   * si la base lo rechaza se deshace el cambio en vez de mentir.
   */
  /**
   * Cambia el nombre de un servidor.
   *
   * Optimista y con reversión, igual que el renombrado de canales: si la base
   * rechaza el cambio (porque no eres el dueño), el nombre vuelve en vez de
   * quedarse en pantalla como si se hubiera guardado.
   */
  async renameServer(serverId: string, name: string): Promise<boolean> {
    const clean = name.trim().replace(/\s+/g, ' ').slice(0, 40);
    if (clean.length < 2) return false;

    const server = getState().servers.find((srv) => srv.id === serverId);
    if (!server) return false;
    const before = server.name;
    if (before === clean) return true;
    /*
     * Quien administra: dueño o admin, igual que `nx_can_manage` en la base.
     * Solo se exige con sesión abierta: en modo local el espacio es del
     * navegador y no hay rol que consultar (antes rechazaba el cambio para
     * siempre porque el caché de roles está vacío sin sesión).
     */
    if (server.isRemote && hasBackendSession() && !canManageSpace(getMyRoleForSpace(serverId))) {
      return false;
    }

    setState((s) => ({
      ...s,
      servers: s.servers.map((srv) => (srv.id === serverId ? { ...srv, name: clean } : srv)),
    }));

    if (!server.isRemote || !hasBackendSession()) return true;

    const result = await renameSpace(serverId, clean);
    if (!result.ok) {
      setState((s) => ({
        ...s,
        servers: s.servers.map((srv) => (srv.id === serverId ? { ...srv, name: before } : srv)),
      }));
      return false;
    }

    // El servidor puede normalizar el nombre (espacios, longitud): se usa el suyo.
    if (result.data !== clean) {
      setState((s) => ({
        ...s,
        servers: s.servers.map((srv) => (srv.id === serverId ? { ...srv, name: result.data } : srv)),
      }));
    }
    return true;
  },

  renameChannel(serverId: string, channelId: string, name: string): boolean {
    const clean = name
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9-_áéíóúñ]/g, '');
    if (!clean) return false;

    const server = getState().servers.find((srv) => srv.id === serverId);
    const target = server?.channels.find((c) => c.id === channelId);
    if (!target) return false;
    const before = target.name;

    setState((s) => ({
      ...s,
      servers: s.servers.map((srv) =>
        srv.id === serverId
          ? {
              ...srv,
              channels: srv.channels.map((c) => (c.id === channelId ? { ...c, name: clean } : c)),
            }
          : srv,
      ),
    }));

    if (server?.isRemote && hasBackendSession()) {
      if (!canManageSpace(getMyRoleForSpace(serverId))) {
        setChannelName(serverId, channelId, before);
        return false;
      }
      void renameChannelRemote({ channelId, name: clean }).then((result) => {
        if (!result.ok || !result.data) setChannelName(serverId, channelId, before);
      });
    }
    return true;
  },

  /**
   * Borra un canal. Devuelve `false` si no se pudo.
   *
   * Igual que al renombrar: antes desaparecía de la pantalla y seguía en la
   * base, así que al recargar volvía. Los mensajes se guardan para poder
   * devolverlos si el servidor dice que no.
   */
  deleteChannel(serverId: string, channelId: string): boolean {
    const server = getState().servers.find((srv) => srv.id === serverId);
    const target = server?.channels.find((c) => c.id === channelId);
    if (!server || !target) return false;

    if (server.isRemote && hasBackendSession() && !canManageSpace(getMyRoleForSpace(serverId))) {
      return false;
    }

    const removedAt = server.channels.findIndex((c) => c.id === channelId);
    const savedMessages = getState().messages[channelId];

    setState((s) => {
      const messages = { ...s.messages };
      delete messages[channelId];
      return {
        ...s,
        messages,
        servers: s.servers.map((srv) =>
          srv.id === serverId
            ? { ...srv, channels: srv.channels.filter((c) => c.id !== channelId) }
            : srv,
        ),
      };
    });

    if (server.isRemote && hasBackendSession()) {
      void deleteChannelRemote(channelId).then((result) => {
        if (result.ok && result.data) return;
        // Vuelve a su sitio, con sus mensajes.
        setState((s) => ({
          ...s,
          messages: savedMessages ? { ...s.messages, [channelId]: savedMessages } : s.messages,
          servers: s.servers.map((srv) => {
            if (srv.id !== serverId || srv.channels.some((c) => c.id === channelId)) return srv;
            const channels = [...srv.channels];
            channels.splice(Math.max(0, removedAt), 0, target);
            return { ...srv, channels };
          }),
        }));
      });
    }
    return true;
  },

  /**
   * Añade un mensaje propio con UI optimista. Devuelve el id local.
   *
   * Si hay sesión, el mensaje se escribe **de verdad** en Supabase y la UI se
   * queda en `pending` hasta que el servidor confirma con su propio id. Antes
   * esto se cerraba con un setTimeout de 450 ms que se hacía pasar por
   * confirmación: por eso la base tenía cero mensajes mientras la app decía
   * haber enviado todo.
   */
  sendMessage(conversationId: string, content: string): string {
    const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const message: Message = {
      id,
      authorId: OWN_USER_ID,
      content,
      createdAt: Date.now(),
      reactions: [],
      pending: true,
    };
    setState((s) => ({
      ...s,
      messages: {
        ...s.messages,
        [conversationId]: [...(s.messages[conversationId] ?? []), message],
      },
    }));

    void pushMessage({
      conversationId,
      content,
      authorName: state.profile.name || 'Jugador',
    }).then((remote) => {
      if (!remote) {
        // Sin sesión es modo local de verdad: se confirma en local y se dice.
        // Con sesión, si no hubo confirmación el mensaje NO se envió: se
        // marca como fallido en vez de fingir que sí.
        setState((s) => ({
          ...s,
          messages: {
            ...s.messages,
            [conversationId]: (s.messages[conversationId] ?? []).map((m) =>
              m.id === id ? { ...m, pending: false, failed: hasBackendSession() } : m,
            ),
          },
        }));
        return;
      }

      // Confirmado: se cambia el id local por el real para que, cuando llegue
      // por realtime o al recargar, no se duplique.
      //
      // El autor también se corrige. Nacía como 'me' y se quedaba así, mientras
      // que al recargar desde la base llegaba con el uuid: el mismo mensaje
      // cambiaba de dueño según se hubiera recargado o no.
      const remoteAuthorId = getRemoteUserId();
      setState((s) => ({
        ...s,
        messages: {
          ...s.messages,
          [conversationId]: (s.messages[conversationId] ?? []).map((m) =>
            m.id === id
              ? {
                  ...m,
                  id: remote.id,
                  authorId: remote.authorId || remoteAuthorId || m.authorId,
                  createdAt: remote.createdAt,
                  pending: false,
                }
              : m,
          ),
        },
      }));
    });

    return id;
  },

  retryMessage(conversationId: string, messageId: string) {
    setState((s) => ({
      ...s,
      messages: {
        ...s.messages,
        [conversationId]: (s.messages[conversationId] ?? []).map((m) =>
          m.id === messageId ? { ...m, failed: false, pending: true } : m,
        ),
      },
    }));
    window.setTimeout(() => {
      setState((s) => ({
        ...s,
        messages: {
          ...s.messages,
          [conversationId]: (s.messages[conversationId] ?? []).map((m) =>
            m.id === messageId ? { ...m, pending: false } : m,
          ),
        },
      }));
    }, 600);
  },

  /**
   * Edita un mensaje.
   *
   * Se aplica en local primero (la UI responde al instante) y **después** se
   * escribe en el servidor. Antes solo existía la parte local: editabas y lo
   * veías editado, pero a todo el mundo le seguía apareciendo el original.
   *
   * Si el guardado remoto falla, se revierte en local: es mejor que la persona
   * vea "no se pudo" a que crea que editó algo que nadie más ve.
   */
  editMessage(conversationId: string, messageId: string, content: string) {
    const text = content.trim();
    if (!text) return;

    const previous = state.messages[conversationId]?.find((m) => m.id === messageId);
    if (!previous) return;

    setState((s) => ({
      ...s,
      messages: {
        ...s.messages,
        [conversationId]: (s.messages[conversationId] ?? []).map((m) =>
          m.id === messageId ? { ...m, content: text, editedAt: Date.now() } : m,
        ),
      },
    }));

    if (!isBackendConfigured()) return;

    void editRemoteMessage(messageId, text).then((result) => {
      if (result.ok) return;
      setState((s) => ({
        ...s,
        messages: {
          ...s.messages,
          [conversationId]: (s.messages[conversationId] ?? []).map((m) =>
            m.id === messageId
              ? { ...m, content: previous.content, editedAt: previous.editedAt }
              : m,
          ),
        },
      }));
    });
  },

  /**
   * Borra un mensaje, con el mismo patrón: local inmediato y remoto detrás.
   *
   * Si el remoto falla, el mensaje vuelve a su sitio en vez de desaparecer solo
   * para quien lo borró.
   */
  /**
   * Refleja en memoria la descripción ya guardada en el servidor.
   *
   * No escribe en la base: para eso está `updateSpaceDescription` en
   * `backend.ts`. Aquí solo se evita que la UI muestre el valor viejo hasta la
   * próxima recarga.
   */
  setServerDescription(serverId: string, description: string) {
    setState((s) => ({
      ...s,
      servers: s.servers.map((server) =>
        server.id === serverId ? { ...server, description: description || null } : server,
      ),
    }));
  },

  deleteMessage(conversationId: string, messageId: string) {
    const previous = state.messages[conversationId]?.find((m) => m.id === messageId);
    if (!previous) return;

    setState((s) => ({
      ...s,
      messages: {
        ...s.messages,
        [conversationId]: (s.messages[conversationId] ?? []).filter((m) => m.id !== messageId),
      },
    }));

    if (!isBackendConfigured()) return;

    void deleteRemoteMessage(messageId).then((result) => {
      if (result.ok) return;
      setState((s) => ({
        ...s,
        messages: {
          ...s.messages,
          [conversationId]: [...(s.messages[conversationId] ?? []), previous].sort(
            (a, b) => a.createdAt - b.createdAt,
          ),
        },
      }));
    });
  },

  toggleReaction(conversationId: string, messageId: string, emoji: string) {
    // Con sesión, tu id es el uuid de la cuenta: usar 'me' haría que tu propia
    // reacción no se marcara como tuya (y se pudiera sumar dos veces).
    const myId = getRemoteUserId() ?? OWN_USER_ID;
    const before = state.messages[conversationId]?.find((m) => m.id === messageId)?.reactions;
    if (!before) return;

    // Cambio local inmediato: la interfaz no espera a la red.
    setState((s) => ({
      ...s,
      messages: {
        ...s.messages,
        [conversationId]: (s.messages[conversationId] ?? []).map((m) => {
          if (m.id !== messageId) return m;
          const existing = m.reactions.find((r) => r.emoji === emoji);
          let reactions: Reaction[];
          if (!existing) {
            reactions = [...m.reactions, { emoji, userIds: [myId] }];
          } else if (existing.userIds.includes(myId)) {
            reactions = m.reactions
              .map((r) =>
                r.emoji === emoji ? { ...r, userIds: r.userIds.filter((u) => u !== myId) } : r,
              )
              .filter((r) => r.userIds.length > 0);
          } else {
            reactions = m.reactions.map((r) =>
              r.emoji === emoji ? { ...r, userIds: [...r.userIds, myId] } : r,
            );
          }
          return { ...m, reactions };
        }),
      },
    }));

    /*
     * Y se guarda en el servidor.
     *
     * Antes la reacción solo existía en este navegador: nadie más la veía y
     * desaparecía al recargar. El `add` se calcula sobre el estado de ANTES
     * (`before`), que es el único sitio donde se sabe si esta persona ya había
     * reaccionado.
     */
    if (!isBackendConfigured()) return;
    const hadIt = before.find((r) => r.emoji === emoji)?.userIds.includes(myId) ?? false;

    void toggleRemoteReaction({ messageId, emoji, userId: myId, add: !hadIt }).then((result) => {
      if (result.ok) return;
      // No se finge: si el servidor lo rechazó, se restaura tal cual estaba.
      setState((st) => ({
        ...st,
        messages: {
          ...st.messages,
          [conversationId]: (st.messages[conversationId] ?? []).map((m) =>
            m.id === messageId ? { ...m, reactions: before.map((r) => ({ ...r, userIds: [...r.userIds] })) } : m,
          ),
        },
      }));
    });
  },

  /**
   * Trae mensajes anteriores a los que ya están en pantalla.
   *
   * La interfaz ya sabía paginar visualmente, pero solo sobre los 50 que se
   * cargaban al abrir: a partir del mensaje 51 no existían para la app. Esto
   * pide a la base los de antes del más antiguo y los **antepone**.
   *
   * Devuelve cuántos llegaron para que la interfaz sepa si parar.
   */
  async loadOlderMessages(conversationId: string, pageSize = 50): Promise<number> {
    const current = state.messages[conversationId] ?? [];
    const oldest = current[0];
    if (!oldest) return 0;

    const result = await fetchMessages(conversationId, pageSize, oldest.createdAt);
    if (!result.ok) return 0;

    const known = new Set(current.map((m) => m.id));
    const older = result.data
      .filter((row) => !known.has(row.id))
      .map((row) => ({
        id: row.id,
        authorId: row.authorId,
        content: row.content,
        createdAt: row.createdAt,
        reactions: row.reactions.map((r) => ({ emoji: r.emoji, userIds: [...r.userIds] })),
        editedAt: row.editedAt ?? undefined,
      }));
    if (older.length === 0) return 0;

    setState((s) => ({
      ...s,
      messages: {
        ...s.messages,
        [conversationId]: [...older, ...(s.messages[conversationId] ?? [])],
      },
    }));
    return older.length;
  },

  /* ----------------------------- amigos -------------------------------- */

  /**
   * Sustituye la lista de amigos y solicitudes con lo que dice la base.
   *
   * También da de alta a esas personas en `users`, que es de donde tiran los
   * avatares, la lista de miembros y los mensajes directos: sin eso, un amigo
   * aparecía en «Amigos» pero su conversación decía «desconocido».
   */
  /**
   * Abre (o crea en memoria) el canal de mensajes directos con una persona.
   *
   * El id se deriva de los dos uuids **ordenados**, así que las dos personas
   * calculan el mismo sin crear nada en la base: no hay tabla de
   * conversaciones ni dos filas que se puedan desincronizar. Devuelve el id.
   *
   * El formato es `dm:<uuid>:<uuid>`. Con guiones en vez de dos puntos no vale:
   * un uuid ya lleva guiones, así que `dm-a-b` se parte por la mitad y la base
   * no puede saber quién participa (comprobado: la política dejaba fuera al
   * propio destinatario).
   */
  openDmWith(friend: Friendship): string {
    const mine = getRemoteUserId() ?? OWN_USER_ID;
    const [a, b] = [mine, friend.id].sort();
    const dmId = `dm:${a}:${b}`;

    setState((s) => {
      if (s.dms.some((d) => d.id === dmId)) return s;
      const users: Record<string, User> = { ...s.users };
      if (!users[friend.id]) {
        users[friend.id] = {
          id: friend.id,
          name: friend.name || friend.handle || 'Jugador',
          handle: friend.handle,
          initials: (friend.name || friend.handle || 'JG').slice(0, 2).toUpperCase(),
          status: 'offline',
          accent: friend.accent,
          image: friend.image,
        };
      }
      return {
        ...s,
        users,
        dms: [...s.dms, { id: dmId, userId: friend.id, unread: false, remote: true }],
      };
    });

    return dmId;
  },

  markRead(conversationId: string) {
    setState((s) => {
      const msgs = s.messages[conversationId] ?? [];
      const last = msgs.length ? msgs[msgs.length - 1].createdAt : Date.now();
      if ((s.readAt[conversationId] ?? 0) >= last) return s;
      return { ...s, readAt: { ...s.readAt, [conversationId]: last } };
    });
  },

  markDmRead(conversationId: string) {
    setState((s) => ({
      ...s,
      dms: s.dms.map((d) => (d.id === conversationId ? { ...d, unread: false } : d)),
    }));
    actions.markRead(conversationId);
  },

  /**
   * Vuelve al estado de arranque.
   *
   * `demo: true` carga los datos de ejemplo (usuarios, canales y mensajes
   * inventados). Sirve para pruebas y para mirar el diseño; la app **nunca**
   * lo usa en producción, que es justo lo que antes estaba mal: el estado
   * sembrado era el estado real de todo el mundo.
   */
  /**
   * Vuelve al estado inicial.
   *
   * No toca la sesión: `resetAll` es «vaciar el estado guardado», y quien
   * decide si hay sesión es `setBackendSession` (lo hace la app al descubrir la
   * cuenta y `signOut` al cerrarla). Apagarla aquí rompía el orden real de la
   * app, que enciende la sesión y después sincroniza.
   */
  resetAll(options: { demo?: boolean } = {}) {
    state = createInitialState(options);
    clearAllTyping();
    persist();
    emit();
  },

  /** Cerrar sesión: suelta sesión, identidad y roles cacheados. */
  signOut() {
    backendSession = false;
    currentRemoteUserId = null;
    myRoleCache.clear();
    clearAllTyping();
  },
};

/** Para pruebas: id del usuario propio. */
export { OWN_USER_ID };
