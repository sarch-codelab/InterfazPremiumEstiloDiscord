import { Check, Gamepad2, MapPin, Swords, Target, Clock, Sparkles } from 'lucide-react';
import { socialActions, useSocialState } from '../../store/social';
import { GAMES, REGION_LABEL, SCHEDULE_LABEL, type GamerProfile, type Region } from '../../types/social';
import { Avatar } from '../Avatar';

/**
 * Perfil de jugador.
 *
 * Lo que Discord no tiene: el perfil habla de cómo juegas (juego, rango,
 * roles, horario), no solo de una foto y un nombre. Con eso el matchmaking
 * de LFG deja de ser una lotería.
 */
export function GamerProfileView({ name }: { name: string }) {
  const social = useSocialState();
  const profile = social.profile;

  const patch = (p: Partial<GamerProfile>) => socialActions.updateProfile(p);

  const toggleRole = (role: string) => {
    const has = profile.roles.includes(role);
    patch({ roles: has ? profile.roles.filter((r) => r !== role) : [...profile.roles, role] });
  };

  const completion = [
    profile.mainGame,
    profile.rank,
    profile.roles.length > 0,
    profile.region,
    profile.schedule,
    profile.bio.length > 10,
  ].filter(Boolean).length;
  const percent = Math.round((completion / 6) * 100);

  return (
    <div className="flex-1 min-w-0 flex flex-col bg-(--app-bg-1)">
      <header className="h-12 px-4 flex items-center justify-between border-b border-white/10 flex-shrink-0">
        <div className="flex items-center gap-2">
          <Gamepad2 className="w-5 h-5 text-[#9D6BFF]" aria-hidden />
          <h1 className="font-display font-bold text-(--app-text) text-sm md:text-base tracking-tight">Perfil de jugador</h1>
        </div>
        <span className="text-[10px] font-bold text-(--app-text)/50">{percent}% completo</span>
      </header>

      <div className="flex-1 overflow-y-auto scrollbar-thin">
        <div className="max-w-2xl mx-auto px-3 md:px-6 py-4 space-y-4">
          {/* Tarjeta */}
          <div className="rounded-2xl bg-gradient-to-br from-[#7C3AED]/20 via-(--app-bg-2) to-(--app-bg-2) border border-white/10 p-4">
            <div className="flex items-center gap-3 mb-3">
              <Avatar initials={name.slice(0, 2).toUpperCase()} name={name} size={56} />
              <div className="min-w-0">
                <h2 className="font-bold text-lg text-(--app-text) truncate">{name}</h2>
                <p className="text-xs text-(--app-text)/60 flex items-center gap-1">
                  <MapPin className="w-3 h-3" aria-hidden />
                  {REGION_LABEL[profile.region]}
                  <span className="text-(--app-text)/30">·</span>
                  <Clock className="w-3 h-3" aria-hidden />
                  {SCHEDULE_LABEL[profile.schedule]}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Badge color="#FF4655">{GAMES.find((g) => g.id === profile.mainGame)?.name ?? 'Juego'}</Badge>
              {profile.rank && <Badge color="#F5B324">{profile.rank}</Badge>}
              {profile.roles.map((r) => (
                <Badge key={r} color="#7C3AED">{r}</Badge>
              ))}
            </div>
          </div>

          {/* Buscando equipo */}
          <button
            type="button"
            onClick={() => patch({ lookingForTeam: !profile.lookingForTeam })}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border transition-colors text-left ${
              profile.lookingForTeam
                ? 'bg-[#A3F51E]/15 border-[#A3F51E]/50'
                : 'bg-(--app-bg-2) border-white/10 hover:border-white/20'
            }`}
            aria-pressed={profile.lookingForTeam}
          >
            <Swords className={`w-5 h-5 flex-shrink-0 ${profile.lookingForTeam ? 'text-[#A3F51E]' : 'text-(--app-text)/50'}`} aria-hidden />
            <span className="flex-1">
              <span className="block text-sm font-semibold text-(--app-text)">Busco equipo</span>
              <span className="block text-xs text-(--app-text)/60">
                Apareces en las recomendaciones de LFG de tu juego y región
              </span>
            </span>
            {profile.lookingForTeam && <Check className="w-5 h-5 text-[#A3F51E]" aria-hidden />}
          </button>

          {/* Juego principal */}
          <Section title="Juego principal" icon={Target}>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {GAMES.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => patch({ mainGame: g.id })}
                  aria-pressed={profile.mainGame === g.id}
                  className={`px-2 py-2 rounded-lg text-xs font-semibold border transition-colors text-left ${
                    profile.mainGame === g.id
                      ? 'border-[#7C3AED]/60 bg-[#7C3AED]/15 text-(--app-text)'
                      : 'bg-(--app-bg-1) border-white/10 text-(--app-text)/65 hover:text-(--app-text)'
                  }`}
                >
                  <span
                    className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle"
                    style={{ backgroundColor: g.accent }}
                    aria-hidden
                  />
                  {g.name}
                </button>
              ))}
            </div>
          </Section>

          <div className="grid sm:grid-cols-2 gap-3">
            <Section title="Rango" icon={Sparkles}>
              <input
                value={profile.rank}
                onChange={(e) => patch({ rank: e.target.value })}
                placeholder="Ej. Ascendente 1"
                aria-label="Rango"
                className="w-full px-3 py-2 rounded-lg bg-(--app-bg-1) border border-white/10 text-sm text-(--app-text) placeholder:text-(--app-text)/40 focus:outline-none focus:border-[#7C3AED]/60"
              />
            </Section>

            <Section title="Región" icon={MapPin}>
              <select
                value={profile.region}
                onChange={(e) => patch({ region: e.target.value as Region })}
                aria-label="Región"
                className="w-full px-3 py-2 rounded-lg bg-(--app-bg-1) border border-white/10 text-sm text-(--app-text) focus:outline-none focus:border-[#7C3AED]/60"
              >
                {(Object.keys(REGION_LABEL) as Region[]).map((r) => (
                  <option key={r} value={r}>
                    {REGION_LABEL[r]}
                  </option>
                ))}
              </select>
            </Section>
          </div>

          <Section title="Roles que juegas" icon={Swords}>
            <div className="flex flex-wrap gap-1.5">
              {['Duelista', 'Controlador', 'Centinela', 'Iniciador', 'Entry', 'AWP', 'Support', 'IGL', 'Rusher', 'Sniper'].map(
                (role) => {
                  const active = profile.roles.includes(role);
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() => toggleRole(role)}
                      aria-pressed={active}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        active
                          ? 'bg-[#7C3AED]/20 border-[#7C3AED]/50 text-[#A88BFF]'
                          : 'bg-(--app-bg-1) border-white/10 text-(--app-text)/60 hover:text-(--app-text)'
                      }`}
                    >
                      {role}
                    </button>
                  );
                },
              )}
            </div>
          </Section>

          <Section title="Cuándo juegas" icon={Clock}>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {(Object.keys(SCHEDULE_LABEL) as GamerProfile['schedule'][]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => patch({ schedule: s })}
                  aria-pressed={profile.schedule === s}
                  className={`px-2 py-2 rounded-lg text-xs font-medium border transition-colors ${
                    profile.schedule === s
                      ? 'bg-[#7C3AED]/20 border-[#7C3AED]/50 text-[#A88BFF]'
                      : 'bg-(--app-bg-1) border-white/10 text-(--app-text)/60 hover:text-(--app-text)'
                  }`}
                >
                  {SCHEDULE_LABEL[s]}
                </button>
              ))}
            </div>
          </Section>

          <Section title="Sobre ti" icon={Gamepad2}>
            <textarea
              value={profile.bio}
              onChange={(e) => patch({ bio: e.target.value.slice(0, 200) })}
              rows={3}
              aria-label="Biografía"
              placeholder="Qué juegas, con quién y cómo. Sin toxicidad."
              className="w-full px-3 py-2 rounded-lg bg-(--app-bg-1) border border-white/10 text-sm text-(--app-text) placeholder:text-(--app-text)/40 focus:outline-none focus:border-[#7C3AED]/60 resize-none"
            />
            <p className="text-[10px] text-(--app-text)/40 mt-1 text-right">{profile.bio.length}/200</p>
          </Section>

          <p className="text-[11px] text-(--app-text)/40 leading-relaxed px-1 pb-6">
            Este perfil se usa para ordenar los grupos de LFG: primero tu juego, tu región y tu
            rango. Sin datos de terceros ni rastreo.
          </p>
        </div>
      </div>
    </div>
  );
}

function Section({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: typeof Target;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl bg-(--app-bg-2) border border-white/10 p-3.5">
      <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-(--app-text)/60 mb-2.5">
        <Icon className="w-3.5 h-3.5" aria-hidden />
        {title}
      </h2>
      {children}
    </section>
  );
}

function Badge({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span
      className="px-2 py-1 rounded-md text-[10px] font-bold"
      style={{ backgroundColor: `${color}22`, color }}
    >
      {children}
    </span>
  );
}
