-- Agent tab inbox (2026-12-04): suggestions can be held ("Hold") out of the
-- way until an admin comes back to them. Safe to run more than once.
alter table public.suggested_listings drop constraint if exists suggested_listings_status_check;
alter table public.suggested_listings
  add constraint suggested_listings_status_check check (status in ('pending', 'held', 'added', 'dismissed'));

notify pgrst, 'reload schema';
