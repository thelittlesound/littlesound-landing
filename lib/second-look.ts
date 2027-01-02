// Server-only. The second look (approved mockup 2026-12-06): before a
// suggestion waits in the inbox for a person, the agent reads up to 5 more
// pages on the provider's own site for what's missing (where it runs, ages).
// Then lib/suggestion-triage.ts settles it: live (ages shown as unknown if
// their site has none), skipped or held, each with a way back. One agent call per step (each takes up
// to ~50s, inside Vercel's 60s): call again while `more` is true.
import { findAges } from '@/lib/ages-agent';
import { findLocation } from '@/lib/locate-agent';
import { agesFromWords } from '@/lib/age-words';
import { seattleToday } from '@/lib/activity-dates';
import { inOurArea } from '@/lib/review-inbox';
import { triage } from '@/lib/suggestion-triage';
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

export type Settled = { action: 'add' | 'skip' | 'hold' | 'look' | 'person'; activityId?: string };

/** Does what lib/suggestion-triage.ts decides. Only ever touches waiting suggestions. */
export async function settle(s: Record<string, any>): Promise<Settled> {
  if (s.status !== 'pending') return { action: 'person' };
  const t = triage(s as any, seattleToday());
  if (t.action === 'add') {
    if (t.neighborhood) await updateSuggestion(s.id, { neighborhood: t.neighborhood }); // so the admin list shows the same place
    const r = await addSuggestion(t.neighborhood ? { ...s, neighborhood: t.neighborhood } : s, { reviewer: AUTO_REVIEWER, auto: true });
    return 'activityId' in r ? { action: 'add', activityId: r.activityId } : { action: 'person' }; // `in` narrows with strict off; `r.ok` doesn't
  }
  if (t.action === 'skip' || t.action === 'hold') {
    const line = t.action === 'skip' ? `Skipped: ${t.why}` : 'Held: school or members only';
    await updateSuggestion(s.id, {
      status: t.action === 'skip' ? 'dismissed' : 'held',
      reviewed_by: AUTO_REVIEWER,
      reviewed_at: new Date().toISOString(),
      second_look: [s.second_look, line].filter(Boolean).join('\n').slice(-1000),
    });
  }
  return { action: t.action };
}

/** Settles several at once; returns how many went where, and the ones the agent still has to read. */
export async function settleAll(rows: Record<string, any>[], stopAt: number): Promise<{ added: number; skipped: number; held: number; toRead: Record<string, any>[] }> {
  const out = { added: 0, skipped: 0, held: 0, toRead: [] as Record<string, any>[] };
  let next = 0;
  const worker = async () => {
    while (next < rows.length && Date.now() < stopAt) {
      const s = rows[next++];
      const r = await settle(s);
      if (r.action === 'add') out.added += 1;
      else if (r.action === 'skip') out.skipped += 1;
      else if (r.action === 'hold') out.held += 1;
      else if (r.action === 'look') out.toRead.push(s);
    }
  };
  await Promise.all(Array.from({ length: 5 }, worker));
  return out;
}

/** Their site can't be read at all: settle with what we know instead of trying forever. */
const GIVE_UP = /No website|Finished without an answer/;
async function giveUp(s: Record<string, any>, error: string): Promise<SecondLookResult> {
  const patch = { second_look: [s.second_look, `Couldn’t read their site (${error})`].filter(Boolean).join('\n').slice(-1000), second_look_at: new Date().toISOString() };
  await updateSuggestion(s.id, patch);
  const r = await settle({ ...s, ...patch });
  return { note: error, more: false, added: r.activityId };
}

export async function secondLookStep(s: Record<string, any>): Promise<SecondLookResult> {
  if (s.status !== 'pending') return { note: `Already ${s.status}.`, more: false };
  const site = s.source_url || s.website;
  const patch: Record<string, unknown> = {};
  const lines: string[] = s.second_look ? [String(s.second_look)] : [];
  let more = false;

  if (needsPlace(s)) {
    const r = await findLocation({ title: s.title, provider: s.business ?? '', website: site ?? '' });
    if ('error' in r) return GIVE_UP.test(r.error) ? giveUp(s, r.error) : { note: r.error, more: false, error: r.error };
    if (r.found && r.neighborhood) {
      patch.neighborhood = r.neighborhood;
      if (r.multiple && r.places.length > 1 && (isRegion(r.neighborhood) || r.neighborhood === 'Citywide')) patch.area_note = r.places.join(', ');
      lines.push(`Place: ${r.neighborhood}${inOurArea(r.neighborhood) ? '' : ' (outside our area)'}, per their site (${r.note})`);
    } else {
      lines.push(`Place: not on their site (${r.note})`);
    }
    more = !!patch.neighborhood && needsAges(s); // no place: it's skipped, so don't read for ages
  } else if (needsAges(s)) {
    const r = await findAges({ title: s.title, provider: s.business ?? '', website: site ?? '', description: s.description });
    if ('error' in r) return GIVE_UP.test(r.error) ? giveUp(s, r.error) : { note: r.error, more: false, error: r.error };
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
  const added = more ? undefined : (await settle(next)).activityId;
  return { note: lines[lines.length - 1] ?? '', more: more && !added, added };
}
