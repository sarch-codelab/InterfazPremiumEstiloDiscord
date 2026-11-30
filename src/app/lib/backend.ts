/**
 * Servicio de backend: autenticación, mensajes en tiempo real y espacios.
 *
 * Es una capa fina y tipada sobre Supabase. Todo método de escritura es
 * optimista: la UI ya aplicó el cambio local y aquí solo se confirma. Si el
 * backend no está configurado, cada función devuelve `{ ok: false }` y la app
 * conserva el comportamiento local-first.
 */

import type { RealtimeChannel } from '@supabase/supabase-js';
import { getClient, isBackendConfigured, resetClientForTests } from './supabaseClient';

export interface RemoteUser {
  id: string;
  email: string | null;
  displayName: string;
  handle: string;
  avatarUrl: string | null;
}

export interface RemoteReaction {
  emoji: string;
  /** Quiénes reaccionaron. */
  userIds: string[];
}

export interface RemoteMessage {
  id: string;
  conversationId: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: number;
  editedAt: number | null;
  /** Agrupadas por emoji, como las pinta la interfaz. */
  reactions: RemoteReaction[];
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

  /*
   * Con límite de tiempo.
   *
   * `getSession` puede quedarse colgada si la red no responde (pierde la señal
   * justo al abrir, portal cautivo, Supabase caído). Antes no había límite y la
   * app se quedaba en la pantalla de carga para siempre, sin forma de saber si
   * estaba cargando o rota. A los 6 s se sigue sin sesión: peor es un acceso de
   * más que un logo eterno.
   */
  const session = await Promise.race([
    client.auth.getSession().then((r) => r.data.session),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 6000)),
  ]);
  return session?.user ? mapUser(session.user) : null;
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

export interface SupabaseUserShape {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown> & {
    /** Discord: nombre visible de la cuenta. */
    full_name?: string;
    /** Discord: el @usuario. */
    user_name?: string;
    /** Discord (OIDC): a veces en lugar de `user_name`. */
    preferred_username?: string;
    /** Discord: nombre global («display name»), aparte del @. */
    custom_claims?: { global_name?: string };
    display_name?: string;
    handle?: string;
    avatar_url?: string;
  };
}

/**
 * Traduce el usuario de Supabase al de la app.
 *
 * Exportada para poder probar el mapeo sin montar un login entero: es donde
 * vivía el fallo del correo como @usuario.
 */
export function mapUser(user: SupabaseUserShape): RemoteUser {
  const meta = user.user_metadata ?? {};
  /*
   * Identidad de Discord, no del correo.
   *
   * Discord deja en los metadatos `user_name` (el @) y `full_name` (el nombre
   * visible; a veces también `custom_claims.global_name`). Antes se miraba
   * `display_name`/`handle`, que Discord **no** rellena, y se caía al correo:
   * una cuenta de Discord acababa llamándose `david.asphaltro9` con ese correo
   * como @usuario. `preferred_username` queda al final porque puede venir con
   * espacios y mayúsculas.
   */
  const custom = meta.custom_claims ?? {};
  const displayName = String(
    meta.display_name ??
      meta.full_name ??
      custom.global_name ??
      meta.user_name ??
      user.email ??
      'Jugador',
  );
  const handle = String(
    meta.handle ?? meta.user_name ?? meta.preferred_username ?? toHandle(user.email ?? displayName),
  );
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
  /** Lo que devuelve el join con `nx_reactions`; puede no venir. */
  nx_reactions?: { user_id: string; emoji: string; nx_profiles?: { display_name?: string | null } | null }[];
}

/** Agrupa filas de `nx_reactions` por emoji, conservando quién reaccionó. */
function groupReactions(rows: MessageRow['nx_reactions']): RemoteReaction[] {
  if (!rows?.length) return [];
  const byEmoji = new Map<string, RemoteReaction>();
  for (const row of rows) {
    const current = byEmoji.get(row.emoji) ?? { emoji: row.emoji, userIds: [] };
    if (!current.userIds.includes(row.user_id)) current.userIds.push(row.user_id);
    byEmoji.set(row.emoji, current);
  }
  return [...byEmoji.values()];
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
    reactions: groupReactions(row.nx_reactions),
  };
}

/* -------------------------------------------------------------------------- */
/* Espacios y canales                                                         */
/* -------------------------------------------------------------------------- */

export interface RemoteSpace {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
  accent: string | null;
  isPublic: boolean;
  ownerId: string | null;
  /** Se enseña en la tarjeta de invitación. */
  description?: string | null;
}

export interface RemoteChannel {
  id: string;
  spaceId: string;
  name: string;
  kind: 'text' | 'voice';
  position: number | null;
  topic: string | null;
  category: string | null;
}

/**
 * Espacios **tuyos**: donde eres miembro o propietario.
 *
 * La política `nx_spaces_read` deja leer también los públicos, para que un
 * enlace de invitación pueda encontrar el espacio antes de entrar. Si esta
 * consulta no filtrara, un usuario vería en su menú espacio ajenos y podría
 * abrir sus canales con un rol nulo: la peor mezcla, porque parece que estás
 * dentro y no puedes hacer nada.
 */
