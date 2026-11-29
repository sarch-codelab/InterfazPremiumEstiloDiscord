import { useCallback, useEffect, useState } from 'react';
import { Check, Loader2, Search, UserMinus, UserPlus, X } from 'lucide-react';
import { Avatar } from './Avatar';
import { addFriend, acceptFriend, findPeople, friendsEnabled, refreshFriends, unfriend } from '../lib/friends';
import type { Friendship } from '../types';
import type { RemotePerson } from '../lib/backend';

/**
 * Personas: buscar, pedir amistad, aceptar y abrir conversación.
 *
 * Antes no había nada de esto. El buscador de la barra lateral prometía «Buscar
 * o iniciar conversación» pero solo filtraba lo que ya existía, así que buscar
 * a alguien no daba nada y no había forma de mandarle una solicitud: eso es
 * justo lo que se reportó.
 *
 * Se apoya en la base (`nx_friendships` + `nx_search_people`); en modo local,
 * sin sesión, se dice que hace falta cuenta en vez de fingir una lista vacía.
 */
export function FriendsPanel({
  friends,
  requests,
  outgoing,
  onOpenDm,
}: {
  friends: Friendship[];
  requests: Friendship[];
  outgoing: Friendship[];
  onOpenDm: (friend: Friendship) => void;
}) {
  const [tab, setTab] = useState<'amigos' | 'solicitudes'>('amigos');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<RemotePerson[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<Set<string>>(new Set());
  const online = friendsEnabled();

  // Búsqueda con freno: sin él, «sarch» son cinco viajes y la respuesta vieja
  // puede llegar la última y pintar lo que ya no toca.
  useEffect(() => {
    const term = query.trim();
    if (!online || term.length < 2) {
      setResults(null);
      setError(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      setBusy(true);
      void findPeople(term).then((people) => {
        if (cancelled) return;
        setBusy(false);
        setResults(people);
      });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, online]);

  const add = useCallback(async (personId: string) => {
    setError(null);
    const result = await addFriend(personId);
    if (!result.ok) {
      setError(result.error ?? 'No se pudo mandar la solicitud');
      return;
    }
    setSentTo((prev) => new Set(prev).add(personId));
    await refreshFriends();
  }, []);

  useEffect(() => {
    if (online) void refreshFriends();
  }, [online]);

  const counts = `${friends.length + requests.length}`;

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Pestañas */}
      <div className="px-2 pt-2 flex gap-1">
        {(
          [
            ['amigos', `Amigos ${friends.length}`],
            ['solicitudes', `Solicitudes${requests.length > 0 ? ` (${requests.length})` : ''}`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            aria-current={tab === id ? 'page' : undefined}
            className={`flex-1 px-2 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              tab === id
                ? 'bg-(--app-bg-3) text-(--app-text)'
                : 'text-(--app-text)/60 hover:text-(--app-text)'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Buscar personas */}
      <div className="px-3 pt-2">
        <div className="relative">
          <label htmlFor="people-search" className="sr-only">
            Buscar personas por nombre o @usuario
          </label>
          <input
            id="people-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            disabled={!online}
            placeholder={online ? 'Añadir por nombre o @usuario' : 'Entra con tu cuenta para tener amigos'}
            className="w-full pl-3 pr-8 py-2 bg-(--app-bg-1) text-(--app-text) text-sm rounded-md border border-white/10 focus:outline-none focus:border-[#7C3AED]/60 placeholder:text-(--app-text)/45 disabled:opacity-60"
          />
          <Search className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-(--app-text)/40 pointer-events-none" aria-hidden />
        </div>
        {error && (
          <p role="alert" className="mt-1.5 text-[11px] text-[#F04452]">
            {error}
          </p>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-3 scrollbar-thin md:pb-16 min-h-0">
        {/* Resultados de búsqueda */}
        {results !== null && (
          <section className="mb-3">
            <h3 className="px-2 mb-1 text-[10px] font-bold uppercase tracking-wider text-(--app-text)/50">
              {busy ? 'Buscando…' : results.length === 0 ? 'Sin resultados' : 'Resultados'}
            </h3>
            <ul className="space-y-0.5">
              {results.map((person) => {
                const already = friends.some((f) => f.id === person.id);
                const asked = outgoing.some((f) => f.id === person.id) || sentTo.has(person.id);
                return (
                  <li key={person.id} className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg">
                    <Avatar
                      image={person.avatarUrl}
                      initials={(person.displayName || person.handle || '??').slice(0, 2).toUpperCase()}
                      name={person.displayName || person.handle}
                      size={32}
                    />
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm text-(--app-text) truncate">
                        {person.displayName || person.handle}
                      </span>
                      <span className="block text-[11px] text-(--app-text)/55 truncate">@{person.handle}</span>
                    </span>
                    {already ? (
                      <span className="text-[11px] text-[#A3F51E] flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" aria-hidden /> Amigos
                      </span>
                    ) : asked ? (
                      <span className="text-[11px] text-(--app-text)/55">Enviada</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void add(person.id)}
                        aria-label={`Mandar solicitud de amistad a ${person.displayName || person.handle}`}
                        className="p-1.5 rounded-md bg-[#7C3AED] text-white hover:bg-[#6B2ED6]"
                      >
                        <UserPlus className="w-3.5 h-3.5" aria-hidden />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {tab === 'amigos' && (
          <>
            {friends.length === 0 ? (
              <p className="px-2 py-4 text-sm text-(--app-text)/60 leading-relaxed">
                {online
                  ? 'Todavía no tienes amigos. Busca a alguien por su @usuario arriba.'
                  : 'Los amigos necesitan cuenta: ahora mismo estás en modo local.'}
              </p>
            ) : (
              <ul className="space-y-0.5">
                {friends.map((friend) => (
                  <li key={friend.id} className="group flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-(--app-bg-3)/60">
                    <button
                      type="button"
                      onClick={() => onOpenDm(friend)}
                      className="flex-1 min-w-0 flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] rounded-md"
                    >
                      <Avatar image={friend.image} initials={friend.name.slice(0, 2).toUpperCase()} name={friend.name} size={32} />
                      <span className="min-w-0">
                        <span className="block text-sm text-(--app-text) truncate">{friend.name}</span>
                        <span className="block text-[11px] text-(--app-text)/55 truncate">@{friend.handle}</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void unfriend(friend.id)}
                      aria-label={`Quitar a ${friend.name} de amigos`}
                      className="p-1.5 rounded text-(--app-text)/40 hover:text-[#F04452] opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                    >
                      <UserMinus className="w-3.5 h-3.5" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {outgoing.length > 0 && (
              <section className="mt-3">
                <h3 className="px-2 mb-1 text-[10px] font-bold uppercase tracking-wider text-(--app-text)/50">
                  Pendientes de aceptar
                </h3>
                <ul className="space-y-0.5">
                  {outgoing.map((person) => (
                    <li key={person.id} className="flex items-center gap-2.5 px-2 py-1.5">
                      <Avatar image={person.image} initials={person.name.slice(0, 2).toUpperCase()} name={person.name} size={30} />
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm text-(--app-text)/80 truncate">{person.name}</span>
                        <span className="block text-[11px] text-(--app-text)/45">Sin responder</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => void unfriend(person.id)}
                        aria-label={`Cancelar la solicitud a ${person.name}`}
                        className="p-1.5 rounded text-(--app-text)/40 hover:text-[#F04452]"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}

        {tab === 'solicitudes' && (
          <>
            {requests.length === 0 ? (
              <p className="px-2 py-4 text-sm text-(--app-text)/60">No tienes solicitudes pendientes.</p>
            ) : (
              <ul className="space-y-0.5">
                {requests.map((person) => (
                  <li key={person.id} className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg">
                    <Avatar image={person.image} initials={person.name.slice(0, 2).toUpperCase()} name={person.name} size={32} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm text-(--app-text) truncate">{person.name}</span>
                      <span className="block text-[11px] text-(--app-text)/55 truncate">@{person.handle}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void acceptFriend(person.id)}
                      aria-label={`Aceptar la solicitud de ${person.name}`}
                      className="p-1.5 rounded-md bg-[#A3F51E] text-[#0A0A0B] hover:bg-[#8FE00F]"
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => void unfriend(person.id)}
                      aria-label={`Rechazar la solicitud de ${person.name}`}
                      className="p-1.5 rounded-md text-(--app-text)/50 hover:text-[#F04452] hover:bg-[#F04452]/10"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {busy && <Loader2 className="w-4 h-4 animate-spin mx-auto mt-3 text-(--app-text)/40" aria-hidden />}
          </>
        )}
      </div>
      <span className="sr-only">{counts} personas en tu lista</span>
    </div>
  );
}
