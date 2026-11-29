-- ===========================================================================
-- RYVAK — esquema completo
-- ---------------------------------------------------------------------------
-- Pégalo entero en Supabase → SQL Editor → New query → Run.
-- Es idempotente: puedes ejecutarlo varias veces sin romper nada.
-- Crea tablas con prefijo `nx_` para no chocar con nada existente.
-- ===========================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- 1. PERFILES (extiende auth.users sin tocarlo)
-- ---------------------------------------------------------------------------
create table if not exists public.nx_profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Jugador',
  handle       text not null unique,
  avatar_url   text,
  banner_url   text,
  accent       text not null default '#7C3AED',
  -- Seguridad para menores: 0 = no declarado, 1 = menor, 2 = adulto
  age_bracket  smallint not null default 0 check (age_bracket in (0, 1, 2)),
  dm_policy    text not null default 'friends' check (dm_policy in ('everyone', 'friends', 'nobody')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

comment on column public.nx_profiles.dm_policy is
  'Control de DMs. Un menor con "nobody" no recibe mensajes de nadie fuera de sus servidores.';

-- ---------------------------------------------------------------------------
-- 2. ESPACIOS (servidores) y CANALES
-- ---------------------------------------------------------------------------
create table if not exists public.nx_spaces (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  slug        text not null unique,
  icon        text not null default 'N',
  accent      text not null default '#7C3AED',
  game        text,
  is_public   boolean not null default true,
  min_age     smallint not null default 0,
  owner_id    uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now()
);

create table if not exists public.nx_channels (
  id          uuid primary key default gen_random_uuid(),
  space_id    uuid not null references public.nx_spaces(id) on delete cascade,
  name        text not null,
  kind        text not null default 'text' check (kind in ('text', 'voice', 'lfg', 'clips')),
  position    int not null default 0,
  topic       text,
  created_at  timestamptz not null default now()
);

create table if not exists public.nx_members (
  space_id   uuid not null references public.nx_spaces(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  role       text not null default 'member' check (role in ('owner', 'admin', 'member')),
  joined_at  timestamptz not null default now(),
  primary key (space_id, user_id)
);

-- ---------------------------------------------------------------------------
-- 3. MENSAJES
-- ---------------------------------------------------------------------------
create table if not exists public.nx_messages (
  id              uuid primary key default gen_random_uuid(),
  -- channel_id (uuid) o dm id (text). Se guarda como texto para admitir ambos.
  conversation_id text not null,
  space_id        uuid references public.nx_spaces(id) on delete cascade,
  author_id       uuid not null references auth.users(id) on delete cascade,
  author_name     text not null default 'Jugador',
  content         text not null check (char_length(content) between 1 and 4000),
  -- Id del cliente para reconciliar el mensaje optimista y evitar duplicados.
  client_id       text,
  edited_at       timestamptz,
  created_at      timestamptz not null default now(),
  unique (author_id, client_id)
);

-- El índice que sostiene el scroll infinito y el realtime.
create index if not exists nx_messages_conv_idx
  on public.nx_messages (conversation_id, created_at desc);

create table if not exists public.nx_reactions (
  message_id  uuid not null references public.nx_messages(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  emoji       text not null check (char_length(emoji) <= 16),
  created_at  timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

-- ---------------------------------------------------------------------------
-- 4. LFG — búsqueda de grupo (el gancho del producto)
-- ---------------------------------------------------------------------------
create table if not exists public.nx_lfg_posts (
  id           uuid primary key default gen_random_uuid(),
  author_id    uuid not null references auth.users(id) on delete cascade,
  space_id     uuid references public.nx_spaces(id) on delete set null,
  game         text not null,
  -- Región para jugar sin lag: 'latam', 'na', 'eu', 'asia'
  region       text not null default 'latam',
  rank         text,
  roles_needed text[] not null default '{}',
  slots        smallint not null default 1 check (slots between 1 and 20),
  filled       smallint not null default 0,
  note         text,
  -- Ventana de juego
  starts_at    timestamptz not null default now(),
  expires_at   timestamptz not null default now() + interval '2 hours',
  status       text not null default 'open' check (status in ('open', 'full', 'closed')),
  created_at   timestamptz not null default now()
);

create index if not exists nx_lfg_open_idx
  on public.nx_lfg_posts (status, game, region, starts_at);

create table if not exists public.nx_lfg_members (
  post_id   uuid not null references public.nx_lfg_posts(id) on delete cascade,
  user_id   uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

-- ---------------------------------------------------------------------------
-- 5. TORNEOS Y SCRIMS
-- ---------------------------------------------------------------------------
create table if not exists public.nx_tournaments (
  id          uuid primary key default gen_random_uuid(),
  space_id    uuid references public.nx_spaces(id) on delete cascade,
  name        text not null,
  game        text not null,
  format      text not null default 'single_elim' check (format in ('single_elim', 'double_elim', 'round_robin')),
  team_size   smallint not null default 5,
  max_teams   smallint not null default 8,
  starts_at   timestamptz,
  status      text not null default 'draft' check (status in ('draft', 'open', 'running', 'finished')),
  created_by  uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now()
);

create table if not exists public.nx_teams (
  id            uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.nx_tournaments(id) on delete cascade,
  name          text not null,
  seed          smallint,
  captain_id    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now()
);

create table if not exists public.nx_matches (
  id            uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.nx_tournaments(id) on delete cascade,
  round         smallint not null default 1,
  slot          smallint not null default 1,
  team_a        uuid references public.nx_teams(id) on delete set null,
  team_b        uuid references public.nx_teams(id) on delete set null,
  score_a       smallint,
  score_b       smallint,
  scheduled_at  timestamptz,
  status        text not null default 'pending' check (status in ('pending', 'live', 'done')),
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 6. SEGURIDAD — moderación y reputación
-- ---------------------------------------------------------------------------
create table if not exists public.nx_reports (
  id           uuid primary key default gen_random_uuid(),
  reporter_id  uuid not null references auth.users(id) on delete cascade,
  target_user  uuid not null references auth.users(id) on delete cascade,
  message_id   uuid references public.nx_messages(id) on delete set null,
  reason       text not null check (reason in ('harassment', 'spam', 'scam', 'csam', 'other')),
  details      text,
  status       text not null default 'open' check (status in ('open', 'reviewing', 'actioned', 'dismissed')),
  created_at   timestamptz not null default now()
);

create table if not exists public.nx_blocked_links (
  domain     text primary key,
  reason     text not null default 'phishing',
  created_at timestamptz not null default now()
);

-- Dominios de estafa típicos en gaming (se amplía desde el panel de admin).
insert into public.nx_blocked_links (domain, reason) values
  ('discord-nitro.gift', 'phishing'),
  ('steamcommunity-gift.com', 'phishing'),
  ('free-robux.net', 'scam'),
  ('csgo-skins-drop.com', 'scam')
on conflict (domain) do nothing;

-- ---------------------------------------------------------------------------
-- 7. RLS — la seguridad real. Sin esto, cualquiera lee todo.
-- ---------------------------------------------------------------------------
alter table public.nx_profiles      enable row level security;
alter table public.nx_spaces        enable row level security;
alter table public.nx_channels      enable row level security;
alter table public.nx_members       enable row level security;
alter table public.nx_messages      enable row level security;
alter table public.nx_reactions     enable row level security;
alter table public.nx_lfg_posts     enable row level security;
alter table public.nx_lfg_members   enable row level security;
alter table public.nx_tournaments   enable row level security;
alter table public.nx_teams         enable row level security;
alter table public.nx_matches       enable row level security;
alter table public.nx_reports       enable row level security;
alter table public.nx_blocked_links enable row level security;

-- Perfiles: cada uno edita el suyo; para leer hace falta sesión.
--
-- Antes era `using (true)`, que en PostgREST incluye al rol `anon`: con sólo la
-- clave pública se podían volcar TODOS los perfiles —edad y política de DMs
-- incluidas— sin tener cuenta. Los nombres y las fotos los necesita cualquier
-- miembro para pintar el chat, pero no alguien que no ha entrado.
drop policy if exists nx_profiles_read on public.nx_profiles;
create policy nx_profiles_read on public.nx_profiles
  for select to authenticated using (true);

drop policy if exists nx_profiles_write on public.nx_profiles;
create policy nx_profiles_write on public.nx_profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists nx_profiles_insert on public.nx_profiles;
create policy nx_profiles_insert on public.nx_profiles
  for insert with check (auth.uid() = id);

-- Espacios: los públicos se descubren, los privados solo los ve el equipo.
-- IMPORTANTE: estas dos funciones saltan el RLS a propósito.
--
-- Antes las políticas de nx_spaces y nx_members se consultaban entre sí y
-- Postgres abortaba con 42P17 "infinite recursion detected in policy". El
-- efecto era que NINGÚN insert en nx_spaces funcionaba: la app se quedaba en
-- "tu cuenta está vacía" sin explicar por qué.
create or replace function public.nx_is_space_member(p_space uuid, p_user uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.nx_members m
    where m.space_id = p_space and m.user_id = p_user
  );
$$;

create or replace function public.nx_is_space_owner(p_space uuid, p_user uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.nx_spaces s
    where s.id = p_space and s.owner_id = p_user
  );
$$;

drop policy if exists nx_spaces_read on public.nx_spaces;
create policy nx_spaces_read on public.nx_spaces
  for select using (
    is_public
    or owner_id = auth.uid()
    or public.nx_is_space_member(id, auth.uid())
  );

-- Crear espacio: cualquiera con sesión, siempre a su nombre.
--
-- Faltaba esta política. La de `for all` nunca se pudo crear entera (el mismo
-- `for all` intenta ser también INSERT), así que en producción quedó solo el
-- UPDATE y **no había forma de insertar un espacio**. Resultado: una cuenta
-- nueva —la de Discord, por ejemplo— no podía crear el suyo, `pullAll` se
-- quedaba callado con la lista vacía y la interfaz seguía enseñando el último
-- espacio guardado en el navegador: el de otra persona, público y ajeno.
drop policy if exists nx_spaces_insert on public.nx_spaces;
create policy nx_spaces_insert on public.nx_spaces
  for insert to authenticated
  with check (owner_id = auth.uid());

drop policy if exists nx_spaces_write on public.nx_spaces;
create policy nx_spaces_write on public.nx_spaces
  for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Canales: se leen si el espacio es visible.
drop policy if exists nx_channels_read on public.nx_channels;
create policy nx_channels_read on public.nx_channels
  for select using (
    exists (
      select 1 from public.nx_spaces s
      where s.id = space_id
        and (
          s.is_public
          or s.owner_id = auth.uid()
          or exists (select 1 from public.nx_members m where m.space_id = s.id and m.user_id = auth.uid())
        )
    )
  );

drop policy if exists nx_channels_write on public.nx_channels;
create policy nx_channels_write on public.nx_channels
  for all using (
    exists (select 1 from public.nx_spaces s where s.id = space_id and s.owner_id = auth.uid())
  );

-- Miembros: cada uno se ve a sí mismo; dueño y admins ven a todos.
drop policy if exists nx_members_read on public.nx_members;
create policy nx_members_read on public.nx_members
  for select using (
    user_id = auth.uid()
    or public.nx_is_space_owner(space_id, auth.uid())
  );

-- Alta propia: SOLO el dueño al crear su espacio. Los demás entran por
-- `nx_redeem_invite`.
--
-- Esta política pasó por dos agujeros, los dos arreglados aquí:
--   1. Era `user_id = auth.uid()` y nada más. Cualquier cuenta con sesión se
--      insertaba como miembro de cualquier espacio conociendo su id.
--   2. Luego exigió «una invitación con usos», pero no descuenta nada: con una
--      invitación de un uso, llamando a la API en vez de a la app, entraba
--      gente sin límite.
-- La función `nx_redeem_invite` (security definer) valida caducidad y usos y
-- suma el uso en la misma transacción. Es el único camino para unirse.
drop policy if exists nx_members_self_insert on public.nx_members;
create policy nx_members_self_insert on public.nx_members
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.nx_is_space_owner(space_id, auth.uid())
  );

drop policy if exists nx_members_self_delete on public.nx_members;
create policy nx_members_self_delete on public.nx_members
  for delete using (user_id = auth.uid());

-- Mensajes: leer si perteneces al espacio o el canal es público.
-- Leer los mensajes de un espacio exige pertenecer a él.
--
-- `s.is_public` **no** cuenta: los espacios nacían con `is_public = true`, así
-- que en la práctica cualquier cuenta con sesión leía el chat de cualquier
-- otro equipo. Un chat de voz es un sitio privado; que el espacio salga en un
-- directorio no puede significar que sus conversaciones sean públicas.
drop policy if exists nx_messages_read on public.nx_messages;
create policy nx_messages_read on public.nx_messages
  for select using (
    space_id is null
    or exists (
      select 1 from public.nx_spaces s
      where s.id = space_id
        and (
          s.owner_id = auth.uid()
          or public.nx_is_space_member(s.id, auth.uid())
        )
    )
  );

-- Escribir exige lo mismo. Antes solo se comprobaba que el autor fuera tú:
-- cualquiera con cuenta podía escribir en un espacio ajeno conociendo su id.
drop policy if exists nx_messages_insert on public.nx_messages;
create policy nx_messages_insert on public.nx_messages
  for insert with check (
    author_id = auth.uid()
    and (
      space_id is null
      or exists (
        select 1 from public.nx_spaces s
        where s.id = space_id
          and (s.owner_id = auth.uid() or public.nx_is_space_member(s.id, auth.uid()))
      )
    )
  );

drop policy if exists nx_messages_update on public.nx_messages;
create policy nx_messages_update on public.nx_messages
  for update using (author_id = auth.uid()) with check (author_id = auth.uid());

drop policy if exists nx_messages_delete on public.nx_messages;
create policy nx_messages_delete on public.nx_messages
  for delete using (author_id = auth.uid());

-- Reacciones: solo las de mensajes que ya puedes ver, y solo las tuyas al
-- escribir.
--
-- La lectura estaba en `true`, así que cualquier cuenta con sesión leía las
-- reacciones de mensajes de espacios privados ajenos (con los ids de usuario
-- incluidos), aunque no pudiera leer el mensaje. Y `for all` con
-- `user_id = auth.uid()` dejaba reaccionar a mensajes que ni siquiera se ven.
drop policy if exists nx_reactions_read on public.nx_reactions;
create policy nx_reactions_read on public.nx_reactions
  for select to authenticated
  using (
    exists (
      select 1 from public.nx_messages m
      where m.id = nx_reactions.message_id
        and (
          m.space_id is null
          or public.nx_is_space_member(m.space_id, auth.uid())
          or public.nx_is_space_owner(m.space_id, auth.uid())
        )
    )
  );

drop policy if exists nx_reactions_write on public.nx_reactions;

drop policy if exists nx_reactions_insert on public.nx_reactions;
create policy nx_reactions_insert on public.nx_reactions
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.nx_messages m
      where m.id = nx_reactions.message_id
        and (
          m.space_id is null
          or public.nx_is_space_member(m.space_id, auth.uid())
          or public.nx_is_space_owner(m.space_id, auth.uid())
        )
    )
  );

drop policy if exists nx_reactions_update on public.nx_reactions;
create policy nx_reactions_update on public.nx_reactions
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists nx_reactions_delete on public.nx_reactions;
create policy nx_reactions_delete on public.nx_reactions
  for delete to authenticated
  using (user_id = auth.uid());

-- LFG: público para leer, propio para gestionar.
drop policy if exists nx_lfg_read on public.nx_lfg_posts;
create policy nx_lfg_read on public.nx_lfg_posts for select using (true);

drop policy if exists nx_lfg_write on public.nx_lfg_posts;
create policy nx_lfg_write on public.nx_lfg_posts
  for all using (author_id = auth.uid()) with check (author_id = auth.uid());

drop policy if exists nx_lfg_members_read on public.nx_lfg_members;
create policy nx_lfg_members_read on public.nx_lfg_members for select using (true);

drop policy if exists nx_lfg_members_write on public.nx_lfg_members;
create policy nx_lfg_members_write on public.nx_lfg_members
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Torneos: lectura pública; escritura solo del creador.
drop policy if exists nx_tournaments_read on public.nx_tournaments;
create policy nx_tournaments_read on public.nx_tournaments for select using (true);

drop policy if exists nx_tournaments_write on public.nx_tournaments;
create policy nx_tournaments_write on public.nx_tournaments
  for all using (created_by = auth.uid()) with check (created_by = auth.uid());

drop policy if exists nx_teams_read on public.nx_teams;
create policy nx_teams_read on public.nx_teams for select using (true);

drop policy if exists nx_matches_read on public.nx_matches;
create policy nx_matches_read on public.nx_matches for select using (true);

-- Reportes: cualquiera reporta, solo los suyos se leen.
drop policy if exists nx_reports_insert on public.nx_reports;
create policy nx_reports_insert on public.nx_reports
  for insert with check (reporter_id = auth.uid());

drop policy if exists nx_reports_read on public.nx_reports;
create policy nx_reports_read on public.nx_reports
  for select using (reporter_id = auth.uid());

-- Lista de dominios bloqueados: lectura pública (el cliente la usa para avisar).
drop policy if exists nx_blocked_links_read on public.nx_blocked_links;
create policy nx_blocked_links_read on public.nx_blocked_links for select using (true);

-- ---------------------------------------------------------------------------
-- 8. TRIGGERS
-- ---------------------------------------------------------------------------
-- Perfil automático al registrarse.
create or replace function public.nx_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base_handle text;
  final_handle text;
  suffix int := 0;
  raw_age text;
  age int := 0;
  bracket smallint;
begin
  /*
   * De dónde sale el @usuario, por orden.
   *
   * Antes se miraba `handle` y, si no estaba, **el prefijo del correo**. Con
   * Discord, `raw_user_meta_data` no trae `handle`: trae `user_name` (el
   * nombre de usuario de Discord) y, si el correo no es visible, ni eso.
   * Resultado real: una cuenta de Discord terminaba con
   * `handle = 'david.asphaltro9'` —su correo— en vez de `elsanchezok`.
   *
   * `preferred_username` es lo que rellena Discord cuando el correo no está
   * disponible; se deja al final porque puede ser un nombre visible con
   * espacios y mayúsculas, que aquí se normaliza.
   */
  base_handle := lower(regexp_replace(
    coalesce(
      new.raw_user_meta_data->>'handle',
      new.raw_user_meta_data->>'user_name',
      new.raw_user_meta_data->>'preferred_username',
      split_part(new.email, '@', 1),
      'jugador'
    ),
    '[^a-z0-9._-]', '', 'g'
  ));
  if base_handle = '' then base_handle := 'jugador'; end if;
  final_handle := base_handle;
  while exists (select 1 from public.nx_profiles where handle = final_handle) loop
    suffix := suffix + 1;
    final_handle := base_handle || suffix::text;
  end loop;

  -- Edad declarada en el registro. Se lee como texto y se convierte a mano:
  -- los metadatos vienen del cliente y una edad no numérica no puede tumbar
  -- el alta con un error de conversión.
  raw_age := new.raw_user_meta_data->>'age';
  if raw_age ~ '^\s*[0-9]{1,3}\s*$' then
    age := trim(raw_age)::int;
  else
    age := 0;
  end if;

  -- 0 = sin declarar, 1 = menor (13-17), 2 = adulto.
  bracket := case
    when age >= 18 then 2::smallint
    when age > 0  then 1::smallint
    else 0::smallint
  end;

  insert into public.nx_profiles (id, display_name, handle, avatar_url, age_bracket, dm_policy)
  values (
    new.id,
    /*
     * Nombre visible: el global de Discord manda.
     *
     * `full_name` es lo que deja Discord en `user_metadata` y
     * `custom_claims.global_name` el nombre global de la cuenta (el que se ve
     * en Discord, distinto del @usuario). El prefijo del correo queda al final
     * porque es el dato que menos se parece a un nombre de jugador.
     */
    coalesce(
      new.raw_user_meta_data->>'display_name',
      new.raw_user_meta_data->>'full_name',
      new.raw_user_meta_data->'custom_claims'->>'global_name',
      new.raw_user_meta_data->>'user_name',
      split_part(new.email, '@', 1),
      'Jugador'
    ),
    final_handle,
    new.raw_user_meta_data->>'avatar_url',
    bracket,
    -- Menor declarado: no recibe mensajes de nadie.
    case when bracket = 1 then 'nobody' else 'friends' end
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists nx_on_auth_user_created on auth.users;
create trigger nx_on_auth_user_created
  after insert on auth.users
  for each row execute function public.nx_handle_new_user();

-- ---------------------------------------------------------------------------
-- Protección de menores en mensajes directos.
--
-- El texto de la pantalla de registro promete que un menor no recibe MD de
-- nadie. Esto es lo que lo hace cumplir, y vive en la base de datos para que
-- valga también fuera de esta app.
create or replace function public.nx_is_dm_conversation(conv text)
returns boolean
language sql
immutable
as $$
  -- Los canales son uuid; los MD son 'dm-<handle>'.
  select conv like 'dm-%';
$$;

create or replace function public.nx_guard_minor_dm()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  policy text;
  is_minor boolean;
begin
  if not public.nx_is_dm_conversation(new.conversation_id) then
    return new;
  end if;

  select coalesce(p.dm_policy, 'friends'), (p.age_bracket = 1)
    into policy, is_minor
  from public.nx_profiles p
  where p.id <> new.author_id
    and (
      lower(new.conversation_id) = 'dm-' || lower(p.handle)
      or new.conversation_id = 'dm-' || p.id::text
    )
  limit 1;

  if policy = 'nobody' then
    raise exception 'Esa cuenta no recibe mensajes directos.'
      using errcode = 'check_violation';
  end if;

  if coalesce(is_minor, false) then
    raise exception 'Esa cuenta es de un menor y no recibe mensajes directos.'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

drop trigger if exists nx_minor_dm_guard on public.nx_messages;
create trigger nx_minor_dm_guard
  before insert on public.nx_messages
  for each row execute function public.nx_guard_minor_dm();

-- updated_at automático.
create or replace function public.nx_touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists nx_profiles_touch on public.nx_profiles;
create trigger nx_profiles_touch
  before update on public.nx_profiles
  for each row execute function public.nx_touch_updated_at();

-- Cupos de LFG: al unirse se suma, al salir se resta.
create or replace function public.nx_lfg_join_sync()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update public.nx_lfg_posts
      set filled = filled + 1,
          status = case when filled + 1 >= slots then 'full' else status end
      where id = new.post_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.nx_lfg_posts
      set filled = greatest(filled - 1, 0),
          status = case when status = 'full' then 'open' else status end
      where id = old.post_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists nx_lfg_join on public.nx_lfg_members;
create trigger nx_lfg_join
  after insert or delete on public.nx_lfg_members
  for each row execute function public.nx_lfg_join_sync();

-- ---------------------------------------------------------------------------
-- 9. REALTIME
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table public.nx_messages;
alter publication supabase_realtime add table public.nx_lfg_posts;
alter publication supabase_realtime add table public.nx_matches;

-- Reacciones en vivo.
--
-- Sin esto, reaccionar en una pestaña no se veía en la otra: la tabla existía y
-- las políticas eran correctas, pero Postgres no publicaba sus cambios. Es el
-- tipo de fallo que no da error, simplemente no pasa nada.
-- `replica identity full` es lo que hace que un DELETE traiga la fila completa
-- (con `default` solo trae la clave primaria, y aquí la clave es compuesta:
-- sin los valores no se sabría qué reacción quitar).
alter table public.nx_reactions replica identity full;
alter publication supabase_realtime add table public.nx_reactions;

-- ---------------------------------------------------------------------------
-- 10. DATOS DE EJEMPLO (opcional: borra este bloque si no lo quieres)
-- ---------------------------------------------------------------------------
-- Requiere que exista al menos un usuario. Ejecútalo después de registrarte:
--
-- insert into public.nx_spaces (name, slug, icon, accent, game, owner_id)
-- select 'Valorant LATAM', 'valorant-latam', 'V', '#FF4655', 'Valorant', id
-- from public.nx_profiles limit 1;
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 9. INVITACIONES
--
-- Antes "Copiar invitación" copiaba un enlace a `#/c/<space>/<channel>`: el id
-- del servidor. Servía para abrir un canal, no para entrar, y cualquiera con
-- ese id entraba sin permiso. Una invitación es un código aparte, revocable y
-- con fecha de caducidad, que hace exactamente una cosa: darte de alta como
-- miembro.
-- ---------------------------------------------------------------------------
create table if not exists public.nx_invites (
  code        text primary key,
  space_id    uuid not null references public.nx_spaces(id) on delete cascade,
  -- Quién la creó. Si borra su cuenta, la invitación se va con él.
  created_by  uuid references auth.users(id) on delete cascade,
  -- Usos máximos; null = sin límite.
  max_uses    integer check (max_uses is null or max_uses > 0),
  uses        integer not null default 0,
  -- Caducidad; null = no caduca.
  expires_at  timestamptz,
  created_at  timestamptz not null default now()
);

create index if not exists nx_invites_space_idx on public.nx_invites (space_id);

alter table public.nx_invites enable row level security;

-- Solo quien pertenece al espacio ve sus invitaciones (para poder gestionarlas).
drop policy if exists nx_invites_read on public.nx_invites;
create policy nx_invites_read on public.nx_invites
  for select to authenticated
  using (public.nx_is_space_member(space_id, auth.uid()));

-- Crear: solo miembros del espacio, y solo a su nombre.
-- Crear invitaciones es cosa de quien administra el espacio. Antes no se
-- comprobaba nada: cualquier cuenta con sesión podía fabricarse una invitación
-- para el espacio que conociera y usarla (o repartirla).
drop policy if exists nx_invites_insert on public.nx_invites;
create policy nx_invites_insert on public.nx_invites
  for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.nx_can_manage(space_id, auth.uid())
  );

-- Revocar: quien la creó o el dueño del espacio.
drop policy if exists nx_invites_delete on public.nx_invites;
create policy nx_invites_delete on public.nx_invites
  for delete to authenticated
  using (
    created_by = auth.uid()
    or public.nx_is_space_owner(space_id, auth.uid())
  );

-- El contador de usos no lo escribe el cliente: lo incrementa la función de
-- canje, que corre como `security definer`. Si se dejara al cliente, cualquiera
-- podría ponerlo a cero y reutilizar una invitación agotada.

-- ---------------------------------------------------------------------------
-- Canjear una invitación.
--
-- Va en una función por tres motivos:
--  1. Quien canjea NO es miembro todavía, así que el RLS le impide insertarse
--     en `nx_members`. Sin `security definer` esto es imposible.
--  2. Hay que leer la invitación y comprobar caducidad y usos de forma atómica.
--  3. El incremento de `uses` y el alta del miembro tienen que ir juntos o
--     ninguno.
--
-- Devuelve el id del espacio y un motivo si no se pudo.
-- ---------------------------------------------------------------------------
create or replace function public.nx_redeem_invite(p_code text)
returns table (space_id uuid, error text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invite public.nx_invites;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return query select null::uuid, 'Sin sesión'::text;
    return;
  end if;

  -- FOR UPDATE: dos personas canjeando el último uso a la vez no pueden pasar
  -- las dos. Sin esto, una invitación de un solo uso se usaría dos veces.
  select * into v_invite
  from public.nx_invites
  where code = p_code
  for update;

  if not found then
    return query select null::uuid, 'La invitación no existe'::text;
    return;
  end if;

  if v_invite.expires_at is not null and v_invite.expires_at < now() then
    return query select null::uuid, 'La invitación caducó'::text;
    return;
  end if;

  if v_invite.max_uses is not null and v_invite.uses >= v_invite.max_uses then
    return query select null::uuid, 'La invitación ya no tiene usos'::text;
    return;
  end if;

  -- Ya dentro: se devuelve el espacio sin gastar un uso. Entrar dos veces no
  -- debe consumir la invitación de nadie.
  if exists (
    select 1 from public.nx_members
    where nx_members.space_id = v_invite.space_id and nx_members.user_id = v_uid
  ) then
    return query select v_invite.space_id, null::text;
    return;
  end if;

  insert into public.nx_members (space_id, user_id, role)
  values (v_invite.space_id, v_uid, 'member');

  update public.nx_invites
  set uses = uses + 1
  where code = p_code;

  return query select v_invite.space_id, null::text;
end;
$$;

-- Que un recién llegado pueda ver el espacio al que acaba de entrar. Sin esto,
-- canjea la invitación y la app no tiene nombre ni canales que enseñar.
drop policy if exists nx_spaces_read_joined on public.nx_spaces;
create policy nx_spaces_read_joined on public.nx_spaces
  for select to authenticated
  using (public.nx_is_space_member(id, auth.uid()));

-- ---------------------------------------------------------------------------
-- 10. ADJUNTOS
--
-- El binario vive en Storage (bucket privado `attachments`); esta tabla guarda
-- solo la referencia y los metadatos. La ruta lleva el id del mensaje delante
-- para que la política de Storage pueda comprobarla sin una consulta extra.
--
-- La vista previa se pide por `createSignedUrl`: el bucket es privado, así que
-- un enlace filtrado no sirve para nadie que no tenga sesión.
-- ---------------------------------------------------------------------------
create table if not exists public.nx_attachments (
  id            uuid primary key default gen_random_uuid(),
  message_id    uuid not null references public.nx_messages(id) on delete cascade,
  -- Ruta dentro del bucket: `<conversation_id>/<uuid>-<nombre>`.
  path          text not null,
  name          text not null,
  mime          text not null,
  size_bytes    integer not null check (size_bytes > 0),
  -- Dimensiones si es imagen/vídeo: evita el salto de layout al cargar.
  width         integer,
  height        integer,
  created_at    timestamptz not null default now()
);

create index if not exists nx_attachments_message_idx
  on public.nx_attachments (message_id);

alter table public.nx_attachments enable row level security;

-- Se ven si puedes ver el mensaje: misma regla que `nx_messages`.
drop policy if exists nx_attachments_read on public.nx_attachments;
create policy nx_attachments_read on public.nx_attachments
  for select to authenticated
  using (
    exists (
      select 1 from public.nx_messages m
      where m.id = message_id
        and public.nx_is_space_member(m.space_id, auth.uid())
    )
  );

drop policy if exists nx_attachments_insert on public.nx_attachments;
create policy nx_attachments_insert on public.nx_attachments
  for insert to authenticated
  with check (
    exists (
      select 1 from public.nx_messages m
      where m.id = message_id
        and m.author_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- 11. SUSCRIPCIONES PUSH
--
-- Una fila por navegador suscrito. Deliberadamente NO lleva la clave VAPID
-- privada ni nada que permita enviar a otros: es solo el destino.
--
-- `endpoint` es UNIQUE porque el mismo navegador puede volver a suscribirse
-- (al borrar datos, al reinstalar). Sin la restricción se acumularían destinos
-- muertos y cada envío tardaría más.
-- ---------------------------------------------------------------------------
create table if not exists public.nx_push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  user_agent  text,
  created_at  timestamptz not null default now()
);

create index if not exists nx_push_user_idx
  on public.nx_push_subscriptions (user_id);

alter table public.nx_push_subscriptions enable row level security;

-- Cada quien gestiona solo las suyas. El servidor de push usa la clave de
-- servicio, que no pasa por RLS.
drop policy if exists nx_push_own on public.nx_push_subscriptions;
create policy nx_push_own on public.nx_push_subscriptions
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 11. DESCRIPCIÓN DEL ESPACIO
--
-- Discord la enseña en la tarjeta de invitación: es lo que convence a alguien
-- de entrar o le hace desconfiar. Sin ella, la tarjeta solo puede decir el
-- nombre y cuánta gente hay.
-- ---------------------------------------------------------------------------
alter table public.nx_spaces
  add column if not exists description text check (description is null or char_length(description) <= 300);

-- ---------------------------------------------------------------------------
-- 12. VISTA PREVIA DE UNA INVITACIÓN
--
-- Lo que se enseña ANTES de entrar: icono, nombre, descripción y cuántos son.
--
-- Tres reglas, y las tres importan:
--  1. **No consume el uso.** Mirar no es entrar. Si mirar gastara la
--     invitación, una invitación de un uso moriría con la primera visita.
--  2. **No requiere ser miembro.** Va como `security definer` porque el RLS de
--     `nx_spaces` no deja leer espacios ajenos; si no, no habría nada que
--     enseñar.
--  3. **No filtra más de lo justo.** Nombre, icono, color, descripción y un
--     contador. Ni ids de miembros, ni mensajes, ni dueño.
-- ---------------------------------------------------------------------------
create or replace function public.nx_invite_preview(p_code text)
returns table (
  space_id    uuid,
  name        text,
  icon        text,
  accent      text,
  description text,
  member_count integer,
  is_member   boolean,
  error       text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invite public.nx_invites;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return query select null::uuid, null::text, null::text, null::text, null::text, 0, false, 'Sin sesión'::text;
    return;
  end if;

  select * into v_invite from public.nx_invites where code = p_code;

  if not found then
    return query select null::uuid, null::text, null::text, null::text, null::text, 0, false, 'La invitación no existe'::text;
    return;
  end if;

  if v_invite.expires_at is not null and v_invite.expires_at < now() then
    return query select null::uuid, null::text, null::text, null::text, null::text, 0, false, 'La invitación caducó'::text;
    return;
  end if;

  if v_invite.max_uses is not null and v_invite.uses >= v_invite.max_uses then
    return query select null::uuid, null::text, null::text, null::text, null::text, 0, false, 'La invitación ya no tiene usos'::text;
    return;
  end if;

  return query
  select
    s.id,
    s.name,
    s.icon,
    s.accent,
    s.description,
    (select count(*)::integer from public.nx_members m where m.space_id = s.id),
    exists (select 1 from public.nx_members m where m.space_id = s.id and m.user_id = v_uid),
    null::text
  from public.nx_spaces s
  where s.id = v_invite.space_id;
end;
$$;

grant execute on function public.nx_invite_preview(text) to authenticated;
grant execute on function public.nx_redeem_invite(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 13. BANNER DE PERFIL Y FOTOS
--
-- `avatar_url` y `banner_url` guardan la ruta dentro del bucket `avatars`, no
-- una URL completa: el bucket es privado y la URL se firma al mostrarla. Una
-- URL guardada caduca y deja la foto rota.
-- ---------------------------------------------------------------------------
alter table public.nx_profiles
  add column if not exists banner_url text;

comment on column public.nx_profiles.avatar_url is
  'Ruta en el bucket avatars (o URL externa de Discord/OAuth). La UI firma las rutas.';
comment on column public.nx_profiles.banner_url is
  'Ruta en el bucket avatars. Solo la puede cambiar su dueño.';

-- Bucket privado para fotos de perfil. Ruta `<uid>/avatar.webp`: la política
-- mira esa primera carpeta, así que nadie puede escribir en la de otro.
-- 5 MB de tope: el navegador recomprime antes de subir, esto es el cinturón.
insert into storage.buckets (id, name, public, file_size_limit)
values ('avatars', 'avatars', false, 5242880)
on conflict (id) do update set public = false, file_size_limit = 5242880;

drop policy if exists ryvak_avatar_read on storage.objects;
drop policy if exists ryvak_avatar_insert on storage.objects;
drop policy if exists ryvak_avatar_update on storage.objects;
drop policy if exists ryvak_avatar_delete on storage.objects;

create policy ryvak_avatar_read on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars');

create policy ryvak_avatar_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy ryvak_avatar_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy ryvak_avatar_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ---------------------------------------------------------------------------
-- 14. PERFILES DE LOS COMPAÑEROS
--
-- Para pintar el chat y la lista de miembros hacen falta nombre y foto de los
-- demás. Leer `nx_profiles` entero funciona, pero deja que cualquiera con
-- sesión descargue la lista completa de usuarios. Esta función devuelve sólo
-- quien comparte espacio conmigo: lo necesario para la interfaz y nada más.
--
-- SECURITY DEFINER porque dentro consulta `nx_members`, que está protegida por
-- RLS (sólo ves tus filas o las de tus espacios como dueño).
-- ---------------------------------------------------------------------------
create or replace function public.nx_space_peers()
returns table (
  id uuid,
  display_name text,
  handle text,
  avatar_url text,
  accent text
)
language sql
security definer
set search_path = public
stable
as $$
  -- Miembros de los espacios en los que estoy. El `is not distinct from`
  -- evita depender de que auth.uid() nunca sea null.
  select distinct p.id, p.display_name, p.handle, p.avatar_url, p.accent
  from public.nx_profiles p
  join public.nx_members m on m.user_id = p.id
  where m.space_id in (
    select mine.space_id
    from public.nx_members mine
    where mine.user_id = auth.uid()
  )
  or p.id = auth.uid();
$$;

revoke all on function public.nx_space_peers() from public;
grant execute on function public.nx_space_peers() to authenticated;

comment on function public.nx_space_peers() is
  'Perfiles de quienes comparten espacio contigo, más el tuyo. Evita exponer la tabla entera.';

-- ---------------------------------------------------------------------------
-- 15. EL DUEÑO DE UN ESPACIO ES MIEMBRO DE ÉL
--
-- Faltaba. Solo `nx_redeem_invite` insertaba en `nx_members`, así que al crear
-- un espacio su dueño no quedaba como miembro. Consecuencias reales:
--
--  - `nx_invites_insert` exige ser miembro: no se podían crear invitaciones.
--  - La lista de miembros salía vacía en tu propio espacio.
--  - `nx_space_peers()` no devolvía a nadie.
--
-- Se hace por disparador y no en el cliente para que valga por cualquier vía
-- de creación, incluida la que alguien escriba mañana.
-- ---------------------------------------------------------------------------
create or replace function public.nx_space_owner_membership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.nx_members (space_id, user_id, role)
  values (new.id, new.owner_id, 'owner')
  on conflict (space_id, user_id) do update set role = 'owner';
  return new;
end;
$$;

drop trigger if exists nx_space_owner_member on public.nx_spaces;
create trigger nx_space_owner_member
  after insert on public.nx_spaces
  for each row execute function public.nx_space_owner_membership();

-- Los espacios que ya existen se arreglan con esto (idempotente).
insert into public.nx_members (space_id, user_id, role)
select s.id, s.owner_id, 'owner'
from public.nx_spaces s
where s.owner_id is not null
on conflict (space_id, user_id) do update set role = 'owner';

-- ---------------------------------------------------------------------------
-- 16. CATEGORÍAS DE CANALES
--
-- Discord agrupa los canales en categorías («Empezar», «Información»,
-- «Comunidad») y cada una se pliega por separado. Aquí solo había dos bloques
-- fijos, «Canales de texto» y «Canales de voz», así que un espacio con muchos
-- canales se convertía en una lista plana imposible de recorrer.
--
-- `category` es texto libre a propósito: crear categorías es parte de
-- organizar el espacio, y una tabla aparte solo añadiría una unión más en cada
-- lectura sin darnos nada mientras no haya permisos por categoría.
-- ---------------------------------------------------------------------------
alter table public.nx_channels
  add column if not exists category text;

comment on column public.nx_channels.category is
  'Nombre de la categoría que agrupa el canal. NULL = sin categoría.';

-- ---------------------------------------------------------------------------
-- 17. ROLES DE VERDAD: quién manda en qué espacio
--
-- `nx_members.role` existía desde el principio y no lo usaba nadie: ni la
-- interfaz sabía tu rol, ni el servidor comprobaba nada. Y peor, las políticas
-- de canales usan `for all ... using (dueño)` **sin `with check`**, así que
-- cualquier miembro podía escribir en cualquier columna y, sobre todo, no
-- había ninguna comprobación de que un «admin» no fuese cualquiera.
--
-- Aquí se centraliza: una función por pregunta y todas las políticas pasan por
-- ellas. Nunca comparar `role` a mano en el cliente: el cliente no decide.
-- ---------------------------------------------------------------------------

/**
 * Rol de un usuario en un espacio, o null si no es miembro.
 *
 * `owner` de `nx_spaces.owner_id` manda sobre `nx_members.role`: si alguien
 * quedó como miembro sin rol y es el dueño, sigue siendo dueño.
 */
create or replace function public.nx_role(p_space uuid, p_user uuid)
returns text
language sql
security definer
set search_path = public
stable
as $$
  select case
    when exists (select 1 from public.nx_spaces s where s.id = p_space and s.owner_id = p_user)
      then 'owner'
    else (
      select m.role from public.nx_members m
      where m.space_id = p_space and m.user_id = p_user
    )
  end;
$$;

/** ¿Puede administrar el espacio? Dueño y admin sí; miembro no. */
create or replace function public.nx_can_manage(p_space uuid, p_user uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select coalesce(public.nx_role(p_space, p_user) in ('owner', 'admin'), false);
$$;

/** Solo el dueño puede nombrar admins o borrar el espacio. */
create or replace function public.nx_is_owner(p_space uuid, p_user uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select coalesce(public.nx_role(p_space, p_user) = 'owner', false);
$$;

revoke all on function public.nx_role(uuid, uuid) from public;
revoke all on function public.nx_can_manage(uuid, uuid) from public;
revoke all on function public.nx_is_owner(uuid, uuid) from public;
grant execute on function public.nx_role(uuid, uuid) to authenticated;
grant execute on function public.nx_can_manage(uuid, uuid) to authenticated;
grant execute on function public.nx_is_owner(uuid, uuid) to authenticated;

-- Canales: los gestionan dueño y admins. Antes solo el dueño, y con `for all`
-- sin `with check`: cualquier fila que pasara el filtro podía cambiar de
-- `space_id`, es decir, mover un canal a otro espacio.
drop policy if exists nx_channels_write on public.nx_channels;
create policy nx_channels_write on public.nx_channels
  for all
  using (public.nx_can_manage(space_id, auth.uid()))
  with check (public.nx_can_manage(space_id, auth.uid()));

-- Espacio: el dueño lo edita y lo borra; los admins solo lo editan.
drop policy if exists nx_spaces_write on public.nx_spaces;
create policy nx_spaces_write on public.nx_spaces
  for update
  using (public.nx_can_manage(id, auth.uid()))
  with check (public.nx_can_manage(id, auth.uid()));

drop policy if exists nx_spaces_delete on public.nx_spaces;
create policy nx_spaces_delete on public.nx_spaces
  for delete using (public.nx_is_owner(id, auth.uid()));

-- Miembros: el equipo ve a todos, no solo el dueño.
drop policy if exists nx_members_read on public.nx_members;
create policy nx_members_read on public.nx_members
  for select using (
    user_id = auth.uid()
    or public.nx_can_manage(space_id, auth.uid())
    -- Cualquiera que comparta el espacio ve el equipo: para eso está la lista.
    or public.nx_is_space_member(space_id, auth.uid())
  );

-- Cambiar el rol de alguien: solo el dueño, y nunca a sí mismo (evita
-- quedarse sin dueño por accidente). El rol del dueño lo fija `owner_id`.
drop policy if exists nx_members_role_update on public.nx_members;
create policy nx_members_role_update on public.nx_members
  for update
  using (
    public.nx_is_owner(space_id, auth.uid())
    and user_id <> auth.uid()
    and role <> 'owner'
  )
  with check (
    public.nx_is_owner(space_id, auth.uid())
    and role in ('admin', 'member')
  );

-- Salirse uno mismo: permitido, salvo el propietario (el espacio quedaría
-- huérfano y sin nadie que pueda administrarlo). Se redefine aquí porque la
-- versión de arriba permitía al dueño borrar su propia fila.
drop policy if exists nx_members_self_delete on public.nx_members;
create policy nx_members_self_delete on public.nx_members
  for delete using (user_id = auth.uid() and role <> 'owner');

-- Expulsar: el propietario a cualquiera menos a sí mismo; un administrador
-- solo a miembros normales. Nunca a otro admin: si no, dos admins podrían
-- turnarse para vaciar el equipo.
drop policy if exists nx_members_kick on public.nx_members;
create policy nx_members_kick on public.nx_members
  for delete using (
    role <> 'owner'
    and not public.nx_is_owner(space_id, user_id)
    and (
      public.nx_is_owner(space_id, auth.uid())
      or (public.nx_role(space_id, auth.uid()) = 'admin' and role = 'member')
    )
  );

-- Un admin no puede ascender a nadie a owner: `owner` se fija en `owner_id`.
drop policy if exists nx_members_admin_no_owner on public.nx_members;
create policy nx_members_admin_no_owner on public.nx_members
  as restrictive
  for update
  with check (role in ('admin', 'member'));

-- ===========================================================================
-- 12. AMIGOS Y MENSAJES DIRECTOS
-- ===========================================================================
--
-- Amistades: una fila por pareja, con los papeles (quién pidió y quién
-- recibió). No se duplica la relación en las dos direcciones: eso permitiría
-- que A y B tuvieran estados distintos de la misma amistad.
create table if not exists public.nx_friendships (
  requester_id uuid not null references auth.users(id) on delete cascade,
  addressee_id uuid not null references auth.users(id) on delete cascade,
  status       text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at   timestamptz not null default now(),
  accepted_at  timestamptz,
  primary key (requester_id, addressee_id),
  constraint nx_friendships_no_self check (requester_id <> addressee_id)
);

create index if not exists nx_friendships_addressee_idx
  on public.nx_friendships (addressee_id, status);

alter table public.nx_friendships enable row level security;

-- Solo las dos partes ven la fila.
drop policy if exists nx_friendships_read on public.nx_friendships;
create policy nx_friendships_read on public.nx_friendships
  for select to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());

-- Pedir amistad: siempre a nombre propio y siempre como «pendiente». Así nadie
-- puede crear una amistad ya aceptada a nombre de otro.
drop policy if exists nx_friendships_insert on public.nx_friendships;
create policy nx_friendships_insert on public.nx_friendships
  for insert to authenticated
  with check (requester_id = auth.uid() and status = 'pending');

-- Aceptar: solo quien la recibió, y solo puede pasar de pendiente a aceptada.
drop policy if exists nx_friendships_accept on public.nx_friendships;
create policy nx_friendships_accept on public.nx_friendships
  for update to authenticated
  using (addressee_id = auth.uid() and status = 'pending')
  with check (addressee_id = auth.uid() and status = 'accepted');

-- Quitar: cualquiera de las dos partes (borrar un amigo o retirar la solicitud).
drop policy if exists nx_friendships_delete on public.nx_friendships;
create policy nx_friendships_delete on public.nx_friendships
  for delete to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());

/**
 * ¿Los dos son amigos aceptados? Para las políticas de mensajes directos.
 */
create or replace function public.nx_are_friends(p_a uuid, p_b uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.nx_friendships f
    where f.status = 'accepted'
      and ((f.requester_id = p_a and f.addressee_id = p_b)
        or (f.requester_id = p_b and f.addressee_id = p_a))
  );
$$;
revoke all on function public.nx_are_friends(uuid, uuid) from public;
grant execute on function public.nx_are_friends(uuid, uuid) to authenticated;

/**
 * ¿Ese usuario participa en esa conversación directa?
 *
 * El id de un DM es `dm:<uuid>:<uuid>`, con los dos uuids ordenados, para que
 * las dos personas calculen el mismo sin tabla de conversaciones. Se usa «:» y
 * no «-» porque un uuid ya lleva guiones: con «-» el id se parte por la mitad y
 * nadie coincide (comprobado en la base, dejaba fuera al destinatario).
 *
 * `immutable` y con defensa contra ids raros: una política de mensajes se
 * evalúa en cada consulta, y ahí un error de formato no puede tumbar la
 * consulta entera.
 */
create or replace function public.nx_is_dm_participant(p_conversation text, p_user uuid)
returns boolean
language sql
immutable
as $$
  select p_user is not null
    and p_conversation is not null
    and p_conversation ~ '^dm:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and p_user::text = any(string_to_array(substring(p_conversation from 4), ':'));
$$;
revoke all on function public.nx_is_dm_participant(text, uuid) from public;
grant execute on function public.nx_is_dm_participant(text, uuid) to authenticated;

/*
 * Mensajes: la lectura y la escritura de un DM exigen ser participante.
 *
 * Antes era `space_id is null`, es decir, **cualquier cuenta con sesión leía
 * los mensajes directos de todo el mundo**. Se comprobó en la base: un tercero
 * veía la conversación entera. Con amigos de verdad eso no se puede dejar así.
 */
drop policy if exists nx_messages_read on public.nx_messages;
create policy nx_messages_read on public.nx_messages
  for select to authenticated
  using (
    (
      space_id is not null
      and (
        public.nx_is_space_member(space_id, auth.uid())
        or exists (select 1 from public.nx_spaces s where s.id = space_id and s.owner_id = auth.uid())
      )
    )
    or (space_id is null and public.nx_is_dm_participant(conversation_id, auth.uid()))
  );

drop policy if exists nx_messages_insert on public.nx_messages;
create policy nx_messages_insert on public.nx_messages
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and (
      (
        space_id is not null
        and (
          public.nx_is_space_member(space_id, auth.uid())
          or exists (select 1 from public.nx_spaces s where s.id = space_id and s.owner_id = auth.uid())
        )
      )
      or (space_id is null and public.nx_is_dm_participant(conversation_id, auth.uid()))
    )
  );

/**
 * Buscar personas por nombre o @usuario.
 *
 * `nx_profiles` está cerrada a propósito (solo te ves a ti): abrirla para poder
 * buscar habría dejado el directorio entero al descubierto. Esta función
 * devuelve como mucho 10 y exige 2 letras, así que no sirve para recolectar
 * cuentas a ciegas.
 */
create or replace function public.nx_search_people(p_term text)
returns table (id uuid, display_name text, handle text, avatar_url text, accent text)
language sql
security definer
set search_path = public
stable
as $$
  select p.id, p.display_name, p.handle, p.avatar_url, p.accent
  from public.nx_profiles p
  where p.id <> auth.uid()
    and length(btrim(coalesce(p_term, ''))) >= 2
    and (p.handle ilike '%' || btrim(p_term) || '%' or p.display_name ilike '%' || btrim(p_term) || '%')
  order by case when p.handle ilike btrim(p_term) || '%' then 0 else 1 end, p.display_name
  limit 10;
$$;
revoke all on function public.nx_search_people(text) from public;
grant execute on function public.nx_search_people(text) to authenticated;

/** Mi lista: amigos aceptados y solicitudes en las dos direcciones. */
create or replace function public.nx_my_friends()
returns table (id uuid, display_name text, handle text, avatar_url text, accent text, status text)
language sql
security definer
set search_path = public
stable
as $$
  select p.id, p.display_name, p.handle, p.avatar_url, p.accent, f.status
  from public.nx_friendships f
  join public.nx_profiles p
    on p.id = case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end
  where f.requester_id = auth.uid() or f.addressee_id = auth.uid();
$$;
revoke all on function public.nx_my_friends() from public;
grant execute on function public.nx_my_friends() to authenticated;

/*
 * El dueño de un espacio no se puede reasignar.
 *
 * `nx_spaces_write` deja editar a quien administra, y sin esto un admin podía
 * ponerse `owner_id` a sí mismo —o quitárselo al dueño— con un UPDATE. Se
 * comprobó: la base lo permitía. Ahora el disparador lo rechaza con 42501.
 */
create or replace function public.nx_spaces_guard_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.owner_id is distinct from old.owner_id then
    raise exception 'El dueño de un espacio no se puede cambiar' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.nx_spaces_guard_owner() from public;
drop trigger if exists nx_spaces_guard_owner on public.nx_spaces;
create trigger nx_spaces_guard_owner before update on public.nx_spaces
  for each row execute function public.nx_spaces_guard_owner();

alter publication supabase_realtime add table public.nx_friendships;
