import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getDatesByActivity } from '@/lib/activity-dates-server';
import { seattleToday } from '@/lib/activity-dates';
import { PICK_FIELDS, unsubscribeUrl, type PickRow } from '@/lib/family-calendar-server';
import { buildAlertEmail, planFamily, type PickUpdate } from '@/lib/family-alerts';
import type { CalendarActivity } from '@/lib/family-calendar';
import { sendEmail } from '@/lib/notify';
import { SITE_URL } from '@/lib/site';
import { hasPlus } from '@/lib/billing';
import { browsableKids } from '@/lib/kid-match';
import { signupOpenings } from '@/lib/plus';
import { getSignupCatalog } from '@/lib/plus-server';
import { closedUserIds } from '@/lib/account-server';
import { keepPrivate } from '@/lib/community';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

// Daily family alerts, triggered by Vercel Cron (vercel.json) each morning
// after the date agent has run:
//   1. Picked sessions follow their listing's dates: a session that moved is
//      updated (and the family told); one that's gone is marked gone. This
//      runs for every family, so calendar feeds stay right even for families
//      who turned emails off.
//   2. One email per family (with email alerts on) covering registration
//      openings within a week / today and the changes above. Plus families
//      (lib/plus.ts) also hear about openings for any listing that fits a
//      child, saved or not. Each alert is
//      logged in family_alert_log so it's never sent twice.
// Requires "Authorization: Bearer <CRON_SECRET>" (middleware lets /api/cron
// past the site password).
const STOP_SENDING_AFTER_MS = 45_000;

