import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { Menu, Search, Settings as SettingsIcon, Users, X } from 'lucide-react';
import {
  actions,
  useAppState,
  unreadCount,
  getRemoteUserId,
  setMyRoleForSpace,
} from './store/store';
import { navigate, routeSection, useRoute } from './store/router';
import { useSocialState } from './store/social';
import { initPerf } from './lib/perf';
import {
  clearLocalSession,
  currentSession,
  onAuthChange,
  wasSignedOut,
  type RemoteUser,
} from './lib/backend';
import { ServerSidebar } from './components/ServerSidebar';
import { ChannelSidebar } from './components/ChannelSidebar';
import { MembersPanel } from './components/MembersPanel';
import { fetchMyRole, type SpaceRole } from './lib/roles';
import { ChannelView } from './components/ChannelView';
import { DmView } from './components/DmView';
import { HomeSidebar } from './components/HomeSidebar';
import { HomePage } from './components/HomePage';
import { MembersList } from './components/MembersList';
import { UserPanel } from './components/UserPanel';
import { MusicPlayer } from './components/MusicPlayer';
import { SettingsOverlay } from './components/SettingsOverlay';
import { LoadingScreen } from './components/LoadingScreen';
import { LfgView } from './components/lfg/LfgView';
import { TournamentsView } from './components/tournaments/TournamentsView';
import { GamerProfileView } from './components/profile/GamerProfileView';
import { SafetyView } from './components/safety/SafetyView';
import { PerformanceView } from './components/perf/PerformanceView';
import { AuthDialog } from './components/auth/AuthDialog';
import { ServerSettings } from './components/ServerSettings';
import { Modal } from './components/ui/Modal';
import { AuthPage } from './components/auth/AuthPage';
import { AppMenuHost } from './components/ui/AppMenu';
import { JoinScreen } from './components/JoinScreen';
import { IconButton } from './components/ui/IconButton';
import { useHotkeys } from './lib/useHotkeys';
import { getState, safeGetItem, setBackendSession } from './store/store';
import { player } from './lib/audio';
import { getSyncState, rememberAccount, subscribeSync } from './lib/sync';
import { pullAll } from './lib/sync';
import { leaveSpace } from './lib/backend';
import { setVisibleConversation, startLiveMessages, stopLiveMessages } from './lib/liveMessages';
import { refreshFriends, startFriendsSync, stopFriendsSync } from './lib/friends';
import { loadConversationMessages } from './lib/sync';
import { setPresenceStatus, startPresence, stopPresence } from './lib/presence';

const SIDEBAR_MIN = 220;
const SIDEBAR_MAX = 380;
const SIDEBAR_KEY = 'app-sidebar-width';

// Se inicializa antes del primer render para no provocar un parpadeo de
// estilos: data-perf debe estar en <html> desde el principio.
initPerf();

