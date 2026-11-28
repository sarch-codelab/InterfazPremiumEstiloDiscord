/**
 * Roles dentro de un espacio.
 *
 * `nx_members.role` existía desde el primer día y **no lo usaba nadie**: ni la
 * interfaz sabía tu rol, ni el servidor comprobaba nada. Cualquiera que
 * conociera la API podía crear canales o borrar mensajes ajenos.
 *
 * La regla que manda: **el cliente no decide**. Esto solo sirve para no
 * enseñar botones que van a fallar. La comprobación real está en las políticas
 * de la base (`nx_role`, `nx_can_manage`, `nx_is_owner`), y ahí es donde se
 * demuestra: un no-miembro intentando borrar canales afecta a cero filas.
 */
import { resolveImageUrl } from './profile';
import { getClient } from './supabaseClient';

export type SpaceRole = 'owner' | 'admin' | 'member';

export interface SpaceMember {
  userId: string;
  name: string;
  handle: string;
  role: SpaceRole;
  avatarUrl: string | null;
}

/** Orden para pintar: primero el dueño, después admins, después el resto. */
export const ROLE_ORDER: Record<SpaceRole, number> = { owner: 0, admin: 1, member: 2 };

export const ROLE_LABEL: Record<SpaceRole, string> = {
  owner: 'Propietario',
  admin: 'Administrador',
  member: 'Miembro',
};

/** ¿Puede gestionar canales y el espacio? Dueño y admin. */
export function canManage(role: SpaceRole | null | undefined): boolean {
  return role === 'owner' || role === 'admin';
}

/** ¿Puede nombrar admins, expulsar admins o borrar el espacio? Solo el dueño. */
export function isOwner(role: SpaceRole | null | undefined): boolean {
  return role === 'owner';
}

export type RolesResult<T> = { ok: true; data: T } | { ok: false; error: string };

/**
 * Miembros del espacio, con su rol.
 *
 * Sale de `nx_members` unida a `nx_profiles` a mano porque Supabase no puede
 * hacer joins entre tablas con RLS distinta sin una función. Se pide en dos
 * pasos y se une en memoria; son pocos miembros y así no hay función nueva.
 */
export async function fetchSpaceMembers(spaceId: string): Promise<RolesResult<SpaceMember[]>> {
  const client = await getClient();
  if (!client) return { ok: false, error: 'Sin servidor configurado' };

  const { data: rows, error } = await client
    .from('nx_members')
    .select('user_id, role')
    .eq('space_id', spaceId);

  if (error) return { ok: false, error: error.message };
  if (!rows || rows.length === 0) return { ok: true, data: [] };

  const ids = rows.map((r) => (r as { user_id: string }).user_id);
  const { data: profiles, error: profilesError } = await client
    .from('nx_profiles')
    .select('id, display_name, handle, avatar_url')
    .in('id', ids);

  if (profilesError) return { ok: false, error: profilesError.message };

  const byId = new Map(
    (profiles ?? []).map((p) => [
      (p as { id: string }).id,
      p as { id: string; display_name: string | null; handle: string | null; avatar_url: string | null },
    ]),
  );

  // Las fotos viven en un bucket privado: `avatar_url` guarda la ruta, no una
  // URL usable. Sin firmarla, el panel enseñaba solo iniciales aunque la foto
  // existiera. Se firma en paralelo para no encadenar una petición por fila.
  const members = await Promise.all(
    rows.map(async (row) => {
      const { user_id: userId, role } = row as { user_id: string; role: string };
      const profile = byId.get(userId);
      return {
        userId,
        name: profile?.display_name ?? 'Jugador',
        handle: profile?.handle ?? '',
        role: (role === 'owner' || role === 'admin' ? role : 'member') as SpaceRole,
        avatarUrl: await resolveImageUrl(profile?.avatar_url),
      };
    }),
  );

  members.sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.name.localeCompare(b.name));
  return { ok: true, data: members };
}

/** Cambia el rol de otro miembro. Solo el dueño; el servidor lo verifica. */
export async function setMemberRole(
  spaceId: string,
  userId: string,
  role: 'admin' | 'member',
): Promise<RolesResult<null>> {
  const client = await getClient();
  if (!client) return { ok: false, error: 'Sin servidor configurado' };

  const { data, error } = await client
    .from('nx_members')
    .update({ role })
    .eq('space_id', spaceId)
    .eq('user_id', userId)
    .select('user_id');

  if (error) return { ok: false, error: error.message };
  // Sin filas afectadas no es éxito: es que la política te lo impidió.
  if (!data || data.length === 0) {
    return { ok: false, error: 'No tienes permiso para cambiar ese rol' };
  }
  return { ok: true, data: null };
}

/** Expulsa a un miembro. Devuelve error si el servidor no dejó. */
export async function removeMember(spaceId: string, userId: string): Promise<RolesResult<null>> {
  const client = await getClient();
  if (!client) return { ok: false, error: 'Sin servidor configurado' };

  const { data, error } = await client
    .from('nx_members')
    .delete()
    .eq('space_id', spaceId)
    .eq('user_id', userId)
    .select('user_id');

  if (error) return { ok: false, error: error.message };
  if (!data || data.length === 0) return { ok: false, error: 'No se pudo expulsar a ese miembro' };
  return { ok: true, data: null };
}

/**
 * Tu rol en un espacio.
 *
 * Se pregunta a la base, no se adivina en el cliente: si mañana un admin
 * cambia roles, este valor se refresca al recargar sin tocar nada más.
 */
export async function fetchMyRole(spaceId: string, userId: string): Promise<SpaceRole | null> {
  const client = await getClient();
  if (!client) return null;
  const { data, error } = await client.rpc('nx_role', { p_space: spaceId, p_user: userId });
  if (error) return null;
  const role = data as string | null;
  return role === 'owner' || role === 'admin' || role === 'member' ? role : null;
}
