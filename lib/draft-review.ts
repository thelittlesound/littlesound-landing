// Sorts the date agent's drafts for /admin → Agent, and holds the year checks
// that decide() uses before publishing on its own (approved mockup 2027-01-01,
// https://claude.ai/artifact/6g16174qX5FndaLu2y9LNX). Pure: safe to test.

import type { DateItem } from '@/lib/activity-dates';

type Item = Pick<DateItem, 'kind' | 'label' | 'start_date' | 'end_date' | 'days_of_week' | 'source_excerpt'>;
export interface DraftLike {
  items: Item[];
  warnings: string[];
  reason: string | null;
}

// ── Is the year right? ───────────────────────────────────────────────────────

const WD = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const DAY_WORD: Record<string, RegExp> = {
  MO: /\bmon(day)?s?\b/i,
  TU: /\btue?s?(day)?s?\b/i,
  WE: /\bwed(nesday)?s?\b/i,
  TH: /\bthu(r|rs|rsday)?s?\b/i,
  FR: /\bfri(day)?s?\b/i,
  SA: /\bsat(urday)?s?\b/i,
  SU: /\bsun(day)?s?\b/i,
};
const dayIndex = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay(); // UTC: calendar math only
const span = (i: Item) => (i.start_date && i.end_date ? (Date.parse(i.end_date) - Date.parse(i.start_date)) / 86_400_000 : null);

/** The year is written in the quote, or its weekdays only fit that year. */
export function yearProven(i: Item): boolean {
  const date = i.start_date ?? i.end_date;
  if (!date) return true;
  const quote = i.source_excerpt ?? '';
  const year = date.slice(0, 4);
  if (quote.includes(year) || new RegExp(`\\d/${year.slice(2)}(?!\\d)`).test(quote)) return true;
  // "Mondays … January 25–March 29": both ends really are Mondays this year.
  const ends = [i.start_date, i.end_date].filter((d): d is string => !!d);
  if (ends.every((d) => DAY_WORD[WD[dayIndex(d)]].test(quote))) return true;
  // A camp week that runs Monday to Thursday, Friday or Saturday.
  const days = span(i);
  return days !== null && days >= 3 && days <= 5 && dayIndex(i.start_date!) === 1;
}

/** A 3 to 5 day run that touches a weekend: often last year's camp week read as this year's. */
export function yearDoubtful(i: Item): boolean {
  const days = span(i);
  if (days === null || days < 2 || days > 4 || yearProven(i)) return false;
  const start = dayIndex(i.start_date!);
  return start === 0 || start + days >= 6;
}

/** One page is one schedule: three dates that prove the year cover the rest, unless one argues against it. */
export function yearSettled(items: Item[], unproven: Item[]): boolean {
  return unproven.length === 0 || (items.length - unproven.length >= 3 && !unproven.some(yearDoubtful));
}

const SEASON =
  /\b(spring|summer|fall|autumn|winter|jan(uary)?|feb(ruary)?|march|april|june|july|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?|20\d\d)\b/i;
/** A weekly class with no dates, tied to a season: families would see it as running now. */
export const seasonTied = (i: Item) =>
  i.kind === 'session' && !i.start_date && !i.end_date && SEASON.test(`${i.label ?? ''} ${i.source_excerpt ?? ''}`);

/** Without a year on the page, a date this close is taken as the coming one. */
const SOON_DAYS = 90;
/**
 * The dates of a suggested listing that are safe to show when it goes live:
 * the year is settled, or the date is soon and nothing argues against it, and
 * no undated class is tied to a season. The rest are left off (the date agent
 * reads the site again later), never shown a year out.
 */
export function safeDates<T extends Item>(items: T[], today: string): T[] {
  const unproven = items.filter((i) => !yearProven(i));
  const settled = yearSettled(items, unproven);
  const soon = new Date(Date.parse(`${today}T00:00:00Z`) + SOON_DAYS * 86_400_000).toISOString().slice(0, 10);
  return items.filter((i) => !seasonTied(i) && (settled || yearProven(i) || (!yearDoubtful(i) && (i.start_date ?? i.end_date ?? '') <= soon)));
}

// ── Sorting the inbox ────────────────────────────────────────────────────────

export const LOOK_GROUPS = [
  { key: 'year', label: 'Season or year looks wrong' },
  { key: 'conflict', label: 'Their site disagrees with itself' },
  { key: 'place', label: 'May be a different program or place' },
  { key: 'missing', label: 'Something is missing or guessed' },
] as const;
export type LookGroup = (typeof LOOK_GROUPS)[number]['key'];

/** Only says an entry without a date was left out; the dates that were kept are fine. */
export const isLeftOut = (w: string) => /^(Dropped AI item|Left out entry) \d+/.test(w);

// What the agent says when a date, time, place or program it kept may be
// wrong. This only sorts the inbox. Publishing without a person never depends
// on it: any doubt at all from the agent comes here (see decide()).
const DOUBTS: [LookGroup, RegExp][] = [
  ['place', /separate program|general gym|all locations|covers both|generic|page is general|not clearly tied|doesn['’]t say it also|doesn['’]t mention|possibly|taken from/i],
  ['missing', /placeholder|not a valid|ran out of room/i],
  ['year', /outdated|last year|\btypo|refers to|\bheaded\b.*already past|page intro says/i],
  ['conflict', /conflict|contradict|inconsisten|disagree|mismatch|\bdiffers?\b|\bdiffering|in one place and|copy error|duplicat|inaccurate|be wrong|was used|^listing says|but the (booking|calendar|schedule|registration)/i],
  ['missing', /unclear|uncertain|unsure|not sure|ambiguous|\bguess|assum/i],
];

/** Null = ready to approve with the rest. Otherwise which group, and why. */
export function lookReason(d: DraftLike): { group: LookGroup; why: string } | null {
  const reason = d.reason ?? '';
  if (!d.items.length) return { group: 'missing', why: 'The site no longer shows the dates that are live. Dismiss this to keep them.' };
  if (/couldn.t be matched/.test(reason)) return { group: 'missing', why: reason };
  if (/by hand/.test(reason)) return { group: 'conflict', why: reason };
  if (d.items.some(seasonTied)) return { group: 'year', why: 'A class tied to a season has no dates, so families would see it as running now.' };
  if (/say the year/.test(reason)) {
    const unproven = d.items.filter((i) => !yearProven(i));
    if (!yearSettled(d.items, unproven)) return { group: 'year', why: `The page doesn’t say the year, and it isn’t certain for ${unproven.length} of ${d.items.length} dates.` };
  }
  for (const w of d.warnings) {
    if (isLeftOut(w)) continue;
    const hit = DOUBTS.find(([, re]) => re.test(w));
    if (hit) return { group: hit[0], why: w };
  }
  return null;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** Does the quote itself show one of this item's dates ("June 21", "6/21")? Weekly classes have none to show. */
export function dateInQuote(i: Item): boolean {
  const dates = [i.start_date, i.end_date].filter((d): d is string => !!d);
  return (
    dates.length === 0 ||
    dates.some((d) => {
      const m = Number(d.slice(5, 7));
      const day = Number(d.slice(8, 10));
      return new RegExp(`\\b${MONTHS[m - 1]}[a-z]*\\.? 0?${day}(?!\\d)|\\b0?${m}/0?${day}(?!\\d)`, 'i').test(i.source_excerpt ?? '');
    })
  );
}
