import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { searchMessages, type RemoteMessage } from '../../lib/backend';
import { formatFullDate } from '../../lib/format';

/**
 * Buscador de mensajes de un espacio.
 *
 * Antes solo se buscaban miembros y conversaciones: encontrar algo que se dijo
 * hace una semana era bajar a mano por el canal. Busca en la base (no en lo que
 * hay en memoria), porque justo lo que se busca suele ser lo que ya no está
 * cargado.
 *
 * Respeta los permisos sin duplicar la lógica: el filtro por espacio lo impone
 * RLS en `nx_messages`. Si no eres miembro, la consulta vuelve vacía.
 */
export function SearchPanel({
  spaceId,
  open,
  onClose,
  onGoTo,
}: {
  spaceId: string;
  open: boolean;
  onClose: () => void;
  /** Llevar al mensaje: cambia de canal y resalta. */
  onGoTo: (message: RemoteMessage) => void;
}) {
  const [term, setTerm] = useState('');
  const [results, setResults] = useState<RemoteMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /*
   * Búsqueda con freno de 300 ms.
   *
   * Sin freno se lanzaba una consulta por tecla: escribir «raid» eran cuatro
   * viajes a la base, y la respuesta de «r» podía llegar después de la de
   * «raid» y pintar resultados viejos.
   */
  useEffect(() => {
    if (!open) return;
    const clean = term.trim();
    if (clean.length < 2) {
      setResults([]);
      setError(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      setBusy(true);
      void searchMessages({ spaceId, term: clean }).then((result) => {
        if (cancelled) return;
        setBusy(false);
        if (!result.ok) {
          setError(result.error);
          setResults([]);
          return;
        }
        setError(null);
        setResults(result.data);
      });
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [term, spaceId, open]);

  if (!open) return null;

  return (
    <div className="border-b border-white/10 bg-(--app-bg-2) px-3 sm:px-5 py-3">
      <div className="flex items-center gap-2">
        <Search className="w-4 h-4 text-(--app-text)/50 flex-shrink-0" aria-hidden />
        <label htmlFor="search-messages" className="sr-only">
          Buscar mensajes del espacio
        </label>
        <input
          id="search-messages"
          autoFocus
          type="search"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose();
          }}
          placeholder="Buscar en todos los canales del espacio…"
          className="flex-1 min-w-0 bg-transparent text-sm text-(--app-text) placeholder:text-(--app-text)/40 focus:outline-none"
        />
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar búsqueda"
          className="p-1 rounded text-(--app-text)/60 hover:text-(--app-text) hover:bg-(--app-bg-3)"
        >
          <X className="w-4 h-4" aria-hidden />
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-2 text-xs text-[#F04452]">
          {error}
        </p>
      )}

      {term.trim().length >= 2 && (
        <div className="mt-2 max-h-64 overflow-y-auto scrollbar-thin" role="list" aria-live="polite">
          {busy && <p className="text-xs text-(--app-text)/50 py-2">Buscando…</p>}
          {!busy && results.length === 0 && !error && (
            <p className="text-xs text-(--app-text)/50 py-2">
              Nada con «{term.trim()}». Prueba con una palabra más corta.
            </p>
          )}
          {results.map((message) => (
            <button
              key={message.id}
              type="button"
              role="listitem"
              onClick={() => onGoTo(message)}
              className="w-full text-left px-2 py-2 rounded-lg hover:bg-(--app-bg-3) transition-colors"
            >
              <span className="block text-[11px] text-(--app-text)/50">
                {message.authorName} · {formatFullDate(message.createdAt)}
              </span>
              <span className="block text-sm text-(--app-text) truncate">{message.content}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
