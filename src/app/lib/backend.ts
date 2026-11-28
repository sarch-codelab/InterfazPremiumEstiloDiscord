/**
 * Servicio de backend: autenticación, mensajes en tiempo real y espacios.
 *
 * Es una capa fina y tipada sobre Supabase. Todo método de escritura es
 * optimista: la UI ya aplicó el cambio local y aquí solo se confirma. Si el
 * backend no está configurado, cada función devuelve `{ ok: false }` y la app
 * conserva el comportamiento local-first.
 */

import { getClient, isBackendConfigured, resetClientForTests } from './supabaseClient';

export interface RemoteUser {
  id: string;
  email: string | null;
  displayName: string;
  handle: string;
  avatarUrl: string | null;
}

export interface RemoteMessage {
  id: string;
  conversationId: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: number;
  editedAt: number | null;
}

export type BackendResult<T = void> = { ok: true; data: T } | { ok: false; error: string };

const ok = <T>(data: T): BackendResult<T> => ({ ok: true, data });
const fail = (error: string): BackendResult<never> => ({ ok: false, error });

/**
 * Clave donde el SDK guarda la sesión. Antes decía `nexo-auth`: renombrada para
 * no arrastrar tokens de un proyecto de backend anterior en navegadores ya
 * usados. Debe coincidir con `storageKey` en supabaseClient.ts.
 */
const STORAGE_KEY = 'ryvak-auth';

/** Marca de "el usuario cerró sesión a propósito" en este navegador. */
export const SIGNED_OUT_FLAG = 'ryvak:signed-out';

/**
 * ¿El usuario cerró sesión explícitamente?
 *
 * Sin esta marca, una sesión a medias (el token llega en la URL y el SDK lo
 * restaura solo) volvería a entrar después de que el usuario pidiera salir.
 * La marca se borra en cuanto vuelve a iniciar sesión.
 */
export function wasSignedOut(): boolean {
  try {
    return localStorage.getItem(SIGNED_OUT_FLAG) === '1';
  } catch {
    return false;
  }
}

function markSignedOut(): void {
  try {
    localStorage.setItem(SIGNED_OUT_FLAG, '1');
  } catch {
    /* modo privado: sin persistencia, no hay nada que marcar */
  }
}

function clearSignedOutMark(): void {
  try {
    localStorage.removeItem(SIGNED_OUT_FLAG);
  } catch {
    /* idem */
  }
}

function messageOf(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message);
  }
  return 'Error de conexión con el servidor';
}

/** Deriva un handle estable y legible del correo o del nombre. */
export function toHandle(input: string): string {
  const base = input.includes('@') ? input.split('@')[0] : input;
  return (
    base
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9._-]/g, '')
      .slice(0, 24) || 'jugador'
  );
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '??';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

/* -------------------------------------------------------------------------- */
/* Autenticación                                                              */
/* -------------------------------------------------------------------------- */

/**
 * Crea la cuenta.
 *
 * La edad se pide porque el producto dice ser para mayores de 13 y la base
 * guarda el tramo (`age_bracket`). Antes el texto legal prometía una
 * verificación que no existía: una afirmación falsa en pantalla.
 *
 * Se comprueba aquí además de en el formulario porque esta función es la
 * puerta real: si alguien la llama sin edad, no se crea la cuenta.
 */
export async function signUpWithEmail(
  email: string,
  password: string,
  displayName: string,
  age: number,
): Promise<BackendResult<{ needsConfirmation: boolean }>> {
  if (!Number.isInteger(age) || age < 13 || age > 120) {
    return fail('RYVAK es para mayores de 13 años.');
  }
  if (!isBackendConfigured()) return fail('Backend no configurado');
  const client = await getClient();
  if (!client) return fail('No se pudo cargar el cliente de backend');

  clearSignedOutMark();
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: {
      data: {
        display_name: displayName,
        handle: toHandle(displayName || email),
        // El trigger nx_handle_new_user lee `age` y calcula el tramo.
        age,
      },
    },
  });
  if (error) return fail(messageOf(error));
  // Con confirmación de correo activada no hay sesión todavía.
  return ok({ needsConfirmation: !data.session });
}

