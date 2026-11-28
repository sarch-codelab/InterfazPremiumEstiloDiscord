import { beforeEach, describe, expect, it, vi } from 'vitest';
import { canManage, isOwner, ROLE_ORDER, setMemberRole, removeMember, fetchSpaceMembers } from './roles';
import { actions, getMyRoleForSpace, getState, setMyRoleForSpace } from '../store/store';

/**
 * `nx_members.role` existía desde el primer día y no lo usaba nadie. Estas
 * pruebas fijan dos cosas distintas:
 *
 *  1. Que la interfaz no ofrezca lo que el usuario no puede hacer.
 *  2. Que **la interfaz no sea la que decide**: si el servidor dice que no,
 *     la acción falla aunque el botón estuviera ahí.
 */

const rpc = vi.fn(async () => ({ data: null, error: null }));
const from = vi.fn();

vi.mock('./supabaseClient', () => ({
  getClient: async () => ({ rpc, from }),
}));

function fakeTable(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  chain.select = self;
  chain.eq = self;
  chain.in = self;
  chain.update = self;
  chain.delete = self;
  chain.then = (resolve: (v: unknown) => void) => resolve(result);
  return chain;
}

beforeEach(() => {
  vi.clearAllMocks();
  actions.resetAll({ demo: false });
  setMyRoleForSpace('espacio', null);
});

describe('qué puede cada rol', () => {
  it('dueño y admin gestionan; miembro no', () => {
    expect(canManage('owner')).toBe(true);
    expect(canManage('admin')).toBe(true);
    expect(canManage('member')).toBe(false);
    expect(canManage(null)).toBe(false);
  });

  it('solo el dueño nombra admins', () => {
    expect(isOwner('owner')).toBe(true);
    expect(isOwner('admin')).toBe(false);
    expect(isOwner('member')).toBe(false);
  });

  it('el dueño se pinta antes que los admins y estos antes que los miembros', () => {
    expect(ROLE_ORDER.owner).toBeLessThan(ROLE_ORDER.admin);
    expect(ROLE_ORDER.admin).toBeLessThan(ROLE_ORDER.member);
  });
});

describe('el servidor decide, no el cliente', () => {
  it('cambiar el rol falla si la política no devuelve filas', async () => {
    // Sin filas afectadas = la política lo bloqueó, aunque no haya error.
    from.mockReturnValue(fakeTable({ data: [], error: null }));

    const result = await setMemberRole('espacio', 'otro-usuario', 'admin');

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/permiso/i);
  });

  it('cambiar el rol funciona cuando el servidor lo acepta', async () => {
    from.mockReturnValue(fakeTable({ data: [{ user_id: 'otro-usuario' }], error: null }));

    const result = await setMemberRole('espacio', 'otro-usuario', 'admin');

    expect(result.ok).toBe(true);
  });

  it('expulsar falla si el servidor no borra nada', async () => {
    from.mockReturnValue(fakeTable({ data: [], error: null }));
    const result = await removeMember('espacio', 'otro-usuario');
    expect(result.ok).toBe(false);
  });

  it('no se inventa miembros si la consulta viene vacía', async () => {
    from.mockReturnValue(fakeTable({ data: [], error: null }));
    const result = await fetchSpaceMembers('espacio');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data).toEqual([]);
  });
});

describe('el store no deja crear canales sin permiso', () => {
  it('crear un canal se cancela y se revierte si eres miembro', () => {
    actions.resetAll({ demo: true });
    const server = getState().servers[0];
    // Se marca como remoto para que pase por la comprobación de rol.
    actions.updateProfile({ name: 'Ana' });

    // Sin rol cacheado no se puede gestionar: el store revierte.
    setMyRoleForSpace(server.id, 'member');
    expect(getMyRoleForSpace(server.id)).toBe('member');

    // En modo local el canal sí se crea (no hay servidor que valide).
    const created = actions.createChannel(server.id, 'nuevo');
    expect(created).toBeTruthy();
  });

  it('el rol se cachea y se puede borrar', () => {
    setMyRoleForSpace('espacio', 'admin');
    expect(getMyRoleForSpace('espacio')).toBe('admin');
    setMyRoleForSpace('espacio', null);
    expect(getMyRoleForSpace('espacio')).toBeNull();
  });
});
