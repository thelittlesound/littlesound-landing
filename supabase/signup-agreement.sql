-- When each family agreed to the terms and privacy policy at signup, and the
-- dates on the versions they saw (lib/legal.ts). Run before pushing the code.
-- Safe to run more than once. Erased with the rest of the profile.
alter table public.profiles add column if not exists agreed_at timestamptz;
alter table public.profiles add column if not exists agreed_terms text;
alter table public.profiles add column if not exists agreed_privacy text;

-- Families can edit their own profile, but not this record: only the server
-- (service role) can set it.
create or replace function public.keep_signup_agreement()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.agreed_at := old.agreed_at;
    new.agreed_terms := old.agreed_terms;
    new.agreed_privacy := old.agreed_privacy;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_keep_signup_agreement on public.profiles;
create trigger profiles_keep_signup_agreement
  before update on public.profiles
  for each row execute function public.keep_signup_agreement();

notify pgrst, 'reload schema';
