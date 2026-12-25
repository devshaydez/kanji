-- Kanji Postgres schema. Run once against a free Postgres (Supabase or Neon).
-- The app also creates kanji_app_state for its snapshot store when DATABASE_URL
-- is set; these normalized tables are the reporting and migration target.
create extension if not exists pgcrypto;
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  name text not null, address text unique, demo boolean not null default false,
  auth text not null, streak int not null default 0, last_read_day date,
  badges text[] not null default '{}', settings jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create table if not exists books (
  id text primary key, gutenberg_id int not null, title text not null,
  author text not null, category text not null, approx_words int,
  walrus_blob_id text, walrus_end_epoch bigint
);
create table if not exists goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  book_id text not null references books(id), total_pages int not null,
  pledge_micro bigint not null, status text not null default 'active',
  demo boolean not null default false, pledge_object_id text, tx_digest text,
  returned_micro bigint not null default 0, charity_micro bigint not null default 0,
  current_page int not null default 1, bookmarks int[] not null default '{}',
  goal_end timestamptz not null, final_deadline timestamptz not null,
  created_at timestamptz not null default now()
);
create table if not exists milestones (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references goals(id) on delete cascade,
  idx int not null, start_page int not null, end_page int not null,
  share_micro bigint not null, deadline timestamptz not null,
  status text not null default 'open', passed_at timestamptz,
  unique (goal_id, idx)
);
create table if not exists reading_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  goal_id uuid not null references goals(id) on delete cascade,
  page int not null, active_seconds int not null default 0,
  scroll_end boolean not null default false,
  started_at timestamptz not null default now(), last_heartbeat timestamptz not null default now()
);
create table if not exists page_reads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  goal_id uuid not null references goals(id) on delete cascade,
  page int not null, active_seconds int not null, counted boolean not null,
  at timestamptz not null default now()
);
create table if not exists checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  goal_id uuid not null references goals(id) on delete cascade,
  milestone_idx int not null, mode text not null, status text not null default 'open',
  questions jsonb not null, answers jsonb not null default '[]',
  score_percent int, reasons jsonb, transcript_hash text, transcript_blob_id text,
  retry_at timestamptz, created_at timestamptz not null default now()
);
create table if not exists appeals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  checkin_id uuid not null references checkins(id) on delete cascade,
  note text, status text not null default 'open', at timestamptz not null default now()
);
create table if not exists clubs (
  id text primary key, name text not null, book_id text references books(id), note text
);
create table if not exists club_members (
  club_id text not null references clubs(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  primary key (club_id, user_id)
);
create table if not exists reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  goal_id uuid not null references goals(id) on delete cascade,
  milestone_idx int not null, due_at timestamptz not null,
  sent_at timestamptz, unique (goal_id, milestone_idx, due_at)
);
create index if not exists goals_user_idx on goals(user_id);
create index if not exists page_reads_goal_idx on page_reads(goal_id, page);
