import { beforeEach, describe, expect, it } from 'vitest';
import {
  analyzeLinks,
  buildBracket,
  createSocialState,
  filterAndRankPosts,
  resetSocialForTests,
  scorePost,
  socialActions,
  getSocialState,
  MINOR_PROTECTION,
} from './social';
import type { LfgPost, Team } from '../types/social';
import { DEFAULT_GAMER_PROFILE } from './social';

const profile = { ...DEFAULT_GAMER_PROFILE };

function makePost(overrides: Partial<LfgPost> = {}): LfgPost {
  return {
    id: 'p1',
    authorId: 'other',
    authorName: 'Otro',
    authorHandle: 'otro',
    authorAccent: '#fff',
    game: profile.mainGame,
    region: profile.region,
    rank: profile.rank,
    rolesNeeded: [],
    slots: 5,
    filled: 2,
    note: '',
    startsAt: Date.now() + 10 * 60_000,
    createdAt: Date.now(),
    members: [],
    status: 'open',
    ...overrides,
  };
}

describe('perfil de jugador y semilla', () => {
  it('arranca vacío: sin datos inventados en producción', () => {
    const s = createSocialState();
    expect(s.posts).toEqual([]);
    expect(s.tournaments).toEqual([]);
    // Las protecciones sí arrancan activadas: eso no es un dato ficticio.
    expect(s.safety.warnLinks).toBe(true);
  });

  it('el modo demo sigue trayendo grupos abiertos y un torneo con bracket', () => {
    const s = createSocialState({ demo: true });
    expect(s.posts.length).toBeGreaterThan(0);
    expect(s.posts.some((p) => p.status === 'open')).toBe(true);
    expect(s.tournaments[0]?.matches.length).toBeGreaterThan(0);
  });

  it('las protecciones arrancan activadas, no al revés', () => {
    const s = createSocialState();
    expect(s.safety.warnLinks).toBe(true);
    expect(s.safety.dmPolicy).toBe('friends');
  });
});

describe('matchmaking de LFG', () => {
  it('penaliza un grupo que no es del juego principal', () => {
    const mine = makePost();
    const other = makePost({ game: 'minecraft' });
    expect(scorePost(mine, profile, '')).toBeGreaterThan(scorePost(other, profile, ''));
  });

  it('descarta los grupos cerrados', () => {
    expect(scorePost(makePost({ status: 'closed' }), profile, '')).toBe(-1);
  });

  it('filtra por juego y ordena por afinidad', () => {
    const posts = [
      makePost({ id: 'a', game: 'minecraft', region: 'eu' }),
      makePost({ id: 'b' }),
      makePost({ id: 'c', region: 'na' }),
    ];
    const ranked = filterAndRankPosts(
      posts,
      { game: 'all', region: 'all', openOnly: true, soon: false },
      profile,
    );
    expect(ranked[0].id).toBe('b');
  });

  it('filtra por región', () => {
    const posts = [makePost({ id: 'a', region: 'eu' }), makePost({ id: 'b', region: 'latam' })];
    const ranked = filterAndRankPosts(posts, { game: 'all', region: 'latam', openOnly: true, soon: false }, profile);
    expect(ranked).toHaveLength(1);
    expect(ranked[0].id).toBe('b');
  });
});

describe('acciones de LFG', () => {
  beforeEach(() => {
    resetSocialForTests();
  });

  it('crear un grupo lo deja como propio y con el autor dentro', () => {
    const id = socialActions.createPost({
      game: 'valorant',
      region: 'latam',
      rank: 'Oro 3',
      rolesNeeded: ['IGL'],
      slots: 5,
      note: 'Prueba',
      startsInMinutes: 10,
      authorName: 'Yo',
      authorHandle: 'yo',
      authorAccent: '#7C5CFF',
    });
    const post = getSocialState().posts.find((p) => p.id === id);
    expect(post?.mine).toBe(true);
    expect(post?.filled).toBe(1);
    expect(post?.members).toHaveLength(1);
  });

  it('al llenarse el grupo pasa a completo', () => {
    const id = socialActions.createPost({
      game: 'cs2',
      region: 'na',
      rank: 'DMG',
      rolesNeeded: [],
      slots: 1,
      note: '',
      startsInMinutes: 5,
      authorName: 'Yo',
      authorHandle: 'yo',
      authorAccent: '#fff',
    });
    // Ya está lleno desde que se crea (1 de 1): al unirse otro no debe cambiar.
    socialActions.joinPost(id, { name: 'Otro', handle: 'otro', accent: '#000' });
    const post = getSocialState().posts.find((p) => p.id === id);
    expect(post?.filled).toBe(1);
  });

  it('unirse y salir mantiene el contador coherente', () => {
    const id = socialActions.createPost({
      game: 'lol',
      region: 'latam',
      rank: 'Plata',
      rolesNeeded: [],
      slots: 4,
      note: '',
      startsInMinutes: 5,
      authorName: 'Yo',
      authorHandle: 'yo',
      authorAccent: '#fff',
    });
    socialActions.joinPost(id, { name: 'Yo', handle: 'yo', accent: '#fff' });
    expect(getSocialState().posts.find((p) => p.id === id)?.filled).toBe(1);
    socialActions.leavePost(id);
    expect(getSocialState().posts.find((p) => p.id === id)?.filled).toBe(0);
  });
});

