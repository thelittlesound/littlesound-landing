// Server-only: a family's Little Sound plan, read with the service-role key.

import { supabaseAdmin } from './supabase';
import { hasPlus } from './billing';

export interface PlanInfo {
  /** Plus features are on (tester or paying). */
  plus: boolean;
  tester: boolean;
  /** Paying, with the price and next renewal, when known. */
  lookup: string | null;
  renews: string | null;
  /**
   * Plus, its prices and the upgrade page may be shown to this family.
   * Until launch (Evan decides), only Plus families and admins see any of it;
   * PLUS_UPSELL_ENABLED=true opens it to everyone.
   */
  visible: boolean;
  admin: boolean;
}

export async function getPlan(userId: string): Promise<PlanInfo> {
  const [{ data: row }, { data: adminRow }] = await Promise.all([
    supabaseAdmin
      .from('family_billing')
      .select('plus_tester, stripe_status, stripe_price_lookup, current_period_end')
      .eq('user_id', userId)
      .maybeSingle(),
    supabaseAdmin.from('admin_users').select('id').eq('id', userId).maybeSingle(),
  ]);
  const plus = hasPlus(row as any);
  const tester = !!(row as any)?.plus_tester;
  const admin = !!adminRow;
  const paying = plus && !tester;
  return {
    plus,
    tester,
    lookup: paying ? ((row as any)?.stripe_price_lookup ?? null) : null,
    renews: paying ? ((row as any)?.current_period_end ?? null) : null,
    visible: plus || admin || process.env.PLUS_UPSELL_ENABLED === 'true',
    admin,
  };
}
