import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { HOURLY_LIMIT, cleanFeedback, pageName, shortKind } from '@/lib/feedback';
import { TEAM_EMAIL, emailShell, esc, sendEmail } from '@/lib/notify';
import { SITE_URL } from '@/lib/site';

export const dynamic = 'force-dynamic';

// The testers' "Share feedback" button. Behind the site password like every
// page (middleware.ts). Needs supabase/feedback.sql; until that runs, or when
// the switch in /admin -> Feedback is off, the button stays hidden.

async function buttonOn(): Promise<boolean> {
  const { data } = await supabaseAdmin.from('site_switches').select('is_on').eq('name', 'feedback_button').maybeSingle();
  return data?.is_on === true;
}

async function currentUser() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

/** Should the button show, and do we already know who this is? */
export async function GET() {
  const [on, user] = await Promise.all([buttonOn(), currentUser()]);
  return NextResponse.json({ on, signedIn: !!user }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: NextRequest) {
  const note = cleanFeedback(await request.json().catch(() => ({})));
  if ('error' in note) return NextResponse.json({ error: note.error }, { status: 400 });
  const [on, user] = await Promise.all([buttonOn(), currentUser()]);
  if (!on) return NextResponse.json({ error: `Feedback is closed right now. You can email us at ${TEAM_EMAIL}.` }, { status: 403 });

  const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
  const recent = supabaseAdmin.from('site_feedback').select('id', { count: 'exact', head: true }).gte('created_at', hourAgo);
  const { count } = await (user ? recent.eq('user_id', user.id) : recent.is('user_id', null));
  if ((count ?? 0) >= (user ? HOURLY_LIMIT.person : HOURLY_LIMIT.signedOut)) {
    return NextResponse.json({ error: 'That’s a lot of notes at once. Please try again in an hour.' }, { status: 429 });
  }

  const { error } = await supabaseAdmin.from('site_feedback').insert({ ...note, name: user ? null : note.name, user_id: user?.id ?? null });
  if (error) {
    console.error('feedback insert error:', error);
    return NextResponse.json({ error: 'That didn’t send. Your note is still here, so please try again.' }, { status: 500 });
  }

  // The note is saved; a failed email (sendEmail never throws) doesn't undo it.
  let who = note.name;
  if (user) {
    const { data: p } = await supabaseAdmin.from('profiles').select('first_name').eq('id', user.id).maybeSingle();
    who = (p?.first_name as string | null)?.trim() || user.email || null;
  }
  const from = who ?? 'Someone who didn’t leave a name';
  await sendEmail({
    to: TEAM_EMAIL,
    replyTo: user?.email,
    subject: `Feedback (${shortKind(note.kind)}) on ${pageName(note.page)}`,
    html: emailShell(
      `${esc(shortKind(note.kind))}: ${esc(pageName(note.page))}`,
      `<p>${note.note ? esc(note.note).replace(/\n/g, '<br>') : 'No words, just the choice.'}</p><p>${esc(from)}, on a ${note.device}</p>`,
      { label: 'Open Feedback', href: `${SITE_URL}/admin` },
    ),
    tags: ['site-feedback'],
  });
  return NextResponse.json({ success: true });
}
