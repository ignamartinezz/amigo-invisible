create extension if not exists "pgcrypto";

-- Esquema canónico. La migración de inscripción (invite_token /
-- registration_open) ya está aplicada en producción; para una base nueva,
-- este create table ya la incluye.
create table if not exists events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  event_date text not null default '',
  budget text not null default '',
  notes text not null default '',
  is_drawn boolean not null default false,
  invite_token text not null unique,
  registration_open boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists participants (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  name text not null,
  phone text,
  token text not null unique,
  assigned_to_encrypted text,
  has_revealed boolean not null default false,
  wishlist_items jsonb not null default '[]'::jsonb,
  wishlist_notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists questions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  recipient_id uuid not null references participants(id) on delete cascade,
  question_text text not null,
  answer_text text,
  created_at timestamptz not null default now(),
  answered_at timestamptz
);

create index if not exists idx_participants_event on participants(event_id);
create index if not exists idx_participants_token on participants(token);
create index if not exists idx_questions_recipient on questions(recipient_id);

alter table events enable row level security;
alter table participants enable row level security;
alter table questions enable row level security;

-- Pre-arreglos del organizador (migración posterior): pares fijados antes
-- del sorteo que el algoritmo respeta al completar la cadena. Si la base ya
-- existía, correr ESTE bloque completo en el editor SQL de Supabase y
-- después: grant select, insert, update, delete on prearranged_pairs to service_role;
create table if not exists prearranged_pairs (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  giver_id uuid not null references participants(id) on delete cascade,
  target_id uuid not null references participants(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (event_id, giver_id),
  unique (event_id, target_id)
);

create index if not exists idx_prearranged_event on prearranged_pairs(event_id);

alter table prearranged_pairs enable row level security;

-- Muro de estados anónimos (migración posterior). Si la base ya existía,
-- correr ESTE bloque completo en el editor SQL de Supabase y después:
-- grant select, insert, update, delete on event_statuses to service_role;
--
-- ANONIMATO ABSOLUTO: la tabla NO tiene participant_id ni sender_id ni
-- columna de quien reacciona. Ningún backend guarda ni loguea autoría:
-- el estado se inserta solo con { event_id, content, mood } y las
-- reacciones son conteos ajustados por la RPC de abajo.
create table if not exists event_statuses (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  content text not null,
  mood text not null default '👀',
  reactions jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_event_statuses_event on event_statuses(event_id, created_at desc);

alter table event_statuses enable row level security;

-- Reacción atómica sobre un estado del evento: ajusta el conteo del emoji
-- en una sola sentencia (imposible la carrera read-modify-write) y
-- devuelve la fila actualizada, o NULL si el estado no existe o no
-- pertenece al evento (el backend responde 404 con eso).
create or replace function adjust_status_reaction(
  p_status_id uuid,
  p_event_id uuid,
  p_emoji text,
  p_delta integer
)
returns table (id uuid, content text, mood text, reactions jsonb, created_at timestamptz)
language sql
as $$
  update event_statuses
  set reactions = jsonb_set(
        coalesce(reactions, '{}'::jsonb),
        array[p_emoji],
        to_jsonb(greatest(0, coalesce((reactions ->> p_emoji)::int, 0) + p_delta))
      )
  where id = p_status_id
    and event_id = p_event_id
    and p_emoji in ('😂', '👀', '🔥', '🎁')
    and p_delta in (1, -1)
  returning id, content, mood, reactions, created_at;
$$;
