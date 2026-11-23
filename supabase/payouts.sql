-- Provider payouts through Stripe Connect (2026-11-23).
-- One row per provider account: the plan they chose and their Stripe
-- connected account. Bank and identity details stay with Stripe; we keep only
-- the account id, status flags and the bank's last four digits for display.
-- Read by the provider; written only by server routes (service role).

create table if not exists public.provider_payouts (
  provider_id uuid primary key references auth.users (id) on delete cascade,
  plan text check (plan in ('partner', 'pro')),
  stripe_account_id text unique,
  details_submitted boolean not null default false,
  payouts_enabled boolean not null default false,
  transfers_status text,
  bank_last4 text,
  requirements_due integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.provider_payouts enable row level security;

drop policy if exists "Providers can view their own payouts" on public.provider_payouts;
create policy "Providers can view their own payouts"
  on public.provider_payouts for select using (auth.uid() = provider_id);

-- No insert/update/delete policies: only server routes write.

notify pgrst, 'reload schema';
