import { useState } from 'react';
import {
  Hash,
  Bell,
  Pin,
  Users,
  Search,
  Settings,
  Smile,
  Plus,
  Gift,
  Sticker,
  Send,
  Music,
  MessageSquare,
  Copy,
  Link2,
  Pencil,
  Bookmark,
  Trash2,
} from 'lucide-react';
import { AvatarDecoration } from './AvatarDecoration';
import { ContextMenu, useContextMenu, type ContextMenuItem } from './ContextMenu';

interface Message {
  id: string;
  user: string;
  avatar: string;
  time: string;
  content: string;
  isOwn?: boolean;
  reactions?: { emoji: string; count: number }[];
}

interface ChatAreaProps {
  onToggleMusic: () => void;
  musicActive: boolean;
  selectedChannel?: string | null;
  onCloseChannel?: () => void;
}

const messages: Message[] = [
  {
    id: '1',
    user: 'AlexDev',
    avatar: 'AD',
    time: '10:30',
    content: '¡Hola a todos! ¿Alguien sabe cómo implementar glassmorphism en React?',
    reactions: [{ emoji: '👍', count: 3 }, { emoji: '🔥', count: 1 }],
  },
  {
    id: '2',
    user: 'SaraDesign',
    avatar: 'SD',
    time: '10:32',
    content: 'Claro! Necesitas usar backdrop-filter con blur. Te comparto un ejemplo.',
  },
  {
    id: '3',
    user: 'JohnDoe',
    avatar: 'JD',
    time: '10:35',
    content: 'Perfecto, gracias! Estoy trabajando en una interfaz premium y esto es justo lo que necesitaba.',
    isOwn: true,
    reactions: [{ emoji: '🚀', count: 2 }],
  },
  {
    id: '4',
    user: 'MikeCode',
    avatar: 'MC',
    time: '10:40',
    content: 'Si necesitas inspiración, revisa el diseño de Discord. Tienen muy buenos efectos visuales.',
  },
];

