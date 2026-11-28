import * as PopoverPrimitive from '@radix-ui/react-popover';
import { Calendar, Crown, MessageCircle, Phone, Shield, Video } from 'lucide-react';
import type { User, UserStatus } from '../types';
import { Avatar } from './Avatar';
import profileEffectAurora from '../../../img/profile-effect-aurora.jpg';

interface UserProfileCardProps {
  user: User;
  statusLabel?: UserStatus;
  onSendMessage?: () => void;
}

const statusLabels: Record<UserStatus, string> = {
  online: 'En línea',
  idle: 'Ausente',
  offline: 'Desconectado',
};

const statusColors: Record<UserStatus, string> = {
  online: '#A3F51E',
  idle: '#F5B324',
  offline: '#6B6B78',
};

export function UserProfileCard({ user, onSendMessage }: UserProfileCardProps) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        side="left"
        align="start"
        sideOffset={8}
        aria-label={`Perfil de ${user.name}`}
        className="z-50 w-[320px] max-w-[calc(100vw-2rem)] rounded-2xl border border-white/10 bg-(--app-bg-1)/95 backdrop-blur-2xl shadow-2xl overflow-hidden outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
      >
        <div className="relative h-20 overflow-hidden">
          <img src={profileEffectAurora} alt="" aria-hidden className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-b from-black/25 to-(--app-bg-1)/75" />
        </div>

        <div className="px-4 -mt-11 mb-4">
          <Avatar
            initials={user.initials}
            name={user.name}
            size={72}
            status={user.status}
            className="border-4 border-(--app-bg-1) shadow-xl rounded-full"
          />
        </div>

        <div className="px-4 pb-4">
          <div className="bg-(--app-bg-2)/80 rounded-xl p-4 border border-white/5 mb-4">
            <div className="flex items-center gap-2 mb-1">
              <h3 className="font-bold text-xl text-(--app-text)">{user.name}</h3>
              {user.role === 'owner' && <Crown className="w-4 h-4 text-[#F5B324]" aria-label="Propietario" />}
              {user.role === 'admin' && <Shield className="w-4 h-4 text-[#9D6BFF]" aria-label="Administrador" />}
            </div>
            <p className="text-sm text-(--app-text)/60 mb-3">@{user.handle}</p>

            <div className="flex items-center gap-2 mb-3">
              <span
                aria-hidden
                className="w-3 h-3 rounded-full"
                style={{ backgroundColor: statusColors[user.status] }}
              />
              <span className="text-sm font-medium text-(--app-text)/85">
                {statusLabels[user.status]}
              </span>
            </div>

            {user.role && user.role !== 'member' && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#7C3AED]/20 border border-[#7C3AED]/30 rounded-lg">
                {user.role === 'owner' && <Crown className="w-3.5 h-3.5 text-[#F5B324]" aria-hidden />}
                {user.role === 'admin' && <Shield className="w-3.5 h-3.5 text-[#9D6BFF]" aria-hidden />}
                <span className="text-xs font-semibold text-[#9D6BFF] uppercase">
                  {user.role === 'owner' ? 'Propietario' : 'Administrador'}
                </span>
              </div>
            )}
          </div>

          <div className="bg-(--app-bg-2)/80 rounded-xl p-4 border border-white/5 mb-4">
            <h4 className="text-xs font-semibold text-(--app-text)/70 uppercase tracking-wide mb-2">
              Sobre mí
            </h4>
            <p className="text-sm text-(--app-text)/85 leading-relaxed">
              Miembro del servidor. Le encanta el diseño moderno y las interfaces premium.
            </p>
          </div>

          <div className="bg-(--app-bg-2)/80 rounded-xl p-4 border border-white/5 mb-4">
            <h4 className="text-xs font-semibold text-(--app-text)/70 uppercase tracking-wide mb-2">
              Miembro desde
            </h4>
            <div className="flex items-center gap-2 text-sm text-(--app-text)/85">
              <Calendar className="w-4 h-4 text-(--app-text)/60" aria-hidden />
              <span>4 de febrero de 2024</span>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onSendMessage}
              disabled={!onSendMessage}
              className="flex-1 px-4 py-2.5 bg-[#7C3AED] hover:bg-[#6B2ED6] disabled:opacity-40 disabled:pointer-events-none text-white font-medium rounded-lg transition-colors flex items-center justify-center gap-2"
            >
              <MessageCircle className="w-4 h-4" aria-hidden />
              Mensaje
            </button>
            <button
              type="button"
              aria-label={`Llamar a ${user.name}`}
              title="Llamada de voz (requiere WebRTC)"
              className="px-3 py-2.5 bg-(--app-bg-3) hover:bg-(--app-bg-4) text-(--app-text) rounded-lg transition-colors"
            >
              <Phone className="w-4 h-4" aria-hidden />
            </button>
            <button
              type="button"
              aria-label={`Videollamar a ${user.name}`}
              title="Videollamada (requiere WebRTC)"
              className="px-3 py-2.5 bg-(--app-bg-3) hover:bg-(--app-bg-4) text-(--app-text) rounded-lg transition-colors"
            >
              <Video className="w-4 h-4" aria-hidden />
            </button>
          </div>
        </div>
      </PopoverPrimitive.Content>
    </PopoverPrimitive.Portal>
  );
}
