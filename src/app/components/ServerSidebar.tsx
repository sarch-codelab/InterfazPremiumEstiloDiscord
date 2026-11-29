import { useState } from 'react';
import {
  Activity,
  Copy,
  Gamepad2,
  Home,
  LogOut,
  Plus,
  Settings,
  Shield,
  Swords,
  Trophy,
} from 'lucide-react';
import type { Server } from '../types';
import { Modal } from './ui/Modal';
import { actions, hasBackendSession } from '../store/store';
import { LogoMark } from './brand/Logo';
import { openAppMenu, copyItem } from './ui/AppMenu';

export type RailSection = 'lfg' | 'tournaments' | 'profile' | 'safety' | 'perf';

interface ServerSidebarProps {
  servers: Server[];
  activeServerId: string;
  activeView: 'home' | 'server';
  onHomeClick: () => void;
  onServerClick: (serverId: string) => void;
  /** Sección de la capa gamer activa, si hay alguna. */
  activeSection?: RailSection | null;
  onSelectSection?: (section: RailSection) => void;
  /** Contadores para mostrar actividad. */
  lfgCount?: number;
  unreadTotal?: number;
}

/**
 * Barra de navegación principal.
 *
 * Inicio + secciones propias del producto + servidores. Las secciones van
 * arriba y separadas a propósito: son la razón por la que alguien abre esta
 * app en lugar de otra, no un ajuste escondido.
 */
/**
 * Indicador del elemento seleccionado, a la izquierda del rail.
 *
 * Tenía `rounded-r-full`, que redondea **sólo** el lado derecho. Como la barra
 * va pegada al borde izquierdo de la pantalla, el lado izquierdo quedaba plano
 * y se veía como un rectángulo pegado a un icono circular. Se separa 6 px del
 * borde y se redondea por los dos lados: una pastilla, como en Discord.
 *
 * La altura acompaña al icono: el elemento activo se convierte en `rounded-2xl`
 * (cuadrado redondeado), así que el indicador crece con él; en reposo es una
 * pastilla corta.
 */
function RailIndicator({ active, square }: { active: boolean; square: boolean }) {
  return (
    <span
      aria-hidden
      className={`absolute left-1.5 top-1/2 -translate-y-1/2 w-[3px] rounded-full bg-white transition-all duration-200 ${
        active ? (square ? 'h-10' : 'h-5') : 'h-2 opacity-0 group-hover:opacity-70'
      }`}
    />
  );
}

