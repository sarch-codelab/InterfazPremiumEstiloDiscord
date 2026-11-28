import { useSyncExternalStore } from 'react';
import type { AppState, Message, Profile, Reaction, ThemeId } from '../types';
import { createInitialState, OWN_USER_ID, STATE_VERSION, STORAGE_KEY } from './seed';

/* -------------------------------------------------------------------------- */
/* Persistencia segura (localStorage puede fallar en modo privado o con       */
/* almacenamiento bloqueado: nunca debe tumbar el render)                     */
/* -------------------------------------------------------------------------- */

export function safeGetItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSetItem(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* cuota llena o almacenamiento bloqueado: se ignora */
  }
}

function loadState(): AppState {
  const raw = safeGetItem(STORAGE_KEY);
  if (!raw) return createInitialState();
  try {
    const parsed = JSON.parse(raw) as AppState;
    if (parsed?.version !== STATE_VERSION) return createInitialState();
    // Saneamiento mínimo: si falta algo crítico, se rehace el estado.
    if (!parsed.users || !parsed.servers?.length || !parsed.messages) {
      return createInitialState();
    }
    return { ...createInitialState(), ...parsed };
  } catch {
    return createInitialState();
  }
}

/* -------------------------------------------------------------------------- */
/* Store minimalista con useSyncExternalStore                                  */
/* -------------------------------------------------------------------------- */

let state: AppState = loadState();
const listeners = new Set<() => void>();
let persistTimer: number | undefined;

function persist() {
  // Debounce: escribir en cada tecla es caro.
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = window.setTimeout(() => {
    safeSetItem(STORAGE_KEY, JSON.stringify(state));
  }, 250);
}

function emit() {
  listeners.forEach((l) => l());
}

export function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

export function getState(): AppState {
  return state;
}

function setState(updater: (prev: AppState) => AppState) {
  state = updater(state);
  persist();
  emit();
}

/** Hook principal: devuelve el estado completo. */
export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, getState, getState);
}

/* -------------------------------------------------------------------------- */
/* Selectores                                                                  */
/* -------------------------------------------------------------------------- */

export function useCurrentUser() {
  const s = useAppState();
  return s.users[OWN_USER_ID];
}

export function getActiveServer(s: AppState = state) {
  return s.servers.find((srv) => srv.id === s.activeServerId) ?? s.servers[0];
}

export function findChannel(s: AppState, serverId: string, channelId: string) {
  const server = s.servers.find((srv) => srv.id === serverId);
  return { server, channel: server?.channels.find((c) => c.id === channelId) };
}

export function findDm(s: AppState, conversationId: string) {
  const dm = s.dms.find((d) => d.id === conversationId);
  return { dm, user: dm ? s.users[dm.userId] : undefined };
}

export function unreadCount(s: AppState, conversationId: string): number {
  const last = s.readAt[conversationId] ?? 0;
  return (s.messages[conversationId] ?? []).filter(
    (m) => m.authorId !== OWN_USER_ID && m.createdAt > last,
  ).length;
}

/* -------------------------------------------------------------------------- */
/* Acciones                                                                    */
/* -------------------------------------------------------------------------- */

