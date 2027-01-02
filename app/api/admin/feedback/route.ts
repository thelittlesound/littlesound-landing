import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { requireAdmin } from '@/lib/admin-auth';

export const dynamic = 'force-dynamic';

// /admin → Feedback. GET: the switch and the newest 500 notes.
// POST actions: done, reopen (one note), switch (show or hide the button).
// Needs supabase/feedback.sql.

export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const [notesRes, switchRes] = await Promise.all([
    supabaseAdmin.from('site_feedback').select('id, user_id, name, kind, note, page, device, created_at, done_at').order('created_at', { ascending: false }).limit(500),
    supabaseAdmin.from('site_switches').select('is_on').eq('name', 'feedback_button').maybeSingle(),
  ]);
  if (notesRes.error || switchRes.error) {
    const missing = [notesRes.error, switchRes.error].some((e) => e?.code === '42P01' || e?.code === 'PGRST205');
    if (missing) return NextResponse.json({ tableMissing: true, notes: [], on: false });
    console.error('feedback read error:', notesRes.error ?? switchRes.error);
    return NextResponse.json({ error: 'Could not load the feedback. Please refresh.' }, { status: 500 });
  }

  const rows = notesRes.data ?? [];
  const ids = Array.from(new Set(rows.map((r) => r.user_id as string | null).filter(Boolean))) as string[];
  const people = new Map<string, string>();
  if (ids.length) {
    const { data } = await supabaseAdmin.from('profiles').select('id, first_name, email').in('id', ids);
    for (const p of data ?? []) {
      const who = (p.first_name as string | null)?.trim() || p.email;
      if (who) people.set(p.id, who);
    }
    for (const id of ids.filter((i) => !people.has(i))) {
      const { data: u } = await supabaseAdmin.auth.admin.getUserById(id);
      if (u?.user?.email) people.set(id, u.user.email);
    }
  }
  return NextResponse.json({
    on: switchRes.data?.is_on === true,
    notes: rows.map(({ user_id, name, ...r }) => ({ ...r, who: user_id ? people.get(user_id) ?? null : name })),
  });
}

export async function POST(request: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await request.json().catch(() => ({}));

  if (body?.action === 'switch' && typeof body.on === 'boolean') {
    const { error } = await supabaseAdmin
      .from('site_switches')
      .upsert({ name: 'feedback_button', is_on: body.on, updated_at: new Date().toISOString() }, { onConflict: 'name' });
    if (error) return NextResponse.json({ error: 'Could not change the button.' }, { status: 500 });
    return NextResponse.json({ success: true });
  }

  if ((body?.action === 'done' || body?.action === 'reopen') && typeof body.id === 'string' && /^[0-9a-f-]{36}$/i.test(body.id)) {
    const { error } = await supabaseAdmin
      .from('site_feedback')
      .update({ done_at: body.action === 'done' ? new Date().toISOString() : null })
      .eq('id', body.id);
    if (error) return NextResponse.json({ error: 'Could not update that note.' }, { status: 500 });
    return NextResponse.json({ success: true });
  }
  return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
}
