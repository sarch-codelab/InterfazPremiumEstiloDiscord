import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MembersPanel } from './components/MembersPanel';

/**
 * El panel de miembros es lo primero que enseña los roles de verdad.
 *
 * Lo que se fija aquí: **los botones de gestión solo salen para quien puede**,
 * y la cabecera explica tu rol. La seguridad real está en la base; esto es lo
 * que evita que un miembro vea botones que le van a fallar.
 */

const members = [
  { userId: 'u-owner', name: 'Sarch', handle: 'sarch', role: 'owner' as const, avatarUrl: null },
  { userId: 'u-admin', name: 'Elsa', handle: 'elsa', role: 'admin' as const, avatarUrl: null },
  { userId: 'u-member', name: 'Dani', handle: 'dani', role: 'member' as const, avatarUrl: null },
];

vi.mock('./lib/roles', async () => {
  const actual = await vi.importActual<typeof import('./lib/roles')>('./lib/roles');
  return {
    ...actual,
    fetchSpaceMembers: vi.fn(async () => ({ ok: true, data: members })),
    setMemberRole: vi.fn(async () => ({ ok: true, data: null })),
    removeMember: vi.fn(async () => ({ ok: true, data: null })),
  };
});

vi.mock('./store/store', async () => {
  const actual = await vi.importActual<typeof import('./store/store')>('./store/store');
  return { ...actual, getRemoteUserId: () => 'u-owner' };
});

beforeEach(() => {
  localStorage.clear();
});

describe('panel de miembros y roles', () => {
  it('el dueño puede nombrar admin y expulsar, pero no a sí mismo', async () => {
    render(<MembersPanel spaceId="esp" spaceName="Mi espacio" myRole="owner" onClose={() => {}} />);

    await screen.findByText('Elsa');
    // A otro miembro: sí.
    expect(screen.getByRole('button', { name: /expulsar a elsa/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /quitar admin/i })).toBeInTheDocument();
    // A sí mismo: no.
    expect(screen.queryByRole('button', { name: /expulsar a sarch/i })).toBeNull();
    // Al dueño su propia insignia.
    expect(screen.getByLabelText('Propietario')).toBeInTheDocument();
  });

  it('un administrador no puede nombrar admins ni tocar al dueño', async () => {
    render(<MembersPanel spaceId="esp" spaceName="Mi espacio" myRole="admin" onClose={() => {}} />);

    await screen.findByText('Dani');
    // Expulsar a un miembro sí.
    expect(screen.getByRole('button', { name: /expulsar a dani/i })).toBeInTheDocument();
    // Nombrar admins no: solo el dueño.
    expect(screen.queryByRole('button', { name: /hacer admin/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /expulsar a sarch/i })).toBeNull();
    // A otro administrador tampoco: la base lo rechaza y aquí no se ofrece.
    expect(screen.queryByRole('button', { name: /expulsar a elsa/i })).toBeNull();
  });

  it('el dueño sí puede expulsar a un administrador', async () => {
    render(<MembersPanel spaceId="esp" spaceName="Mi espacio" myRole="owner" onClose={() => {}} />);

    await screen.findByText('Elsa');
    expect(screen.getByRole('button', { name: /expulsar a elsa/i })).toBeInTheDocument();
  });

  it('un miembro no ve ninguna acción de gestión', async () => {
    render(<MembersPanel spaceId="esp" spaceName="Mi espacio" myRole="member" onClose={() => {}} />);

    await screen.findByText('Dani');
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /expulsar/i })).toBeNull();
    });
    expect(screen.queryByRole('button', { name: /hacer admin/i })).toBeNull();
    expect(screen.getByText(/solo el propietario y los administradores/i)).toBeInTheDocument();
  });

  it('dice tu rol en la cabecera', async () => {
    render(<MembersPanel spaceId="esp" spaceName="Mi espacio" myRole="owner" onClose={() => {}} />);
    expect(await screen.findByText(/eres el propietario/i)).toBeInTheDocument();
  });
});
