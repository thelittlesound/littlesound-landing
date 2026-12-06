import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { requireAdmin } from '@/lib/admin-auth';
import { cleanMaxUses, cleanNote, normalizeCode } from '@/lib/promo';

export const dynamic = 'force-dynamic';

// /admin → Codes. GET: every code with the families who used it.
// POST actions: create, close, reopen, end (Plus off: one family, or every
// family still on Plus through the code), restore (Plus back on for one family).
// Needs supabase/promo-codes.sql.

interface Use {
  code: string;
  user_id: string;
  redeemed_at: string;
  ended_at: string | null;
}

export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const [codesRes, usesRes] = await Promise.all([
    supabaseAdmin.from('promo_codes').select('code, note, max_uses, open, created_at').order('created_at', { ascending: false }),
    supabaseAdmin.from('promo_redemptions').select('code, user_id, redeemed_at, ended_at').order('redeemed_at', { ascending: true }),
  ]);
  if (codesRes.error || usesRes.error) return NextResponse.json({ tableMissing: true, codes: [] });

  const uses = (usesRes.data ?? []) as Use[];
  const ids = Array.from(new Set(uses.map((u) => u.user_id)));
  const emails = new Map<string, string>();
  if (ids.length) {
    const { data } = await supabaseAdmin.from('profiles').select('id, email').in('id', ids);
    for (const p of (data ?? []) as { id: string; email: string | null }[]) if (p.email) emails.set(p.id, p.email);
    for (const id of ids.filter((i) => !emails.has(i))) {
      const { data: u } = await supabaseAdmin.auth.admin.getUserById(id);
      if (u?.user?.email) emails.set(id, u.user.email);
    }
  }
  const codes = (codesRes.data ?? []).map((c: any) => ({
    ...c,
    uses: uses
      .filter((u) => u.code === c.code)
      .map((u) => ({ user_id: u.user_id, email: emails.get(u.user_id) ?? null, redeemed_at: u.redeemed_at, ended_at: u.ended_at })),
  }));
  return NextResponse.json({ codes });
}

/** Plus off for these families, unless another code still keeps it on. */
async function endPlus(code: string, userIds: string[]) {
  if (!userIds.length) return;
  await supabaseAdmin
    .from('promo_redemptions')
    .update({ ended_at: new Date().toISOString() })
    .eq('code', code)
    .in('user_id', userIds)
    .is('ended_at', null);
  const { data: still } = await supabaseAdmin.from('promo_redemptions').select('user_id').in('user_id', userIds).is('ended_at', null);
  const keep = new Set(((still ?? []) as { user_id: string }[]).map((r) => r.user_id));
  const off = userIds.filter((id) => !keep.has(id));
  if (off.length) {
    await supabaseAdmin.from('family_billing').update({ plus_tester: false, updated_at: new Date().toISOString() }).in('user_id', off);
  }
}

export async function POST(request: NextRequest) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const action = String(body?.action ?? '');
  const code = normalizeCode(body?.code);
  if (!code) return NextResponse.json({ error: 'Codes are 3 to 32 letters and numbers, no spaces.' }, { status: 400 });

  if (action === 'create') {
    const max = cleanMaxUses(body?.max_uses);
    if (max === 'bad') return NextResponse.json({ error: 'How many families: a whole number, or leave it empty for no limit.' }, { status: 400 });
    const { error } = await supabaseAdmin
      .from('promo_codes')
      .insert({ code, note: cleanNote(body?.note), max_uses: max, created_by: admin.email ?? 'admin' });
    if (error) {
      if (error.code === '23505') return NextResponse.json({ error: `${code} already exists.` }, { status: 409 });
      console.error('create code error:', error);
      return NextResponse.json({ error: 'Could not create the code. Has supabase/promo-codes.sql been run?' }, { status: 500 });
    }
    return NextResponse.json({ success: true, code });
  }

  if (action === 'close' || action === 'reopen') {
    const { error } = await supabaseAdmin.from('promo_codes').update({ open: action === 'reopen' }).eq('code', code);
    if (error) return NextResponse.json({ error: 'Could not update the code.' }, { status: 500 });
    return NextResponse.json({ success: true });
  }

  const userId = typeof body?.user_id === 'string' && /^[0-9a-f-]{36}$/i.test(body.user_id) ? body.user_id : null;

  if (action === 'end') {
    let ids: string[];
    if (userId) ids = [userId];
    else {
      const { data } = await supabaseAdmin.from('promo_redemptions').select('user_id').eq('code', code).is('ended_at', null);
      ids = ((data ?? []) as { user_id: string }[]).map((r) => r.user_id);
    }
    await endPlus(code, ids);
    return NextResponse.json({ success: true, ended: ids.length });
  }

  if (action === 'restore' && userId) {
    const { data } = await supabaseAdmin
      .from('promo_redemptions')
      .update({ ended_at: null })
      .eq('code', code)
      .eq('user_id', userId)
      .select('user_id');
    if (!data?.length) return NextResponse.json({ error: 'That family never used this code.' }, { status: 404 });
    await supabaseAdmin
      .from('family_billing')
      .upsert({ user_id: userId, plus_tester: true, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
}
