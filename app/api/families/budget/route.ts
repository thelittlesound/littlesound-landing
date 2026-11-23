import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { getPlan } from '@/lib/billing-server';
import { SEASON_RE, FAMILY_KEY } from '@/lib/plus';
import { KID_ID_RE } from '@/lib/calendar-grid';

export const dynamic = 'force-dynamic';

const MAX_CENTS = 10_000_000; // $100,000: a typo guard, matched in supabase/plus.sql

/** Dollars typed by a parent → cents; null clears it. undefined = invalid. */
function toCents(x: unknown): number | null | undefined {
  if (x === null || x === '') return null;
  const n = typeof x === 'number' ? x : typeof x === 'string' ? Number(x.replace(/[$,\s]/g, '')) : NaN;
  if (!Number.isFinite(n) || n < 0) return undefined;
  const c = Math.round(n * 100);
  return c <= MAX_CENTS ? c : undefined;
}

// Season budget (Plus): save what a parent will pay for a saved activity, the
// season it counts toward, or their limit for one child's season.
//   { activityId, amount?: number|null, season?: string|null }
//   { kidKey, season, limit: number|null }
export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 });
  const plan = await getPlan(user.id);
  if (!plan.plus) return NextResponse.json({ error: 'The season budget is part of Little Sound Plus.' }, { status: 403 });

  const body = await request.json().catch(() => ({}));

  if (typeof body.kidKey === 'string') {
    const kidKey = body.kidKey;
    const season = typeof body.season === 'string' ? body.season : '';
    if ((kidKey !== FAMILY_KEY && !KID_ID_RE.test(kidKey)) || !SEASON_RE.test(season)) {
      return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
    }
    const cents = toCents(body.limit);
    if (cents === undefined || cents === 0) return NextResponse.json({ error: 'Enter an amount in dollars.' }, { status: 400 });
    const { error } =
      cents === null
        ? await supabaseAdmin.from('family_budget_limits').delete().eq('user_id', user.id).eq('kid_key', kidKey).eq('season', season)
        : await supabaseAdmin
            .from('family_budget_limits')
            .upsert({ user_id: user.id, kid_key: kidKey, season, limit_cents: cents, updated_at: new Date().toISOString() }, { onConflict: 'user_id,kid_key,season' });
    if (error) {
      console.error('family_budget_limits write error:', error);
      return NextResponse.json({ error: 'Could not save that. Please try again.' }, { status: 500 });
    }
    return NextResponse.json({ success: true });
  }

  const activityId = typeof body.activityId === 'string' ? body.activityId.slice(0, 80) : '';
  if (!activityId) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  const { data: saved } = await supabaseAdmin
    .from('saved_activities')
    .select('activity_id')
    .eq('user_id', user.id)
    .eq('activity_id', activityId)
    .maybeSingle();
  if (!saved) return NextResponse.json({ error: 'Save this activity first.' }, { status: 404 });

  const { data: current } = await supabaseAdmin
    .from('family_budget_items')
    .select('season, amount_cents')
    .eq('user_id', user.id)
    .eq('activity_id', activityId)
    .maybeSingle();
  const next = { season: current?.season ?? null, amount_cents: current?.amount_cents ?? null };
  if ('amount' in body) {
    const cents = toCents(body.amount);
    if (cents === undefined) return NextResponse.json({ error: 'Enter an amount in dollars.' }, { status: 400 });
    next.amount_cents = cents;
  }
  if ('season' in body) {
    if (body.season !== null && !(typeof body.season === 'string' && SEASON_RE.test(body.season))) {
      return NextResponse.json({ error: 'Invalid season.' }, { status: 400 });
    }
    next.season = body.season;
  }
  const { error } =
    next.season == null && next.amount_cents == null
      ? await supabaseAdmin.from('family_budget_items').delete().eq('user_id', user.id).eq('activity_id', activityId)
      : await supabaseAdmin
          .from('family_budget_items')
          .upsert({ user_id: user.id, activity_id: activityId, ...next, updated_at: new Date().toISOString() }, { onConflict: 'user_id,activity_id' });
  if (error) {
    console.error('family_budget_items write error:', error);
    return NextResponse.json({ error: 'Could not save that. Please try again.' }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}