export async function signInWithEmail(
  email: string,
  password: string,
): Promise<BackendResult<RemoteUser>> {
  if (!isBackendConfigured()) return fail('Backend no configurado');
  const client = await getClient();
  if (!client) return fail('No se pudo cargar el cliente de backend');

  clearSignedOutMark();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) return fail(messageOf(error));
  if (!data.user) return fail('Credenciales inválidas');
  return ok(mapUser(data.user));
}

/**
 * Acceso con proveedor externo.
 *
 * El tipo solo admite `discord`: es una decisión del producto, no una omisión.
 * Dejar `'google' | 'github'` aquí permitía reintroducir botones que se
 * retiraron a propósito sin que nada avisara.
 */
export async function signInWithProvider(
  provider: 'discord',
): Promise<BackendResult<{ redirect: true }>> {
  if (!isBackendConfigured()) return fail('Backend no configurado');
  const client = await getClient();
  if (!client) return fail('No se pudo cargar el cliente de backend');

  clearSignedOutMark();
  const redirectTo = `${window.location.origin}${window.location.pathname}`;
  const { error } = await client.auth.signInWithOAuth({
    provider,
    options: { redirectTo, scopes: provider === 'discord' ? 'identify email' : undefined },
  });
  if (error) return fail(messageOf(error));
  return ok({ redirect: true as const });
}

/**
 * Enlace mágico por correo.
 *
 * Se retiró del producto en producción. El motivo no es técnico: un enlace
 * mágico en la bandeja de entrada salta el segundo factor y es un vector de
 * phishing conocido (basta con reenviar el correo). Con Discord como acceso
 * principal y contraseña normal, esa superficie no compensa.
 *
 * Se conserva la función por si algún día se reactiva, pero **no hay UI que
 * la llame** y no se exporta a la página de acceso.
 */
