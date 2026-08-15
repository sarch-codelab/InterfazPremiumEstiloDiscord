import { ChevronDown, Hash, Volume2, Plus, Settings, Users } from 'lucide-react';

interface Channel {
  id: string;
  name: string;
  type: 'text' | 'voice';
  active?: boolean;
}

interface ChannelSidebarProps {
  onOpenSettings: () => void;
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

export function ChannelSidebar({ onOpenSettings }: ChannelSidebarProps) {
  return (
    <div className="w-60 bg-[#1A1A1A] flex flex-col border-r border-white/5 h-full">
      {/* Server Header */}
      <div className="h-12 px-4 flex items-center justify-between border-b border-white/10 shadow-lg backdrop-blur-sm bg-[#1A1A1A]/80">
        <h3 className="font-semibold text-[#EDEDED]">Mi Servidor Premium</h3>
        <ChevronDown className="w-5 h-5 text-[#EDEDED]" />
      </div>

      {/* Channels List */}
      <div className="flex-1 overflow-y-auto px-2 py-3 scrollbar-thin scrollbar-thumb-[#2B2B2B] scrollbar-track-transparent">
        {/* Text Channels */}
        <div className="mb-4">
          <div className="flex items-center justify-between px-2 mb-2 group">
            <div className="flex items-center gap-1 text-xs font-medium text-[#EDEDED]/60 uppercase tracking-wide">
              <ChevronDown className="w-3 h-3" />
              <span>Canales de texto</span>
            </div>
            <Plus className="w-4 h-4 text-[#EDEDED]/60 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer hover:text-[#EDEDED]" />
          </div>
          {textChannels.map((channel) => (
            <button
              key={channel.id}
              className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg mb-0.5 group transition-all duration-200 ${
                channel.active
                  ? 'bg-[#2B2B2B]/80 text-white backdrop-blur-sm'
                  : 'text-[#EDEDED]/60 hover:bg-[#2B2B2B]/50 hover:text-[#EDEDED]'
              }`}
            >
              <Hash className="w-5 h-5 text-[#EDEDED]/40 group-hover:text-[#EDEDED]/60" />
              <span className="font-medium text-sm">{channel.name}</span>
            </button>
          ))}
          
          {/* Create Channel Button */}
          <button className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg mt-2 text-[#EDEDED]/60 hover:text-[#5865F2] transition-colors duration-200 border border-[#5865F2]/20 bg-[#0D0D0D]/50 backdrop-blur-sm hover:bg-[#5865F2]/10 hover:border-[#5865F2]/50 hover:shadow-lg hover:shadow-[#5865F2]/20">
            <Plus className="w-4 h-4" />
            <span className="font-medium text-sm">Crear Canal</span>
          </button>
        </div>

        {/* Voice Channels */}
        <div>
          <div className="flex items-center justify-between px-2 mb-2 group">
            <div className="flex items-center gap-1 text-xs font-medium text-[#EDEDED]/60 uppercase tracking-wide">
              <ChevronDown className="w-3 h-3" />
              <span>Canales de voz</span>
            </div>
            <Plus className="w-4 h-4 text-[#EDEDED]/60 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer hover:text-[#EDEDED]" />
          </div>
          {voiceChannels.map((channel) => (
            <button
              key={channel.id}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg mb-0.5 text-[#EDEDED]/60 hover:bg-[#2B2B2B]/50 hover:text-[#EDEDED] group transition-all duration-200"
            >
              <Volume2 className="w-5 h-5 text-[#EDEDED]/40 group-hover:text-[#EDEDED]/60" />
              <span className="font-medium text-sm">{channel.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* User Profile */}
      <div className="h-14 bg-[#0D0D0D] px-2 flex items-center justify-between border-t border-white/5">
        <div className="flex items-center gap-2">
          <div className="relative">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#5865F2] to-[#3BA55D] flex items-center justify-center font-semibold text-xs text-white">
              JD
            </div>
            <div className="absolute bottom-0 right-0 w-3 h-3 bg-[#3BA55D] border-2 border-[#0D0D0D] rounded-full shadow-lg shadow-[#3BA55D]/50"></div>
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-semibold text-[#EDEDED]">JohnDoe</span>
            <span className="text-xs text-[#EDEDED]/60">#1234</span>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button className="w-8 h-8 rounded-md hover:bg-[#2B2B2B] flex items-center justify-center transition-colors duration-200 group">
            <Users className="w-4 h-4 text-[#EDEDED]/60 group-hover:text-[#EDEDED]" />
          </button>
          <button className="w-8 h-8 rounded-md hover:bg-[#2B2B2B] flex items-center justify-center transition-colors duration-200 group" onClick={onOpenSettings}>
            <Settings className="w-4 h-4 text-[#EDEDED]/60 group-hover:text-[#EDEDED]" />
          </button>
        </div>
      </div>
    </div>
  );
}