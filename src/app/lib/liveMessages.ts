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
import {
  broadcastTyping,
  broadcastTypingStop,
  subscribeToConversation,
  stopTypingChannels,
  subscribeToTyping,
  type RemoteMessage,
} from './backend';
import {
  clearAllTyping,
  clearTypingByName,
  getRemoteUserId,
  mergeLiveMessage,
  mergeLiveReaction,
  setTypingUser,
} from '../store/store';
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
/** Cierres de los canales de «escribiendo», por conversación. */
const typingUnsubscribes = new Map<string, () => void>();
let started = false;

/**
 * Aplica una reacción que llegó por el canal en vivo.
 *
 * Se hace aquí y no en el store porque aquí se sabe el `conversationId`; el
 * store necesita los dos y la reacción trae solo el id del mensaje.
 */
function applyLiveReaction(messageId: string, emoji: string, userId: string, added: boolean): void {
  // Tu propia reacción ya se aplicó al pulsar; repetirla aquí no haría daño
  // (se comprueba el `userIds`), pero así no se re-renderiza sin motivo.
  const remote = getRemoteUserId();
  if (remote && userId === remote) return;
  mergeLiveReaction(messageId, emoji, userId, added);
}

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
        onReaction: applyLiveReaction,
      });
      unsubscribes.set(id, off);

      /*
       * Y el canal de «escribiendo».
       *
       * Va aparte porque es un canal efímero (broadcast), no una tabla: no
       * tiene sentido guardarlo en Postgres y sí tenerlo en vivo.
       */
      if (!typingUnsubscribes.has(id)) {
        const offTyping = await subscribeToTyping(
          id,
          (name) => setTypingUser(id, name, name),
          (name) => {
            // Sin id de usuario en el canal efímero: se quita por nombre.
            clearTypingByName(id, name);
          },
        );
        typingUnsubscribes.set(id, offTyping);
      }
    }),
  );
}

/** Cierra todo. Se usa al cerrar sesión y en las pruebas. */
export function stopLiveMessages(): void {
  for (const off of typingUnsubscribes.values()) {
    try {
      off();
    } catch {
      /* limpieza best-effort */
    }
  }
  typingUnsubscribes.clear();
  // Los canales efímeros se cierran de verdad, no solo se sueltan los oyentes,
  // y los avisos se borran: al cambiar de cuenta no debe quedar «Ana escribe».
  clearAllTyping();
  void stopTypingChannels();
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

/**
 * Avisa de que estás escribiendo, con freno.
 *
 * El compositor llama a esto en cada tecla; aquí se manda como mucho una vez
 * cada 2,5 s para no inundar el canal. Un `stop` explícito al enviar o al
 * vaciar el campo evita que el aviso dure hasta que caduque.
 */
let lastTypingSent = 0;
export function notifyTyping(conversationId: string, name: string): void {
  const now = Date.now();
  if (now - lastTypingSent < 2500) return;
  lastTypingSent = now;
  void broadcastTyping(conversationId, name);
}

export function notifyTypingStopped(conversationId: string, name: string): void {
  lastTypingSent = 0;
  void broadcastTypingStop(conversationId, name);
}
