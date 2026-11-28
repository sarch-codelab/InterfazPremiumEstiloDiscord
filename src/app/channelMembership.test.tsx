import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ChannelView } from './components/ChannelView';
import { actions } from './store/store';

/**
 * Un espacio del que no eres miembro, visto desde dentro.
 *
 * Pasó de verdad: al entrar con una cuenta que **no** pertenecía al espacio, la
 * pantalla se veía igual que la de un miembro —canales, mensajes, caja de
 * texto— pero escribir fallaba, porque la base rechaza a quien no pertenece. El
 * resultado era un chat muerto sin explicación.
 *
 * Aquí se fija: sin rol, se dice; con rol, se conversa.
 */

vi.mock('./lib/attachments', () => ({
  uploadAttachment: vi.fn(async () => ({ ok: false, error: 'no' })),
  linkAttachment: vi.fn(async () => ({ ok: true })),
}));

const channel = { id: 'canal-1', name: 'general', type: 'text' as const, topic: null, category: null };

function renderChannel(role: 'owner' | 'member' | null, roleResolved: boolean) {
  return render(
    <ChannelView
      serverId="espacio"
      channel={channel}
      users={{}}
      messages={[]}
      musicVisible={false}
      onToggleMusic={() => {}}
      onBack={() => {}}
      onToggleMembers={() => {}}
      membersOpen={false}
      myRole={role}
      roleResolved={roleResolved}
    />,
  );
}

beforeEach(() => {
  localStorage.clear();
  actions.resetAll({ demo: false });
});

describe('entro en un canal: ¿puedo hablar aquí?', () => {
  it('sin rol y con el rol ya resuelto, avisa en vez de fingir un chat', () => {
    renderChannel(null, true);

    expect(screen.getByRole('heading', { name: 'No estás en este espacio' })).toBeInTheDocument();
    // No hay caja de texto: escribir fallaría y no se explica.
    expect(screen.queryByLabelText(/mensaje para/i)).toBeNull();
  });

  it('si todavía no se sabe el rol, no asusta a nadie con un candado', () => {
    renderChannel(null, false);

    expect(screen.queryByRole('heading', { name: 'No estás en este espacio' })).toBeNull();
    expect(screen.getByLabelText(/mensaje para/i)).toBeInTheDocument();
  });

  it('siendo miembro o propietario, el chat está', () => {
    renderChannel('member', true);
    expect(screen.queryByRole('heading', { name: 'No estás en este espacio' })).toBeNull();
    expect(screen.getByLabelText(/mensaje para/i)).toBeInTheDocument();
  });
});
