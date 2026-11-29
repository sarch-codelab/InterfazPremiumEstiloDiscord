import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Hash, Lock, Music, Search, Users, Volume2 } from 'lucide-react';
import type { Channel, Message, User } from '../types';
import { actions, useAppState } from '../store/store';
import { MessageList } from './chat/MessageList';
import { SearchPanel } from './chat/SearchPanel';
import { setPendingJump, takePendingJump } from '../store/store';
import { linkAttachment, uploadAttachment } from '../lib/attachments';
import { IconButton } from './ui/IconButton';
import type { SpaceRole } from '../lib/roles';

interface ChannelViewProps {
  serverId: string;
  channel: Channel;
  users: Record<string, User>;
  messages: Message[];
  musicVisible: boolean;
  onToggleMusic: () => void;
  onBack: () => void;
  onToggleMembers: () => void;
  membersOpen: boolean;
  /** Mensaje al que hay que saltar al entrar (desde el buscador). */
  jumpToMessageId?: string | null;
  /**
   * Tu rol en este espacio. `null` con el espacio ya cargado significa que **no
   * estás dentro**: no eres miembro ni propietario.
   */
  myRole?: SpaceRole | null;
  /** La app ya sabe quién eres y en qué espacio estás (para no avisar antes). */
  roleResolved?: boolean;
  /** Abrir otro canal del mismo espacio (desde un resultado de búsqueda). */
  onOpenChannel?: (channelId: string, messageId: string) => void;
}

