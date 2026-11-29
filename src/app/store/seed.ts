import type { AppState, Channel, DmConversation, Message, Server, User } from '../types';

export const OWN_USER_ID = 'me';
/**
 * La clave lleva prefijo `ryvak` y la versión sube a 2.
 *
 * Cambio de clave a propósito: en los navegadores que ya usaron la app hay un
 * estado guardado con los datos inventados (JohnDoe, AlexDev, seis DMs). Si se
 * mantuviera la misma clave, ese estado viejo seguiría cargándose y el usuario
 * vería amigos falsos aunque el arranque ya sea vacío. Con clave nueva no hay
 * nada que migrar: lo real viene de Supabase.
 */
export const STORAGE_KEY = 'ryvak-state';
export const STATE_VERSION = 2;

const now = Date.now();
const minutesAgo = (m: number) => now - m * 60_000;

/** Genera las fechas de los mensajes semilla relativas a "hace X minutos". */
function seedMessages(specs: [string, string, number, string?][]): Message[] {
  return specs.map(([authorId, content, mins, id], i) => ({
    id: id ?? `seed-${i}-${mins}`,
    authorId,
    content,
    createdAt: minutesAgo(mins),
    reactions: [],
  }));
}

export function createUsers(): Record<string, User> {
  return {
    [OWN_USER_ID]: {
      id: OWN_USER_ID,
      name: 'JohnDoe',
      handle: 'elsanchezok',
      initials: 'JD',
      status: 'online',
      accent: '#F2F0F5',
    },
    alex: { id: 'alex', name: 'AlexDev', handle: 'alexdev', initials: 'AD', status: 'online', accent: '#9D6BFF', role: 'admin' },
    sara: { id: 'sara', name: 'SaraDesign', handle: 'saradesign', initials: 'SD', status: 'online', accent: '#9D6BFF' },
    mike: { id: 'mike', name: 'MikeCode', handle: 'mikecode', initials: 'MC', status: 'idle', accent: '#F5B324' },
    emily: { id: 'emily', name: 'EmilyUI', handle: 'emilyui', initials: 'EU', status: 'online', accent: '#A3F51E' },
    david: { id: 'david', name: 'DavidPM', handle: 'davidpm', initials: 'DP', status: 'online', accent: '#F04452' },
    lisa: { id: 'lisa', name: 'LisaQA', handle: 'lisaqa', initials: 'LQ', status: 'offline', accent: '#7C3AED' },
    tom: { id: 'tom', name: 'TomOps', handle: 'tomops', initials: 'TO', status: 'offline', accent: '#6B6B78' },
  };
}

type ChannelSeed = [name: string, type: Channel['type']];
function buildChannels(prefix: string, specs: ChannelSeed[]): Channel[] {
  return specs.map(([name, type], i) => ({ id: `${prefix}-${i + 1}`, name, type }));
}

export function createServers(): Server[] {
  return [
    {
      id: 'srv-gaming',
      name: 'Gaming',
      icon: 'G',
      accent: '#A3F51E',
      channels: buildChannels('gaming', [
        ['general', 'text'],
        ['lfg', 'text'],
        ['clips', 'text'],
        ['General', 'voice'],
        ['Squad', 'voice'],
      ]),
    },
    {
      id: 'srv-music',
      name: 'Music',
      icon: 'M',
      accent: '#9D6BFF',
      channels: buildChannels('music', [
        ['general', 'text'],
        ['recomendaciones', 'text'],
        ['now-playing', 'text'],
        ['Escuchar juntos', 'voice'],
        ['Sala de ensayo', 'voice'],
      ]),
    },
    {
      id: 'srv-design',
      name: 'Design',
      icon: 'D',
      accent: '#F5B324',
      channels: buildChannels('design', [
        ['general', 'text'],
        ['criticas', 'text'],
        ['inspiracion', 'text'],
        ['Recursos', 'voice'],
      ]),
    },
    {
      id: 'srv-code',
      name: 'Code',
      icon: 'C',
      accent: '#7C3AED',
      channels: buildChannels('code', [
        ['general', 'text'],
        ['random', 'text'],
        ['memes', 'text'],
        ['resources', 'text'],
        ['Pair programming', 'voice'],
      ]),
    },
  ];
}

