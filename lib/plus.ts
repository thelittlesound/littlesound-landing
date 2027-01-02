// Little Sound Plus: the two features in the December test (approved mockups,
// canvas https://claude.ai/artifact/JC4SS4Xw37LyeA2N2DFz5c):
//   1. Signups opening: registration openings for ANY program that fits a
//      child (age + the interests the parent picked), not only saved ones.
//   2. Season budget: what each child's saved activities add up to, from the
//      costs providers list. A fee we can't total honestly is shown, never guessed.
// Pure and client-safe: pages and the daily alerts job do the reading.

import type { DateItem } from './activity-dates';
import { fitsKid, matchesInterest, namedCategories } from './kid-match';
import { singleGender } from './picks';
import { keepPrivate } from './community';
import { plusDays, weekdayOf } from './ics';
import { formatDay, formatTime } from './activity-dates';

// ── Signups opening ─────────────────────────────────────────────────────────

export interface SignupActivity {
  id: string;
  title: string;
  provider: string;
  category: string;
  theme?: string | null;
  neighborhood?: string | null;
  ageMin: number | null;
  ageMax: number | null;
  /** false: no ages on file. Such listings only show when saved. */
  agesKnown?: boolean;
  website?: string | null;
  serves?: string | null;
  subcategory?: string | null;
  description?: string | null;
}

export interface SignupKid {
  id: string;
  name: string;
  age: number | null;
  interests: string[];
}

export type OpeningStage = 'open' | 'week' | 'month' | 'later';

export interface Opening {
  activityId: string;
  title: string;
  provider: string;
  website: string | null;
  neighborhood: string | null;
  category: string;
  /** Registration opens (YYYY-MM-DD) and its time, if known. */
  date: string;
  time: string | null;
  /** Registration closes, if known. */
  closes: string | null;
  label: string | null;
  /** Ids of the kids it fits. */
  kidIds: string[];
  saved: boolean;
  /** One true reason it's here ("Likes Arts"), when not saved. */
  reason: string | null;
  stage: OpeningStage;
}

export const SIGNUP_HORIZON_DAYS = 120;

/** Which kids an activity is for: the child it was saved for, or a fit by age and interests. */
export function kidsFor(
  a: SignupActivity,
  kids: SignupKid[],
  saved: Map<string, string | null>
): string[] {
  if (saved.has(a.id)) {
    // Saved: always shown. For the child it was saved for; else whoever it fits by age.
    const savedFor = saved.get(a.id) ?? null;
    if (savedFor && kids.some((k) => k.id === savedFor)) return [savedFor];
    if (kids.length <= 1) return kids.map((k) => k.id);
    const byAge = kids.filter((k) => fitsByAge(a, k)).map((k) => k.id);
    return byAge.length ? byAge : kids.map((k) => k.id);
  }
  if (a.agesKnown === false) return []; // never claim a fit we can't check
  if (keepPrivate(a)) return []; // never suggested for a child (lib/community.ts)
  if (singleGender({ title: a.title, serves: a.serves ?? null })) return []; // we don't know who it's for
  return kids
    .filter((k) => k.age != null && fitsKid({ ageMin: a.ageMin, ageMax: a.ageMax, category: a.category, theme: a.theme ?? null }, k))
    .map((k) => k.id);
}

function fitsByAge(a: SignupActivity, k: SignupKid): boolean {
  if (a.agesKnown === false || k.age == null) return true;
  return k.age >= (a.ageMin ?? 0) && k.age <= (a.ageMax ?? 99);
}

/** "Likes Arts", "Early Childhood", or "Fits age 10": the first true reason. */
export function fitReason(a: SignupActivity, kid: SignupKid): string {
  const named = namedCategories(kid);
  if (matchesInterest({ category: a.category, theme: a.theme ?? null }, named)) {
    const c = named.has(a.category) ? a.category : a.theme ?? a.category;
    return `Likes ${c}`;
  }
  if (a.category === 'Early Childhood' && kid.age != null && kid.age <= 5) return 'Early Childhood';
  return kid.age != null ? `Fits age ${kid.age}` : 'Fits their age';
}

export function stageOf(date: string, closes: string | null, today: string): OpeningStage | null {
  if (date < today) return (closes ?? '') >= today ? 'open' : null;
  if (date <= plusDays(today, 7)) return 'week';
  if (date <= plusDays(today, 31)) return 'month';
  if (date <= plusDays(today, SIGNUP_HORIZON_DAYS)) return 'later';
  return null;
}

