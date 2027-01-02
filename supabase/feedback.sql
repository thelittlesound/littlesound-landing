-- Tester feedback (2027-01-01, approved mockup
-- https://claude.ai/artifact/Kvik2BqNRQFx34Pdrfaw71): the "Share feedback"
-- button, its notes, and the switch in /admin -> Feedback that shows or hides it.
-- Run once in the Supabase SQL editor, BEFORE pushing the code that uses it.
-- Server only: RLS on, no client policies. Safe to run more than once.

create table if not exists public.site_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade, -- null: not signed in
  name text check (char_length(name) <= 80),                 -- typed by someone not signed in
  kind text check (kind in ('like', 'confusing', 'missing')), -- null: a note without a choice
  note text not null default '' check (char_length(note) <= 2000),
  page text not null,                                        -- path only, never a child's code
  device text not null check (device in ('phone', 'computer')),
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists site_feedback_created on public.site_feedback (created_at desc);
create index if not exists site_feedback_user on public.site_feedback (user_id);
alter table public.site_feedback enable row level security;

-- Site switches. 'feedback_button' on = the button shows.
create table if not exists public.site_switches (
  name text primary key,
  is_on boolean not null,
  updated_at timestamptz not null default now()
);
alter table public.site_switches enable row level security;
insert into public.site_switches (name, is_on) values ('feedback_button', true) on conflict (name) do nothing;

-- Erasing a family (erase_family_data deletes its profiles row) erases the
-- feedback it sent too, also when the login stays for a provider or admin.
create or replace function public.erase_feedback_with_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from site_feedback where user_id = old.id;
  return old;
end;
$$;
revoke all on function public.erase_feedback_with_profile() from public, anon, authenticated;
drop trigger if exists erase_feedback_with_profile on public.profiles;
create trigger erase_feedback_with_profile after delete on public.profiles
  for each row execute function public.erase_feedback_with_profile();

notify pgrst, 'reload schema';
