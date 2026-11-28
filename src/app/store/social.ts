/**
 * Store de la capa gamer: LFG, torneos, seguridad y perfil de jugador.
 *
 * Independiente del store del chat a propósito: son dominios distintos y así
 * el núcleo de mensajería sigue sin dependencias nuevas. Ambos comparten el
 * mismo patrón (useSyncExternalStore + localStorage con debounce).
 *
 * En modo backend, el estado local es la caché; el servidor manda.
 */

import { useSyncExternalStore } from 'react';
import type {
  DmPolicy,
  GamerProfile,
  LfgPost,
  Match,
  Region,
  ReportReason,
  SafetyReport,
  SafetySettings,
  Team,
  Tournament,
} from '../types/social';
import { gameInfo } from '../types/social';
import { safeGetItem, safeSetItem, OWN_USER_ID } from './store';
import { APP_NAME } from '../lib/brand';

// Misma razón que en `seed.ts`: clave nueva para no arrastrar el estado con
// equipos y torneos inventados que quedó guardado en los navegadores.
export const SOCIAL_KEY = 'ryvak-social-state';
export const SOCIAL_VERSION = 3;

export interface SocialState {
  version: number;
  profile: GamerProfile;
  posts: LfgPost[];
  tournaments: Tournament[];
  safety: SafetySettings;
  reports: SafetyReport[];
  blockedDomains: string[];
}

/* -------------------------------------------------------------------------- */
/* Seguridad por defecto                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Reglas de proteccion activadas de fabrica. Un producto para gamers con
 * menores a bordo no puede empezar con todo abierto: los valores por defecto
 * son los seguros.
 */
export const SAFE_DEFAULTS: SafetySettings = {
  minor: false,
  dmPolicy: 'friends',
  warnLinks: true,
  blurUnknownMedia: true,
  hidePresence: false,
};

/** Umbral de edad a partir del cual se activan las protecciones reforzadas. */
export const MINOR_PROTECTION: SafetySettings = {
  minor: true,
  dmPolicy: 'friends',
  warnLinks: true,
  blurUnknownMedia: true,
  hidePresence: true,
};

export const DEFAULT_GAMER_PROFILE: GamerProfile = {
  mainGame: 'valorant',
  rank: 'Platino 2',
  roles: ['Duelista'],
  region: 'latam',
  schedule: 'night',
  bio: 'Buscando squad fijo para ranked en las noches.',
  lookingForTeam: false,
};

/* -------------------------------------------------------------------------- */
/* Semilla                                                                    */
/* -------------------------------------------------------------------------- */

const now = Date.now();
const inMinutes = (m: number) => now + m * 60_000;

function seedPosts(): LfgPost[] {
  return [
    {
      id: 'lfg-1',
      authorId: 'david',
      authorName: 'DavidPM',
      authorHandle: 'davidpm',
      authorAccent: '#F04452',
      game: 'valorant',
      region: 'latam',
      rank: 'Ascendente 1',
      rolesNeeded: ['Controlador', 'Centinela'],
      slots: 5,
      filled: 3,
      note: 'Ranked tranquilo, sin toxicidad. Discord obligatorio para callouts.',
      startsAt: inMinutes(45),
      createdAt: now - 12 * 60_000,
      members: [
        { userId: 'david', name: 'DavidPM', handle: 'davidpm', accent: '#F04452' },
        { userId: 'tom', name: 'TomOps', handle: 'tomops', accent: '#6B6B78' },
        { userId: 'mike', name: 'MikeCode', handle: 'mikecode', accent: '#F5B324' },
      ],
      status: 'open',
    },
    {
      id: 'lfg-2',
      authorId: 'sara',
      authorName: 'SaraDesign',
      authorHandle: 'saradesign',
      authorAccent: '#9D6BFF',
      game: 'cs2',
      region: 'latam',
      rank: 'Faceit 6',
      rolesNeeded: ['Entry', 'AWP'],
      slots: 5,
      filled: 4,
      note: 'Premier, 5 wins. Necesitamos AWP que sepa de economía.',
      startsAt: inMinutes(15),
      createdAt: now - 4 * 60_000,
      members: [
        { userId: 'sara', name: 'SaraDesign', handle: 'saradesign', accent: '#9D6BFF' },
        { userId: 'alex', name: 'AlexDev', handle: 'alexdev', accent: '#9D6BFF' },
        { userId: 'emily', name: 'EmilyUI', handle: 'emilyui', accent: '#A3F51E' },
        { userId: 'lisa', name: 'LisaQA', handle: 'lisaqa', accent: '#7C3AED' },
      ],
      status: 'open',
    },
    {
      id: 'lfg-3',
      authorId: 'emily',
      authorName: 'EmilyUI',
      authorHandle: 'emilyui',
      authorAccent: '#A3F51E',
      game: 'freefire',
      region: 'latam',
      rank: 'Heroico',
      rolesNeeded: ['Rusher'],
      slots: 4,
      filled: 4,
      note: 'Squad completa, aviso para la próxima.',
      startsAt: inMinutes(120),
      createdAt: now - 40 * 60_000,
      members: [
        { userId: 'emily', name: 'EmilyUI', handle: 'emilyui', accent: '#A3F51E' },
        { userId: 'sara', name: 'SaraDesign', handle: 'saradesign', accent: '#9D6BFF' },
        { userId: 'mike', name: 'MikeCode', handle: 'mikecode', accent: '#F5B324' },
        { userId: 'tom', name: 'TomOps', handle: 'tomops', accent: '#6B6B78' },
      ],
      status: 'full',
    },
  ];
}