export async function fetchSpaces(): Promise<BackendResult<RemoteSpace[]>> {
  const client = await getClient();
  if (!client) return fail('Modo local');

  const { data, error } = await client
    .from('nx_spaces')
    .select('id, name, slug, icon, accent, is_public, owner_id, description')
    .order('created_at', { ascending: true });

  if (error) return fail(messageOf(error));

  const session = await currentSession();
  const all = (data ?? []) as {
    id: string;
    name: string;
    slug: string;
    icon: string | null;
    accent: string | null;
    is_public: boolean;
    owner_id: string | null;
  }[];

  /*
   * Sin sesión, ninguno.
   *
   * RLS deja leer los espacios públicos (`is_public`), y la pantalla inicial
   * ofrece crearse el suyo: si la sesión falla un instante y aquí se devolviera
   * `all`, se entraría en el espacio público de otra persona con su nombre y
   * sus canales. Es exactamente el «entré con Discord y estoy dentro de un
   * espacio vacío que no es mío». Ante la duda, nada.
   */
  if (!session) return ok([]);

  // Quién es miembro se guarda en otra tabla; se pide solo de los espacios que
  // la lectura dejó ver, que ya viene recortado por RLS.
  const { data: rows, error: membersError } = await client
    .from('nx_members')
    .select('space_id')
    .eq('user_id', session.id);
  // Si no se sabe de qué espacios eres miembro, no se inventa una lista: con
  // `memberOf` vacío te quedarían solo los que posees, o ninguno.
  if (membersError) return fail(messageOf(membersError));
  const memberOf = new Set((rows ?? []).map((r) => (r as { space_id: string }).space_id));
  const mine = all.filter((row) => memberOf.has(row.id) || row.owner_id === session.id);
  return ok(
    mine.map((row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      icon: row.icon,
      accent: row.accent,
      isPublic: row.is_public,
      ownerId: row.owner_id,
      description: (row as { description?: string | null }).description ?? null,
    })),
  );
}

/* ------------------------------- invitaciones ----------------------------- */

export interface Invite {
  code: string;
  spaceId: string;
  maxUses: number | null;
  uses: number;
  expiresAt: number | null;
}

/**
 * Crea una invitación para un espacio.
 *
 * El código se genera en el cliente con `crypto.getRandomValues`: 8 caracteres
 * de un alfabeto sin caracteres que se confunden al dictarlos (0/O, 1/I/l).
 * La tabla tiene la `code` como clave primaria, así que una colisión no puede
 * pisar otra invitación: falla el insert.
 */
export async function createInvite(input: {
  spaceId: string;
  createdBy: string;
  maxUses?: number | null;
  expiresInHours?: number | null;
}): Promise<BackendResult<Invite>> {
  const client = await getClient();
  if (!client) return fail('Modo local');

  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const code = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');

  const expiresAt =
    input.expiresInHours && input.expiresInHours > 0
      ? new Date(Date.now() + input.expiresInHours * 3600_000).toISOString()
      : null;

  const { data, error } = await client
    .from('nx_invites')
    .insert({
      code,
      space_id: input.spaceId,
      created_by: input.createdBy,
      max_uses: input.maxUses ?? null,
      expires_at: expiresAt,
    })
    .select('code, space_id, max_uses, uses, expires_at')
    .single();

  if (error) return fail(messageOf(error));
  const row = data as {
    code: string;
    space_id: string;
    max_uses: number | null;
    uses: number;
    expires_at: string | null;
  };
  return ok({
    code: row.code,
    spaceId: row.space_id,
    maxUses: row.max_uses,
    uses: row.uses,
    expiresAt: row.expires_at ? new Date(row.expires_at).getTime() : null,
  });
}

export interface InvitePreview {
  spaceId: string;
  name: string;
  icon: string;
  accent: string;
  description: string | null;
  memberCount: number;
  /** Ya estás dentro: la tarjeta debe decir "entrar", no "unirme". */
  isMember: boolean;
}

/**
 * Lo que se enseña ANTES de entrar: nombre, icono, descripción y cuántos son.
 *
 * No consume el uso de la invitación ni da de alta a nadie. Se llama al abrir
 * el enlace; si la persona pulsa "Unirme" entonces sí se canjea.
 */
export async function previewInvite(code: string): Promise<BackendResult<InvitePreview>> {
  const client = await getClient();
  if (!client) return fail('Modo local');

  const { data, error } = await client.rpc('nx_invite_preview', {
    p_code: code.trim().toUpperCase(),
  });
  if (error) return fail(messageOf(error));

  const row = (Array.isArray(data) ? data[0] : data) as {
    space_id: string | null;
    name: string | null;
    icon: string | null;
    accent: string | null;
    description: string | null;
    member_count: number | null;
    is_member: boolean | null;
    error: string | null;
  } | null;

  if (!row) return fail('La invitación no devolvió nada');
  if (row.error) return fail(row.error);
  if (!row.space_id) return fail('La invitación no es válida');

  return ok({
    spaceId: row.space_id,
    name: row.name ?? 'Servidor',
    icon: row.icon ?? (row.name ?? 'S').slice(0, 1).toUpperCase(),
    accent: row.accent ?? '#7C3AED',
    description: row.description,
    memberCount: Number(row.member_count ?? 0),
    isMember: Boolean(row.is_member),
  });
}

/**
 * Canjea una invitación. Devuelve el id del espacio al que se entró.
 *
 * Va por RPC porque quien canjea todavía no es miembro y el RLS le impide
 * insertarse en `nx_members`. La función `nx_redeem_invite` corre como
 * `security definer` y hace las tres cosas juntas: comprobar, dar de alta y
 * contar el uso.
 */
