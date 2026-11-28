/**
 * Presencia: quién está conectado de verdad.
 *
 * ## Lo que había
 *
 * El puntito verde de cada miembro era **decorativo**: venía de un estado
 * fijo en el código. Decía «en línea» de gente que nunca había entrado y no
 * cambiaba nunca. Y la lista de miembros enseñaba a todo el mundo como
 * conectado.
 *
 * ## Cómo funciona ahora
 *
 * Canal de Realtime con *track*: al entrar te anuncias, y mientras la pestaña
 * esté viva se renueva. Supabase te saca solo cuando cierras la pestaña o se
 * corta la red, así que no hace falta inventar latidos.
 *
 * Si no hay sesión (modo local) esto no hace nada: NO se inventa presencia.
 */
import { getClient } from './supabaseClient';

/** Un usuario conectado, tal y como lo anuncia su pestaña. */
export interface PresenceEntry {
  userId: string;
  /** Desde cuándo está conectado (ms). Sirve para ordenar y para depurar. */
  since: number;
  /** Ficha abierta ahora mismo, si la hay. */
  status: 'online' | 'idle';
}

type Listener = (connected: Record<string, PresenceEntry>) => void;

/** Canal de Realtime, tal y como lo devuelve el cliente de Supabase. */
type PresenceChannel = {
  on: (event: string, filter: Record<string, unknown>, cb: () => void) => PresenceChannel;
  subscribe: (cb: (status: string) => void) => PresenceChannel;
  track: (payload: Record<string, unknown>) => Promise<unknown>;
};

let channel: PresenceChannel | null = null;
/** Quién soy mientras dure el anuncio: hace falta para cambiar de estado. */
let identity: { userId: string; displayName: string; status: 'online' | 'idle' } | null = null;
let listeners: Listener[] = [];
let connected: Record<string, PresenceEntry> = {};

/** Estado actual, sin esperar a nada. */
export function getConnected(): Record<string, PresenceEntry> {
  return connected;
}

/** Suscripción local a los cambios de presencia. */
export function onPresenceChange(listener: Listener): () => void {
  listeners = [...listeners, listener];
  listener(connected);
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}

function publish(next: Record<string, PresenceEntry>): void {
  connected = next;
  for (const listener of listeners) listener(next);
}

/**
 * Empieza a anunciarte. Devuelve la función para dejar de hacerlo.
 *
 * Idempotente por usuario: si se llama dos veces se cierra la anterior antes.
 */
export async function startPresence(userId: string, displayName: string): Promise<() => void> {
  const client = await getClient();
  if (!client) return () => undefined;

  await stopPresence();
  identity = { userId, displayName, status: 'online' };

  const presenceChannel = client.channel('presence:global', {
    config: { presence: { key: userId } },
  });

  presenceChannel.on('presence', { event: 'sync' }, () => {
    const state = presenceChannel.presenceState() as Record<
      string,
      { user_id?: string; display_name?: string; online_at?: string; status?: string }[]
    >;

    const next: Record<string, PresenceEntry> = {};
    for (const [key, metas] of Object.entries(state)) {
      const meta = metas[0];
      if (!meta) continue;
      next[key] = {
        userId: meta.user_id ?? key,
        since: meta.online_at ? Date.parse(meta.online_at) : Date.now(),
        status: meta.status === 'idle' ? 'idle' : 'online',
      };
    }
    publish(next);
  });

  presenceChannel.on('presence', { event: 'leave' }, () => {
    // Un `sync` llega justo después del `leave`: no hay que hacer nada aquí,
    // solo esperar. Se deja el handler para que el tipado sea explícito.
  });

  presenceChannel.subscribe(async (status) => {
    if (status === 'SUBSCRIBED') {
      // Se reenvía el estado actual: si la pestaña estaba oculta al entrar, o
      // si el canal se reconectó, no debe volver a «en línea» por su cuenta.
      await presenceChannel.track({
        user_id: userId,
        display_name: displayName,
        status: identity?.status ?? 'online',
        online_at: new Date().toISOString(),
      });
    }
  });

  channel = presenceChannel as unknown as PresenceChannel;

  return () => {
    void stopPresence();
  };
}

/** Deja de anunciarte y limpia la lista. */
export async function stopPresence(): Promise<void> {
  const client = await getClient();
  const current = channel;
  channel = null;
  identity = null;
  publish({});
  if (client && current) {
    try {
      await client.removeChannel(current as unknown as Parameters<typeof client.removeChannel>[0]);
    } catch {
      /* best-effort */
    }
  }
}

/**
 * Marca tu estado como activo o ausente sin desconectarte.
 *
 * La pestaña oculta no es «desconectado»: en Discord sigues ahí, solo cambias
 * de color. Aquí se refleja igual.
 */
export async function setPresenceStatus(status: 'online' | 'idle'): Promise<void> {
  if (!channel || !identity) return;
  identity = { ...identity, status };
  try {
    await channel.track({
      user_id: identity.userId,
      display_name: identity.displayName,
      status,
      online_at: new Date().toISOString(),
    });
  } catch {
    /* si falla, se queda como estaba */
  }
}

/** Solo para pruebas. */
export function resetPresenceForTests(): void {
  channel = null;
  identity = null;
  connected = {};
  listeners = [];
}