const STAGE_ORDER: OpeningStage[] = ['open', 'week', 'month', 'later'];

/**
 * Registration openings for the family's kids, soonest first, plus how many
 * fitting programs have no signup date posted yet.
 */
export function signupOpenings(opts: {
  activities: SignupActivity[];
  kids: SignupKid[];
  dates: Map<string, DateItem[]>;
  /** Saved activity id → the child it was saved for (null: no child). */
  saved: Map<string, string | null>;
  today: string;
}): { openings: Opening[]; undated: Record<string, number>; undatedTotal: number } {
  const { activities, kids, dates, saved, today } = opts;
  const openings: Opening[] = [];
  const undated: Record<string, number> = {};
  let undatedTotal = 0;
  const seen = new Set<string>();
  for (const a of activities) {
    if (seen.has(a.id)) continue;
    seen.add(a.id);
    const kidIds = kidsFor(a, kids, saved);
    if (!kidIds.length) continue;
    const isSaved = saved.has(a.id);
    const first = kids.find((k) => k.id === kidIds[0])!;
    let any = false;
    const regs = (dates.get(a.id) ?? []).filter((i) => i.kind === 'registration' && i.start_date);
    const keys = new Set<string>();
    for (const r of regs) {
      const stage = stageOf(r.start_date!, r.end_date, today);
      if (!stage) continue;
      const key = `${r.start_date}|${r.start_time ?? ''}`;
      if (keys.has(key)) continue;
      keys.add(key);
      any = true;
      openings.push({
        activityId: a.id,
        title: a.title,
        provider: a.provider,
        website: a.website ?? null,
        neighborhood: a.neighborhood ?? null,
        category: a.category,
        date: r.start_date!,
        time: r.start_time,
        closes: r.end_date,
        label: r.label,
        kidIds,
        saved: isSaved,
        reason: isSaved ? null : fitReason(a, first),
        stage,
      });
    }
    // No opening ahead (or open now): nothing posted yet for this season.
    if (!any && !regs.some((r) => (r.start_date ?? '') >= today || (r.end_date ?? '') >= today)) {
      undatedTotal += 1;
      for (const id of kidIds) undated[id] = (undated[id] ?? 0) + 1;
    }
  }
  openings.sort(
    (x, y) =>
      STAGE_ORDER.indexOf(x.stage) - STAGE_ORDER.indexOf(y.stage) ||
      x.date.localeCompare(y.date) ||
      (x.time ?? '').localeCompare(y.time ?? '') ||
      x.title.localeCompare(y.title)
  );
  return { openings, undated, undatedTotal };
}

const DAY: Record<string, string> = { MO: 'Mon', TU: 'Tue', WE: 'Wed', TH: 'Thu', FR: 'Fri', SA: 'Sat', SU: 'Sun' };

/** "today at 9am", "tomorrow", "Tue, Dec 2 at 9am". */
export function openingWhen(date: string, time: string | null, today: string): string {
  const at = time ? ` at ${formatTime(time)}` : '';
  if (date === today) return `today${at}`;
  if (date === plusDays(today, 1)) return `tomorrow${at}`;
  return `${DAY[weekdayOf(date)] ?? ''}, ${formatDay(date, today)}${at}`;
}

/** Openings in the next month (this week + later this month), for the dashboard tile. */
export function soonCount(openings: Opening[]): number {
  return openings.filter((o) => o.stage === 'week' || o.stage === 'month').length;
}

// ── Seasons ─────────────────────────────────────────────────────────────────

export type SeasonName = 'winter' | 'spring' | 'summer' | 'fall';
export const SEASON_RE = /^\d{4}-(winter|spring|summer|fall)$/;

/** "2027-03-03" → "2027-spring". Winter runs Dec–Feb and is named by its January's year. */
export function seasonOf(date: string): string {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7));
  if (m === 12) return `${y + 1}-winter`;
  if (m <= 2) return `${y}-winter`;
  if (m <= 5) return `${y}-spring`;
  if (m <= 8) return `${y}-summer`;
  return `${y}-fall`;
}

const NEXT: Record<SeasonName, SeasonName> = { winter: 'spring', spring: 'summer', summer: 'fall', fall: 'winter' };

export function nextSeason(key: string): string {
  const [y, s] = key.split('-') as [string, SeasonName];
  const n = NEXT[s];
  return `${n === 'winter' ? Number(y) + 1 : Number(y)}-${n}`;
}