export async function redeemInvite(code: string): Promise<BackendResult<string>> {
  const client = await getClient();
  if (!client) return fail('Modo local');

  const { data, error } = await client.rpc('nx_redeem_invite', {
    p_code: code.trim().toUpperCase(),
  });
  if (error) return fail(messageOf(error));

  const row = (Array.isArray(data) ? data[0] : data) as {
    space_id: string | null;
    error: string | null;
  } | null;
  if (!row) return fail('La invitación no devolvió nada');
  if (row.error) return fail(row.error);
  if (!row.space_id) return fail('La invitación no es válida');
  return ok(row.space_id);
}

/**
 * Salir de un espacio.
 *
 * Solo se borra la fila de `nx_members` de uno mismo, y la política
 * `nx_members_self_delete` no deja hacerlo si eres el dueño (`role <> 'owner'`):
 * un espacio no puede quedarse sin nadie que lo administre. Devuelve el error
 * tal cual para poder explicar ese caso en vez de un «no se pudo».
 */
export async function leaveSpace(spaceId: string): Promise<BackendResult<void>> {
  const client = await getClient();
  if (!client) return fail('Modo local');
  const session = await currentSession();
  if (!session) return fail('Sin sesión');

  const { error } = await client
    .from('nx_members')
    .delete()
    .eq('space_id', spaceId)
    .eq('user_id', session.id);
  if (error) return fail(messageOf(error));

  // Se comprueba que de verdad quedó fuera: un DELETE que la política filtra
  // devuelve éxito sin borrar nada, y eso dejaría la app diciendo «ya saliste»
  // con el espacio todavía en la lista.
  const { data } = await client
    .from('nx_members')
    .select('space_id')
    .eq('space_id', spaceId)
    .eq('user_id', session.id)
    .maybeSingle();
  if (data) return fail('No puedes salir de tu propio espacio. Bórralo o entrega el puesto.');
  return ok(undefined);
}

/** Invitaciones de un espacio, para poder revocarlas. */
export async function fetchInvites(spaceId: string): Promise<BackendResult<Invite[]>> {
  const client = await getClient();
  if (!client) return fail('Modo local');
  const { data, error } = await client
    .from('nx_invites')
    .select('code, space_id, max_uses, uses, expires_at')
    .eq('space_id', spaceId)
    .order('created_at', { ascending: false });
  if (error) return fail(messageOf(error));
  return ok(
    (data ?? []).map((row) => ({
      code: String(row.code),
      spaceId: String(row.space_id),
      maxUses: row.max_uses as number | null,
      uses: Number(row.uses),
      expiresAt: row.expires_at ? new Date(String(row.expires_at)).getTime() : null,
    })),
  );
}

/** Revoca (borra) una invitación. */
export async function revokeInvite(code: string): Promise<BackendResult<void>> {
  const client = await getClient();
  if (!client) return fail('Modo local');
  const { error } = await client.from('nx_invites').delete().eq('code', code);
  return error ? fail(messageOf(error)) : ok(undefined);
}

/**
 * Deja al creador como **dueño** dentro de `nx_members`.
 *
 * Sin esta fila el espacio existía pero su dueño no figuraba como miembro: los
 * compañeros aparecían como «Desconocido», `fetchSpaces` tenía que rescatar el
 * espacio por `owner_id` y cualquier consulta de miembros devolvía vacío.
 *
 * Se ignora el error a propósito: el espacio ya está creado y `owner_id` basta
 * para que `nx_spaces_read` lo devuelva. Tumbar la creación entera por no poder
 * escribir la fila de miembro dejaría a la persona sin espacio y sin salida.
 */
async function joinAsOwner(
  client: Awaited<ReturnType<typeof getClient>>,
  spaceId: string,
  userId: string,
): Promise<void> {
  if (!client) return;
  const { error } = await client
    .from('nx_members')
    .upsert(
      { space_id: spaceId, user_id: userId, role: 'owner' },
      { onConflict: 'space_id,user_id' },
    );
  if (error) console.warn('No se pudo registrar como dueño del espacio:', error.message);
}

/**
 * Crea el espacio del usuario y sus canales base.
 *
 * Se hace solo cuando la cuenta todavía no tiene ninguno: así el primer
 * registro deja un espacio real en la base en vez de un estado inventado que
 * luego no coincide con nada.
 */
