/**
 * Editar y borrar mensajes tiene que llegar al servidor.
 *
 * Antes solo se tocaba el estado local: quien editaba lo veía editado y el
 * resto seguía viendo el original. Un mensaje no es una preferencia de la
 * interfaz; si no se persiste, no se editó.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const editRemoteMessage = vi.fn(async () => ({ ok: true as const, data: undefined }));
const deleteRemoteMessage = vi.fn(async () => ({ ok: true as const, data: undefined }));

vi.mock('./backend', async (importOriginal) => {
  const real = await importOriginal<typeof import('./backend')>();
  return { ...real, editRemoteMessage, deleteRemoteMessage };
});

vi.mock('./supabaseClient', async (importOriginal) => {
  const real = await importOriginal<typeof import('./supabaseClient')>();
  return { ...real, isBackendConfigured: () => true };
});

describe('editar y borrar mensajes se persiste', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('editMessage llama al servidor con el texto nuevo', async () => {
    const { actions, getState } = await import('../store/store');

    const conversationId = 'conv-test';
    actions.sendMessage(conversationId, 'original');
    const message = getState().messages[conversationId]?.at(-1);
    expect(message).toBeTruthy();
    if (!message) return;

    actions.editMessage(conversationId, message.id, 'editado');
    await new Promise((r) => setTimeout(r, 0));

    expect(editRemoteMessage).toHaveBeenCalledWith(message.id, 'editado');
  });

  it('deleteMessage llama al servidor', async () => {
    const { actions, getState } = await import('../store/store');
    const conversationId = 'conv-borrar';
    actions.sendMessage(conversationId, 'para borrar');
    const message = getState().messages[conversationId]?.at(-1);
    if (!message) return;

    actions.deleteMessage(conversationId, message.id);
    await new Promise((r) => setTimeout(r, 0));

    expect(deleteRemoteMessage).toHaveBeenCalledWith(message.id);
  });
});
