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
  /**
   * La conversación existe en la base y por tanto se puede sincronizar.
   *
   * Las sembradas de la demo (`dm-alex`, `dm-sara`…) son de mentira: no tienen
   * mensajes en el servidor ni un interlocutor real. Marcarlas evita intentar
   * sincronizar un id que la base rechazaría.
   */
  remote?: boolean;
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
  /**
   * Amigos y solicitudes, tal como los devuelve la base.
   *
   * Va en el estado y no en un almacén aparte porque la lista de amigos se
   * pinta en la barra lateral junto a las conversaciones y comparte los
   * perfiles de `users`: tenerlo fuera obligaba a cruzar dos fuentes en cada
   * render.
   */
  friends: Friendship[];
  /** Solicitudes que te han mandado y aún no aceptaste. */
  friendRequests: Friendship[];
  /** Solicitudes que mandaste tú y aún no aceptaron. */
  friendOutgoing: Friendship[];
}

/**
 * Una persona con la que tienes (o quieres tener) amistad.
 *
 * `id` es el uuid de su cuenta; `dmId` es el canal de mensajes directos, que se
 * deriva de los dos uuids ordenados para que las dos personas caigan en el
 * mismo sin tener que crear nada en la base.
 */
export interface Friendship {
  id: string;
  name: string;
  handle: string;
  image: string | null;
  accent: string;
}
