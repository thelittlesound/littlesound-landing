import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { getPlan } from '@/lib/billing-server';
import { dayText, firstNameOf, getClosure } from '@/lib/account-server';
import { getKids } from '@/lib/family-calendar-server';
import ClosedClient from './ClosedClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Welcome back | Little Sound' };

// Where a closed account lands after signing in (middleware.ts sends it here).
export default async function ClosedPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/families/login?next=/families/closed');
  const closure = await getClosure(user.id);
  if (!closure) redirect('/families/dashboard');
  const [name, kids, plan] = await Promise.all([firstNameOf(user.id), getKids(user.id), getPlan(user.id)]);
  const over = closure.erasing || new Date(closure.erase_after).getTime() <= Date.now();
  return (
    <ClosedClient
      name={name ?? ''}
      email={user.email ?? ''}
      closedOn={dayText(closure.closed_at)}
      until={dayText(closure.erase_after)}
      over={over}
      kids={kids.map((k) => k.name || (k.age != null ? `your ${k.age}-year-old` : 'your child'))}
      plan={plan.tester ? 'tester' : plan.plus ? 'paying' : 'free'}
      paidUntil={plan.renews ? dayText(plan.renews) : null}
    />
  );
}
