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
