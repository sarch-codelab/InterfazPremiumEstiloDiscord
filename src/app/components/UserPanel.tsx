import { useState } from 'react';
import { Mic, MicOff, Headphones, HeadphoneOff, Settings } from 'lucide-react';
import { Popover, PopoverTrigger } from './ui/popover';
import { MyProfileCard } from './MyProfileCard';
import { AvatarDecoration } from './AvatarDecoration';
import userRowBg from '../../../img/user-row-bg.jpg';

interface UserPanelProps {
  onOpenSettings: () => void;
  width: number;
}

export function UserPanel({ onOpenSettings, width }: UserPanelProps) {
  const [micOn, setMicOn] = useState(true);
  const [headphonesOn, setHeadphonesOn] = useState(true);

  const deafened = !headphonesOn;
  const muted = !micOn || deafened;

  return (
    <>
      {/* Desktop: bottom bar spanning server + channel sidebar */}
      <div
        className="hidden md:flex absolute bottom-0 left-0 z-40 h-16 bg-(--app-bg-1) border-t border-white/10 px-3 items-center justify-between gap-2"
        style={{ width }}
      >
        <img
          src={userRowBg}
          alt=""
          aria-hidden
          className="absolute inset-0 w-full h-full opacity-40 pointer-events-none"
        />
        <Popover>
          <PopoverTrigger asChild>
            <button className="relative flex-1 min-w-0 flex items-center gap-3 px-2 py-1.5 -mx-2 rounded-lg text-left hover:bg-(--app-bg-3)/50 transition-colors duration-200 group">
              <div className="relative flex-shrink-0">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#5865F2] to-[#3BA55D] flex items-center justify-center font-semibold text-sm text-white shadow-lg shadow-[#5865F2]/20">
                  JD
                </div>
                <AvatarDecoration size={40} />
                <div className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-[#3BA55D] border-2 border-(--app-bg-1) rounded-full shadow-lg shadow-[#3BA55D]/50"></div>
              </div>
              <div className="relative flex flex-col min-w-0">
                <span className="text-sm font-semibold text-(--app-text) truncate">JohnDoe</span>
                <span className="text-xs text-(--app-text)/60 truncate">@elsanchezok</span>
              </div>
            </button>
          </PopoverTrigger>
          <MyProfileCard />
        </Popover>

        <div className="relative flex items-center gap-1 flex-shrink-0">
          <button
            onClick={() => setMicOn(!micOn)}
            className={`w-9 h-9 rounded-md flex items-center justify-center transition-all duration-200 group ${
              muted ? 'bg-[#ED4245] hover:bg-[#C0353B]' : 'hover:bg-(--app-bg-3)'
            }`}
          >
            {muted ? (
              <MicOff className="w-4 h-4 text-white" />
            ) : (
              <Mic className="w-4 h-4 text-(--app-text)/60 group-hover:text-(--app-text)" />
            )}
          </button>
          <button
            onClick={() => setHeadphonesOn(!headphonesOn)}
            className={`w-9 h-9 rounded-md flex items-center justify-center transition-all duration-200 group ${
              deafened ? 'bg-[#ED4245] hover:bg-[#C0353B]' : 'hover:bg-(--app-bg-3)'
            }`}
          >
            {deafened ? (
              <HeadphoneOff className="w-4 h-4 text-white" />
            ) : (
              <Headphones className="w-4 h-4 text-(--app-text)/60 group-hover:text-(--app-text)" />
            )}
          </button>
          <button
            onClick={onOpenSettings}
            className="w-9 h-9 rounded-md hover:bg-(--app-bg-3) flex items-center justify-center transition-colors duration-200 group"
          >
            <Settings className="w-4 h-4 text-(--app-text)/60 group-hover:text-(--app-text)" />
          </button>
        </div>
      </div>

      {/* Mobile: centered bottom bar with profile */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-50 pb-safe">
        <div className="flex items-center justify-center px-4 py-2">
          <button
            onClick={onOpenSettings}
            className="relative w-full max-w-lg flex items-center gap-4 px-5 py-4 rounded-2xl border border-white/10 shadow-2xl bg-(--app-bg-1)/95 backdrop-blur-sm active:scale-[0.98] active:bg-(--app-bg-2)/80 transition-all duration-100"
          >
            <img
              src={userRowBg}
              alt=""
              aria-hidden
              className="absolute inset-0 w-full h-full rounded-2xl opacity-60 pointer-events-none"
            />
            <div className="relative flex-shrink-0">
              <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#5865F2] to-[#3BA55D] flex items-center justify-center font-semibold text-sm text-white">
                JD
              </div>
              <AvatarDecoration size={44} />
              <div className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-[#3BA55D] border-2 border-(--app-bg-1) rounded-full shadow-lg shadow-[#3BA55D]/50"></div>
            </div>
            <div className="flex-1 min-w-0 flex flex-col text-left">
              <span className="text-base font-semibold text-white truncate">JohnDoe</span>
              <span className="text-sm text-white/90 truncate">@elsanchezok</span>
            </div>
            <div className="p-2 hover:bg-white/10 rounded-lg transition-colors duration-200 flex-shrink-0">
              <Settings className="w-5 h-5 text-white" />
            </div>
          </button>
        </div>
      </div>
    </>
  );
}
