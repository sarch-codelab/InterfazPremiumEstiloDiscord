import {
  Users,
  MessageSquare,
  Server as ServerIcon,
  Bell,
  Compass,
  ArrowRight,
  Hash,
  Music,
  Plus,
  Gift,
  Sticker,
  Smile,
  Send,
} from 'lucide-react';
import { AvatarDecoration } from './AvatarDecoration';
import { useState } from 'react';
import { DMChannel } from './DMChannel';
import { dmUsers } from '../data/dm';

const onlineFriends = [
  { id: '1', name: 'AlexDev', avatar: 'AD', status: 'online' },
  { id: '2', name: 'SaraDesign', avatar: 'SD', status: 'online' },
  { id: '3', name: 'EmilyUI', avatar: 'EU', status: 'online' },
  { id: '4', name: 'DavidPM', avatar: 'DP', status: 'online' },
  { id: '5', name: 'TomOps', avatar: 'TO', status: 'online' },
];

const recentConversations = [
  { id: '1', name: 'AlexDev', avatar: 'AD', preview: '¡Claro, te comparto el código!', time: '10:32', unread: true },
  { id: '2', name: 'SaraDesign', avatar: 'SD', preview: 'El mockup quedó genial', time: '10:15' },
  { id: '3', name: 'MikeCode', avatar: 'MC', preview: 'Revisá el PR cuando puedas', time: '09:47' },
  { id: '4', name: 'EmilyUI', avatar: 'EU', preview: 'Subí los nuevos assets', time: '09:02' },
];

const stats = [
  { id: '1', label: 'Amigos en línea', value: '6', icon: Users, color: '#3BA55D' },
  { id: '2', label: 'Servidores', value: '4', icon: ServerIcon, color: '#5865F2' },
  { id: '3', label: 'Mensajes sin leer', value: '3', icon: MessageSquare, color: '#F0B232' },
  { id: '4', label: 'Notificaciones', value: '2', icon: Bell, color: '#ED4245' },
];

interface HomePageProps {
  onToggleMusic: () => void;
  musicActive: boolean;
  selectedDM: string | null;
  onOpenDM: (id: string) => void;
  onCloseDM: () => void;
}