/** The season holding today and the ones after it. */
export function seasonsFrom(today: string, n = 4): string[] {
  const out = [seasonOf(today)];
  while (out.length < n) out.push(nextSeason(out[out.length - 1]));
  return out;
}

/** "Spring 2027"; winter spans the new year: "Winter 2026–27". */
export function seasonLabel(key: string): string {
  const [y, s] = key.split('-');
  const name = s.charAt(0).toUpperCase() + s.slice(1);
  if (s === 'winter') return `${name} ${Number(y) - 1}–${String(y).slice(2)}`;
  return `${name} ${y}`;
}

export function seasonName(key: string): string {
  const s = key.split('-')[1] ?? '';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ── Season budget ───────────────────────────────────────────────────────────

export interface BudgetSaved {
  activity_id: string;
  title: string | null;
  provider: string | null;
  category: string | null;
  price: number | null;
  price_unit: string | null;
  kid_id?: string | null;
}

export interface BudgetPick {
  activityId: string;
  kidId: string | null;
  status: string;
  item: DateItem;
}

export interface BudgetEntry {
  activity_id: string;
  season: string | null;
  amount_cents: number | null;
}

export interface BudgetLimit {
  kid_key: string;
  season: string;
  limit_cents: number;
}

export interface BudgetKid {
  id: string;
  name: string;
}

/** A listed price that is the whole cost of the thing, so it can be added up as is. */
export const WHOLE_UNITS = new Set(['season', 'session', 'camp', 'quarter', 'year', 'term', 'program']);

export type BudgetCost =
  /** Counted from the provider's listed price. */
  | { kind: 'listed'; cents: number; text: string }
  /** Counted from what the parent entered. */
  | { kind: 'yours'; cents: number; text: string }
  /** A rate we can't total (per month, per class…): shown, not counted. */
  | { kind: 'rate'; text: string }
  /** No fee on file: "Fees on their site". */
  | { kind: 'unknown' };

export interface BudgetItem {
  activityId: string;
  title: string;
  provider: string | null;
  category: string | null;
  kidKey: string; // a kid id, or FAMILY_KEY
  season: string | null;
  /** The parent chose the season (vs. from dates). */
  seasonChosen: boolean;
  cost: BudgetCost;
  /** The listed price, for "Add what you'll pay" hints. */
  listed: string | null;
}

export const FAMILY_KEY = 'family';

export function money(cents: number): string {
  const d = cents / 100;
  return '$' + (Number.isInteger(d) ? d.toLocaleString('en-US') : d.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
}

function unitText(unit: string | null): string {
  const u = (unit ?? '').trim().toLowerCase();
  return u ? ` a ${u}` : '';
}

/** A dated week (or shorter) session: one camp week. */
function isWeekSession(i: DateItem): boolean {
  if (i.kind !== 'session' || !i.start_date) return false;
  const end = i.end_date ?? i.start_date;
  const days = (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${i.start_date}T00:00:00Z`)) / 86_400_000;
  return days >= 0 && days <= 6;
}

/** Where an item's season comes from when the parent hasn't chosen one: picked sessions first, then the listing's next session. */
export function datedSeason(activityId: string, picks: BudgetPick[], dates: DateItem[], today: string): string | null {
  const mine = picks
    .filter((p) => p.activityId === activityId && p.status !== 'gone' && p.item?.start_date && (p.item.end_date ?? p.item.start_date) >= today)
    .map((p) => p.item.start_date!)
    .sort();
  if (mine.length) return seasonOf(mine[0] < today ? today : mine[0]);
  const next = dates
    .filter((i) => i.kind === 'session' && i.start_date && (i.end_date ?? i.start_date) >= today)
    .map((i) => (i.start_date! < today ? today : i.start_date!))
    .sort();
  return next.length ? seasonOf(next[0]) : null;
}

export function costOf(
  s: BudgetSaved,
  season: string | null,
  entry: BudgetEntry | undefined,
  picks: BudgetPick[]
): BudgetCost {
  if (entry?.amount_cents != null) return { kind: 'yours', cents: entry.amount_cents, text: 'You entered' };
  if (s.price == null) return { kind: 'unknown' };
  const unit = (s.price_unit ?? '').trim().toLowerCase();
  const cents = Math.round(s.price * 100);
  if (WHOLE_UNITS.has(unit)) return { kind: 'listed', cents, text: `Listed ${money(cents)}${unitText(unit)}` };
  if (unit === 'week' && season) {
    const weeks = new Set(
      picks
        .filter((p) => p.activityId === s.activity_id && p.status !== 'gone' && isWeekSession(p.item) && seasonOf(p.item.start_date!) === season)
        .map((p) => `${p.kidId ?? ''}|${p.item.start_date}`)
    ).size;
    if (weeks > 0) return { kind: 'listed', cents: cents * weeks, text: `${weeks} ${weeks === 1 ? 'week' : 'weeks'} on your calendar × ${money(cents)}` };
  }
  return { kind: 'rate', text: `${money(cents)}${unitText(unit)}` };
}

export interface BudgetKidSeason {
  kidKey: string;
  name: string;
  items: BudgetItem[];
  totalCents: number;
  /** Items shown but not in the total (rate or no fee listed). */
  notCounted: number;
  limitCents: number | null;
}

export interface BudgetSeason {
  key: string;
  label: string;
  kids: BudgetKidSeason[];
  totalCents: number;
  notCounted: number;
}

export function buildBudget(opts: {
  saved: BudgetSaved[];
  kids: BudgetKid[];
  picks: BudgetPick[];
  dates: Map<string, DateItem[]>;
  entries: BudgetEntry[];
  limits: BudgetLimit[];
  today: string;
  seasons?: string[];
}): { seasons: BudgetSeason[]; undated: BudgetItem[] } {
  const { saved, kids, picks, dates, entries, limits, today } = opts;
  const seasonKeys = opts.seasons ?? seasonsFrom(today);
  const entryBy = new Map(entries.map((e) => [e.activity_id, e]));
  const kidIds = new Set(kids.map((k) => k.id));
  const items: BudgetItem[] = saved.map((s) => {
    const entry = entryBy.get(s.activity_id);
    const chosen = entry?.season && SEASON_RE.test(entry.season) ? entry.season : null;
    const season = chosen ?? datedSeason(s.activity_id, picks, dates.get(s.activity_id) ?? [], today);
    const kidKey = s.kid_id && kidIds.has(s.kid_id) ? s.kid_id : kids.length === 1 ? kids[0].id : FAMILY_KEY;
    return {
      activityId: s.activity_id,
      title: s.title ?? 'Activity',
      provider: s.provider,
      category: s.category,
      kidKey,
      season,
      seasonChosen: !!chosen,
      cost: costOf(s, season, entry, picks),
      listed: s.price != null ? `${money(Math.round(s.price * 100))}${unitText(s.price_unit)}` : null,
    };
  });

  const owners: { key: string; name: string }[] = [
    ...kids.map((k) => ({ key: k.id, name: k.name || 'Your child' })),
    ...(items.some((i) => i.kidKey === FAMILY_KEY) ? [{ key: FAMILY_KEY, name: 'Not tied to a child' }] : []),
  ];

  const seasons: BudgetSeason[] = seasonKeys.map((key) => {
    const ks = owners.map((o) => {
      const mine = items.filter((i) => i.season === key && i.kidKey === o.key);
      const totalCents = mine.reduce((sum, i) => sum + (i.cost.kind === 'listed' || i.cost.kind === 'yours' ? i.cost.cents : 0), 0);
      const lim = limits.find((l) => l.kid_key === o.key && l.season === key);
      return {
        kidKey: o.key,
        name: o.name,
        items: mine,
        totalCents,
        notCounted: mine.filter((i) => i.cost.kind === 'rate' || i.cost.kind === 'unknown').length,
        limitCents: lim ? lim.limit_cents : null,
      };
    });
    return {
      key,
      label: seasonLabel(key),
      kids: ks.filter((k) => k.kidKey !== FAMILY_KEY || k.items.length),
      totalCents: ks.reduce((s, k) => s + k.totalCents, 0),
      notCounted: ks.reduce((s, k) => s + k.notCounted, 0),
    };
  });
  // Seasons before the first tab (none: tabs start at today's) or with no date: the parent picks.
  const undated = items.filter((i) => !i.season || !seasonKeys.includes(i.season));
  return { seasons, undated };
}

/** The season the dashboard tile shows: the first with anything in it, else today's. */
export function headlineSeason(seasons: BudgetSeason[]): BudgetSeason | null {
  return seasons.find((s) => s.kids.some((k) => k.items.length)) ?? seasons[0] ?? null;
}
