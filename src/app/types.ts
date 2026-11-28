export type ThemeId = 'default' | 'deep' | 'gray';
export type UserStatus = 'online' | 'idle' | 'offline';
export type ChannelType = 'text' | 'voice';

export interface User {
  id: string;
  name: string;
  handle: string;
  initials: string;
  status: UserStatus;
  /** Color de acento para el nombre en el chat. */
  accent: string;
  role?: 'owner' | 'admin' | 'member';
  /**
   * Foto de perfil ya resuelta (URL firmada o externa).
   *
   * Faltaba: el avatar de `User` se dibujaba siempre con iniciales aunque el
   * perfil tuviera foto, así que en el chat, los miembros y las DMs salías con
   * letras mientras en tu tarjeta salía tu imagen.
   */
  image?: string | null;
}

export interface Reaction {
  emoji: string;
  /** IDs de usuarios que reaccionaron. */
  userIds: string[];
}

export interface Message {
  id: string;
  authorId: string;
  content: string;
  createdAt: number;
  reactions: Reaction[];
  editedAt?: number;
  /** Mensaje propio aún no confirmado (optimistic UI). */
  pending?: boolean;
  failed?: boolean;
}

export interface Channel {
  id: string;
  name: string;
  type: ChannelType;
  /** Tema del canal, como en Discord: se muestra bajo el nombre. */
  topic?: string | null;
  /**
   * Categoría que agrupa el canal («Empezar», «Comunidad»…).
   *
   * Discord organiza así la lista y cada categoría se pliega por su cuenta.
   * Sin esto todo caía en dos bloques fijos, texto y voz.
   */
  category?: string | null;
}

export interface Server {
  id: string;
  name: string;
  icon: string;
  accent: string;
  channels: Channel[];
  /** Se enseña en la tarjeta de invitación, antes de entrar. */
  description?: string | null;
  /** Viene de Supabase (no del estado sembrado en el navegador). */
  isRemote?: boolean;
  /**
   * Cualquier persona con el enlace de invitación puede entrar. Se muestra en
   * los ajustes del espacio porque «público» no significa «sin invitación»:
   * un espacio privado no lo es solo por llamarse así.
   */
  isPublic?: boolean;
}

export interface DmConversation {
  id: string;
  /** ID del otro usuario. */
  userId: string;
  unread: boolean;
}

export interface Profile {
  name: string;
  handle: string;
  avatar: string | null;
  banner: string | null;
}

export interface AppState {
  version: number;
  profile: Profile;
  theme: ThemeId;
  servers: Server[];
  users: Record<string, User>;
  dms: DmConversation[];
  /** Mensajes indexados por `channelId` o por id de conversación DM. */
  messages: Record<string, Message[]>;
  /** Última lectura por conversación (timestamp). */
  readAt: Record<string, number>;
  activeServerId: string;
}
