import { Gamepad2 } from 'lucide-react';

export function LoadingScreen() {
  return (
    <div className="fixed inset-0 z-[100] bg-(--app-bg-1) flex flex-col items-center justify-center animate-in fade-in duration-300">
      {/* Discord-like logo */}
      <div className="relative flex items-center justify-center">
        <div className="absolute w-28 h-28 rounded-full bg-[#5865F2]/25 blur-2xl animate-pulse"></div>
        <div className="relative w-24 h-24 rounded-full bg-gradient-to-br from-[#5865F2] to-[#3BA55D] flex items-center justify-center shadow-2xl shadow-[#5865F2]/40 animate-pulse">
          <Gamepad2 className="w-12 h-12 text-white" />
        </div>
      </div>

      {/* Loading bar */}
      <div className="mt-8 w-48 h-1 bg-(--app-bg-3) rounded-full overflow-hidden">
        <div className="h-full w-2/5 bg-[#5865F2] rounded-full animate-loading-bar"></div>
      </div>
    </div>
  );
}
