import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode, MouseEvent as ReactMouseEvent } from 'react';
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

  return { state, close, open };
}

interface ContextMenuProps<T = unknown> {
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
  header?: ReactNode;
}

export function ContextMenu<T = unknown>({ x, y, items, onClose, header }: ContextMenuProps<T>) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });

  useEffect(() => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const left = Math.max(8, Math.min(x, window.innerWidth - rect.width - 8));
    const top = Math.max(8, Math.min(y, window.innerHeight - rect.height - 8));
    setPos({ left, top });
  }, [x, y]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onScroll = () => onClose();
    const onResize = () => onClose();
    const onBlur = () => onClose();

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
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

  return (
    <div
      ref={ref}
      role="menu"
      style={{ position: 'fixed', left: pos.left, top: pos.top, zIndex: 999 }}
      className="min-w-[220px] max-w-[280px] bg-[#1e1f22] border border-white/10 rounded-lg shadow-2xl shadow-black/60 py-1.5 fade-in"
    >
      {header && (
        <div className="px-3 pt-1 pb-1.5 border-b border-white/10 mb-1">
          {header}
        </div>
      )}
      {items.map((item) =>
        item.separator ? (
          <div key={item.id} className="mx-2 my-1 h-px bg-white/10" />
        ) : (
          <button
            key={item.id}
            role="menuitem"
            disabled={item.disabled}
            onClick={() => {
              item.onClick?.();
              onClose();
            }}
            className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 text-sm text-left transition-colors duration-100 ${
              item.disabled
                ? 'text-(--app-text)/30 pointer-events-none'
                : item.danger
                  ? 'text-[#ED4245] hover:bg-[#ED4245] hover:text-white'
                  : 'text-(--app-text) hover:bg-[#5865F2] hover:text-white'
            }`}
          >
            {item.icon && <item.icon className="w-4 h-4 flex-shrink-0" />}
            <span className="flex-1 truncate">{item.label}</span>
            {item.shortcut && <span className="text-[10px] text-(--app-text)/40">{item.shortcut}</span>}
          </button>
        )
      )}
    </div>
  );
}
