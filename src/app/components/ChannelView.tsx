import { useCallback } from 'react';
import { ArrowLeft, Bell, Hash, Music, Pin, Search, Users, Volume2 } from 'lucide-react';
import type { Channel, Message, User } from '../types';
import { actions } from '../store/store';
import { MessageList } from './chat/MessageList';
import { IconButton } from './ui/IconButton';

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
}: ChannelViewProps) {
  const conversationId = channel.id;

  const send = useCallback((content: string) => actions.sendMessage(conversationId, content), [conversationId]);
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

  const isVoice = channel.type === 'voice';

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="h-12 px-3 md:px-4 flex items-center justify-between border-b border-white/10 bg-(--app-bg-1)">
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
        </div>
        <div className="flex items-center gap-1">
          <IconButton label="Reproductor de música" active={musicVisible} onClick={onToggleMusic}>
            <Music className="w-5 h-5" aria-hidden />
          </IconButton>
          <IconButton label="Notificaciones del canal" disabled className="hidden sm:inline-flex">
            <Bell className="w-5 h-5" aria-hidden />
          </IconButton>
          <IconButton label="Mensajes fijados" disabled className="hidden sm:inline-flex">
            <Pin className="w-5 h-5" aria-hidden />
          </IconButton>
          <IconButton
            label={membersOpen ? 'Ocultar lista de miembros' : 'Mostrar lista de miembros'}
            active={membersOpen}
            onClick={onToggleMembers}
            className="lg:hidden"
          >
            <Users className="w-5 h-5" aria-hidden />
          </IconButton>
          <IconButton label="Buscar en el canal" disabled className="hidden md:inline-flex">
            <Search className="w-5 h-5" aria-hidden />
          </IconButton>
        </div>
      </header>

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
      ) : (
        <MessageList
          conversationId={conversationId}
          messages={messages}
          users={users}
          title={channel.name}
          isChannel
          onSend={send}
          onEdit={edit}
          onDelete={remove}
          onReact={react}
          onRetry={retry}
          onRead={read}
        />
      )}
      <span className="sr-only">Servidor {serverId}</span>
    </div>
  );
}
