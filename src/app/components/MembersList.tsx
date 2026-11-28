import { useState } from 'react';
import { Crown, Shield, Search } from 'lucide-react';
import { Popover, PopoverTrigger } from './ui/popover';
import { UserProfileCard } from './UserProfileCard';
import { AvatarDecoration } from './AvatarDecoration';
import userRowBg from '../../../img/user-row-bg.jpg';

interface Member {
  id: string;
  name: string;
  avatar: string;
  status: 'online' | 'idle' | 'offline';
  role?: 'owner' | 'admin' | 'member';
}

const members: Member[] = [
  { id: '1', name: 'JohnDoe', avatar: 'JD', status: 'online', role: 'owner' },
  { id: '2', name: 'AlexDev', avatar: 'AD', status: 'online', role: 'admin' },
  { id: '3', name: 'SaraDesign', avatar: 'SD', status: 'online' },
  { id: '4', name: 'MikeCode', avatar: 'MC', status: 'idle' },
  { id: '5', name: 'EmilyUI', avatar: 'EU', status: 'online' },
  { id: '6', name: 'DavidPM', avatar: 'DP', status: 'online' },
  { id: '7', name: 'LisaQA', avatar: 'LQ', status: 'offline' },
  { id: '8', name: 'TomOps', avatar: 'TO', status: 'offline' },
];

const statusColors = {
  online: '#3BA55D',
  idle: '#F0B232',
  offline: '#747F8D',
};

export function MembersList() {
  const [search, setSearch] = useState('');

  const query = search.trim().toLowerCase();
  const onlineMembers = members.filter((m) => m.status !== 'offline');
  const offlineMembers = members.filter((m) => m.status === 'offline');
  const filteredOnline = onlineMembers.filter((m) => m.name.toLowerCase().includes(query));
  const filteredOffline = offlineMembers.filter((m) => m.name.toLowerCase().includes(query));

  return (
    <div className="w-60 bg-(--app-bg-2) border-l border-white/5 flex flex-col h-full">
      {/* Header */}
      <div className="px-4 py-3 border-b border-white/10">
        <h3 className="text-xs font-semibold text-(--app-text)/60 uppercase tracking-wide">
          Miembros — {members.length}
        </h3>
      </div>

      {/* Search Bar */}
      <div className="px-2 py-2 border-b border-white/5">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-(--app-text)/40 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar"
            className="w-full pl-8 pr-2 py-1.5 bg-(--app-bg-1)/60 text-(--app-text) text-xs rounded-md border border-white/5 focus:outline-none focus:border-[#5865F2]/40 transition-all duration-200 placeholder:text-(--app-text)/40"
          />
        </div>
      </div>

      {/* Members List */}
      <div className="flex-1 overflow-y-auto px-2 py-3 space-y-4 scrollbar-thin scrollbar-thumb-(--app-bg-3) scrollbar-track-transparent">
        {/* Online Members */}
        <div>
          <h4 className="px-2 mb-2 text-xs font-semibold text-(--app-text)/60 uppercase tracking-wide">
            Conectados — {filteredOnline.length}
          </h4>
          <div className="space-y-1">
            {filteredOnline.map((member) => (
              <Popover key={member.id}>
                <PopoverTrigger asChild>
                  <button className="relative w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-(--app-bg-3)/50 data-[state=open]:bg-(--app-bg-3)/80 transition-all duration-200 group">
                    <img
                      src={userRowBg}
                      alt=""
                      aria-hidden
                      className="absolute inset-0 w-full h-full rounded-md opacity-40 pointer-events-none"
                    />
                    <div className="relative flex-shrink-0">
                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#5865F2] to-[#3BA55D] flex items-center justify-center font-semibold text-xs text-white">
                        {member.avatar}
                      </div>
                      <AvatarDecoration size={32} />
                      <div
                        className="absolute bottom-0 right-0 w-3 h-3 border-2 border-(--app-bg-2) rounded-full shadow-lg"
                        style={{
                          backgroundColor: statusColors[member.status],
                          boxShadow: `0 0 8px ${statusColors[member.status]}80`,
                        }}
                      ></div>
                    </div>
                    <div className="relative flex-1 flex items-center gap-2 min-w-0">
                      <span className="text-sm font-medium text-(--app-text) group-hover:text-white transition-colors truncate">
                        {member.name}
                      </span>
                      {member.role === 'owner' && (
                        <Crown className="w-3.5 h-3.5 text-[#F0B232] flex-shrink-0" />
                      )}
                      {member.role === 'admin' && (
                        <Shield className="w-3.5 h-3.5 text-[#5865F2] flex-shrink-0" />
                      )}
                    </div>
                  </button>
                </PopoverTrigger>
                <UserProfileCard member={member} />
              </Popover>
            ))}
          </div>
        </div>

        {/* Offline Members */}
        <div>
          <h4 className="px-2 mb-2 text-xs font-semibold text-(--app-text)/60 uppercase tracking-wide">
            Desconectados — {filteredOffline.length}
          </h4>
          <div className="space-y-1">
            {filteredOffline.map((member) => (
              <Popover key={member.id}>
                <PopoverTrigger asChild>
                  <button className="relative w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-(--app-bg-3)/50 data-[state=open]:bg-(--app-bg-3)/80 transition-all duration-200 group opacity-50">
                    <img
                      src={userRowBg}
                      alt=""
                      aria-hidden
                      className="absolute inset-0 w-full h-full rounded-md opacity-40 pointer-events-none"
                    />
                    <div className="relative flex-shrink-0">
                      <div className="w-8 h-8 rounded-full bg-(--app-bg-3) flex items-center justify-center font-semibold text-xs text-(--app-text)/60">
                        {member.avatar}
                      </div>
                      <AvatarDecoration size={32} />
                      <div
                        className="absolute bottom-0 right-0 w-3 h-3 border-2 border-(--app-bg-2) rounded-full"
                        style={{ backgroundColor: statusColors[member.status] }}
                      ></div>
                    </div>
                    <span className="relative text-sm font-medium text-(--app-text)/60 group-hover:text-(--app-text) transition-colors truncate">
                      {member.name}
                    </span>
                  </button>
                </PopoverTrigger>
                <UserProfileCard member={member} />
              </Popover>
            ))}
          </div>
        </div>

        {/* Empty state */}
        {filteredOnline.length === 0 && filteredOffline.length === 0 && (
          <p className="px-2 py-4 text-sm text-(--app-text)/40 text-center">
            No se encontraron miembros
          </p>
        )}
      </div>
    </div>
  );
}
