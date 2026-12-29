import { supabaseAdmin } from '@/lib/supabase';
import { loadFamily } from '../load';
import ClearForm from './ClearForm';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Start fresh | Little Sound' };

export default async function ClearPage() {
  const { userId } = await loadFamily();
  const count = async (table: string) => (await supabaseAdmin.from(table).select('user_id', { count: 'exact', head: true }).eq('user_id', userId)).count ?? 0;
  const [saved, picks, summer, items, limits] = await Promise.all(
    ['saved_activities', 'calendar_picks', 'summer_plans', 'family_budget_items', 'family_budget_limits'].map(count)
  );
  return <ClearForm saved={saved} hasSaved={saved + picks > 0} hasSummer={summer > 0} hasBudgets={items + limits > 0} />;
}
