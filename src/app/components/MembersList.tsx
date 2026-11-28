import { useEffect, useState } from 'react';
import { Crown, MessageSquare, Search, Shield, UserRound, X } from 'lucide-react';
import { Popover, PopoverTrigger } from './ui/popover';
import { UserProfileCard } from './UserProfileCard';
import { Avatar } from './Avatar';
import { IconButton } from './ui/IconButton';
import type { User } from '../types';
import { OWN_USER_ID } from '../store/seed';
import { getRemoteUserId, useAppState } from '../store/store';
import { getConnected, onPresenceChange, type PresenceEntry } from '../lib/presence';
import { openAppMenu, copyItem } from './ui/AppMenu';

interface MembersListProps {
  users: Record<string, User>;
  onClose?: () => void;
}

export function MembersList({ users, onClose }: MembersListProps) {
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const state = useAppState();

  /**
   * Quién está conectado de verdad.
   *
   * Antes el punto verde salía de un estado fijo en el código: decía «en línea»
   * de gente que nunca había entrado. Ahora sale del canal de presencia de
   * Realtime. Sin sesión está vacío, y entonces nadie figura conectado: es
   * mejor no saberlo que inventarlo.
   */
  const [presence, setPresence] = useState<Record<string, PresenceEntry>>(() => getConnected());
  useEffect(() => onPresenceChange(setPresence), []);

  /**
   * Tu usuario siempre está en la lista, aunque el mapa todavía no lo tenga.
   *
   * Es lo que pasaba tras arreglar el perfil: con sesión tu usuario se guarda
   * bajo tu uuid, así que `users['me']` desaparecía y la cabecera decía
   * "Miembros — 1" con la lista vacía debajo, porque ese 1 era justo el que no
   * se encontraba. El estado de conexión real de otros usuarios todavía no
   * llega de la base (solo dentro de las salas de voz), y eso se nota.
   */
  const withMe: Record<string, User> = (() => {
    if (!state.profile.name) return users;
    const remote = getRemoteUserId();
    const id = remote ?? OWN_USER_ID;
    if (users[id]) return users;
    return {
      ...users,
      [id]: {
        id,
        name: state.profile.name,
        handle: state.profile.handle || 'tu-usuario',
        initials: state.profile.name.slice(0, 2).toUpperCase(),
        status: 'online',
        accent: '#F2F0F5',
        image: state.profile.avatar,
      },
    };
  })();

  /**
   * El estado conectado se toma de la presencia, no del `status` del usuario.
   * Ese campo venía del ejemplo y nunca cambiaba.
   */
  const myId = getRemoteUserId() ?? OWN_USER_ID;
  const all = Object.values(withMe).map((user) => ({
    ...user,
    /*
     * Tú siempre estás: si estás viendo la página, estás aquí. El resto sale
     * de la presencia real; si el canal aún no ha respondido, salen
     * desconectados un instante en vez de inventarse un verde.
     */
    status: (presence[user.id]?.status ??
      (user.id === myId ? 'online' : 'offline')) as User['status'],
  }));
  const matches = (u: User) =>
    !query || u.name.toLowerCase().includes(query) || u.handle.includes(query);
  const online = all.filter((u) => u.status !== 'offline' && matches(u));
  const offline = all.filter((u) => u.status === 'offline' && matches(u));

  return (
    <aside
      aria-label="Lista de miembros"
      className="w-60 bg-(--app-bg-2) border-l border-white/5 flex flex-col h-full"
    >
      <div className="px-3 py-3 border-b border-white/10 flex items-center justify-between">
        <h2 className="text-xs font-semibold text-(--app-text)/70 uppercase tracking-wide">
          Miembros — {all.length}
        </h2>
        {onClose && (
          <IconButton label="Cerrar lista de miembros" size="sm" onClick={onClose}>
            <X className="w-4 h-4" aria-hidden />
          </IconButton>
        )}
      </div>

      <div className="px-2 py-2 border-b border-white/10">
        <div className="relative">
          <label htmlFor="member-search" className="sr-only">
            Buscar miembros
          </label>
          <Search
            className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-(--app-text)/40 pointer-events-none"
            aria-hidden
          />
          <input
            id="member-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar"
            className="w-full pl-8 pr-2 py-1.5 bg-(--app-bg-1)/70 text-(--app-text) text-xs rounded-md border border-white/10 focus:outline-none focus:border-[#7C3AED]/60 placeholder:text-(--app-text)/50"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-3 space-y-4 scrollbar-thin">
        <MemberGroup title="Conectados" members={online} />
        <MemberGroup title="Desconectados" members={offline} dim />
        {online.length === 0 && offline.length === 0 && (
          <p className="px-2 py-4 text-sm text-(--app-text)/60 text-center">
            No se encontraron miembros
          </p>
        )}
      </div>
    </aside>
  );
}

