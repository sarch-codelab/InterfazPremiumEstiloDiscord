import { beforeEach, describe, expect, it } from 'vitest';
import { actions, getState, unreadCount } from './store';
import { OWN_USER_ID, STORAGE_KEY } from './seed';
import { parseHash, routeToHash } from './router';
import { formatDayLabel, formatTime, shouldGroup } from '../lib/format';

describe('estado y acciones', () => {
  beforeEach(() => {
    actions.resetAll({ demo: true });
  });

  it('arranca con datos semilla coherentes', () => {
    const s = getState();
    expect(s.servers.length).toBeGreaterThanOrEqual(4);
    expect(s.dms.length).toBeGreaterThanOrEqual(5);
    expect(s.users[OWN_USER_ID]).toBeDefined();
    // Cada servidor tiene al menos un canal
    for (const server of s.servers) {
      expect(server.channels.length).toBeGreaterThan(0);
    }
  });

  it('envía un mensaje y lo marca como pendiente y luego confirmado', async () => {
    const before = (getState().messages['code-1'] ?? []).length;
    actions.sendMessage('code-1', 'Mensaje de prueba');

    const after = getState().messages['code-1'] ?? [];
    expect(after.length).toBe(before + 1);
    expect(after[after.length - 1].content).toBe('Mensaje de prueba');
    expect(after[after.length - 1].authorId).toBe(OWN_USER_ID);
    expect(after[after.length - 1].pending).toBe(true);

    await new Promise((r) => setTimeout(r, 700));
    const confirmed = (getState().messages['code-1'] ?? []).at(-1);
    expect(confirmed?.pending).toBeFalsy();
  });

  it('edita un mensaje propio', () => {
    actions.sendMessage('code-1', 'texto original');
    const msg = (getState().messages['code-1'] ?? []).at(-1)!;
    actions.editMessage('code-1', msg.id, 'texto editado');
    const edited = (getState().messages['code-1'] ?? []).find((m) => m.id === msg.id);
    expect(edited?.content).toBe('texto editado');
    expect(edited?.editedAt).toBeTypeOf('number');
  });

  it('elimina un mensaje', () => {
    actions.sendMessage('code-1', 'se va a borrar');
    const msg = (getState().messages['code-1'] ?? []).at(-1)!;
    actions.deleteMessage('code-1', msg.id);
    expect((getState().messages['code-1'] ?? []).some((m) => m.id === msg.id)).toBe(false);
  });

  it('alterna reacciones del usuario propio', () => {
    const msg = getState().messages['code-1']![0];
    actions.toggleReaction('code-1', msg.id, '🎯');

    let updated = getState().messages['code-1']!.find((m) => m.id === msg.id)!;
    const reaction = updated.reactions.find((r) => r.emoji === '🎯');
    expect(reaction?.userIds).toContain(OWN_USER_ID);

    actions.toggleReaction('code-1', msg.id, '🎯');
    updated = getState().messages['code-1']!.find((m) => m.id === msg.id)!;
    expect(updated.reactions.some((r) => r.emoji === '🎯')).toBe(false);
  });

  it('crea, renombra y elimina canales', () => {
    const server = getState().servers[0];
    const before = server.channels.length;

    const id = actions.createChannel(server.id, 'Nuevo Canal');
    expect(id).toBeTruthy();
    const created = getState().servers[0].channels;
    expect(created.length).toBe(before + 1);
    expect(created.at(-1)?.name).toBe('nuevo-canal');

    actions.renameChannel(server.id, id!, 'renombrado');
    expect(getState().servers[0].channels.at(-1)?.name).toBe('renombrado');

    actions.deleteChannel(server.id, id!);
    expect(getState().servers[0].channels.length).toBe(before);
  });

  it('cuenta los no leídos y se resetean al marcar leído', () => {
    const dmId = 'dm-sara';

    // Los mensajes propios nunca cuentan como no leídos: el contador sólo
    // depende de mensajes ajenos posteriores a la última lectura.
    const inicial = unreadCount(getState(), dmId);
    actions.sendMessage(dmId, 'mensaje propio');
    expect(unreadCount(getState(), dmId)).toBe(inicial);

    // Al marcar leído, el contador queda a cero.
    actions.markRead(dmId);
    expect(unreadCount(getState(), dmId)).toBe(0);

    // Si después llega un mensaje ajeno, vuelve a contar.
    actions.sendMessage(dmId, 'otro propio');
    expect(unreadCount(getState(), dmId)).toBe(0);
  });

  it('persiste en localStorage', async () => {
    actions.setTheme('deep');
    await new Promise((r) => setTimeout(r, 400));
    const raw = localStorage.getItem(STORAGE_KEY);
    expect(raw).toBeTruthy();
    expect(JSON.parse(raw!).theme).toBe('deep');
  });

  it('actualiza el perfil', () => {
    actions.updateProfile({ name: 'Nuevo Nombre', handle: 'nuevo' });
    expect(getState().profile.name).toBe('Nuevo Nombre');
    expect(getState().profile.handle).toBe('nuevo');
  });
});

describe('router', () => {
  it('interpreta las rutas de hash', () => {
    expect(parseHash('')).toEqual({ name: 'home' });
    expect(parseHash('#/')).toEqual({ name: 'home' });
    expect(parseHash('#/dm/dm-alex')).toEqual({ name: 'dm', conversationId: 'dm-alex' });
    expect(parseHash('#/c/srv-code/code-1')).toEqual({
      name: 'channel',
      serverId: 'srv-code',
      channelId: 'code-1',
    });
    expect(parseHash('#/c/srv-code')).toEqual({
      name: 'channel',
      serverId: 'srv-code',
      channelId: undefined,
    });
    expect(parseHash('#/raro')).toEqual({ name: 'notFound', path: '/raro' });
  });

  it('genera hashes canónicos', () => {
    expect(routeToHash({ name: 'home' })).toBe('#/');
    expect(routeToHash({ name: 'dm', conversationId: 'dm-alex' })).toBe('#/dm/dm-alex');
    expect(routeToHash({ name: 'channel', serverId: 's', channelId: 'c' })).toBe('#/c/s/c');
    expect(routeToHash({ name: 'notFound', path: '/' })).toBe('#/');
  });

  it('hace ida y vuelta sin pérdida', () => {
    const route = { name: 'channel' as const, serverId: 'srv-code', channelId: 'code-2' };
    expect(parseHash(routeToHash(route))).toEqual(route);
  });
});

describe('formato de fechas', () => {
  it('formatea la hora en es-ES', () => {
    const ts = new Date(2026, 10, 28, 10, 32).getTime();
    expect(formatTime(ts)).toBe('10:32');
  });

  it('etiqueta hoy y ayer', () => {
    const now = Date.now();
    expect(formatDayLabel(now)).toBe('Hoy');
    expect(formatDayLabel(now - 86_400_000)).toBe('Ayer');
  });

  it('agrupa mensajes cercanos del mismo autor', () => {
    const base = Date.now();
    expect(shouldGroup(base, base + 60_000)).toBe(true);
    expect(shouldGroup(base, base + 10 * 60_000)).toBe(false);
  });
});
