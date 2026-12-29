import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { createSupabaseServerClient } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

// Start fresh: { action: 'clear', saved, summer, budgets } (only what's true is
// cleared) or { action: 'restore', id } within 30 days.
export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail('Your session expired. Please sign in again.', 401);
  const b = await request.json().catch(() => ({}));

  if (b.action === 'restore' && typeof b.id === 'string' && /^[0-9a-f-]{36}$/i.test(b.id)) {
    const { data, error } = await supabaseAdmin.rpc('restore_family_items', { p_user: user.id, p_id: b.id });
    if (error) {
      console.error('restore_family_items error:', error);
      return fail('Could not bring those back. Please try again.', 500);
    }
    if (data !== 'ok') return fail('Those have already been erased or brought back. Refresh to see the latest.', 404);
    return NextResponse.json({ success: true });
  }
  if (b.action === 'clear') {
    const pick = { p_saved: b.saved === true, p_summer: b.summer === true, p_budgets: b.budgets === true };
    if (!pick.p_saved && !pick.p_summer && !pick.p_budgets) return fail('Choose what to clear.', 400);
    const { data, error } = await supabaseAdmin.rpc('clear_family_items', { p_user: user.id, ...pick });
    if (error) {
      console.error('clear_family_items error (run supabase/account-changes.sql):', error);
      return fail('Could not do that. Nothing was cleared. Please try again.', 500);
    }
    if (data === 'empty') return fail('There’s nothing there to clear. Refresh to see the latest.', 404);
    return NextResponse.json({ success: true });
  }
  return fail('Something was off with that request. Please refresh and try again.', 400);
}
