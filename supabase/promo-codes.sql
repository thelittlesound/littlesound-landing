-- Promo codes (2026-12-06): a code turns Plus on for free (family_billing.plus_tester)
-- until an admin ends it in /admin → Codes. No payment, no Stripe.
-- Server only: RLS on, no client policies. Safe to run more than once.

create table if not exists public.promo_codes (
  code text primary key check (code ~ '^[A-Z0-9]{3,32}$'),
  note text,
  max_uses int check (max_uses is null or max_uses > 0), -- null = no limit
  open boolean not null default true,                    -- closed: no new families
  created_by text,
  created_at timestamptz not null default now()
);

create table if not exists public.promo_redemptions (
  code text not null references public.promo_codes (code) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  redeemed_at timestamptz not null default now(),
  ended_at timestamptz,                                  -- set when an admin ends Plus
  primary key (code, user_id)
);

-- Failed tries, to slow down guessing (10 an hour per account).
create table if not exists public.promo_attempts (
  user_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists promo_attempts_user_at on public.promo_attempts (user_id, at);

alter table public.promo_codes enable row level security;
alter table public.promo_redemptions enable row level security;
alter table public.promo_attempts enable row level security;

-- One family uses a code: checked and saved in one step, so a limit can't be
-- passed by two families at the same moment.
create or replace function public.redeem_promo_code(p_code text, p_user uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.promo_codes%rowtype;
  used int;
begin
  select * into c from public.promo_codes where code = p_code for update;
  if not found or not c.open then
    return 'invalid';
  end if;
  if exists (select 1 from public.promo_redemptions where code = p_code and user_id = p_user) then
    return 'already';
  end if;
  if c.max_uses is not null then
    select count(*) into used from public.promo_redemptions where code = p_code;
    if used >= c.max_uses then
      return 'full';
    end if;
  end if;
  insert into public.promo_redemptions (code, user_id) values (p_code, p_user);
  insert into public.family_billing (user_id, plus_tester) values (p_user, true)
    on conflict (user_id) do update set plus_tester = true, updated_at = now();
  return 'ok';
end;
$$;

revoke all on function public.redeem_promo_code(text, uuid) from public, anon, authenticated;
grant execute on function public.redeem_promo_code(text, uuid) to service_role;

notify pgrst, 'reload schema';
