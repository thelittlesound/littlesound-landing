// Server-only. The second look (approved mockup 2026-12-06): before a
// suggestion waits in the inbox for a person, the agent reads up to 5 more
// pages on the provider's own site for what's missing (where it runs, ages).
// If that settles place and ages, the listing goes live by itself and shows
// in "Added automatically" with Undo. One agent call per step (each takes up
// to ~50s, inside Vercel's 60s): call again while `more` is true.
import { findAges } from '@/lib/ages-agent';
import { findLocation } from '@/lib/locate-agent';
import { agesFromWords } from '@/lib/age-words';
import { seattleToday } from '@/lib/activity-dates';
import { inOurArea, reviewReasons } from '@/lib/review-inbox';
import { isRegion } from '@/lib/search';
import { addSuggestion, updateSuggestion, AUTO_REVIEWER } from '@/lib/add-suggestion';

export type SecondLookResult = {
  /** What the agent found, in one line for the card. */
  note: string;
  /** Another step is worth running (the other fact is still missing). */
  more: boolean;
  /** Set when the listing went live automatically. */
  added?: string;
  error?: string;
};

const needsPlace = (s: Record<string, any>) => !s.neighborhood;
const needsAges = (s: Record<string, any>) => s.age_min == null && s.age_max == null && !s.ages_note;

/** Ready to go live without a person: place and ages settled, nothing to decide. */
export function readyForAutoAdd(s: Record<string, any>): boolean {
  return s.status === 'pending' && reviewReasons(s as any).length === 0;
}

/** Adds it if it's ready; returns the new activity id. */
export async function autoAddIfReady(s: Record<string, any>): Promise<string | undefined> {
  if (!readyForAutoAdd(s)) return undefined;
  const r = await addSuggestion(s, { reviewer: AUTO_REVIEWER, auto: true });
  return 'activityId' in r ? r.activityId : undefined; // `in` narrows with strict off; `r.ok` doesn't
}

export async function secondLookStep(s: Record<string, any>): Promise<SecondLookResult> {
  if (s.status !== 'pending') return { note: `Already ${s.status}.`, more: false };
  const site = s.source_url || s.website;
  const patch: Record<string, unknown> = {};
  const lines: string[] = s.second_look ? [String(s.second_look)] : [];
  let more = false;

  if (needsPlace(s)) {
    const r = await findLocation({ title: s.title, provider: s.business ?? '', website: site ?? '' });
    if ('error' in r) return { note: r.error, more: false, error: r.error };
    if (r.found && r.neighborhood) {
      patch.neighborhood = r.neighborhood;
      if (r.multiple && r.places.length > 1 && (isRegion(r.neighborhood) || r.neighborhood === 'Citywide')) patch.area_note = r.places.join(', ');
      lines.push(`Place: ${r.neighborhood}${inOurArea(r.neighborhood) ? '' : ' (outside our area)'}, per their site (${r.note})`);
    } else {
      lines.push(`Place: not on their site (${r.note})`);
    }
    more = needsAges(s);
  } else if (needsAges(s)) {
    const r = await findAges({ title: s.title, provider: s.business ?? '', website: site ?? '', description: s.description });
    if ('error' in r) return { note: r.error, more: false, error: r.error };
    if (r.found) {
      patch.age_min = r.ageMin;
      patch.age_max = r.ageMax;
      lines.push(`Ages: ${r.ageMin}–${r.ageMax}, per their site ("${r.evidence.slice(0, 80)}")`);
    } else {
      const words = 'words' in r ? r.words : undefined;
      const w = words ? agesFromWords(words, seattleToday()) : null;
      if (w) {
        patch.age_min = w.ageMin;
        patch.age_max = w.ageMax;
        patch.ages_note = w.note;
        lines.push(`Ages: "${w.note}" in their words`);
      } else {
        lines.push(`Ages: not on their site (${r.note})`);
      }
    }
  }

  patch.second_look = lines.join('\n').slice(-1000);
  // Done once nothing more is worth reading (the daily run picks up the rest).
  if (!more) patch.second_look_at = new Date().toISOString();
  await updateSuggestion(s.id, patch);
  const next = { ...s, ...patch };
  const added = more ? undefined : await autoAddIfReady(next);
  return { note: lines[lines.length - 1] ?? '', more: more && !added, added };
}
