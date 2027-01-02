// Family profile: the lists the dashboard offers and the validation for what
// gets saved. Pure and client-safe (the dashboard and /api/families/profile
// both use it, so the form and the server agree).

import { INTEREST_NAMES, normalizeInterests } from '@/lib/categories';

// Seattle neighborhoods plus the closest suburbs (2026-12-04). One list for the
// family signup, the dashboard and the provider listing form. Issaquah and
// Sammamish added 2026-12-06 (Evan).
export const NEIGHBORHOODS = [
  'Ballard', 'Beacon Hill', 'Bellevue', 'Burien', 'Capitol Hill', 'Central District',
  'Columbia City', 'Eastlake', 'First Hill', 'Fremont', 'Green Lake', 'Greenwood',
  'Interbay', 'Issaquah', 'Kirkland', 'Lake City', 'Laurelhurst', 'Leschi',
  'Magnolia', 'Madrona', 'Mercer Island', 'Mount Baker', 'North Seattle',
  'Phinney Ridge', 'Queen Anne', 'Rainier Beach', 'Redmond', 'Renton', 'Sammamish', 'Shoreline',
  'South Lake Union', 'South Seattle', 'Tukwila', 'University District', 'Wallingford',
  'West Seattle', 'White Center', 'Citywide',
];

/** A child's interests are Discover's categories except Community (lib/categories.ts). */
export const INTERESTS = INTEREST_NAMES;

const KID_ID_RE = /^k_[a-z0-9]{4,16}$/; // same format as lib/calendar-grid.ts
export const MAX_KIDS = 8;

/** One child as stored in profiles.kids. */
export interface StoredKid {
  id: string;
  name?: string;
  age?: number;
  interests?: string[];
}
export interface CleanProfile {
  first_name: string | null;
  neighborhood: string | null;
  kids: StoredKid[];
  /** All the kids' interests together (older parts of the app read this). */
  preferences: string[];
}

/** Validates what the dashboard sends. Returns the cleaned profile or a message to show. */
export function cleanProfile(raw: unknown): CleanProfile | { error: string } {
  const b = (raw ?? {}) as Record<string, unknown>;
  const firstName = typeof b.first_name === 'string' ? b.first_name.trim().slice(0, 40) : '';
  const neighborhood = typeof b.neighborhood === 'string' && NEIGHBORHOODS.includes(b.neighborhood) ? b.neighborhood : null;
  if (!Array.isArray(b.kids)) return { error: 'Something was off with the kids list. Please try again.' };
  if (b.kids.length > MAX_KIDS) return { error: `Up to ${MAX_KIDS} kids, please.` };

  const kids: StoredKid[] = [];
  const seen = new Set<string>();
  for (const [i, k] of b.kids.entries()) {
    const kid = (k ?? {}) as Record<string, unknown>;
    const name = typeof kid.name === 'string' ? kid.name.trim().slice(0, 40) : '';
    const ageRaw = kid.age;
    const hasAge = ageRaw !== '' && ageRaw != null;
    const age = Number(ageRaw);
    if (hasAge && (!Number.isInteger(age) || age < 0 || age > 18)) {
      return { error: `Kid ${i + 1}: age should be a whole number from 0 to 18.` };
    }
    const interests = normalizeInterests(kid.interests); // old labels saved before 11-20 come back in today's names
    if (!name && !hasAge && !interests.length) continue; // an empty row
    const id = typeof kid.id === 'string' && KID_ID_RE.test(kid.id) && !seen.has(kid.id) ? kid.id : null;
    if (!id) return { error: 'Something was off with the kids list. Please refresh and try again.' };
    seen.add(id);
    kids.push({ id, ...(name ? { name } : {}), ...(hasAge ? { age } : {}), ...(interests.length ? { interests } : {}) });
  }
  const preferences = INTERESTS.filter((x) => kids.some((k) => k.interests?.includes(x)));
  return { first_name: firstName || null, neighborhood, kids, preferences };
}

/** The parent's own details. Only the fields that were sent are returned (and saved). */
export function cleanDetails(raw: unknown): { first_name?: string; last_name?: string | null; neighborhood?: string | null } | { error: string } {
  const b = (raw ?? {}) as Record<string, unknown>;
  const out: { first_name?: string; last_name?: string | null; neighborhood?: string | null } = {};
  if ('first_name' in b) {
    const v = typeof b.first_name === 'string' ? b.first_name.trim().slice(0, 40) : '';
    if (!v) return { error: 'Please add your first name.' };
    out.first_name = v;
  }
  if ('last_name' in b) out.last_name = (typeof b.last_name === 'string' && b.last_name.trim().slice(0, 60)) || null;
  if ('neighborhood' in b) {
    if (b.neighborhood && !NEIGHBORHOODS.includes(b.neighborhood as string)) return { error: 'Please pick a neighborhood from the list.' };
    out.neighborhood = (b.neighborhood as string) || null;
  }
  if (!Object.keys(out).length) return { error: 'Nothing to save.' };
  return out;
}

/** One child added to, or changed in, the family's list. Everyone else stays as they are. */
export function withKid(stored: unknown[], kid: unknown): { kids: StoredKid[]; preferences: string[] } | { error: string } {
  const one = cleanProfile({ kids: [kid] });
  if ('error' in one) return { error: one.error.replace(/^Kid 1: age/, 'Age') };
  const k = one.kids[0];
  if (!k || (!k.name && k.age == null)) return { error: 'Add a first name or an age.' };
  const list = stored.slice();
  const i = list.findIndex((x) => (x as { id?: string } | null)?.id === k.id);
  if (i >= 0) list[i] = k;
  else list.push(k);
  const all = cleanProfile({ kids: list });
  if ('error' in all) return all;
  return { kids: all.kids, preferences: all.preferences };
}