export function ChatArea({ onToggleMusic, musicActive, selectedChannel, onCloseChannel }: ChatAreaProps) {
  const [message, setMessage] = useState('');
  const menu = useContextMenu<Message>();

  const buildMenuItems = (msg: Message): ContextMenuItem[] => {
    return [
      { id: 'react', label: 'Reaccionar', icon: Smile },
      { id: 'reply', label: 'Responder', icon: MessageSquare },
      { id: 'pin', label: 'Fijar mensaje', icon: Pin },
      { id: 'copy', label: 'Copiar texto', icon: Copy, onClick: () => navigator.clipboard?.writeText(msg.content) },
      { id: 'link', label: 'Copiar enlace del mensaje', icon: Link2 },
      { id: 'sep1', label: '', separator: true },
      { id: 'edit', label: 'Editar mensaje', icon: Pencil, disabled: !msg.isOwn },
      { id: 'unread', label: 'Marcar como no leído', icon: Bookmark, disabled: !msg.isOwn },
      { id: 'sep2', label: '', separator: true },
      { id: 'delete', label: 'Eliminar mensaje', icon: Trash2, danger: true, disabled: !msg.isOwn },
    ];
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col bg-(--app-bg-1)">
      {/* Channel Header */}
      <div className="h-12 px-3 md:px-4 flex items-center justify-between border-b border-white/5 bg-(--app-bg-1)/80 backdrop-blur-sm shadow-lg">
        <div className="flex items-center gap-2">
          {selectedChannel && (
            <button
              className="md:hidden p-1.5 hover:bg-(--app-bg-3)/50 rounded-md transition-colors duration-200"
              onClick={onCloseChannel}
              aria-label="Volver"
            >
              <Hash className="w-5 h-5 text-(--app-text)" />
            </button>
          )}
          <Hash className="w-5 h-5 text-(--app-text)/60" />
          <h2 className="font-bold text-(--app-text) text-sm md:text-base">{selectedChannel || 'general'}</h2>
        </div>
        <div className="flex items-center gap-1 md:gap-3">
          <button
            onClick={onToggleMusic}
            className={`p-2 hover:bg-(--app-bg-3)/50 rounded-md transition-all duration-200 group ${
              musicActive ? 'text-[#5865F2]' : 'text-(--app-text)/40'
            }`}
          >
            <Music className="w-4 h-4 md:w-5 md:h-5 group-hover:text-[#7289DA]" />
          </button>
          <button className="p-2 hover:bg-(--app-bg-3)/50 rounded-md transition-all duration-200 group">
            <Bell className="w-4 h-4 md:w-5 md:h-5 text-(--app-text)/60 group-hover:text-(--app-text)" />
          </button>
          <button className="hidden sm:block p-2 hover:bg-(--app-bg-3)/50 rounded-md transition-all duration-200 group">
            <Pin className="w-5 h-5 text-(--app-text)/60 group-hover:text-(--app-text)" />
          </button>
          <button className="hidden sm:block p-2 hover:bg-(--app-bg-3)/50 rounded-md transition-all duration-200 group">
            <Users className="w-5 h-5 text-(--app-text)/60 group-hover:text-(--app-text)" />
          </button>
          <div className="hidden md:block relative group">
            <input
              type="text"
              placeholder="Buscar"
              className="w-36 px-3 py-1.5 bg-(--app-bg-2) text-(--app-text) text-sm rounded-md border border-white/5 focus:outline-none focus:border-[#5865F2]/50 focus:shadow-lg focus:shadow-[#5865F2]/20 transition-all duration-200 placeholder:text-(--app-text)/40"
            />
            <Search className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-(--app-text)/40 pointer-events-none" />
          </div>
          <button className="p-2 hover:bg-(--app-bg-3)/50 rounded-md transition-all duration-200 group">
            <Settings className="w-4 h-4 md:w-5 md:h-5 text-(--app-text)/60 group-hover:text-(--app-text)" />
          </button>
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 scrollbar-thin scrollbar-thumb-(--app-bg-3) scrollbar-track-transparent">
        {/* Welcome Message */}
        <div className="flex flex-col items-center justify-center py-8">
          <div className="w-16 h-16 bg-(--app-bg-3) rounded-full flex items-center justify-center mb-4">
            <Hash className="w-8 h-8 text-(--app-text)/60" />
          </div>
          <h3 className="font-bold text-xl text-(--app-text) mb-2">¡Bienvenido a #general!</h3>
          <p className="text-(--app-text)/60 text-sm">Este es el inicio del canal #general.</p>
        </div>

        {/* Messages */}
        {messages.map((msg) => (
          <div
            key={msg.id}
            onContextMenu={(e) => menu.open(e, msg)}
            className="flex gap-3 px-4 py-2 rounded-xl transition-all duration-200 border border-transparent hover:border-[#5865F2]/25 hover:bg-(--app-bg-2)/30 hover:shadow-lg hover:shadow-[#5865F2]/5"
          >
            <div className="relative w-10 h-10 flex-shrink-0">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#5865F2] to-[#3BA55D] flex items-center justify-center font-semibold text-sm text-white">
                {msg.avatar}
              </div>
              <AvatarDecoration size={40} />
              {msg.isOwn && (
                <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-[#3BA55D] border-2 border-(--app-bg-1) rounded-full shadow-lg shadow-[#3BA55D]/50"></div>
              )}
            </div>
            <div className="flex-1">
              <div className="flex items-baseline gap-2 mb-1">
                <span className="font-semibold text-(--app-text)">{msg.user}</span>
                <span className="text-xs text-(--app-text)/40">{msg.time}</span>
              </div>
              <p className="text-(--app-text)/90 text-sm leading-relaxed">{msg.content}</p>
              {msg.reactions && (
                <div className="flex gap-2 mt-2">
                  {msg.reactions.map((reaction, idx) => (
                    <button
                      key={idx}
                      className="px-2 py-1 bg-(--app-bg-3)/50 border border-white/5 rounded-md flex items-center gap-1 hover:bg-(--app-bg-3) hover:border-[#5865F2]/30 transition-all duration-200 hover:shadow-lg hover:shadow-[#5865F2]/10"
                    >
                      <span className="text-sm">{reaction.emoji}</span>
                      <span className="text-xs text-(--app-text)/60">{reaction.count}</span>
                    </button>
                  ))}
                  <button className="px-2 py-1 bg-(--app-bg-3)/30 border border-white/5 rounded-md hover:bg-(--app-bg-3) hover:border-[#5865F2]/30 transition-all duration-200">
                    <Plus className="w-3 h-3 text-(--app-text)/40" />
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}

      </div>

      {/* Message Input */}
      <div className="px-2 sm:px-4 pb-4 sm:pb-6 pt-2">
        <div className="bg-(--app-bg-2)/80 backdrop-blur-sm rounded-xl border border-white/5 px-2 sm:px-4 py-2 sm:py-3 shadow-lg">
          <div className="flex items-center gap-1 sm:gap-2">
            <button className="p-1.5 sm:p-2 hover:bg-(--app-bg-3)/50 rounded-md transition-all duration-200 group">
              <Plus className="w-5 h-5 text-(--app-text)/60 group-hover:text-(--app-text)" />
            </button>
            <input
              type="text"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Enviar mensaje a #general"
              className="flex-1 min-w-0 bg-transparent text-(--app-text) placeholder:text-(--app-text)/40 focus:outline-none"
            />
            <div className="flex items-center gap-1 sm:gap-2">
              <button className="hidden sm:block p-1.5 sm:p-2 hover:bg-(--app-bg-3)/50 rounded-md transition-all duration-200 group">
                <Gift className="w-5 h-5 text-(--app-text)/60 group-hover:text-(--app-text)" />
              </button>
              <button className="hidden sm:block p-1.5 sm:p-2 hover:bg-(--app-bg-3)/50 rounded-md transition-all duration-200 group">
                <Sticker className="w-5 h-5 text-(--app-text)/60 group-hover:text-(--app-text)" />
              </button>
              <button className="p-1.5 sm:p-2 hover:bg-(--app-bg-3)/50 rounded-md transition-all duration-200 group">
                <Smile className="w-5 h-5 text-(--app-text)/60 group-hover:text-(--app-text)" />
              </button>
              {message && (
                <button className="p-1.5 sm:p-2 bg-[#5865F2] hover:bg-[#4752C4] rounded-md transition-all duration-200 shadow-lg shadow-[#5865F2]/30 hover:shadow-[#5865F2]/50">
                  <Send className="w-5 h-5 text-white" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Context Menu */}
      {menu.state.open && menu.state.target && (
        <ContextMenu
          x={menu.state.x}
          y={menu.state.y}
          items={buildMenuItems(menu.state.target)}
          onClose={menu.close}
          header={
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#5865F2] to-[#3BA55D] flex items-center justify-center font-semibold text-xs text-white flex-shrink-0">
                {menu.state.target.avatar}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-(--app-text) leading-tight truncate">{menu.state.target.user}</p>
                <p className="text-xs text-(--app-text)/50">{menu.state.target.time}</p>
              </div>
            </div>
          }
        />
      )}
    </div>
  );
}