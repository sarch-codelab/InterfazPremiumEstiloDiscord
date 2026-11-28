import { describe, expect, it } from 'vitest';
import { getState } from '../store/store';
import { setProfileFromAccount } from '../store/store';

/**
 * El bug que estas pruebas impiden que vuelva:
 *
 * `setProfileFromAccount` solo aplicaba el perfil si el nombre local estaba
 * vacío o era el sembrado `JohnDoe`, y aun así descartaba avatar y banner. Con
 * un nombre ya puesto, la foto y el banner guardados en `nx_profiles` **nunca
 * llegaban a verse**: subías una imagen, recargabas y no estaba.
 */
describe('perfil desde la cuenta', () => {
  it('aplica avatar aunque el nombre ya esté puesto', () => {
    setProfileFromAccount({ displayName: 'Nombre Local', handle: 'local', avatar: null });
    expect(getState().profile.avatar).toBeNull();

    setProfileFromAccount({
      displayName: 'Nombre Local',
      handle: 'local',
      avatar: 'https://cdn.example/avatar.webp',
    });

    expect(getState().profile.avatar).toBe('https://cdn.example/avatar.webp');
  });

  it('aplica el banner guardado en el servidor', () => {
    setProfileFromAccount({ displayName: 'Ana', handle: 'ana', avatar: null, banner: null });
    expect(getState().profile.banner).toBeNull();

    setProfileFromAccount({
      displayName: 'Ana',
      handle: 'ana',
      avatar: null,
      banner: 'https://cdn.example/banner.webp',
    });

    expect(getState().profile.banner).toBe('https://cdn.example/banner.webp');
  });

  it('null es "sin foto" y se aplica: quitar el avatar debe notarse', () => {
    setProfileFromAccount({
      displayName: 'Ana',
      handle: 'ana',
      avatar: 'https://cdn.example/avatar.webp',
    });
    expect(getState().profile.avatar).toBe('https://cdn.example/avatar.webp');

    setProfileFromAccount({ displayName: 'Ana', handle: 'ana', avatar: null });
    expect(getState().profile.avatar).toBeNull();
  });

  it('no borra el nombre si el remoto viene vacío', () => {
    setProfileFromAccount({ displayName: 'Ana', handle: 'ana', avatar: null });
    setProfileFromAccount({ displayName: '', handle: '', avatar: null });
    expect(getState().profile.name).toBe('Ana');
    expect(getState().profile.handle).toBe('ana');
  });

  it('sin banner en la respuesta conserva el que hubiera', () => {
    setProfileFromAccount({
      displayName: 'Ana',
      handle: 'ana',
      avatar: null,
      banner: 'https://cdn.example/b.webp',
    });
    // Llamada sin el campo `banner` (p. ej. una ruta antigua):
    setProfileFromAccount({ displayName: 'Ana', handle: 'ana', avatar: null });
    expect(getState().profile.banner).toBe('https://cdn.example/b.webp');
  });
});