export function ServerSidebar({
  servers,
  activeServerId,
  activeView,
  onHomeClick,
  onServerClick,
  activeSection = null,
  onSelectSection,
  lfgCount = 0,
  unreadTotal = 0,
}: ServerSidebarProps) {
  const [railTooltip, setRailTooltip] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newServerDescription, setNewServerDescription] = useState('');
  const [newServerName, setNewServerName] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);

  const sections: {
    id: RailSection;
    label: string;
    icon: typeof Swords;
    color: string;
    badge?: number;
  }[] = [
    { id: 'lfg', label: 'Buscar grupo', icon: Swords, color: '#7C3AED', badge: lfgCount },
    { id: 'tournaments', label: 'Torneos', icon: Trophy, color: '#F5B324' },
    { id: 'profile', label: 'Perfil de jugador', icon: Gamepad2, color: '#FF4655' },
    { id: 'safety', label: 'Seguridad', icon: Shield, color: '#A3F51E' },
    { id: 'perf', label: 'Rendimiento', icon: Activity, color: '#A3F51E' },
  ];

  return (
    <nav
      aria-label="Navegación principal"
      // 56px en móvil, 72 en escritorio: en un teléfono de 360 la barra se
      // comía el 20% del ancho útil y dejaba el contenido en una columna de
      // 230px. Todo lo de dentro encoge con `sm:`/`md:` donde toca.
      /*
       * `pt-[env(safe-area-inset-top)]`: en iOS, con la app añadida a la
       * pantalla de inicio, la barra de estado se dibuja ENCIMA de la página.
       * Sin este relleno, el logo y el primer icono quedaban debajo del reloj y
       * de la isla. Es 0 en un navegador normal y en Android, así que no cambia
       * nada fuera de ese caso.
       */
      className="w-14 sm:w-16 md:w-[72px] bg-(--app-bg-1) flex flex-col items-center gap-1.5 sm:gap-2 border-r border-white/5 h-full overflow-y-auto scrollbar-none md:pb-16 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 sm:pb-3"
    >
      {/* Marca: símbolo reconocible sin el nombre */}
      <button
        type="button"
        onClick={onHomeClick}
        aria-label="RYVAK — Inicio"
        className="relative w-10 h-10 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center mb-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3F51E]"
      >
        <LogoMark size={30} alt="" />
        <span className="sr-only">RYVAK</span>
      </button>

      <div className="w-8 h-[2px] bg-white/10 rounded-full mb-1" aria-hidden />

      {/* Inicio */}
      <div className="relative group">
        <button
          type="button"
          onClick={onHomeClick}
          aria-label="Inicio — Mensajes Directos"
          aria-current={activeView === 'home' && !activeSection ? 'page' : undefined}
          className={`relative w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-all duration-300 shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
            activeView === 'home' && !activeSection
              ? 'bg-[#7C3AED] rounded-2xl shadow-[#7C3AED]/50'
              : 'bg-(--app-bg-3) hover:bg-[#7C3AED] hover:rounded-2xl'
          }`}
        >
          <Home className="w-6 h-6 text-white" aria-hidden />
          {unreadTotal > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-[#F04452] text-white text-[10px] font-bold flex items-center justify-center">
              {unreadTotal > 9 ? '9+' : unreadTotal}
            </span>
          )}
        </button>
        <RailIndicator active={activeView === 'home' && !activeSection} square={false} />
        <Tooltip text="Inicio" />
      </div>

      <div className="w-8 h-[2px] bg-white/10 rounded-full my-1" aria-hidden />

      {/* Secciones del producto */}
      {sections.map((section) => {
        const Icon = section.icon;
        const active = activeSection === section.id;
        return (
          <div key={section.id} className="relative group">
            <button
              type="button"
              onClick={() => onSelectSection?.(section.id)}
              onMouseEnter={() => setRailTooltip(section.id)}
              onMouseLeave={() => setRailTooltip(null)}
              onFocus={() => setRailTooltip(section.id)}
              onBlur={() => setRailTooltip(null)}
              aria-label={section.label}
              aria-current={active ? 'page' : undefined}
              className={`relative w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                active ? 'rounded-2xl' : 'bg-(--app-bg-3) hover:rounded-2xl'
              }`}
              style={
                active
                  ? {
                      backgroundColor: section.color,
                      boxShadow: `0 8px 20px -8px ${section.color}`,
                    }
                  : undefined
              }
            >
              <Icon
                className="w-[22px] h-[22px] transition-colors"
                style={{ color: active ? '#0b0b0b' : section.color }}
                aria-hidden
              />
              {section.badge !== undefined && section.badge > 0 && !active && (
                <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-[#F04452] text-white text-[10px] font-bold flex items-center justify-center">
                  {section.badge > 9 ? '9+' : section.badge}
                </span>
              )}
            </button>
            <RailIndicator active={active} square={false} />
            <Tooltip text={section.label} visible={railTooltip === section.id} />
          </div>
        );
      })}

      <div className="w-8 h-[2px] bg-white/10 rounded-full my-1" aria-hidden />

      {/* Servidores */}
      {servers.map((server) => {
        const active = activeView === 'server' && activeServerId === server.id && !activeSection;
        return (
          <div key={server.id} className="relative group">
            <button
              type="button"
              onClick={() => onServerClick(server.id)}
              /*
                Clic derecho propio: antes aquí salía el menú del navegador
                («Inspeccionar», «Ver código fuente»). El de la app ofrece las
                acciones reales del servidor, incluida la invitación, que era
                justo lo que no se encontraba en ningún sitio.
              */
              onContextMenu={(e) =>
                openAppMenu(e, {
                  label: `Acciones de ${server.name}`,
                  header: (
                    <div className="flex items-center gap-2">
                      <span
                        className="w-6 h-6 rounded-lg flex items-center justify-center text-[11px] font-bold text-white"
                        style={{ background: server.accent }}
                        aria-hidden
                      >
                        {server.icon}
                      </span>
                      <p className="text-sm font-semibold text-(--app-text) truncate">
                        {server.name}
                      </p>
                    </div>
                  ),
                  items: [
                    {
                      id: 'open',
                      label: 'Abrir servidor',
                      icon: Home,
                      onClick: () => onServerClick(server.id),
                    },
                    {
                      id: 'invite',
                      label: 'Crear invitación',
                      icon: Copy,
                      onClick: () =>
                        window.dispatchEvent(
                          new CustomEvent('ryvak:invite-server', { detail: server.id }),
                        ),
                    },
                    {
                      id: 'settings',
                      label: 'Ajustes del servidor',
                      icon: Settings,
                      onClick: () =>
                        window.dispatchEvent(
                          new CustomEvent('ryvak:server-settings', { detail: server.id }),
                        ),
                    },
                    { id: 'sep', label: '', separator: true },
                    copyItem('copy-name', 'Copiar nombre', server.name),
                    {
                      id: 'copy-id',
                      label: 'Copiar ID del servidor',
                      icon: Copy,
                      onClick: () => {
                        void navigator.clipboard?.writeText(server.id).catch(() => undefined);
                      },
                    },
                    { id: 'sep2', label: '', separator: true },
                    {
                      id: 'leave',
                      label: 'Salir del servidor',
                      icon: LogOut,
                      danger: true,
                      onClick: () =>
                        window.dispatchEvent(
                          new CustomEvent('ryvak:leave-server', { detail: server.id }),
                        ),
                    },
                  ],
                })
              }
              onMouseEnter={() => setRailTooltip(server.id)}
              onMouseLeave={() => setRailTooltip(null)}
              onFocus={() => setRailTooltip(server.id)}
              onBlur={() => setRailTooltip(null)}
              aria-label={`Servidor ${server.name}`}
              aria-current={active ? 'page' : undefined}
              className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center font-semibold text-sm transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                active
                  ? 'bg-[#7C3AED] text-white rounded-2xl shadow-lg shadow-[#7C3AED]/30'
                  : 'bg-(--app-bg-3) text-white/80 hover:bg-[#7C3AED] hover:rounded-2xl'
              }`}
              style={active ? undefined : { color: server.accent }}
            >
              {server.icon}
            </button>
            {/* El botón activo pasa a `rounded-2xl`: el indicador lo acompaña. */}
            <RailIndicator active={active} square />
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
          className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-(--app-bg-2) border-2 border-[#A3F51E]/40 flex items-center justify-center hover:bg-[#A3F51E] hover:border-[#A3F51E] hover:rounded-2xl transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <Plus
            className="w-6 h-6 text-[#A3F51E] group-hover:text-white transition-colors"
            aria-hidden
          />
        </button>
        <Tooltip text="Añadir servidor" />
      </div>

      <Modal
        open={dialogOpen}
        onClose={() => {
          setDialogOpen(false);
          setNewServerName('');
          setCreateError(null);
        }}
        title="Crear servidor"
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setDialogOpen(false);
                setNewServerName('');
                setCreateError(null);
              }}
              className="px-4 py-2 rounded-lg bg-(--app-bg-3) text-(--app-text) text-sm font-medium hover:bg-(--app-bg-4)"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!newServerName.trim()}
              onClick={() => {
                const id = actions.createServer(newServerName, newServerDescription);
                if (!id) {
                  setCreateError(
                    hasBackendSession()
                      ? 'No se pudo crear. Inténtalo otra vez.'
                      : 'Inicia sesión para crear servidores: sin cuenta no hay dónde guardarlos.',
                  );
                  return;
                }
                setDialogOpen(false);
                setNewServerName('');
                setNewServerDescription('');
                setCreateError(null);
                onServerClick(id);
              }}
              className="px-4 py-2 rounded-lg bg-[#7C3AED] text-white text-sm font-semibold hover:bg-[#6B2ED6] disabled:opacity-40 disabled:pointer-events-none"
            >
              Crear
            </button>
          </>
        }
      >
        <label className="block">
          <span className="block text-xs font-bold uppercase tracking-wider text-(--app-text)/55 mb-1.5">
            Nombre del servidor
          </span>
          <input
            value={newServerName}
            onChange={(e) => {
              setNewServerName(e.target.value);
              setCreateError(null);
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || !newServerName.trim()) return;
              const id = actions.createServer(newServerName, newServerDescription);
              if (id) {
                setDialogOpen(false);
                setNewServerName('');
                setNewServerDescription('');
                onServerClick(id);
              }
            }}
            placeholder="Mi comunidad"
            autoFocus
            className="w-full px-3 py-2.5 rounded-lg bg-(--app-bg-1) border border-white/10 text-sm text-(--app-text) placeholder:text-(--app-text)/35 focus:outline-none focus:border-[#7C3AED]/70"
          />
        </label>

        {/* Opcional, pero es lo que se lee en la tarjeta de invitación: sin
            descripción, quien recibe el enlace solo ve un nombre y un número. */}
        <label className="block mt-4">
          <span className="block text-xs font-bold uppercase tracking-wider text-(--app-text)/55 mb-1.5">
            Descripción{' '}
            <span className="normal-case font-normal text-(--app-text)/35">— opcional</span>
          </span>
          <textarea
            value={newServerDescription}
            onChange={(e) => setNewServerDescription(e.target.value.slice(0, 300))}
            rows={3}
            maxLength={300}
            placeholder="¿De qué va? Aparece cuando alguien abre tu invitación."
            className="w-full px-3 py-2.5 rounded-lg bg-(--app-bg-1) border border-white/10 text-sm text-(--app-text) placeholder:text-(--app-text)/35 focus:outline-none focus:border-[#7C3AED]/70 resize-none"
          />
        </label>
        <p className="mt-3 text-xs text-(--app-text)/55 leading-relaxed">
          Se crea en tu cuenta con un canal <strong>#general</strong> listo para escribir.
        </p>
        {createError && (
          <p
            role="alert"
            className="mt-3 text-xs text-[#F5B324] bg-[#F5B324]/10 border border-[#F5B324]/30 rounded-md px-2.5 py-2"
          >
            {createError}
          </p>
        )}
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
