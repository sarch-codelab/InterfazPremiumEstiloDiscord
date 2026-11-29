import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BellRing,
  ChevronDown,
  Hash,
  Link2,
  Pencil,
  Plus,
  Settings,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Channel, Server } from '../types';
import { actions } from '../store/store';
import { AvatarDecoration } from './AvatarDecoration';
import { ContextMenu, useContextMenu, type ContextMenuItem } from './ContextMenu';
import { Modal } from './ui/Modal';
import { ServerSettings } from './ServerSettings';
import { IconButton } from './ui/IconButton';
import { ROLE_LABEL, type SpaceRole } from '../lib/roles';
import userRowBg from '../../../img/user-row-bg.jpg';
import { VoicePanel } from './voice/VoicePanel';
import { createInvite, updateSpaceDescription } from '../lib/backend';
import { getAccount } from '../lib/sync';
import { OWN_USER_ID } from '../store/seed';

interface ChannelSidebarProps {
  server: Server;
  activeChannelId?: string;
  onSelectChannel: (channelId: string) => void;
  onOpenSettings: () => void;
  onBack: () => void;
  /** Contador de no leídos por canal (opcional). */
  unreadByChannel?: Record<string, number>;
  /** Nombre del perfil real. Antes estaba escrito "JohnDoe" a mano. */
  profileName?: string;
  /** Tu rol en este espacio, resuelto contra la base. */
  myRole?: SpaceRole | null;
  /** Abre la gestión de miembros y roles. */
  onOpenMembers?: () => void;
}

