import { useMemo, useState } from 'react';
import { ArrowLeft, MessageSquare, Plus, Search, Users, X } from 'lucide-react';
import type { DmConversation, Friendship, User } from '../types';
import { Avatar } from './Avatar';
import { IconButton } from './ui/IconButton';
import { formatRelative } from '../lib/format';
import { FriendsPanel } from './FriendsPanel';

interface HomeSidebarProps {
  dms: DmConversation[];
  users: Record<string, User>;
  messages: Record<string, { createdAt: number; content: string; authorId: string }[]>;
  unread: Record<string, number>;
  selected: string | null;
  onSelect: (id: string) => void;
  onBack: () => void;
  /** Amigos y solicitudes. */
  friends?: Friendship[];
  friendRequests?: Friendship[];
  friendOutgoing?: Friendship[];
  /** Abrir la conversación con un amigo (la crea si no existe). */
  onOpenFriend?: (friend: Friendship) => void;
}

export function HomeSidebar({
  dms,
  users,
  messages,
  unread,
  selected,
  onSelect,
  onBack,
  friends = [],
  friendRequests = [],
  friendOutgoing = [],
  onOpenFriend,
}: HomeSidebarProps) {
  const [query, setQuery] = useState('');
  /**
   * Conversaciones o amigos.
   *
   * Antes solo existían las conversaciones y el buscador prometía «iniciar
   * conversación» sin poder hacerlo. Ahora la pestaña existe de verdad.
   */
  const [view, setView] = useState<'dms' | 'friends'>('dms');

  const sorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dms
      .map((dm) => {
        const user = users[dm.userId];
        const msgs = messages[dm.id] ?? [];
        const last = msgs[msgs.length - 1];
        return { dm, user, last };
      })
      .filter(({ user }) => user && (!q || user.name.toLowerCase().includes(q) || user.handle.includes(q)))
      .sort((a, b) => (b.last?.createdAt ?? 0) - (a.last?.createdAt ?? 0));
  }, [dms, users, messages, query]);

  return (
    <div className="w-full h-full bg-(--app-bg-2) flex flex-col border-r border-white/5">
      <div className="h-[calc(3rem+var(--safe-top,0px))] pt-[var(--safe-top,0px)] px-3 flex items-center gap-2 border-b border-white/10 bg-(--app-bg-2)/90">
        <IconButton label="Volver a los servidores" size="sm" onClick={onBack} className="md:hidden">
          <ArrowLeft className="w-5 h-5" aria-hidden />
        </IconButton>
        <h1 className="font-semibold text-(--app-text) text-sm">
          {view === 'dms' ? 'Mensajes Directos' : 'Amigos'}
        </h1>
      </div>

      {/* Conversaciones | Amigos */}
      <div className="px-2 pt-2 flex gap-1">
        <button
          type="button"
          onClick={() => setView('dms')}
          aria-current={view === 'dms' ? 'page' : undefined}
          className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md text-xs font-semibold transition-colors ${
            view === 'dms' ? 'bg-(--app-bg-3) text-(--app-text)' : 'text-(--app-text)/60 hover:text-(--app-text)'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" aria-hidden />
          Chats
        </button>
        <button
          type="button"
          onClick={() => setView('friends')}
          aria-current={view === 'friends' ? 'page' : undefined}
          className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md text-xs font-semibold transition-colors relative ${
            view === 'friends' ? 'bg-(--app-bg-3) text-(--app-text)' : 'text-(--app-text)/60 hover:text-(--app-text)'
          }`}
        >
          <Users className="w-3.5 h-3.5" aria-hidden />
          Amigos
          {friendRequests.length > 0 && (
            <span className="ml-0.5 min-w-4 h-4 px-1 rounded-full bg-[#F04452] text-white text-[10px] font-bold flex items-center justify-center">
              {friendRequests.length > 9 ? '9+' : friendRequests.length}
              <span className="sr-only"> solicitudes</span>
            </span>
          )}
        </button>
      </div>

      {view === 'friends' && onOpenFriend ? (
        <div className="flex-1 min-h-0 pt-1">
          <FriendsPanel
            friends={friends}
            requests={friendRequests}
            outgoing={friendOutgoing}
            onOpenDm={(friend) => {
              setView('dms');
              onOpenFriend(friend);
            }}
          />
        </div>
      ) : (
        <>
      <div className="px-3 pt-3">
        <div className="relative">
          <label htmlFor="dm-search" className="sr-only">
            Buscar conversaciones
          </label>
          <input
            id="dm-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar o iniciar conversación"
            className="w-full pl-3 pr-8 py-2 bg-(--app-bg-1) text-(--app-text) text-sm rounded-md border border-white/10 focus:outline-none focus:border-[#7C3AED]/60 placeholder:text-(--app-text)/50"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded text-(--app-text)/50 hover:text-(--app-text)"
            >
              <X className="w-3.5 h-3.5" aria-hidden />
            </button>
          ) : (
            <Search
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-(--app-text)/40 pointer-events-none"
              aria-hidden
            />
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-3 md:pb-16 scrollbar-thin">
        <div className="flex items-center justify-between px-2 mb-2 group">
          <h2 className="text-xs font-semibold text-(--app-text)/70 uppercase tracking-wide">
            Conversaciones — {sorted.length}
          </h2>
          <IconButton label="Nueva conversación" size="sm" disabled className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100">
            <Plus className="w-4 h-4" aria-hidden />
          </IconButton>
        </div>

        {sorted.length === 0 ? (
          <p className="px-2 py-4 text-sm text-(--app-text)/60">
            {query ? `No hay coincidencias para “${query}”.` : 'No hay conversaciones todavía.'}
          </p>
        ) : (
          <ul className="space-y-0.5">
            {sorted.map(({ dm, user, last }) => {
              const count = unread[dm.id] ?? 0;
              const isActive = selected === dm.id;
              return (
                <li key={dm.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(dm.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full min-w-0 flex items-center gap-2.5 px-2 py-2 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] ${
                      isActive
                        ? 'bg-(--app-bg-3) text-white'
                        : 'text-(--app-text)/80 hover:bg-(--app-bg-3)/60 hover:text-(--app-text)'
                    }`}
                  >
                    <Avatar
                      image={user.image}
                      initials={user.initials}
                      name={user.name}
                      size={34}
                      status={user.status}
                    />
                    <span className="flex-1 min-w-0 text-left">
                      <span className={`block text-sm truncate ${count > 0 ? 'font-bold text-white' : 'font-medium'}`}>
                        {user.name}
                      </span>
                      <span className="block text-xs truncate text-(--app-text)/60">
                        {last ? last.content : 'Sin mensajes'}
                      </span>
                    </span>
                    <span className="flex flex-col items-end gap-1 flex-shrink-0">
                      {last && (
                        <span className="text-[10px] text-(--app-text)/50">
                          {formatRelative(last.createdAt)}
                        </span>
                      )}
                      {count > 0 && (
                        <span className="min-w-4 h-4 px-1 rounded-full bg-[#F04452] text-white text-[10px] font-bold flex items-center justify-center">
                          {count > 9 ? '9+' : count}
                          <span className="sr-only"> mensajes sin leer</span>
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
        </>
      )}
    </div>
  );
}
