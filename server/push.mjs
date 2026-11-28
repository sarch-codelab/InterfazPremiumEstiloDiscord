/**
 * Servidor de notificaciones push de RYVAK.
 *
 * ## Por qué existe
 *
 * Un service worker puede despertar el móvil con la app cerrada, pero solo si
 * un servidor le manda la notificación cifrada. Esa es la diferencia entre una
 * PWA que avisa y una PWA que solo existe cuando la abres.
 *
 * ## Qué hace
 *
 * 1. Escucha `INSERT` en `nx_messages` por Realtime de Supabase (no sondea).
 * 2. Averigua quién debería enterarse: los miembros del espacio, menos quien
 *    escribió.
 * 3. Envía un push a cada suscripción de esas personas, cifrado con VAPID.
 * 4. Borra las suscripciones muertas (404/410): si no, se acumulan para
 *    siempre y cada envío tarda más.
 *
 * ## Cifrado
 *
 * El payload va cifrado con las claves del navegador (`p256dh`/`auth`) según
 * RFC 8291. Eso lo hace `web-push`; escribirlo a mano es donde se meten los
 * errores que solo se ven en producción.
 *
 * ## Por qué no sondea la base
 *
 * Con Realtime el aviso llega en milisegundos y el servidor no gasta consultas
 * cuando nadie habla. Un `setInterval` cada 5 s contra Supabase, con la cuota
 * gratuita, es peor en las dos direcciones.
 */
import { createClient } from '@supabase/supabase-js';
import webpush from 'web-push';

const PORT = Number(process.env.PORT ?? 8788);

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const VAPID_PUBLIC = process.env.VAPID_PUBLIC_KEY;
const VAPID_PRIVATE = process.env.VAPID_PRIVATE_KEY;
const VAPID_SUBJECT = process.env.VAPID_SUBJECT ?? 'mailto:hola@ryvak.gg';

/**
 * `--dry-run`: valida configuración y arranca sin enviar nada.
 *
 * Sirve para comprobar el despliegue sin mandar notificaciones de prueba a
 * gente real. Es también lo que usan las pruebas.
 */
const DRY_RUN = process.argv.includes('--dry-run') || process.env.PUSH_DRY_RUN === '1';

function log(...args) {
  console.log(new Date().toISOString(), ...args);
}

export function assertConfig() {
  const missing = [];
  if (!SUPABASE_URL) missing.push('SUPABASE_URL');
  if (!SERVICE_KEY) missing.push('SUPABASE_SERVICE_ROLE_KEY');
  if (!VAPID_PUBLIC) missing.push('VAPID_PUBLIC_KEY');
  if (!VAPID_PRIVATE) missing.push('VAPID_PRIVATE_KEY');
  if (missing.length > 0) {
    throw new Error(`Faltan variables: ${missing.join(', ')}. Ver PUSH.md`);
  }
  if (VAPID_PUBLIC.length !== 87) {
    throw new Error(`VAPID_PUBLIC_KEY no tiene 87 caracteres (${VAPID_PUBLIC.length}). ¿Es la pública de web-push?`);
  }
}

/**
 * A quién hay que avisar de un mensaje.
 *
 * - El autor nunca se avisa a sí mismo.
 * - En un espacio: sus miembros.
 * - En un DM (`space_id` nulo): solo la otra parte de la conversación, que se
 *   deduce del `conversation_id` (`dm:<a>:<b>`).
 */
export function recipientsFor(message, members) {
  if (!message?.author_id) return [];
  if (message.space_id) {
    return (members ?? [])
      .map((m) => m.user_id)
      .filter((id) => id && id !== message.author_id);
  }
  // DM: conversación con forma `dm:<uuid1>:<uuid2>`.
  const match = /^dm[:_]([^:]+)[:_](.+)$/.exec(message.conversation_id ?? '');
  if (!match) return [];
  return [match[1], match[2]].filter((id) => id && id !== message.author_id);
}

/** Texto corto y sin datos que sobren para la notificación. */
export function previewOf(content) {
  const clean = String(content ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= 120) return clean;
  // 119 + el carácter de puntos suspensivos = 120 exactos.
  return `${clean.slice(0, 119)}…`;
}

/* ------------------------------ lado servidor ----------------------------- */

let supabase = null;

/** Envía a una suscripción. Devuelve qué pasó, sin lanzar. */
async function sendTo(subscription, payload) {
  if (DRY_RUN) return { ok: true, dry: true };
  try {
    await webpush.sendNotification(
      {
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      },
      JSON.stringify(payload),
      { vapidDetails: { subject: VAPID_SUBJECT, publicKey: VAPID_PUBLIC, privateKey: VAPID_PRIVATE }, TTL: 3600 },
    );
    return { ok: true };
  } catch (error) {
    // 404 y 410 significan "esta suscripción ya no existe": se borra.
    const status = error?.statusCode;
    return { ok: false, gone: status === 404 || status === 410, status };
  }
}

async function handleMessage(message) {
  const recipients = recipientsFor(message, null);
  let targets = recipients;

  if (message.space_id && recipients.length === 0) {
    const { data } = await supabase
      .from('nx_members')
      .select('user_id')
      .eq('space_id', message.space_id);
    targets = recipientsFor(message, data ?? []);
  }
  if (targets.length === 0) return;

  const { data: subs, error } = await supabase
    .from('nx_push_subscriptions')
    .select('id, endpoint, p256dh, auth, user_id')
    .in('user_id', targets);
  if (error || !subs) return;

  const payload = {
    title: message.author_name ?? 'RYVAK',
    body: previewOf(message.content),
    // El destino se resuelve en el service worker; aquí solo va la ruta.
    url: message.space_id ? `#/c/${message.space_id}` : `#/dm/${message.conversation_id}`,
    tag: message.conversation_id,
  };

  const dead = [];
  await Promise.all(
    subs.map(async (sub) => {
      const result = await sendTo(sub, payload);
      if (!result.ok && result.gone) dead.push(sub.id);
    }),
  );

  if (dead.length > 0) {
    await supabase.from('nx_push_subscriptions').delete().in('id', dead);
    log(`suscripciones muertas borradas: ${dead.length}`);
  }
  log(`mensaje ${message.id}: ${subs.length} destinos, ${dead.length} muertas`);
}

async function main() {
  assertConfig();
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);

  supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  log(`push escuchando${DRY_RUN ? ' (dry-run)' : ''}`);

  supabase
    .channel('push-messages')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'nx_messages' },
      (payload) => {
        void handleMessage(payload.new).catch((error) => log('error:', error.message));
      },
    )
    .subscribe((status) => log('realtime:', status));

  // Salud para el health check del host.
  const { createServer } = await import('node:http');
  createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ service: 'ryvak-push', status: 'ok', dryRun: DRY_RUN }));
      return;
    }
    res.writeHead(404).end();
  }).listen(PORT, '0.0.0.0', () => log(`http en :${PORT}`));
}

// Solo arranca si se ejecuta directamente (las pruebas importan las funciones).
if (process.argv[1] && process.argv[1].endsWith('push.mjs')) {
  main().catch((error) => {
    log('fatal:', error.message);
    process.exit(1);
  });
}
