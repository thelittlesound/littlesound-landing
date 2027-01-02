// What happens to a suggested listing, so none of them waits on a person
// opening websites (Evan, 2027-01-01: "not feasible at scale"). Pure.
//   add    → live on Discover. Ages not on their site are shown as unknown, never guessed.
//   look   → the agent reads more of their site first (lib/second-look.ts).
//   skip   → not added, listed under "Skipped automatically" with a way back.
//   hold   → school or members only: kept aside.
//   person → only when there's no category to file it under.

import { AREA_CENTERS, isRegion } from '@/lib/search';
import { reviewReasons } from '@/lib/review-inbox';

/** No ages, and the agent hasn't got to it in this long: it goes live with ages unknown. */
export const LOOK_DAYS = 7;
/** No place, and still unread after this long: skipped. Normally the agent reads the site first. */
export const PLACE_DAYS = 30;

export type Triage = { action: 'add' | 'look' | 'hold' | 'person'; why?: undefined; neighborhood?: string } | { action: 'skip'; why: string; neighborhood?: undefined };

export interface TriageInput {
  title: string;
  category: string | null;
  found_on?: string | null;
  neighborhood: string | null;
  age_min: number | null;
  age_max: number | null;
  ages_note?: string | null;
  serves?: string | null;
  description?: string | null;
  second_look?: string | null;
  second_look_at?: string | null;
  created_at?: string | null;
}

// One date on a calendar, not a program a family signs a child up for.
const ONE_TIME = /\b(open house|orientation|concert|recital|try-?outs?|tournaments?|seminars?|showcase|gala|fundraiser|quads)\b/i;
const A_PROGRAM = /\b(camps?|class(es)?|lessons?|training|clinics?|academy|league|team)\b/i;
export const isOneTime = (title: string, category: string | null) =>
  category !== 'Camps' && ONE_TIME.test(title) && !A_PROGRAM.test(title.replace(/\b(travel )?team(?= try-?outs?)/i, ''));

/** "Junior Summer Tennis Camps 2026" once 2027 has started. */
export function isPastYear(title: string, today: string): boolean {
  const years = (title.match(/\b20\d\d\b/g) ?? []).map(Number);
  return years.length > 0 && Math.max(...years) < Number(today.slice(0, 4));
}

const TOWNS_OUTSIDE = ['Edmonds', 'Lynnwood', 'Bothell', 'Woodinville', 'Kenmore', 'Kent', 'Auburn', 'Federal Way', 'Everett', 'Monroe', 'Mukilteo', 'Mill Creek', 'Snoqualmie', 'North Bend', 'Tacoma', 'Maple Valley', 'Covington', 'Duvall'];
const named = (title: string, places: string[]) => places.filter((p) => new RegExp(`\\b${p}\\b`, 'i').test(title));

/**
 * A program found on a listing's site starts with that listing's neighborhood.
 * When its own title names another place, the title wins.
 */
export function placeFromTitle(s: TriageInput): { neighborhood: string } | { outside: string } | null {
  if (!s.found_on || s.found_on.startsWith('search:')) return null; // searches confirm the place themselves
  const inside = named(s.title, Object.keys(AREA_CENTERS));
  if (inside.length === 1 && inside[0] !== s.neighborhood && !isRegion(s.neighborhood) && s.neighborhood !== 'Citywide') return { neighborhood: inside[0] };
  const outside = named(s.title, TOWNS_OUTSIDE);
  return inside.length === 0 && outside.length > 0 ? { outside: outside[0] } : null;
}

export function triage(s: TriageInput, today: string, now: number = Date.now()): Triage {
  if (isPastYear(s.title, today)) return { action: 'skip', why: 'It’s from a past year' };
  if (isOneTime(s.title, s.category)) return { action: 'skip', why: 'A one-time event, not a program' };
  const place = placeFromTitle(s);
  if (place && 'outside' in place) return { action: 'skip', why: `It runs in ${place.outside}, outside our area` };
  const neighborhood = place && 'neighborhood' in place ? place.neighborhood : undefined;

  const reasons = reviewReasons({ ...s, neighborhood: neighborhood ?? s.neighborhood });
  if (reasons.includes('restricted')) return { action: 'hold' };
  if (reasons.includes('outside')) return { action: 'skip', why: `It runs in ${s.neighborhood}, outside our area` };
  const waited = s.created_at ? (now - Date.parse(s.created_at)) / 86_400_000 : 0;
  const placeLooked = !!s.second_look_at || /Place: not on their site/.test(s.second_look ?? '') || waited > PLACE_DAYS;
  const looked = !!s.second_look_at || waited > LOOK_DAYS;
  if (reasons.includes('location')) return placeLooked ? { action: 'skip', why: 'Their site doesn’t confirm a place in our area' } : { action: 'look' };
  if (reasons.includes('ages') && !looked) return { action: 'look' };
  if (!s.category) return { action: 'person' };
  return neighborhood ? { action: 'add', neighborhood } : { action: 'add' };
}
