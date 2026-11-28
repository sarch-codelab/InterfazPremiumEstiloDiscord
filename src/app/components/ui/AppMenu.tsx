import { useEffect, useState, type ReactNode } from 'react';
import { Check, Copy, RefreshCw, Settings } from 'lucide-react';
import { ContextMenu, type ContextMenuItem } from '../ContextMenu';

/**
 * Menú contextual propio de RYVAK, para toda la app.
 *
 * Antes solo respondían al clic derecho los canales y los mensajes; en el resto
 * (barra de servidores, miembros, tu panel, la cabecera del canal) salía el
 * menú del navegador, que habla de «Ver código fuente» e «Inspeccionar» y no de
 * lo que se está mirando. Aquí el menú del navegador se sustituye por uno de la
 * app: el de cada elemento si lo tiene, y si no uno básico.
 *
 * ## Por qué un store y no un contexto
 *
 * El menú lo abre un componente y se pinta en la raíz, en otro sitio del árbol.
 * Con un contexto, el componente que lo abre tiene que estar **dentro** del
 * provider y la app necesitaba envolverlo todo. Con un store externo, cualquier
 * componente puede abrirlo sin cambiar la jerarquía.
 */

interface MenuRequest {
  x: number;
  y: number;
  items: ContextMenuItem[];
  header?: ReactNode;
  label: string;
}

type Listener = (state: MenuRequest | null) => void;

let current: MenuRequest | null = null;
const listeners = new Set<Listener>();

function publish(next: MenuRequest | null) {
  current = next;
  listeners.forEach((listener) => listener(next));
}

/** Cierra el menú abierto, si lo hay. */
export function closeAppMenu(): void {
  if (current) publish(null);
}

/**
 * Abre el menú de RYVAK en las coordenadas del cursor.
 *
 * Se usa en el `onContextMenu` de cualquier elemento.
 */
export function openAppMenu(
  event: { preventDefault: () => void; clientX: number; clientY: number },
  request: Omit<MenuRequest, 'x' | 'y'>,
): void {
  event.preventDefault();
  publish({ ...request, x: event.clientX, y: event.clientY });
}

/** Menú del navegador fuera. Uno de RYVAK en su lugar. */
function fallbackMenu(event: MouseEvent): void {
  const target = event.target as HTMLElement | null;
  // En un campo de texto el menú nativo sí sirve (pegar, deshacer con el
  // historial del sistema y el corrector), así que ahí no se toca.
  if (target?.closest('input, textarea, [contenteditable="true"]')) return;

  const selection = window.getSelection()?.toString().trim() ?? '';
  const items: ContextMenuItem[] = [];
  if (selection) {
    items.push({
      id: 'copy',
      label: 'Copiar',
      icon: Copy,
      shortcut: 'Ctrl+C',
      onClick: () => {
        void navigator.clipboard?.writeText(selection).catch(() => undefined);
      },
    });
  }
  items.push(
    {
      id: 'reload',
      label: 'Recargar RYVAK',
      icon: RefreshCw,
      onClick: () => window.location.reload(),
    },
    { id: 'sep', label: '', separator: true },
    {
      id: 'settings',
      label: 'Ajustes',
      icon: Settings,
      shortcut: 'Ctrl+,',
      // El atajo ya lo escucha App; aquí se anuncia para que se descubra.
      onClick: () => window.dispatchEvent(new Event('ryvak:open-settings')),
    },
  );
  openAppMenu(event as unknown as Parameters<typeof openAppMenu>[0], {
    items,
    label: 'Menú de RYVAK',
    header: (
      <p className="text-[11px] font-semibold uppercase tracking-wider text-(--app-text)/45">
        RYVAK
      </p>
    ),
  });
}

/**
 * Se monta una vez, al final del árbol. Escucha el clic derecho de toda la app
 * y pinta el menú.
 */
export function AppMenuHost() {
  const [menu, setMenu] = useState<MenuRequest | null>(current);

  useEffect(() => {
    const listener: Listener = (next) => setMenu(next);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  useEffect(() => {
    /*
     * `defaultPrevented` distingue «nadie lo atendió» de «un componente ya abrió
     * el suyo»: sin eso se abrirían dos menús a la vez.
     */
    const onContextMenu = (event: MouseEvent) => {
      if (event.defaultPrevented) return;
      fallbackMenu(event);
    };
    document.addEventListener('contextmenu', onContextMenu);
    return () => document.removeEventListener('contextmenu', onContextMenu);
  }, []);

  if (!menu) return null;
  return (
    <ContextMenu
      x={menu.x}
      y={menu.y}
      items={menu.items}
      onClose={closeAppMenu}
      label={menu.label}
      header={menu.header}
    />
  );
}

/** Copia un texto. Devuelve `false` si el portapapeles está bloqueado. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Ítem reutilizable «Copiar …» con confirmación opcional. */
export function copyItem(
  id: string,
  label: string,
  text: string,
  onDone?: (ok: boolean) => void,
): ContextMenuItem {
  return {
    id,
    label,
    icon: Check,
    onClick: () => {
      void copyText(text).then((ok) => onDone?.(ok));
    },
  };
}

/** `true` si hay un menú abierto (para pruebas o para no duplicar atajos). */
export function isAppMenuOpen(): boolean {
  return current !== null;
}