interface ProfileRow {
  id: string;
  first_name: string | null;
  email: string | null;
  email_alerts: boolean | null;
  email_reminders: boolean | null;
  kids?: unknown;
}
interface SavedRow {
  user_id: string;
  activity_id: string;
  title: string | null;
  provider: string | null;
  category: string | null;
  website: string | null;
  neighborhood: string | null;
}

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const started = Date.now();
  const today = seattleToday();

  const { data: savedRows, error: savedErr } = await supabaseAdmin
    .from('saved_activities')
    .select('user_id, activity_id, title, provider, category, website, neighborhood');
  if (savedErr) {
    console.error('family-alerts saved read error:', savedErr);
    return NextResponse.json({ error: 'Could not read saved activities' }, { status: 500 });
  }
  const { data: pickRows, error: picksErr } = await supabaseAdmin.from('calendar_picks').select(PICK_FIELDS);
  if (picksErr) {
    console.error('family-alerts picks read error (has supabase/family-calendar.sql been run?):', picksErr);
    return NextResponse.json({ error: 'Calendar tables missing' }, { status: 500 });
  }

  // "Remind me" openings (table may not exist yet before the SQL is re-run).
  const { data: reminderRows } = await supabaseAdmin.from('signup_reminders').select('user_id, activity_id, open_date');
  const remindersByUser = new Map<string, Set<string>>();
  for (const r of (reminderRows ?? []) as { user_id: string; activity_id: string; open_date: string }[]) {
    const set = remindersByUser.get(r.user_id) ?? new Set<string>();
    set.add(`${r.activity_id}|${String(r.open_date).slice(0, 10)}`);
    remindersByUser.set(r.user_id, set);
  }

  // Listings an email must not name (lib/community.ts), judged by the listing as
  // it is now and as it was saved. Not in the catalog: we can't check, so not named.
  const catalog = await getSignupCatalog();
  const listed = new Map(catalog.map((a) => [a.id, a]));
  const isPrivate = (r: SavedRow) => {
    const now = listed.get(r.activity_id);
    return !now || keepPrivate(now) || keepPrivate(r);
  };

  const savedByUser = new Map<string, CalendarActivity[]>();
  for (const r of (savedRows ?? []) as SavedRow[]) {
    const list = savedByUser.get(r.user_id) ?? [];
    list.push({ activityId: r.activity_id, title: r.title ?? 'Activity', provider: r.provider, website: r.website, neighborhood: r.neighborhood, private: isPrivate(r) });
    savedByUser.set(r.user_id, list);
  }
  const picksByUser = new Map<string, PickRow[]>();
  for (const p of (pickRows ?? []) as PickRow[]) {
    const list = picksByUser.get(p.user_id) ?? [];
    list.push(p);
    picksByUser.set(p.user_id, list);
  }
  // Plus families (testers or paying). The table may not exist yet: then none.
  const { data: billingRows } = await supabaseAdmin.from('family_billing').select('user_id, plus_tester, stripe_status');
  const plusUsers = new Set(
    ((billingRows ?? []) as { user_id: string; plus_tester: boolean | null; stripe_status: string | null }[])
      .filter((b) => hasPlus(b))
      .map((b) => b.user_id)
  );

  // Closed accounts hear nothing. If we can't tell who's closed, send nothing.
  let closed: Set<string>;
  try {
    closed = await closedUserIds();
  } catch (e) {
    console.error('family-alerts closures read error:', e);
    return NextResponse.json({ error: 'Could not read closed accounts' }, { status: 500 });
  }
  for (const id of closed) plusUsers.delete(id);
  const userIds = [...new Set([...savedByUser.keys(), ...plusUsers])].filter((id) => !closed.has(id));
  if (!userIds.length) return NextResponse.json({ families: 0, emails: 0 });

  const activityIds = [...new Set(((savedRows ?? []) as SavedRow[]).map((r) => r.activity_id))];
  const dates = await getDatesByActivity(plusUsers.size ? undefined : activityIds);

  const { data: profileRows, error: profErr } = await supabaseAdmin
    .from('profiles')
    .select('id, first_name, email, email_alerts, email_reminders, kids')
    .in('id', userIds);
  if (profErr) {
    console.error('family-alerts profiles read error (has supabase/account-changes.sql been run?):', profErr);
    return NextResponse.json({ error: 'Could not read profiles' }, { status: 500 });
  }
  const profiles = new Map(((profileRows ?? []) as ProfileRow[]).map((p) => [p.id, p]));

  // Plus: listings that fit each child join that family's alert list.
  const fittingByUser = new Map<string, CalendarActivity[]>();
  for (const userId of plusUsers) {
    const saved = savedByUser.get(userId) ?? [];
    const savedIds = new Map(saved.map((a) => [a.activityId, null as string | null]));
    const { openings } = signupOpenings({ activities: catalog, kids: browsableKids(profiles.get(userId)?.kids), dates, saved: savedIds, today });
    const extra = new Map<string, CalendarActivity>();
    for (const o of openings) {
      if (o.saved || extra.has(o.activityId)) continue;
      extra.set(o.activityId, { activityId: o.activityId, title: o.title, provider: o.provider, website: o.website, neighborhood: o.neighborhood });
    }
    fittingByUser.set(userId, [...extra.values()]);
  }

  let updated = 0;
  let emails = 0;
  let deferred = 0;
  for (const userId of userIds) {
    const plan = planFamily({
      today,
      saved: [...(savedByUser.get(userId) ?? []), ...(fittingByUser.get(userId) ?? [])],
      picks: picksByUser.get(userId) ?? [],
      dates,
      // "Reminders you asked for" switched off: they count as ordinary alerts.
      reminders: profiles.get(userId)?.email_reminders === false ? undefined : remindersByUser.get(userId),
    });

    // 1. Keep picks in step with the listing's dates.
    for (const u of plan.updates) {
      if (await applyUpdate(userId, u)) updated += 1;
    }

    // 2. Email, if they want it and anything new is due.
    const profile = profiles.get(userId);
    // Alerts off → only the reminders they asked for with "Remind me".
    const wanted = profile?.email_alerts === false ? plan.alerts.filter((a) => a.explicit) : plan.alerts;
    if (!profile?.email || !wanted.length) continue;
    const { data: logRows } = await supabaseAdmin
      .from('family_alert_log')
      .select('alert_key')
      .eq('user_id', userId)
      .in('alert_key', wanted.map((a) => a.key));
    const sent = new Set(((logRows ?? []) as { alert_key: string }[]).map((r) => r.alert_key));
    const due = wanted.filter((a) => !sent.has(a.key));
    if (!due.length) continue;
    if (Date.now() - started > STOP_SENDING_AFTER_MS) {
      deferred += 1; // "opens soon" alerts go out tomorrow instead
      continue;
    }

    const { subject, html, text } = buildAlertEmail({
      firstName: profile.first_name,
      alerts: due,
      siteUrl: SITE_URL,
      unsubscribeUrl: unsubscribeUrl(userId),
      plus: plusUsers.has(userId),
    });
    const ok = await sendEmail({ to: profile.email, toName: profile.first_name ?? '', subject, html, text });
    if (!ok) continue; // not logged, so it's tried again tomorrow
    emails += 1;
    const { error: logErr } = await supabaseAdmin
      .from('family_alert_log')
      .upsert(due.map((a) => ({ user_id: userId, alert_key: a.key })), { onConflict: 'user_id,alert_key', ignoreDuplicates: true });
    if (logErr) console.error('family_alert_log insert error:', logErr);
  }

  return NextResponse.json({ families: userIds.length, picksUpdated: updated, emails, deferred });
}

async function applyUpdate(userId: string, u: PickUpdate): Promise<boolean> {
  if (u.kind === 'gone') {
    const { error } = await supabaseAdmin.from('calendar_picks').update({ status: 'gone', updated_at: new Date().toISOString() }).eq('id', u.id).eq('user_id', userId);
    if (error) console.error('pick gone update error:', error);
    return !error;
  }
  const { error } = await supabaseAdmin
    .from('calendar_picks')
    .update({ item: u.item, session_key: u.key, status: 'changed', change_note: u.note, updated_at: new Date().toISOString() })
    .eq('id', u.id)
    .eq('user_id', userId);
  if (error) {
    // The family already added the new time separately (same key): drop the old pick.
    if (error.code === '23505') {
      await supabaseAdmin.from('calendar_picks').delete().eq('id', u.id).eq('user_id', userId);
      return true;
    }
    console.error('pick change update error:', error);
    return false;
  }
  return true;
}
