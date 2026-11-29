import { useMemo } from 'react';
import { ArrowRight, Bell, Compass, Hash, MessageSquare, Music, Users } from 'lucide-react';
import type { DmConversation, Message, Server, User } from '../types';
import { OWN_USER_ID } from '../store/seed';
import { Avatar } from './Avatar';
import { IconButton } from './ui/IconButton';
import { formatRelative } from '../lib/format';

interface HomePageProps {
  servers: Server[];
  users: Record<string, User>;
  dms: DmConversation[];
  messages: Record<string, Message[]>;
  unread: Record<string, number>;
  profileName: string;
  /** Foto de perfil propia, si hay. */
  profileAvatar?: string | null;
  musicVisible: boolean;
  onToggleMusic: () => void;
  onOpenDm: (conversationId: string) => void;
  onOpenChannel: (serverId: string, channelId: string) => void;
}

export function HomePage({
  servers,
  users,
  dms,
  messages,
  unread,
  profileName,
  profileAvatar,
  musicVisible,
  onToggleMusic,
  onOpenDm,
  onOpenChannel,
}: HomePageProps) {
  const stats = useMemo(() => {
    const onlineFriends = Object.values(users).filter(
      (u) => u.id !== OWN_USER_ID && u.status === 'online',
    ).length;
    const unreadTotal = Object.values(unread).reduce((a, b) => a + b, 0);
    const totalMessages = Object.values(messages).reduce((a, m) => a + m.length, 0);
    return [
      { id: 'friends', label: 'Amigos en línea', value: String(onlineFriends), icon: Users, color: '#A3F51E' },
      { id: 'servers', label: 'Servidores', value: String(servers.length), icon: Hash, color: '#7C3AED' },
      { id: 'unread', label: 'Sin leer', value: String(unreadTotal), icon: MessageSquare, color: '#F5B324' },
      { id: 'messages', label: 'Mensajes', value: String(totalMessages), icon: Bell, color: '#F04452' },
    ];
  }, [users, servers.length, unread, messages]);

  const recent = useMemo(
    () =>
      dms
        .map((dm) => ({
          dm,
          user: users[dm.userId],
          last: (messages[dm.id] ?? []).slice(-1)[0],
        }))
        .filter((r) => r.user && r.last)
        .sort((a, b) => (b.last?.createdAt ?? 0) - (a.last?.createdAt ?? 0))
        .slice(0, 4),
    [dms, users, messages],
  );

  const channels = useMemo(() => {
    const list: { server: Server; channelId: string; channelName: string }[] = [];
    for (const server of servers) {
      for (const channel of server.channels) {
        if (channel.type === 'text') {
          list.push({ server, channelId: channel.id, channelName: channel.name });
        }
      }
    }
    return list.slice(0, 4);
  }, [servers]);

  return (
    <div className="flex-1 min-w-0 flex flex-col bg-(--app-bg-1)">
      <header className="h-[calc(3rem+var(--safe-top,0px))] pt-[var(--safe-top,0px)] px-4 flex items-center justify-between border-b border-white/10">
        <div className="flex items-center gap-2">
          <span aria-hidden className="w-2 h-2 rounded-full bg-[#A3F51E]" />
          <h1 className="font-bold text-(--app-text) text-sm">Inicio</h1>
        </div>
        <div className="flex items-center gap-1">
          <IconButton label="Reproductor de música" active={musicVisible} onClick={onToggleMusic}>
            <Music className="w-5 h-5" aria-hidden />
          </IconButton>
          <IconButton label="Notificaciones" disabled>
            <Bell className="w-5 h-5" aria-hidden />
          </IconButton>
          <IconButton label="Explorar servidores" disabled className="hidden sm:inline-flex">
            <Compass className="w-5 h-5" aria-hidden />
          </IconButton>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto scrollbar-thin">
        <div className="max-w-5xl mx-auto px-3 sm:px-4 md:px-8 py-5 sm:py-8">
          {/* Hero */}
          <section className="relative overflow-hidden rounded-2xl bg-(--app-bg-2) border border-white/10 p-4 sm:p-6 md:p-8 mb-4 sm:mb-6">
            <div className="absolute -top-24 -right-24 w-64 h-64 rounded-full bg-[#7C3AED]/20 blur-3xl perf-blur" aria-hidden />
            <div className="absolute -bottom-24 -left-16 w-64 h-64 rounded-full bg-[#A3F51E]/10 blur-3xl perf-blur" aria-hidden />
            <div className="relative flex flex-col md:flex-row md:items-center gap-4 md:gap-6">
              {/* `self-start`: en columna un hijo flex se estira a lo ancho y el
                  avatar salía gigante en móvil. */}
              <div className="self-start flex-shrink-0">
                <Avatar
                  image={profileAvatar}
                  initials={profileName.slice(0, 2).toUpperCase()}
                  name={profileName}
                  size={56}
                />
              </div>
              <div className="flex-1">
                <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#A3F51E] mb-1.5">
                  Built for players.
                </p>
                <h2 className="font-display font-bold text-xl sm:text-2xl md:text-3xl text-(--app-text) mb-1.5 tracking-tight text-balance">
                  Bienvenido de nuevo, {profileName}
                </h2>
                <p className="text-xs sm:text-sm md:text-base text-(--app-text)/75 max-w-md mb-4">
                  Tus amigos y conversaciones te esperan. Retoma donde quedaste o entra a un canal.
                </p>
                <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 sm:gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const first = channels[0];
                      if (first) onOpenChannel(first.server.id, first.channelId);
                    }}
                    className="px-4 sm:px-5 py-2.5 bg-[#7C3AED] hover:bg-[#6B2ED6] text-white font-semibold text-sm rounded-lg transition-colors flex items-center justify-center sm:justify-start gap-2"
                  >
                    Ir al primer canal
                    <ArrowRight className="w-4 h-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const firstDm = recent[0]?.dm;
                      if (firstDm) onOpenDm(firstDm.id);
                    }}
                    className="px-4 sm:px-5 py-2.5 bg-(--app-bg-3) hover:bg-(--app-bg-4) text-(--app-text) font-semibold text-sm rounded-lg transition-colors text-center"
                  >
                    Ver mis mensajes
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Estadísticas */}
          <section aria-label="Estadísticas" className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
            {stats.map((s) => (
              <div key={s.id} className="rounded-xl bg-(--app-bg-2) border border-white/10 p-3 sm:p-4">
                <s.icon className="w-4 h-4 sm:w-5 sm:h-5 mb-1.5 sm:mb-2" style={{ color: s.color }} aria-hidden />
                <p className="text-xl sm:text-2xl font-bold text-(--app-text) tabular-nums">{s.value}</p>
                <p className="text-[11px] sm:text-xs text-(--app-text)/70 leading-tight">{s.label}</p>
              </div>
            ))}
          </section>

          <div className="grid md:grid-cols-2 gap-6">
            {/* Conversaciones recientes */}
            <section aria-labelledby="recent-heading" className="rounded-xl bg-(--app-bg-2) border border-white/10 p-4">
              <h2 id="recent-heading" className="font-semibold text-(--app-text) mb-3 text-sm">
                Conversaciones recientes
              </h2>
              {recent.length === 0 ? (
                <p className="text-sm text-(--app-text)/60">Aún no hay conversaciones.</p>
              ) : (
                <ul className="space-y-1">
                  {recent.map(({ dm, user, last }) => (
                    <li key={dm.id}>
                      <button
                        type="button"
                        onClick={() => onOpenDm(dm.id)}
                        className="w-full flex items-center gap-3 px-2 py-2 rounded-lg text-left hover:bg-(--app-bg-3)/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
                      >
                        <Avatar image={user.image} initials={user.initials} name={user.name} size={34} status={user.status} />
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-medium text-(--app-text) truncate">
                            {user.name}
                          </span>
                          <span className="block text-xs text-(--app-text)/60 truncate">
                            {last?.content}
                          </span>
                        </span>
                        <span className="flex flex-col items-end gap-1">
                          <span className="text-[10px] text-(--app-text)/50">
                            {last ? formatRelative(last.createdAt) : ''}
                          </span>
                          {(unread[dm.id] ?? 0) > 0 && (
                            <span className="min-w-4 h-4 px-1 rounded-full bg-[#F04452] text-white text-[10px] font-bold flex items-center justify-center">
                              {unread[dm.id]}
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Canales */}
            <section aria-labelledby="channels-heading" className="rounded-xl bg-(--app-bg-2) border border-white/10 p-4">
              <h2 id="channels-heading" className="font-semibold text-(--app-text) mb-3 text-sm">
                Canales para explorar
              </h2>
              <ul className="space-y-1">
                {channels.map(({ server, channelId, channelName }) => (
                  <li key={channelId}>
                    <button
                      type="button"
                      onClick={() => onOpenChannel(server.id, channelId)}
                      className="w-full flex items-center gap-3 px-2 py-2 rounded-lg text-left hover:bg-(--app-bg-3)/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
                    >
                      <span
                        className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0"
                        style={{ backgroundColor: `${server.accent}33`, color: server.accent }}
                        aria-hidden
                      >
                        {server.icon}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-(--app-text) truncate">
                          #{channelName}
                        </span>
                        <span className="block text-xs text-(--app-text)/60">{server.name}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
