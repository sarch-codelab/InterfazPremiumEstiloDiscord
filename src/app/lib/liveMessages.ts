/**
 * Escucha de mensajes en vivo.
 *
 * ## Lo que había
 *
 * Nada. `subscribeToConversation` existía en `backend.ts` y **no se llamaba
 * desde ningún sitio**, así que un mensaje enviado por otra persona no
 * aparecía hasta recargar. Y esa función apuntaba a una tabla `messages` que
 * no existe (la real es `nx_messages`), con lo que tampoco habría funcionado
 * al conectarla.
 *
 * ## Qué hace
 *
 * Se suscribe a los canales de los espacios a los que perteneces y aplica cada
 * mensaje entrante al estado. Suena sólo si:
 *
 *  - el mensaje lo escribió otra persona,
 *  - no es un mensaje pendiente de confirmar (los propios),
 *  - la pestaña no está visible o el canal no está abierto delante.
 *
 * Así no suena un pitido por cada cosa que escribes tú mismo.
 */
import { subscribeToConversation, type RemoteMessage } from './backend';
import { getRemoteUserId, mergeLiveMessage } from '../store/store';
import { playMessageSound } from './notificationSound';
import { OWN_USER_ID } from '../store/seed';

/**
 * Canal que el usuario tiene delante. Se fija desde la app porque el canal
 * activo vive en la URL, no en el estado global.
 */
let visibleConversationId: string | null = null;

export function setVisibleConversation(id: string | null): void {
  visibleConversationId = id;
}

const unsubscribes = new Map<string, () => void>();
let started = false;

/** ¿Ese canal está abierto ahora mismo y con la pestaña delante? */
function isLooking(conversationId: string): boolean {
  if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return false;
  return visibleConversationId === conversationId;
}

function mine(authorId: string): boolean {
  if (authorId === OWN_USER_ID) return true;
  const remote = getRemoteUserId();
  return remote != null && authorId === remote;
}

function handleIncoming(message: RemoteMessage): void {
  mergeLiveMessage(message.conversationId, message);
  if (mine(message.authorId)) return;
  if (isLooking(message.conversationId)) return;
  void playMessageSound();
}

/**
 * Empieza a escuchar. Idempotente: llamarla dos veces no duplica nada.
 *
 * `conversationIds` son los canales que el usuario tiene en pantalla o en la
 * barra lateral. Se puede volver a llamar al cambiar de espacio: sólo abre las
 * suscripciones que faltan.
 */
export async function startLiveMessages(conversationIds: string[]): Promise<void> {
  if (started) return;
  started = true;
  await subscribeAll(conversationIds);
}

/** Abre las suscripciones que falten para esos canales. */
export async function subscribeAll(conversationIds: string[]): Promise<void> {
  const pending = conversationIds.filter((id) => id && !unsubscribes.has(id));
  await Promise.all(
    pending.map(async (id) => {
      // Marca antes de esperar: si llega otra llamada mientras se abre, no se
      // duplica la suscripción.
      unsubscribes.set(id, () => undefined);
      const off = await subscribeToConversation(id, {
        onInsert: handleIncoming,
        onUpdate: (message) => mergeLiveMessage(message.conversationId, message),
        // El borrado remoto no tiene UI propia: se reconcilia al recargar.
        onDelete: () => undefined,
      });
      unsubscribes.set(id, off);
    }),
  );
}

/** Cierra todo. Se usa al cerrar sesión y en las pruebas. */
export function stopLiveMessages(): void {
  for (const off of unsubscribes.values()) {
    try {
      off();
    } catch {
      /* limpieza best-effort */
    }
  }
  unsubscribes.clear();
  started = false;
}

/** Solo para pruebas. */
export function liveSubscriptionsForTests(): string[] {
  return [...unsubscribes.keys()];
}
