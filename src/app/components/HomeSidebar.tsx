import { useState } from 'react';
import { Search, Settings, Plus } from 'lucide-react';
import { dmUsers, statusColors } from '../data/dm';
import type { DMUser } from '../data/dm';
import { AvatarDecoration } from './AvatarDecoration';
import userRowBg from '../../../img/user-row-bg.png';

interface HomeSidebarProps {
  selected: string | null;
  onSelect: (id: string) => void;
  onOpenSettings: () => void;
}

export function HomeSidebar({ selected, onSelect, onOpenSettings }: HomeSidebarProps) {
  const [query, setQuery] = useState('');

  const filtered = dmUsers.filter((u) => u.name.toLowerCase().includes(query.toLowerCase()));

  return (
    <div className="w-full h-full bg-(--app-bg-2) flex flex-col border-r border-white/5">
      {/* Header */}
      <div className="h-12 px-4 flex items-center justify-between border-b border-white/10 shadow-lg backdrop-blur-sm bg-(--app-bg-2)/80">
        <h3 className="font-semibold text-(--app-text)">Mensajes Directos</h3>
      </div>

      {/* Search */}
      <div className="px-3 pt-3">
        <div className="relative">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar o iniciar conversación"
            className="w-full px-3 py-1.5 bg-(--app-bg-1) text-(--app-text) text-sm rounded-md border border-white/5 focus:outline-none focus:border-[#5865F2]/50 transition-all duration-200 placeholder:text-(--app-text)/40"
          />
          <Search className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-(--app-text)/40 pointer-events-none" />
        </div>
      </div>

      {/* DM List */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden px-2 py-3 md:pb-16 pr-4 scrollbar-thin scrollbar-thumb-(--app-bg-3) scrollbar-track-transparent">
        <div className="flex items-center justify-between px-2 mb-2 group">
          <h4 className="text-xs font-semibold text-(--app-text)/60 uppercase tracking-wide">
            Conversaciones
          </h4>
          <Plus className="w-4 h-4 text-(--app-text)/60 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer hover:text-(--app-text)" />
        </div>
        {filtered.length === 0 ? (
          <p className="px-2 py-4 text-sm text-(--app-text)/40">No se encontraron conversaciones</p>
        ) : (
          <div className="space-y-0.5">
            {filtered.map((user) => (
              <button
                key={user.id}
                onClick={() => onSelect(user.id)}
                className={`relative w-full min-w-0 flex items-center gap-2 px-3 py-2 rounded-lg transition-all duration-200 group ${
                  selected === user.id
                    ? 'bg-(--app-bg-3)/80 text-white backdrop-blur-sm'
                    : 'text-(--app-text)/70 hover:bg-(--app-bg-3)/50 hover:text-(--app-text)'
                }`}
              >
                <img
                  src={userRowBg}
                  alt=""
                  aria-hidden
                  className="absolute inset-0 w-full h-full rounded-lg opacity-40 pointer-events-none"
                />
                <div className="relative flex-shrink-0">
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#5865F2] to-[#3BA55D] flex items-center justify-center font-semibold text-xs text-white">
                    {user.avatar}
                  </div>
                  <AvatarDecoration size={32} />
                  <div
                    className="absolute bottom-0 right-0 w-3 h-3 border-2 border-(--app-bg-2) rounded-full"
                    style={{ backgroundColor: statusColors[user.status] }}
                  ></div>
                </div>
                <div className="relative flex-1 min-w-0 text-left overflow-hidden">
                  <span className={`block text-sm truncate ${user.unread ? 'font-bold text-white' : 'font-medium'}`}>
                    {user.name}
                  </span>
                  <span className={`block text-xs truncate ${user.unread ? 'text-(--app-text)/80' : 'text-(--app-text)/40'}`}>
                    {user.lastMessage}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
