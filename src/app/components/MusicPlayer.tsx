import { useState } from 'react';
import { Play, Pause, SkipBack, SkipForward, Volume2, Repeat, Shuffle } from 'lucide-react';

export function MusicPlayer() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(75);
  const [progress, setProgress] = useState(45);

  return (
    <div className="h-20 md:h-20 bg-(--app-bg-1)/90 backdrop-blur-xl border-t border-white/10 px-2 md:px-4 flex items-center justify-between shadow-2xl">
      {/* Song Info */}
      <div className="flex items-center gap-2 md:gap-3 w-12 sm:w-40 md:w-64 flex-shrink-0">
        <div className="w-12 h-12 md:w-14 md:h-14 rounded-lg bg-gradient-to-br from-[#5865F2] to-[#3BA55D] flex items-center justify-center shadow-lg shadow-[#5865F2]/30 flex-shrink-0">
          <span className="text-white font-bold text-base md:text-lg">♪</span>
        </div>
        <div className="flex flex-col min-w-0 hidden sm:flex">
          <span className="text-xs md:text-sm font-semibold text-(--app-text) truncate">Midnight Dreams</span>
          <span className="text-[10px] md:text-xs text-(--app-text)/60 truncate">Electronic Vibes</span>
        </div>
      </div>

      {/* Player Controls */}
      <div className="flex-1 flex flex-col items-center gap-1 md:gap-2 max-w-2xl px-2 md:px-4">
        <div className="flex items-center gap-2 md:gap-4">
          <button className="hidden md:block p-2 hover:bg-(--app-bg-3)/50 rounded-md transition-all duration-200 group">
            <Shuffle className="w-4 h-4 text-(--app-text)/60 group-hover:text-[#3BA55D]" />
          </button>
          <button className="p-1.5 md:p-2 hover:bg-(--app-bg-3)/50 rounded-md transition-all duration-200 group">
            <SkipBack className="w-4 h-4 md:w-5 md:h-5 text-(--app-text)/60 group-hover:text-(--app-text)" />
          </button>
          <button
            onClick={() => setIsPlaying(!isPlaying)}
            className="w-8 h-8 md:w-10 md:h-10 bg-[#5865F2] hover:bg-[#4752C4] rounded-full flex items-center justify-center transition-all duration-200 shadow-lg shadow-[#5865F2]/40 hover:shadow-[#5865F2]/60 hover:scale-105"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 md:w-5 md:h-5 text-white" />
            ) : (
              <Play className="w-4 h-4 md:w-5 md:h-5 text-white ml-0.5" />
            )}
          </button>
          <button className="p-1.5 md:p-2 hover:bg-(--app-bg-3)/50 rounded-md transition-all duration-200 group">
            <SkipForward className="w-4 h-4 md:w-5 md:h-5 text-(--app-text)/60 group-hover:text-(--app-text)" />
          </button>
          <button className="hidden md:block p-2 hover:bg-(--app-bg-3)/50 rounded-md transition-all duration-200 group">
            <Repeat className="w-4 h-4 text-(--app-text)/60 group-hover:text-[#3BA55D]" />
          </button>
        </div>
        
        {/* Progress Bar */}
        <div className="w-full flex items-center gap-1 md:gap-2">
          <span className="text-[10px] md:text-xs text-(--app-text)/60 w-8 md:w-10 text-right">1:45</span>
          <div className="flex-1 relative group">
            <div className="h-1 bg-(--app-bg-3) rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#5865F2] to-[#3BA55D] rounded-full shadow-lg shadow-[#5865F2]/30 transition-all duration-300"
                style={{ width: `${progress}%` }}
              ></div>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={progress}
              onChange={(e) => setProgress(Number(e.target.value))}
              className="absolute inset-0 w-full opacity-0 cursor-pointer"
            />
          </div>
          <span className="text-[10px] md:text-xs text-(--app-text)/60 w-8 md:w-10">3:52</span>
        </div>
      </div>

      {/* Volume Control */}
      <div className="hidden md:flex items-center gap-2 w-64 justify-end">
        <Volume2 className="w-5 h-5 text-(--app-text)/60" />
        <div className="w-24 relative group">
          <div className="h-1 bg-(--app-bg-3) rounded-full overflow-hidden">
            <div
              className="h-full bg-[#5865F2] rounded-full shadow-lg shadow-[#5865F2]/20"
              style={{ width: `${volume}%` }}
            ></div>
          </div>
          <input
            type="range"
            min="0"
            max="100"
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            className="absolute inset-0 w-full opacity-0 cursor-pointer"
          />
        </div>
        <span className="text-xs text-(--app-text)/60 w-8">{volume}%</span>
      </div>
    </div>
  );
}