import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { getPlan } from '@/lib/billing-server';
import { ATTEMPT_LIMIT, REDEEM_MESSAGE, normalizeCode, type RedeemOutcome } from '@/lib/promo';

export const dynamic = 'force-dynamic';

// POST { code }: a signed-in family uses a promo code. A good code turns Plus
// on for free (family_billing.plus_tester) until an admin ends it.
// Needs supabase/promo-codes.sql.
export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Your session expired. Please sign in again.' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const fail = (outcome: Exclude<RedeemOutcome, 'ok'>, status = 400) =>
    NextResponse.json({ error: REDEEM_MESSAGE[outcome], outcome }, { status });

  if ((await getPlan(user.id)).plus) return fail('has_plus', 409);

  // Slow down guessing: 10 failed tries an hour per account.
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count } = await supabaseAdmin
    .from('promo_attempts')
    .select('user_id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .gte('at', hourAgo);
  if ((count ?? 0) >= ATTEMPT_LIMIT) return fail('too_many', 429);

  const code = normalizeCode(body?.code);
  let outcome: RedeemOutcome = 'invalid';
  if (code) {
    const { data, error } = await supabaseAdmin.rpc('redeem_promo_code', { p_code: code, p_user: user.id });
    if (error) {
      console.error('redeem_promo_code error:', error);
      return NextResponse.json({ error: 'Something went wrong. Please try again in a minute.' }, { status: 500 });
    }
    outcome = data as RedeemOutcome;
  }
  if (outcome === 'ok') return NextResponse.json({ success: true });

  await supabaseAdmin.from('promo_attempts').insert({ user_id: user.id });
  return fail(outcome === 'full' || outcome === 'already' ? outcome : 'invalid');
}
