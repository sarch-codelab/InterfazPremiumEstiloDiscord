import { beforeEach, describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import App from './App';
import { parseHash, routeToHash } from './store/router';
import { __setSessionForTests, mapUser } from './lib/backend';

/**
 * Pantalla de acceso.
 *
 * Lo que se fija aquí:
 *  - `#/auth` es una ruta real, no un modal escondido en ajustes.
 *  - La primera visita pasa por ella; "volver"/"seguir en modo local" la salta
 *    y no vuelve a aparecer.
 *  - Entrar por la URL directa funciona aunque ya se haya decidido antes.
 */

function renderAt(hash: string) {
  window.location.hash = hash;
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  return render(<App />);
}

describe('ruta /auth', () => {
  beforeEach(() => {
    localStorage.clear();
    // Estos tests miran la pantalla de acceso: sin sesión.
    __setSessionForTests(null);
    window.location.hash = '#/';
  });

  it('el router reconoce #/auth y sabe volver a ella', () => {
    expect(parseHash('#/auth')).toEqual({ name: 'auth' });
    expect(routeToHash({ name: 'auth' })).toBe('#/auth');
  });

  it('la primera visita muestra la pantalla de acceso', async () => {
    renderAt('#/');
    expect(await screen.findByRole('heading', { name: /entra a ryvak/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /continuar con discord/i })).toBeDefined();
  });

  it('#/auth abre directo aunque haya un token viejo guardado', async () => {
    // Un token corrupto o vencido no debe dejar la app en un estado raro.
    localStorage.setItem('ryvak-auth', 'basura');
    renderAt('#/auth');
    expect(await screen.findByRole('heading', { name: /entra a ryvak/i })).toBeDefined();
  });

  it('sin sesión no hay forma de entrar a la app', async () => {
    renderAt('#/');
    await screen.findByRole('heading', { name: /entra a ryvak/i });

    // Regresión: había un botón "Volver" que llevaba a la app sin cuenta y
    // convertía el login en decorativo.
    expect(screen.queryByRole('button', { name: /volver/i })).toBeNull();
    // Tampoco hay enlace dentro de la app.
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.queryByRole('textbox', { name: /buscar/i })).toBeNull();
  });

  it('la app no se pinta mientras no se sabe si hay sesión', async () => {
    renderAt('#/');
    // Antes de resolver, solo el splash: nunca el contenido de la app.
    expect(screen.queryByRole('searchbox')).toBeNull();
    await screen.findByRole('heading', { name: /entra a ryvak/i });
  });

  it('cambia entre entrar y crear cuenta', async () => {
    renderAt('#/auth');
    await screen.findByRole('heading', { name: /entra a ryvak/i });

    fireEvent.click(screen.getByRole('button', { name: /^crear cuenta$/i }));
    expect(await screen.findByRole('heading', { name: /crea tu cuenta/i })).toBeDefined();
    // El registro pide nick además de correo.
    expect(screen.getByLabelText(/nombre de jugador/i)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /ya tengo cuenta/i }));
    expect(await screen.findByRole('heading', { name: /entra a ryvak/i })).toBeDefined();
  });

  it('sin backend explica el modo local en vez de fallar en silencio', async () => {
    renderAt('#/auth');
    await screen.findByRole('heading', { name: /entra a ryvak/i });

    expect(screen.getByText(/modo local/i)).toBeDefined();

    // El botón de Discord no lanza una petición: avisa de qué falta.
    fireEvent.click(screen.getByRole('button', { name: /continuar con discord/i }));
    expect(await screen.findByRole('alert')).toBeDefined();
  });

  it('la contraseña trae ojito y se puede ver lo escrito', async () => {
    renderAt('#/auth');
    await screen.findByRole('heading', { name: /entra a ryvak/i });

    const campo = screen.getByLabelText(/^contraseña$/i) as HTMLInputElement;
    expect(campo.type).toBe('password');

    // El ojito empieza oculto y dice lo que hace.
    const ojo = screen.getByRole('button', { name: /mostrar la contraseña/i });
    expect(ojo.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(ojo);
    // Tras pulsarlo, el campo es texto plano y el icono ofrece lo contrario.
    expect((screen.getByLabelText(/^contraseña$/i) as HTMLInputElement).type).toBe('text');
    const ocultar = screen.getByRole('button', { name: /ocultar la contraseña/i });
    expect(ocultar.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(ocultar);
    expect((screen.getByLabelText(/^contraseña$/i) as HTMLInputElement).type).toBe('password');
  });

  it('avisa si Bloq Mayús está puesto mientras se escribe la contraseña', async () => {
    renderAt('#/auth');
    await screen.findByRole('heading', { name: /entra a ryvak/i });

    const campo = screen.getByLabelText(/^contraseña$/i);
    // Escribir con Bloq Mayús activo es la causa número uno de «mi contraseña
    // no funciona»: se avisa en el momento, no después de fallar.
    // `getModifierState` no viaja en el objeto de `fireEvent`: se adjunta al
    // evento real, que es lo que el navegador hace al pulsar una tecla.
    const tecla = (tipo: 'keydown' | 'keyup', bloqMayus: boolean) => {
      const evento = new KeyboardEvent(tipo, { key: 'A', bubbles: true });
      Object.defineProperty(evento, 'getModifierState', { value: () => bloqMayus });
      act(() => {
        campo.dispatchEvent(evento);
      });
    };

    tecla('keydown', true);
    expect(await screen.findByText(/bloq mayús está activado/i)).toBeDefined();

    // Al desactivarla, el aviso desaparece sin salir del campo.
    tecla('keyup', false);
    expect(screen.queryByText(/bloq mayús está activado/i)).toBeNull();
  });

  it('el correo no tiene ojito: no hay nada que revelar', async () => {
    renderAt('#/auth');
    await screen.findByRole('heading', { name: /entra a ryvak/i });

    expect(screen.getByLabelText(/correo/i)).toBeDefined();
    for (const boton of screen.getAllByRole('button')) {
      expect(boton.getAttribute('aria-label') ?? '').not.toMatch(/correo/i);
    }
  });

  it('Discord va debajo del formulario, con la cuenta primero', async () => {
    renderAt('#/auth');
    await screen.findByRole('heading', { name: /entra a ryvak/i });

    const discord = screen.getByRole('button', { name: /continuar con discord/i });
    const entrar = screen.getByRole('button', { name: /^entrar$/i });

    // El fallo: el azul de Discord iba arriba, del tamaño de un botón
    // principal, y tapaba el formulario. Ahora la acción principal es la de
    // la cuenta y Discord es el atajo de abajo.
    expect(entrar.compareDocumentPosition(discord) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Y queda claro qué llega de Discord y qué no, justo debajo del botón.
    // El texto va partido por el <strong> de «no»: se busca por la frase del
    // párrafo completo, no por un trozo.
    const aclaracion = screen.getByText((_, el) => {
      const texto = el?.textContent ?? '';
      return el?.tagName === 'P' && texto.includes('no se pueden importar');
    });
    expect(
      discord.compareDocumentPosition(aclaracion) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('no deja enviar con datos incompletos', async () => {
    renderAt('#/auth');
    await screen.findByRole('heading', { name: /entra a ryvak/i });

    const submit = screen.getByRole('button', { name: /^entrar$/i }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText(/correo/i), { target: { value: 'a@b.com' } });
    // Falta la contraseña: sigue deshabilitado.
    expect(submit.disabled).toBe(true);

    // `getByLabelText` con el nombre exacto: el botón del ojito también lleva
    // «contraseña» en su nombre accesible.
    fireEvent.change(screen.getByLabelText(/^contraseña$/i), { target: { value: 'secreta123' } });
    expect(submit.disabled).toBe(false);

    // Con datos válidos pero sin servidor, el clic explica el motivo. Un botón
    // que no hace nada al pulsarlo parece roto y no lo está.
    fireEvent.click(submit);
    expect(await screen.findByRole('alert')).toBeDefined();
    expect(screen.getByRole('alert').textContent).toMatch(/servidor/i);
  });
});

describe('el acceso no se puede saltar', () => {
  beforeEach(() => {
    localStorage.clear();
    __setSessionForTests(null);
  });

  // El fallo original: se pulsaba "Volver" y se entraba sin cuenta.
  // Estos casos fijan que ninguna ruta, token ni marca vieja abre la app.
  const rutas = [
    '#/',
    '#/lfg',
    '#/torneos',
    '#/perfil',
    '#/seguridad',
    '#/rendimiento',
    '#/c/uno/dos',
    '#/dm/x',
  ];

  for (const hash of rutas) {
    it(`sin sesión, ${hash} no muestra la app`, async () => {
      renderAt(hash);
      await screen.findByRole('heading', { name: /entra a ryvak/i });
      expect(screen.queryByRole('searchbox')).toBeNull();
      expect(screen.queryByRole('navigation', { name: 'Navegación principal' })).toBeNull();
    });
  }

  it('una marca de "ya entré" guardada a mano no sirve de nada', async () => {
    // Cualquiera puede escribir en localStorage desde la consola.
    localStorage.setItem('ryvak:entry-decided', '1');
    localStorage.setItem('app-seen-splash', '1');
    renderAt('#/lfg');
    await screen.findByRole('heading', { name: /entra a ryvak/i });
    expect(screen.queryByRole('searchbox')).toBeNull();
  });

  it('no queda ningún botón que lleve a la app sin cuenta', async () => {
    renderAt('#/auth');
    await screen.findByRole('heading', { name: /entra a ryvak/i });

    for (const boton of screen.getAllByRole('button')) {
      const texto = (boton.textContent ?? '').toLowerCase();
      expect(texto).not.toMatch(/modo local|sin cuenta|saltar|volver$/);
    }
    // El único enlace es el logo, y sale del sitio, no a la app.
    const enlaces = screen.getAllByRole('link').map((a) => a.getAttribute('href'));
    expect(enlaces).toEqual(['/']);
  });
});

/**
 * Identidad de Discord.
 *
 * Fallo real: una cuenta de Discord quedó con `@david.asphaltro9` —el prefijo
 * de su correo— en vez de su usuario de Discord, porque el mapeo buscaba
 * `handle`/`display_name`, que Discord no rellena, y caía al correo. La persona
 * lo resumió así: «esta cuenta es de Discord y como que no tiene nada que ver».
 */
describe('lo que llega de Discord', () => {
  it('el @ sale de user_name y el nombre de full_name, no del correo', () => {
    const account = mapUser({
      id: 'u-1',
      email: 'david.asphaltro9@gmail.com',
      user_metadata: {
        full_name: 'elsanchezok',
        user_name: 'elsanchezok',
        avatar_url: 'https://cdn.discordapp.com/avatars/1/a.png',
      },
    });

    expect(account.handle).toBe('elsanchezok');
    expect(account.displayName).toBe('elsanchezok');
    expect(account.handle).not.toContain('asphaltro9');
    expect(account.avatarUrl).toBe('https://cdn.discordapp.com/avatars/1/a.png');
  });

  it('sin nombre global, se usa el nombre visible de Discord', () => {
    const account = mapUser({
      id: 'u-2',
      email: null,
      user_metadata: {
        full_name: 'elsanchezok',
        user_name: 'elsanchezok',
        custom_claims: { global_name: 'ᴠᴀᴇʟᴏʀ' },
      },
    });

    expect(account.displayName).toBe('elsanchezok');
    expect(account.handle).toBe('elsanchezok');
  });

  it('sin correo visible, preferred_username sirve de @', () => {
    const account = mapUser({
      id: 'u-3',
      email: null,
      user_metadata: { preferred_username: 'elsanchez0k' },
    });

    expect(account.handle).toBe('elsanchez0k');
  });
});
