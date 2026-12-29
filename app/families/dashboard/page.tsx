import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { getDatesByActivity, getDateLines } from '@/lib/activity-dates-server';
import { seattleToday } from '@/lib/activity-dates';
import { describeItem } from '@/lib/date-agent-logic';
import { sessionKey, upcomingSessions } from '@/lib/family-calendar';
import { feedUrl, getKids, getOrCreateFeedToken, getPicks } from '@/lib/family-calendar-server';
import { supabaseAdmin } from '@/lib/supabase';
import { getPlan, type PlanInfo } from '@/lib/billing-server';
import { loadBudget, loadSignups } from '@/lib/plus-server';
import { headlineSeason, money, openingWhen, seasonName, soonCount } from '@/lib/plus';
import { kidColor, kidLabel, type Kid as CalendarKid } from '@/lib/calendar-grid';
import { SOFT } from './rhythm-ui';
import type { PlanSummary } from './PlanPanel';
import DashboardClient, { type CalendarData, type Profile, type SavedActivity } from './DashboardClient';

// Always render fresh — avoids ever serving a router-cached snapshot from
// before a profile update or sign-in.
export const dynamic = 'force-dynamic';

export default async function FamilyDashboardPage({ searchParams }: { searchParams?: { plus?: string } }) {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Middleware already gates this route, but redirect defensively in case
  // the page is ever reached without a session (e.g. cookie edge cases).
  if (!user) {
    redirect('/families/login');
  }

  // Activities this family has saved from Discover. RLS scopes this to the
  // signed-in user's own rows. Newest first.
  // kid_id: who it was saved for (Discover's "Browsing for"). Two separate
  // results, as Supabase types each query by its column list.
  const savedFirst = await supabase
    .from('saved_activities')
    .select('activity_id, title, provider, category, neighborhood, age_min, age_max, price, price_unit, website, created_at, kid_id')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });
  let savedRows: unknown[] | null = savedFirst.data;
  if (savedFirst.error) {
    // Before the kid_id column exists (supabase/saved-activities.sql not re-run yet).
    const fallback = await supabase
      .from('saved_activities')
      .select('activity_id, title, provider, category, neighborhood, age_min, age_max, price, price_unit, website, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    savedRows = fallback.data;
  }
  const savedActivities: SavedActivity[] = (savedRows as SavedActivity[] | null) ?? [];

  // Upcoming registration / session dates for what they've saved.
  const savedIds = savedActivities.map((s) => s.activity_id);
  const dateLines = await getDateLines(savedIds);

  // The calendar first: it gives older profiles' kids stable ids and saves
  // them, so the profile read below (and the editor) uses those same ids.
  const calendar = await loadCalendar(user.id, savedIds);

  const { data: profile } = await supabase
    .from('profiles')
    .select('first_name, last_name, email, neighborhood, kids, preferences')
    .eq('id', user.id)
    .maybeSingle();

  const initialProfile: Profile = {
    first_name: profile?.first_name ?? '',
    last_name: profile?.last_name ?? '',
    email: profile?.email ?? user.email ?? '',
    neighborhood: profile?.neighborhood ?? '',
    kids: profile?.kids ?? [],
    preferences: profile?.preferences ?? [],
  };


  // ?plus=welcome after Stripe Checkout; ?plus=code after a promo code (CodeBox).
  const welcome = searchParams?.plus === 'welcome' ? 'checkout' : searchParams?.plus === 'code' ? 'code' : null;
  const planInfo = await getPlan(user.id);
  const plan = await loadPlanSummary(user.id, planInfo, calendar?.kids ?? [], welcome);

  return <DashboardClient profile={initialProfile} savedActivities={savedActivities} dateLines={dateLines} calendar={calendar} plan={plan} codeBox={!planInfo.plus} />;
}