export async function signInWithMagicLink(email: string): Promise<BackendResult<void>> {
  if (!isBackendConfigured()) return fail('Backend no configurado');
  const client = await getClient();
  if (!client) return fail('No se pudo cargar el cliente de backend');

  clearSignedOutMark();
  const { error } = await client.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${window.location.origin}${window.location.pathname}` },
  });
  if (error) return fail(messageOf(error));
  return ok(undefined);
}

/**
 * Cierra la sesión y borra todo rastro local.
 *
 * Tres cosas, no una:
 *  1. `signOut()` revoca el refresh token en el servidor.
 *  2. Se borra la clave de almacenamiento a mano. Si el servidor no responde
 *     (sin red, proyecto pausado, token ya vencido), `signOut()` falla y la
 *     sesión seguiría en localStorage: la app volvería a entrar sola al
 *     recargar. Por eso el borrado va aparte y sin condición.
 *  3. Se descarta el cliente en memoria, para que nada reutilice un token
 *     cacheado dentro de esta pestaña.
 *
 * Devuelve `true` si el servidor confirmó; `false` si solo se limpió local.
 */
export async function signOut(): Promise<boolean> {
  let remoteOk = false;
  try {
    const client = await getClient();
    if (client) {
      const { error } = await client.auth.signOut();
      remoteOk = !error;
    }
  } catch {
    // Sin red o backend caído: la limpieza local es lo que importa.
  }

  clearLocalSession();
  return remoteOk;
}

/**
 * Borra cualquier token de sesión guardado en este navegador.
 *
 * Se llama al cerrar sesión y al arrancar cuando el usuario pidió salir
 * (`nexo:signed-out`), para que un token viejo no reviva la sesión.
 */
export function clearLocalSession(): void {
  markSignedOut();
  try {
    localStorage.removeItem(STORAGE_KEY);
    // El SDK no guarda todo bajo una sola clave: deja restos con punto
    // (`ryvak-auth.user`) y con guion (`ryvak-auth-code-verifier` del flujo
    // PKCE). Cualquier cosa que empiece por la clave base es de la sesión.
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(STORAGE_KEY)) localStorage.removeItem(key);
    }
  } catch {
    // localStorage bloqueado (modo privado): no hay nada que limpiar.
  }
  resetClientForTests();
}

/** Sesión activa, o `null` en modo local. */
/**
 * Sesión simulada para los tests.
 *
 * Con el acceso cerrado, cualquier test que monte la app necesita una sesión
 * o se queda mirando el login. En vez de que cada test invente el truco (y se
 * olvide uno), se expone aquí un único punto. En producción siempre es `null`.
 */
let injectedSession: RemoteUser | null = null;

/** Solo para pruebas. No se llama desde la app. */
export function __setSessionForTests(user: RemoteUser | null): void {
  injectedSession = user;
}

export async function currentSession(): Promise<RemoteUser | null> {
  if (injectedSession) return injectedSession;
  if (!isBackendConfigured()) return null;
  // Si el usuario cerró sesión, no se recupera nada hasta que vuelva a entrar.
  if (wasSignedOut()) return null;
  const client = await getClient();
  if (!client) return null;
  const { data } = await client.auth.getSession();
  return data.session?.user ? mapUser(data.session.user) : null;
}

/** Escucha cambios de sesión (login, logout, refresh). Devuelve el cleanup. */
export async function onAuthChange(
  callback: (user: RemoteUser | null) => void,
): Promise<() => void> {
  const client = await getClient();
  if (!client) return () => undefined;
  const { data } = client.auth.onAuthStateChange((_event, session) => {
    callback(session?.user ? mapUser(session.user) : null);
  });
  return () => data.subscription.unsubscribe();
}

interface SupabaseUserShape {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown>;
}

function mapUser(user: SupabaseUserShape): RemoteUser {
  const meta = user.user_metadata ?? {};
  const displayName = String(meta.display_name ?? meta.full_name ?? user.email ?? 'Jugador');
  const handle = String(meta.handle ?? meta.user_name ?? toHandle(user.email ?? displayName));
  const avatarUrl = (meta.avatar_url as string | undefined) ?? null;
  return { id: user.id, email: user.email ?? null, displayName, handle, avatarUrl };
}

/* -------------------------------------------------------------------------- */
/* Mensajes                                                                   */
/* -------------------------------------------------------------------------- */

interface MessageRow {
  id: string;
  conversation_id: string;
  author_id: string;
  content: string;
  created_at: string;
  edited_at: string | null;
  author_name?: string | null;
}

function mapMessage(row: MessageRow): RemoteMessage {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    authorId: row.author_id,
    authorName: row.author_name ?? 'Jugador',
    content: row.content,
    createdAt: new Date(row.created_at).getTime(),
    editedAt: row.edited_at ? new Date(row.edited_at).getTime() : null,
  };
}

/**
 * Inserta un mensaje. Devuelve el id remoto para reconciliar el mensaje
 * optimista que ya está en pantalla.
 */
export async function sendRemoteMessage(input: {
  conversationId: string;
  authorId: string;
  authorName: string;
  content: string;
  clientId: string;
}): Promise<BackendResult<RemoteMessage>> {
  const client = await getClient();
  if (!client) return fail('Modo local');

  const { data, error } = await client
    .from('nx_messages')
    .insert({
      conversation_id: input.conversationId,
      author_id: input.authorId,
      author_name: input.authorName,
      content: input.content,
      client_id: input.clientId,
    })
    .select('id, conversation_id, author_id, author_name, content, created_at, edited_at')
    .single();

  if (error) return fail(messageOf(error));
  return ok(mapMessage(data as MessageRow));
}

export async function editRemoteMessage(
  messageId: string,
  content: string,
): Promise<BackendResult<void>> {
  const client = await getClient();
  if (!client) return fail('Modo local');
  const { error } = await client
    .from('nx_messages')
    .update({ content, edited_at: new Date().toISOString() })
    .eq('id', messageId);
  return error ? fail(messageOf(error)) : ok(undefined);
}

export async function deleteRemoteMessage(messageId: string): Promise<BackendResult<void>> {
  const client = await getClient();
  if (!client) return fail('Modo local');
  const { error } = await client.from('nx_messages').delete().eq('id', messageId);
  return error ? fail(messageOf(error)) : ok(undefined);
}

/** Historial paginado, del más nuevo al más viejo. */
export async function fetchMessages(
  conversationId: string,
  limit = 50,
  before?: number,
): Promise<BackendResult<RemoteMessage[]>> {
  const client = await getClient();
  if (!client) return fail('Modo local');

  let query = client
    .from('nx_messages')
    .select('id, conversation_id, author_id, author_name, content, created_at, edited_at')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (before) query = query.lt('created_at', new Date(before).toISOString());

  const { data, error } = await query;
  if (error) return fail(messageOf(error));
  return ok((data as MessageRow[]).map(mapMessage).reverse());
}

/**
 * Suscripción en tiempo real a una conversación. Devuelve la función para
 * cerrarla. Los eventos propios se descartan para no duplicar el optimista.
 */
export async function subscribeToConversation(
  conversationId: string,
  handlers: { onInsert: (m: RemoteMessage) => void; onDelete: (id: string) => void },
): Promise<() => void> {
  const client = await getClient();
  if (!client) return () => undefined;

  const channel = client
    .channel(`conv:${conversationId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `conversation_id=eq.${conversationId}`,
      },
      (payload) => handlers.onInsert(mapMessage(payload.new as MessageRow)),
    )
    .on(
      'postgres_changes',
      {
        event: 'DELETE',
        schema: 'public',
        table: 'messages',
        filter: `conversation_id=eq.${conversationId}`,
      },
      (payload) => {
        const old = payload.old as { id?: string };
        if (old.id) handlers.onDelete(old.id);
      },
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}

