-- Jourdan: saved quiz answers (one row per signed-in user).
-- Creates ONE new table. It does not touch any existing table, policy, function or trigger.

create table public.quiz_answers (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  answers     jsonb not null check (jsonb_typeof(answers) = 'object'),
  created_at  timestamptz default now(),
  updated_at  timestamptz default now(),
  unique (user_id)
);

-- Row Level Security: nobody can read or write a row that is not theirs.
alter table public.quiz_answers enable row level security;

-- No access at all for visitors who are not signed in.
revoke all on public.quiz_answers from anon;

-- Signed-in people may read, add and change rows, but never delete (no delete grant, no delete policy).
revoke all on public.quiz_answers from authenticated;
grant select, insert, update on public.quiz_answers to authenticated;

create policy "quiz_answers_select_own" on public.quiz_answers
  for select to authenticated
  using (user_id = auth.uid());

create policy "quiz_answers_insert_own" on public.quiz_answers
  for insert to authenticated
  with check (user_id = auth.uid());

create policy "quiz_answers_update_own" on public.quiz_answers
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
