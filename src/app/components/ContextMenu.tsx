import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

export interface ContextMenuItem {
  id: string;
  label: string;
  icon?: LucideIcon;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  separator?: boolean;
  onClick?: () => void;
}

export interface ContextMenuState<T = unknown> {
  x: number;
  y: number;
  open: boolean;
  target: T | null;
}

export function useContextMenu<T = unknown>() {
  const [state, setState] = useState<ContextMenuState<T>>({ x: 0, y: 0, open: false, target: null });

  const close = useCallback(() => {
    setState((s) => (s.open ? { ...s, open: false } : s));
  }, []);

  const open = useCallback((e: ReactMouseEvent, target?: T) => {
    e.preventDefault();
    e.stopPropagation();
    setState({ x: e.clientX, y: e.clientY, open: true, target: (target ?? null) as T | null });
  }, []);

  /** Abre el menú desde un botón (no usa coordenadas del cursor). */
  const openFromElement = useCallback((element: HTMLElement, target?: T) => {
    const rect = element.getBoundingClientRect();
    setState({
      x: rect.right - 8,
      y: rect.bottom + 4,
      open: true,
      target: (target ?? null) as T | null,
    });
  }, []);

  return { state, close, open, openFromElement };
}

interface ContextMenuProps {
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
  header?: ReactNode;
  /** Etiqueta accesible del menú. */
  label?: string;
}

export function ContextMenu({
  x,
  y,
  items,
  onClose,
  header,
  label = 'Acciones',
}: ContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  const [focusIndex, setFocusIndex] = useState(0);

  const actionable = useMemo(
    () => items.filter((i) => !i.separator && !i.disabled),
    [items],
  );

  // Reposiciona para no salirse del viewport.
  useEffect(() => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const left = Math.max(8, Math.min(x, window.innerWidth - rect.width - 8));
    const top = Math.max(8, Math.min(y, window.innerHeight - rect.height - 8));
    setPos({ left, top });
  }, [x, y]);

  // Foco inicial en el primer elemento.
  useEffect(() => {
    const first = ref.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)');
    first?.focus();
  }, []);

  // Cierre al hacer clic fuera, Escape, scroll, resize o pérdida de foco.
  // Escape se escucha en document para que funcione aunque el foco esté fuera
  // del menú (por ejemplo, al abrirlo con el ratón).
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    const onScroll = () => onClose();
    const onResize = () => onClose();
    const onBlur = () => onClose();

    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('blur', onBlur);
    };
  }, [onClose]);

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') {
      return;
    }
    e.preventDefault();
    if (!actionable.length) return;
    if (e.key === 'Home') setFocusIndex(0);
    else if (e.key === 'End') setFocusIndex(actionable.length - 1);
    else setFocusIndex((i) =>
      e.key === 'ArrowDown' ? (i + 1) % actionable.length : (i - 1 + actionable.length) % actionable.length,
    );
  };

  // Aplica el foco al elemento activo.
  useEffect(() => {
    const buttons = Array.from(
      ref.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [],
    );
    buttons[focusIndex]?.focus();
  }, [focusIndex]);

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={label}
      onKeyDown={onKeyDown}
      style={{ position: 'fixed', left: pos.left, top: pos.top, zIndex: 999 }}
      className="min-w-[220px] max-w-[280px] bg-[#1e1f22] border border-white/10 rounded-lg shadow-2xl shadow-black/60 py-1.5 fade-in"
    >
      {header && <div className="px-3 pt-1 pb-1.5 border-b border-white/10 mb-1">{header}</div>}
      {items.map((item) =>
        item.separator ? (
          <div key={item.id} role="separator" className="mx-2 my-1 h-px bg-white/10" />
        ) : (
          <button
            key={item.id}
            type="button"
            role="menuitem"
            disabled={item.disabled}
            onClick={() => {
              item.onClick?.();
              onClose();
            }}
            className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 text-sm text-left transition-colors duration-100 focus-visible:outline-none focus-visible:bg-[#5865F2] focus-visible:text-white ${
              item.disabled
                ? 'text-(--app-text)/30 pointer-events-none'
                : item.danger
                  ? 'text-[#ED4245] hover:bg-[#ED4245] hover:text-white'
                  : 'text-(--app-text) hover:bg-[#5865F2] hover:text-white'
            }`}
          >
            {item.icon && <item.icon className="w-4 h-4 flex-shrink-0" aria-hidden />}
            <span className="flex-1 truncate">{item.label}</span>
            {item.shortcut && (
              <span className="text-[10px] text-(--app-text)/40">{item.shortcut}</span>
            )}
          </button>
        ),
      )}
    </div>
  );
}
