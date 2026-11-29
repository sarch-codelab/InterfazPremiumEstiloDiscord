import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import {
  Check,
  Copy,
  Link2,
  Pencil,
  Plus,
  Smile,
  Trash2,
  AlertCircle,
  MoreHorizontal,
  X,
} from 'lucide-react';
import { humanSize, MAX_BYTES } from '../../lib/attachments';
import type { Message, User } from '../../types';
import { OWN_USER_ID } from '../../store/seed';
import { Avatar } from '../Avatar';
import { ContextMenu, useContextMenu, type ContextMenuItem } from '../ContextMenu';
import { formatDayLabel, formatFullDate, formatTime, isSameDay, shouldGroup } from '../../lib/format';
import { pageBudget } from '../../lib/perf';
import { useSocialState } from '../../store/social';
import { getRemoteUserId, subscribeTyping, typingLabel } from '../../store/store';
import { notifyTyping, notifyTypingStopped } from '../../lib/liveMessages';
import { LinkWarning } from './LinkWarning';

const PAGE_SIZE = 30;
const QUICK_EMOJI = ['👍', '🔥', '😂', '🎉', '👀', '💡'];

interface MessageListProps {
  messages: Message[];
  users: Record<string, User>;
  /**
   * Tu perfil. Hace falta para resolver los mensajes guardados cuando tu
   * usuario vivía bajo otra clave: sin esto salían como "Desconocido".
   */
  me?: { name: string; avatar: string | null } | null;
  conversationId: string;
  /** Nombre del canal o del usuario, para el estado vacío. */
  title: string;
  isChannel: boolean;
  onSend: (content: string, files?: File[]) => void;
  onEdit: (id: string, content: string) => void;
  onDelete: (id: string) => void;
  onReact: (messageId: string, emoji: string) => void;
  onRetry: (id: string) => void;
  /** Marca la conversación como leída al pie. */
  onRead: () => void;
  /**
   * Trae de la base los mensajes anteriores al más antiguo en pantalla.
   * Devuelve cuántos llegaron; 0 = ya no hay más.
   */
  onLoadOlder?: () => Promise<number>;
  /** Mensaje al que hay que saltar (desde un resultado de búsqueda). */
  focusMessageId?: string | null;
  /** Ya se saltó (o no se pudo): el padre limpia el foco. */
  onFocusHandled?: () => void;
}

