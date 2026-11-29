/**
 * Amistades: búsqueda, solicitudes y lista, contra la base.
 *
 * Antes no existía nada de esto. Lo que se podía hacer era escribir un nombre
 * en el buscador de la barra lateral —cuyo placeholder decía «Buscar o iniciar
 * conversación»— y no pasaba nada, porque solo filtraba las conversaciones que
 * ya tenías.
 *
 * La lista vive en el store (`state.friends` y compañía) para que la barra
 * lateral la pinte junto a las conversaciones; este módulo solo la rellena.
 */
import {
  acceptFriendRequest,
  fetchFriends,
  removeFriend,
  searchPeople,
  sendFriendRequest,
  type RemotePerson,
} from './backend';
import { getRemoteUserId, getState, mergeRemote } from '../store/store';

/** ¿Hay base de datos detrás? Sin ella, todo esto es local y no se finge. */
export function friendsEnabled(): boolean {
  return getRemoteUserId() !== null;
}

/* -------------------------------------------------------------------------- */
/* Sincronización                                                             */
/* -------------------------------------------------------------------------- */

/** Vuelve a leer amigos y solicitudes. Devuelve `false` si no se pudo. */
export async function refreshFriends(): Promise<boolean> {
  if (!friendsEnabled()) return false;
  const result = await fetchFriends();
  if (!result.ok) return false;

  mergeRemote({
    friends: result.data.map((row) => ({
      id: row.id,
      name: row.displayName || row.handle || 'Jugador',
      handle: row.handle,
      image: row.avatarUrl,
      accent: row.accent,
      status: row.status,
      outgoing: row.outgoing,
    })),
  });
  return true;
}

/** Busca personas para añadirlas. */
export async function findPeople(term: string): Promise<RemotePerson[]> {
  if (!friendsEnabled()) return [];
  const result = await searchPeople(term);
  return result.ok ? result.data : [];
}

export async function addFriend(userId: string): Promise<{ ok: boolean; accepted: boolean; error?: string }> {
  const result = await sendFriendRequest(userId);
  if (!result.ok) return { ok: false, accepted: false, error: result.error };
  await refreshFriends();
  return { ok: true, accepted: result.data === 'accepted' };
}

export async function acceptFriend(userId: string): Promise<boolean> {
  const result = await acceptFriendRequest(userId);
  if (result.ok) await refreshFriends();
  return result.ok;
}

export async function unfriend(userId: string): Promise<boolean> {
  const result = await removeFriend(userId);
  if (result.ok) await refreshFriends();
  return result.ok;
}

/* -------------------------------------------------------------------------- */
/* En vivo                                                                    */
/* -------------------------------------------------------------------------- */

type FriendsClient = {
  channel: (name: string) => {
    on: (
      event: 'postgres_changes',
      filter: { event: string; schema: string; table: string; filter?: string },
      cb: () => void,
    ) => FriendsClient & { subscribe: () => unknown };
    subscribe: () => unknown;
  };
  removeChannel: (channel: unknown) => Promise<unknown>;
};

let off: (() => void) | null = null;

/**
 * Escucha cambios en `nx_friendships`.
 *
 * Sin esto, una solicitud que te mandan no aparece hasta recargar, y aceptarla
 * en el otro lado no se ve. La fila lleva `requester_id` y `addressee_id`, así
 * que se escuchan las dos direcciones con dos filtros y, al cambiar cualquiera,
 * se vuelve a leer la lista entera (son una o dos filas).
 */
export async function startFriendsSync(): Promise<void> {
  if (off || !friendsEnabled()) return;

  const { getClient } = await import('./supabaseClient');
  const client = (await getClient()) as unknown as FriendsClient | null;
  if (!client) return;

  const me = getRemoteUserId();
  if (!me) return;

  const channel = client.channel(`friends:${me}`);
  const onChange = () => {
    void refreshFriends();
  };
  channel.on(
    'postgres_changes',
    { event: '*', schema: 'public', table: 'nx_friendships', filter: `addressee_id=eq.${me}` },
    onChange,
  );
  channel.on(
    'postgres_changes',
    { event: '*', schema: 'public', table: 'nx_friendships', filter: `requester_id=eq.${me}` },
    onChange,
  );
  channel.subscribe();

  off = () => {
    void client.removeChannel(channel);
  };
}

export function stopFriendsSync(): void {
  off?.();
  off = null;
}

/** Solo para pruebas: cuántos amigos aceptados hay en memoria. */
export function friendCountForTests(): number {
  return getState().friends.length;
}
