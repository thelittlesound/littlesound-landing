-- Remove a child, with 30 days to bring them back (2026-12-29, approved mockup
-- https://claude.ai/artifact/MVZDYDzcwXXvpzSUpo5w5h).
-- Run once in the Supabase SQL editor, BEFORE pushing the code that uses it.
-- Safe to re-run.
--
-- Removing a child moves everything about them out of the live tables and into
-- one row here. Restoring puts it back. /api/cron/family-cleanup erases rows
-- past erase_after for good. Server only: RLS on, no client policies.

create table if not exists public.removed_kids (
  user_id uuid not null references auth.users (id) on delete cascade,
  kid_id text not null,
  kid jsonb not null,                 -- the child as stored in profiles.kids
  pos int not null default 0,         -- their place in the list (sets their color)
  kept_activities boolean not null,   -- the family's choice when removing
  saved jsonb not null default '[]'::jsonb,
  picks jsonb not null default '[]'::jsonb,
  reminders jsonb not null default '[]'::jsonb,
  budget_items jsonb not null default '[]'::jsonb,
  budget_limits jsonb not null default '[]'::jsonb,
  summer jsonb not null default '[]'::jsonb,
  removed_at timestamptz not null default now(),
  erase_after timestamptz not null default now() + interval '30 days',
  primary key (user_id, kid_id)
);
create index if not exists removed_kids_erase_after on public.removed_kids (erase_after);
alter table public.removed_kids enable row level security;

-- All or nothing: a function runs as one transaction.
create or replace function public.remove_family_kid(p_user uuid, p_kid text, p_keep boolean)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_kids jsonb;
  v_prefs text[];
  v_kid jsonb;
  v_pos int;
  v_rest jsonb;
  v_drop text[] := '{}'; -- saved activities that leave the list
begin
  if p_keep is null then return 'choose'; end if;
  select kids, preferences into v_kids, v_prefs from profiles where id = p_user for update;
  if not found or jsonb_typeof(v_kids) is distinct from 'array' then return 'missing'; end if;
  select e.k, (e.n - 1)::int into v_kid, v_pos
    from jsonb_array_elements(v_kids) with ordinality as e(k, n) where e.k->>'id' = p_kid limit 1;
  if v_kid is null then return 'missing'; end if;

  if not p_keep then
    -- Something saved for this child stays if another child has a session of it.
    select coalesce(array_agg(s.activity_id), '{}') into v_drop
      from saved_activities s
      where s.user_id = p_user and s.kid_id = p_kid
        and not exists (select 1 from calendar_picks c where c.user_id = p_user
          and c.activity_id = s.activity_id and c.kid_id is not null and c.kid_id <> p_kid);
  end if;

  insert into removed_kids (user_id, kid_id, kid, pos, kept_activities, saved, picks, reminders, budget_items, budget_limits, summer)
  values (p_user, p_kid, v_kid, v_pos, p_keep,
    (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from saved_activities t where t.user_id = p_user and t.kid_id = p_kid),
    (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from calendar_picks t where t.user_id = p_user
       and (t.kid_id = p_kid or t.activity_id = any(v_drop))),
    (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from signup_reminders t where t.user_id = p_user and t.activity_id = any(v_drop)),
    (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from family_budget_items t where t.user_id = p_user and t.activity_id = any(v_drop)),
    (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from family_budget_limits t where t.user_id = p_user and t.kid_key = p_kid),
    (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from summer_plans t where t.user_id = p_user and t.kid_id = p_kid));

  if not p_keep then
    delete from calendar_picks where user_id = p_user and (kid_id = p_kid or activity_id = any(v_drop));
    delete from signup_reminders where user_id = p_user and activity_id = any(v_drop);
    delete from family_budget_items where user_id = p_user and activity_id = any(v_drop);
    delete from saved_activities where user_id = p_user and activity_id = any(v_drop);
  end if;
  update saved_activities set kid_id = null where user_id = p_user and kid_id = p_kid;
  update calendar_picks set kid_id = null where user_id = p_user and kid_id = p_kid;
  delete from family_budget_limits where user_id = p_user and kid_key = p_kid;
  delete from summer_plans where user_id = p_user and kid_id = p_kid;

  select coalesce(jsonb_agg(e.k order by e.n), '[]') into v_rest
    from jsonb_array_elements(v_kids) with ordinality as e(k, n) where e.k->>'id' is distinct from p_kid;
  -- Family interests = the remaining kids' together (older profiles only have
  -- family-wide ones: keep those while there's still a child).
  if jsonb_array_length(v_rest) = 0 then
    v_prefs := '{}';
  elsif exists (select 1 from jsonb_array_elements(v_kids) k where k ? 'interests') then
    select coalesce(array_agg(p order by n), '{}') into v_prefs
      from unnest(v_prefs) with ordinality as u(p, n)
      where exists (select 1 from jsonb_array_elements(v_rest) k where k->'interests' ? p);
  end if;
  update profiles set kids = v_rest, preferences = v_prefs where id = p_user;
  return 'ok';
end;
$$;

create or replace function public.restore_family_kid(p_user uuid, p_kid text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  r removed_kids%rowtype;
  v_kids jsonb;
  v_prefs text[];
begin
  -- Same lock order as removing: the profile first.
  select kids, preferences into v_kids, v_prefs from profiles where id = p_user for update;
  if not found then return 'missing'; end if;
  select * into r from removed_kids where user_id = p_user and kid_id = p_kid and erase_after > now() for update;
  if not found then return 'missing'; end if;
  if jsonb_typeof(v_kids) is distinct from 'array' then v_kids := '[]'; end if;
  if jsonb_array_length(v_kids) >= 8 then return 'full'; end if;

  if not r.kept_activities then
    insert into saved_activities select * from jsonb_populate_recordset(null::saved_activities, r.saved) on conflict do nothing;
    insert into calendar_picks select * from jsonb_populate_recordset(null::calendar_picks, r.picks) on conflict do nothing;
    insert into signup_reminders select * from jsonb_populate_recordset(null::signup_reminders, r.reminders) on conflict do nothing;
    insert into family_budget_items select * from jsonb_populate_recordset(null::family_budget_items, r.budget_items) on conflict do nothing;
  end if;
  -- Theirs again, unless the family has since given it to another child.
  update saved_activities set kid_id = p_kid where user_id = p_user and kid_id is null
    and activity_id in (select x->>'activity_id' from jsonb_array_elements(r.saved) x);
  update calendar_picks c set kid_id = p_kid where c.user_id = p_user and c.kid_id is null
    and exists (select 1 from jsonb_array_elements(r.picks) x
      where x->>'kid_id' = p_kid and x->>'activity_id' = c.activity_id and x->>'session_key' = c.session_key);
  insert into family_budget_limits select * from jsonb_populate_recordset(null::family_budget_limits, r.budget_limits) on conflict do nothing;
  insert into summer_plans select * from jsonb_populate_recordset(null::summer_plans, r.summer) on conflict do nothing;

  if not exists (select 1 from jsonb_array_elements(v_kids) k where k->>'id' = p_kid) then
    v_kids := jsonb_insert(v_kids, array[least(r.pos, jsonb_array_length(v_kids))::text], r.kid);
  end if;
  select coalesce(array_agg(distinct p), '{}') into v_prefs from (
    select unnest(v_prefs) as p
    union select jsonb_array_elements_text(r.kid->'interests') where jsonb_typeof(r.kid->'interests') = 'array'
  ) u;
  update profiles set kids = v_kids, preferences = v_prefs where id = p_user;
  delete from removed_kids where user_id = p_user and kid_id = p_kid;
  return 'ok';
end;
$$;

revoke all on function public.remove_family_kid(uuid, text, boolean) from public, anon, authenticated;
revoke all on function public.restore_family_kid(uuid, text) from public, anon, authenticated;
grant execute on function public.remove_family_kid(uuid, text, boolean) to service_role;
grant execute on function public.restore_family_kid(uuid, text) to service_role;

notify pgrst, 'reload schema';