// Calendar data (service-role reads, scoped to this user). If the calendar
// tables haven't been created yet, the page still works without it.
async function loadCalendar(userId: string, savedIds: string[]): Promise<CalendarData | null> {
  const token = await getOrCreateFeedToken(userId);
  if (!token) return null;
  const today = seattleToday();
  const [dates, picks, alertsRow, kids, reminderRows] = await Promise.all([
    getDatesByActivity(savedIds),
    getPicks(userId),
    supabaseAdmin.from('profiles').select('email_alerts, email_news').eq('id', userId).maybeSingle(),
    getKids(userId, true), // gives older profiles' kids stable ids, so items can be assigned to them
    supabaseAdmin.from('signup_reminders').select('activity_id, open_date').eq('user_id', userId), // empty if the table isn't there yet
  ]);
  const sessions: CalendarData['sessions'] = {};
  const registrations: CalendarData['registrations'] = {};
  for (const id of savedIds) {
    const all = dates.get(id) ?? [];
    const list = upcomingSessions(all, today);
    if (list.length) sessions[id] = list.map((item) => ({ key: sessionKey(item), text: describeItem(item, today), item }));
    const regs = all.filter((i) => i.kind === 'registration' && ((i.start_date ?? '') >= today || (i.end_date ?? '') >= today));
    if (regs.length) registrations[id] = regs;
  }
  // Seattle hour, for "Good morning/afternoon/evening" (the server runs in UTC).
  const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
  return {
    hour,
    feedUrl: feedUrl(token),
    emailAlerts: alertsRow.data?.email_alerts !== false,
    emailNews: (alertsRow.data as { email_news?: boolean } | null)?.email_news !== false,
    today,
    sessions,
    registrations,
    kids,
    reminders: ((reminderRows.data ?? []) as { activity_id: string; open_date: string }[]).map(
      (r) => `${r.activity_id}|${String(r.open_date).slice(0, 10)}`
    ),
    picks: picks
      .filter((p) => savedIds.includes(p.activity_id))
      .map((p) => ({
        activityId: p.activity_id,
        key: p.session_key,
        status: p.status,
        changeNote: p.change_note,
        text: describeItem(p.item, today),
        kidId: p.kid_id ?? null,
        anchor: p.created_at.slice(0, 10),
      })),
  };
}

// "Your plan" panel: null when Plus isn't shown to this family (before launch:
// only Plus families and admins see it). Plus families also get the tile numbers.
async function loadPlanSummary(userId: string, plan: PlanInfo, kids: CalendarKid[], welcome: PlanSummary['welcome']): Promise<PlanSummary | null> {
  if (!plan.visible) return null;
  const summary: PlanSummary = { plus: plan.plus, tester: plan.tester, lookup: plan.lookup, renews: plan.renews, welcome: plan.plus ? welcome : null, signups: null, budget: null };
  if (!plan.plus) return summary;
  const today = seattleToday();
  const nameOf = (id: string) => {
    const i = kids.findIndex((k) => k.id === id);
    return i >= 0 ? kidLabel(kids[i], i) : '';
  };
  try {
    const [s, b] = await Promise.all([loadSignups(userId, { today }), loadBudget(userId, { today })]);
    const next = s.openings.find((o) => o.stage === 'week' || o.stage === 'month') ?? null;
    summary.signups = {
      soon: soonCount(s.openings),
      next: next
        ? { title: next.title, when: openingWhen(next.date, next.time, today), kids: next.kidIds.map(nameOf).filter(Boolean).join(' and ') || 'your family' }
        : null,
    };
    const season = headlineSeason(b.seasons);
    if (season) {
      summary.budget = {
        season: seasonName(season.key),
        kids: season.kids
          .filter((k) => k.items.length)
          .map((k) => {
            const color = kidColor(kids, k.kidKey);
            return { name: k.kidKey === 'family' ? 'Family' : k.name, total: money(k.totalCents), color, ink: (SOFT[color] ?? SOFT['#6B7F8A']).ink };
          }),
        notCounted: season.notCounted,
      };
    }
  } catch (e) {
    console.error('plan summary error:', e);
  }
  return summary;
}
