import { useState, useRef, useEffect } from 'react';
import {
  ArrowLeft,
  Plus,
  Gift,
  Sticker,
  Smile,
  Send,
  Music,
  Phone,
  Video,
  MoreHorizontal,
  Check,
  CheckCheck,
  MessageSquare,
  Pin,
  Copy,
  Link2,
  Pencil,
  Bookmark,
  Trash2,
} from 'lucide-react';
import type { DMUser, DMMessage } from '../data/dm';
import { dmMessages, statusColors } from '../data/dm';
import { AvatarDecoration } from './AvatarDecoration';
import { ContextMenu, useContextMenu, type ContextMenuItem } from './ContextMenu';

interface DMChannelProps {
  user: DMUser;
  onBack: () => void;
  onToggleMusic: () => void;
  musicActive: boolean;
}

const statusLabel: Record<DMUser['status'], string> = {
  online: 'En línea',
  idle: 'Inactivo',
  offline: 'Desconectado',
};

const authorColors: Record<string, string> = {
  AlexDev: '#7289DA',
  SaraDesign: '#EB459E',
  MikeCode: '#FAA61A',
  EmilyUI: '#3BA55D',
  DavidPM: '#F04747',
  LisaQA: '#5865F2',
};

const OWN_NAME = 'elsanchezok';