export default function App() {
  const state = useAppState();
  const social = useSocialState();
  const route = useRoute();

  const section = routeSection(route);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  /** Panel de gestión de miembros y roles. */
  const [rolesOpen, setRolesOpen] = useState(false);
  /** Tu rol en el espacio activo. `null` mientras se resuelve o sin sesión. */
  const [myRole, setMyRole] = useState<SpaceRole | null>(null);
  /**
   * Si el rol ya se consultó para el espacio abierto.
   *
   * Sin esta bandera no se puede distinguir «todavía no lo sé» de «no eres
   * miembro», y avisar antes de tiempo enseñaría un candado a quien sí está
   * dentro durante el primer parpadeo.
   */
  const [roleResolved, setRoleResolved] = useState(false);
  /**
   * Reproductor: oculto hasta que haya música.
   *
   * Antes se montaba siempre (`useState(true)`) y ocupaba una franja fija
   * abajo en todas las pantallas, incluida la de acceso. Ahora aparece cuando
   * alguien le da a reproducir y se puede cerrar.
   */
  const [musicVisible, setMusicVisible] = useState(false);
  /**
   * En móvil el panel lateral arranca CERRADO.
   *
   * Antes se dibujaba siempre a `100vw - 72px` y tapaba el contenido: en la
   * práctica, la app se abría con una lista de conversaciones encima y sin
   * forma de llegar a lo que había detrás.
   */
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [syncInfo, setSyncInfo] = useState(getSyncState());
  const [booting, setBooting] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const saved = Number(safeGetItem(SIDEBAR_KEY));
    return Number.isFinite(saved) && saved >= SIDEBAR_MIN && saved <= SIDEBAR_MAX ? saved : 240;
  });
  const [dragging, setDragging] = useState(false);
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 1024);
  const [authOpen, setAuthOpen] = useState(false);
  /** Espacio cuyos ajustes se abren desde el clic derecho del rail. */
  const [serverMenuId, setServerMenuId] = useState<string | null>(null);
  /** Qué pestaña se abre en ese panel: invitar va directo a «Invitaciones». */
  const [serverMenuTab, setServerMenuTab] = useState<'resumen' | 'invitaciones'>('resumen');
  /** Qué dijo el servidor al no poder salir de un espacio. */
  const [leaveError, setLeaveError] = useState<string | null>(null);
  /** Aviso cuando una acción no puede completarse (por ejemplo, un autor de demo). */
  const [notice, setNotice] = useState<string | null>(null);
  const [account, setAccount] = useState<RemoteUser | null>(null);
  // Hasta que no sabemos si hay sesión no se puede decidir qué mostrar: si no,
  // el usuario ve la app un instante y luego lo expulsa al login (o al revés).
  const [sessionResolved, setSessionResolved] = useState(false);

  /* --------------------------- sincronización --------------------------- */
  // El estado de la sincronización se mostraba solo dentro de Ajustes, así que
  // un fallo al crear el espacio era invisible: la app decía "tu cuenta está
  // vacía" y no había forma de saber que en realidad había fallado.
  useEffect(() => subscribeSync(() => setSyncInfo(getSyncState())), []);

  /* ----------------------------- tema ----------------------------------- */
  useEffect(() => {
    document.body.setAttribute('data-theme', state.theme);
    document.documentElement.style.colorScheme = 'dark';
  }, [state.theme]);

  /* ----------------------------- sesión --------------------------------- */
  useEffect(() => {
    let alive = true;
    // Si se cerró sesión a propósito, no se restaura nada aunque haya un token
    // viejo suelto: eso era lo que hacía "volver a entrar solo".
    if (wasSignedOut()) clearLocalSession();
    void currentSession()
      .then((user) => {
        if (!alive) return;
        setAccount(user);
        // Con sesión, lo que se ve tiene que venir de la base de datos. Sin
        // esto la app arrancaba con el estado sembrado del navegador y la
        // base se quedaba vacía para siempre.
        setBackendSession(Boolean(user));
        if (user) {
          rememberAccount(user);
          void pullAll();
        } else {
          setBackendSession(false);
        }
      })
      .finally(() => {
        // Tanto si hay sesión como si no, ya se puede decidir qué mostrar.
        if (alive) setSessionResolved(true);
      });
    let cleanup: (() => void) | undefined;
    void onAuthChange((user) => {
      if (!alive) return;
      setAccount(user);
      rememberAccount(user);
      setBackendSession(Boolean(user));
      if (user) void pullAll();
    }).then((fn) => {
      if (alive) cleanup = fn;
      else fn();
    });
    return () => {
      alive = false;
      cleanup?.();
    };
  }, []);

  /* -------------------------- responsive -------------------------------- */
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  /*
   * ------------------- splash solo la primera vez -----------------------
   *
   * El splash es un temporizador: 1,4 s la primera vez, cero después. Pero no
   * puede correr por su cuenta. Antes daba igual si la sesión seguía
   * resolviéndose, así que en una conexión lenta desaparecía y dejaba la
   * pantalla de carga vacía (o la de acceso), y en una rápida se quedaba 1,4 s
   * de más mirando un logo. Ahora el temporizador **no arranca** hasta que se
   * sabe si hay sesión, y se termina en cuanto pasan los dos.
   */
  const [splashMinElapsed, setSplashMinElapsed] = useState(false);
  const splashSeen = useMemo(() => Boolean(safeGetItem('app-seen-splash')), []);

  useEffect(() => {
    if (splashSeen) {
      setSplashMinElapsed(true);
      return;
    }
    if (!sessionResolved) return;
    const t = window.setTimeout(() => {
      setSplashMinElapsed(true);
      try {
        localStorage.setItem('app-seen-splash', '1');
      } catch {
        /* almacenamiento bloqueado: el splash saldrá de nuevo, no es crítico */
      }
    }, 1400);
    return () => clearTimeout(t);
  }, [sessionResolved, splashSeen]);

  // `booting` = todavía no se puede enseñar la app. Es la conjunción de las dos
  // esperas (sesión resuelta y splash mínimo cumplido), no una carrera.
  useEffect(() => {
    setBooting(!(sessionResolved && splashMinElapsed));
  }, [sessionResolved, splashMinElapsed]);

  /* ------------------------ redimensionar sidebar ----------------------- */
  const startResize = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      setDragging(true);
      const startX = e.clientX;
      const startWidth = sidebarWidth;
      const onMove = (ev: PointerEvent) => {
        const next = Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, startWidth + ev.clientX - startX));
        setSidebarWidth(next);
      };
      const onUp = () => {
        setDragging(false);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        setSidebarWidth((w) => {
          try {
            localStorage.setItem(SIDEBAR_KEY, String(w));
          } catch {
            /* ignorado */
          }
          return w;
        });
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [sidebarWidth],
  );

  /* ------------------------------ router -------------------------------- */
  const activeServer = state.servers.find((s) => s.id === state.activeServerId) ?? state.servers[0];

  const resolvedChannel = useMemo(() => {
    if (route.name !== 'channel') return null;
    const server = state.servers.find((s) => s.id === route.serverId);
    if (!server) return null;
    const channel =
      server.channels.find((c) => c.id === route.channelId) ??
      server.channels.find((c) => c.type === 'text') ??
      server.channels[0];
    return channel ? { server, channel } : null;
  }, [route, state.servers]);

  const resolvedDm = useMemo(() => {
    if (route.name !== 'dm') return null;
    const dm = state.dms.find((d) => d.id === route.conversationId);
    const user = dm ? state.users[dm.userId] : undefined;
    return dm && user ? { dm, user } : null;
  }, [route, state.dms, state.users]);

  /**
   * Mensajes en vivo.
   *
   * Antes no había ninguna suscripción: lo que escribía otra persona no
   * aparecía hasta recargar. Se abren los canales de todos los servidores
   * conocidos, porque la barra lateral puede mostrar avisos de cualquiera de
   * ellos, no solo del que está abierto.
   */
  useEffect(() => {
    if (!account) {
      stopLiveMessages();
      stopFriendsSync();
      return;
    }
    // Los canales de texto y también los mensajes directos abiertos: si no, la
    // conversación con un amigo no recibía lo que el otro escribía hasta
    // recargar.
    const ids = [
      ...state.servers.flatMap((server) =>
        server.channels.filter((c) => c.type === 'text').map((c) => c.id),
      ),
      ...state.dms.map((dm) => dm.id),
    ];
    void startLiveMessages(ids);

    // Amigos: se leen al entrar y se escuchan los cambios (una solicitud que
    // llega aparece sin recargar).
    void refreshFriends();
    void startFriendsSync();
  }, [account, state.servers, state.dms]);

  /**
   * Tu rol en el espacio abierto.
   *
   * Se pregunta a la base (`nx_role`), no se deduce del cliente. Es lo que
   * decide si enseñar los botones de administrar: si alguien falsea esto en el
   * navegador, las políticas de la base lo paran igual.
   */
  useEffect(() => {
    const spaceId = activeServer?.isRemote ? activeServer.id : null;
    const userId = getRemoteUserId();
    if (!spaceId || !userId) {
      setMyRole(null);
      // Un espacio local no tiene membresía que resolver: no hay nada que avisar.
      setRoleResolved(!spaceId);
      return;
    }
    let alive = true;
    setRoleResolved(false);
    void fetchMyRole(spaceId, userId).then((role) => {
      if (!alive) return;
      setMyRole(role);
      setRoleResolved(true);
      // Se cachea para que el store no deje crear canales sin permiso.
      setMyRoleForSpace(spaceId, role);
    });
    return () => {
      alive = false;
    };
  }, [activeServer?.id, activeServer?.isRemote, rolesOpen, state.servers]);

  /**
   * Presencia real.
   *
   * Antes el «en línea» venía de un estado fijo: decía que estabas conectado
   * aunque no hubiera cuenta. Ahora te anuncias en el canal de presencia y los
   * demás te ven solo mientras la pestaña viva. Sin sesión no se anuncia nada.
   */
  useEffect(() => {
    if (!account) {
      void stopPresence();
      return;
    }
    let stop: (() => void) | undefined;
    let alive = true;

    void startPresence(account.id, account.displayName).then((fn) => {
      if (!alive) {
        fn();
        return;
      }
      stop = fn;
      // Si ya estabas en otra pestaña al entrar, arranca en ausente.
      void setPresenceStatus(document.visibilityState === 'visible' ? 'online' : 'idle');
    });

    // La pestaña oculta no es «desconectado»: sigues ahí, solo en ausente.
    const onVisibility = () => {
      void setPresenceStatus(document.visibilityState === 'visible' ? 'online' : 'idle');
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVisibility);
      stop?.();
    };
  }, [account]);

  // Qué canal está delante: si llega un mensaje ahí, no suena el aviso.
  useEffect(() => {
    setVisibleConversation(resolvedChannel?.channel.id ?? resolvedDm?.dm.id ?? null);
    return () => setVisibleConversation(null);
  }, [resolvedChannel, resolvedDm]);

  // Sincroniza el servidor activo cuando la URL apunta a otro.
  useEffect(() => {
    if (resolvedChannel && resolvedChannel.server.id !== state.activeServerId) {
      actions.setActiveServer(resolvedChannel.server.id);
    }
  }, [resolvedChannel, state.activeServerId]);

  const unreadMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const dm of state.dms) map[dm.id] = unreadCount(state, dm.id);
    return map;
  }, [state]);

  /* ----------------------------- atajos --------------------------------- */
  const hotkeys = useMemo(
    () => ({
      'mod+k': (e: KeyboardEvent) => {
        e.preventDefault();
        document.getElementById('dm-search')?.focus();
      },
      escape: () => {
        setMembersOpen(false);
        setSettingsOpen(false);
      },
      'mod+,': (e: KeyboardEvent) => {
        e.preventDefault();
        setSettingsOpen(true);
      },
    }),
    [],
  );
  useHotkeys(hotkeys);

  // El menú contextual de RYVAK no conoce el estado de la app: avisa por un
  // evento y aquí se abre Ajustes, igual que con Ctrl+,.
  useEffect(() => {
    const openSettings = () => setSettingsOpen(true);
    window.addEventListener('ryvak:open-settings', openSettings);
    return () => window.removeEventListener('ryvak:open-settings', openSettings);
  }, []);

  /**
   * Acciones del clic derecho de un servidor.
   *
   * «Crear invitación» y «Ajustes del servidor» abren el panel del espacio
   * (antes el engranaje abría los ajustes personales, que no hablan del
   * servidor). «Salir» borra tu fila de miembro y, si de verdad salió, quita el
   * espacio de la lista en vez de dejarlo ahí como si nada.
   */
  useEffect(() => {
    const onServerSettings = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      const server = getState().servers.find((s) => s.id === id);
      if (!server) return;
      setServerMenuTab('resumen');
      setServerMenuId(id);
      navigate({ name: 'channel', serverId: id, channelId: server.channels[0]?.id ?? '' });
    };
    const onInvite = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      const server = getState().servers.find((s) => s.id === id);
      if (!server) return;
      setServerMenuTab('invitaciones');
      setServerMenuId(id);
      navigate({ name: 'channel', serverId: id, channelId: server.channels[0]?.id ?? '' });
    };
    const onLeave = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      const server = getState().servers.find((s) => s.id === id);
      if (!server) return;
      if (!server.isRemote) {
        actions.removeServer(id);
        navigate({ name: 'home' });
        return;
      }
      void leaveSpace(id).then((result) => {
        if (!result.ok) {
          setLeaveError(result.error);
          return;
        }
        actions.removeServer(id);
        navigate({ name: 'home' });
      });
    };
    window.addEventListener('ryvak:server-settings', onServerSettings);
    window.addEventListener('ryvak:invite-server', onInvite);
    window.addEventListener('ryvak:leave-server', onLeave);
    return () => {
      window.removeEventListener('ryvak:server-settings', onServerSettings);
      window.removeEventListener('ryvak:invite-server', onInvite);
      window.removeEventListener('ryvak:leave-server', onLeave);
    };
  }, []);

  /* ---------------------------- navegación ------------------------------ */
  const goHome = () => {
    navigate({ name: 'home' });
    setMobileSidebarOpen(false);
  };
  const goServer = (serverId: string) => {
    const server = state.servers.find((s) => s.id === serverId);
    const first = server?.channels.find((c) => c.type === 'text') ?? server?.channels[0];
    // Un servidor recién creado aún no tiene canales: se navega a su espacio y
    // el canal aparece en cuanto la base confirma.
    if (first) navigate({ name: 'channel', serverId, channelId: first.id });
    else navigate({ name: 'home' });
    setMobileSidebarOpen(false);
  };
  const goChannel = (channelId: string) => {
    if (!resolvedChannel) return;
    navigate({ name: 'channel', serverId: resolvedChannel.server.id, channelId });
    setMobileSidebarOpen(false);
  };
  /** Abre el reproductor y le da al play: pulsar el icono de música es pedir música. */
  const openMusic = () => {
    setMusicVisible(true);
    void player.play();
  };

  const goDm = (conversationId: string) => {
    navigate({ name: 'dm', conversationId });
    setMobileSidebarOpen(false);
    // Los mensajes de un DM no vienen con los del espacio: se piden al abrir.
    if (conversationId.startsWith('dm:')) {
      void loadConversationMessages(conversationId);
    }
  };

  const isSection = route.name === 'section';
  const inHome =
    route.name === 'home' || route.name === 'dm' || route.name === 'notFound' || isSection;
  // En móvil: o se ve la lista o se ve el contenido, nunca los dos apilados.
  const showHomeSidebar = inHome && !isSection && (!isMobile || mobileSidebarOpen);
  const showChannelSidebar = !inHome && (!isMobile || mobileSidebarOpen);

  const mainContent = () => {
    if (route.name === 'dm' && resolvedDm) {
      return (
        <DmView
          conversationId={resolvedDm.dm.id}
          user={resolvedDm.user}
          users={state.users}
          messages={state.messages[resolvedDm.dm.id] ?? []}
          musicVisible={musicVisible}
          onToggleMusic={openMusic}
          onBack={goHome}
        />
      );
    }

    // Sin servidores no hay nada que enseñar. Antes este hueco lo llenaba el
    // estado sembrado con servidores y amigos inventados; ahora se dice la
    // verdad y se ofrece crear el primero.
    if (state.servers.length === 0 && !isSection && route.name !== 'notFound') {
      return (
        <div className="flex-1 flex flex-col items-center justify-center text-center px-6">
          <div className="w-14 h-14 rounded-2xl bg-[#7C3AED]/15 border border-[#7C3AED]/30 flex items-center justify-center mb-4">
            <span className="text-xl font-bold text-[#9D6BFF]">+</span>
          </div>
          <h2 className="text-xl font-bold text-(--app-text) mb-2">Tu cuenta está vacía</h2>
          <p className="text-sm text-(--app-text)/65 max-w-sm leading-relaxed mb-5">
            Crea tu primer servidor y tendrás canales de texto y de voz listos para usar. Se guarda
            en tu cuenta, no en este navegador.
          </p>
          <button
            type="button"
            onClick={() => {
              const id = actions.createServer('Mi servidor');
              if (id) goServer(id);
            }}
            className="px-5 py-2.5 rounded-xl bg-[#7C3AED] text-white text-sm font-bold hover:bg-[#6B2ED6] transition-colors"
          >
            Crear mi servidor
          </button>
          {syncInfo.state === 'error' && (
            <p
              role="alert"
              className="mt-4 max-w-sm text-xs text-[#F5B324] bg-[#F5B324]/10 border border-[#F5B324]/30 rounded-lg px-3 py-2 leading-relaxed"
            >
              {syncInfo.detail ?? 'No se pudo guardar en la nube.'}
            </p>
          )}
          {syncInfo.state === 'syncing' && (
            <p className="mt-4 text-[11px] text-(--app-text)/50">Preparando tu espacio…</p>
          )}
          <p className="mt-4 text-[11px] text-(--app-text)/40">
            También puedes usar el botón <strong>+</strong> de la barra de la izquierda.
          </p>
        </div>
      );
    }

    if (route.name === 'channel' && resolvedChannel) {
      return (
        <ChannelView
          serverId={resolvedChannel.server.id}
          channel={resolvedChannel.channel}
          users={state.users}
          messages={state.messages[resolvedChannel.channel.id] ?? []}
          musicVisible={musicVisible}
          onToggleMusic={openMusic}
          onBack={goHome}
          onToggleMembers={() => setMembersOpen((v) => !v)}
          membersOpen={membersOpen}
          myRole={myRole}
          roleResolved={roleResolved && resolvedChannel.server.isRemote === true}
          onOpenChannel={(channelId) =>
            navigate({
              name: 'channel',
              serverId: resolvedChannel.server.id,
              channelId,
            })
          }
        />
      );
    }

    if (section === 'lfg') {
      return (
        <LfgView
          me={{ name: state.profile.name, handle: state.profile.handle, accent: '#7C3AED' }}
          onContactAuthor={(authorId, authorName) => {
            /*
             * Los anuncios de ejemplo (los que siembra la demo) tienen ids como
             * «david» o «sara»: no son cuentas. Abrir un chat con ellos sería un
             * callejón sin salida, así que se dice en vez de fingirlo.
             */
            const isAccount = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
              authorId,
            );
            if (!isAccount) {
              setNotice(
                `«${authorName}» es un anuncio de ejemplo de la demo: no hay una cuenta detrás a la que escribir.`,
              );
              return;
            }
            const dmId = actions.openDmWith({
              id: authorId,
              name: authorName,
              handle: '',
              image: null,
              accent: '#7C3AED',
            });
            goDm(dmId);
          }}
        />
      );
    }

    if (section === 'tournaments') {
      return <TournamentsView />;
    }

    if (section === 'profile') {
      return <GamerProfileView name={state.profile.name} />;
    }

    if (section === 'safety') {
      return <SafetyView />;
    }

    if (section === 'perf') {
      return <PerformanceView />;
    }

    if (route.name === 'notFound') {
      return (
        <div className="flex-1 flex flex-col items-center justify-center text-center px-6">
          <h2 className="text-xl font-bold text-(--app-text) mb-2">No encontramos esa página</h2>
          <p className="text-sm text-(--app-text)/70 mb-4">
            La ruta <code className="px-1 rounded bg-(--app-bg-3)">{route.path}</code> no existe.
          </p>
          <button
            type="button"
            onClick={goHome}
            className="px-4 py-2 rounded-lg bg-[#7C3AED] text-white text-sm font-medium hover:bg-[#6B2ED6]"
          >
            Volver al inicio
          </button>
        </div>
      );
    }

    return (
      <HomePage
        servers={state.servers}
        users={state.users}
        dms={state.dms}
        messages={state.messages}
        unread={unreadMap}
        profileName={state.profile.name}
        profileAvatar={state.profile.avatar}
        musicVisible={musicVisible}
        onToggleMusic={openMusic}
        onOpenDm={goDm}
        onOpenChannel={(serverId, channelId) => navigate({ name: 'channel', serverId, channelId })}
      />
    );
  };

  /* --------------------------- pantalla de acceso ------------------------ */
  // Sin sesión NO se entra. Antes había un botón "Volver" que llevaba a la app
  // en modo local: eso convertía el login en decorativo, cualquiera pasaba sin
  // cuenta. Ahora la única salida de esta pantalla es autenticarse.
  //
  // Mientras la sesión se resuelve se muestra la pantalla de carga, nunca la
  // app: si se pintara antes de saber si hay sesión, el contenido aparecería
  // un instante y luego saltaría al login (o al revés, delatando el estado).
  const needsAuth = sessionResolved && !account;

  /**
   * Sin sesión, la URL tiene que decir `#/auth`.
   *
   * Antes se pintaba el login con la barra en `#/`: parecía que la app te
   * llevaba al inicio sin dejar entrar, y al recargar se perdía la intención.
   * Va en un efecto y no en el render porque navegar es un efecto secundario.
   *
   * Excepción: `#/join/<código>`. Ahí la persona tiene que poder crear cuenta
   * sin perder la invitación, así que no se la manda a `#/auth`.
   *
   * Tiene que ir **antes** de cualquier `return` temprano: un hook detrás de un
   * return condicional rompe el orden de hooks de React.
   */
  useEffect(() => {
    if (!sessionResolved || account) return;
    if (route.name === 'auth' || route.name === 'join') return;
    navigate({ name: 'auth' });
  }, [sessionResolved, account, route.name]);

  /**
   * Una invitación funciona **sin sesión**.
   *
   * Si alguien recibe el enlace y no tiene cuenta, tiene que poder crearla y
   * volver: por eso esta ruta se pinta antes del gate de autenticación, y el
   * hash se conserva mientras se registra. Antes, el gate mandaba a `#/auth` y
   * la invitación se perdía.
   */
  if (route.name === 'join' && sessionResolved) {
    if (!account) {
      // No hace falta recargar: `onAuthChange` (más arriba) ya pone la cuenta
      // cuando Supabase confirma el registro. Este render se vuelve a hacer y
      // cae en el `JoinScreen` de abajo, que canjea la invitación.
      return <AuthPage onAuthenticated={() => undefined} />;
    }
    return (
      <JoinScreen
        code={route.code}
        onJoined={() => {
          navigate({ name: 'home' });
        }}
      />
    );
  }

  if (!sessionResolved || needsAuth || route.name === 'auth') {
    // Con sesión abierta, `#/auth` no tiene sentido: se manda al inicio.
    if (sessionResolved && account && route.name === 'auth') {
      navigate({ name: 'home' });
    }
    return (
      <>
        {sessionResolved && !account && (
          <AuthPage
            onAuthenticated={(user) => {
              setAccount(user);
              navigate({ name: 'home' });
            }}
          />
        )}
        {!sessionResolved && <LoadingScreen />}
      </>
    );
  }

  return (
    /*
     * `--safe-top` se calcula una vez aquí y la usan la barra lateral de
     * canales y las cabeceras. En iOS, al añadir la web a la pantalla de
     * inicio (`apple-mobile-web-app-status-bar-style: black-translucent`), el
     * contenido empieza en la fila 0 de la pantalla, debajo del reloj y la
     * isla. Antes no había ninguna reserva y la cabecera «Inicio» —y el título
     * del canal— salían tapados.
     */
    <div
      className="size-full flex flex-col bg-(--app-bg-1) font-['Inter',sans-serif] overflow-hidden text-(--app-text)"
      style={{ '--safe-top': 'env(safe-area-inset-top, 0px)' } as CSSProperties}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-[100] focus:top-2 focus:left-2 focus:px-3 focus:py-2 focus:bg-[#7C3AED] focus:text-white focus:rounded-md"
      >
        Saltar al contenido
      </a>

      <div className="flex-1 flex overflow-hidden relative">
        {/* Barra de servidores.
            En móvil se queda siempre visible: es la forma de cambiar de
            servidor. Antes se ocultaba al abrir la lista y no había manera de
            ver ni tocar la columna de servidores. */}
        <ServerSidebar
          servers={state.servers}
          activeServerId={activeServer?.id ?? ''}
          activeView={inHome && !isSection ? 'home' : isSection ? 'home' : 'server'}
          onHomeClick={goHome}
          onServerClick={goServer}
          activeSection={section}
          onSelectSection={(s) => navigate({ name: 'section', section: s })}
          lfgCount={social.posts.filter((p) => p.status === 'open').length}
          unreadTotal={Object.values(unreadMap).reduce((a, b) => a + b, 0)}
        />

        {/* Barra lateral secundaria */}
        {showHomeSidebar && (
          <div
            className={isMobile ? 'flex-1 min-w-0 h-full' : 'flex-shrink-0 h-full'}
            style={isMobile ? undefined : { width: sidebarWidth }}
          >
            <HomeSidebar
              dms={state.dms}
              users={state.users}
              messages={state.messages}
              unread={unreadMap}
              selected={resolvedDm?.dm.id ?? null}
              onSelect={goDm}
              onBack={goHome}
              friends={state.friends}
              friendRequests={state.friendRequests}
              friendOutgoing={state.friendOutgoing}
              onOpenFriend={(friend) => goDm(actions.openDmWith(friend))}
            />
          </div>
        )}

        {showChannelSidebar && activeServer && (
          <div
            className={isMobile ? 'flex-1 min-w-0 h-full flex' : 'flex-shrink-0 h-full flex'}
            style={isMobile ? undefined : { width: sidebarWidth }}
          >
            <ChannelSidebar
              server={activeServer}
              myRole={myRole}
              onOpenMembers={() => setRolesOpen(true)}
              activeChannelId={resolvedChannel?.channel.id}
              onSelectChannel={goChannel}
              onOpenSettings={() => setSettingsOpen(true)}
              onBack={goHome}
              profileName={state.profile.name}
            />
            {!isMobile && (
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Redimensionar barra lateral"
                aria-valuenow={sidebarWidth}
                aria-valuemin={SIDEBAR_MIN}
                aria-valuemax={SIDEBAR_MAX}
                tabIndex={0}
                onPointerDown={startResize}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowLeft') setSidebarWidth((w) => Math.max(SIDEBAR_MIN, w - 16));
                  if (e.key === 'ArrowRight') setSidebarWidth((w) => Math.min(SIDEBAR_MAX, w + 16));
                }}
                className={`w-1.5 h-full cursor-col-resize flex-shrink-0 group/rz focus-visible:outline-none focus-visible:bg-[#7C3AED]/40 ${
                  dragging ? 'bg-[#7C3AED]/60' : ''
                }`}
                style={{ touchAction: 'none' }}
              >
                <div className="w-[3px] h-full mx-auto bg-transparent group-hover/rz:bg-[#7C3AED]/60 transition-colors" />
              </div>
            )}
          </div>
        )}

        {/* Contenido principal */}
        {/* En móvil, con la lista abierta, el contenido no se pinta: la lista
            ocupa su sitio en vez de empujarlo a una columna de 200 px. Antes
            convivían los tres paneles a la vez y el chat quedaba ilegible. */}
        <main
          id="main-content"
          className={`flex-1 min-w-0 flex ${isMobile && mobileSidebarOpen ? 'hidden' : ''}`}
        >
          {mainContent()}
        </main>

        {/* Miembros */}
        {route.name === 'channel' && (
          <div
            className={`${
              membersOpen ? 'translate-x-0' : 'translate-x-full'
            } lg:translate-x-0 transition-transform duration-300 absolute lg:relative z-20 h-full right-0 flex-shrink-0`}
          >
            {isMobile && membersOpen && (
              <IconButton
                label="Cerrar lista de miembros"
                className="absolute top-2 -left-11 bg-(--app-bg-2)"
                onClick={() => setMembersOpen(false)}
              >
                <X className="w-5 h-5" aria-hidden />
              </IconButton>
            )}
            <MembersList
              users={state.users}
              onClose={isMobile ? () => setMembersOpen(false) : undefined}
            />
          </div>
        )}

        {/* Panel de usuario (escritorio) */}
        {/* El rail mide 56 en móvil y 72 en escritorio: el panel tiene que
            empezar justo donde acaba, no en una cifra fija. */}
        <UserPanel
          onOpenSettings={() => setSettingsOpen(true)}
          width={(isMobile ? 56 : 72) + sidebarWidth}
        />
      </div>

      {/* Barra de acciones móvil */}
      {isMobile && (
        <nav
          aria-label="Navegación rápida"
          className="h-12 flex items-center gap-1 px-1.5 bg-(--app-bg-2) border-t border-white/10 md:hidden"
        >
          <IconButton
            label={mobileSidebarOpen ? 'Cerrar lista' : 'Abrir lista'}
            active={mobileSidebarOpen}
            onClick={() => setMobileSidebarOpen((v) => !v)}
          >
            <Menu className="w-5 h-5" aria-hidden />
          </IconButton>
          <span className="flex-1 min-w-0 text-center text-[11px] text-(--app-text)/60 truncate">
            {resolvedDm?.user.name ??
              (resolvedChannel
                ? `#${resolvedChannel.channel.name}`
                : ({
                    lfg: 'Buscar grupo',
                    tournaments: 'Torneos',
                    profile: 'Perfil',
                    safety: 'Seguridad',
                    perf: 'Rendimiento',
                  }[section ?? 'lfg'] ?? 'Inicio'))}
          </span>
          <div className="flex items-center gap-0.5 flex-shrink-0">
            {route.name === 'channel' && (
              <IconButton
                label="Lista de miembros"
                active={membersOpen}
                onClick={() => setMembersOpen((v) => !v)}
              >
                <Users className="w-5 h-5" aria-hidden />
              </IconButton>
            )}
            <IconButton
              label="Buscar"
              onClick={() => document.getElementById('dm-search')?.focus()}
            >
              <Search className="w-5 h-5" aria-hidden />
            </IconButton>
            <IconButton label="Configuración" onClick={() => setSettingsOpen(true)}>
              <SettingsIcon className="w-5 h-5" aria-hidden />
            </IconButton>
          </div>
        </nav>
      )}

      {musicVisible && <MusicPlayer onClose={() => setMusicVisible(false)} />}

      {rolesOpen && activeServer?.isRemote && (
        <MembersPanel
          spaceId={activeServer.id}
          spaceName={activeServer.name}
          myRole={myRole}
          onClose={() => setRolesOpen(false)}
        />
      )}

      {/* Panel del espacio abierto desde el engranaje o el clic derecho. */}
      {serverMenuId &&
        (() => {
          const server = state.servers.find((srv) => srv.id === serverMenuId);
          if (!server) return null;
          return (
            <ServerSettings
              open
              onClose={() => setServerMenuId(null)}
              server={server}
              myRole={myRole}
              initialTab={serverMenuTab}
              onOpenMembers={() => setRolesOpen(true)}
            />
          );
        })()}

      {notice && (
        <Modal open onClose={() => setNotice(null)} title="Un momento">
          <p className="text-sm text-(--app-text)/75 leading-relaxed">{notice}</p>
          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="px-4 py-2 rounded-lg bg-[#7C3AED] text-white text-sm font-semibold hover:bg-[#6B2ED6]"
            >
              Entendido
            </button>
          </div>
        </Modal>
      )}

      {leaveError && (
        <Modal open onClose={() => setLeaveError(null)} title="No se pudo salir">
          <p className="text-sm text-(--app-text)/75 leading-relaxed">{leaveError}</p>
        </Modal>
      )}

      <SettingsOverlay
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        account={account}
        onSignedOut={() => setAccount(null)}
        onOpenAuth={() => {
          setSettingsOpen(false);
          setAuthOpen(true);
        }}
      />
      {authOpen && (
        <AuthDialog onClose={() => setAuthOpen(false)} onAuthenticated={(u) => setAccount(u)} />
      )}
      {/* Solo si de verdad hay algo que esperar: si el splash ya se vio y la
          sesión está resuelta, `booting` es `false` y no se monta nada. */}
      {booting && <LoadingScreen />}
      {/* Último en el árbol: se pinta encima de todo y recoge el clic derecho
          que ningún componente haya atendido. */}
      <AppMenuHost />
    </div>
  );
}
