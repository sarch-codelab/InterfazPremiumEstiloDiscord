import { Crown, Shield, User } from 'lucide-react';
import { useState } from 'react';
import { UserProfileCard } from './UserProfileCard';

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
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const onlineMembers = members.filter((m) => m.status !== 'offline');
  const offlineMembers = members.filter((m) => m.status === 'offline');

  return (
    <div className="w-60 bg-[#1A1A1A] border-l border-white/5 flex flex-col h-full">
      {/* Header */}
      <div className="px-4 py-3 border-b border-white/10">
        <h3 className="text-xs font-semibold text-[#EDEDED]/60 uppercase tracking-wide">
          Miembros — {members.length}
        </h3>
      </div>

      {/* Members List */}
      <div className="flex-1 overflow-y-auto px-2 py-3 space-y-4 scrollbar-thin scrollbar-thumb-[#2B2B2B] scrollbar-track-transparent">
        {/* Online Members */}
        <div>
          <h4 className="px-2 mb-2 text-xs font-semibold text-[#EDEDED]/60 uppercase tracking-wide">
            Conectados — {onlineMembers.length}
          </h4>
          <div className="space-y-1">
            {onlineMembers.map((member) => (
              <button
                key={member.id}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-[#2B2B2B]/50 transition-all duration-200 group"
                onClick={() => setSelectedMember(member)}
              >
                <div className="relative flex-shrink-0">
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#5865F2] to-[#3BA55D] flex items-center justify-center font-semibold text-xs text-white">
                    {member.avatar}
                  </div>
                  <div
                    className="absolute bottom-0 right-0 w-3 h-3 border-2 border-[#1A1A1A] rounded-full shadow-lg"
                    style={{
                      backgroundColor: statusColors[member.status],
                      boxShadow: `0 0 8px ${statusColors[member.status]}80`,
                    }}
                  ></div>
                </div>
                <div className="flex-1 flex items-center gap-2 min-w-0">
                  <span className="text-sm font-medium text-[#EDEDED] group-hover:text-white transition-colors truncate">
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
            ))}
          </div>
        </div>

        {/* Offline Members */}
        <div>
          <h4 className="px-2 mb-2 text-xs font-semibold text-[#EDEDED]/60 uppercase tracking-wide">
            Desconectados — {offlineMembers.length}
          </h4>
          <div className="space-y-1">
            {offlineMembers.map((member) => (
              <button
                key={member.id}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-[#2B2B2B]/50 transition-all duration-200 group opacity-50"
                onClick={() => setSelectedMember(member)}
              >
                <div className="relative flex-shrink-0">
                  <div className="w-8 h-8 rounded-full bg-[#2B2B2B] flex items-center justify-center font-semibold text-xs text-[#EDEDED]/60">
                    {member.avatar}
                  </div>
                  <div
                    className="absolute bottom-0 right-0 w-3 h-3 border-2 border-[#1A1A1A] rounded-full"
                    style={{ backgroundColor: statusColors[member.status] }}
                  ></div>
                </div>
                <span className="text-sm font-medium text-[#EDEDED]/60 group-hover:text-[#EDEDED] transition-colors truncate">
                  {member.name}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Invite Button */}
      <div className="p-4 border-t border-white/5">
        <button className="w-full px-4 py-2.5 bg-gradient-to-r from-[#5865F2] to-[#7289DA] hover:from-[#4752C4] hover:to-[#5B6EAE] text-white font-semibold text-sm rounded-lg transition-all duration-300 shadow-lg shadow-[#5865F2]/30 hover:shadow-[#5865F2]/50 border border-[#5865F2]/30">
          Invitar Miembros
        </button>
      </div>

      {/* User Profile Card */}
      <UserProfileCard member={selectedMember} onClose={() => setSelectedMember(null)} />
    </div>
  );
}