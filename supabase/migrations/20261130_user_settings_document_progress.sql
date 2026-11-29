-- Jourdan: language preference + per-house document progress.
-- Creates TWO new tables. It does not touch public.profiles, quiz_answers, or any existing policy, function or trigger.

-- 1) One row per user: the language they chose (applied on every device).
create table public.user_settings (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  language    text not null check (language ~ '^[a-z]{2,3}$'),
  updated_at  timestamptz default now()
);

alter table public.user_settings enable row level security;
revoke all on public.user_settings from anon;
revoke all on public.user_settings from authenticated;
grant select, insert, update on public.user_settings to authenticated;   -- no delete

create policy "user_settings_select_own" on public.user_settings
  for select to authenticated using (user_id = auth.uid());
create policy "user_settings_insert_own" on public.user_settings
  for insert to authenticated with check (user_id = auth.uid());
create policy "user_settings_update_own" on public.user_settings
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 2) One row per user, house and document: ticked or not.
create table public.document_progress (
  user_id       uuid not null references auth.users (id) on delete cascade,
  house_id      text not null,
  document_key  text not null,
  done          boolean not null default false,
  updated_at    timestamptz default now(),
  primary key (user_id, house_id, document_key)
);

alter table public.document_progress enable row level security;
revoke all on public.document_progress from anon;
revoke all on public.document_progress from authenticated;
grant select, insert, update on public.document_progress to authenticated;   -- no delete

create policy "document_progress_select_own" on public.document_progress
  for select to authenticated using (user_id = auth.uid());
create policy "document_progress_insert_own" on public.document_progress
  for insert to authenticated with check (user_id = auth.uid());
create policy "document_progress_update_own" on public.document_progress
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
