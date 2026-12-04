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