export function HomePage({ onToggleMusic, musicActive, selectedDM, onOpenDM, onCloseDM }: HomePageProps) {
  const [message, setMessage] = useState('');

  if (selectedDM) {
    const user = dmUsers.find((u) => u.id === selectedDM);
    if (user) {
      return (
        <DMChannel
          key={user.id}
          user={user}
          onBack={onCloseDM}
          onToggleMusic={onToggleMusic}
          musicActive={musicActive}
        />
      );
    }
  }

  return (
    <div className="flex-1 min-w-0 flex flex-col bg-(--app-bg-1)">
      {/* Header */}
      <div className="h-12 px-3 md:px-4 flex items-center justify-between border-b border-white/5 bg-(--app-bg-1)/80 backdrop-blur-sm shadow-lg">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 bg-[#3BA55D] rounded-full"></div>
          <h2 className="font-bold text-(--app-text) text-sm md:text-base">Inicio</h2>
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
            <Compass className="w-5 h-5 text-(--app-text)/60 group-hover:text-(--app-text)" />
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-(--app-bg-3) scrollbar-track-transparent">
        <div className="max-w-5xl mx-auto px-4 md:px-8 py-8">
          {/* Hero */}
          <div className="relative overflow-hidden rounded-2xl bg-(--app-bg-2)/50 border border-white/5 p-6 md:p-8 mb-6 backdrop-blur-sm">
            <div className="absolute -top-24 -right-24 w-64 h-64 rounded-full bg-[#5865F2]/20 blur-3xl"></div>
            <div className="absolute -bottom-24 -left-16 w-64 h-64 rounded-full bg-[#3BA55D]/10 blur-3xl"></div>
            <div className="relative flex flex-col md:flex-row md:items-center gap-6">
              <div className="relative w-16 h-16 rounded-full bg-gradient-to-br from-[#5865F2] to-[#3BA55D] flex items-center justify-center font-bold text-2xl text-white shadow-lg shadow-[#5865F2]/30 flex-shrink-0">
                JD
                <AvatarDecoration size={64} />
              </div>
              <div className="flex-1">
                <h1 className="font-bold text-2xl md:text-3xl text-(--app-text) mb-2">
                  Bienvenido de nuevo, JohnDoe
                </h1>
                <p className="text-(--app-text)/60 text-sm md:text-base max-w-md mb-4">
                  Tus amigos y conversaciones te esperan. Retomá donde quedaste o explorá algo nuevo.
                </p>
                <div className="flex flex-wrap gap-3">
                  <button className="px-5 py-2.5 bg-[#5865F2] hover:bg-[#4752C4] text-white font-semibold text-sm rounded-lg transition-all duration-200 shadow-lg shadow-[#5865F2]/30 hover:shadow-[#5865F2]/50 flex items-center gap-2">
                    Explorar servidores
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => onOpenDM('1')}
                    className="px-5 py-2.5 bg-(--app-bg-3) hover:bg-(--app-bg-4) text-(--app-text) font-semibold text-sm rounded-lg transition-all duration-200 flex items-center gap-2"
                  >
                    <MessageSquare className="w-4 h-4" />
                    Iniciar mensaje directo
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            {stats.map((stat) => (
              <div
                key={stat.id}
                className="bg-(--app-bg-2)/50 border border-white/5 rounded-xl p-4 flex items-center gap-3 hover:bg-(--app-bg-3)/40 transition-all duration-200"
              >
                <div
                  className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: `${stat.color}1A`, boxShadow: `0 0 16px ${stat.color}20` }}
                >
                  <stat.icon className="w-5 h-5" style={{ color: stat.color }} />
                </div>
                <div className="min-w-0">
                  <p className="text-xl font-bold text-(--app-text) leading-none mb-1">{stat.value}</p>
                  <p className="text-xs text-(--app-text)/60 truncate">{stat.label}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Recent Conversations */}
            <div className="lg:col-span-2 bg-(--app-bg-2)/50 border border-white/5 rounded-2xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-(--app-text)">Conversaciones recientes</h3>
                <button className="text-xs font-semibold text-[#5865F2] hover:text-[#7289DA] transition-colors duration-200">
                  Ver todas
                </button>
              </div>
              <div className="space-y-1">
                {recentConversations.map((conv) => (
                  <button
                    key={conv.id}
                    onClick={() => onOpenDM(conv.id)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-(--app-bg-3)/50 transition-all duration-200 group text-left"
                  >
                    <div className="relative flex-shrink-0">
                      <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#5865F2] to-[#3BA55D] flex items-center justify-center font-semibold text-xs text-white">
                        {conv.avatar}
                      </div>
                      <AvatarDecoration size={36} />
                      {conv.unread && (
                        <div className="absolute -top-0.5 -right-0.5 w-3 h-3 bg-[#ED4245] border-2 border-(--app-bg-1) rounded-full"></div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-sm truncate ${conv.unread ? 'font-bold text-white' : 'font-medium text-(--app-text)/80'}`}>
                          {conv.name}
                        </span>
                        <span className="text-xs text-(--app-text)/40 flex-shrink-0">{conv.time}</span>
                      </div>
                      <p className="text-xs text-(--app-text)/50 truncate">{conv.preview}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Online Friends */}
            <div className="bg-(--app-bg-2)/50 border border-white/5 rounded-2xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-(--app-text)">Amigos en línea</h3>
                <span className="text-xs font-semibold text-[#3BA55D] bg-[#3BA55D]/10 border border-[#3BA55D]/20 px-2 py-0.5 rounded-full">
                  {onlineFriends.length}
                </span>
              </div>
              <div className="space-y-1">
                {onlineFriends.map((friend) => (
                  <button
                    key={friend.id}
                    onClick={() => onOpenDM(friend.id)}
                    className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-(--app-bg-3)/50 transition-all duration-200 group text-left"
                  >
                    <div className="relative flex-shrink-0">
                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#5865F2] to-[#3BA55D] flex items-center justify-center font-semibold text-xs text-white">
                        {friend.avatar}
                      </div>
                      <AvatarDecoration size={32} />
                      <div className="absolute bottom-0 right-0 w-3 h-3 bg-[#3BA55D] border-2 border-(--app-bg-2) rounded-full shadow-lg shadow-[#3BA55D]/50"></div>
                    </div>
                    <span className="text-sm font-medium text-(--app-text)/80 group-hover:text-(--app-text) transition-colors truncate">
                      {friend.name}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Channels quick access */}
          <div className="mt-6 bg-(--app-bg-2)/50 border border-white/5 rounded-2xl p-5">
            <h3 className="font-semibold text-(--app-text) mb-4">Acceso rápido a canales</h3>
            <div className="flex flex-wrap gap-2">
              {['general', 'random', 'memes', 'resources'].map((channel) => (
                <button
                  key={channel}
                  className="flex items-center gap-2 px-3 py-2 bg-(--app-bg-3)/50 border border-white/5 rounded-lg text-sm text-(--app-text)/70 hover:text-(--app-text) hover:border-[#5865F2]/30 hover:bg-(--app-bg-3) transition-all duration-200 group"
                >
                  <Hash className="w-4 h-4 text-(--app-text)/40 group-hover:text-[#5865F2]" />
                  {channel}
                </button>
              ))}
            </div>
          </div>
        </div>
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
              placeholder="Enviar mensaje directo..."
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
    </div>
  );
}