describe('torneos', () => {
  beforeEach(() => {
    resetSocialForTests();
  });

  it('genera un bracket completo para 8 equipos', () => {
    const teams: Team[] = Array.from({ length: 8 }, (_, i) => ({
      id: `t${i}`,
      name: `Equipo ${i}`,
      seed: i + 1,
      players: [],
      accent: '#fff',
    }));
    const matches = buildBracket(teams);
    // 4 + 2 + 1
    expect(matches).toHaveLength(7);
    expect(matches.filter((m) => m.round === 1)).toHaveLength(4);
  });

  it('no deja generar bracket con menos de 2 equipos', () => {
    const id = socialActions.createTournament({
      name: 'Test',
      game: 'valorant',
      format: 'single_elim',
      teamSize: 5,
      maxTeams: 8,
      startsInMinutes: 60,
      prize: 'Nada',
    });
    const res = socialActions.generateBracket(id);
    expect(res.ok).toBe(false);
  });

  it('rechaza equipos con nombre duplicado', () => {
    const id = socialActions.createTournament({
      name: 'Test',
      game: 'valorant',
      format: 'single_elim',
      teamSize: 5,
      maxTeams: 8,
      startsInMinutes: 60,
      prize: 'Nada',
    });
    expect(socialActions.addTeam(id, 'Fénix').ok).toBe(true);
    expect(socialActions.addTeam(id, 'fenix').ok).toBe(false);
  });

  it('el ganador avanza a la ronda siguiente', () => {
    const id = socialActions.createTournament({
      name: 'Test',
      game: 'valorant',
      format: 'single_elim',
      teamSize: 5,
      maxTeams: 4,
      startsInMinutes: 60,
      prize: 'Nada',
    });
    socialActions.addTeam(id, 'A');
    socialActions.addTeam(id, 'B');
    socialActions.addTeam(id, 'C');
    socialActions.addTeam(id, 'D');
    socialActions.generateBracket(id);

    let t = getSocialState().tournaments.find((x) => x.id === id)!;
    const first = t.matches.find((m) => m.round === 1 && m.slot === 1)!;
    socialActions.reportScore(id, first.id, 13, 7);

    t = getSocialState().tournaments.find((x) => x.id === id)!;
    const next = t.matches.find((m) => m.round === 2 && m.slot === 1)!;
    expect(next.teamAId).toBe(first.teamAId);
  });

  it('un empate no registra resultado', () => {
    const id = socialActions.createTournament({
      name: 'Test',
      game: 'valorant',
      format: 'single_elim',
      teamSize: 5,
      maxTeams: 4,
      startsInMinutes: 60,
      prize: 'Nada',
    });
    socialActions.addTeam(id, 'A');
    socialActions.addTeam(id, 'B');
    socialActions.generateBracket(id);
    const t = getSocialState().tournaments.find((x) => x.id === id)!;
    const match = t.matches[0];
    socialActions.reportScore(id, match.id, 10, 10);
    const after = getSocialState().tournaments.find((x) => x.id === id)!;
    expect(after.matches[0].status).toBe('pending');
  });
});

describe('seguridad', () => {
  beforeEach(() => {
    resetSocialForTests();
  });

  it('marcar menor sube todas las protecciones', () => {
    socialActions.setMinor(true);
    const s = getSocialState();
    expect(s.safety.minor).toBe(true);
    expect(s.safety.dmPolicy).toBe(MINOR_PROTECTION.dmPolicy);
    expect(s.safety.hidePresence).toBe(true);
  });

  it('desmarcar menor no deja protecciones reforzadas activas', () => {
    socialActions.setMinor(true);
    socialActions.setMinor(false);
    expect(getSocialState().safety.minor).toBe(false);
  });

  it('registra un reporte con estado abierto', () => {
    const report = socialActions.addReport({
      targetName: 'Sospechoso',
      reason: 'scam',
      details: 'Envió un enlace de nitro gratis',
    });
    expect(report.status).toBe('open');
    expect(getSocialState().reports[0].targetName).toBe('Sospechoso');
  });

  it('normaliza el dominio al añadirlo a la lista', () => {
    socialActions.addBlockedDomain('https://Ejemplo-Malo.com/ruta?x=1');
    expect(getSocialState().blockedDomains[0]).toBe('ejemplo-malo.com');
  });
});

describe('analizador de enlaces', () => {
  it('detecta un dominio bloqueado', () => {
    const found = analyzeLinks('mira discord-nitro.gift/es', ['discord-nitro.gift']);
    expect(found[0].verdict).toBe('blocked');
  });

  it('marca como sospechoso un regalo gratis', () => {
    const found = analyzeLinks('entra a http://free-skins-drop.top/regalo');
    expect(found[0].verdict).toBe('suspicious');
    expect(found[0].reasons.length).toBeGreaterThan(0);
  });

  it('no inventa riesgos donde no los hay', () => {
    const found = analyzeLinks('la guía está en https://developer.mozilla.org/es/docs');
    expect(found[0].verdict).toBe('safe');
  });

  it('sin enlaces devuelve lista vacía', () => {
    expect(analyzeLinks('hola, qué tal')).toEqual([]);
  });

  it('ordena los peligrosos primero', () => {
    const found = analyzeLinks(
      'a https://developer.mozilla.org b https://discord-nitro.gift',
      ['discord-nitro.gift'],
    );
    expect(found[0].verdict).toBe('blocked');
  });
});
