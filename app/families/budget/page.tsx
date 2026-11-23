import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { getPlan } from '@/lib/billing-server';
import { getMatchKids, loadBudget } from '@/lib/plus-server';
import { seattleToday } from '@/lib/activity-dates';
import { kidColor, UNASSIGNED_COLOR } from '@/lib/calendar-grid';
import { headlineSeason, seasonName } from '@/lib/plus';
import { SOFT } from '../dashboard/rhythm-ui';
import BudgetClient from './BudgetClient';

export const dynamic = 'force-dynamic';

// Season budget (Plus; approved mockup, artboard 4).
export default async function BudgetPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/families/login');
  const plan = await getPlan(user.id);
  if (!plan.plus) redirect(plan.visible ? '/families/plus' : '/families/dashboard');

  const today = seattleToday();
  const kids = await getMatchKids(user.id);
  const budget = await loadBudget(user.id, { kids, today });
  const colorKids = kids.map((k) => ({ id: k.id, name: k.name, age: k.age }));
  const looks: Record<string, { color: string; ink: string }> = {};
  for (const k of kids) {
    const color = kidColor(colorKids, k.id);
    looks[k.id] = { color, ink: (SOFT[color] ?? SOFT[UNASSIGNED_COLOR]).ink };
  }
  looks.family = { color: UNASSIGNED_COLOR, ink: SOFT[UNASSIGNED_COLOR].ink };
  return (
    <BudgetClient
      seasons={budget.seasons.map((s) => ({ ...s, name: seasonName(s.key) }))}
      undated={budget.undated}
      looks={looks}
      start={headlineSeason(budget.seasons)?.key ?? budget.seasons[0]?.key ?? ''}
    />
  );
}
