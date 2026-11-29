import { useCallback } from 'react';
import { ArrowLeft, Music, Phone, Video } from 'lucide-react';
import type { Message, User } from '../types';
import { actions, useAppState } from '../store/store';
import { Avatar } from './Avatar';
import { MessageList } from './chat/MessageList';
import { IconButton } from './ui/IconButton';
import { addFriend } from '../lib/friends';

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

  /**
   * ¿Ofrecer «Añadir amigo»?
   *
   * Solo en conversaciones reales (id `dm:…`) con una cuenta de esta sesión y
   * que no esté ya en la lista ni con una solicitud en curso.
   */
  const me = useAppState();
  const isRealDm = conversationId.startsWith('dm:');
  const friendId = user.id;
  const canAddFriend =
    isRealDm &&
    !me.friends.some((f) => f.id === friendId) &&
    !me.friendRequests.some((f) => f.id === friendId) &&
    !me.friendOutgoing.some((f) => f.id === friendId);

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="h-[calc(3rem+var(--safe-top,0px))] pt-[var(--safe-top,0px)] px-3 md:px-4 flex items-center justify-between border-b border-white/10 bg-(--app-bg-1)">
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
          {/*
            Pedir amistad desde la propia conversación.
            La base solo deja escribirte contigo si sois amigos (antes dejaba
            leer los mensajes directos de todo el mundo, que era peor), así que
            sin este botón una conversación abierta con alguien que no lo es
            sería un cuadro de texto que falla al enviar.
          */}
          {canAddFriend && (
            <button
              type="button"
              onClick={() => void addFriend(friendId)}
              className="px-2.5 py-1.5 rounded-lg bg-[#7C3AED] text-white text-xs font-semibold hover:bg-[#6B2ED6] mr-1"
            >
              Añadir amigo
            </button>
          )}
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
