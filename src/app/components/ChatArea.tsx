import { useState } from 'react';
import { Hash, Bell, Pin, Users, Search, Settings, Smile, Plus, Gift, Sticker, Send } from 'lucide-react';

interface Message {
  id: string;
  user: string;
  avatar: string;
  time: string;
  content: string;
  isOwn?: boolean;
  reactions?: { emoji: string; count: number }[];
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

export function ChatArea() {
  const [message, setMessage] = useState('');

  return (
    <div className="flex-1 flex flex-col bg-[#0D0D0D]">
      {/* Channel Header */}
      <div className="h-12 px-3 md:px-4 flex items-center justify-between border-b border-white/5 bg-[#0D0D0D]/80 backdrop-blur-sm shadow-lg">
        <div className="flex items-center gap-2">
          <Hash className="w-5 h-5 text-[#EDEDED]/60" />
          <h2 className="font-bold text-[#EDEDED] text-sm md:text-base">general</h2>
        </div>
        <div className="flex items-center gap-1 md:gap-3">
          <button className="p-2 hover:bg-[#2B2B2B]/50 rounded-md transition-all duration-200 group">
            <Bell className="w-4 h-4 md:w-5 md:h-5 text-[#EDEDED]/60 group-hover:text-[#EDEDED]" />
          </button>
          <button className="hidden sm:block p-2 hover:bg-[#2B2B2B]/50 rounded-md transition-all duration-200 group">
            <Pin className="w-5 h-5 text-[#EDEDED]/60 group-hover:text-[#EDEDED]" />
          </button>
          <button className="hidden sm:block p-2 hover:bg-[#2B2B2B]/50 rounded-md transition-all duration-200 group">
            <Users className="w-5 h-5 text-[#EDEDED]/60 group-hover:text-[#EDEDED]" />
          </button>
          <div className="hidden md:block relative group">
            <input
              type="text"
              placeholder="Buscar"
              className="w-36 px-3 py-1.5 bg-[#1A1A1A] text-[#EDEDED] text-sm rounded-md border border-white/5 focus:outline-none focus:border-[#5865F2]/50 focus:shadow-lg focus:shadow-[#5865F2]/20 transition-all duration-200 placeholder:text-[#EDEDED]/40"
            />
            <Search className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-[#EDEDED]/40 pointer-events-none" />
          </div>
          <button className="p-2 hover:bg-[#2B2B2B]/50 rounded-md transition-all duration-200 group">
            <Settings className="w-4 h-4 md:w-5 md:h-5 text-[#EDEDED]/60 group-hover:text-[#EDEDED]" />
          </button>
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 scrollbar-thin scrollbar-thumb-[#2B2B2B] scrollbar-track-transparent">
        {/* Welcome Message */}
        <div className="flex flex-col items-center justify-center py-8">
          <div className="w-16 h-16 bg-[#2B2B2B] rounded-full flex items-center justify-center mb-4">
            <Hash className="w-8 h-8 text-[#EDEDED]/60" />
          </div>
          <h3 className="font-bold text-xl text-[#EDEDED] mb-2">¡Bienvenido a #general!</h3>
          <p className="text-[#EDEDED]/60 text-sm">Este es el inicio del canal #general.</p>
        </div>

        {/* Messages */}
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex gap-3 px-4 py-2 rounded-xl transition-all duration-200 hover:bg-[#1A1A1A]/50 ${
              msg.isOwn ? 'bg-[#1A1A1A]/30 border border-[#5865F2]/20 shadow-lg shadow-[#5865F2]/5' : ''
            }`}
          >
            <div className="relative flex-shrink-0">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#5865F2] to-[#3BA55D] flex items-center justify-center font-semibold text-sm text-white">
                {msg.avatar}
              </div>
              {msg.isOwn && (
                <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-[#3BA55D] border-2 border-[#0D0D0D] rounded-full shadow-lg shadow-[#3BA55D]/50"></div>
              )}
            </div>
            <div className="flex-1">
              <div className="flex items-baseline gap-2 mb-1">
                <span className="font-semibold text-[#EDEDED]">{msg.user}</span>
                <span className="text-xs text-[#EDEDED]/40">{msg.time}</span>
              </div>
              <p className="text-[#EDEDED]/90 text-sm leading-relaxed">{msg.content}</p>
              {msg.reactions && (
                <div className="flex gap-2 mt-2">
                  {msg.reactions.map((reaction, idx) => (
                    <button
                      key={idx}
                      className="px-2 py-1 bg-[#2B2B2B]/50 border border-white/5 rounded-md flex items-center gap-1 hover:bg-[#2B2B2B] hover:border-[#5865F2]/30 transition-all duration-200 hover:shadow-lg hover:shadow-[#5865F2]/10"
                    >
                      <span className="text-sm">{reaction.emoji}</span>
                      <span className="text-xs text-[#EDEDED]/60">{reaction.count}</span>
                    </button>
                  ))}
                  <button className="px-2 py-1 bg-[#2B2B2B]/30 border border-white/5 rounded-md hover:bg-[#2B2B2B] hover:border-[#5865F2]/30 transition-all duration-200">
                    <Plus className="w-3 h-3 text-[#EDEDED]/40" />
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Message Input */}
      <div className="px-4 pb-6 pt-2">
        <div className="bg-[#1A1A1A]/80 backdrop-blur-sm rounded-xl border border-white/5 px-4 py-3 shadow-lg">
          <div className="flex items-center gap-2">
            <button className="p-2 hover:bg-[#2B2B2B]/50 rounded-md transition-all duration-200 group">
              <Plus className="w-5 h-5 text-[#EDEDED]/60 group-hover:text-[#EDEDED]" />
            </button>
            <input
              type="text"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Enviar mensaje a #general"
              className="flex-1 bg-transparent text-[#EDEDED] placeholder:text-[#EDEDED]/40 focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <button className="p-2 hover:bg-[#2B2B2B]/50 rounded-md transition-all duration-200 group">
                <Gift className="w-5 h-5 text-[#EDEDED]/60 group-hover:text-[#EDEDED]" />
              </button>
              <button className="p-2 hover:bg-[#2B2B2B]/50 rounded-md transition-all duration-200 group">
                <Sticker className="w-5 h-5 text-[#EDEDED]/60 group-hover:text-[#EDEDED]" />
              </button>
              <button className="p-2 hover:bg-[#2B2B2B]/50 rounded-md transition-all duration-200 group">
                <Smile className="w-5 h-5 text-[#EDEDED]/60 group-hover:text-[#EDEDED]" />
              </button>
              {message && (
                <button className="p-2 bg-[#5865F2] hover:bg-[#4752C4] rounded-md transition-all duration-200 shadow-lg shadow-[#5865F2]/30 hover:shadow-[#5865F2]/50">
                  <Send className="w-5 h-5 text-white" />
                </button>
              )}
            </div>
          </div>
        </div>
        <p className="text-xs text-[#EDEDED]/40 mt-2 px-2">
          Usa <span className="bg-[#2B2B2B] px-1 rounded">Shift + Enter</span> para salto de línea
        </p>
      </div>
    </div>
  );
}