export function ChannelSidebar({
  server,
  activeChannelId,
  onSelectChannel,
  onOpenSettings,
  onBack,
  unreadByChannel = {},
  profileName = '',
  myRole = null,
  onOpenMembers,
}: ChannelSidebarProps) {
  /** Plegado por categoría, indexado por el nombre de la categoría. */
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [mutedChannels, setMutedChannels] = useState<Record<string, boolean>>({});
  /** Código recién creado, para enseñarlo y poder copiarlo otra vez. */
  const [describeOpen, setDescribeOpen] = useState(false);
  const [describeValue, setDescribeValue] = useState('');
  const [describeError, setDescribeError] = useState<string | null>(null);
  const [inviteResult, setInviteResult] = useState<
    { ok: true; code: string; url: string } | { ok: false; error: string } | null
  >(null);
  /**
   * Ajustes DEL SERVIDOR: el engranaje de la cabecera abría antes el panel del
   * perfil personal («Mi Cuenta»), que no dice nada del espacio. Se abre en su
   * propia ventana y se reinicia al cambiar de espacio.
   */
  const [serverSettingsOpen, setServerSettingsOpen] = useState(false);

  useEffect(() => {
    setServerSettingsOpen(false);
  }, [server.id]);

  /**
   * Crea una invitación y copia el enlace.
   *
   * Antes esto copiaba `#/c/<space>/<channel>`, que es el id del servidor: no
   * daba de alta a nadie y cualquiera que lo tuviera entraba sin permiso.
   * Ahora es un código aparte, revocable y caducable.
   */
  const createAndCopyInvite = async (target: Server) => {
    const account = getAccount();
    const result = await createInvite({
      spaceId: target.id,
      createdBy: account?.id ?? OWN_USER_ID,
      maxUses: 10,
      expiresInHours: 24 * 7,
    });
    if (!result.ok) {
      setInviteResult({ ok: false, error: result.error });
      return;
    }
    const url = `${window.location.origin}${window.location.pathname}#/join/${result.data.code}`;
    setInviteResult({ ok: true, code: result.data.code, url });
    void navigator.clipboard?.writeText(url).catch(() => {
      /* sin portapapeles (http, permisos): el enlace se muestra para copiarlo a mano */
    });
  };
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  /** Aviso del diálogo de borrar: qué dijo el servidor cuando dijo que no. */
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [renameTarget, setRenameTarget] = useState<Channel | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Channel | null>(null);
  const [activeVoiceId, setActiveVoiceId] = useState<string | null>(null);
  /** Canal de voz con sesión de audio abierta (panel flotante). */
  const [voiceSession, setVoiceSession] = useState<Channel | null>(null);

  const menu = useContextMenu<Channel>();

  const voiceChannels = server.channels.filter((c) => c.type === 'voice');
  const activeVoiceChannel = voiceChannels.find((c) => c.id === activeVoiceId) ?? null;

  /**
   * Canales agrupados por categoría, en el orden en que aparecen.
   *
   * Los canales sin categoría van al final bajo "Sin categoría", que es lo que
   * hace Discord. Se calcula en el render (son pocos canales) para no guardar
   * estado derivado que se pueda quedar desfasado al crear o renombrar.
   */
  const groups = (() => {
    const order: string[] = [];
    const byCategory = new Map<string, typeof server.channels>();
    for (const channel of server.channels) {
      const label = channel.category?.trim() || 'Sin categoría';
      if (!byCategory.has(label)) {
        byCategory.set(label, []);
        order.push(label);
      }
      byCategory.get(label)!.push(channel);
    }
    // "Sin categoría" siempre al final, aunque se haya visto antes.
    const sorted = order.sort(
      (a, b) => Number(a === 'Sin categoría') - Number(b === 'Sin categoría'),
    );
    return sorted.map((label) => ({
      key: label,
      label,
      channels: byCategory.get(label)!,
    }));
  })();

  const toggleGroup = (key: string) =>
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));

  const buildMenu = (channel: Channel): ContextMenuItem[] => [
    {
      id: 'read',
      label: 'Marcar como leído',
      icon: BellRing,
      onClick: () => setMutedChannels((m) => ({ ...m, [channel.id]: true })),
    },
    {
      id: 'describe',
      label: 'Descripción del servidor',
      icon: Pencil,
      // `nx_spaces_write` exige gestionar el espacio: a un miembro el
      // formulario le fallaría siempre, así que no se le ofrece.
      disabled: server.isRemote && !canManageChannels,
      onClick: () => {
        setDescribeOpen(true);
        setDescribeValue(server.description ?? '');
      },
    },
    {
      id: 'invite',
      label: 'Crear invitación',
      icon: Link2,
      onClick: () => {
        void createAndCopyInvite(server);
      },
    },
    { id: 'sep1', label: '', separator: true },
    {
      id: 'edit',
      label: 'Editar canal',
      icon: Pencil,
      // Oculto sin permiso: el servidor lo rechazaría igual, pero un botón que
      // siempre falla no debería estar ahí.
      disabled: !canCreateHere,
      onClick: () => {
        setRenameTarget(channel);
        setRenameValue(channel.name);
      },
    },
    {
      id: 'mute',
      label: channel.type === 'voice' ? 'Silenciar canal' : 'Silenciar notificaciones',
      icon: VolumeX,
      onClick: () => setMutedChannels((m) => ({ ...m, [channel.id]: !m[channel.id] })),
    },
    { id: 'sep2', label: '', separator: true },
    {
      id: 'delete',
      label: 'Eliminar canal',
      icon: Trash2,
      danger: true,
      disabled: !canCreateHere || server.channels.length <= 1,
      onClick: () => {
        setDeleteError(null);
        setDeleteTarget(channel);
      },
    },
  ];

  /**
   * Quién puede tocar los canales.
   *
   * `canManageChannels` oculta los botones a los miembros, pero **no es la
   * seguridad**: quien llame a la API a mano se topa con
   * `nx_channels_write`, que comprueba lo mismo en el servidor. Se comprobó
   * de verdad: un no-miembro borrando canales afecta a 0 filas.
   */
  const canManageChannels = myRole === 'owner' || myRole === 'admin';

  /**
   * En modo local no hay roles ni servidor que valide: si el espacio no vive en
   * la base, sus canales son tuyos. Antes esto dejaba el «+» invisible en la
   * demo, que parecía un fallo.
   */
  const canCreateHere = canManageChannels || !server.isRemote;

  const submitCreate = () => {
    const id = actions.createChannel(server.id, newName);
    if (id) {
      onSelectChannel(id);
      setCreateOpen(false);
      setNewName('');
    } else {
      // Sin permiso, `createChannel` devuelve null: se avisa en vez de cerrar
      // el diálogo como si hubiera funcionado.
      setCreateError('No tienes permiso para crear canales en este espacio.');
    }
  };

  const submitRename = () => {
    if (!canManageChannels) {
      setRenameTarget(null);
      return;
    }
    if (renameTarget && renameValue.trim()) {
      // Si la base lo rechaza, el store deshace el cambio; aquí se avisa.
      if (!actions.renameChannel(server.id, renameTarget.id, renameValue)) {
        setCreateError('No tienes permiso para renombrar canales en este espacio.');
      }
    }
    setRenameTarget(null);
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    if (!canManageChannels) {
      setDeleteTarget(null);
      return;
    }
    if (!actions.deleteChannel(server.id, deleteTarget.id)) {
      setDeleteError('No tienes permiso para eliminar canales en este espacio.');
      return;
    }
    if (activeChannelId === deleteTarget.id) {
      const fallback = server.channels.find((c) => c.id !== deleteTarget.id && c.type === 'text');
      if (fallback) onSelectChannel(fallback.id);
    }
    setDeleteError(null);
    setDeleteTarget(null);
  };

  return (
    <div className="w-full h-full bg-(--app-bg-2) flex flex-col border-r border-white/5">
      {/* Cabecera del servidor */}
      <div className="h-[calc(3rem+var(--safe-top,0px))] pt-[var(--safe-top,0px)] px-3 flex items-center justify-between border-b border-white/10 bg-(--app-bg-2)/90">
        {/*
          El nombre era un texto con un chevron que no desplegaba nada: parecía
          un menú y no lo era. Ahora abre la gestión de miembros y roles, que es
          lo que de verdad hace falta desde aquí.
        */}
        {/* El botón de volver va FUERA del botón del nombre: un <button> dentro
            de otro es HTML inválido y el navegador puede tragarse el clic. */}
        <div className="flex items-center gap-1 min-w-0">
          <IconButton label="Volver a Inicio" size="sm" onClick={onBack} className="md:hidden">
            <ArrowLeft className="w-5 h-5" aria-hidden />
          </IconButton>
          <button
            type="button"
            onClick={onOpenMembers}
            disabled={!server.isRemote || !onOpenMembers}
            aria-label={`Miembros y roles de ${server.name}`}
            className="flex items-center gap-2 min-w-0 rounded-md px-1.5 py-1 hover:bg-(--app-bg-3)/60 disabled:pointer-events-none transition-colors"
          >
            <h1 className="font-semibold text-(--app-text) truncate text-sm">{server.name}</h1>
            {myRole && (
              <span
                className={`text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded ${
                  myRole === 'owner'
                    ? 'bg-[#F5B324]/15 text-[#F5B324]'
                    : myRole === 'admin'
                      ? 'bg-[#9D6BFF]/15 text-[#9D6BFF]'
                      : 'bg-(--app-bg-3) text-(--app-text)/60'
                }`}
              >
                {ROLE_LABEL[myRole]}
              </span>
            )}
            <ChevronDown className="w-4 h-4 text-(--app-text)/60 flex-shrink-0" aria-hidden />
          </button>
        </div>
        <IconButton
          label="Ajustes del servidor"
          size="sm"
          onClick={() => setServerSettingsOpen(true)}
        >
          <Settings className="w-4 h-4" aria-hidden />
        </IconButton>
      </div>

      {/* Listas */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden px-2 py-3 md:pb-16 scrollbar-thin">
        {/*
          Categorías, como Discord. Antes eran dos bloques fijos (texto y voz)
          sin importar cómo estuviera organizado el espacio: con ocho canales
          la lista se volvía un muro y no había forma de agrupar nada. Cada
          categoría se pliega por separado y los canales sin categoría se
          quedan al final, sin cabecera.
        */}
        {groups.map((group) => (
          <ChannelGroup
            key={group.key}
            label={group.label}
            collapsed={collapsedGroups[group.key] ?? false}
            onToggle={() => toggleGroup(group.key)}
            onCreate={
              canCreateHere
                ? () => {
                    setCreateError(null);
                    setCreateOpen(true);
                  }
                : null
            }
            createLabel="Crear canal de texto"
          >
            {group.channels.map((channel) => (
              <ChannelButton
                key={channel.id}
                channel={channel}
                active={
                  channel.type === 'voice'
                    ? activeVoiceId === channel.id
                    : activeChannelId === channel.id
                }
                muted={mutedChannels[channel.id]}
                unread={unreadByChannel[channel.id] ?? 0}
                onClick={() => {
                  if (channel.type === 'voice') {
                    const next = activeVoiceId === channel.id ? null : channel.id;
                    setActiveVoiceId(next);
                    setVoiceSession(next ? channel : null);
                  } else {
                    onSelectChannel(channel.id);
                  }
                }}
                onContext={(e) => menu.open(e, channel)}
              />
            ))}
            {group.channels.length === 0 && (
              <p className="px-3 py-2 text-xs text-(--app-text)/50">Sin canales.</p>
            )}
          </ChannelGroup>
        ))}

        {activeVoiceChannel && (
          <div className="mt-2 rounded-lg border border-[#A3F51E]/30 bg-[#A3F51E]/10 p-2.5">
            <p className="text-xs font-semibold text-[#A3F51E] flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#A3F51E]" aria-hidden />
              En voz: {activeVoiceChannel.name}
            </p>
            <button
              type="button"
              onClick={() => {
                setVoiceSession(null);
                setActiveVoiceId(null);
              }}
              className="mt-1.5 text-xs text-[#A3F51E]/80 hover:text-[#A3F51E] underline"
            >
              Salir de la voz
            </button>
          </div>
        )}
      </div>

      {/* Sesión de voz real (flotante) */}
      {voiceSession && (
        <VoicePanel
          roomId={`voice:${voiceSession.id}`}
          roomName={voiceSession.name}
          displayName="Tú"
          onClose={() => {
            setVoiceSession(null);
            setActiveVoiceId(null);
          }}
        />
      )}

      {/* Panel de usuario mini (móvil) */}
      <div className="md:hidden relative flex items-center gap-2 px-3 py-2 border-t border-white/10">
        <img
          src={userRowBg}
          alt=""
          aria-hidden
          className="absolute inset-0 w-full h-full opacity-30 pointer-events-none"
        />
        <div className="relative">
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#7C3AED] to-[#A3F51E] flex items-center justify-center text-xs font-semibold text-white">
            {profileName
              ? profileName
                  .split(/\s+/)
                  .map((w) => w[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()
              : 'TÚ'}
          </div>
          <AvatarDecoration size={36} />
        </div>
        <span className="relative text-sm font-medium text-(--app-text) truncate">
          {profileName || 'Tu cuenta'}
        </span>
        <IconButton
          label="Abrir configuración"
          size="sm"
          className="relative ml-auto"
          onClick={onOpenSettings}
        >
          <Settings className="w-4 h-4" aria-hidden />
        </IconButton>
      </div>

      {/* Descripción del servidor: es lo que se lee en la tarjeta de
          invitación, así que es la única forma de explicar de qué va. */}
      {describeOpen && (
        <Modal open title="Descripción del servidor" onClose={() => setDescribeOpen(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setDescribeError(null);
              void updateSpaceDescription(server.id, describeValue).then((result) => {
                if (result.ok) {
                  setDescribeOpen(false);
                  actions.setServerDescription?.(server.id, describeValue.trim());
                } else {
                  setDescribeError(result.error);
                }
              });
            }}
            className="space-y-3"
          >
            <label className="block">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-(--app-text)/55 mb-1">
                Se lo que verá quien abra tu invitación
              </span>
              <textarea
                value={describeValue}
                onChange={(e) => setDescribeValue(e.target.value.slice(0, 300))}
                rows={4}
                maxLength={300}
                placeholder="Clan de fin de semana para ranked. Buen humor obligatorio."
                className="w-full px-3 py-2 rounded-lg bg-(--app-bg-1) border border-white/10 text-sm text-(--app-text) placeholder:text-(--app-text)/35 focus:outline-none focus:border-[#7C3AED]/60 resize-none"
              />
            </label>
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-(--app-text)/40 tabular-nums">
                {describeValue.length}/300
              </span>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6B2ED6] text-white text-sm font-semibold transition-colors"
              >
                Guardar
              </button>
            </div>
            {describeError && <p className="text-sm text-[#F04452]">{describeError}</p>}
          </form>
        </Modal>
      )}

      {/* Resultado de la invitación: el código y el enlace, por si el
          portapapeles está bloqueado (pasa en http y con permisos denegados). */}
      {inviteResult && (
        <Modal
          open
          title={inviteResult.ok ? 'Invitación lista' : 'No se pudo crear la invitación'}
          onClose={() => setInviteResult(null)}
        >
          {inviteResult.ok ? (
            <div className="space-y-3">
              <p className="text-sm text-(--app-text)/75">
                Comparte este enlace. Caduca en 7 días y sirve para 10 personas.
              </p>
              <code className="block px-3 py-2 rounded-lg bg-(--app-bg-1) border border-white/10 text-xs text-[#A3F51E] break-all">
                {inviteResult.url}
              </code>
              <button
                type="button"
                onClick={() => {
                  if (inviteResult.ok) {
                    void navigator.clipboard?.writeText(inviteResult.url).catch(() => undefined);
                  }
                }}
                className="w-full px-4 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6B2ED6] text-white text-sm font-semibold transition-colors"
              >
                Copiar enlace
              </button>
            </div>
          ) : (
            <p className="text-sm text-[#F04452]">{inviteResult.error}</p>
          )}
        </Modal>
      )}

      <ServerSettings
        open={serverSettingsOpen}
        onClose={() => setServerSettingsOpen(false)}
        server={server}
        myRole={myRole}
        onOpenMembers={onOpenMembers}
      />

      {/* Menú contextual */}
      {menu.state.open && menu.state.target && (
        <ContextMenu
          x={menu.state.x}
          y={menu.state.y}
          items={buildMenu(menu.state.target)}
          onClose={menu.close}
          label={`Acciones del canal ${menu.state.target.name}`}
          header={
            <div className="flex items-center gap-2">
              {menu.state.target.type === 'text' ? (
                <Hash className="w-4 h-4 text-(--app-text)/70" aria-hidden />
              ) : (
                <Volume2 className="w-4 h-4 text-(--app-text)/70" aria-hidden />
              )}
              <p className="text-sm font-semibold text-(--app-text) truncate">
                {menu.state.target.name}
              </p>
            </div>
          }
        />
      )}

      {/* Crear canal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Crear canal"
        footer={
          <>
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-lg bg-(--app-bg-3) text-sm text-(--app-text) hover:bg-(--app-bg-4)"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={submitCreate}
              disabled={!newName.trim()}
              className="px-4 py-2 rounded-lg bg-[#7C3AED] text-white text-sm font-medium hover:bg-[#6B2ED6] disabled:opacity-40"
            >
              Crear canal
            </button>
          </>
        }
      >
        {createError && (
          <p role="alert" className="mb-3 text-sm text-[#ff8a8d]">
            {createError}
          </p>
        )}
        <label
          htmlFor="new-channel"
          className="block text-xs font-semibold uppercase tracking-wide text-(--app-text)/70 mb-2"
        >
          Nombre del canal
        </label>
        <div className="flex items-center gap-2 bg-(--app-bg-2) rounded-lg px-3 border border-white/10 focus-within:border-[#7C3AED]/60">
          <Hash className="w-4 h-4 text-(--app-text)/50" aria-hidden />
          <input
            id="new-channel"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submitCreate()}
            placeholder="nuevo-canal"
            className="flex-1 bg-transparent py-2.5 text-sm text-(--app-text) placeholder:text-(--app-text)/40 focus:outline-none"
          />
        </div>
        <p className="text-xs text-(--app-text)/60 mt-2">
          Se guardará en este navegador y aparecerá al instante en la lista.
        </p>
      </Modal>

      {/* Renombrar */}
      <Modal
        open={!!renameTarget}
        onClose={() => setRenameTarget(null)}
        title="Editar canal"
        footer={
          <>
            <button
              type="button"
              onClick={() => setRenameTarget(null)}
              className="px-4 py-2 rounded-lg bg-(--app-bg-3) text-sm text-(--app-text) hover:bg-(--app-bg-4)"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={submitRename}
              className="px-4 py-2 rounded-lg bg-[#A3F51E] text-[#0A0A0B] text-sm font-bold hover:bg-[#8FD916]"
            >
              Guardar
            </button>
          </>
        }
      >
        <label
          htmlFor="rename-channel"
          className="block text-xs font-semibold uppercase tracking-wide text-(--app-text)/70 mb-2"
        >
          Nuevo nombre
        </label>
        <input
          id="rename-channel"
          value={renameValue}
          onChange={(e) => setRenameValue(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submitRename()}
          className="w-full px-3 py-2.5 bg-(--app-bg-2) rounded-lg border border-white/10 text-sm text-(--app-text) focus:outline-none focus:border-[#7C3AED]/60"
        />
      </Modal>

      {/* Eliminar */}
      <Modal
        open={!!deleteTarget}
        onClose={() => {
          setDeleteError(null);
          setDeleteTarget(null);
        }}
        title="Eliminar canal"
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setDeleteTarget(null);
              }}
              className="px-4 py-2 rounded-lg bg-(--app-bg-3) text-sm text-(--app-text) hover:bg-(--app-bg-4)"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={confirmDelete}
              className="px-4 py-2 rounded-lg bg-[#F04452] text-white text-sm font-medium hover:bg-[#C0353B]"
            >
              Eliminar
            </button>
          </>
        }
      >
        <p className="text-sm text-(--app-text)/85">
          ¿Seguro que quieres eliminar <strong>#{deleteTarget?.name}</strong>? Se borrarán también
          sus mensajes. Esta acción no se puede deshacer.
        </p>
        {deleteError && (
          <p role="alert" className="mt-3 text-sm text-[#ff8a8d]">
            {deleteError}
          </p>
        )}
      </Modal>
    </div>
  );
}

