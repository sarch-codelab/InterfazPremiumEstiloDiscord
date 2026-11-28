import { useState } from 'react';
import { Headphones, HeadphoneOff, Mic, MicOff, Settings, ShieldCheck } from 'lucide-react';
import { Popover, PopoverTrigger } from './ui/popover';
import { MyProfileCard } from './MyProfileCard';
import { Avatar } from './Avatar';
import { useAppState } from '../store/store';
import { OWN_USER_ID } from '../store/seed';
import userRowBg from '../../../img/user-row-bg.jpg';

interface UserPanelProps {
  onOpenSettings: () => void;
  width: number;
}

export function UserPanel({ onOpenSettings, width }: UserPanelProps) {
  const state = useAppState();
  // Puede no existir: una cuenta recién creada arranca sin usuarios en el
  // estado (el perfil real llega de Supabase). Antes esto reventaba con
  // "Cannot read properties of undefined (reading 'name')".
  const me = state.users[OWN_USER_ID];
  const displayName = me?.name || state.profile.name || 'Tu cuenta';
  const handle = me?.handle || state.profile.handle || '';
  const [micOn, setMicOn] = useState(true);
  const [headphonesOn, setHeadphonesOn] = useState(true);

  const deafened = !headphonesOn;
  const muted = !micOn || deafened;

  return (
    <div
      className="hidden md:flex absolute bottom-0 left-0 z-40 h-16 bg-(--app-bg-1) border-t border-white/10 px-3 items-center justify-between gap-2"
      style={{ width }}
    >
      <img src={userRowBg} alt="" aria-hidden className="absolute inset-0 w-full h-full opacity-40 pointer-events-none" />

      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={`Abrir tu perfil, ${displayName}`}
            className="relative flex-1 min-w-0 flex items-center gap-3 px-2 py-1.5 -mx-2 rounded-lg text-left hover:bg-(--app-bg-3)/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
          >
            <Avatar
              initials={displayName.slice(0, 2).toUpperCase()}
              name={displayName}
              status={me?.status ?? 'online'}
              image={state.profile.avatar}
              size={40}
            />
            <div className="relative flex flex-col min-w-0">
              <span className="text-sm font-semibold text-(--app-text) truncate">{displayName}</span>
              {handle && <span className="text-xs text-(--app-text)/70 truncate">@{handle}</span>}
            </div>
          </button>
        </PopoverTrigger>
        <MyProfileCard />
      </Popover>

      <div className="relative flex items-center gap-1 flex-shrink-0">
        <button
          type="button"
          onClick={() => setMicOn((v) => !v)}
          aria-pressed={!micOn}
          aria-label={micOn ? 'Silenciar micrófono' : 'Activar micrófono'}
          className={`w-9 h-9 rounded-md flex items-center justify-center transition-colors ${
            muted ? 'bg-[#F04452] text-white' : 'text-(--app-text)/70 hover:bg-(--app-bg-3)'
          }`}
        >
          {muted ? <MicOff className="w-4 h-4" aria-hidden /> : <Mic className="w-4 h-4" aria-hidden />}
        </button>
        <button
          type="button"
          onClick={() => setHeadphonesOn((v) => !v)}
          aria-pressed={deafened}
          aria-label={deafened ? 'Activar auriculares' : 'Silenciar auriculares'}
          className={`w-9 h-9 rounded-md flex items-center justify-center transition-colors ${
            deafened ? 'bg-[#F04452] text-white' : 'text-(--app-text)/70 hover:bg-(--app-bg-3)'
          }`}
        >
          {deafened ? (
            <HeadphoneOff className="w-4 h-4" aria-hidden />
          ) : (
            <Headphones className="w-4 h-4" aria-hidden />
          )}
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Abrir configuración"
          className="w-9 h-9 rounded-md flex items-center justify-center text-(--app-text)/70 hover:bg-(--app-bg-3) transition-colors"
        >
          <Settings className="w-4 h-4" aria-hidden />
        </button>
        <ShieldCheck className="w-4 h-4 text-[#A3F51E] ml-1" aria-label="Conexión segura" />
      </div>
    </div>
  );
}
