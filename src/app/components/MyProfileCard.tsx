import * as PopoverPrimitive from '@radix-ui/react-popover';
import { MessageCircle, Phone, Video, Calendar, Pencil } from 'lucide-react';
import { AvatarDecoration } from './AvatarDecoration';
import profileEffectAurora from '../../../img/profile-effect-aurora.png';

export function MyProfileCard() {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        side="top"
        align="start"
        sideOffset={12}
        className="z-50 w-[340px] max-w-[calc(100vw-2rem)] rounded-2xl border border-white/10 bg-(--app-bg-1)/95 backdrop-blur-2xl shadow-2xl overflow-hidden outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
      >
        {/* Banner */}
        <div className="relative h-20 overflow-hidden">
          <img
            src={profileEffectAurora}
            alt=""
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/25 to-(--app-bg-1)/75"></div>
        </div>

        {/* Avatar */}
        <div className="px-4 -mt-11 mb-4">
          <div className="relative inline-block">
            <div className="w-[72px] h-[72px] rounded-full bg-gradient-to-br from-[#5865F2] to-[#3BA55D] flex items-center justify-center font-bold text-2xl text-white border-4 border-(--app-bg-1) shadow-xl shadow-[#5865F2]/40">
              JD
            </div>
            <AvatarDecoration size={72} />
            <div
              className="absolute bottom-1 right-1 w-5 h-5 bg-[#3BA55D] border-4 border-(--app-bg-1) rounded-full shadow-lg"
              style={{ boxShadow: '0 0 12px #3BA55D80' }}
            ></div>
          </div>
        </div>

        {/* User Info */}
        <div className="px-4 pb-4">
          <div className="bg-(--app-bg-2)/80 backdrop-blur-sm rounded-xl p-4 border border-white/5 mb-4">
            <div className="flex items-center gap-2 mb-1">
              <h3 className="font-bold text-xl text-(--app-text)">JohnDoe</h3>
              <button className="p-1.5 hover:bg-(--app-bg-3)/50 rounded-md transition-colors duration-200 group">
                <Pencil className="w-3.5 h-3.5 text-(--app-text)/50 group-hover:text-(--app-text)" />
              </button>
            </div>
            <p className="text-sm text-(--app-text)/60 mb-3">@elsanchezok</p>

            {/* Status */}
            <div className="flex items-center gap-2 mb-3">
              <div className="w-3 h-3 rounded-full bg-[#3BA55D]" style={{ boxShadow: '0 0 8px #3BA55D80' }}></div>
              <span className="text-sm font-medium text-(--app-text)/80">En línea</span>
            </div>

            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#5865F2]/20 border border-[#5865F2]/30 rounded-lg">
              <span className="text-xs font-semibold text-[#5865F2] uppercase">Este eres tú</span>
            </div>
          </div>

          {/* About Me */}
          <div className="bg-(--app-bg-2)/80 backdrop-blur-sm rounded-xl p-4 border border-white/5 mb-4">
            <h4 className="text-xs font-semibold text-(--app-text)/60 uppercase tracking-wide mb-2">
              Sobre mí
            </h4>
            <p className="text-sm text-(--app-text)/80 leading-relaxed">
              Desarrollador apasionado por crear experiencias de usuario increíbles. Me encanta el diseño moderno y las interfaces premium.
            </p>
          </div>

          {/* Member Since */}
          <div className="bg-(--app-bg-2)/80 backdrop-blur-sm rounded-xl p-4 border border-white/5 mb-4">
            <h4 className="text-xs font-semibold text-(--app-text)/60 uppercase tracking-wide mb-2">
              Miembro desde
            </h4>
            <div className="flex items-center gap-2 text-sm text-(--app-text)/80">
              <Calendar className="w-4 h-4 text-(--app-text)/60" />
              <span>4 de Febrero, 2024</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2">
            <button className="flex-1 px-4 py-2.5 bg-[#5865F2] hover:bg-[#4752C4] text-white font-medium rounded-lg transition-all duration-200 shadow-lg shadow-[#5865F2]/30 hover:shadow-[#5865F2]/50 flex items-center justify-center gap-2">
              <MessageCircle className="w-4 h-4" />
              <span>Mensaje</span>
            </button>
            <button className="px-4 py-2.5 bg-(--app-bg-3) hover:bg-(--app-bg-4) text-(--app-text) rounded-lg transition-all duration-200">
              <Phone className="w-4 h-4" />
            </button>
            <button className="px-4 py-2.5 bg-(--app-bg-3) hover:bg-(--app-bg-4) text-(--app-text) rounded-lg transition-all duration-200">
              <Video className="w-4 h-4" />
            </button>
          </div>
        </div>
      </PopoverPrimitive.Content>
    </PopoverPrimitive.Portal>
  );
}
