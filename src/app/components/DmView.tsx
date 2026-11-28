import { useCallback } from 'react';
import { ArrowLeft, Music, Phone, Video } from 'lucide-react';
import type { Message, User } from '../types';
import { actions, useAppState } from '../store/store';
import { Avatar } from './Avatar';
import { MessageList } from './chat/MessageList';
import { IconButton } from './ui/IconButton';

interface DmViewProps {
  conversationId: string;
  user: User;
  users: Record<string, User>;
  messages: Message[];
  musicVisible: boolean;
  onToggleMusic: () => void;
  onBack: () => void;
}

const statusLabels = { online: 'En línea', idle: 'Ausente', offline: 'Desconectado' } as const;

export function DmView({
  conversationId,
  user,
  users,
  messages,
  musicVisible,
  onToggleMusic,
  onBack,
}: DmViewProps) {
  // Tu perfil, para resolver tus propios mensajes antiguos.
  const profile = useAppState().profile;
  const send = useCallback(
    (content: string) => actions.sendMessage(conversationId, content),
    [conversationId],
  );
  const edit = useCallback(
    (id: string, content: string) => actions.editMessage(conversationId, id, content),
    [conversationId],
  );
  const remove = useCallback(
    (id: string) => actions.deleteMessage(conversationId, id),
    [conversationId],
  );
  const react = useCallback(
    (id: string, emoji: string) => actions.toggleReaction(conversationId, id, emoji),
    [conversationId],
  );
  const retry = useCallback(
    (id: string) => actions.retryMessage(conversationId, id),
    [conversationId],
  );
  const read = useCallback(() => actions.markDmRead(conversationId), [conversationId]);

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="h-12 px-3 md:px-4 flex items-center justify-between border-b border-white/10 bg-(--app-bg-1)">
        <div className="flex items-center gap-2 min-w-0">
          <IconButton label="Volver a la lista de conversaciones" onClick={onBack} size="sm" className="md:hidden">
            <ArrowLeft className="w-5 h-5" aria-hidden />
          </IconButton>
          <Avatar image={user.image} initials={user.initials} name={user.name} size={28} status={user.status} />
          <div className="min-w-0">
            <h1 className="font-bold text-(--app-text) text-sm truncate">{user.name}</h1>
            <p className="text-xs text-(--app-text)/70 truncate">{statusLabels[user.status]}</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <IconButton label={`Llamar a ${user.name}`} title="Llamada de voz (requiere WebRTC)">
            <Phone className="w-5 h-5" aria-hidden />
          </IconButton>
          <IconButton label={`Videollamar a ${user.name}`} title="Videollamada (requiere WebRTC)" className="hidden sm:inline-flex">
            <Video className="w-5 h-5" aria-hidden />
          </IconButton>
          <IconButton label="Reproductor de música" active={musicVisible} onClick={onToggleMusic}>
            <Music className="w-5 h-5" aria-hidden />
          </IconButton>
        </div>
      </header>

      <MessageList
        conversationId={conversationId}
        messages={messages}
        users={users}
        me={profile}
        title={user.name}
        isChannel={false}
        onSend={send}
        onEdit={edit}
        onDelete={remove}
        onReact={react}
        onRetry={retry}
        onRead={read}
      />
    </div>
  );
}
