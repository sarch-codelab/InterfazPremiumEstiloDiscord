import { useMemo, useState } from 'react';
import { Check, Crown, Plus, Swords, Trash2, Trophy, Users, X } from 'lucide-react';
import { socialActions, useSocialState } from '../../store/social';
import { GAMES, gameInfo, type Match, type Team, type Tournament } from '../../types/social';
import { IconButton } from '../ui/IconButton';

/** Torneos con brackets reales: sin bots, sin hojas de cálculo. */
export function TournamentsView() {
  const social = useSocialState();
  const [selectedId, setSelectedId] = useState(social.tournaments[0]?.id ?? null);
  const [creating, setCreating] = useState(false);

  const selected = social.tournaments.find((t) => t.id === selectedId) ?? social.tournaments[0] ?? null;

  return (
    <div className="flex-1 min-w-0 flex flex-col bg-(--app-bg-1)">
      <header className="h-12 px-4 flex items-center justify-between border-b border-white/10 flex-shrink-0">
        <div className="flex items-center gap-2">
          <Trophy className="w-5 h-5 text-[#F5B324]" aria-hidden />
          <h1 className="font-display font-bold text-(--app-text) text-sm md:text-base tracking-tight">Torneos</h1>
        </div>
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#7C3AED] text-white text-xs font-semibold hover:bg-[#6B2ED6] transition-colors"
        >
          <Plus className="w-4 h-4" aria-hidden />
          Crear
        </button>
      </header>

      <div className="flex-1 flex min-h-0">
        {/* Lista de torneos: en móvil ocupa la pantalla cuando no hay detalle abierto */}
        <div className="hidden lg:block w-64 flex-shrink-0 border-r border-white/10 overflow-y-auto scrollbar-thin">
          {social.tournaments.length === 0 ? (
            <p className="p-4 text-sm text-(--app-text)/60">Aún no hay torneos. Crea el primero.</p>
          ) : (
            <ul className="p-2 space-y-1">
              {social.tournaments.map((t) => {
                const g = gameInfo(t.game);
                return (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(t.id)}
                      className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors ${
                        selected?.id === t.id ? 'bg-(--app-bg-3)' : 'hover:bg-(--app-bg-2)'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className="w-7 h-7 rounded-md flex items-center justify-center text-[10px] font-black flex-shrink-0"
                          style={{ backgroundColor: `${g.accent}22`, color: g.accent }}
                          aria-hidden
                        >
                          {g.short}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs font-semibold text-(--app-text) truncate">{t.name}</span>
                          <span className="block text-[10px] text-(--app-text)/55">
                            {t.teams.length}/{t.maxTeams} equipos · {statusLabel(t.status)}
                          </span>
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/**
         * Detalle. Se renderiza UNA sola vez: duplicarlo para móvil y
         * escritorio doblaba el DOM y los identificadores, que es justo lo
         * contrario de lo que persigue este producto.
         */}
        <div className="flex-1 min-w-0 overflow-y-auto scrollbar-thin">
          {selected ? <TournamentDetail tournament={selected} /> : <EmptyDetail />}
        </div>
      </div>

      {creating && <CreateTournamentDialog onClose={() => setCreating(false)} />}
    </div>
  );
}

function statusLabel(status: Tournament['status']): string {
  return { draft: 'Borrador', open: 'Inscripción', running: 'En curso', finished: 'Finalizado' }[status];
}

function EmptyDetail() {
  return (
    <div className="h-full flex flex-col items-center justify-center text-center px-6">
      <Trophy className="w-12 h-12 text-(--app-text)/25 mb-3" aria-hidden />
      <p className="text-sm text-(--app-text)/60">Selecciona un torneo para ver el bracket.</p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function TournamentDetail({ tournament }: { tournament: Tournament }) {
  const [teamName, setTeamName] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const game = gameInfo(tournament.game);

  const rounds = useMemo(() => {
    const map = new Map<number, Match[]>();
    for (const m of tournament.matches) {
      const list = map.get(m.round) ?? [];
      list.push(m);
      map.set(m.round, list);
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [tournament.matches]);

  const teamById = useMemo(() => {
    const map = new Map<string, Team>();
    for (const t of tournament.teams) map.set(t.id, t);
    return map;
  }, [tournament.teams]);

  const champion = useMemo(() => {
    if (tournament.status !== 'finished' || rounds.length === 0) return null;
    const finalRound = rounds[rounds.length - 1][1];
    const final = finalRound[0];
    if (!final) return null;
    const winnerId = (final.scoreA ?? 0) > (final.scoreB ?? 0) ? final.teamAId : final.teamBId;
    return winnerId ? teamById.get(winnerId) : null;
  }, [tournament.status, rounds, teamById]);

  const addTeam = () => {
    const res = socialActions.addTeam(tournament.id, teamName);
    if (!res.ok) {
      setMessage(res.error ?? 'No se pudo añadir');
      return;
    }
    setTeamName('');
    setMessage(null);
  };

  const generate = () => {
    const res = socialActions.generateBracket(tournament.id);
    setMessage(res.ok ? null : (res.error ?? null));
  };

  return (
    <div className="p-4 md:p-6 max-w-4xl mx-auto">
      <div className="flex items-start gap-3 mb-4">
        <span
          className="w-12 h-12 rounded-xl flex items-center justify-center text-sm font-black flex-shrink-0"
          style={{ backgroundColor: `${game.accent}22`, color: game.accent }}
          aria-hidden
        >
          {game.short}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-bold text-lg text-(--app-text) leading-tight">{tournament.name}</h2>
          <p className="text-xs text-(--app-text)/60 mt-0.5">
            {game.name} · {tournament.format === 'single_elim' ? 'Eliminación directa' : tournament.format === 'double_elim' ? 'Doble eliminación' : 'Todos contra todos'} · {tournament.teamSize}v{tournament.teamSize}
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            <Pill icon={Trophy} text={tournament.prize} color="#F5B324" />
            <Pill icon={Users} text={`${tournament.teams.length}/${tournament.maxTeams} equipos`} color="#7C3AED" />
            <Pill
              icon={Check}
              text={statusLabel(tournament.status)}
              color={tournament.status === 'finished' ? '#A3F51E' : '#7C3AED'}
            />
          </div>
        </div>
      </div>

      {champion && (
        <div className="rounded-xl bg-gradient-to-r from-[#F5B324]/15 to-transparent border border-[#F5B324]/30 p-4 mb-4 flex items-center gap-3">
          <Crown className="w-6 h-6 text-[#F5B324]" aria-hidden />
          <div>
            <p className="text-[11px] uppercase tracking-wider text-[#F5B324] font-bold">Campeón</p>
            <p className="font-bold text-(--app-text)">{champion.name}</p>
          </div>
        </div>
      )}

      {/* Inscripción de equipos */}
      {tournament.status !== 'finished' && !tournament.matches.length && (
        <section className="rounded-xl bg-(--app-bg-2) border border-white/10 p-4 mb-4">
          <h3 className="font-semibold text-sm text-(--app-text) mb-3">Equipos inscritos</h3>
          <div className="flex gap-2 mb-3">
            <input
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') addTeam();
              }}
              placeholder="Nombre del equipo"
              aria-label="Nombre del equipo"
              className="flex-1 px-3 py-2 rounded-lg bg-(--app-bg-1) border border-white/10 text-sm text-(--app-text) placeholder:text-(--app-text)/40 focus:outline-none focus:border-[#7C3AED]/60"
            />
            <button
              type="button"
              onClick={addTeam}
              disabled={!teamName.trim()}
              className="px-3 py-2 rounded-lg bg-[#7C3AED] text-white text-sm font-semibold hover:bg-[#6B2ED6] disabled:opacity-40 disabled:pointer-events-none"
            >
              Inscribir
            </button>
          </div>

          {message && <p className="text-xs text-[#F04452] mb-2">{message}</p>}

          <ul className="space-y-1">
            {tournament.teams.map((team) => (
              <li key={team.id} className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-(--app-bg-1)">
                <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: team.accent }} aria-hidden />
                <span className="text-sm text-(--app-text) flex-1 truncate">{team.name}</span>
                <span className="text-[10px] text-(--app-text)/40">#{team.seed}</span>
                <IconButton label={`Quitar ${team.name}`} size="sm" onClick={() => socialActions.removeTeam(tournament.id, team.id)}>
                  <Trash2 className="w-3.5 h-3.5" aria-hidden />
                </IconButton>
              </li>
            ))}
          </ul>

          <button
            type="button"
            onClick={generate}
            disabled={tournament.teams.length < 2}
            className="mt-3 w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#A3F51E] text-[#0A0A0B] text-sm font-bold hover:bg-[#8FD916] disabled:opacity-40 disabled:pointer-events-none"
          >
            <Swords className="w-4 h-4" aria-hidden />
            Generar bracket con {tournament.teams.length} equipos
          </button>
        </section>
      )}

      {/* Bracket */}
      {rounds.length > 0 && (
        <section aria-label="Bracket">
          <h3 className="font-semibold text-sm text-(--app-text) mb-3">Bracket</h3>
          <div className="flex gap-3 overflow-x-auto scrollbar-thin pb-3">
            {rounds.map(([round, matches]) => (
              <div key={round} className="flex-shrink-0 w-56">
                <p className="text-[10px] font-bold uppercase tracking-wider text-(--app-text)/50 mb-2">
                  {roundName(round, rounds.length)}
                </p>
                <div className="space-y-2">
                  {matches.map((m) => (
                    <MatchCard key={m.id} match={m} tournamentId={tournament.id} teamById={teamById} />
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-(--app-text)/45 mt-2">
            Toca el marcador de un partido para registrar el resultado. El ganador avanza solo.
          </p>
        </section>
      )}
    </div>
  );
}

function roundName(round: number, total: number): string {
  const fromEnd = total - round;
  if (fromEnd === 0) return 'Final';
  if (fromEnd === 1) return 'Semifinales';
  if (fromEnd === 2) return 'Cuartos';
  return `Ronda ${round}`;
}

function Pill({ icon: Icon, text, color }: { icon: typeof Trophy; text: string; color: string }) {
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold"
      style={{ backgroundColor: `${color}1a`, color }}
    >
      <Icon className="w-3 h-3" aria-hidden />
      {text}
    </span>
  );
}

function MatchCard({
  match,
  tournamentId,
  teamById,
}: {
  match: Match;
  tournamentId: string;
  teamById: Map<string, Team>;
}) {
  const [editing, setEditing] = useState(false);
  const [a, setA] = useState(match.scoreA ?? 0);
  const [b, setB] = useState(match.scoreB ?? 0);

  const teamA = (match.teamAId ? teamById.get(match.teamAId) : null) ?? null;
  const teamB = (match.teamBId ? teamById.get(match.teamBId) : null) ?? null;
  const ready = Boolean(teamA && teamB);

  const save = () => {
    socialActions.reportScore(tournamentId, match.id, a, b);
    setEditing(false);
  };

  return (
    <div
      className={`rounded-lg border p-2 ${
        match.status === 'done' ? 'bg-(--app-bg-2)/60 border-white/5' : 'bg-(--app-bg-2) border-white/10'
      }`}
    >
      <TeamRow team={teamA} score={match.scoreA} winner={match.status === 'done' && (match.scoreA ?? 0) > (match.scoreB ?? 0)} />
      <div className="h-px bg-white/5 my-1" />
      <TeamRow team={teamB} score={match.scoreB} winner={match.status === 'done' && (match.scoreB ?? 0) > (match.scoreA ?? 0)} />

      {!editing && (
        <button
          type="button"
          onClick={() => setEditing(true)}
          disabled={!ready || match.status === 'done'}
          className="mt-1.5 w-full text-[10px] font-semibold py-1 rounded text-(--app-text)/50 hover:text-(--app-text) hover:bg-(--app-bg-3) disabled:opacity-30 disabled:pointer-events-none transition-colors"
        >
          {match.status === 'done' ? 'Resultado registrado' : ready ? 'Registrar resultado' : 'Esperando equipos'}
        </button>
      )}

      {editing && (
        <div className="mt-2 flex items-center gap-1">
          <input
            type="number"
            min={0}
            max={99}
            value={a}
            onChange={(e) => setA(Number(e.target.value) || 0)}
            aria-label="Puntos del primer equipo"
            className="w-12 px-1 py-1 rounded bg-(--app-bg-1) border border-white/10 text-center text-xs text-(--app-text)"
          />
          <span className="text-(--app-text)/40 text-xs">:</span>
          <input
            type="number"
            min={0}
            max={99}
            value={b}
            onChange={(e) => setB(Number(e.target.value) || 0)}
            aria-label="Puntos del segundo equipo"
            className="w-12 px-1 py-1 rounded bg-(--app-bg-1) border border-white/10 text-center text-xs text-(--app-text)"
          />
          <button type="button" onClick={save} className="ml-auto p-1 rounded text-[#A3F51E] hover:bg-[#A3F51E]/15" aria-label="Guardar resultado">
            <Check className="w-3.5 h-3.5" aria-hidden />
          </button>
          <button type="button" onClick={() => setEditing(false)} className="p-1 rounded text-(--app-text)/50 hover:bg-(--app-bg-3)" aria-label="Cancelar">
            <X className="w-3.5 h-3.5" aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}

function TeamRow({ team, score, winner }: { team: Team | null; score: number | null; winner: boolean }) {
  return (
    <div className="flex items-center gap-1.5 py-0.5">
      <span
        className="w-1.5 h-1.5 rounded-full flex-shrink-0"
        style={{ backgroundColor: team?.accent ?? '#4b4b4b' }}
        aria-hidden
      />
      <span
        className={`text-xs flex-1 truncate ${winner ? 'font-bold text-(--app-text)' : team ? 'text-(--app-text)/80' : 'text-(--app-text)/35 italic'}`}
      >
        {team?.name ?? 'Por definir'}
      </span>
      {score !== null && (
        <span className={`text-xs tabular-nums ${winner ? 'font-bold text-[#A3F51E]' : 'text-(--app-text)/50'}`}>{score}</span>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function CreateTournamentDialog({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('');
  const [game, setGame] = useState<string>('valorant');
  const [maxTeams, setMaxTeams] = useState(8);
  const [teamSize, setTeamSize] = useState(5);
  const [prize, setPrize] = useState('');
  const [startsIn, setStartsIn] = useState(60);

  const submit = () => {
    if (!name.trim()) return;
    socialActions.createTournament({
      name: name.trim(),
      game,
      format: 'single_elim',
      teamSize,
      maxTeams,
      startsInMinutes: startsIn,
      prize: prize.trim() || 'Por anunciar',
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby="trn-create-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl bg-(--app-bg-2) border border-white/10 shadow-2xl">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <h2 id="trn-create-title" className="font-bold text-sm text-(--app-text)">
            Crear torneo
          </h2>
          <IconButton label="Cerrar" size="sm" onClick={onClose}>
            <X className="w-4 h-4" aria-hidden />
          </IconButton>
        </div>

        <div className="p-4 space-y-3">
          <label className="block">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-(--app-text)/60 mb-1">
              Nombre
            </span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Copa Nexo — Split 2"
              className="w-full px-3 py-2 rounded-lg bg-(--app-bg-1) border border-white/10 text-sm text-(--app-text) placeholder:text-(--app-text)/40 focus:outline-none focus:border-[#7C3AED]/60"
            />
          </label>

          <label className="block">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-(--app-text)/60 mb-1">
              Juego
            </span>
            <select
              value={game}
              onChange={(e) => setGame(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-(--app-bg-1) border border-white/10 text-sm text-(--app-text) focus:outline-none focus:border-[#7C3AED]/60"
            >
              {GAMES.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-3 gap-2">
            <NumberField label="Equipos" value={maxTeams} onChange={setMaxTeams} min={2} max={32} />
            <NumberField label="Jugadores" value={teamSize} onChange={setTeamSize} min={1} max={10} />
            <NumberField label="En (min)" value={startsIn} onChange={setStartsIn} min={0} max={1440} />
          </div>

          <label className="block">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-(--app-text)/60 mb-1">
              Premio
            </span>
            <input
              value={prize}
              onChange={(e) => setPrize(e.target.value)}
              placeholder="Skin bundle + 50 USD"
              className="w-full px-3 py-2 rounded-lg bg-(--app-bg-1) border border-white/10 text-sm text-(--app-text) placeholder:text-(--app-text)/40 focus:outline-none focus:border-[#7C3AED]/60"
            />
          </label>
        </div>

        <div className="px-4 py-3 border-t border-white/10 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3 py-2 rounded-lg text-sm text-(--app-text)/70 hover:text-(--app-text)">
            Cancelar
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={!name.trim()}
            className="px-4 py-2 rounded-lg bg-[#7C3AED] text-white text-sm font-semibold hover:bg-[#6B2ED6] disabled:opacity-40 disabled:pointer-events-none"
          >
            Crear torneo
          </button>
        </div>
      </div>
    </div>
  );
}

function NumberField({
  label,
  value,
  onChange,
  min,
  max,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
}) {
  return (
    <label className="block">
      <span className="block text-[11px] font-semibold uppercase tracking-wider text-(--app-text)/60 mb-1">
        {label}
      </span>
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Math.max(min, Math.min(max, Number(e.target.value) || min)))}
        className="w-full px-2 py-2 rounded-lg bg-(--app-bg-1) border border-white/10 text-sm text-(--app-text) focus:outline-none focus:border-[#7C3AED]/60"
      />
    </label>
  );
}
