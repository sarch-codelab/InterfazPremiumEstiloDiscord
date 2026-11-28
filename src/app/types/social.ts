/**
 * Tipos de la capa "gamer": búsqueda de grupo, torneos y seguridad.
 * Separados del núcleo de chat para que este último siga siendo pequeño.
 */

export type GameId = 'valorant' | 'cs2' | 'freefire' | 'fortnite' | 'lol' | 'rocket' | 'minecraft';
export type Region = 'latam' | 'na' | 'eu' | 'asia';

export interface GameInfo {
  id: GameId;
  name: string;
  short: string;
  accent: string;
  /** Tamaño de equipo típico, para prellenar cupos. */
  teamSize: number;
}

export const GAMES: GameInfo[] = [
  { id: 'valorant', name: 'Valorant', short: 'VAL', accent: '#FF4655', teamSize: 5 },
  { id: 'cs2', name: 'Counter-Strike 2', short: 'CS2', accent: '#F5A623', teamSize: 5 },
  { id: 'freefire', name: 'Free Fire', short: 'FF', accent: '#FF7A00', teamSize: 4 },
  { id: 'fortnite', name: 'Fortnite', short: 'FN', accent: '#8B5CF6', teamSize: 4 },
  { id: 'lol', name: 'League of Legends', short: 'LoL', accent: '#0AC8B9', teamSize: 5 },
  { id: 'rocket', name: 'Rocket League', short: 'RL', accent: '#2E7CF6', teamSize: 3 },
  { id: 'minecraft', name: 'Minecraft', short: 'MC', accent: '#4CAF50', teamSize: 4 },
];

export const REGION_LABEL: Record<Region, string> = {
  latam: 'LATAM',
  na: 'Norteamérica',
  eu: 'Europa',
  asia: 'Asia',
};

export function gameInfo(id: string): GameInfo {
  return GAMES.find((g) => g.id === id) ?? { id: 'valorant', name: id, short: '?', accent: '#7C5CFF', teamSize: 5 };
}

/* -------------------------------------------------------------------------- */
/* LFG                                                                        */
/* -------------------------------------------------------------------------- */

export interface LfgMember {
  userId: string;
  name: string;
  handle: string;
  accent: string;
}

export interface LfgPost {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorAccent: string;
  game: string;
  region: Region;
  rank: string;
  rolesNeeded: string[];
  slots: number;
  filled: number;
  note: string;
  /** Timestamp de cuándo quieren jugar. */
  startsAt: number;
  createdAt: number;
  members: LfgMember[];
  status: 'open' | 'full' | 'closed' | 'expired';
  /** El autor es el usuario local. */
  mine?: boolean;
}

/* -------------------------------------------------------------------------- */
/* Torneos                                                                    */
/* -------------------------------------------------------------------------- */

export interface Team {
  id: string;
  name: string;
  seed: number;
  players: string[];
  accent: string;
}

export interface Match {
  id: string;
  round: number;
  slot: number;
  teamAId: string | null;
  teamBId: string | null;
  scoreA: number | null;
  scoreB: number | null;
  status: 'pending' | 'live' | 'done';
  scheduledAt: number | null;
}

export interface Tournament {
  id: string;
  name: string;
  game: string;
  format: 'single_elim' | 'double_elim' | 'round_robin';
  teamSize: number;
  maxTeams: number;
  teams: Team[];
  matches: Match[];
  startsAt: number;
  status: 'draft' | 'open' | 'running' | 'finished';
  prize: string;
  mine?: boolean;
}

/* -------------------------------------------------------------------------- */
/* Seguridad                                                                  */
/* -------------------------------------------------------------------------- */

export type ReportReason = 'harassment' | 'spam' | 'scam' | 'csam' | 'other';

export const REPORT_REASON_LABEL: Record<ReportReason, string> = {
  harassment: 'Acoso o amenazas',
  spam: 'Spam',
  scam: 'Estafa o enlace malicioso',
  csam: 'Contenido sexual con menores',
  other: 'Otro',
};

export interface SafetyReport {
  id: string;
  targetName: string;
  reason: ReportReason;
  details: string;
  createdAt: number;
  status: 'open' | 'reviewing' | 'actioned';
}

export type DmPolicy = 'everyone' | 'friends' | 'nobody';

export const DM_POLICY_LABEL: Record<DmPolicy, string> = {
  everyone: 'Cualquiera',
  friends: 'Solo amigos',
  nobody: 'Nadie',
};

export interface SafetySettings {
  /** Menor de edad: activa protecciones reforzadas. */
  minor: boolean;
  dmPolicy: DmPolicy;
  /** Avisar antes de abrir enlaces sospechosos. */
  warnLinks: boolean;
  /** Confirmar antes de mostrar imágenes de gente desconocida. */
  blurUnknownMedia: boolean;
  /** Ocultar el estado "en línea" a desconocidos. */
  hidePresence: boolean;
}

/* -------------------------------------------------------------------------- */
/* Perfil de jugador                                                          */
/* -------------------------------------------------------------------------- */

export interface GamerProfile {
  mainGame: string;
  rank: string;
  roles: string[];
  region: Region;
  /** Horario habitual, para el matchmaking. */
  schedule: 'morning' | 'afternoon' | 'evening' | 'night' | 'any';
  bio: string;
  /** Buscar equipo activamente. */
  lookingForTeam: boolean;
}

export const SCHEDULE_LABEL: Record<GamerProfile['schedule'], string> = {
  morning: 'Mañanas',
  afternoon: 'Tardes',
  evening: 'Noches',
  night: 'Madrugada',
  any: 'Cualquier hora',
};
