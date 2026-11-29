import { useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  Clock,
  Plus,
  Search,
  Swords,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  filterAndRankPosts,
  gameLabel,
  socialActions,
  useSocialState,
  type LfgFilters,
} from '../../store/social';
import { GAMES, REGION_LABEL, gameInfo, type LfgPost, type Region } from '../../types/social';
import { OWN_USER_ID } from '../../store/store';
import { Avatar } from '../Avatar';
import { IconButton } from '../ui/IconButton';

interface LfgViewProps {
  me: { name: string; handle: string; accent: string };
  /**
   * Abrir un chat con el autor de un anuncio.
   *
   * Antes «Unirme» solo sumaba tu nombre a la lista del anuncio, y el autor no
   * veía a nadie: se quedaba en «1/5» sin saber quién. Un anuncio de buscar
   * grupo existe para ponerse en contacto, así que ahora abre la conversación.
   */
  onContactAuthor?: (authorId: string, authorName: string) => void;
}

/** Vista de búsqueda de grupo: el motivo por el que alguien abre la app. */
export function LfgView({ me, onContactAuthor }: LfgViewProps) {
  const social = useSocialState();
  const [filters, setFilters] = useState<LfgFilters>({
    game: 'all',
    region: 'all',
    openOnly: true,
    soon: false,
  });
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);

  const posts = useMemo(
    () => filterAndRankPosts(social.posts, filters, social.profile, query),
    [social.posts, social.profile, filters, query],
  );

  const openCount = social.posts.filter((p) => p.status === 'open').length;
  const activeFilterCount =
    (filters.game !== 'all' ? 1 : 0) + (filters.region !== 'all' ? 1 : 0) + (filters.soon ? 1 : 0);

  return (
    <div className="flex-1 min-w-0 flex flex-col bg-(--app-bg-1)">
      <header className="h-12 px-4 flex items-center justify-between border-b border-white/10 flex-shrink-0">
        <div className="flex items-center gap-2">
          <Swords className="w-5 h-5 text-[#A3F51E]" aria-hidden />
          <h1 className="font-display font-bold text-(--app-text) text-sm md:text-base tracking-tight">Buscar grupo</h1>
          <span className="px-1.5 py-0.5 rounded-full bg-[#A3F51E]/20 text-[#A3F51E] text-[10px] font-bold">
            {openCount} abiertos
          </span>
        </div>
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#7C3AED] text-white text-xs font-semibold hover:bg-[#6B2ED6] transition-colors"
        >
          <Plus className="w-4 h-4" aria-hidden />
          Publicar
        </button>
      </header>

      <div className="flex-1 overflow-y-auto scrollbar-thin">
        <div className="max-w-4xl mx-auto px-3 md:px-6 py-4">
          {/* Buscador */}
          <div className="relative mb-3">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-(--app-text)/40" aria-hidden />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por juego, rango o nota…"
              aria-label="Buscar grupos"
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-(--app-bg-2) border border-white/10 text-sm text-(--app-text) placeholder:text-(--app-text)/40 focus:outline-none focus:border-[#7C3AED]/60"
            />
          </div>

          {/* Filtros de juego */}
          <div className="flex gap-1.5 overflow-x-auto scrollbar-thin pb-2 mb-2" role="group" aria-label="Filtrar por juego">
            <FilterChip active={filters.game === 'all'} onClick={() => setFilters((f) => ({ ...f, game: 'all' }))}>
              Todos
            </FilterChip>
            {GAMES.map((g) => (
              <FilterChip
                key={g.id}
                active={filters.game === g.id}
                accent={g.accent}
                onClick={() => setFilters((f) => ({ ...f, game: f.game === g.id ? 'all' : g.id }))}
              >
                {g.short}
              </FilterChip>
            ))}
          </div>

          {/* Filtros de región y estado */}
          <div className="flex flex-wrap items-center gap-1.5 mb-4">
            <FilterChip active={filters.region === 'all'} onClick={() => setFilters((f) => ({ ...f, region: 'all' }))}>
              Todas las regiones
            </FilterChip>
            {(Object.keys(REGION_LABEL) as Region[]).map((r) => (
              <FilterChip
                key={r}
                active={filters.region === r}
                onClick={() => setFilters((f) => ({ ...f, region: f.region === r ? 'all' : r }))}
              >
                {REGION_LABEL[r]}
              </FilterChip>
            ))}
            <button
              type="button"
              onClick={() => setFilters((f) => ({ ...f, soon: !f.soon }))}
              className={`ml-auto flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                filters.soon
                  ? 'bg-[#F5B324]/20 border-[#F5B324]/50 text-[#F5B324]'
                  : 'bg-(--app-bg-2) border-white/10 text-(--app-text)/70 hover:text-(--app-text)'
              }`}
              aria-pressed={filters.soon}
            >
              <Zap className="w-3.5 h-3.5" aria-hidden />
              Empieza pronto
            </button>
          </div>

          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={() => setFilters({ game: 'all', region: 'all', openOnly: true, soon: false })}
              className="mb-3 text-xs text-[#9D6BFF] hover:underline"
            >
              Limpiar {activeFilterCount} filtro{activeFilterCount > 1 ? 's' : ''}
            </button>
          )}

          {/* Lista */}
          {posts.length === 0 ? (
            <div className="text-center py-16">
              <div className="w-14 h-14 rounded-full bg-(--app-bg-3) flex items-center justify-center mx-auto mb-4" aria-hidden>
                <Users className="w-6 h-6 text-(--app-text)/50" />
              </div>
              <h3 className="font-bold text-(--app-text) mb-1">No hay grupos con estos filtros</h3>
              <p className="text-sm text-(--app-text)/65 mb-4 max-w-xs mx-auto">
                Prueba ampliando la región o publica tú mismo: en menos de un minuto tienes squad.
              </p>
              <button
                type="button"
                onClick={() => setCreating(true)}
                className="px-4 py-2 rounded-lg bg-[#7C3AED] text-white text-sm font-semibold hover:bg-[#6B2ED6]"
              >
                Publicar grupo
              </button>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {posts.map((post) => (
                <LfgCard key={post.id} post={post} me={me} onContactAuthor={onContactAuthor} />
              ))}
            </ul>
          )}
        </div>
      </div>

      {creating && <CreateLfgDialog me={me} onClose={() => setCreating(false)} />}
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function FilterChip({
  active,
  onClick,
  children,
  accent,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  accent?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex-shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
        active
          ? 'text-white border-transparent'
          : 'bg-(--app-bg-2) border-white/10 text-(--app-text)/65 hover:text-(--app-text)'
      }`}
      style={active ? { backgroundColor: accent ?? '#7C3AED' } : undefined}
    >
      {children}
    </button>
  );
}

/* -------------------------------------------------------------------------- */

function LfgCard({
  post,
  me,
  onContactAuthor,
}: {
  post: LfgPost;
  me: { name: string; handle: string; accent: string };
  onContactAuthor?: (authorId: string, authorName: string) => void;
}) {
  const game = gameInfo(post.game);
  const isMember = post.members.some((m) => m.userId === OWN_USER_ID);
  const slotsLeft = Math.max(0, post.slots - post.filled);
  const minutes = Math.round((post.startsAt - Date.now()) / 60_000);
  const when =
    minutes <= 0 ? 'Ahora mismo' : minutes < 60 ? `En ${minutes} min` : `En ${Math.round(minutes / 60)} h`;

  return (
    <li className="rounded-xl bg-(--app-bg-2) border border-white/10 p-3.5 hover:border-white/20 transition-colors">
      <div className="flex items-start gap-3">
        <span
          className="w-11 h-11 rounded-lg flex items-center justify-center text-xs font-black flex-shrink-0"
          style={{ backgroundColor: `${game.accent}22`, color: game.accent }}
          aria-hidden
        >
          {game.short}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-sm text-(--app-text)">{gameLabel(post.game)}</h3>
                <span className="px-1.5 py-0.5 rounded bg-(--app-bg-3) text-[10px] font-semibold text-(--app-text)/70">
                  {REGION_LABEL[post.region]}
                </span>
                {post.rank && (
                  <span className="px-1.5 py-0.5 rounded bg-white/5 text-[10px] font-medium text-(--app-text)/60">
                    {post.rank}
                  </span>
                )}
                {post.mine && (
                  <span className="px-1.5 py-0.5 rounded bg-[#7C3AED]/20 text-[10px] font-bold text-[#9D6BFF]">
                    Tuya
                  </span>
                )}
              </div>
              <p className="text-xs text-(--app-text)/60 mt-1 flex items-center gap-1">
                <Avatar initials={post.authorName.slice(0, 2).toUpperCase()} name={post.authorName} size={16} />
                {post.authorName}
                <span className="text-(--app-text)/30">·</span>
                <Clock className="w-3 h-3" aria-hidden />
                {when}
              </p>
            </div>

            <div className="text-right flex-shrink-0">
              <p className="text-lg font-bold tabular-nums leading-none" style={{ color: post.status === 'open' ? '#A3F51E' : '#F5B324' }}>
                {post.filled}/{post.slots}
              </p>
              <p className="text-[10px] text-(--app-text)/50 mt-0.5">
                {post.status === 'open' ? `${slotsLeft} libre${slotsLeft === 1 ? '' : 's'}` : 'Completo'}
              </p>
            </div>
          </div>

          {post.note && <p className="text-xs text-(--app-text)/75 mt-2 leading-relaxed">{post.note}</p>}

          {post.rolesNeeded.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-2">
              {post.rolesNeeded.map((role) => (
                <span key={role} className="px-1.5 py-0.5 rounded bg-[#7C3AED]/10 text-[10px] font-medium text-[#A88BFF]">
                  Buscan: {role}
                </span>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between mt-3 gap-2">
            {/* Aviso por si el autor no es el usuario local */}
            <div className="flex items-center gap-1 text-[10px] text-(--app-text)/45">
              <CalendarClock className="w-3 h-3" aria-hidden />
              {new Date(post.startsAt).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}
            </div>

            <div className="flex gap-1.5">
              {post.mine ? (
                <button
                  type="button"
                  onClick={() => socialActions.deletePost(post.id)}
                  className="px-2.5 py-1.5 rounded-lg bg-(--app-bg-3) text-(--app-text)/70 text-xs font-medium hover:text-[#F04452] hover:bg-[#F04452]/10 transition-colors"
                >
                  Cancelar
                </button>
              ) : isMember ? (
                <button
                  type="button"
                  onClick={() => socialActions.leavePost(post.id)}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#A3F51E]/20 text-[#A3F51E] text-xs font-semibold hover:bg-[#A3F51E]/30 transition-colors"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden />
                  Dentro
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    socialActions.joinPost(post.id, me);
                    // Y avisar al autor: sin esto se quedaba en «1/5» sin saber
                    // quién había entrado.
                    onContactAuthor?.(post.authorId, post.authorName);
                  }}
                  disabled={post.status !== 'open'}
                  className="px-3 py-1.5 rounded-lg bg-[#7C3AED] text-white text-xs font-semibold hover:bg-[#6B2ED6] disabled:opacity-40 disabled:pointer-events-none transition-colors"
                >
                  Unirme
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </li>
  );
}

/* -------------------------------------------------------------------------- */

function CreateLfgDialog({ me, onClose }: { me: { name: string; handle: string; accent: string }; onClose: () => void }) {
  const social = useSocialState();
  const [game, setGame] = useState(social.profile.mainGame);
  const [region, setRegion] = useState<Region>(social.profile.region);
  const [rank, setRank] = useState(social.profile.rank);
  const [slots, setSlots] = useState(gameInfo(social.profile.mainGame).teamSize);
  const [roles, setRoles] = useState('');
  const [note, setNote] = useState('');
  const [startsIn, setStartsIn] = useState(30);

  const submit = () => {
    socialActions.createPost({
      game,
      region,
      rank,
      rolesNeeded: roles
        .split(',')
        .map((r) => r.trim())
        .filter(Boolean),
      slots,
      note,
      startsInMinutes: startsIn,
      authorName: me.name,
      authorHandle: me.handle,
      authorAccent: me.accent,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lfg-create-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-2xl bg-(--app-bg-2) border border-white/10 shadow-2xl max-h-[90vh] overflow-y-auto scrollbar-thin">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 sticky top-0 bg-(--app-bg-2) z-10">
          <h2 id="lfg-create-title" className="font-bold text-sm text-(--app-text)">
            Publicar grupo
          </h2>
          <IconButton label="Cerrar" size="sm" onClick={onClose}>
            <X className="w-4 h-4" aria-hidden />
          </IconButton>
        </div>

        <div className="p-4 space-y-3">
          <Select label="Juego" value={game} onChange={(v) => {
            setGame(v);
            setSlots(gameInfo(v).teamSize);
          }}>
            {GAMES.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </Select>

          <div className="grid grid-cols-2 gap-3">
            <Select label="Región" value={region} onChange={(v) => setRegion(v as Region)}>
              {(Object.keys(REGION_LABEL) as Region[]).map((r) => (
                <option key={r} value={r}>
                  {REGION_LABEL[r]}
                </option>
              ))}
            </Select>
            <Input label="Rango" value={rank} onChange={setRank} placeholder="Ej. Ascendente 1" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Cupos totales"
              type="number"
              value={String(slots)}
              onChange={(v) => setSlots(Math.max(1, Math.min(20, Number(v) || 1)))}
            />
            <Input
              label="Empieza en (min)"
              type="number"
              value={String(startsIn)}
              onChange={(v) => setStartsIn(Math.max(0, Math.min(720, Number(v) || 0)))}
            />
          </div>

          <Input
            label="Roles que buscan (separados por coma)"
            value={roles}
            onChange={setRoles}
            placeholder="Controlador, Centinela"
          />

          <label className="block">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-(--app-text)/60 mb-1">
              Nota
            </span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              placeholder="Sin toxicidad, con micrófono, ranked serio…"
              className="w-full px-3 py-2 rounded-lg bg-(--app-bg-1) border border-white/10 text-sm text-(--app-text) placeholder:text-(--app-text)/40 focus:outline-none focus:border-[#7C3AED]/60 resize-none"
            />
          </label>

          <div className="rounded-lg bg-(--app-bg-1) border border-white/10 px-3 py-2">
            <p className="text-[11px] text-(--app-text)/60 leading-relaxed">
              Se avisará a los jugadores de tu mismo juego y región. El anuncio caduca solo en 2 horas.
            </p>
          </div>
        </div>

        <div className="px-4 py-3 border-t border-white/10 flex justify-end gap-2 sticky bottom-0 bg-(--app-bg-2)">
          <button type="button" onClick={onClose} className="px-3 py-2 rounded-lg text-sm text-(--app-text)/70 hover:text-(--app-text)">
            Cancelar
          </button>
          <button
            type="button"
            onClick={submit}
            className="px-4 py-2 rounded-lg bg-[#7C3AED] text-white text-sm font-semibold hover:bg-[#6B2ED6]"
          >
            Publicar
          </button>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function Input({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
}) {
  return (
    <label className="block">
      <span className="block text-[11px] font-semibold uppercase tracking-wider text-(--app-text)/60 mb-1">
        {label}
      </span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full px-3 py-2 rounded-lg bg-(--app-bg-1) border border-white/10 text-sm text-(--app-text) placeholder:text-(--app-text)/40 focus:outline-none focus:border-[#7C3AED]/60"
      />
    </label>
  );
}

function Select({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="block text-[11px] font-semibold uppercase tracking-wider text-(--app-text)/60 mb-1">
        {label}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 rounded-lg bg-(--app-bg-1) border border-white/10 text-sm text-(--app-text) focus:outline-none focus:border-[#7C3AED]/60"
      >
        {children}
      </select>
    </label>
  );
}
