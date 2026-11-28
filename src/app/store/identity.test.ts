import { beforeEach, describe, expect, it } from 'vitest';
import { actions, getState, mergeRemote, setProfileFromAccount } from './store';
import { OWN_USER_ID } from './seed';

/**
 * Tu identidad vivía en dos sitios: `state.profile` (la tarjeta, el panel de
 * usuario) y `state.users['me']` (el chat, la lista de miembros, las DMs, las
 * menciones). `updateProfile` solo tocaba el primero, así que tu foto salía en
 * un sitio y las iniciales en todos los demás. Esa es la razón de que "en
 * varios lugares mi foto no aparece".
 */
beforeEach(() => {
  localStorage.clear();
  actions.resetAll({ demo: false });
  actions.updateProfile({ name: 'JohnDoe', handle: 'elsanchezek', avatar: null, banner: null });
});

describe('el perfil propio y la lista de usuarios no se contradicen', () => {
  it('subir la foto la refleja en users[me], que es lo que pinta el chat', () => {
    expect(getState().users[OWN_USER_ID]?.image ?? null).toBeNull();

    actions.updateProfile({ avatar: 'https://cdn.example/yo.webp' });

    expect(getState().users[OWN_USER_ID]?.image).toBe('https://cdn.example/yo.webp');
  });

  it('cambiar el nombre actualiza nombre e iniciales del usuario del chat', () => {
    actions.updateProfile({ name: 'Marta' });

    const me = getState().users[OWN_USER_ID];
    expect(me?.name).toBe('Marta');
    expect(me?.initials).toBe('MA');
  });

  it('cambiar el handle se refleja igual', () => {
    actions.updateProfile({ handle: 'marta' });
    expect(getState().users[OWN_USER_ID]?.handle).toBe('marta');
  });

  it('el perfil remoto también entra en la lista de usuarios', () => {
    setProfileFromAccount({
      displayName: 'Sarch',
      handle: 'sarch',
      avatar: 'https://cdn.example/sarch.webp',
      banner: null,
    });

    const me = getState().users[OWN_USER_ID];
    expect(me?.name).toBe('Sarch');
    expect(me?.image).toBe('https://cdn.example/sarch.webp');
  });

  it('quitar la foto la quita también de la lista de usuarios', () => {
    actions.updateProfile({ avatar: 'https://cdn.example/yo.webp' });
    expect(getState().users[OWN_USER_ID]?.image).toBe('https://cdn.example/yo.webp');

    actions.updateProfile({ avatar: null });
    expect(getState().users[OWN_USER_ID]?.image).toBeNull();
  });
});

describe('perfiles de los compañeros', () => {
  it('aplica nombre, handle y foto de otro usuario', () => {
    mergeRemote({
      peers: {
        'uuid-2': { name: 'Elsa', handle: 'elsa', image: 'https://cdn.example/elsa.webp', accent: '#A3F51E' },
      },
    });

    const elsa = getState().users['uuid-2'];
    expect(elsa.name).toBe('Elsa');
    expect(elsa.handle).toBe('elsa');
    expect(elsa.image).toBe('https://cdn.example/elsa.webp');
    expect(elsa.initials).toBe('EL');
  });

  it('deriva las iniciales del nombre nuevo, no las del usuario de ejemplo', () => {
    actions.resetAll({ demo: true });
    // AlexDev está en el ejemplo con iniciales AD.
    const before = getState().users.alex;
    expect(before?.initials).toBe('AD');

    mergeRemote({ peers: { alex: { name: 'Alejandro Ruiz', handle: 'alejandro' } } });

    expect(getState().users.alex?.initials).toBe('AL');
  });

  it('no crea usuarios fantasma si el perfil viene sin nombre', () => {
    const count = Object.keys(getState().users).length;
    mergeRemote({ peers: { 'uuid-x': { name: '', handle: '', image: null } } });
    expect(Object.keys(getState().users).length).toBe(count);
  });

  it('conserva el estado de conexión que ya se conocía', () => {
    actions.resetAll({ demo: true });
    mergeRemote({ peers: { alex: { name: 'Alex', handle: 'alex', image: null } } });
    expect(getState().users.alex?.status).toBe('online');
  });
});

describe('tu usuario se guarda bajo tu uuid cuando hay sesión', () => {
  /**
   * Los mensajes enviados nacían con `authorId: 'me'`, pero al recargar desde
   * la base llegan con el uuid de la cuenta. La comparación `=== 'me'` fallaba
   * y tu propio mensaje dejaba de ofrecer editar/borrar. Ahora tu usuario del
   * mapa usa el uuid como clave.
   */
  it('con uuid, el perfil queda bajo esa clave y no bajo "me"', async () => {
    const { setRemoteUserId } = await import('./store');
    actions.resetAll({ demo: false });
    setRemoteUserId('uuid-real');
    actions.updateProfile({ name: 'Sarch', handle: 'sarch', avatar: 'https://cdn.example/s.webp' });

    expect(getState().users['uuid-real']?.name).toBe('Sarch');
    expect(getState().users['uuid-real']?.image).toBe('https://cdn.example/s.webp');
    expect(getState().users[OWN_USER_ID]).toBeUndefined();

    setRemoteUserId(null);
  });

  /**
   * El orden real del arranque es «perfil, luego sesión»: `pullAll` aplica el
   * perfil y solo después conoce el uuid. Antes, en ese hueco tu usuario se
   * quedaba bajo `me`, y como los mensajes llegan de la base con tu uuid, se
   * pintaban como «Desconocido» con tu nombre bien puesto en la tarjeta.
   */
  it('si el perfil se aplicó antes de saber el uuid, se reindexa al conocerlo', async () => {
    const { setRemoteUserId } = await import('./store');
    actions.resetAll({ demo: false });

    actions.updateProfile({ name: 'Sarch', handle: 'sarch', avatar: 'https://cdn.example/s.webp' });
    expect(getState().users[OWN_USER_ID]?.name).toBe('Sarch');

    setRemoteUserId('uuid-tarde');

    expect(getState().users['uuid-tarde']?.name).toBe('Sarch');
    expect(getState().users['uuid-tarde']?.image).toBe('https://cdn.example/s.webp');
    expect(getState().users[OWN_USER_ID]).toBeUndefined();

    setRemoteUserId(null);
  });
});

describe('reacciones con la cuenta real', () => {
  it('tu reacción se guarda con el uuid, no con "me"', async () => {
    const { setRemoteUserId } = await import('./store');
    actions.resetAll({ demo: true });
    setRemoteUserId('uuid-real');

    // La clave del canal es el id del canal, sin el servidor delante.
    const channel = Object.keys(getState().messages).find((k) => k.startsWith('gaming'))!;
    const msgId = getState().messages[channel][0].id;
    actions.toggleReaction(channel, msgId, '🔥');

    const msg = getState().messages[channel].find((m) => m.id === msgId)!;
    const reaction = msg.reactions.find((r) => r.emoji === '🔥')!;
    expect(reaction.userIds).toContain('uuid-real');
    expect(reaction.userIds).not.toContain(OWN_USER_ID);

    // Y se puede quitar: sin id correcto se sumaría dos veces.
    actions.toggleReaction(channel, msgId, '🔥');
    const after = getState().messages[channel].find((m) => m.id === msgId)!;
    expect(after.reactions.find((r) => r.emoji === '🔥')).toBeUndefined();

    setRemoteUserId(null);
  });
});
