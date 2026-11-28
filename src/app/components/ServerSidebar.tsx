import { useState } from 'react';
import { Home, Plus } from 'lucide-react';
import type { Server } from '../types';
import { Modal } from './ui/Modal';

interface ServerSidebarProps {
  servers: Server[];
  activeServerId: string;
  activeView: 'home' | 'server';
  onHomeClick: () => void;
  onServerClick: (serverId: string) => void;
}

export function ServerSidebar({
  servers,
  activeServerId,
  activeView,
  onHomeClick,
  onServerClick,
}: ServerSidebarProps) {
  const [railTooltip, setRailTooltip] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  return (
    <nav aria-label="Servidores" className="w-[72px] bg-(--app-bg-1) flex flex-col items-center py-3 gap-2 border-r border-white/5 h-full md:pb-16">
      {/* Inicio */}
      <div className="relative group">
        <button
          type="button"
          onClick={onHomeClick}
          aria-label="Inicio — Mensajes Directos"
          aria-current={activeView === 'home' ? 'page' : undefined}
          className={`w-12 h-12 rounded-full flex items-center justify-center transition-all duration-300 shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
            activeView === 'home'
              ? 'bg-[#5865F2] rounded-2xl shadow-[#5865F2]/50'
              : 'bg-(--app-bg-3) hover:bg-[#5865F2] hover:rounded-2xl'
          }`}
        >
          <Home className="w-6 h-6 text-white" aria-hidden />
        </button>
        <span
          aria-hidden
          className={`absolute left-0 top-1/2 -translate-y-1/2 w-1 bg-white rounded-r-full transition-all duration-200 ${
            activeView === 'home' ? 'h-10' : 'h-2 opacity-0 group-hover:opacity-70'
          }`}
        />
        <Tooltip text="Inicio" />
      </div>

      <div className="w-8 h-[2px] bg-white/10 rounded-full my-1" aria-hidden />

      {/* Servidores */}
      {servers.map((server) => {
        const active = activeView === 'server' && activeServerId === server.id;
        return (
          <div key={server.id} className="relative group">
            <button
              type="button"
              onClick={() => onServerClick(server.id)}
              onMouseEnter={() => setRailTooltip(server.id)}
              onMouseLeave={() => setRailTooltip(null)}
              onFocus={() => setRailTooltip(server.id)}
              onBlur={() => setRailTooltip(null)}
              aria-label={`Servidor ${server.name}`}
              aria-current={active ? 'page' : undefined}
              className={`w-12 h-12 rounded-full flex items-center justify-center font-semibold text-sm transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                active
                  ? 'bg-[#5865F2] text-white rounded-2xl shadow-lg shadow-[#5865F2]/30'
                  : 'bg-(--app-bg-3) text-white/80 hover:bg-[#5865F2] hover:rounded-2xl'
              }`}
              style={active ? undefined : { color: server.accent }}
            >
              {server.icon}
            </button>
            <span
              aria-hidden
              className={`absolute left-0 top-1/2 -translate-y-1/2 w-1 bg-white rounded-r-full transition-all duration-200 ${
                active ? 'h-10' : 'h-2 opacity-0 group-hover:opacity-70'
              }`}
            />
            <Tooltip text={server.name} visible={railTooltip === server.id} />
          </div>
        );
      })}

      {/* Añadir servidor */}
      <div className="relative group">
        <button
          type="button"
          onClick={() => setDialogOpen(true)}
          aria-label="Añadir servidor"
          className="w-12 h-12 rounded-full bg-(--app-bg-2) border-2 border-[#3BA55D]/40 flex items-center justify-center hover:bg-[#3BA55D] hover:border-[#3BA55D] hover:rounded-2xl transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <Plus className="w-6 h-6 text-[#3BA55D] group-hover:text-white transition-colors" aria-hidden />
        </button>
        <Tooltip text="Añadir servidor" />
      </div>

      <Modal
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title="Añadir servidor"
        footer={
          <button
            type="button"
            onClick={() => setDialogOpen(false)}
            className="px-4 py-2 rounded-lg bg-[#5865F2] text-white text-sm font-medium hover:bg-[#4752C4]"
          >
            Entendido
          </button>
        }
      >
        <p className="text-sm text-(--app-text)/80 leading-relaxed">
          La creación de servidores nuevos requiere un backend. En esta demo puedes navegar entre los{' '}
          <strong>{servers.length} servidores</strong> incluidos y crear canales dentro de ellos.
        </p>
      </Modal>
    </nav>
  );
}

function Tooltip({ text, visible }: { text: string; visible?: boolean }) {
  return (
    <span
      aria-hidden
      className={`pointer-events-none absolute left-[60px] top-1/2 -translate-y-1/2 px-3 py-2 bg-(--app-bg-1) text-white text-sm rounded-lg whitespace-nowrap z-50 shadow-xl border border-white/10 transition-opacity duration-150 ${
        visible ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
      }`}
    >
      {text}
    </span>
  );
}
