-- Personal goals the daily targets are working toward: body weight, body fat %,
-- A1C, or anything custom. Private to each user, like body_weights.
--
-- One row per user per metric (unique constraint), so saving a goal again
-- updates it. `current_value` is typed in by hand (A1C and body fat change
-- rarely); for the 'weight' metric the app uses your latest weight log instead.
--
-- Run this once in the Supabase Dashboard -> SQL Editor.

create table if not exists goals (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  metric         text not null,            -- 'weight', 'body_fat', 'a1c', or 'custom:<label>'
  label          text not null,
  unit           text not null default '',
  start_value    numeric,
  current_value  numeric,
  target_value   numeric not null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (user_id, metric)
);

alter table goals enable row level security;

create policy "goals_select_own" on goals
  for select using (user_id = auth.uid());

create policy "goals_insert_own" on goals
  for insert with check (user_id = auth.uid());

create policy "goals_update_own" on goals
  for update using (user_id = auth.uid());

create policy "goals_delete_own" on goals
  for delete using (user_id = auth.uid());
