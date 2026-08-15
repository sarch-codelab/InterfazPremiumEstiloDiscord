import { Plus, Home } from 'lucide-react';

interface Server {
  id: string;
  name: string;
  icon: string;
  active?: boolean;
}

const servers: Server[] = [
  { id: '1', name: 'Home', icon: 'H', active: true },
  { id: '2', name: 'Gaming', icon: 'G' },
  { id: '3', name: 'Music', icon: 'M' },
  { id: '4', name: 'Design', icon: 'D' },
  { id: '5', name: 'Code', icon: 'C' },
];

export function ServerSidebar() {
  return (
    <div className="w-[72px] bg-[#0D0D0D] flex flex-col items-center py-3 gap-2 border-r border-white/5 h-full">
      {/* Home Button */}
      <div className="relative group">
        <button className="w-12 h-12 rounded-full bg-[#5865F2] flex items-center justify-center hover:rounded-2xl transition-all duration-300 shadow-lg shadow-[#5865F2]/30 hover:shadow-[#5865F2]/50">
          <Home className="w-6 h-6 text-white" />
        </button>
        <div className="absolute left-0 w-1 h-10 bg-white rounded-r-full opacity-100 top-1 transition-all duration-200"></div>
      </div>

      {/* Separator */}
      <div className="w-8 h-[2px] bg-white/10 rounded-full my-1"></div>

      {/* Server Icons */}
      {servers.map((server) => (
        <div key={server.id} className="relative group">
          <button
            className={`w-12 h-12 rounded-full flex items-center justify-center font-semibold text-sm transition-all duration-300 ${
              server.active
                ? 'bg-[#5865F2] text-white rounded-2xl shadow-lg shadow-[#5865F2]/30'
                : 'bg-[#2B2B2B] text-[#3BA55D] hover:bg-[#5865F2] hover:text-white hover:rounded-2xl hover:shadow-lg hover:shadow-[#5865F2]/20'
            }`}
          >
            {server.icon}
          </button>
          {server.active && (
            <div className="absolute left-0 w-1 h-10 bg-white rounded-r-full top-1 transition-all duration-200"></div>
          )}
          {/* Tooltip */}
          <div className="absolute left-[60px] top-1/2 -translate-y-1/2 px-3 py-2 bg-[#0D0D0D] text-white text-sm rounded-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 whitespace-nowrap z-50 shadow-xl border border-white/10">
            {server.name}
            <div className="absolute right-full top-1/2 -translate-y-1/2 border-8 border-transparent border-r-[#0D0D0D]"></div>
          </div>
        </div>
      ))}

      {/* Add Server Button */}
      <div className="relative group">
        <button className="w-12 h-12 rounded-full bg-[#1A1A1A] border-2 border-[#3BA55D]/30 flex items-center justify-center hover:bg-[#3BA55D] hover:border-[#3BA55D] hover:rounded-2xl transition-all duration-300 hover:shadow-lg hover:shadow-[#3BA55D]/30 group">
          <Plus className="w-6 h-6 text-[#3BA55D] group-hover:text-white transition-colors duration-300" />
        </button>
        {/* Tooltip */}
        <div className="absolute left-[60px] top-1/2 -translate-y-1/2 px-3 py-2 bg-[#0D0D0D] text-white text-sm rounded-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 whitespace-nowrap z-50 shadow-xl border border-white/10">
          Añadir servidor
          <div className="absolute right-full top-1/2 -translate-y-1/2 border-8 border-transparent border-r-[#0D0D0D]"></div>
        </div>
      </div>
    </div>
  );
}