export function ChannelView({
  serverId,
  channel,
  users,
  messages,
  musicVisible,
  onToggleMusic,
  onBack,
  onToggleMembers,
  membersOpen,
  myRole = null,
  roleResolved = false,
  onOpenChannel,
  jumpToMessageId = null,
}: ChannelViewProps) {
  // Tu perfil, para resolver tus propios mensajes antiguos.
  const profile = useAppState().profile;
  /**
   * ¿El espacio está cargado y aun así no tienes rol? Entonces no eres miembro.
   * Solo se afirma cuando la app ya resolvió el rol: si no, un parpadeo de
   * «no estás dentro» al entrar daría miedo.
   */
  const notAMember = roleResolved && myRole === null;
  const conversationId = channel.id;
  /** Buscador de mensajes del espacio abierto. */
  const [searchOpen, setSearchOpen] = useState(false);
  /**
   * Mensaje al que se quiere saltar desde el buscador.
   *
   * Arranca con el que venga por props: al abrir un canal desde un resultado,
   * la vista se monta nueva y el estado local empezaría vacío.
   */
  const [focusMessageId, setFocusMessageId] = useState<string | null>(
    jumpToMessageId ?? takePendingJump(),
  );

  /**
   * Envía texto y, si hay archivos, los sube y los enlaza al mensaje.
   *
   * El orden importa: primero el mensaje (para tener su id), después los
   * adjuntos. Al revés no hay a qué enlazarlos. Si una subida falla, el mensaje
   * ya está enviado y se avisa: es mejor un mensaje sin imagen que perder el
   * texto que la persona escribió.
   */
  const send = useCallback(
    async (content: string, files?: File[]) => {
      const messageId = actions.sendMessage(conversationId, content || 'Archivo adjunto');
      if (!files || files.length === 0) return;

      for (const file of files) {
        const uploaded = await uploadAttachment({ file, conversationId });
        if (!uploaded.ok) {
          setAttachError(uploaded.error);
          continue;
        }
        await linkAttachment(messageId, uploaded.data);
      }
    },
    [conversationId],
  );
  const edit = useCallback(
    (id: string, content: string) => actions.editMessage(conversationId, id, content),
    [conversationId],
  );
  const remove = useCallback((id: string) => actions.deleteMessage(conversationId, id), [conversationId]);
  const react = useCallback(
    (id: string, emoji: string) => actions.toggleReaction(conversationId, id, emoji),
    [conversationId],
  );
  const retry = useCallback((id: string) => actions.retryMessage(conversationId, id), [conversationId]);
  const read = useCallback(() => actions.markRead(conversationId), [conversationId]);

  /**
   * Trae mensajes anteriores de la base.
   *
   * El compositor ya sabía paginar sobre lo cargado; esto es lo que hace que
   * existan los mensajes 51 en adelante.
   */
  const loadOlder = useCallback(
    () => actions.loadOlderMessages(conversationId),
    [conversationId],
  );

  const [attachError, setAttachError] = useState<string | null>(null);
  const isVoice = channel.type === 'voice';

  /*
   * Al cambiar de canal, este componente se reutiliza (no se remonta): el
   * estado de arriba se queda con el valor del canal anterior. Si venimos de un
   * resultado del buscador, el salto pendiente se recoge aquí.
   */
  useEffect(() => {
    const pending = takePendingJump();
    if (pending) setFocusMessageId(pending);
  }, [channel.id]);

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="h-[calc(3rem+var(--safe-top,0px))] pt-[var(--safe-top,0px)] px-3 md:px-4 flex items-center justify-between border-b border-white/10 bg-(--app-bg-1)">
        <div className="flex items-center gap-2 min-w-0">
          <IconButton label="Volver a la lista de canales" onClick={onBack} size="sm" className="md:hidden">
            <ArrowLeft className="w-5 h-5" aria-hidden />
          </IconButton>
          {isVoice ? (
            <Volume2 className="w-5 h-5 text-(--app-text)/70 flex-shrink-0" aria-hidden />
          ) : (
            <Hash className="w-5 h-5 text-(--app-text)/70 flex-shrink-0" aria-hidden />
          )}
          <h1 className="font-bold text-(--app-text) text-sm md:text-base truncate">{channel.name}</h1>
          {/*
            Discord pone el tema junto al nombre. Nosotros lo teníamos guardado
            en la base y se descartaba al mapear: se veía en la tarjeta de
            invitación pero no dentro del canal.
          */}
          {channel.topic && (
            <>
              <span aria-hidden className="hidden md:block w-px h-4 bg-white/15 flex-shrink-0" />
              <p className="hidden md:block text-xs text-(--app-text)/55 truncate max-w-[28ch] lg:max-w-[40ch]">
                {channel.topic}
              </p>
            </>
          )}
        </div>
        <div className="flex items-center gap-1">
          <IconButton label="Reproductor de música" active={musicVisible} onClick={onToggleMusic}>
            <Music className="w-5 h-5" aria-hidden />
          </IconButton>
          {/*
            Aquí había dos botones deshabilitados (campana y chincheta): no hay
            notificaciones por canal ni mensajes fijados. Se veían en gris y no
            hacían nada. Se quitan hasta que existan.
          */}
          <IconButton
            label={membersOpen ? 'Ocultar lista de miembros' : 'Mostrar lista de miembros'}
            active={membersOpen}
            onClick={onToggleMembers}
            className="lg:hidden"
          >
            <Users className="w-5 h-5" aria-hidden />
          </IconButton>
          {/* Antes estaba deshabilitado: no había búsqueda. Ahora abre el
              buscador del espacio. */}
          <IconButton
            label="Buscar en los mensajes"
            active={searchOpen}
            onClick={() => setSearchOpen((v) => !v)}
          >
            <Search className="w-5 h-5" aria-hidden />
          </IconButton>
        </div>
      </header>

      {searchOpen && !isVoice && (
        <SearchPanel
          spaceId={serverId}
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
          onGoTo={(message) => {
            /*
             * Ir al mensaje: se coloca en el canal del resultado y se resalta
             * uno o dos segundos. Si el mensaje es más antiguo que lo cargado,
             * la lista lo pedirá al llegar (cargar anteriores).
             */
            setSearchOpen(false);
            setFocusMessageId(message.id);
            if (message.conversationId !== conversationId) {
              // La vista de destino se monta nueva: el salto se deja pendiente
              // y lo recoge al aparecer.
              setPendingJump(message.id);
              onOpenChannel?.(message.conversationId, message.id);
            }
          }}
        />
      )}

      {isVoice ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center px-6">
          <div className="w-20 h-20 rounded-full bg-(--app-bg-3) flex items-center justify-center mb-4" aria-hidden>
            <Volume2 className="w-9 h-9 text-(--app-text)/60" />
          </div>
          <h2 className="text-lg font-bold text-(--app-text) mb-2">{channel.name}</h2>
          <p className="text-sm text-(--app-text)/70 max-w-sm">
            Este es un canal de voz. Únete desde la barra lateral: se abre el panel con medidor
            real de micrófono y, si hay backend, audio entre navegadores.
          </p>
          <p className="text-xs text-(--app-text)/50 mt-4">
            La malla P2P va bien hasta 4 personas. Para más, hace falta un SFU.
          </p>
        </div>
      ) : notAMember ? (
        /*
         * No eres miembro: se dice, no se deja un chat que no funciona.
         *
         * Antes esta pantalla se veía igual que la de un miembro —canales,
         * mensajes— pero escribir fallaba en silencio, porque la base rechaza a
         * quien no pertenece. Un chat muerto es peor que un aviso claro.
         */
        <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-10">
          <div className="w-16 h-16 rounded-2xl bg-[#F5B324]/10 flex items-center justify-center mb-4" aria-hidden>
            <Lock className="w-7 h-7 text-[#F5B324]" />
          </div>
          <h2 className="text-lg font-bold text-(--app-text) mb-2">No estás en este espacio</h2>
          <p className="text-sm text-(--app-text)/70 max-w-sm leading-relaxed">
            Estás viendo <strong>#{channel.name}</strong>, pero tu cuenta no pertenece a este
            equipo, así que no puedes leer ni escribir sus mensajes.
          </p>
          <p className="text-xs text-(--app-text)/50 max-w-sm mt-3 leading-relaxed">
            Pide una invitación a alguien que esté dentro y ábrela desde el enlace: al entrar,
            este canal aparecerá en tu barra lateral.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="mt-5 px-4 py-2 rounded-lg bg-(--app-bg-3) text-sm text-(--app-text) hover:bg-(--app-bg-4) transition-colors"
          >
            Ir a mis espacios
          </button>
        </div>
      ) : (
        <>
        {/* El error de subida se ve aquí: si una imagen no se pudo subir, el
            texto ya se envió y hay que decirlo en vez de dejarlo en consola. */}
        {attachError && (
          <div
            role="alert"
            className="mx-2 sm:mx-4 mb-1 px-3 py-2 rounded-lg bg-[#F5B324]/10 border border-[#F5B324]/30 text-[11px] text-[#F5B324] flex items-center justify-between gap-2"
          >
            <span className="min-w-0 truncate">No se pudo subir: {attachError}</span>
            <button
              type="button"
              onClick={() => setAttachError(null)}
              className="underline flex-shrink-0"
            >
              Cerrar
            </button>
          </div>
        )}
        <MessageList
          conversationId={conversationId}
          messages={messages}
          users={users}
          me={profile}
          title={channel.name}
          isChannel
          onSend={(content, files) => void send(content, files)}
          onEdit={edit}
          onDelete={remove}
          onReact={react}
          onRetry={retry}
          onRead={read}
          onLoadOlder={loadOlder}
          focusMessageId={focusMessageId}
          onFocusHandled={() => setFocusMessageId(null)}
        />
        </>
      )}
      <span className="sr-only">Servidor {serverId}</span>
    </div>
  );
}
