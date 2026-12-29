-- Change or cancel (2026-12-29, approved mockup
-- https://claude.ai/artifact/MVZDYDzcwXXvpzSUpo5w5h): start fresh, email
-- choices, cancel tester Plus, close / restore / erase an account.
-- Run once in the Supabase SQL editor, BEFORE pushing the code that uses it.
-- Safe to re-run. Running it changes no family's data.

-- "Reminders you asked for" gets its own switch.
alter table public.profiles add column if not exists email_reminders boolean not null default true;
-- When a tester canceled Plus themselves (they can turn it back on for 30 days).
alter table public.family_billing add column if not exists tester_canceled_at timestamptz;

-- ── Start fresh: what a family cleared, kept 30 days ─────────────────────────
create table if not exists public.cleared_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  what text[] not null, -- saved, summer, budgets
  saved jsonb not null default '[]'::jsonb,
  picks jsonb not null default '[]'::jsonb,
  reminders jsonb not null default '[]'::jsonb,
  summer jsonb not null default '[]'::jsonb,
  budget_items jsonb not null default '[]'::jsonb,
  budget_limits jsonb not null default '[]'::jsonb,
  cleared_at timestamptz not null default now(),
  erase_after timestamptz not null default now() + interval '30 days'
);
create index if not exists cleared_items_user on public.cleared_items (user_id);
alter table public.cleared_items enable row level security;

-- ── Closed accounts: off now, erased after 30 days ───────────────────────────
create table if not exists public.account_closures (
  user_id uuid primary key references auth.users (id) on delete cascade,
  closed_at timestamptz not null default now(),
  erase_after timestamptz not null default now() + interval '30 days',
  reminded_at timestamptz,
  erasing boolean not null default false -- erasing started: can't be restored
);
alter table public.account_closures enable row level security;

-- Emails still to be removed from Brevo after an account is erased. A row
-- lives only until Brevo confirms.
create table if not exists public.brevo_removals (
  email text primary key,
  requested_at timestamptz not null default now()
);
alter table public.brevo_removals enable row level security;

create or replace function public.clear_family_items(p_user uuid, p_saved boolean, p_summer boolean, p_budgets boolean)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  r cleared_items%rowtype;
begin
  perform 1 from profiles where id = p_user for update;
  r.saved := '[]'; r.picks := '[]'; r.reminders := '[]'; r.summer := '[]'; r.budget_items := '[]'; r.budget_limits := '[]';
  r.what := '{}';
  if p_saved then
    select coalesce(jsonb_agg(to_jsonb(t)), '[]') into r.saved from saved_activities t where user_id = p_user;
    select coalesce(jsonb_agg(to_jsonb(t)), '[]') into r.picks from calendar_picks t where user_id = p_user;
    select coalesce(jsonb_agg(to_jsonb(t)), '[]') into r.reminders from signup_reminders t where user_id = p_user;
    if r.saved <> '[]' or r.picks <> '[]' or r.reminders <> '[]' then r.what := r.what || 'saved'::text; end if;
  end if;
  if p_summer then
    select coalesce(jsonb_agg(to_jsonb(t)), '[]') into r.summer from summer_plans t where user_id = p_user;
    if r.summer <> '[]' then r.what := r.what || 'summer'::text; end if;
  end if;
  if p_budgets then
    select coalesce(jsonb_agg(to_jsonb(t)), '[]') into r.budget_items from family_budget_items t where user_id = p_user;
    select coalesce(jsonb_agg(to_jsonb(t)), '[]') into r.budget_limits from family_budget_limits t where user_id = p_user;
    if r.budget_items <> '[]' or r.budget_limits <> '[]' then r.what := r.what || 'budgets'::text; end if;
  end if;
  if r.what = '{}' then return 'empty'; end if;

  insert into cleared_items (user_id, what, saved, picks, reminders, summer, budget_items, budget_limits)
  values (p_user, r.what, r.saved, r.picks, r.reminders, r.summer, r.budget_items, r.budget_limits);
  if p_saved then
    delete from calendar_picks where user_id = p_user;
    delete from signup_reminders where user_id = p_user;
    delete from saved_activities where user_id = p_user;
  end if;
  if p_summer then delete from summer_plans where user_id = p_user; end if;
  if p_budgets then
    delete from family_budget_items where user_id = p_user;
    delete from family_budget_limits where user_id = p_user;
  end if;
  return 'ok';
end;
$$;

