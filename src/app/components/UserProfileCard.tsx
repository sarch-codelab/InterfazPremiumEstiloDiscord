import { X, MessageCircle, Phone, Video, Crown, Shield, Calendar } from 'lucide-react';

interface Member {
  id: string;
  name: string;
  avatar: string;
  status: 'online' | 'idle' | 'offline';
  role?: 'owner' | 'admin' | 'member';
}

interface UserProfileCardProps {
  member: Member | null;
  onClose: () => void;
}

const statusColors = {
  online: '#3BA55D',
  idle: '#F0B232',
  offline: '#747F8D',
};

const statusLabels = {
  online: 'En línea',
  idle: 'Ausente',
  offline: 'Desconectado',
};

export function UserProfileCard({ member, onClose }: UserProfileCardProps) {
  if (!member) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-sm bg-[#0D0D0D]/95 backdrop-blur-2xl rounded-2xl shadow-2xl border border-white/10 overflow-hidden animate-in zoom-in-95 duration-300">
        {/* Banner */}
        <div className="relative h-24 bg-gradient-to-br from-[#5865F2] via-[#7289DA] to-[#3BA55D] shadow-lg shadow-[#5865F2]/30">
          <button
            onClick={onClose}
            className="absolute top-3 right-3 p-1.5 bg-[#0D0D0D]/80 backdrop-blur-sm rounded-full hover:bg-[#2B2B2B] transition-all duration-200 group"
          >
            <X className="w-4 h-4 text-[#EDEDED]/60 group-hover:text-[#EDEDED]" />
          </button>
        </div>

        {/* Avatar */}
        <div className="px-4 -mt-12 mb-4">
          <div className="relative inline-block">
            <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[#5865F2] to-[#3BA55D] flex items-center justify-center font-bold text-2xl text-white border-4 border-[#0D0D0D] shadow-xl shadow-[#5865F2]/40">
              {member.avatar}
            </div>
            <div
              className="absolute bottom-1 right-1 w-5 h-5 border-4 border-[#0D0D0D] rounded-full shadow-lg"
              style={{
                backgroundColor: statusColors[member.status],
                boxShadow: `0 0 12px ${statusColors[member.status]}80`,
              }}
            ></div>
          </div>
        </div>

        {/* User Info */}
        <div className="px-4 pb-4">
          <div className="bg-[#1A1A1A]/80 backdrop-blur-sm rounded-xl p-4 border border-white/5 mb-4">
            <div className="flex items-start justify-between mb-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="font-bold text-xl text-[#EDEDED]">{member.name}</h3>
                  {member.role === 'owner' && (
                    <Crown className="w-4 h-4 text-[#F0B232]" />
                  )}
                  {member.role === 'admin' && (
                    <Shield className="w-4 h-4 text-[#5865F2]" />
                  )}
                </div>
                <p className="text-sm text-[#EDEDED]/60">#{member.id.padStart(4, '0')}</p>
              </div>
            </div>

            {/* Status */}
            <div className="flex items-center gap-2 mb-3">
              <div
                className="w-3 h-3 rounded-full"
                style={{
                  backgroundColor: statusColors[member.status],
                  boxShadow: `0 0 8px ${statusColors[member.status]}80`,
                }}
              ></div>
              <span className="text-sm font-medium text-[#EDEDED]/80">
                {statusLabels[member.status]}
              </span>
            </div>

            {/* Role Badge */}
            {member.role && member.role !== 'member' && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#5865F2]/20 border border-[#5865F2]/30 rounded-lg">
                {member.role === 'owner' && <Crown className="w-3.5 h-3.5 text-[#F0B232]" />}
                {member.role === 'admin' && <Shield className="w-3.5 h-3.5 text-[#5865F2]" />}
                <span className="text-xs font-semibold text-[#5865F2] uppercase">
                  {member.role === 'owner' ? 'Propietario' : 'Administrador'}
                </span>
              </div>
            )}
          </div>

          {/* About Me */}
          <div className="bg-[#1A1A1A]/80 backdrop-blur-sm rounded-xl p-4 border border-white/5 mb-4">
            <h4 className="text-xs font-semibold text-[#EDEDED]/60 uppercase tracking-wide mb-2">
              Sobre mí
            </h4>
            <p className="text-sm text-[#EDEDED]/80 leading-relaxed">
              Desarrollador apasionado por crear experiencias de usuario increíbles. Me encanta el diseño moderno y las interfaces premium.
            </p>
          </div>

          {/* Member Since */}
          <div className="bg-[#1A1A1A]/80 backdrop-blur-sm rounded-xl p-4 border border-white/5 mb-4">
            <h4 className="text-xs font-semibold text-[#EDEDED]/60 uppercase tracking-wide mb-2">
              Miembro desde
            </h4>
            <div className="flex items-center gap-2 text-sm text-[#EDEDED]/80">
              <Calendar className="w-4 h-4 text-[#EDEDED]/60" />
              <span>4 de Febrero, 2024</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2">
            <button className="flex-1 px-4 py-2.5 bg-[#5865F2] hover:bg-[#4752C4] text-white font-medium rounded-lg transition-all duration-200 shadow-lg shadow-[#5865F2]/30 hover:shadow-[#5865F2]/50 flex items-center justify-center gap-2">
              <MessageCircle className="w-4 h-4" />
              <span>Mensaje</span>
            </button>
            <button className="px-4 py-2.5 bg-[#2B2B2B] hover:bg-[#3A3A3A] text-[#EDEDED] rounded-lg transition-all duration-200">
              <Phone className="w-4 h-4" />
            </button>
            <button className="px-4 py-2.5 bg-[#2B2B2B] hover:bg-[#3A3A3A] text-[#EDEDED] rounded-lg transition-all duration-200">
              <Video className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
