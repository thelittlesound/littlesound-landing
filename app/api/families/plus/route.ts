import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { getPlan } from '@/lib/billing-server';
import { testerPlusUntil } from '@/lib/account-server';

export const dynamic = 'force-dynamic';

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

// Testers' free Plus: { action: 'cancel', keepBudgets } ends it now, and
// { action: 'restore' } turns it back on within 30 days. Paying families
// cancel in Stripe's own pages (/api/stripe/portal).
export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail('Your session expired. Please sign in again.', 401);
  const b = await request.json().catch(() => ({}));
  const now = new Date().toISOString();

  if (b.action === 'cancel') {
    if (typeof b.keepBudgets !== 'boolean') return fail('Choose what happens to your season budgets.', 400);
    if (!(await getPlan(user.id)).tester) return fail('Plus isn’t on through a tester code. Refresh to see the latest.', 409);
    if (!b.keepBudgets) {
      const { error } = await supabaseAdmin.rpc('clear_family_items', { p_user: user.id, p_saved: false, p_summer: false, p_budgets: true });
      if (error) {
        console.error('cancel plus budgets error:', error);
        return fail('Could not do that. Nothing was changed. Please try again.', 500);
      }
    }
    const { error } = await supabaseAdmin.from('family_billing').update({ plus_tester: false, tester_canceled_at: now, updated_at: now }).eq('user_id', user.id);
    if (error) {
      console.error('cancel plus error:', error);
      return fail('Could not cancel Plus. Please try again.', 500);
    }
    // Same timestamp on the code, so /admin → Codes shows it ended and coming back can undo exactly this.
    await supabaseAdmin.from('promo_redemptions').update({ ended_at: now }).eq('user_id', user.id).is('ended_at', null);
    return NextResponse.json({ success: true });
  }

  if (b.action === 'restore') {
    if (!(await testerPlusUntil(user.id))) return fail('Plus can’t be turned back on here anymore. Email hello@thelittlesound.com and we’ll help.', 409);
    const { data: row } = await supabaseAdmin.from('family_billing').select('tester_canceled_at').eq('user_id', user.id).maybeSingle();
    const { error } = await supabaseAdmin.from('family_billing').update({ plus_tester: true, tester_canceled_at: null, updated_at: now }).eq('user_id', user.id);
    if (error) {
      console.error('restore plus error:', error);
      return fail('Could not turn Plus back on. Please try again.', 500);
    }
    await supabaseAdmin.from('promo_redemptions').update({ ended_at: null }).eq('user_id', user.id).eq('ended_at', row?.tester_canceled_at);
    return NextResponse.json({ success: true });
  }
  return fail('Something was off with that request. Please refresh and try again.', 400);
}
