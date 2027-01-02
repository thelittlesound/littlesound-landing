// Server-only: turns a suggested program into a live listing. Used by the
// Agent inbox's Add (an admin) and by automatic adds (2026-12-06, approved
// mockup): a suggestion whose place and ages are settled from the provider's
// own site goes live by itself and shows in "Added automatically" with Undo.
//
// "Add" creates an approved, unowned `submissions` row: live on Discover
// right away, and claimable by the provider later through the normal claim
// flow (it's a pre-account listing). Its dates, if any, are published too.
import { supabaseAdmin } from '@/lib/supabase';
import { validateItems, seattleToday, type DateItem } from '@/lib/activity-dates';
import { AGENT, isPast } from '@/lib/date-agent-logic';
import { TEAM_EMAIL } from '@/lib/notify';
import { cleanNeighborhood } from '@/lib/discovery-logic';
import { placeListing } from '@/lib/camps';
import { isCategory } from '@/lib/categories';
import { safeDates } from '@/lib/draft-review';

export const AUTO_REVIEWER = 'agent (automatic)';

export type AddResult = { ok: true; activityId: string } | { ok: false; status: number; error: string };

const age = (v: unknown, fallback: number | null) => {
  if (v === undefined) return fallback;
  if (v === null || v === '') return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n <= 18 ? n : fallback;
};

/** Columns added by supabase/age-words.sql; dropped from writes until it has run. */
const NEW_COLUMNS = ['ages_note', 'area_note', 'auto_added', 'second_look', 'second_look_at'];
export const missingNewColumn = (message: string | undefined) => NEW_COLUMNS.some((c) => (message ?? '').includes(c));
export function withoutNewColumns(row: Record<string, unknown>): Record<string, unknown> {
  const out = { ...row };
  // Without ages_note, a range from their words would read as stated numbers: drop it.
  if (row.ages_note) {
    if ('age_min' in out) out.age_min = null;
    if ('age_max' in out) out.age_max = null;
  }
  for (const c of NEW_COLUMNS) delete out[c];
  return out;
}

/** Update a suggestion, retrying without the new columns if the SQL hasn't run. */
export async function updateSuggestion(id: string, patch: Record<string, unknown>) {
  let { error } = await supabaseAdmin.from('suggested_listings').update(patch).eq('id', id);
  if (error && missingNewColumn(error.message)) ({ error } = await supabaseAdmin.from('suggested_listings').update(withoutNewColumns(patch)).eq('id', id));
  if (error) console.error('suggestion update error:', id, error);
  return !error;
}