export const actions = {
  setTheme(theme: ThemeId) {
    setState((s) => ({ ...s, theme }));
  },

  setActiveServer(serverId: string) {
    setState((s) => ({ ...s, activeServerId: serverId }));
  },

  updateProfile(profile: Partial<Profile>) {
    setState((s) => ({ ...s, profile: { ...s.profile, ...profile } }));
  },

  /** Crea un canal de texto en el servidor indicado y devuelve su id. */
  createChannel(serverId: string, name: string, type: 'text' | 'voice' = 'text'): string | null {
    const clean = name
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9-_áéíóúñ]/g, '');
    if (!clean) return null;
    const id = `${serverId.replace('srv-', '')}-${Date.now()}`;
    setState((s) => ({
      ...s,
      servers: s.servers.map((srv) =>
        srv.id === serverId
          ? { ...srv, channels: [...srv.channels, { id, name: clean, type }] }
          : srv,
      ),
    }));
    return id;
  },

  renameChannel(serverId: string, channelId: string, name: string) {
    const clean = name
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9-_áéíóúñ]/g, '');
    if (!clean) return;
    setState((s) => ({
      ...s,
      servers: s.servers.map((srv) =>
        srv.id === serverId
          ? {
              ...srv,
              channels: srv.channels.map((c) => (c.id === channelId ? { ...c, name: clean } : c)),
            }
          : srv,
      ),
    }));
  },

  deleteChannel(serverId: string, channelId: string) {
    setState((s) => {
      const messages = { ...s.messages };
      delete messages[channelId];
      return {
        ...s,
        messages,
        servers: s.servers.map((srv) =>
          srv.id === serverId
            ? { ...srv, channels: srv.channels.filter((c) => c.id !== channelId) }
            : srv,
        ),
      };
    });
  },

  /** Añade un mensaje propio con UI optimista. Devuelve el id local. */
  sendMessage(conversationId: string, content: string): string {
    const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const message: Message = {
      id,
      authorId: OWN_USER_ID,
      content,
      createdAt: Date.now(),
      reactions: [],
      pending: true,
    };
    setState((s) => ({
      ...s,
      messages: { ...s.messages, [conversationId]: [...(s.messages[conversationId] ?? []), message] },
    }));
    // Simulación de confirmación del "servidor".
    window.setTimeout(() => {
      setState((s) => ({
        ...s,
        messages: {
          ...s.messages,
          [conversationId]: (s.messages[conversationId] ?? []).map((m) =>
            m.id === id ? { ...m, pending: false } : m,
          ),
        },
      }));
    }, 450);
    return id;
  },

  retryMessage(conversationId: string, messageId: string) {
    setState((s) => ({
      ...s,
      messages: {
        ...s.messages,
        [conversationId]: (s.messages[conversationId] ?? []).map((m) =>
          m.id === messageId ? { ...m, failed: false, pending: true } : m,
        ),
      },
    }));
    window.setTimeout(() => {
      setState((s) => ({
        ...s,
        messages: {
          ...s.messages,
          [conversationId]: (s.messages[conversationId] ?? []).map((m) =>
            m.id === messageId ? { ...m, pending: false } : m,
          ),
        },
      }));
    }, 600);
  },

  editMessage(conversationId: string, messageId: string, content: string) {
    const text = content.trim();
    if (!text) return;
    setState((s) => ({
      ...s,
      messages: {
        ...s.messages,
        [conversationId]: (s.messages[conversationId] ?? []).map((m) =>
          m.id === messageId ? { ...m, content: text, editedAt: Date.now() } : m,
        ),
      },
    }));
  },

  deleteMessage(conversationId: string, messageId: string) {
    setState((s) => ({
      ...s,
      messages: {
        ...s.messages,
        [conversationId]: (s.messages[conversationId] ?? []).filter((m) => m.id !== messageId),
      },
    }));
  },

  toggleReaction(conversationId: string, messageId: string, emoji: string) {
    setState((s) => ({
      ...s,
      messages: {
        ...s.messages,
        [conversationId]: (s.messages[conversationId] ?? []).map((m) => {
          if (m.id !== messageId) return m;
          const existing = m.reactions.find((r) => r.emoji === emoji);
          let reactions: Reaction[];
          if (!existing) {
            reactions = [...m.reactions, { emoji, userIds: [OWN_USER_ID] }];
          } else if (existing.userIds.includes(OWN_USER_ID)) {
            reactions = m.reactions
              .map((r) =>
                r.emoji === emoji
                  ? { ...r, userIds: r.userIds.filter((u) => u !== OWN_USER_ID) }
                  : r,
              )
              .filter((r) => r.userIds.length > 0);
          } else {
            reactions = m.reactions.map((r) =>
              r.emoji === emoji ? { ...r, userIds: [...r.userIds, OWN_USER_ID] } : r,
            );
          }
          return { ...m, reactions };
        }),
      },
    }));
  },

  markRead(conversationId: string) {
    setState((s) => {
      const msgs = s.messages[conversationId] ?? [];
      const last = msgs.length ? msgs[msgs.length - 1].createdAt : Date.now();
      if ((s.readAt[conversationId] ?? 0) >= last) return s;
      return { ...s, readAt: { ...s.readAt, [conversationId]: last } };
    });
  },

  markDmRead(conversationId: string) {
    setState((s) => ({
      ...s,
      dms: s.dms.map((d) => (d.id === conversationId ? { ...d, unread: false } : d)),
    }));
    actions.markRead(conversationId);
  },

  resetAll() {
    state = createInitialState();
    persist();
    emit();
  },
};

/** Para pruebas: id del usuario propio. */
export { OWN_USER_ID };