function seedTeams(): Team[] {
  return [
    { id: 't-1', name: 'Aurora Esports', seed: 1, players: ['DavidPM', 'TomOps', 'MikeCode', 'AlexDev', 'EmilyUI'], accent: '#7C3AED' },
    { id: 't-2', name: 'Nocturnos', seed: 2, players: ['SaraDesign', 'LisaQA', 'Neo', 'Kira', 'Zed'], accent: '#9D6BFF' },
    { id: 't-3', name: 'Vórtex', seed: 3, players: ['Ryu', 'Mika', 'Sol', 'Ivy', 'Gael'], accent: '#F5B324' },
    { id: 't-4', name: 'Cobalto', seed: 4, players: ['Ana', 'Bruno', 'Caro', 'Dani', 'Eli'], accent: '#A3F51E' },
    { id: 't-5', name: 'Fénix', seed: 5, players: ['Fer', 'Gaby', 'Hugo', 'Iris', 'Javi'], accent: '#FF4655' },
    { id: 't-6', name: 'Titanes', seed: 6, players: ['Kai', 'Luna', 'Mauro', 'Nico', 'Omar'], accent: '#A3F51E' },
    { id: 't-7', name: 'Relámpago', seed: 7, players: ['Pau', 'Quique', 'Rafa', 'Sofi', 'Tavo'], accent: '#F5B324' },
    { id: 't-8', name: 'Abismo', seed: 8, players: ['Uli', 'Val', 'Willy', 'Xime', 'Yago'], accent: '#9D6BFF' },
  ];
}

/** Genera el bracket de eliminación directa con 8 equipos. */
export function buildBracket(teams: Team[]): Match[] {
  const matches: Match[] = [];
  const rounds = Math.log2(Math.max(teams.length, 2));
  for (let round = 1; round <= rounds; round += 1) {
    const slots = teams.length / 2 ** round;
    for (let slot = 1; slot <= slots; slot += 1) {
      const isFirst = round === 1;
      matches.push({
        id: `m-${round}-${slot}`,
        round,
        slot,
        teamAId: isFirst ? (teams[(slot - 1) * 2]?.id ?? null) : null,
        teamBId: isFirst ? (teams[(slot - 1) * 2 + 1]?.id ?? null) : null,
        scoreA: null,
        scoreB: null,
        status: 'pending',
        scheduledAt: null,
      });
    }
  }
  return matches;
}

function seedTournaments(): Tournament[] {
  const teams = seedTeams();
  return [
    {
      id: 'trn-1',
      name: `Copa ${APP_NAME} — Split 1`,
      game: 'valorant',
      format: 'single_elim',
      teamSize: 5,
      maxTeams: 8,
      teams,
      matches: buildBracket(teams),
      startsAt: inMinutes(180),
      status: 'open',
      prize: 'Skin bundle + 50 USD',
      mine: false,
    },
  ];
}

