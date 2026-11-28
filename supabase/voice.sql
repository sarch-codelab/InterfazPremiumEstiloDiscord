-- ===========================================================================
-- RYVAK — señalización de voz (WebRTC)
-- ---------------------------------------------------------------------------
-- Pega este archivo DESPUÉS de schema.sql en el SQL Editor.
--
-- Por qué una tabla y no un servidor propio: WebRTC necesita un canal para
-- intercambiar ofertas, respuestas y candidatos ICE. Supabase Realtime ya
-- transporta esos mensajes de forma autenticada, así que no hace falta
-- levantar un servidor de señalización aparte.
--
-- El audio NO pasa por aquí: va directo entre navegadores (P2P) o por el
-- SFU que conectes después. Esto solo mueve las "cartas" del protocolo.
-- ===========================================================================

create table if not exists public.nx_voice_signals (
  id          bigserial primary key,
  -- Una "sala" es un canal de voz: voice:<channel_id>
  room_id     text not null,
  from_user   uuid not null references auth.users(id) on delete cascade,
  to_user     uuid not null references auth.users(id) on delete cascade,
  -- offer | answer | ice | join | leave
  kind        text not null check (kind in ('offer', 'answer', 'ice', 'join', 'leave')),
  payload     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

-- Índice para que cada cliente lea solo lo dirigido a él, y caduque rápido.
create index if not exists nx_voice_signals_inbox_idx
  on public.nx_voice_signals (to_user, created_at desc);

create index if not exists nx_voice_signals_room_idx
  on public.nx_voice_signals (room_id, created_at desc);

alter table public.nx_voice_signals enable row level security;

-- Solo el destinatario lee sus señales.
drop policy if exists nx_voice_signals_read on public.nx_voice_signals;
create policy nx_voice_signals_read on public.nx_voice_signals
  for select using (to_user = auth.uid());

-- Solo puedes enviar señales firmadas con tu propia identidad.
drop policy if exists nx_voice_signals_insert on public.nx_voice_signals;
create policy nx_voice_signals_insert on public.nx_voice_signals
  for insert with check (from_user = auth.uid());

-- Puedes borrar las que enviaste (limpieza) o las que recibiste.
drop policy if exists nx_voice_signals_delete on public.nx_voice_signals;
create policy nx_voice_signals_delete on public.nx_voice_signals
  for delete using (from_user = auth.uid() or to_user = auth.uid());

-- Realtime para que lleguen sin encuesta (polling).
alter publication supabase_realtime add table public.nx_voice_signals;

-- ---------------------------------------------------------------------------
-- Limpieza: las señales caducan. Una oferta de hace 3 minutos no sirve.
-- Programar con pg_cron si está disponible; si no, se limpia al entrar.
-- ---------------------------------------------------------------------------
create or replace function public.nx_prune_voice_signals()
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.nx_voice_signals
  where created_at < now() - interval '2 minutes';
$$;

-- ---------------------------------------------------------------------------
-- Presencia en canales de voz: quién está conectado a qué.
-- ---------------------------------------------------------------------------
create table if not exists public.nx_voice_presence (
  room_id    text not null,
  user_id    uuid not null references auth.users(id) on delete cascade,
  display    text not null default 'Jugador',
  muted      boolean not null default false,
  deafened   boolean not null default false,
  joined_at  timestamptz not null default now(),
  primary key (room_id, user_id)
);

alter table public.nx_voice_presence enable row level security;

drop policy if exists nx_voice_presence_read on public.nx_voice_presence;
create policy nx_voice_presence_read on public.nx_voice_presence for select using (true);

drop policy if exists nx_voice_presence_write on public.nx_voice_presence;
create policy nx_voice_presence_write on public.nx_voice_presence
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

alter publication supabase_realtime add table public.nx_voice_presence;

-- ===========================================================================
-- Nota sobre escalado
-- ---------------------------------------------------------------------------
-- Esto es malla P2P: sirve bien hasta ~4 personas por canal. Para 5+ hay que
-- poner un SFU (LiveKit, mediasoup o Janus) y estas tablas siguen valiendo
-- para la sala y la presencia; el audio deja de ir entre pares.
-- ===========================================================================