function MemberGroup({ title, members, dim }: { title: string; members: User[]; dim?: boolean }) {
  return (
    <section>
      <h3 className="px-2 mb-2 text-xs font-semibold text-(--app-text)/70 uppercase tracking-wide">
        {title} — {members.length}
      </h3>
      <ul className="space-y-1">
        {members.map((member) => (
          <li key={member.id}>
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label={`Ver el perfil de ${member.name}`}
                  /*
                    Clic derecho propio también aquí: el del navegador no tiene
                    nada que ver con una persona de la lista.
                  */
                  onContextMenu={(e) =>
                    openAppMenu(e, {
                      label: `Acciones de ${member.name}`,
                      header: (
                        <div className="flex items-center gap-2">
                          <Avatar
                            image={member.image}
                            initials={member.initials}
                            name={member.name}
                            size={28}
                            status={member.status}
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-(--app-text) truncate">
                              {member.name}
                            </p>
                            {member.handle && (
                              <p className="text-[11px] text-(--app-text)/50 truncate">
                                @{member.handle}
                              </p>
                            )}
                          </div>
                        </div>
                      ),
                      items: [
                        {
                          id: 'mention',
                          label: 'Mencionar',
                          icon: MessageSquare,
                          onClick: () => {
                            const input = document.getElementById('message-input');
                            if (
                              input instanceof HTMLInputElement ||
                              input instanceof HTMLTextAreaElement
                            ) {
                              input.focus();
                              input.value = `@${member.handle || member.name} `;
                              input.dispatchEvent(new Event('input', { bubbles: true }));
                            }
                          },
                        },
                        copyItem('copy-handle', 'Copiar @usuario', member.handle || member.name),
                        copyItem('copy-id', 'Copiar ID', member.id),
                        { id: 'sep', label: '', separator: true },
                        {
                          id: 'profile',
                          label: 'Ver perfil',
                          icon: UserRound,
                          // El perfil se abre con el clic normal (popover). Aquí
                          // se copia el enlace directo para compartirlo.
                          onClick: () => {
                            void navigator.clipboard
                              ?.writeText(
                                `${window.location.origin}${window.location.pathname}#/perfil/${member.id}`,
                              )
                              .catch(() => undefined);
                          },
                        },
                      ],
                    })
                  }
                  className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-(--app-bg-3)/60 data-[state=open]:bg-(--app-bg-3) transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] ${
                    dim ? 'opacity-60' : ''
                  }`}
                >
                  <Avatar
                    image={member.image}
                    initials={member.initials}
                    name={member.name}
                    size={32}
                    status={member.status}
                  />
                  <span className="flex-1 flex items-center gap-2 min-w-0">
                    <span className="text-sm font-medium text-(--app-text) truncate">
                      {member.name}
                      {member.id === (getRemoteUserId() ?? OWN_USER_ID) && (
                        <span className="text-(--app-text)/50 font-normal"> (tú)</span>
                      )}
                    </span>
                    {member.role === 'owner' && (
                      <Crown
                        className="w-3.5 h-3.5 text-[#F5B324] flex-shrink-0"
                        aria-label="Propietario"
                      />
                    )}
                    {member.role === 'admin' && (
                      <Shield
                        className="w-3.5 h-3.5 text-[#9D6BFF] flex-shrink-0"
                        aria-label="Administrador"
                      />
                    )}
                  </span>
                </button>
              </PopoverTrigger>
              <UserProfileCard user={member} statusLabel={member.status} />
            </Popover>
          </li>
        ))}
      </ul>
    </section>
  );
}