export function DMChannel({ user, onBack, onToggleMusic, musicActive }: DMChannelProps) {
  const [messages, setMessages] = useState<DMMessage[]>(dmMessages[user.id] ?? []);
  const [message, setMessage] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [reactions, setReactions] = useState<Record<string, { emoji: string; count: number }[]>>(() => {
    const map: Record<string, { emoji: string; count: number }[]> = {};
    for (const msg of dmMessages[user.id] ?? []) {
      if (msg.reactions) map[msg.id] = [...msg.reactions];
    }
    return map;
  });
  const scrollRef = useRef<HTMLDivElement>(null);
  const menu = useContextMenu<DMMessage>();

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, user.id]);

  useEffect(() => {
    let t1: number;
    let t2: number;
    const schedule = () => {
      t1 = window.setTimeout(() => {
        setIsTyping(true);
        t2 = window.setTimeout(() => {
          setIsTyping(false);
          schedule();
        }, 3200);
      }, 7000);
    };
    schedule();
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  const sendMessage = () => {
    const text = message.trim();
    if (!text) return;
    const now = new Date();
    const time = `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`;
    const id = `own-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id, author: OWN_NAME, initials: 'ES', time, content: text, read: false },
    ]);
    setMessage('');
    setIsTyping(false);
    window.setTimeout(() => {
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, read: true } : m)));
    }, 1800);
  };

  const toggleReaction = (msgId: string, emoji: string) => {
    setReactions((prev) => {
      const current = prev[msgId] ?? [];
      const existing = current.find((r) => r.emoji === emoji);
      if (existing) {
        const next = existing.count > 1 ? current.map((r) => (r.emoji === emoji ? { ...r, count: r.count - 1 } : r)).filter((r) => r.count > 0) : current.filter((r) => r.emoji !== emoji);
        return { ...prev, [msgId]: next };
      }
      return { ...prev, [msgId]: [...current, { emoji, count: 1 }] };
    });
  };

  const removeMessage = (msgId: string) => {
    setMessages((prev) => prev.filter((m) => m.id !== msgId));
  };

  const buildMenuItems = (msg: DMMessage): ContextMenuItem[] => {
    const isOwn = msg.author === OWN_NAME;
    return [
      { id: 'react', label: 'Reaccionar', icon: Smile },
      { id: 'reply', label: 'Responder', icon: MessageSquare },
      { id: 'pin', label: 'Fijar mensaje', icon: Pin },
      { id: 'copy', label: 'Copiar texto', icon: Copy, onClick: () => navigator.clipboard?.writeText(msg.content) },
      { id: 'link', label: 'Copiar enlace del mensaje', icon: Link2 },
      { id: 'sep1', label: '', separator: true },
      { id: 'edit', label: 'Editar mensaje', icon: Pencil, disabled: !isOwn },
      { id: 'unread', label: 'Marcar como no leído', icon: Bookmark, disabled: !isOwn },
      { id: 'sep2', label: '', separator: true },
      {
        id: 'delete',
        label: 'Eliminar mensaje',
        icon: Trash2,
        danger: true,
        disabled: !isOwn,
        onClick: () => removeMessage(msg.id),
      },
    ];
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col bg-(--app-bg-1)">
      {/* Header */}
      <div className="h-12 px-3 md:px-4 flex items-center justify-between border-b border-white/5 bg-(--app-bg-1)/80 backdrop-blur-sm shadow-lg">
        <div className="flex items-center gap-2 md:gap-3 min-w-0">
          <button
            onClick={onBack}
            className="p-1.5 hover:bg-(--app-bg-3)/50 rounded-md transition-colors duration-200 group"
          >
            <ArrowLeft className="w-5 h-5 text-(--app-text)/60 group-hover:text-(--app-text)" />
          </button>
          <div className="relative flex-shrink-0">
            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#5865F2] to-[#3BA55D] flex items-center justify-center font-semibold text-xs text-white">
              {user.avatar}
            </div>
            <AvatarDecoration size={28} />
            <div
              className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-(--app-bg-1)"
              style={{ backgroundColor: statusColors[user.status] }}
            ></div>
          </div>
          <div className="min-w-0">
            <h2 className="font-bold text-(--app-text) text-sm md:text-base truncate">{user.name}</h2>
            <p className="text-xs text-(--app-text)/60 hidden sm:flex items-center gap-1">
              {isTyping ? (
                <>
                  <span className="text-[#3BA55D] font-medium">Escribiendo</span>
                  <span className="flex gap-0.5 items-center">
                    <span className="w-1 h-1 bg-[#3BA55D] rounded-full animate-bounce [animation-delay:0ms]"></span>
                    <span className="w-1 h-1 bg-[#3BA55D] rounded-full animate-bounce [animation-delay:120ms]"></span>
                    <span className="w-1 h-1 bg-[#3BA55D] rounded-full animate-bounce [animation-delay:240ms]"></span>
                  </span>
                </>
              ) : (
                statusLabel[user.status]
              )}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 md:gap-2">
          <button className="p-2 hover:bg-(--app-bg-3)/50 rounded-md transition-all duration-200 group">
            <Phone className="w-4 h-4 md:w-5 md:h-5 text-(--app-text)/60 group-hover:text-[#3BA55D]" />
          </button>
          <button className="hidden sm:block p-2 hover:bg-(--app-bg-3)/50 rounded-md transition-all duration-200 group">
            <Video className="w-4 h-4 md:w-5 md:h-5 text-(--app-text)/60 group-hover:text-[#3BA55D]" />
          </button>
          <button
            onClick={onToggleMusic}
            className={`p-2 hover:bg-(--app-bg-3)/50 rounded-md transition-all duration-200 group ${
              musicActive ? 'text-[#5865F2]' : 'text-(--app-text)/40'
            }`}
          >
            <Music className="w-4 h-4 md:w-5 md:h-5 group-hover:text-[#7289DA]" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 scrollbar-thin scrollbar-thumb-(--app-bg-3) scrollbar-track-transparent"
      >
        {/* Date separator */}
        <div className="flex items-center gap-3 mb-4">
          <div className="flex-1 h-px bg-white/5"></div>
          <span className="text-[11px] font-semibold text-(--app-text)/50 uppercase tracking-wider">Hoy</span>
          <div className="flex-1 h-px bg-white/5"></div>
        </div>

        {messages.map((msg, idx) => {
          const isFirstOfGroup = idx === 0 || messages[idx - 1].author !== msg.author;
          const isOwn = msg.author === OWN_NAME;
          const msgReactions = reactions[msg.id] ?? [];
          return (
            <div
              key={msg.id}
              onContextMenu={(e) => menu.open(e, msg)}
              className={`group relative flex gap-3 px-2 py-1 rounded-lg transition-all duration-150 border border-transparent hover:border-[#5865F2]/25 hover:bg-(--app-bg-2)/30 hover:shadow-lg hover:shadow-[#5865F2]/5 ${
                isFirstOfGroup ? 'mt-2' : ''
              }`}
            >
              {isFirstOfGroup ? (
                <div className="relative w-9 h-9 rounded-full bg-gradient-to-br from-[#5865F2] to-[#3BA55D] flex items-center justify-center font-semibold text-xs text-white flex-shrink-0 self-start">
                  {msg.initials}
                  <AvatarDecoration size={36} />
                  {isOwn && (
                    <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-[#3BA55D] border-2 border-(--app-bg-1) rounded-full"></div>
                  )}
                </div>
              ) : (
                <div className="w-9 flex-shrink-0"></div>
              )}
              <div className="min-w-0 flex-1">
                {isFirstOfGroup && (
                  <div className="flex items-baseline gap-2">
                    <span
                      className="font-semibold text-sm"
                      style={{ color: isOwn ? 'var(--app-text)' : (authorColors[msg.author] ?? 'var(--app-text)') }}
                    >
                      {msg.author}
                    </span>
                    <span className="text-xs text-(--app-text)/40">Hoy a las {msg.time}</span>
                    {isOwn && (
                      <span className="inline-flex items-center gap-0.5 text-xs">
                        {msg.read ? (
                          <CheckCheck className="w-3.5 h-3.5 text-[#5865F2]" />
                        ) : (
                          <Check className="w-3.5 h-3.5 text-(--app-text)/40" />
                        )}
                      </span>
                    )}
                  </div>
                )}
                <p className="text-sm text-(--app-text)/90 leading-relaxed">{msg.content}</p>
                {msgReactions.length > 0 && (
                  <div className="flex gap-1.5 mt-1.5 flex-wrap">
                    {msgReactions.map((reaction) => (
                      <button
                        key={reaction.emoji}
                        onClick={() => toggleReaction(msg.id, reaction.emoji)}
                        className="px-2 py-0.5 bg-(--app-bg-3)/50 border border-white/5 rounded-md flex items-center gap-1 hover:bg-(--app-bg-3) hover:border-[#5865F2]/30 transition-all duration-200"
                      >
                        <span className="text-sm">{reaction.emoji}</span>
                        <span className="text-xs text-(--app-text)/60">{reaction.count}</span>
                      </button>
                    ))}
                    <button
                      onClick={() => toggleReaction(msg.id, '👍')}
                      className="px-2 py-0.5 bg-(--app-bg-3)/30 border border-white/5 rounded-md hover:bg-(--app-bg-3) hover:border-[#5865F2]/30 transition-all duration-200"
                    >
                      <Plus className="w-3.5 h-3.5 text-(--app-text)/40" />
                    </button>
                  </div>
                )}
              </div>

              {/* Hover quick actions */}
              <div className="absolute right-2 top-0.5 hidden group-hover:flex items-center gap-0.5 bg-(--app-bg-3)/90 backdrop-blur-sm border border-white/10 rounded-lg shadow-xl px-1 py-0.5 z-10">
                <button
                  onClick={() => toggleReaction(msg.id, '👍')}
                  className="p-1 hover:bg-(--app-bg-4)/60 rounded-md transition-colors duration-150"
                >
                  <Smile className="w-3.5 h-3.5 text-(--app-text)/60 hover:text-(--app-text)" />
                </button>
                <button
                  onClick={(e) => menu.open(e, msg)}
                  className="p-1 hover:bg-(--app-bg-4)/60 rounded-md transition-colors duration-150"
                >
                  <MoreHorizontal className="w-3.5 h-3.5 text-(--app-text)/60 hover:text-(--app-text)" />
                </button>
              </div>
            </div>
          );
        })}

        {isTyping && (
          <div className="flex items-center gap-3 px-2 py-1 mt-2">
            <div className="relative w-9 h-9 rounded-full bg-gradient-to-br from-[#5865F2] to-[#3BA55D] flex items-center justify-center font-semibold text-xs text-white flex-shrink-0">
              {user.avatar}
              <AvatarDecoration size={36} />
            </div>
            <div className="flex items-center gap-1 bg-(--app-bg-2)/60 border border-white/5 rounded-full px-3 py-2">
              <span className="w-1.5 h-1.5 bg-(--app-text)/50 rounded-full animate-bounce [animation-delay:0ms]"></span>
              <span className="w-1.5 h-1.5 bg-(--app-text)/50 rounded-full animate-bounce [animation-delay:120ms]"></span>
              <span className="w-1.5 h-1.5 bg-(--app-text)/50 rounded-full animate-bounce [animation-delay:240ms]"></span>
            </div>
          </div>
        )}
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
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              placeholder={`Mensaje directo a @${user.name}`}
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
                <button
                  onClick={sendMessage}
                  className="p-1.5 sm:p-2 bg-[#5865F2] hover:bg-[#4752C4] rounded-md transition-all duration-200 shadow-lg shadow-[#5865F2]/30 hover:shadow-[#5865F2]/50"
                >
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
              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#5865F2] to-[#3BA55D] flex items-center justify-center font-semibold text-xs text-white">
                {menu.state.target.initials}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-(--app-text) leading-tight truncate">{menu.state.target.author}</p>
                <p className="text-xs text-(--app-text)/50">Hoy a las {menu.state.target.time}</p>
              </div>
            </div>
          }
        />
      )}
    </div>
  );
}
