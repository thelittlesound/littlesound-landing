// Server-only: the data behind the Plus pages and the dashboard tiles.

import { supabaseAdmin } from './supabase';
import { getCatalog } from './catalog-server';
import { getDatesByActivity } from './activity-dates-server';
import { getPicks } from './family-calendar-server';
import { browsableKids } from './kid-match';
import {
  buildBudget,
  signupOpenings,
  type BudgetEntry,
  type BudgetLimit,
  type BudgetSaved,
  type Opening,
  type SignupActivity,
  type SignupKid,
} from './plus';
import type { DateItem } from './activity-dates';

export interface SavedLite extends BudgetSaved {
  kid_id?: string | null;
}

export async function getSavedLite(userId: string): Promise<SavedLite[]> {
  const first = await supabaseAdmin
    .from('saved_activities')
    .select('activity_id, title, provider, category, price, price_unit, kid_id')
    .eq('user_id', userId);
  if (!first.error) return (first.data ?? []) as SavedLite[];
  const fallback = await supabaseAdmin
    .from('saved_activities')
    .select('activity_id, title, provider, category, price, price_unit')
    .eq('user_id', userId);
  return (fallback.data ?? []) as SavedLite[];
}

export async function getMatchKids(userId: string): Promise<SignupKid[]> {
  const { data } = await supabaseAdmin.from('profiles').select('kids').eq('id', userId).maybeSingle();
  return browsableKids(data?.kids);
}

/** Every Discover listing, shaped for matching. */
export async function getSignupCatalog(): Promise<SignupActivity[]> {
  const all = (await getCatalog()) as any[];
  return all.map((a) => ({
    id: String(a.id),
    title: a.title,
    provider: a.provider ?? '',
    category: a.category ?? '',
    theme: a.theme ?? null,
    neighborhood: a.neighborhood ?? null,
    ageMin: a.ageMin ?? null,
    ageMax: a.ageMax ?? null,
    agesKnown: a.agesKnown !== false,
    website: a.website ?? null,
    serves: a.serves ?? null,
    subcategory: a.subcategory ?? null,
    description: a.description ?? null,
  }));
}

export async function loadSignups(
  userId: string,
  opts: { kids?: SignupKid[]; saved?: SavedLite[]; catalog?: SignupActivity[]; dates?: Map<string, DateItem[]>; today: string }
): Promise<{ openings: Opening[]; undated: Record<string, number>; undatedTotal: number; kids: SignupKid[] }> {
  const [kids, saved, catalog, dates] = await Promise.all([
    opts.kids ?? getMatchKids(userId),
    opts.saved ?? getSavedLite(userId),
    opts.catalog ?? getSignupCatalog(),
    opts.dates ?? getDatesByActivity(),
  ]);
  const savedMap = new Map(saved.map((s) => [s.activity_id, s.kid_id ?? null]));
  // A saved listing that has left the catalog still shows, from the saved row.
  const ids = new Set(catalog.map((a) => a.id));
  const extra: SignupActivity[] = saved
    .filter((s) => !ids.has(s.activity_id))
    .map((s) => ({ id: s.activity_id, title: s.title ?? 'Activity', provider: s.provider ?? '', category: s.category ?? '', ageMin: null, ageMax: null, agesKnown: false }));
  const r = signupOpenings({ activities: [...catalog, ...extra], kids, dates, saved: savedMap, today: opts.today });
  return { ...r, kids };
}

export async function loadBudget(userId: string, opts: { saved?: SavedLite[]; kids?: { id: string; name: string }[]; today: string }) {
  const [saved, kids, picks, entries, limits] = await Promise.all([
    opts.saved ?? getSavedLite(userId),
    opts.kids ?? getMatchKids(userId),
    getPicks(userId),
    supabaseAdmin.from('family_budget_items').select('activity_id, season, amount_cents').eq('user_id', userId),
    supabaseAdmin.from('family_budget_limits').select('kid_key, season, limit_cents').eq('user_id', userId),
  ]);
  const dates = await getDatesByActivity(saved.map((s) => s.activity_id));
  return buildBudget({
    saved,
    kids: kids.map((k) => ({ id: k.id, name: k.name })),
    picks: picks.map((p) => ({ activityId: p.activity_id, kidId: (p as any).kid_id ?? null, status: p.status, item: p.item })),
    dates,
    entries: ((entries.data ?? []) as BudgetEntry[]),
    limits: ((limits.data ?? []) as BudgetLimit[]),
    today: opts.today,
  });
}