function ChannelGroup({
  label,
  collapsed,
  onToggle,
  onCreate,
  createLabel,
  children,
}: {
  label: string;
  collapsed: boolean;
  onToggle: () => void;
  /** `null` = no puede crear en esta categoría: se oculta el «+». */
  onCreate: (() => void) | null;
  createLabel: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-4">
      <div className="flex items-center justify-between px-1 mb-2 group">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!collapsed}
          className="flex items-center gap-1 text-xs font-medium text-(--app-text)/70 uppercase tracking-wide hover:text-(--app-text)"
        >
          <ChevronDown
            className={`w-3 h-3 transition-transform ${collapsed ? '-rotate-90' : ''}`}
            aria-hidden
          />
          {label}
        </button>
        {onCreate && (
          <IconButton
            label={createLabel}
            size="sm"
            onClick={onCreate}
            className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
          >
            <Plus className="w-4 h-4" aria-hidden />
          </IconButton>
        )}
      </div>
      {!collapsed && <div>{children}</div>}
    </section>
  );
}

function ChannelButton({
  channel,
  active,
  muted,
  unread = 0,
  onClick,
  onContext,
}: {
  channel: Channel;
  active: boolean;
  muted?: boolean;
  unread?: number;
  onClick: () => void;
  onContext: (e: React.MouseEvent) => void;
}) {
  const Icon = channel.type === 'text' ? Hash : Volume2;
  const bold = unread > 0 && !active;
  return (
    <button
      type="button"
      onClick={onClick}
      onContextMenu={onContext}
      aria-current={active ? 'page' : undefined}
      className={`w-full min-w-0 flex items-center gap-2 px-2 py-1.5 rounded-md mb-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] ${
        active
          ? 'bg-(--app-bg-3) text-white'
          : 'text-(--app-text)/70 hover:bg-(--app-bg-3)/60 hover:text-(--app-text)'
      }`}
    >
      <Icon className="w-4 h-4 text-(--app-text)/50 flex-shrink-0" aria-hidden />
      <span
        className={`text-sm truncate flex-1 text-left ${bold ? 'font-semibold text-(--app-text)' : 'font-medium'}`}
      >
        {channel.name}
      </span>
      {muted && <VolumeX className="w-3.5 h-3.5 text-(--app-text)/40" aria-label="Silenciado" />}
      {unread > 0 && !active && (
        <span className="min-w-4 h-4 px-1 rounded-full bg-[#F04452] text-white text-[10px] font-bold flex items-center justify-center">
          {unread}
          <span className="sr-only"> mensajes sin leer</span>
        </span>
      )}
    </button>
  );
}
