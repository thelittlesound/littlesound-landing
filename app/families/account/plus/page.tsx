import { redirect } from 'next/navigation';
import { getPlan } from '@/lib/billing-server';
import { supabaseAdmin } from '@/lib/supabase';
import { loadFamily } from '../load';
import CancelPlus from './CancelPlus';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Cancel Plus | Little Sound' };

// Testers' free Plus. Paying families go to Stripe's pages from Change or cancel.
export default async function CancelPlusPage() {
  const { userId } = await loadFamily();
  if (!(await getPlan(userId)).tester) redirect('/families/account/change');
  const [items, limits] = await Promise.all(
    ['family_budget_items', 'family_budget_limits'].map((t) => supabaseAdmin.from(t).select('user_id', { count: 'exact', head: true }).eq('user_id', userId))
  );
  return <CancelPlus hasBudgets={(items.count ?? 0) + (limits.count ?? 0) > 0} />;
}
