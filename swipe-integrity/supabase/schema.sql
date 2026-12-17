create table if not exists public.leaderboard_scores (
  id uuid primary key default gen_random_uuid(),
  player_name text not null check (char_length(btrim(player_name)) between 1 and 40),
  time_seconds integer not null check (time_seconds between 0 and 86400),
  created_at timestamptz not null default now()
);

create index if not exists leaderboard_scores_ranking_idx
  on public.leaderboard_scores (time_seconds, created_at);

alter table public.leaderboard_scores enable row level security;

grant select, insert on public.leaderboard_scores to anon, authenticated;

drop policy if exists "Anyone can read leaderboard scores" on public.leaderboard_scores;
create policy "Anyone can read leaderboard scores"
  on public.leaderboard_scores
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Anyone can submit a leaderboard score" on public.leaderboard_scores;
create policy "Anyone can submit a leaderboard score"
  on public.leaderboard_scores
  for insert
  to anon, authenticated
  with check (
    char_length(btrim(player_name)) between 1 and 40
    and time_seconds between 0 and 86400
  );

create table if not exists public.leaderboard_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.leaderboard_admins enable row level security;

grant select on public.leaderboard_admins to authenticated;

drop policy if exists "Admins can read their own role" on public.leaderboard_admins;
create policy "Admins can read their own role"
  on public.leaderboard_admins
  for select
  to authenticated
  using (user_id = auth.uid());
