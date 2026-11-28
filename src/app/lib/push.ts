/**
 * Notificaciones push del navegador.
 *
 * Tres estados que la interfaz tiene que distinguir, porque cada uno se arregla
 * de una forma distinta:
 *
 *  - `unsupported`: este navegador no puede (iOS antiguo, http sin TLS).
 *  - `denied`: la persona lo bloqueó en el navegador. No se puede pedir otra
 *    vez por código; hay que desbloquear a mano en los ajustes del navegador.
 *  - `default`: todavía no se ha preguntado.
 *
 * Regla de diseño: **nunca** se pide permiso al arrancar. Un diálogo de permiso
 * sin contexto se deniega por reflejo y después ya no se puede volver a pedir.
 * Se pide cuando la persona toca un botón que dice exactamente qué va a pasar.
 */
import { getClient } from './supabaseClient';

const VAPID_PUBLIC = import.meta.env.VITE_VAPID_PUBLIC_KEY?.trim() ?? '';

export type PushState = 'unsupported' | 'denied' | 'default' | 'granted' | 'subscribed';

export function pushSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    Boolean(VAPID_PUBLIC)
  );
}

export function pushState(): PushState {
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission === 'granted') return 'granted';
  return 'default';
}

/** `Uint8Array` desde base64url, como pide `applicationServerKey`. */
function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const normal = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(normal);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/**
 * Pide permiso, se suscribe y guarda la suscripción en la base.
 *
 * Devuelve el estado final para que la interfaz diga la verdad: si la persona
 * deniega, no se finge que quedó activado.
 */
export async function enablePush(userId: string): Promise<PushState> {
  if (!pushSupported()) return 'unsupported';

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'default';

  const registration = await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  const subscription =
    existing ??
    (await registration.pushManager.subscribe({
      // `userVisibleOnly` es obligatorio en Chrome: una suscripción que no
      // muestre notificación visible no se permite.
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC) as BufferSource,
    }));

  const json = subscription.toJSON();
  const client = await getClient();
  if (!client || !json.keys?.p256dh || !json.keys?.auth) return 'granted';

  // `endpoint` es único: volver a suscribirse en el mismo navegador actualiza
  // la fila en vez de acumular duplicados.
  await client.from('nx_push_subscriptions').upsert(
    {
      user_id: userId,
      endpoint: subscription.endpoint,
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
      user_agent: navigator.userAgent.slice(0, 200),
    },
    { onConflict: 'endpoint' },
  );

  return 'subscribed';
}

/** Borra la suscripción de este navegador. */
export async function disablePush(userId: string): Promise<void> {
  if (!pushSupported()) return;
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (subscription) {
    const endpoint = subscription.endpoint;
    await subscription.unsubscribe();
    const client = await getClient();
    await client?.from('nx_push_subscriptions').delete().eq('endpoint', endpoint).eq('user_id', userId);
  }
}

/** ¿Está este navegador ya suscrito? */
export async function isPushSubscribed(): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== 'granted') return false;
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  return subscription !== null;
}