export async function addSuggestion(
  s: Record<string, any>,
  opts: { edits?: Record<string, unknown>; reviewer: string; auto?: boolean }
): Promise<AddResult> {
  const e = opts.edits ?? {};
  const neighborhood = e.neighborhood !== undefined ? cleanNeighborhood(e.neighborhood) : s.neighborhood;
  let ageMin = age(e.age_min, s.age_min);
  let ageMax = age(e.age_max, s.age_max);
  if (ageMin != null && ageMax != null && ageMin > ageMax) [ageMin, ageMax] = [ageMax, ageMin];
  // Typing ages on the card replaces the provider's words.
  const agesNote = e.age_min !== undefined || e.age_max !== undefined ? null : s.ages_note ?? null;
  if (!neighborhood) {
    return { ok: false, status: 400, error: `Set a neighborhood for "${s.title}" first: the agent couldn't confirm where it runs.` };
  }
  const category = isCategory(e.category) ? e.category : s.category;
  if (!category) return { ok: false, status: 400, error: `Pick a category for "${s.title}" first.` };
  if (category !== s.category) await updateSuggestion(s.id, { category });
  if (neighborhood !== s.neighborhood || ageMin !== s.age_min || ageMax !== s.age_max || agesNote !== (s.ages_note ?? null)) {
    await updateSuggestion(s.id, { neighborhood, age_min: ageMin, age_max: ageMax, ages_note: agesNote });
  }

  // Claim it first (pending → added in one step), so two Adds at once can't
  // create the listing twice.
  const reviewed = { reviewed_by: opts.reviewer, reviewed_at: new Date().toISOString() };
  const claim = (patch: Record<string, unknown>) =>
    supabaseAdmin.from('suggested_listings').update(patch).eq('id', s.id).in('status', ['pending', 'held']).select('id');
  let { data: claimed, error: claimError } = await claim({ status: 'added', ...reviewed, auto_added: !!opts.auto });
  if (claimError && missingNewColumn(claimError.message)) ({ data: claimed } = await claim({ status: 'added', ...reviewed }));
  if (!claimed?.length) return { ok: false, status: 409, error: 'Already handled.' };

  // Camps are their own category: a sailing camp found by the water search
  // goes to Camps, with "Outdoor" as its theme and when it runs as its subcategory.
  const placed = placeListing({ category, subcategory: s.subcategory, title: s.title });
  const row: Record<string, unknown> = {
    status: 'approved',
    provider_id: null,
    contact_name: s.business, // pre-account listings use the business as the contact (claim flow groups by it)
    contact_email: TEAM_EMAIL,
    title: s.title,
    category: placed.category,
    subcategory: placed.subcategory,
    description: s.description,
    age_min: ageMin,
    age_max: ageMax,
    price: s.price,
    price_unit: s.price_unit,
    neighborhood,
    website: s.website,
    reviewed_at: reviewed.reviewed_at,
    reviewed_by: reviewed.reviewed_by,
    admin_notes: [
      s.found_on?.startsWith('search:') ? 'Added from a discovery-agent suggestion (web search)' : 'Added from a date-agent suggestion',
      opts.auto ? `automatically (${ageMin == null && ageMax == null ? 'ages not on their site' : 'place and ages from their own site'})` : null,
    ].filter(Boolean).join(', '),
    level: s.level ?? null,
    serves: s.serves ?? null,
    ages_note: agesNote,
    area_note: s.area_note ?? null,
    ...(placed.theme ? { camp_theme: placed.theme } : {}),
  };
  const insert = (r: Record<string, unknown>) => supabaseAdmin.from('submissions').insert(r).select('id').single();
  let { data: created, error: insertError } = await insert(row);
  if (insertError && missingNewColumn(insertError.message)) ({ data: created, error: insertError } = await insert(withoutNewColumns(row)));
  if (insertError && /camp_theme/.test(insertError.message ?? '')) {
    // supabase/camps.sql not run yet: add it without the theme (Discover reads it from the title).
    const { camp_theme, ...rest } = withoutNewColumns(row);
    ({ data: created, error: insertError } = await insert(rest));
  }
  if (insertError && /level|serves/.test(insertError.message ?? '')) {
    // supabase/discovery.sql not run yet: add the listing without them.
    const { level, serves, camp_theme, ...rest } = withoutNewColumns(row);
    ({ data: created, error: insertError } = await insert(rest));
  }
  if (insertError || !created) {
    console.error('add suggestion error:', insertError);
    await updateSuggestion(s.id, { status: 'pending', reviewed_by: null, reviewed_at: null, auto_added: false });
    return { ok: false, status: 500, error: 'Could not create the listing.' };
  }
  const activityId = `sub_${created.id}`;

  const today = seattleToday();
  const upcoming = safeDates(((s.items ?? []) as DateItem[]).filter((i) => !isPast(i, today)), today);
  const checked = validateItems(upcoming);
  if ('items' in checked && checked.items.length) {
    const { error } = await supabaseAdmin.rpc('replace_activity_dates', {
      p_activity_id: activityId,
      p_items: checked.items,
      p_source_url: s.website ?? '',
      p_approved_by: `${AGENT}·${opts.reviewer}`,
    });
    if (error) console.error('suggestion dates error:', error);
  }

  await supabaseAdmin.from('suggested_listings').update({ added_activity_id: activityId }).eq('id', s.id);
  return { ok: true, activityId };
}

/**
 * Undo an automatic add: the listing comes off Discover (its submission is
 * marked rejected, so nothing is deleted) and the suggestion is held, so the
 * daily run doesn't add it again.
 */
export async function undoAutoAdd(s: Record<string, any>, admin: string): Promise<AddResult> {
  if (s.status !== 'added' || !s.added_activity_id) return { ok: false, status: 409, error: 'Not an added listing.' };
  const subId = String(s.added_activity_id).replace(/^sub_/, '');
  const { data: sub } = await supabaseAdmin.from('submissions').select('id, provider_id, admin_notes').eq('id', subId).maybeSingle();
  if (sub?.provider_id) return { ok: false, status: 409, error: 'A provider has claimed this listing: change it from Listings instead.' };
  if (sub) {
    await supabaseAdmin
      .from('submissions')
      .update({ status: 'rejected', admin_notes: [sub.admin_notes, `Undone by ${admin}`].filter(Boolean).join(' · ') })
      .eq('id', sub.id);
  }
  await updateSuggestion(s.id, { status: 'held', added_activity_id: null, reviewed_by: null, reviewed_at: null, auto_added: false });
  return { ok: true, activityId: s.added_activity_id };
}