/**
 * Estado social de arranque.
 *
 * Vacío por defecto. Antes sembraba ocho equipos con nombres inventados, un
 * torneo ya montado y publicaciones de LFG de gente que no existe: era lo
 * primero que aparecía al abrir Torneos o Buscar grupo. Con `demo: true` se
 * cargan esos datos, y eso es lo que usan las pruebas y las capturas.
 */
export function createSocialState(options: { demo?: boolean } = {}): SocialState {
  const base: SocialState = {
    version: SOCIAL_VERSION,
    profile: { ...DEFAULT_GAMER_PROFILE },
    posts: [],
    tournaments: [],
    safety: { ...SAFE_DEFAULTS },
    reports: [],
    blockedDomains: ['discord-nitro.gift', 'steamcommunity-gift.com', 'free-rux.net', 'free-robux.net'],
  };
  if (!options.demo) return base;
  return { ...base, posts: seedPosts(), tournaments: seedTournaments() };
}

/* -------------------------------------------------------------------------- */
/* Carga y persistencia                                                       */
/* -------------------------------------------------------------------------- */

function load(): SocialState {
  const raw = safeGetItem(SOCIAL_KEY);
  if (!raw) return createSocialState();
  try {
    const parsed = JSON.parse(raw) as SocialState;
    if (parsed?.version !== SOCIAL_VERSION) return createSocialState();
    return { ...createSocialState(), ...parsed };
  } catch {
    return createSocialState();
  }
}

let state: SocialState = load();
const listeners = new Set<() => void>();
let persistTimer: number | undefined;

function persist() {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = window.setTimeout(() => {
    safeSetItem(SOCIAL_KEY, JSON.stringify(state));
  }, 250);
}

function setState(updater: (prev: SocialState) => SocialState) {
  state = updater(state);
  persist();
  listeners.forEach((l) => l());
}

