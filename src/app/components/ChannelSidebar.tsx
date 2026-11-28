import { ChevronDown, Hash, Volume2, Plus, Settings, Users, BellRing, Link2, Pencil, VolumeX, Trash2, ArrowLeft } from 'lucide-react';
import { AvatarDecoration } from './AvatarDecoration';
import { ContextMenu, useContextMenu, type ContextMenuItem } from './ContextMenu';
import userRowBg from '../../../img/user-row-bg.jpg';

interface Channel {
  id: string;
  name: string;
  type: 'text' | 'voice';
  active?: boolean;
}

interface ChannelSidebarProps {
  onOpenSettings: () => void;
  selectedChannel: string | null;
  onSelectChannel: (id: string) => void;
}

const textChannels: Channel[] = [
  { id: '1', name: 'general', type: 'text', active: true },
  { id: '2', name: 'random', type: 'text' },
  { id: '3', name: 'memes', type: 'text' },
  { id: '4', name: 'resources', type: 'text' },
];

const voiceChannels: Channel[] = [
  { id: '5', name: 'General', type: 'voice' },
  { id: '6', name: 'Gaming', type: 'voice' },
  { id: '7', name: 'Music', type: 'voice' },
];

export function ChannelSidebar({ onOpenSettings, selectedChannel, onSelectChannel }: ChannelSidebarProps) {
  const menu = useContextMenu<Channel>();

  const buildMenuItems = (channel: Channel): ContextMenuItem[] => {
    const isVoice = channel.type === 'voice';
    return [
      { id: 'read', label: 'Marcar como leído', icon: BellRing },
      { id: 'invite', label: 'Crear invitación', icon: Link2 },
      { id: 'sep1', label: '', separator: true },
      { id: 'edit', label: 'Editar canal', icon: Pencil },
      { id: 'mute', label: isVoice ? 'Silenciar canal' : 'Silenciar notificaciones', icon: VolumeX },
      { id: 'sep2', label: '', separator: true },
      { id: 'delete', label: 'Eliminar canal', icon: Trash2, danger: true },
    ];
  };

  return (
    <div className="w-full h-full bg-(--app-bg-2) flex flex-col border-r border-white/5">
      {/* Server Header */}
      <div className="h-12 px-4 flex items-center justify-between border-b border-white/10 shadow-lg backdrop-blur-sm bg-(--app-bg-2)/80">
        <div className="flex items-center gap-2">
          <button
            className="md:hidden p-1.5 hover:bg-(--app-bg-3)/50 rounded-md transition-colors duration-200"
            onClick={() => onSelectChannel(null)}
            aria-label="Volver"
          >
            <ArrowLeft className="w-5 h-5 text-(--app-text)" />
          </button>
          <h3 className="font-semibold text-(--app-text) truncate flex-1">Mi Servidor Premium</h3>
        </div>
        <ChevronDown className="w-5 h-5 text-(--app-text)" />
      </div>

      {/* Channels List */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden px-2 py-3 md:pb-16 scrollbar-thin scrollbar-thumb-(--app-bg-3) scrollbar-track-transparent">
        {/* Text Channels */}
        <div className="mb-4">
          <div className="flex items-center justify-between px-2 mb-2 group">
            <div className="flex items-center gap-1 text-xs font-medium text-(--app-text)/60 uppercase tracking-wide">
              <ChevronDown className="w-3 h-3" />
              <span>Canales de texto</span>
            </div>
            <Plus className="w-4 h-4 text-(--app-text)/60 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer hover:text-(--app-text)" />
          </div>
          {textChannels.map((channel) => (
            <button
              key={channel.id}
              onClick={() => onSelectChannel(channel.id)}
              onContextMenu={(e) => menu.open(e, channel)}
              className={`w-full min-w-0 flex items-center gap-2 px-3 py-1.5 rounded-lg mb-0.5 group transition-all duration-200 ${
                selectedChannel === channel.id
                  ? 'bg-(--app-bg-3)/80 text-white backdrop-blur-sm'
                  : 'text-(--app-text)/60 hover:bg-(--app-bg-3)/50 hover:text-(--app-text)'
              }`}
            >
              <Hash className="w-5 h-5 text-(--app-text)/40 group-hover:text-(--app-text)/60" />
              <span className="font-medium text-sm truncate">{channel.name}</span>
            </button>
          ))}
          
          {/* Create Channel Button */}
          <button className="w-full min-w-0 flex items-center gap-2 px-3 py-1.5 rounded-lg mt-2 text-(--app-text)/60 hover:text-[#5865F2] transition-colors duration-200 border border-[#5865F2]/20 bg-(--app-bg-1)/50 backdrop-blur-sm hover:bg-[#5865F2]/10 hover:border-[#5865F2]/50 hover:shadow-lg hover:shadow-[#5865F2]/20">
            <Plus className="w-4 h-4" />
            <span className="font-medium text-sm truncate">Crear Canal</span>
          </button>
        </div>

        {/* Voice Channels */}
        <div>
          <div className="flex items-center justify-between px-2 mb-2 group">
            <div className="flex items-center gap-1 text-xs font-medium text-(--app-text)/60 uppercase tracking-wide">
              <ChevronDown className="w-3 h-3" />
              <span>Canales de voz</span>
            </div>
            <Plus className="w-4 h-4 text-(--app-text)/60 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer hover:text-(--app-text)" />
          </div>
          {voiceChannels.map((channel) => (
            <button
              key={channel.id}
              onClick={() => onSelectChannel(channel.id)}
              onContextMenu={(e) => menu.open(e, channel)}
              className="w-full min-w-0 flex items-center gap-2 px-3 py-1.5 rounded-lg mb-0.5 text-(--app-text)/60 hover:bg-(--app-bg-3)/50 hover:text-(--app-text) group transition-all duration-200"
            >
              <Volume2 className="w-5 h-5 text-(--app-text)/40 group-hover:text-(--app-text)/60" />
              <span className="font-medium text-sm truncate">{channel.name}</span>
            </button>
          ))}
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
              {menu.state.target.type === 'text' ? (
                <Hash className="w-4 h-4 text-(--app-text)/60" />
              ) : (
                <Volume2 className="w-4 h-4 text-(--app-text)/60" />
              )}
              <p className="text-sm font-semibold text-(--app-text) truncate">
                {menu.state.target.type === 'text' ? '#' : ''}
                {menu.state.target.name}
              </p>
            </div>
          }
        />
      )}
    </div>
  );
}