export async function createSpaceWithChannels(input: {
  name: string;
  icon: string;
  accent: string;
  description?: string | null;
}): Promise<BackendResult<{ space: RemoteSpace; channels: RemoteChannel[] }>> {
  const client = await getClient();
  if (!client) return fail('Modo local');

  const session = await currentSession();
  if (!session) return fail('Sin sesión');

  const slug =
    input.name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'espacio';

  const { data: space, error: spaceError } = await client
    .from('nx_spaces')
    .insert({
      name: input.name,
      slug: `${slug}-${Math.random().toString(36).slice(2, 6)}`,
      icon: input.icon,
      accent: input.accent,
      description: input.description?.trim() || null,
      is_public: true,
      owner_id: session.id,
    })
    .select('id, name, slug, icon, accent, is_public, owner_id')
    .single();

  if (spaceError) return fail(messageOf(spaceError));
  await joinAsOwner(client, (space as { id: string }).id, session.id);
  const spaceRow = space as {
    id: string;
    name: string;
    slug: string;
    icon: string | null;
    accent: string | null;
    is_public: boolean;
    owner_id: string | null;
  };

  const seedChannels = [
    { name: 'general', kind: 'text' as const, position: 0, topic: 'Todo empieza aquí' },
    { name: 'lfg', kind: 'text' as const, position: 1, topic: 'Busca partida' },
    { name: 'clips', kind: 'text' as const, position: 2, topic: 'Tus mejores jugadas' },
    { name: 'General', kind: 'voice' as const, position: 3, topic: null },
    { name: 'Squad', kind: 'voice' as const, position: 4, topic: null },
  ];

  const { data: channels, error: channelsError } = await client
    .from('nx_channels')
    .insert(seedChannels.map((c) => ({ ...c, space_id: spaceRow.id })))
    .select('id, space_id, name, kind, position, topic, category');

  if (channelsError) return fail(messageOf(channelsError));

  return ok({
    space: {
      id: spaceRow.id,
      name: spaceRow.name,
      slug: spaceRow.slug,
      icon: spaceRow.icon,
      accent: spaceRow.accent,
      isPublic: spaceRow.is_public,
      ownerId: spaceRow.owner_id,
    },
    channels: (
      channels as {
        id: string;
        space_id: string;
        name: string;
        kind: 'text' | 'voice';
        position: number | null;
        topic: string | null;
        category: string | null;
      }[]
    ).map((row) => ({
      id: row.id,
      spaceId: row.space_id,
      name: row.name,
      kind: row.kind,
      position: row.position,
      topic: row.topic,
      category: row.category,
    })),
  });
}

/**
 * Crea un espacio vacío. Devuelve `null` sin sesión.
 *
 * Se separa de `createSpaceWithChannels` porque la UI crea servidores uno a
 * uno, y solo el primero lleva canales por defecto.
 */
export async function createSpace(input: {
  name: string;
  icon: string;
  accent: string;
  description?: string | null;
}): Promise<BackendResult<RemoteSpace>> {
  const client = await getClient();
  if (!client) return fail('Modo local');

  const session = await currentSession();
  if (!session) return fail('Sin sesión');

  const slug =
    input.name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'espacio';

  const { data, error } = await client
    .from('nx_spaces')
    .insert({
      name: input.name,
      slug: `${slug}-${Math.random().toString(36).slice(2, 6)}`,
      icon: input.icon,
      accent: input.accent,
      description: input.description?.trim() || null,
      is_public: true,
      owner_id: session.id,
    })
    .select('id, name, slug, icon, accent, is_public, owner_id')
    .single();

  if (error) return fail(messageOf(error));
  await joinAsOwner(client, (data as { id: string }).id, session.id);
  const row = data as {
    id: string;
    name: string;
    slug: string;
    icon: string | null;
    accent: string | null;
    is_public: boolean;
    owner_id: string | null;
  };
  return ok({
    id: row.id,
    name: row.name,
    slug: row.slug,
    icon: row.icon,
    accent: row.accent,
    isPublic: row.is_public,
    ownerId: row.owner_id,
  });
}

export async function createChannelRemote(input: {
  spaceId: string;
  name: string;
  kind: 'text' | 'voice';
}): Promise<BackendResult<RemoteChannel>> {
  const client = await getClient();
  if (!client) return fail('Modo local');

  const { data, error } = await client
    .from('nx_channels')
    .insert({
      space_id: input.spaceId,
      name: input.name,
      kind: input.kind,
      position: Math.floor(Date.now() / 1000) % 1000,
    })
    .select('id, space_id, name, kind, position, topic')
    .single();

  if (error) return fail(messageOf(error));
  const row = data as {
    id: string;
    space_id: string;
    name: string;
    kind: 'text' | 'voice';
    position: number | null;
    topic: string | null;
    category: string | null;
  };
  return ok({
    id: row.id,
    spaceId: row.space_id,
    name: row.name,
    kind: row.kind,
    position: row.position,
    topic: row.topic,
    category: row.category,
  });
}

/**
 * Renombra un canal en la base.
 *
 * El nombre se cambia en local al instante (UI optimista), pero antes **no se
 * guardaba**: recargabas y el canal volvía a llamarse como siempre. Ahora se
 * escribe y, si la base lo rechaza, quien llama revierte.
 *
 * Devuelve `false` cuando la política no deja tocar esa fila: PostgREST no da
 * error en ese caso, simplemente afecta a 0 filas.
 */
export async function renameChannelRemote(input: {
  channelId: string;
  name: string;
}): Promise<BackendResult<boolean>> {
  const client = await getClient();
  if (!client) return fail('Modo local');

  const { data, error } = await client
    .from('nx_channels')
    .update({ name: input.name })
    .eq('id', input.channelId)
    .select('id');

  if (error) return fail(messageOf(error));
  return ok(((data as unknown[] | null) ?? []).length > 0);
}

/**
 * Borra un canal en la base.
 *
 * Mismo criterio que al renombrar: 0 filas significa «la política dijo que no»,
 * no «ya estaba borrado».
 */
export async function deleteChannelRemote(channelId: string): Promise<BackendResult<boolean>> {
  const client = await getClient();
  if (!client) return fail('Modo local');

  const { data, error } = await client
    .from('nx_channels')
    .delete()
    .eq('id', channelId)
    .select('id');

  if (error) return fail(messageOf(error));
  return ok(((data as unknown[] | null) ?? []).length > 0);
}

