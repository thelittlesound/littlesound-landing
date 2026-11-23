-- Little Sound Plus billing state (2026-11-22).
-- Kept apart from public.profiles on purpose: families can update their own
-- profile row, so plan status lives where only the server (service role) writes.
-- Stripe gets only the parent's email; no children's details are stored here.

create table if not exists public.family_billing (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plus_tester boolean not null default false, -- December testers: Plus unlocked by us, no payment
  stripe_customer_id text unique,
  stripe_subscription_id text,
  stripe_status text, -- active, trialing, past_due, canceled, ...
  stripe_price_lookup text, -- plus_yearly, plus_founding_yearly, plus_monthly
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.family_billing enable row level security;

drop policy if exists "Families can view their own billing" on public.family_billing;
create policy "Families can view their own billing"
  on public.family_billing for select
  using (auth.uid() = user_id);

-- No insert/update/delete policies: only server routes (service role) write.

notify pgrst, 'reload schema';