export function subscribeSocial(callback: () => void): () => void {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

export function getSocialState(): SocialState {
  return state;
}

export function useSocialState(): SocialState {
  return useSyncExternalStore(subscribeSocial, getSocialState, getSocialState);
}

export function resetSocialForTests(options: { demo?: boolean } = {}): void {
  state = createSocialState(options);
  listeners.forEach((l) => l());
}

/* -------------------------------------------------------------------------- */
/* LFG — matchmaking                                                          */
/* -------------------------------------------------------------------------- */

export interface LfgFilters {
  game: string | 'all';
  region: Region | 'all';
  /** Solo grupos con cupo libre. */
  openOnly: boolean;
  /** Solo la próxima hora / hoy. */
  soon: boolean;
}

/**
 * Puntuación de afinidad. No es un algoritmo mágico: es lo que un jugador
 * mira de verdad al elegir squad — mismo juego, misma región (lag), rango
 * parecido, cupo libre y que empiece pronto.
 */
export function scorePost(post: LfgPost, profile: GamerProfile, query: string): number {
  if (post.status !== 'open') return -1;
  let score = 0;
  if (post.game === profile.mainGame) score += 40;
  if (post.region === profile.region) score += 25;
  const rankMatch = post.rank.toLowerCase().split(/\s+/)[0];
  const myRank = profile.rank.toLowerCase().split(/\s+/)[0];
  if (rankMatch && myRank && rankMatch === myRank) score += 15;
  if (post.rolesNeeded.some((r) => profile.roles.includes(r))) score += 10;
  const minutesToStart = (post.startsAt - Date.now()) / 60_000;
  if (minutesToStart >= 0 && minutesToStart <= 60) score += 10;
  if (post.slots - post.filled === 1) score += 5;
  if (query) {
    const haystack = `${post.game} ${post.note} ${post.rank} ${post.authorName}`.toLowerCase();
    if (!haystack.includes(query.toLowerCase())) return -1;
  }
  return score;
}

export function filterAndRankPosts(
  posts: LfgPost[],
  filters: LfgFilters,
  profile: GamerProfile,
  query = '',
): LfgPost[] {
  return posts
    .filter((p) => (filters.game === 'all' ? true : p.game === filters.game))
    .filter((p) => (filters.region === 'all' ? true : p.region === filters.region))
    .filter((p) => (filters.openOnly ? p.status === 'open' : true))
    .filter((p) => (filters.soon ? p.startsAt - Date.now() <= 3_600_000 : true))
    .map((p) => ({ post: p, score: scorePost(p, profile, query) }))
    .filter(({ score }) => score >= 0)
    .sort((a, b) => b.score - a.score || a.post.startsAt - b.post.startsAt)
    .map(({ post }) => post);
}

/* -------------------------------------------------------------------------- */
/* Acciones                                                                   */
/* -------------------------------------------------------------------------- */

export interface NewLfgInput {
  game: string;
  region: Region;
  rank: string;
  rolesNeeded: string[];
  slots: number;
  note: string;
  startsInMinutes: number;
  authorName: string;
  authorHandle: string;
  authorAccent: string;
}

export const socialActions = {
  updateProfile(patch: Partial<GamerProfile>) {
    setState((s) => ({ ...s, profile: { ...s.profile, ...patch } }));
  },

  createPost(input: NewLfgInput): string {
    const id = `lfg-${Date.now()}`;
    const post: LfgPost = {
      id,
      authorId: OWN_USER_ID,
      authorName: input.authorName,
      authorHandle: input.authorHandle,
      authorAccent: input.authorAccent,
      game: input.game,
      region: input.region,
      rank: input.rank,
      rolesNeeded: input.rolesNeeded,
      slots: Math.max(1, Math.min(20, input.slots)),
      filled: 1,
      note: input.note,
      startsAt: Date.now() + input.startsInMinutes * 60_000,
      createdAt: Date.now(),
      members: [
        { userId: OWN_USER_ID, name: input.authorName, handle: input.authorHandle, accent: input.authorAccent },
      ],
      status: 'open',
      mine: true,
    };
    setState((s) => ({ ...s, posts: [post, ...s.posts] }));
    return id;
  },

  joinPost(postId: string, me: { name: string; handle: string; accent: string }) {
    setState((s) => ({
      ...s,
      posts: s.posts.map((p) => {
        if (p.id !== postId || p.status !== 'open') return p;
        if (p.members.some((m) => m.userId === OWN_USER_ID)) return p;
        const filled = p.filled + 1;
        return {
          ...p,
          filled,
          status: filled >= p.slots ? 'full' : 'open',
          members: [...p.members, { userId: OWN_USER_ID, name: me.name, handle: me.handle, accent: me.accent }],
        };
      }),
    }));
  },

  leavePost(postId: string) {
    setState((s) => ({
      ...s,
      posts: s.posts.map((p) => {
        if (p.id !== postId || !p.members.some((m) => m.userId === OWN_USER_ID)) return p;
        const filled = Math.max(0, p.filled - 1);
        return {
          ...p,
          filled,
          status: filled >= p.slots ? 'full' : 'open',
          members: p.members.filter((m) => m.userId !== OWN_USER_ID),
        };
      }),
    }));
  },

  closePost(postId: string) {
    setState((s) => ({
      ...s,
      posts: s.posts.map((p) => (p.id === postId ? { ...p, status: 'closed' } : p)),
    }));
  },

  deletePost(postId: string) {
    setState((s) => ({ ...s, posts: s.posts.filter((p) => p.id !== postId) }));
  },

  /* --------------------------- torneos --------------------------------- */

  createTournament(input: {
    name: string;
    game: string;
    format: Tournament['format'];
    teamSize: number;
    maxTeams: number;
    startsInMinutes: number;
    prize: string;
  }): string {
    const id = `trn-${Date.now()}`;
    const tournament: Tournament = {
      id,
      name: input.name,
      game: input.game,
      format: input.format,
      teamSize: input.teamSize,
      maxTeams: input.maxTeams,
      teams: [],
      matches: [],
      startsAt: Date.now() + input.startsInMinutes * 60_000,
      status: 'open',
      prize: input.prize,
      mine: true,
    };
    setState((s) => ({ ...s, tournaments: [tournament, ...s.tournaments] }));
    return id;
  },

  addTeam(tournamentId: string, teamName: string): { ok: boolean; error?: string } {
    const tournament = state.tournaments.find((t) => t.id === tournamentId);
    if (!tournament) return { ok: false, error: 'Torneo no encontrado' };
    if (tournament.teams.length >= tournament.maxTeams) {
      return { ok: false, error: 'El torneo está completo' };
    }
    const clean = teamName.trim();
    if (!clean) return { ok: false, error: 'El equipo necesita un nombre' };
    // Comparacion sin acentos ni mayusculas: "Fénix" y "fenix" son el mismo equipo.
    const normalize = (value: string) =>
      value
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();
    if (tournament.teams.some((t) => normalize(t.name) === normalize(clean))) {
      return { ok: false, error: 'Ya existe un equipo con ese nombre' };
    }
    const accents = ['#7C3AED', '#9D6BFF', '#F5B324', '#A3F51E', '#FF4655', '#A3F51E', '#F5B324', '#9D6BFF'];
    const team: Team = {
      id: `team-${Date.now()}`,
      name: clean,
      seed: tournament.teams.length + 1,
      players: [],
      accent: accents[tournament.teams.length % accents.length],
    };
    setState((s) => ({
      ...s,
      tournaments: s.tournaments.map((t) =>
        t.id === tournamentId ? { ...t, teams: [...t.teams, team] } : t,
      ),
    }));
    return { ok: true };
  },

  removeTeam(tournamentId: string, teamId: string) {
    setState((s) => ({
      ...s,
      tournaments: s.tournaments.map((t) =>
        t.id === tournamentId
          ? { ...t, teams: t.teams.filter((team) => team.id !== teamId) }
          : t,
      ),
    }));
  },

  /** Genera el bracket. Requiere al menos 2 equipos. */
  generateBracket(tournamentId: string): { ok: boolean; error?: string } {
    const tournament = state.tournaments.find((t) => t.id === tournamentId);
    if (!tournament) return { ok: false, error: 'Torneo no encontrado' };
    if (tournament.teams.length < 2) {
      return { ok: false, error: 'Necesitas al menos 2 equipos para generar el bracket' };
    }
    setState((s) => ({
      ...s,
      tournaments: s.tournaments.map((t) =>
        t.id === tournamentId
          ? {
              ...t,
              teams: t.teams.map((team, i) => ({ ...team, seed: i + 1 })),
              matches: buildBracket(t.teams),
              status: 'running',
            }
          : t,
      ),
    }));
    return { ok: true };
  },

  /** Registra el resultado y avanza al ganador a la ronda siguiente. */
  reportScore(tournamentId: string, matchId: string, scoreA: number, scoreB: number) {
    setState((s) => {
      const tournaments = s.tournaments.map((t) => {
        if (t.id !== tournamentId) return t;
        if (scoreA === scoreB) return t;

        const winnerId = scoreA > scoreB ? findTeamId(t, matchId, 'a') : findTeamId(t, matchId, 'b');
        const match = t.matches.find((m) => m.id === matchId);
        if (!match || !winnerId) return t;

        const matches: Match[] = t.matches.map((m) =>
          m.id === matchId ? { ...m, scoreA, scoreB, status: 'done' as const } : m,
        );

        // Avance: id de la ronda siguiente.
        const nextRound = match.round + 1;
        const nextSlot = Math.ceil(match.slot / 2);
        const target = matches.find((m) => m.round === nextRound && m.slot === nextSlot);
        if (target) {
          const isA = match.slot % 2 === 1;
          const idx = matches.findIndex((m) => m.id === target.id);
          matches[idx] = isA ? { ...target, teamAId: winnerId } : { ...target, teamBId: winnerId };
        }

        const maxRound = Math.max(...matches.map((m) => m.round));
        const finished = matches
          .filter((m) => m.round === maxRound)
          .every((m) => m.status === 'done');

        return {
          ...t,
          matches,
          status: finished ? ('finished' as const) : ('running' as const),
        };
      });
      return { ...s, tournaments };
    });
  },

  /* -------------------------- seguridad -------------------------------- */

  /**
   * Al marcar a alguien como menor, las protecciones suben de nivel solas.
   * No es un interruptor decorativo: cambia DM, presencia e imágenes.
   */
  setMinor(minor: boolean) {
    setState((s) => ({
      ...s,
      safety: minor ? { ...s.safety, ...MINOR_PROTECTION, minor: true } : { ...s.safety, minor: false },
    }));
  },

  updateSafety(patch: Partial<SafetySettings>) {
    setState((s) => ({ ...s, safety: { ...s.safety, ...patch } }));
  },

  setDmPolicy(dmPolicy: DmPolicy) {
    setState((s) => ({ ...s, safety: { ...s.safety, dmPolicy } }));
  },

  addReport(input: { targetName: string; reason: ReportReason; details: string }): SafetyReport {
    const report: SafetyReport = {
      id: `rep-${Date.now()}`,
      targetName: input.targetName,
      reason: input.reason,
      details: input.details,
      createdAt: Date.now(),
      status: 'open',
    };
    setState((s) => ({ ...s, reports: [report, ...s.reports] }));
    return report;
  },

  addBlockedDomain(domain: string) {
    const clean = domain.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (!clean) return;
    setState((s) =>
      s.blockedDomains.includes(clean)
        ? s
        : { ...s, blockedDomains: [clean, ...s.blockedDomains] },
    );
  },
};

function findTeamId(t: Tournament, matchId: string, side: 'a' | 'b'): string | null {
  const m = t.matches.find((x) => x.id === matchId);
  if (!m) return null;
  return side === 'a' ? m.teamAId : m.teamBId;
}

/* -------------------------------------------------------------------------- */
/* Analizador de enlaces                                                      */
/* -------------------------------------------------------------------------- */

const URL_PATTERN = /\b((?:https?:\/\/)?(?:[\w-]+\.)+[a-z]{2,}(?:\/[^\s]*)?)\b/gi;

export interface LinkFinding {
  url: string;
  domain: string;
  verdict: 'safe' | 'suspicious' | 'blocked';
  reasons: string[];
}

/** Dominios y patrones de estafa frecuentes en gaming. */
const SUSPICIOUS_PATTERNS: { test: RegExp; reason: string }[] = [
  { test: /nitro|free|gift|regalo|skin|drop|giveaway|airdrop/i, reason: 'Promesa de regalo gratis' },
  { test: /-?(gift|nitro|steam|csgo|robux)\./i, reason: 'Imita una marca conocida' },
  { test: /\.(top|xyz|click|gq|tk|ml|zip|mov)$/i, reason: 'Dominio de bajo costo, habitual en estafas' },
  { test: /^xn--/i, reason: 'Dominio con caracteres internacionales' },
];

/**
 * Revisa los enlaces de un mensaje antes de que el usuario haga clic.
 * Heurística, no un antivirus: avisa, no bloquea la conversación.
 */
export function analyzeLinks(content: string, blockedDomains: string[] = []): LinkFinding[] {
  const found: LinkFinding[] = [];
  const matches = content.match(URL_PATTERN) ?? [];
  for (const raw of matches) {
    const url = raw.startsWith('http') ? raw : `https://${raw}`;
    let domain = '';
    try {
      domain = new URL(url).hostname.replace(/^www\./, '').toLowerCase();
    } catch {
      continue;
    }
    if (!domain.includes('.')) continue;

    const reasons: string[] = [];
    let verdict: LinkFinding['verdict'] = 'safe';

    if (blockedDomains.some((b) => domain === b || domain.endsWith(`.${b}`))) {
      verdict = 'blocked';
      reasons.push('Dominio reportado por la comunidad');
    } else {
      for (const p of SUSPICIOUS_PATTERNS) {
        if (p.test.test(domain)) {
          reasons.push(p.reason);
        }
      }
      // Muchos guiones suelen indicar imitación: steam-community-gift.
      if ((domain.match(/-/g)?.length ?? 0) >= 2) reasons.push('Muchos guiones, imita otra marca');
      if (reasons.length > 0) verdict = 'suspicious';
    }

    if (!found.some((f) => f.domain === domain)) {
      found.push({ url, domain, verdict, reasons });
    }
  }
  // Los peligrosos primero.
  const weight = { blocked: 0, suspicious: 1, safe: 2 };
  return found.sort((a, b) => weight[a.verdict] - weight[b.verdict]);
}

/** Texto del juego para mostrar en la UI. */
export function gameLabel(id: string): string {
  return gameInfo(id).name;
}