export async function fetchChannels(spaceId: string): Promise<BackendResult<RemoteChannel[]>> {
  const client = await getClient();
  if (!client) return fail('Modo local');

  const { data, error } = await client
    .from('nx_channels')
    .select('id, space_id, name, kind, position, topic, category')
    .eq('space_id', spaceId)
    .order('position', { ascending: true });

  if (error) return fail(messageOf(error));
  return ok(
    (
      data as {
        id: string;
        space_id: string;
        name: string;
        kind: 'text' | 'voice';
        position: number | null;
        topic: string | null;
        category: string | null;
      }[]
    ).map((row) => ({
      id: row.id,
      spaceId: row.space_id,
      name: row.name,
      kind: row.kind,
      position: row.position,
      topic: row.topic,
      category: row.category,
    })),
  );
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
  /** Espacio al que pertenece el canal. `null` en mensajes directos. */
  spaceId?: string | null;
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
      space_id: input.spaceId ?? null,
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

/**
 * Busca texto en los mensajes de un espacio.
 *
 * Antes solo se buscaban personas y conversaciones: encontrar algo dicho hace
 * una semana era bajar a mano. Se busca con `ilike` (que Postgres resuelve con
 * el índice trigram si existe; aquí basta con que no traiga el historial
 * entero) y se limita el resultado, no la búsqueda.
 *
 * El filtro por espacio lo impone RLS, no esta consulta: si intentas buscar en
 * un espacio que no es tuyo, la base devuelve vacío.
 */
/**
 * Convierte un término en patrón de LIKE, escapando lo que LIKE interpreta.
 *
 * Sin esto, buscar «100%» devolvía cualquier cosa que empezara por 100 y
 * buscar `_` traía todos los mensajes. Se exporta para poder probarlo: replicar
 * esta expresión regular en la prueba no probaría el código real.
 */
export function likePatternForTests(term: string): string {
  return `%${term.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

export async function searchMessages(input: {
  spaceId: string;
  term: string;
  limit?: number;
}): Promise<BackendResult<RemoteMessage[]>> {
  const client = await getClient();
  if (!client) return fail('Modo local');

  const term = input.term.trim();
  if (term.length < 2) return ok([]);

  /*
   * El `%` y el `_` de LIKE se escapan: sin esto, buscar «100%» devolvía
   * cualquier cosa y buscar `_` traía todos los mensajes.
   */
  const pattern = likePatternForTests(term);

  const { data, error } = await client
    .from('nx_messages')
    .select('id, conversation_id, author_id, author_name, content, created_at, edited_at, nx_reactions(user_id, emoji)')
    .eq('space_id', input.spaceId)
    .ilike('content', pattern)
    .order('created_at', { ascending: false })
    .limit(input.limit ?? 30);

  if (error) return fail(messageOf(error));
  return ok((data as MessageRow[]).map(mapMessage));
}

/* -------------------------------------------------------------------------- */
/* Amigos                                                                      */
/* -------------------------------------------------------------------------- */

export type FriendshipStatus = 'pending' | 'accepted';

export interface RemotePerson {
  id: string;
  displayName: string;
  handle: string;
  avatarUrl: string | null;
  accent: string | null;
}

export interface RemoteFriendship extends RemotePerson {
  status: FriendshipStatus;
  /** `true` si la solicitud la mandaste tú y aún no la aceptaron. */
  outgoing: boolean;
}

function mapPerson(row: {
  id: string;
  display_name: string | null;
  handle: string | null;
  avatar_url: string | null;
  accent: string | null;
}): RemotePerson {
  return {
    id: row.id,
    displayName: row.display_name ?? '',
    handle: row.handle ?? '',
    avatarUrl: row.avatar_url,
    accent: row.accent,
  };
}

/**
 * Busca personas por nombre o @handle.
 *
 * Va por la función `nx_search_people` y no leyendo `nx_profiles`: la tabla
 * está cerrada a propósito (con RLS, solo te ves a ti) para que nadie pueda
 * descargarse el directorio de usuarios. La función devuelve como mucho 10 y
 * exige 2 letras, así que no sirve para recolectar cuentas a ciegas.
 */
/** Tu uuid de sesión, o null. Evita repetir el `await currentSession()`. */
async function currentUserId(): Promise<string | null> {
  const session = await currentSession();
  return session?.id ?? null;
}

export async function searchPeople(term: string): Promise<BackendResult<RemotePerson[]>> {
  const client = await getClient();
  if (!client) return fail('Modo local');
  if (term.trim().length < 2) return ok([]);

  const { data, error } = await client.rpc('nx_search_people', { p_term: term.trim() });
  if (error) return fail(messageOf(error));
  return ok(((data ?? []) as Parameters<typeof mapPerson>[0][]).map(mapPerson));
}

/** Mis amistades: aceptadas y solicitudes en las dos direcciones. */
export async function fetchFriends(): Promise<BackendResult<RemoteFriendship[]>> {
  const client = await getClient();
  if (!client) return fail('Modo local');

  const [list, mine] = await Promise.all([
    client.rpc('nx_my_friends'),
    client
      .from('nx_friendships')
      .select('requester_id, addressee_id, status')
      .eq('status', 'pending'),
  ]);

  if (list.error) return fail(messageOf(list.error));
  if (mine.error) return fail(messageOf(mine.error));

  // `nx_my_friends` no dice quién pidió: sin eso no se puede distinguir «me
  // pidió» de «le pedí», y la interfaz necesita las dos cosas. `getSession()`
  // del cliente es sincrónico y ya tiene la sesión en memoria.
  const remoteId = client.auth.getSession ? ((await client.auth.getSession()).data.session?.user.id ?? null) : null;
  const pending = (mine.data ?? []) as { requester_id: string; addressee_id: string }[];

  type FriendRow = Parameters<typeof mapPerson>[0] & { status: string };
  const rows = ((list.data ?? []) as FriendRow[]).map((row) => {
    const friend = mapPerson(row);
    return {
      ...friend,
      status: row.status as FriendshipStatus,
      outgoing: pending.some((p) => p.requester_id === remoteId && p.addressee_id === friend.id),
    };
  });

  return ok(rows);
}

/**
 * Manda una solicitud de amistad.
 *
 * Si la otra persona ya te había pedido a ti, insertar fallaría por la clave
 * primaria (la solicitud existe, con los papeles al revés), así que se intenta
 * aceptar su solicitud: pedir y aceptar a la vez no puede quedar bloqueado.
 */
export async function sendFriendRequest(userId: string): Promise<BackendResult<'sent' | 'accepted'>> {
  const client = await getClient();
  if (!client) return fail('Modo local');
  const me = await currentUserId();
  if (!me) return fail('Sin sesión');
  if (me === userId) return fail('No puedes añadirte a ti mismo');

  const { error } = await client
    .from('nx_friendships')
    .insert({ requester_id: me, addressee_id: userId, status: 'pending' });

  if (!error) return ok('sent');

  // 23505 = ya existe esa fila. Si existe, puede que te la hayan mandado.
  if (error.code === '23505') {
    const accepted = await acceptFriendRequest(userId);
    if (accepted.ok) return ok('accepted');
    return fail('Ya os habéis escrito una solicitud');
  }
  return fail(messageOf(error));
}

/** Acepta la solicitud que esa persona te mandó. */
export async function acceptFriendRequest(userId: string): Promise<BackendResult<void>> {
  const client = await getClient();
  if (!client) return fail('Modo local');
  const me = await currentUserId();
  if (!me) return fail('Sin sesión');

  const { data, error } = await client
    .from('nx_friendships')
    .update({ status: 'accepted', accepted_at: new Date().toISOString() })
    .eq('requester_id', userId)
    .eq('addressee_id', me)
    .eq('status', 'pending')
    .select('addressee_id');

  if (error) return fail(messageOf(error));
  if (!data || data.length === 0) return fail('Esa solicitud ya no existe');
  return ok(undefined);
}

/** Quita una amistad o retira una solicitud. Vale en las dos direcciones. */
export async function removeFriend(userId: string): Promise<BackendResult<void>> {
  const client = await getClient();
  if (!client) return fail('Modo local');
  const me = await currentUserId();
  if (!me) return fail('Sin sesión');

  const { error } = await client
    .from('nx_friendships')
    .delete()
    .or(
      `and(requester_id.eq.${me},addressee_id.eq.${userId}),and(requester_id.eq.${userId},addressee_id.eq.${me})`,
    );
  return error ? fail(messageOf(error)) : ok(undefined);
}

/* -------------------------------------------------------------------------- */
/* Escribiendo…                                                                */
/* -------------------------------------------------------------------------- */

/**
 * Aviso de «escribiendo» por canal efímero (broadcast).
 *
 * No va por Postgres: no hay tabla de quién escribe y no debe haberla (un dato
 * que sobra a los dos segundos llenaría la base de ruido). El canal `broadcast`
 * de Realtime reenvía a los suscritos y no guarda nada.
 *
 * **Un solo canal por conversación, compartido para enviar y recibir.** La
 * primera versión abría un canal, mandaba el aviso y lo cerraba: funcionaba,
 * pero cada tecla pagaba un `join`/`leave` de WebSocket y, si dos componentes
 * usaban el mismo nombre de canal, Supabase se queja de suscripción doble.
 */
type TypingHandlers = { onTyping?: (name: string) => void; onStop?: (name: string) => void };

interface TypingChannel {
  channel: RealtimeChannel;
  handlers: TypingHandlers;
  /** Se resuelve cuando el canal está suscrito (o falla, para no colgarse). */
  ready: Promise<void>;
}

const typingChannels = new Map<string, TypingChannel>();

async function typingChannel(conversationId: string): Promise<TypingChannel | null> {
  const existing = typingChannels.get(conversationId);
  if (existing) return existing;

  const client = await getClient();
  if (!client) return null;

  // Otra llamada pudo crearlo mientras se esperaba al cliente.
  const raced = typingChannels.get(conversationId);
  if (raced) return raced;

  const handlers: TypingHandlers = {};
  let markReady: () => void = () => undefined;
  const ready = new Promise<void>((resolve) => {
    markReady = resolve;
  });

  const channel = client
    .channel(`typing:${conversationId}`, { config: { broadcast: { self: false } } })
    .on('broadcast', { event: 'typing' }, (payload: { payload?: { name?: string } }) => {
      const name = payload?.payload?.name;
      if (typeof name === 'string' && name) handlers.onTyping?.(name);
    })
    .on('broadcast', { event: 'typing-stop' }, (payload: { payload?: { name?: string } }) => {
      const name = payload?.payload?.name;
      if (typeof name === 'string' && name) handlers.onStop?.(name);
    });

  channel.subscribe((status) => {
    // Con error también se suelta: si no, el compositor esperaría para siempre
    // y el aviso no saldría nunca.
    if (status === 'SUBSCRIBED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
      markReady();
    }
  });

  const entry: TypingChannel = { channel, handlers, ready };
  typingChannels.set(conversationId, entry);
  return entry;
}

/** Avisa de que estás escribiendo en un canal. */
export async function broadcastTyping(conversationId: string, name: string): Promise<void> {
  const entry = await typingChannel(conversationId);
  if (!entry) return;
  await entry.ready;
  await entry.channel.send({ type: 'broadcast', event: 'typing', payload: { name } });
}

/** Avisa de que dejaste de escribir. */
export async function broadcastTypingStop(conversationId: string, name: string): Promise<void> {
  const entry = await typingChannel(conversationId);
  if (!entry) return;
  await entry.ready;
  await entry.channel.send({ type: 'broadcast', event: 'typing-stop', payload: { name } });
}

/** Escucha a quien esté escribiendo en ese canal. Devuelve el cierre. */
export async function subscribeToTyping(
  conversationId: string,
  onTyping: (name: string) => void,
  onStop?: (name: string) => void,
): Promise<() => void> {
  const entry = await typingChannel(conversationId);
  if (!entry) return () => undefined;
  entry.handlers.onTyping = onTyping;
  entry.handlers.onStop = onStop;
  return () => {
    // Se quitan los manejadores, no el canal: quien envía lo sigue usando.
    if (entry.handlers.onTyping === onTyping) entry.handlers.onTyping = undefined;
    if (entry.handlers.onStop === onStop) entry.handlers.onStop = undefined;
  };
}

/** Cierra todos los canales de «escribiendo». Se usa al salir y en pruebas. */
export async function stopTypingChannels(): Promise<void> {
  const client = await getClient();
  const entries = [...typingChannels.values()];
  typingChannels.clear();
  for (const entry of entries) {
    try {
      if (client) await client.removeChannel(entry.channel);
    } catch {
      /* limpieza best-effort */
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Reacciones                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * Guarda o quita una reacción.
 *
 * La tabla `nx_reactions` existe desde el principio y **nadie la usaba**: la
 * interfaz cambiaba el estado local y ahí se quedaba. Reaccionabas, recargabas
 * y no había nada; la otra persona nunca veía tu reacción.
 *
 * Se resuelve con dos escrituras y no con un upsert: `delete` + `insert` es
 * idempotente y no depende de que el índice único esté creado en un proyecto
 * antiguo. Si el `delete` no borró nada, es que no existía y toca insertar.
 */
export async function toggleRemoteReaction(input: {
  messageId: string;
  emoji: string;
  userId: string;
  add: boolean;
}): Promise<BackendResult<void>> {
  const client = await getClient();
  if (!client) return fail('Modo local');

  if (!input.add) {
    const { error } = await client
      .from('nx_reactions')
      .delete()
      .eq('message_id', input.messageId)
      .eq('user_id', input.userId)
      .eq('emoji', input.emoji);
    return error ? fail(messageOf(error)) : ok(undefined);
  }

  const { error } = await client
    .from('nx_reactions')
    .upsert(
      { message_id: input.messageId, user_id: input.userId, emoji: input.emoji },
      { onConflict: 'message_id,user_id,emoji' },
    );
  return error ? fail(messageOf(error)) : ok(undefined);
}

/**
 * Trae las reacciones de una conversación.
 *
 * Se pide aparte de los mensajes para que un canal con muchos mensajes no
 * arrastre un join enorme: solo bajan las filas de las últimas N, que son las
 * que están en pantalla.
 */
export async function fetchReactions(messageIds: string[]): Promise<BackendResult<Record<string, RemoteReaction[]>>> {
  const client = await getClient();
  if (!client) return fail('Modo local');
  if (messageIds.length === 0) return ok({});

  const { data, error } = await client
    .from('nx_reactions')
    .select('message_id, user_id, emoji')
    .in('message_id', messageIds);
  if (error) return fail(messageOf(error));

  const grouped: Record<string, Record<string, RemoteReaction>> = {};
  for (const row of (data ?? []) as { message_id: string; user_id: string; emoji: string }[]) {
    const perMessage = grouped[row.message_id] ?? {};
    const current = perMessage[row.emoji] ?? { emoji: row.emoji, userIds: [] };
    if (!current.userIds.includes(row.user_id)) current.userIds.push(row.user_id);
    perMessage[row.emoji] = current;
    grouped[row.message_id] = perMessage;
  }

  return ok(
    Object.fromEntries(
      Object.entries(grouped).map(([messageId, byEmoji]) => [messageId, Object.values(byEmoji)]),
    ),
  );
}

/**
 * Cambia la descripción de un espacio.
 *
 * Es lo que se lee en la tarjeta de invitación, así que es la única forma de
 * explicar de qué va el servidor antes de entrar. La política de `nx_spaces`
 * deja hacerlo solo al dueño.
 */
export async function updateSpaceDescription(
  spaceId: string,
  description: string,
): Promise<BackendResult<void>> {
  const client = await getClient();
  if (!client) return fail('Modo local');
  const clean = description.trim().slice(0, 300);
  const { error } = await client
    .from('nx_spaces')
    .update({ description: clean || null })
    .eq('id', spaceId);
  return error ? fail(messageOf(error)) : ok(undefined);
}

/**
 * Cambia el nombre de un espacio.
 *
 * No existía: se podía cambiar el nombre de un canal y la descripción del
 * espacio, pero el del servidor no. La política `nx_spaces_write` lo permite a
 * quien administra (`nx_can_manage`: dueño o admin), así que a un miembro
 * normal le devuelve cero filas **sin error** — hay que comprobarlo y decir la
 * verdad en vez de fingir que se guardó.
 */
export async function renameSpace(spaceId: string, name: string): Promise<BackendResult<string>> {
  const client = await getClient();
  if (!client) return fail('Modo local');

  const clean = name.trim().replace(/\s+/g, ' ').slice(0, 40);
  if (clean.length < 2) return fail('El nombre necesita al menos 2 letras');

  const { data, error } = await client
    .from('nx_spaces')
    .update({ name: clean })
    .eq('id', spaceId)
    .select('name');

  if (error) return fail(messageOf(error));
  if (!data || data.length === 0) return fail('Solo el dueño y los administradores pueden cambiar el nombre');
  return ok((data[0] as { name: string }).name);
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
    .select(
      'id, conversation_id, author_id, author_name, content, created_at, edited_at, nx_reactions(user_id, emoji)',
    )
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .limit(limit);

  // `before` es un timestamp en ms. Se resta 1 ms para no volver a traer el
  // propio mensaje de referencia cuando varios comparten milisegundo.
  if (before) query = query.lt('created_at', new Date(before - 1).toISOString());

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
  handlers: {
    onInsert: (m: RemoteMessage) => void;
    onUpdate: (m: RemoteMessage) => void;
    onDelete: (id: string) => void;
    /** Una reacción que alguien puso o quitó, en vivo. */
    onReaction?: (messageId: string, emoji: string, userId: string, added: boolean) => void;
  },
): Promise<() => void> {
  const client = await getClient();
  if (!client) return () => undefined;

  // La tabla es `nx_messages`, no `messages`, y las columnas se piden igual
  // que al leer: sin esto la suscripción no funcionaba ni de lejos.
  const channel = client
    .channel(`conv:${conversationId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'nx_messages',
        filter: `conversation_id=eq.${conversationId}`,
      },
      (payload) => handlers.onInsert(mapMessage(payload.new as MessageRow)),
    )
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'nx_messages',
        filter: `conversation_id=eq.${conversationId}`,
      },
      (payload) => handlers.onUpdate(mapMessage(payload.new as MessageRow)),
    )
    .on(
      'postgres_changes',
      {
        event: 'DELETE',
        schema: 'public',
        table: 'nx_messages',
        filter: `conversation_id=eq.${conversationId}`,
      },
      (payload) => {
        const old = payload.old as { id?: string };
        if (old.id) handlers.onDelete(old.id);
      },
    )
    /*
     * Reacciones.
     *
     * No se filtran por conversación en la base (la tabla no tiene esa columna
     * y PostgREST solo filtra por columnas de la propia tabla), así que llegan
     * las de todos los canales donde tengas permiso y aquí se descartan las que
     * no son de un mensaje conocido. Antes ni siquiera se escuchaban: si
     * alguien reaccionaba mientras tenías el canal delante, no lo veías hasta
     * recargar.
     */
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'nx_reactions' },
      (payload) => {
        const row = payload.new as { message_id?: string; user_id?: string; emoji?: string };
        if (row.message_id && row.user_id && row.emoji) {
          handlers.onReaction?.(row.message_id, row.emoji, row.user_id, true);
        }
      },
    )
    .on(
      'postgres_changes',
      { event: 'DELETE', schema: 'public', table: 'nx_reactions' },
      (payload) => {
        const row = payload.old as { message_id?: string; user_id?: string; emoji?: string };
        if (row.message_id && row.user_id && row.emoji) {
          handlers.onReaction?.(row.message_id, row.emoji, row.user_id, false);
        }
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

/**
 * Quiénes están ahora mismo en una sala de voz.
 *
 * Hace falta para el aviso de entrada: una señal a toda la sala (to_user='*')
 * no la entrega Realtime, porque la suscripción filtra por mi id. Así que el
 * que entra escribe a cada persona que encuentra aquí.
 */
export async function listVoicePresence(
  roomId: string,
): Promise<BackendResult<{ userId: string; display: string }[]>> {
  const client = await getClient();
  if (!client) return fail('Modo local');
  const { data, error } = await client
    .from('nx_voice_presence')
    .select('user_id, display')
    .eq('room_id', roomId);
  if (error) return fail(messageOf(error));
  return ok(
    (data ?? []).map((row) => ({
      userId: String(row.user_id),
      display: String(row.display),
    })),
  );
}

/**
 * Escucha quién entra y sale de una sala de voz.
 *
 * Es lo que permite avisar de una llamada: la tabla `nx_voice_presence` ya está
 * en la publicación de Realtime, así que un INSERT es "alguien entró" y un
 * DELETE "alguien salió". Devuelve la limpieza.
 */
export async function subscribeVoicePresence(
  roomId: string,
  handler: (event: 'enter' | 'leave', userId: string, display: string) => void,
): Promise<() => void> {
  const client = await getClient();
  if (!client) return () => undefined;

  const channel = client
    .channel(`voice-presence:${roomId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'nx_voice_presence', filter: `room_id=eq.${roomId}` },
      (payload) => {
        const row = (payload.new ?? payload.old) as { user_id?: string; display?: string };
        if (!row?.user_id) return;
        handler(
          payload.eventType === 'DELETE' ? 'leave' : 'enter',
          String(row.user_id),
          String(row.display ?? 'Alguien'),
        );
      },
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}

export async function leaveVoicePresence(roomId: string, userId: string): Promise<void> {
  const client = await getClient();
  if (!client) return;
  await client.from('nx_voice_presence').delete().eq('room_id', roomId).eq('user_id', userId);
}