export function MessageList({
  messages,
  users,
  me: myProfile,
  conversationId,
  title,
  isChannel,
  onSend: sendRaw,
  onEdit,
  onDelete,
  onReact,
  onRetry,
  onRead,
  onLoadOlder,
  focusMessageId,
  onFocusHandled,
}: MessageListProps) {
  const [draft, setDraft] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [showEmoji, setShowEmoji] = useState(false);
  /** Mientras se piden mensajes anteriores a la base. */
  const [loadingOlder, setLoadingOlder] = useState(false);
  /** Ya no quedan mensajes anteriores en el servidor. */
  const [serverExhausted, setServerExhausted] = useState(false);
  /** Archivos elegidos y todavía no enviados. Se pueden quitar antes de mandar. */
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [attachError, setAttachError] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  /** Mensaje resaltado por venir del buscador. */
  const [flashId, setFlashId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const menu = useContextMenu<Message>();
  const social = useSocialState();
  /**
   * Quién está escribiendo en esta conversación.
   *
   * `useSyncExternalStore` y no `useState` porque el emisor es el canal en
   * tiempo real (fuera de React) y el consumidor es este componente: con un
   * estado local haría falta subir el aviso por props desde la app entera.
   */
  const typing = useSyncExternalStore(subscribeTyping, () => typingLabel(conversationId), () => null);
  /** Tu nombre, para el aviso de «escribiendo» que reciben los demás. */
  const myName = myProfile?.name || users[OWN_USER_ID]?.name || 'Alguien';

  // Presupuesto de render: en modo liviano se pintan menos nodos.
  const budget = useMemo(() => pageBudget(document.documentElement.getAttribute('data-perf') === 'max' ? 'max' : 'balanced', visibleCount), [visibleCount]);
  const visible = useMemo(() => messages.slice(-budget), [messages, budget]);
  const hasMore = messages.length > visibleCount;
  const me = users[OWN_USER_ID];
  /**
   * Tu uuid, leído en el momento.
   *
   * Antes se deducía de `users['me']`, que desaparece justo cuando el perfil se
   * reindexa bajo el uuid: en ese hueco tus mensajes dejan de reconocerse y
   * salen como «Desconocido». La fuente única es el store.
   */
  const remoteId = getRemoteUserId();

  /**
   * ¿Escribí yo este mensaje?
   *
   * Con sesión, tus mensajes llevan tu uuid de la base y tu usuario del mapa se
   * guarda bajo ese uuid; en local la clave es `me`. Se aceptan las dos.
   */
  const isMine = (authorId: string) =>
    authorId === OWN_USER_ID ||
    (remoteId != null && authorId === remoteId) ||
    (me != null && authorId === me.id);

  /**
   * Autor de un mensaje, con respaldo para los que se enviaron antes.
   *
   * Los mensajes guardados cuando el perfil vivía bajo `me` siguen teniendo ese
   * id en la base. Al pasar el perfil a tu uuid, `users['me']` desaparecía y
   * esos mensajes se pintaban como "Desconocido". Si el mensaje es tuyo, se
   * resuelve con tu perfil.
   */
  const authorOf = (authorId: string) => {
    const user = users[authorId];
    if (user) return user;
    /*
     * Respaldo: tu usuario guardado bajo la clave local `me`.
     *
     * Si el reindexado a tu uuid no ha ocurrido todavía (arranque, sesión que
     * llega tarde), tu propio mensaje venía con el uuid y no encontraba autor:
     * salía «Desconocido» aunque tu nombre estuviera en la tarjeta de abajo.
     */
    if (authorId !== OWN_USER_ID && authorId === me?.id) {
      const mine = users[OWN_USER_ID];
      if (mine) return mine;
    }
    if (!isMine(authorId)) return undefined;
    const name = myProfile?.name || 'Tú';
    return {
      id: authorId,
      name,
      handle: '',
      initials: name.slice(0, 2).toUpperCase(),
      status: 'online' as const,
      accent: '#F2F0F5',
      image: myProfile?.avatar ?? null,
    };
  };

  /**
   * Saltar a un mensaje encontrado.
   *
   * El resultado puede ser más antiguo que lo que hay cargado: en ese caso se
   * pide a la base hasta encontrarlo (unas pocas páginas como mucho) en vez de
   * dejar un salto al vacío, que es lo que pasa cuando el buscador devuelve
   * algo que la lista no tiene.
   */
  useEffect(() => {
    if (!focusMessageId) return;
    let cancelled = false;
    const attempt = async (triesLeft: number): Promise<void> => {
      if (cancelled) return;
      const node = document.getElementById(`message-${focusMessageId}`);
      if (node) {
        node.scrollIntoView({ block: 'center' });
        setFlashId(focusMessageId);
        setTimeout(() => setFlashId(null), 2200);
        // Se limpia el foco para poder volver a buscar el mismo mensaje: si el
        // valor se quedara, el efecto no se volvería a disparar.
        onFocusHandled?.();
        return;
      }
      if (triesLeft <= 0 || !onLoadOlder) {
        onFocusHandled?.();
        return;
      }
      const added = await onLoadOlder();
      if (added === 0) {
        // No está en la base o no hay más: no se insiste.
        onFocusHandled?.();
        return;
      }
      await attempt(triesLeft - 1);
    };
    void attempt(4);
    return () => {
      cancelled = true;
    };
  }, [focusMessageId, onLoadOlder, onFocusHandled]);

  // Autoscroll solo si el usuario ya estaba abajo (no interrumpe la lectura).
  const lastCount = useRef(messages.length);
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const grew = messages.length > lastCount.current;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
    if (grew && nearBottom) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
    lastCount.current = messages.length;
  }, [messages.length]);

  // Al cambiar de conversación, ir al final.
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
    setDraft('');
    setEditingId(null);
    requestAnimationFrame(() => {
      bottomRef.current?.scrollIntoView({ block: 'end' });
    });
  }, [conversationId]);

  // Marca como leído cuando el último mensaje es visible.
  useEffect(() => {
    onRead();
  }, [conversationId, messages.length, onRead]);

  const submit = useCallback(() => {
    const text = draft.trim();
    // Se puede enviar solo un archivo, sin texto: obligar a escribir algo para
    // mandar una captura es una fricción que nadie espera.
    if (!text && pendingFiles.length === 0) return;
    sendRaw(text, pendingFiles.length > 0 ? pendingFiles : undefined);
    setDraft('');
    setPendingFiles([]);
    // «Ya no escribo»: sin esto, el aviso de los demás seguía hasta caducar.
    notifyTypingStopped(conversationId, myName);
    inputRef.current?.focus();
  }, [draft, pendingFiles, sendRaw, conversationId, myName]);

  const onInputKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  const saveEdit = (id: string) => {
    const text = editDraft.trim();
    if (text) onEdit(id, text);
    setEditingId(null);
  };

  const buildMenu = (msg: Message): ContextMenuItem[] => {
    const isOwn = isMine(msg.authorId);
    return [
      { id: 'react', label: 'Añadir reacción rápida', icon: Smile, onClick: () => onReact(msg.id, '👍') },
      // Aquí había "Responder", "Fijar mensaje" y "Marcar como no leído
      // deshabilitadas para siempre: no hay hilos, ni fijados, ni marca de no
      // leído por mensaje. Una fila en gris que nunca se puede pulsar solo
      // hace pensar que la app está rota.
      {
        id: 'copy',
        label: 'Copiar texto',
        icon: Copy,
        onClick: () => {
          void navigator.clipboard?.writeText(msg.content).catch(() => {});
        },
      },
      {
        id: 'link',
        label: 'Copiar enlace del mensaje',
        icon: Link2,
        onClick: () => {
          const url = `${window.location.origin}${window.location.pathname}${window.location.hash}`;
          void navigator.clipboard?.writeText(`${url} (${msg.id})`).catch(() => {});
        },
      },
      { id: 'sep1', label: '', separator: true },
      {
        id: 'edit',
        label: 'Editar mensaje',
        icon: Pencil,
        disabled: !isOwn,
        onClick: () => {
          setEditingId(msg.id);
          setEditDraft(msg.content);
        },
      },
      { id: 'sep2', label: '', separator: true },
      {
        id: 'delete',
        label: 'Eliminar mensaje',
        icon: Trash2,
        danger: true,
        disabled: !isOwn,
        onClick: () => onDelete(msg.id),
      },
    ];
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col bg-(--app-bg-1)">
      {/* Mensajes */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 scrollbar-thin message-window"
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        aria-label={`Mensajes de ${title}`}
      >
        {/*
          Cargar anteriores.

          Hay dos niveles: la ventana local (ya traída) y la base. Antes el
          botón solo hacía el primero, así que a partir del mensaje 51 el
          historial **no se podía alcanzar**: la app ni siquiera sabía que
          existía. Ahora, cuando la ventana local se agota, se pide a la base.
        */}
        {(hasMore || (onLoadOlder && !serverExhausted)) && (
          <div className="flex justify-center mb-4">
            <button
              type="button"
              disabled={loadingOlder}
              onClick={() => {
                if (hasMore) {
                  setVisibleCount((c) => c + PAGE_SIZE);
                  return;
                }
                if (!onLoadOlder) return;
                setLoadingOlder(true);
                void onLoadOlder()
                  .then((count) => {
                    if (count === 0) setServerExhausted(true);
                    else setVisibleCount((c) => c + count);
                  })
                  .finally(() => setLoadingOlder(false));
              }}
              className="px-3 py-1.5 text-xs font-medium rounded-full bg-(--app-bg-2) border border-white/10 text-(--app-text)/70 hover:text-(--app-text) hover:bg-(--app-bg-3) transition-colors disabled:opacity-60"
            >
              {loadingOlder ? 'Buscando más…' : 'Cargar mensajes anteriores'}
            </button>
          </div>
        )}

        {visible.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <div className="w-14 h-14 rounded-full bg-(--app-bg-3) flex items-center justify-center mb-4 text-2xl" aria-hidden>
              {isChannel ? '#' : '💬'}
            </div>
            <h3 className="font-bold text-lg text-(--app-text) mb-1">
              {isChannel ? `¡Bienvenido a #${title}!` : `Esta es tu conversación con ${title}`}
            </h3>
            <p className="text-sm text-(--app-text)/70 max-w-sm">
              {isChannel
                ? `Este es el inicio del canal #${title}. Sé el primero en escribir algo.`
                : 'Todavía no hay mensajes. Escribe el primero para romper el hielo.'}
            </p>
          </div>
        )}

        {visible.map((msg, index) => {
          const author = authorOf(msg.authorId);
          const prev = visible[index - 1];
          const isOwn = isMine(msg.authorId);
          const newDay = !prev || !isSameDay(prev.createdAt, msg.createdAt);
          const grouped = !newDay && prev && prev.authorId === msg.authorId && shouldGroup(prev.createdAt, msg.createdAt);
          const editing = editingId === msg.id;

          return (
            <div key={msg.id} id={`message-${msg.id}`}>
              {newDay && (
                <div className="flex items-center gap-3 my-4" role="separator">
                  <div className="flex-1 h-px bg-white/10" />
                  <span className="text-[11px] font-semibold text-(--app-text)/70 uppercase tracking-wider">
                    {formatDayLabel(msg.createdAt)}
                  </span>
                  <div className="flex-1 h-px bg-white/10" />
                </div>
              )}

              <div
                className={`group relative flex gap-3 px-2 rounded-lg transition-colors duration-150 hover:bg-(--app-bg-2)/50 ${
                  grouped ? 'py-0.5' : 'pt-2 pb-1'
                } ${flashId === msg.id ? 'ring-2 ring-[#A3F51E]/70 bg-[#A3F51E]/10' : ''}`}
                onContextMenu={(e) => menu.open(e, msg)}
              >
                {grouped ? (
                  <div className="w-10 flex-shrink-0 pt-1 text-right">
                    <span className="text-[10px] text-(--app-text)/40 opacity-0 group-hover:opacity-100 transition-opacity">
                      {formatTime(msg.createdAt)}
                    </span>
                  </div>
                ) : (
                  <div className="flex-shrink-0 pt-0.5">
                    <Avatar
                      image={author?.image}
                      initials={author?.initials ?? '??'}
                      name={author?.name ?? 'Desconocido'}
                      size={40}
                    />
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  {!grouped && (
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span
                        className="font-semibold text-sm"
                        style={{ color: isOwn ? 'var(--app-text)' : author?.accent }}
                      >
                        {author?.name ?? 'Desconocido'}
                      </span>
                      <time
                        className="text-[11px] text-(--app-text)/60"
                        dateTime={new Date(msg.createdAt).toISOString()}
                        title={formatFullDate(msg.createdAt)}
                      >
                        {formatTime(msg.createdAt)}
                      </time>
                      {msg.editedAt && (
                        <span className="text-[10px] text-(--app-text)/50 italic">(editado)</span>
                      )}
                      {msg.pending && (
                        <span className="text-[10px] text-(--app-text)/50" aria-label="Enviando">
                          enviando…
                        </span>
                      )}
                      {msg.failed && (
                        <button
                          type="button"
                          onClick={() => onRetry(msg.id)}
                          className="inline-flex items-center gap-1 text-[10px] text-[#F04452] hover:underline"
                        >
                          <AlertCircle className="w-3 h-3" aria-hidden /> No enviado · Reintentar
                        </button>
                      )}
                    </div>
                  )}

                  {editing ? (
                    <div className="mt-1">
                      <textarea
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            saveEdit(msg.id);
                          }
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        aria-label="Editar mensaje"
                        rows={2}
                        className="w-full bg-(--app-bg-2) text-(--app-text) text-sm rounded-md border border-[#7C3AED]/50 px-2 py-1.5 focus:outline-none resize-none"
                      />
                      <div className="flex gap-2 mt-1">
                        <button
                          type="button"
                          onClick={() => saveEdit(msg.id)}
                          className="text-xs px-2 py-1 rounded bg-[#A3F51E] text-[#0A0A0B] font-semibold hover:bg-[#8FD916]"
                        >
                          Guardar
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="text-xs px-2 py-1 rounded bg-(--app-bg-3) text-(--app-text) hover:bg-(--app-bg-4)"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <p className="text-sm text-(--app-text) leading-relaxed whitespace-pre-wrap break-words">
                        {msg.content}
                      </p>
                      <LinkWarning
                        content={msg.content}
                        blockedDomains={social.blockedDomains}
                        enabled={social.safety.warnLinks}
                      />
                    </>
                  )}

                  {msg.reactions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {msg.reactions.map((reaction) => {
                        const mine = reaction.userIds.includes(OWN_USER_ID);
                        return (
                          <button
                            key={reaction.emoji}
                            type="button"
                            onClick={() => onReact(msg.id, reaction.emoji)}
                            aria-pressed={mine}
                            aria-label={`${reaction.emoji} ${reaction.userIds.length} reacciones${mine ? ', has reaccionado' : ''}`}
                            className={`px-2 py-0.5 rounded-md flex items-center gap-1 border transition-colors text-sm ${
                              mine
                                ? 'bg-[#7C3AED]/25 border-[#7C3AED]/60'
                                : 'bg-(--app-bg-3)/60 border-white/10 hover:border-[#7C3AED]/40'
                            }`}
                          >
                            <span aria-hidden>{reaction.emoji}</span>
                            <span className="text-xs text-(--app-text)/80">{reaction.userIds.length}</span>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => setShowEmoji((v) => !v)}
                        aria-label="Añadir reacción"
                        className="px-2 py-0.5 rounded-md bg-(--app-bg-3)/40 border border-white/10 hover:bg-(--app-bg-3)"
                      >
                        <Plus className="w-3.5 h-3.5 text-(--app-text)/60" aria-hidden />
                      </button>
                    </div>
                  )}
                </div>

                {/* Acciones rápidas: visibles en hover Y siempre en táctil */}
                <div className="absolute right-2 -top-3 flex items-center gap-0.5 bg-(--app-bg-3) border border-white/10 rounded-lg shadow-xl px-1 py-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 max-lg:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => onReact(msg.id, '👍')}
                    aria-label={`Reaccionar 👍 al mensaje de ${author?.name ?? 'usuario'}`}
                    className="p-1.5 rounded hover:bg-(--app-bg-4)/70 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#7C3AED]"
                  >
                    <Smile className="w-4 h-4 text-(--app-text)/70" aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => menu.openFromElement(e.currentTarget, msg)}
                    aria-label="Más acciones del mensaje"
                    aria-haspopup="menu"
                    className="p-1.5 rounded hover:bg-(--app-bg-4)/70 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#7C3AED]"
                  >
                    <MoreHorizontal className="w-4 h-4 text-(--app-text)/70" aria-hidden />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Quién está escribiendo. Alto fijo para que el compositor no salte. */}
      <div className="h-5 px-3 sm:px-5 flex items-center">
        {typing && (
          <p className="text-[11px] text-(--app-text)/55 truncate" role="status" aria-live="polite">
            <span className="inline-flex gap-0.5 mr-1.5 align-middle" aria-hidden>
              <span className="w-1 h-1 rounded-full bg-[#A3F51E] animate-pulse" />
              <span className="w-1 h-1 rounded-full bg-[#A3F51E] animate-pulse [animation-delay:150ms]" />
              <span className="w-1 h-1 rounded-full bg-[#A3F51E] animate-pulse [animation-delay:300ms]" />
            </span>
            {typing}…
          </p>
        )}
      </div>

      {/* Emoji rápido */}
      {showEmoji && (
        <div className="px-3 sm:px-5 pb-1">
          <div className="flex items-center gap-1 bg-(--app-bg-2) border border-white/10 rounded-lg px-2 py-1.5 w-fit">
            {QUICK_EMOJI.map((emoji) => (
              <button
                key={emoji}
                type="button"
                aria-label={`Insertar ${emoji}`}
                onClick={() => {
                  setDraft((d) => d + emoji);
                  setShowEmoji(false);
                  inputRef.current?.focus();
                }}
                className="text-lg px-1 rounded hover:bg-(--app-bg-3)"
              >
                <span aria-hidden>{emoji}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Composer */}
      <div className="px-2 sm:px-4 pb-3 sm:pb-4 pt-1">
        <div className="bg-(--app-bg-2) rounded-xl border border-white/10 px-2 sm:px-3 py-2 focus-within:border-[#7C3AED]/50 transition-colors">
          {pendingFiles.length > 0 && (
            <ul className="flex flex-wrap gap-1.5 mb-2 pl-1" aria-label="Archivos por enviar">
              {pendingFiles.map((file, index) => (
                <li
                  key={`${file.name}-${index}`}
                  className="flex items-center gap-1 pl-2 pr-1 py-1 rounded-md bg-(--app-bg-1) border border-white/10 text-[11px] text-(--app-text)/80"
                >
                  <span className="max-w-32 truncate">{file.name}</span>
                  <span className="text-(--app-text)/40">{humanSize(file.size)}</span>
                  <button
                    type="button"
                    onClick={() => setPendingFiles((prev) => prev.filter((_, i) => i !== index))}
                    aria-label={`Quitar ${file.name}`}
                    className="p-0.5 rounded hover:bg-white/10 text-(--app-text)/60"
                  >
                    <X className="w-3 h-3" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {attachError && (
            <p role="alert" className="mb-2 pl-1 text-[11px] text-[#F5B324]">
              {attachError}
            </p>
          )}
          <div className="flex items-end gap-1 sm:gap-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,video/mp4,video/webm,audio/mpeg,audio/ogg,application/pdf"
              onChange={(e) => {
                const chosen = Array.from(e.target.files ?? []);
                // Se acumulan y se filtran por tamaño aquí, antes de subir: el
                // límite del servidor es de 10 MB y decírselo al elegir el
                // archivo es más útil que fallar al enviar.
                const valid = chosen.filter((f) => f.size <= MAX_BYTES);
                const rejected = chosen.length - valid.length;
                setPendingFiles((prev) => [...prev, ...valid].slice(0, 5));
                if (rejected > 0) setAttachError(`${rejected} archivo(s) pasan de 10 MB y se ignoraron`);
                else setAttachError(null);
                e.target.value = '';
              }}
              className="sr-only"
              aria-label="Adjuntar archivos"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Adjuntar archivo"
              title="Adjuntar archivo"
              className="p-2 rounded-md text-(--app-text)/60 hover:text-(--app-text) hover:bg-(--app-bg-3)/60 transition-colors"
            >
              <Plus className="w-5 h-5" aria-hidden />
            </button>
            <label htmlFor="composer-input" className="sr-only">
              Mensaje para {title}
            </label>
            <textarea
              id="composer-input"
              ref={inputRef}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                if (isChannel) notifyTyping(conversationId, myName);
                else if (e.target.value.trim() === '') notifyTypingStopped(conversationId, myName);
              }}
              onKeyDown={onInputKeyDown}
              rows={1}
              placeholder={`Enviar mensaje a ${isChannel ? `#${title}` : title}`}
              className="flex-1 min-w-0 bg-transparent text-(--app-text) placeholder:text-(--app-text)/50 focus:outline-none resize-none max-h-32 py-2 text-sm"
            />
            <button
              type="button"
              onClick={() => setShowEmoji((v) => !v)}
              aria-label="Insertar emoji"
              aria-expanded={showEmoji}
              className="p-2 rounded-md text-(--app-text)/60 hover:text-(--app-text) hover:bg-(--app-bg-3)/60"
            >
              <Smile className="w-5 h-5" aria-hidden />
            </button>
            <button
              type="button"
              onClick={submit}
              disabled={!draft.trim() && pendingFiles.length === 0}
              aria-label="Enviar mensaje"
              className="p-2 rounded-md bg-[#7C3AED] text-white hover:bg-[#6B2ED6] disabled:opacity-30 disabled:pointer-events-none transition-colors"
            >
              <Check className="w-5 h-5" aria-hidden />
            </button>
          </div>
        </div>
        {/* En móvil no: en una columna estrecha se parte letra a letra y queda
            como una tira ilegible. Además en el móvil el teclado ya lo dice. */}
        <p className="hidden sm:block text-[11px] text-(--app-text)/50 mt-1.5 px-1">
          <kbd className="font-sans">Enter</kbd> para enviar ·{' '}
          <kbd className="font-sans">Shift</kbd>+<kbd className="font-sans">Enter</kbd> para salto de línea
        </p>
      </div>

      {menu.state.open && menu.state.target && (
        <ContextMenu
          x={menu.state.x}
          y={menu.state.y}
          items={buildMenu(menu.state.target)}
          onClose={menu.close}
          label={`Acciones del mensaje de ${users[menu.state.target.authorId]?.name ?? 'usuario'}`}
          header={
            <div className="flex items-center gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-(--app-text) leading-tight truncate">
                  {users[menu.state.target.authorId]?.name}
                </p>
                <p className="text-xs text-(--app-text)/50">{formatTime(menu.state.target.createdAt)}</p>
              </div>
            </div>
          }
        />
      )}
      <span className="sr-only">{me?.name}</span>
    </div>
  );
}
