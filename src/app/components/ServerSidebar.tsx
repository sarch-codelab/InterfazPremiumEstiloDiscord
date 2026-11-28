import { useState } from 'react';
import { Plus, Home } from 'lucide-react';

interface Server {
  id: string;
  name: string;
  icon: string;
}

interface ServerSidebarProps {
  activeView: 'home' | 'server';
  onHomeClick: () => void;
  onServerClick: () => void;
}

const servers: Server[] = [
  { id: '1', name: 'Gaming', icon: 'G' },
  { id: '2', name: 'Music', icon: 'M' },
  { id: '3', name: 'Design', icon: 'D' },
  { id: '4', name: 'Code', icon: 'C' },
];

export function ServerSidebar({ activeView, onHomeClick, onServerClick }: ServerSidebarProps) {
  const [activeServer, setActiveServer] = useState(servers[0].id);

  return (
    <div className="w-[72px] bg-(--app-bg-1) flex flex-col items-center py-3 gap-2 border-r border-white/5 h-full md:pb-16">
      {/* Home Button */}
      <div className="relative group">
        <button
          onClick={onHomeClick}
          aria-label="Inicio"
          className={`w-12 h-12 rounded-full flex items-center justify-center transition-all duration-300 shadow-lg ${
            activeView === 'home'
              ? 'bg-[#5865F2] rounded-2xl shadow-[#5865F2]/50'
              : 'bg-(--app-bg-3) hover:bg-[#5865F2] hover:rounded-2xl hover:shadow-lg hover:shadow-[#5865F2]/50'
          }`}
        >
          <Home className="w-6 h-6 text-white" />
        </button>
        <div
          className={`absolute left-0 top-1/2 -translate-y-1/2 w-1 bg-white rounded-r-full transition-all duration-200 ${
            activeView === 'home' ? 'h-10' : 'h-2 bg-white/70 opacity-0 group-hover:opacity-100'
          }`}
        ></div>
        <div className="absolute left-[60px] top-1/2 -translate-y-1/2 px-3 py-2 bg-(--app-bg-1) text-white text-sm rounded-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 whitespace-nowrap z-50 shadow-xl border border-white/10">
          Inicio
          <div className="absolute right-full top-1/2 -translate-y-1/2 border-8 border-transparent border-r-(--app-bg-1)"></div>
        </div>
      </div>

      {/* Separator */}
      <div className="w-8 h-[2px] bg-white/10 rounded-full my-1"></div>

      {/* Server Icons */}
      {servers.map((server) => (
        <div key={server.id} className="relative group">
          <button
            onClick={() => {
              setActiveServer(server.id);
              onServerClick();
            }}
            aria-label={server.name}
            className={`w-12 h-12 rounded-full flex items-center justify-center font-semibold text-sm transition-all duration-300 ${
              activeView === 'server' && activeServer === server.id
                ? 'bg-[#5865F2] text-white rounded-2xl shadow-lg shadow-[#5865F2]/30'
                : 'bg-(--app-bg-3) text-[#3BA55D] hover:bg-[#5865F2] hover:text-white hover:rounded-2xl hover:shadow-lg hover:shadow-[#5865F2]/20'
            }`}
          >
            {server.icon}
          </button>
          <div
            className={`absolute left-0 top-1/2 -translate-y-1/2 w-1 bg-white rounded-r-full transition-all duration-200 ${
              activeView === 'server' && activeServer === server.id
                ? 'h-10'
                : 'h-2 bg-white/70 opacity-0 group-hover:opacity-100'
            }`}
          ></div>
          {/* Tooltip */}
          <div className="absolute left-[60px] top-1/2 -translate-y-1/2 px-3 py-2 bg-(--app-bg-1) text-white text-sm rounded-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 whitespace-nowrap z-50 shadow-xl border border-white/10">
            {server.name}
            <div className="absolute right-full top-1/2 -translate-y-1/2 border-8 border-transparent border-r-(--app-bg-1)"></div>
          </div>
        </div>
      ))}

      {/* Add Server Button */}
      <div className="relative group">
        <button className="w-12 h-12 rounded-full bg-(--app-bg-2) border-2 border-[#3BA55D]/30 flex items-center justify-center hover:bg-[#3BA55D] hover:border-[#3BA55D] hover:rounded-2xl transition-all duration-300 hover:shadow-lg hover:shadow-[#3BA55D]/30">
          <Plus className="w-6 h-6 text-[#3BA55D] group-hover:text-white transition-colors duration-300" />
        </button>
        {/* Tooltip */}
        <div className="absolute left-[60px] top-1/2 -translate-y-1/2 px-3 py-2 bg-(--app-bg-1) text-white text-sm rounded-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 whitespace-nowrap z-50 shadow-xl border border-white/10">
          Añadir servidor
          <div className="absolute right-full top-1/2 -translate-y-1/2 border-8 border-transparent border-r-(--app-bg-1)"></div>
        </div>
      </div>
    </div>
  );
}
