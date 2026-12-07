-- Ages in their words, area buckets, the second look and automatic adds
-- (approved mockup 2026-12-06). Safe to run more than once.

-- Suggestions: what the second look found, and which went live by themselves.
alter table public.suggested_listings add column if not exists ages_note text;       -- their age words ("Kids and teens"); age_min/age_max are the range behind them
alter table public.suggested_listings add column if not exists area_note text;       -- places its site names, for Eastside / South End / North End / Citywide
alter table public.suggested_listings add column if not exists second_look text;     -- what the second look found, one line per fact
alter table public.suggested_listings add column if not exists second_look_at timestamptz;
alter table public.suggested_listings add column if not exists auto_added boolean not null default false;

-- Listings: the card quotes their words ("per icodeschool.com") and lists the places.
alter table public.submissions add column if not exists ages_note text;
alter table public.submissions add column if not exists area_note text;

create index if not exists suggested_listings_auto_idx on public.suggested_listings (reviewed_at desc) where auto_added;

notify pgrst, 'reload schema';
