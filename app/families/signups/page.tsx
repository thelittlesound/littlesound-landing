import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { supabaseAdmin } from '@/lib/supabase';
import { getPlan } from '@/lib/billing-server';
import { loadSignups } from '@/lib/plus-server';
import { seattleToday } from '@/lib/activity-dates';
import { kidColor } from '@/lib/calendar-grid';
import { openingWhen } from '@/lib/plus';
import { SOFT } from '../dashboard/rhythm-ui';
import SignupsClient, { type SignupCard } from './SignupsClient';

export const dynamic = 'force-dynamic';

// Signups opening (Plus; approved mockup, artboard 3): registration openings
// for any listing that fits a child, from the dates the date agent found on
// providers' own sites.
export default async function SignupsPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/families/login');
  const plan = await getPlan(user.id);
  if (!plan.plus) redirect(plan.visible ? '/families/plus' : '/families/dashboard');

  const today = seattleToday();
  const [{ openings, undated, undatedTotal, kids }, { data: rem }, { data: prof }] = await Promise.all([
    loadSignups(user.id, { today }),
    supabaseAdmin.from('signup_reminders').select('activity_id, open_date').eq('user_id', user.id),
    supabaseAdmin.from('profiles').select('email_alerts').eq('id', user.id).maybeSingle(),
  ]);
  const colorKids = kids.map((k) => ({ id: k.id, name: k.name, age: k.age }));
  const look = kids.map((k) => {
    const color = kidColor(colorKids, k.id);
    const s = SOFT[color] ?? SOFT['#6B7F8A'];
    return { id: k.id, name: k.name, age: k.age, color, soft: s.soft, ink: s.ink, undated: undated[k.id] ?? 0 };
  });
  const cards: SignupCard[] = openings.map((o) => ({
    ...o,
    when: o.stage === 'open' ? 'Open now' : `Opens ${openingWhen(o.date, o.time, today)}`,
    closesText: o.closes && o.closes >= today && o.closes !== o.date ? openingWhen(o.closes, null, today) : null,
    mon: ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][Number(o.date.slice(5, 7)) - 1],
    day: String(Number(o.date.slice(8, 10))),
  }));
  return (
    <SignupsClient
      cards={cards}
      kids={look}
      undatedTotal={undatedTotal}
      reminders={((rem ?? []) as { activity_id: string; open_date: string }[]).map((r) => `${r.activity_id}|${String(r.open_date).slice(0, 10)}`)}
      emailAlerts={prof?.email_alerts !== false}
    />
  );
}