create or replace function public.restore_family_items(p_user uuid, p_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  r cleared_items%rowtype;
  v_kids text[];
begin
  select coalesce(array_agg(k->>'id'), '{}') into v_kids
    from profiles p, jsonb_array_elements(case when jsonb_typeof(p.kids) = 'array' then p.kids else '[]' end) k where p.id = p_user;
  select * into r from cleared_items where id = p_id and user_id = p_user and erase_after > now() for update;
  if not found then return 'missing'; end if;
  -- Anything saved again since then stays as it is now.
  insert into saved_activities select * from jsonb_populate_recordset(null::saved_activities, r.saved) on conflict do nothing;
  insert into calendar_picks select * from jsonb_populate_recordset(null::calendar_picks, r.picks) on conflict do nothing;
  insert into signup_reminders select * from jsonb_populate_recordset(null::signup_reminders, r.reminders) on conflict do nothing;
  -- A child removed in the meantime: their items come back for the family.
  update saved_activities set kid_id = null where user_id = p_user and kid_id is not null and kid_id <> all(v_kids);
  update calendar_picks set kid_id = null where user_id = p_user and kid_id is not null and kid_id <> all(v_kids);
  insert into summer_plans select * from jsonb_populate_recordset(null::summer_plans, r.summer) t where t.kid_id = any(v_kids) on conflict do nothing;
  insert into family_budget_items select * from jsonb_populate_recordset(null::family_budget_items, r.budget_items) on conflict do nothing;
  insert into family_budget_limits select * from jsonb_populate_recordset(null::family_budget_limits, r.budget_limits) t
    where t.kid_key = 'family' or t.kid_key = any(v_kids) on conflict do nothing;
  -- A child who's removed but can still come back: their weeks and limits wait with them.
  update removed_kids k set
    summer = k.summer || (select coalesce(jsonb_agg(x), '[]') from jsonb_array_elements(r.summer) x where x->>'kid_id' = k.kid_id),
    budget_limits = k.budget_limits || (select coalesce(jsonb_agg(x), '[]') from jsonb_array_elements(r.budget_limits) x where x->>'kid_key' = k.kid_id)
    where k.user_id = p_user and k.kid_id <> all(v_kids);
  delete from cleared_items where id = p_id;
  return 'ok';
end;
$$;

-- Erases everything a family has. Returns:
--   login   nothing else uses this login: the caller deletes it
--   shared  it's also a provider or admin login: that side stays, untouched
--   missing p_due_only and the 30 days aren't up (or they came back)
create or replace function public.erase_family_data(p_user uuid, p_email text, p_due_only boolean)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shared boolean;
begin
  if p_due_only then
    perform 1 from account_closures where user_id = p_user and erase_after <= now() for update;
    if not found then return 'missing'; end if;
    update account_closures set erasing = true where user_id = p_user;
  else
    insert into account_closures (user_id, erase_after, erasing) values (p_user, now(), true)
      on conflict (user_id) do update set erase_after = now(), erasing = true;
  end if;
  v_shared := exists (select 1 from provider_profiles where id = p_user)
    or exists (select 1 from admin_users where id = p_user)
    or exists (select 1 from listing_claims where provider_id = p_user);

  delete from saved_activities where user_id = p_user;
  delete from calendar_picks where user_id = p_user;
  delete from signup_reminders where user_id = p_user;
  delete from summer_plans where user_id = p_user;
  delete from family_budget_items where user_id = p_user;
  delete from family_budget_limits where user_id = p_user;
  delete from family_calendar_feeds where user_id = p_user;
  delete from family_alert_log where user_id = p_user;
  delete from email_log where user_id = p_user;
  delete from promo_redemptions where user_id = p_user;
  delete from promo_attempts where user_id = p_user;
  delete from family_billing where user_id = p_user;
  delete from removed_kids where user_id = p_user;
  delete from cleared_items where user_id = p_user;
  delete from profiles where id = p_user;

  if v_shared then
    delete from account_closures where user_id = p_user;
    return 'shared';
  end if;
  if p_email is not null and p_email <> '' then
    insert into brevo_removals (email) values (lower(p_email)) on conflict do nothing;
  end if;
  return 'login'; -- the closure row stays until the login itself is deleted
end;
$$;

revoke all on function public.clear_family_items(uuid, boolean, boolean, boolean) from public, anon, authenticated;
revoke all on function public.restore_family_items(uuid, uuid) from public, anon, authenticated;
revoke all on function public.erase_family_data(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.clear_family_items(uuid, boolean, boolean, boolean) to service_role;
grant execute on function public.restore_family_items(uuid, uuid) to service_role;
grant execute on function public.erase_family_data(uuid, text, boolean) to service_role;

notify pgrst, 'reload schema';
