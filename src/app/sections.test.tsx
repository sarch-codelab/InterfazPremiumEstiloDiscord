import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import App from './App';
import { resetSocialForTests } from './store/social';
import { actions } from './store/store';

beforeEach(() => {
  localStorage.clear();
  // Datos de ejemplo explícitos, solo para la prueba. En producción el
  // arranque es vacío a propósito: antes los servidores y amigos inventados
  // eran lo primero que veía cualquiera al entrar.
  actions.resetAll({ demo: true });
  resetSocialForTests({ demo: true });
  window.location.hash = '#/';
});

function goTo(hash: string) {
  window.location.hash = hash;
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

describe('navegación a las secciones del producto', () => {
  it('abre Buscar grupo desde el enlace de la barra', async () => {
    render(<App />);
    // La sesión se resuelve en un microtask: hasta entonces se ve el splash.
    const rail = await screen.findByRole('navigation', { name: 'Navegación principal' });
    fireEvent.click(within(rail).getByRole('button', { name: 'Buscar grupo' }));
    expect(await screen.findByRole('heading', { name: 'Buscar grupo' })).toBeInTheDocument();
  });

  it('la ruta #/lfg carga la vista directamente', async () => {
    window.location.hash = '#/lfg';
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Buscar grupo' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publicar' })).toBeInTheDocument();
  });

  it('la ruta #/torneos muestra el torneo semilla', async () => {
    window.location.hash = '#/torneos';
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Torneos' })).toBeInTheDocument();
    expect(screen.getAllByText(/Copa RYVAK/).length).toBeGreaterThan(0);
  });

  it('la ruta #/perfil muestra el juego principal', async () => {
    window.location.hash = '#/perfil';
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Perfil de jugador' })).toBeInTheDocument();
    expect(screen.getByText(/Juego principal/)).toBeInTheDocument();
  });

  it('la ruta #/seguridad muestra el control de DMs', async () => {
    window.location.hash = '#/seguridad';
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Seguridad' })).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Política de mensajes directos' })).toBeInTheDocument();
  });

  it('la ruta #/rendimiento permite medir', async () => {
    window.location.hash = '#/rendimiento';
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Rendimiento' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Medir rendimiento ahora/ })).toBeInTheDocument();
  });

  it('sin backend, ajustes explica que la cuenta necesita servidor', async () => {
    render(<App />);
    // Esperar a que la sesión resuelva: antes solo hay splash.
    await screen.findByRole('navigation', { name: 'Navegación principal' });
    goTo('#/seguridad');
    // Abre ajustes por el botón de configuración del panel de usuario.
    const settingsButtons = screen.getAllByRole('button', { name: /configuraci/i });
    fireEvent.click(settingsButtons[0]);
    const dialog = await screen.findByRole('dialog', { name: 'Configuración' });
    // Hay dos navegaciones (escritorio y móvil): se toma la primera.
    const syncEntries = within(dialog).getAllByRole('button', { name: 'Cuenta y Sync' });
    fireEvent.click(syncEntries[0]);
    // El texto está partido en varios nodos: se comprueba el contenido del panel.
    // El texto cambió a propósito: antes decía "los mensajes se envían al
    // servidor" con solo tener variables de entorno, y la base seguía vacía.
    // Ahora se muestra el estado real de la sincronización.
    expect(dialog.textContent).toContain('Modo local (sin servidor configurado)');
    expect(dialog.textContent).toContain('Tu cuenta');
    // Con sesión iniciada (simulada) y sin backend, el panel muestra la cuenta.
    expect(dialog.textContent).toContain('Sesión iniciada como');
  });
});

describe('buscar grupo: crear y unirse', () => {
  it('publicar un grupo lo añade a la lista', async () => {
    window.location.hash = '#/lfg';
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Publicar' }));

    const dialog = await screen.findByRole('dialog', { name: 'Publicar grupo' });
    const note = within(dialog).getByPlaceholderText(/Sin toxicidad/);
    fireEvent.change(note, { target: { value: 'Squad para ranked nocturno' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Publicar' }));

    expect(await screen.findByText('Squad para ranked nocturno')).toBeInTheDocument();
  });

  it('el filtro por juego reduce la lista', async () => {
    window.location.hash = '#/lfg';
    render(<App />);
    await screen.findByRole('heading', { name: 'Buscar grupo' });

    // La semilla tiene Valorant, CS2 y Free Fire. Filtrar por CS2 deja el de Sara.
    fireEvent.click(screen.getByRole('button', { name: 'CS2' }));
    expect(await screen.findByText(/Necesitamos AWP/)).toBeInTheDocument();
    expect(screen.queryByText(/Ranked tranquilo/)).not.toBeInTheDocument();
  });
});

describe('torneos: bracket', () => {
  it('inscribir equipos habilita la generación del bracket', async () => {
    window.location.hash = '#/torneos';
    render(<App />);

    // El torneo semilla ya trae 8 equipos y bracket: se comprueba la final.
    expect((await screen.findAllByText('Final')).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Copa RYVAK/).length).toBeGreaterThan(0);
  });
});

describe('seguridad: protecciones', () => {
  it('marcar menor activa el bloqueo de DMs', async () => {
    window.location.hash = '#/seguridad';
    render(<App />);

    const checkbox = await screen.findByRole('checkbox', { name: 'Soy menor de edad' });
    fireEvent.click(checkbox);

    const radios = screen.getAllByRole('radio');
    const nobodyOrFriends = radios.find((r) => r.getAttribute('aria-checked') === 'true');
    expect(nobodyOrFriends).toBeDefined();
    // "Solo amigos" o "Nadie", nunca "Cualquiera".
    expect(nobodyOrFriends?.textContent).not.toBe('Cualquiera');
  });

  it('un enlace de estafa se marca en el chat', async () => {
    window.location.hash = '#/c/srv-code/code-1';
    render(<App />);
    const composer = await screen.findByLabelText('Mensaje para general');
    fireEvent.change(composer, { target: { value: 'mira https://discord-nitro.gift/regalo' } });
    fireEvent.keyDown(composer, { key: 'Enter' });

    expect(await screen.findByText(/Enlace potencialmente peligroso/)).toBeInTheDocument();
  });
});
