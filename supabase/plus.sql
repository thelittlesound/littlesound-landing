-- Little Sound Plus: season budget (2026-11-23).
-- What a parent typed in for a saved activity (the amount they'll pay, or the
-- season it counts toward) and their optional limit per child per season.
-- Money amounts only: no children's details beyond the profile's own kid id.
-- Read and written only by server routes (service role) after a Plus check;
-- families can read their own rows.

create table if not exists public.family_budget_items (
  user_id uuid not null references auth.users (id) on delete cascade,
  activity_id text not null,
  season text check (season is null or season ~ '^\d{4}-(winter|spring|summer|fall)$'),
  amount_cents integer check (amount_cents is null or (amount_cents >= 0 and amount_cents <= 10000000)),
  updated_at timestamptz not null default now(),
  primary key (user_id, activity_id)
);

create table if not exists public.family_budget_limits (
  user_id uuid not null references auth.users (id) on delete cascade,
  kid_key text not null, -- a profile kid id (k_...) or 'family'
  season text not null check (season ~ '^\d{4}-(winter|spring|summer|fall)$'),
  limit_cents integer not null check (limit_cents > 0 and limit_cents <= 10000000),
  updated_at timestamptz not null default now(),
  primary key (user_id, kid_key, season)
);

alter table public.family_budget_items enable row level security;
alter table public.family_budget_limits enable row level security;

drop policy if exists "Families can view their own budget items" on public.family_budget_items;
create policy "Families can view their own budget items"
  on public.family_budget_items for select using (auth.uid() = user_id);

drop policy if exists "Families can view their own budget limits" on public.family_budget_limits;
create policy "Families can view their own budget limits"
  on public.family_budget_limits for select using (auth.uid() = user_id);

-- No insert/update/delete policies: only server routes write.

notify pgrst, 'reload schema';