/** Presencia: quién está conectado ahora mismo en un espacio. */
export async function trackPresence(
  roomId: string,
  me: { id: string; name: string },
  onSync: (users: { id: string; name: string }[]) => void,
): Promise<() => void> {
  const client = await getClient();
  if (!client) return () => undefined;

  const channel = client.channel(`presence:${roomId}`, {
    config: { presence: { key: me.id } },
  });

  channel
    .on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState() as Record<string, { name?: string }[]>;
      onSync(
        Object.entries(state).map(([id, metas]) => ({
          id,
          name: metas[0]?.name ?? 'Jugador',
        })),
      );
    })
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') void channel.track({ name: me.name });
    });

  return () => {
    void client.removeChannel(channel);
  };
}

/* -------------------------------------------------------------------------- */
/* Voz: transporte de señales WebRTC                                         */
/* -------------------------------------------------------------------------- */

interface VoiceSignalRow {
  id: number;
  room_id: string;
  from_user: string;
  to_user: string;
  kind: string;
  payload: unknown;
  created_at: string;
}

/**
 * Envía una señal de WebRTC. Es una fila pequeña; Realtime la entrega al
 * destinatario en milisegundos. El audio nunca pasa por aquí.
 */
export async function sendVoiceSignal(signal: {
  roomId: string;
  fromUser: string;
  toUser: string;
  kind: string;
  payload: unknown;
}): Promise<BackendResult<void>> {
  const client = await getClient();
  if (!client) return fail('Modo local');

  const { error } = await client.from('nx_voice_signals').insert({
    room_id: signal.roomId,
    from_user: signal.fromUser,
    to_user: signal.toUser,
    kind: signal.kind,
    payload: signal.payload ?? {},
  });
  return error ? fail(messageOf(error)) : ok(undefined);
}

/**
 * Escucha las señales dirigidas a mí en una sala.
 * Devuelve la función de limpieza.
 */
export async function subscribeVoiceSignals(
  roomId: string,
  userId: string,
  handler: (signal: {
    roomId: string;
    fromUser: string;
    toUser: string;
    kind: string;
    payload: unknown;
  }) => void,
): Promise<() => void> {
  const client = await getClient();
  if (!client) return () => undefined;

  const channel = client
    .channel(`voice-signal:${roomId}:${userId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'nx_voice_signals',
        filter: `to_user=eq.${userId}`,
      },
      (payload) => {
        const row = payload.new as VoiceSignalRow;
        if (row.room_id !== roomId) return;
        handler({
          roomId: row.room_id,
          fromUser: row.from_user,
          toUser: row.to_user,
          kind: row.kind,
          payload: row.payload,
        });
      },
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}

/** Publica mi presencia en un canal de voz (quién está dentro, mute, etc.). */
export async function upsertVoicePresence(input: {
  roomId: string;
  userId: string;
  display: string;
  muted: boolean;
}): Promise<BackendResult<void>> {
  const client = await getClient();
  if (!client) return fail('Modo local');
  const { error } = await client.from('nx_voice_presence').upsert({
    room_id: input.roomId,
    user_id: input.userId,
    display: input.display,
    muted: input.muted,
    joined_at: new Date().toISOString(),
  });
  return error ? fail(messageOf(error)) : ok(undefined);
}

export async function leaveVoicePresence(roomId: string, userId: string): Promise<void> {
  const client = await getClient();
  if (!client) return;
  await client.from('nx_voice_presence').delete().eq('room_id', roomId).eq('user_id', userId);
}
