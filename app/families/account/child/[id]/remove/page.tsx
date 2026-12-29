import { redirect } from 'next/navigation';
import { supabaseAdmin } from '@/lib/supabase';
import { getPlan } from '@/lib/billing-server';
import { loadFamily } from '../../../load';
import RemoveChild from './RemoveChild';

export const dynamic = 'force-dynamic';

export default async function RemoveChildPage({ params }: { params: { id: string } }) {
  const { userId, kids } = await loadFamily();
  const kid = kids.find((k) => k.id === params.id);
  if (!kid) redirect('/families/account');
  const [saved, picks, plan] = await Promise.all([
    supabaseAdmin.from('saved_activities').select('activity_id', { count: 'exact', head: true }).eq('user_id', userId).eq('kid_id', kid.id),
    supabaseAdmin.from('calendar_picks').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('kid_id', kid.id),
    getPlan(userId),
  ]);
  return <RemoveChild id={kid.id} label={kid.label} saved={saved.count ?? 0} sessions={picks.count ?? 0} plus={plan.plus} />;
}
