// The Agent tab's suggestion inbox (approved mockup 2026-12-04): which
// suggestions are ready to add in one click, and why the others need a look.
// Pure: safe to test, used by app/admin/SuggestionsInbox.tsx.

import { CITY_AREA, DISCOVERY_AREAS } from '@/lib/discovery-logic';
import { AREA_CENTERS, isRegion } from '@/lib/search';

export type Reason = 'location' | 'outside' | 'ages' | 'restricted';

export const REASON_LABEL: Record<Reason, string> = {
  location: 'Location not on their site',
  outside: 'Outside our area',
  ages: 'No ages listed',
  restricted: 'School or members only',
};
export const REASONS: Reason[] = ['location', 'outside', 'ages', 'restricted'];

/** Where Discover can place a listing: Seattle and the closest suburbs (2026-11-22). */
export function inOurArea(neighborhood: string): boolean {
  return neighborhood === 'Citywide' || neighborhood in AREA_CENTERS || isRegion(neighborhood);
}

export const OTHER_AREA = 'From provider sites';
/** Pill order: the discovery areas as listed, then the date agent's finds. */
export const AREA_ORDER = [...Array.from(new Set(DISCOVERY_AREAS.map((a) => a.short))), CITY_AREA.short, OTHER_AREA];

export interface InboxSuggestion {
  found_on?: string | null;
  neighborhood: string | null;
  age_min: number | null;
  age_max: number | null;
  /** Ages in the provider's words ("Kids and teens"), when the site gives no numbers. */
  ages_note?: string | null;
  serves?: string | null;
  description?: string | null;
}

/** The search area a suggestion came from ("search:soccer|tukwila" → "Tukwila"). */
export function suggestionArea(foundOn: string | null | undefined): string {
  if (!foundOn?.startsWith('search:')) return OTHER_AREA;
  const key = foundOn.slice('search:'.length).split('|')[1];
  return [...DISCOVERY_AREAS, CITY_AREA].find((a) => a.key === key)?.short ?? OTHER_AREA;
}

// Their own site says it's only for a school's students or a club's members.
const RESTRICTED =
  /\b(?:enrolled|current|registered)\s+(?:students|families|members)\b|\bstudents only\b|\bmembers?[- ]only\b|\bmembership (?:is )?required\b|\bonly (?:for|open to) (?:our |its )?(?:students|members)\b/i;

/** Why a suggestion can't go in the one-click batch. Empty = ready to add. */
export function reviewReasons(s: InboxSuggestion): Reason[] {
  const out: Reason[] = [];
  if (!s.neighborhood) out.push('location');
  else if (!inOurArea(s.neighborhood)) out.push('outside');
  if (s.age_min == null && s.age_max == null && !s.ages_note) out.push('ages');
  if (RESTRICTED.test(`${s.serves ?? ''} ${s.description ?? ''}`)) out.push('restricted');
  return out;
}

/** "5–14", "5+", "Up to 12", or null when unknown. */
export function agesText(min: number | null, max: number | null): string | null {
  if (min != null && max != null) return min === max ? `${min}` : max >= 18 ? (min > 0 ? `${min}+` : 'All ages') : `${min}–${max}`;
  if (min != null) return `${min}+`;
  if (max != null) return `Up to ${max}`;
  return null;
}
