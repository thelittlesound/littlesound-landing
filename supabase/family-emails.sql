-- Family welcome series + tester emails (2026-12-24).
-- Run once in the Supabase SQL editor, BEFORE pushing the code that uses it.
-- Safe to re-run.

-- One row per onboarding or tester email sent to a family, so none is sent
-- twice. Brevo's webhook (/api/brevo/webhook) fills in what happened to it.
create table if not exists public.email_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,            -- welcome, day2, day7, day14, tester-checkin, tester-feedback
  tag text,                      -- the Brevo tag, e.g. onb-day2-none (which version went out)
  email text,
  message_id text,               -- Brevo's message id, matched by the webhook
  sent_at timestamptz not null default now(),
  delivered_at timestamptz,
  opened_at timestamptz,
  clicked_at timestamptz,
  bounced_at timestamptz,
  bounce_type text,              -- hard_bounce, soft_bounce, blocked, invalid_email
  spam_at timestamptz,
  unsubscribed_at timestamptz,
  unique (user_id, kind)
);
create index if not exists email_log_message_id_idx on public.email_log (message_id);
alter table public.email_log enable row level security;  -- server only, no policies

-- Tips and seasonal notes turn off separately from registration alerts.
alter table public.profiles
  add column if not exists email_news boolean not null default true;

-- When a calendar app last fetched the family's feed: set means the feed is
-- connected, so the day-7 "sync your calendar" email is skipped.
alter table public.family_calendar_feeds
  add column if not exists last_fetched_at timestamptz;