export function createDms(): DmConversation[] {
  return [
    { id: 'dm-alex', userId: 'alex', unread: true },
    { id: 'dm-sara', userId: 'sara', unread: false },
    { id: 'dm-mike', userId: 'mike', unread: false },
    { id: 'dm-emily', userId: 'emily', unread: false },
    { id: 'dm-david', userId: 'david', unread: false },
    { id: 'dm-lisa', userId: 'lisa', unread: false },
  ];
}

export function createSeedMessages(): Record<string, Message[]> {
  return {
    // ---- Canales del servidor Code (el más usado) ----
    'code-1': [
      ...seedMessages([
        ['alex', '¡Hola a todos! ¿Alguien sabe cómo implementar glassmorphism en React?', 42],
        ['sara', 'Claro! Necesitas usar backdrop-filter con blur. Te comparto un ejemplo.', 40],
        ['mike', 'Perfecto, gracias! Estoy trabajando en una interfaz premium y esto es justo lo que necesitaba.', 37],
        ['tom', 'Si necesitan inspiración, revisen el diseño de Discord. Tienen muy buenos efectos visuales.', 30],
        ['emily', 'Sobre accesibilidad: recuerden que `backdrop-filter` puede mermar el rendimiento en móviles gama baja.', 22],
        ['alex', 'Buen punto. Conviene envolverlo en `prefers-reduced-motion` y dar un fallback sólido.', 18],
      ]),
    ],
    'code-2': [
      ...seedMessages([
        ['sara', '¿Alguien ha probado la nueva API de animaciones de CSS?', 55],
        ['mike', 'Sí, las view transitions van a cambiar cómo hacemos SPA.', 48],
        ['david', 'Yo todavía no. ¿Vale la pena para un panel interno?', 25],
      ]),
    ],
    'code-3': [
      ...seedMessages([
        ['emily', 'El memo de "CSS es difícil" y yo peleándome con un z-index: 🤡', 65],
        ['alex', 'z-index: 9999 — el clásico', 62],
        ['sara', 'Y después aparece un modal que igual queda debajo 😭', 60],
      ]),
    ],
    'code-4': [
      ...seedMessages([
        ['mike', 'Dejo esto por acá: guía de patrones de composición en React.', 90],
        ['tom', 'Gracias, justo lo necesitaba para el refactor.', 80],
      ]),
    ],
    'gaming-1': [
      ...seedMessages([
        ['david', '¿Alguien para una partida esta noche?', 35],
        ['tom', 'Yo me apunto después de las 9.', 28],
      ]),
    ],
    'gaming-2': [
      ...seedMessages([
        ['david', 'Busco squad para ranked, nivel alto por favor.', 20],
      ]),
    ],
    'music-1': [
      ...seedMessages([
        ['sara', 'Compartan su canción del momento 🎧', 50],
        ['lisa', 'Estoy con un poco de lo-fi, ideal para programar.', 45],
      ]),
    ],
    'design-1': [
      ...seedMessages([
        ['emily', 'Subí la nueva paleta al board de referencia.', 40],
        ['sara', '¡La vi! El verde del dragón funciona muy bien con el fondo oscuro.', 38],
      ]),
    ],
    // ---- Mensajes directos ----
    'dm-alex': [
      ...seedMessages([
        ['alex', '¡Buenas! ¿Tuviste chance de mirar el código que te pasé?', 62],
        ['me', 'Sí, lo estuve revisando. La lógica del estado quedó muy bien.', 55],
        ['alex', '¡Genial! Solo falta mejorar el render de las listas grandes.', 40],
        ['me', 'Perfecto, lo encaro hoy a la tarde y te aviso.', 32],
        ['alex', '¡Claro, te comparto el código!', 28],
      ]),
    ],
    'dm-sara': [
      ...seedMessages([
        ['sara', 'Te mandé el último mockup de la landing.', 75],
        ['me', 'Lo vi, me encanta la paleta de colores.', 68],
        ['sara', 'El mockup quedó genial', 56],
      ]),
    ],
    'dm-mike': [
      ...seedMessages([
        ['mike', 'Subí los cambios del módulo de pagos.', 120],
        ['me', 'Los voy a revisar hoy al mediodía.', 105],
        ['mike', 'Revisá el PR cuando puedas', 88],
      ]),
    ],
    'dm-emily': [
      ...seedMessages([
        ['emily', 'Preparé los assets de la nueva sección.', 150],
        ['me', '¡Gracias! Los integro en el desarrollo.', 143],
        ['emily', 'Subí los nuevos assets', 130],
      ]),
    ],
    'dm-david': [
      ...seedMessages([
        ['david', '¿Pueden hoy a la tarde con la demo del cliente?', 170],
        ['me', 'Dale, yo estoy disponible.', 160],
        ['david', 'Junta mañana a las 11', 95],
      ]),
    ],
    'dm-lisa': [
      ...seedMessages([
        ['lisa', 'Terminé las pruebas del release 2.4.', 200],
        ['me', 'Excelente trabajo, dejo el changelog listo.', 192],
        ['lisa', 'Todo listo para el release', 185],
      ]),
    ],
  };
}

