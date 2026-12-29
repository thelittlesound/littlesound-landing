import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { dueEmail, WINDOW_DAYS, type LogKind } from '@/lib/onboarding';
import { getTesterEmails, sendFamilyEmail } from '@/lib/family-emails-server';
import { closedUserIds } from '@/lib/account-server';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

// Daily welcome series + tester emails (Vercel Cron, vercel.json), 2026-12-24.
// For each family who confirmed in the last ~17 days, lib/onboarding.ts picks
// at most one email that's due (day 2, day 7, day 14, tester check-in day 3,
// tester feedback day 10) and lib/family-emails-server.ts sends and logs it.
// The welcome itself goes from /auth/confirm; this only catches a failed send.
// Requires "Authorization: Bearer <CRON_SECRET>" (middleware lets /api/cron
// past the site password). Add ?dry=1 to see what would go, without sending.
const STOP_SENDING_AFTER_MS = 45_000;
const LOOKBACK_DAYS = 14 + WINDOW_DAYS + 1;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const dry = request.nextUrl.searchParams.get('dry') === '1';
  const started = Date.now();
  const now = new Date();
  const since = now.getTime() - LOOKBACK_DAYS * 86_400_000;

  // 1. Recently confirmed accounts.
  const confirmed = new Map<string, Date>();
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) {
      console.error('[onboarding] listUsers error:', error.message);
      return NextResponse.json({ error: 'Could not list accounts' }, { status: 500 });
    }
    for (const u of data.users) {
      const at = u.email_confirmed_at ? new Date(u.email_confirmed_at) : null;
      if (at && at.getTime() >= since) confirmed.set(u.id, at);
    }
    if (data.users.length < 1000) break;
  }
  const ids = [...confirmed.keys()];
  if (!ids.length) return NextResponse.json({ checked: 0, sent: [] });

  // 2. Their family profiles (providers and admins have none, so they're skipped).
  const { data: profiles, error: profErr } = await supabaseAdmin
    .from('profiles')
    .select('id, email, first_name, email_alerts, email_news')
    .in('id', ids);
  if (profErr) {
    console.error('[onboarding] profiles error:', profErr.message);
    return NextResponse.json({ error: 'Could not read profiles' }, { status: 500 });
  }
  let closed: Set<string>;
  try {
    closed = await closedUserIds();
  } catch (e) {
    console.error('[onboarding] closures read error:', e);
    return NextResponse.json({ error: 'Could not read closed accounts' }, { status: 500 });
  }
  const families = (profiles ?? []).filter((p) => typeof p.email === 'string' && p.email && !closed.has(p.id as string));
  const familyIds = families.map((p) => p.id as string);
  if (!familyIds.length) return NextResponse.json({ checked: 0, sent: [] });

  // 3. What they've been sent, saved, and whether their calendar is connected.
  const [logRes, savedRes, feedRes, testers] = await Promise.all([
    supabaseAdmin.from('email_log').select('user_id, kind, sent_at').in('user_id', familyIds),
    supabaseAdmin.from('saved_activities').select('user_id').in('user_id', familyIds),
    supabaseAdmin.from('family_calendar_feeds').select('user_id, last_fetched_at').in('user_id', familyIds),
    getTesterEmails(),
  ]);
  if (logRes.error) {
    console.error('[onboarding] email_log error (run supabase/family-emails.sql):', logRes.error.message);
    return NextResponse.json({ error: 'email_log table missing' }, { status: 500 });
  }
  const sent = new Map<string, Set<LogKind>>();
  const lastSent = new Map<string, Date>();
  for (const r of logRes.data ?? []) {
    const id = r.user_id as string;
    if (!sent.has(id)) sent.set(id, new Set());
    sent.get(id)!.add(r.kind as LogKind);
    const at = new Date(r.sent_at as string);
    if (!lastSent.has(id) || at > lastSent.get(id)!) lastSent.set(id, at);
  }
  const savedCount = new Map<string, number>();
  for (const r of savedRes.data ?? []) savedCount.set(r.user_id as string, (savedCount.get(r.user_id as string) ?? 0) + 1);
  const connected = new Set(
    (feedRes.data ?? []).filter((r) => (r as { last_fetched_at?: string | null }).last_fetched_at).map((r) => r.user_id as string)
  );

  // 4. One email each, at most.
  const out: { user: string; email: string; result: string }[] = [];
  let skippedForTime = 0;
  for (const p of families) {
    const id = p.id as string;
    const email = (p.email as string).trim();
    const due = dueEmail({
      confirmedAt: confirmed.get(id)!,
      now,
      sent: sent.get(id) ?? new Set(),
      lastSentAt: lastSent.get(id) ?? null,
      savedCount: savedCount.get(id) ?? 0,
      alertsOn: p.email_alerts !== false,
      newsOn: (p as { email_news?: boolean | null }).email_news !== false,
      feedConnected: connected.has(id),
      isTester: testers.has(email.toLowerCase()),
    });
    if (!due) continue;
    if (Date.now() - started > STOP_SENDING_AFTER_MS) {
      skippedForTime++;
      continue;
    }
    const result = dry
      ? 'dry-run'
      : await sendFamilyEmail({ userId: id, email, firstName: (p.first_name as string | null) ?? null }, due.log, due.email, {
          savedCount: savedCount.get(id) ?? 0,
        });
    out.push({ user: id, email: due.email, result });
  }

  return NextResponse.json({ checked: families.length, testers: testers.size, sent: out, skippedForTime, dry });
}