function seedReactions(messages: Record<string, Message[]>) {
  const apply = (channelId: string, messageIndex: number, emoji: string, userIds: string[]) => {
    const msg = messages[channelId]?.[messageIndex];
    if (msg) msg.reactions = [{ emoji, userIds }];
  };
  apply('code-1', 0, '👍', ['sara', 'mike', 'tom']);
  apply('code-1', 0, '🔥', ['emily']);
  apply('code-1', 2, '🚀', ['alex', 'sara']);
  apply('code-1', 4, '💡', ['alex', 'mike', 'sara', 'tom']);
  apply('code-3', 0, '😂', ['alex', 'sara', 'mike', 'emily']);
  apply('dm-alex', 0, '👀', ['me']);
  apply('dm-alex', 1, '👍', ['alex', 'me']);
  apply('dm-sara', 2, '🎨', ['me', 'emily', 'alex']);
  apply('dm-sara', 2, '✨', ['me']);
}

/**
 * Estado de arranque.
 *
 * **Vacío a propósito.** Antes devolvía ocho usuarios inventados, cuatro
 * servidores y seis conversaciones con mensajes falsos, y ese era el estado
 * con el que arrancaba todo el mundo: la app enseñaba amigos, mensajes y
 * servidores que no existían. Quien entra sin sesión no tiene que ver nada
 * que no haya creado él; quien entra con sesión recibe lo suyo desde Supabase.
 *
 * `demo: true` mantiene las conversaciones de ejemplo disponibles para
 * pruebas y para mirar el diseño, pero nunca en el camino normal.
 */
export function createInitialState(options: { demo?: boolean } = {}): AppState {
  if (!options.demo) {
    return {
      version: STATE_VERSION,
      profile: { name: '', handle: '', avatar: null, banner: null },
      theme: 'default',
      servers: [],
      users: {},
      dms: [],
      messages: {},
      readAt: {},
      activeServerId: '',
      friends: [],
      friendRequests: [],
      friendOutgoing: [],
    };
  }

  const messages = createSeedMessages();
  seedReactions(messages);

  return {
    version: STATE_VERSION,
    profile: { name: 'JohnDoe', handle: 'elsanchezok', avatar: null, banner: null },
    theme: 'default',
    servers: createServers(),
    users: createUsers(),
    dms: createDms(),
    messages,
    friends: [],
    friendRequests: [],
    friendOutgoing: [],
    readAt: {},
    activeServerId: 'srv-code',
  };
}
