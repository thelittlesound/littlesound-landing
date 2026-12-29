import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { KID_ID_RE, normalizeKids } from '@/lib/calendar-grid';
import { withKid } from '@/lib/family-profile';

export const dynamic = 'force-dynamic';

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

// One child at a time, from /families/account:
//   { action: 'save', kid: { id, name, age, interests } }  add or change
//   { action: 'remove', kidId, keepActivities: boolean }   30 days to undo
//   { action: 'restore', kidId }                           bring them back
// Removing and restoring are single database steps (supabase/removed-kids.sql).
export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail('Your session expired. Please sign in again.', 401);
  const body = await request.json().catch(() => ({}));

  if (body.action === 'save') {
    const { data: profile, error: readErr } = await supabaseAdmin.from('profiles').select('kids').eq('id', user.id).maybeSingle();
    if (readErr) {
      console.error('kids read error:', readErr);
      return fail('Could not save that. Please try again.', 500);
    }
    const next = withKid(normalizeKids(profile?.kids).stored, body.kid);
    if ('error' in next) return fail(next.error, 400);
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .upsert({ id: user.id, email: user.email ?? null, kids: next.kids, preferences: next.preferences }, { onConflict: 'id' })
      .select('id');
    if (error || !data?.length) {
      console.error('kid save error:', error);
      return fail('Could not save that. Please try again.', 500);
    }
    return NextResponse.json({ success: true });
  }

  const kidId = typeof body.kidId === 'string' && KID_ID_RE.test(body.kidId) ? body.kidId : null;
  if (!kidId) return fail('Something was off with that request. Please refresh and try again.', 400);

  if (body.action === 'remove') {
    // Their activities are the family's choice: never assume one.
    if (typeof body.keepActivities !== 'boolean') return fail('Choose what happens to the saved activities.', 400);
    const { data, error } = await supabaseAdmin.rpc('remove_family_kid', { p_user: user.id, p_kid: kidId, p_keep: body.keepActivities });
    if (error) {
      console.error('remove_family_kid error (run supabase/removed-kids.sql):', error);
      return fail('Could not do that. Nothing was changed. Please try again.', 500);
    }
    if (data !== 'ok') return fail('That child isn’t in your family list. Refresh to see the latest.', 404);
    return NextResponse.json({ success: true });
  }

  if (body.action === 'restore') {
    const { data, error } = await supabaseAdmin.rpc('restore_family_kid', { p_user: user.id, p_kid: kidId });
    if (error) {
      console.error('restore_family_kid error:', error);
      return fail('Could not bring them back. Please try again.', 500);
    }
    if (data === 'full') return fail('Your family list is full. Remove someone first.', 400);
    if (data !== 'ok') return fail('Those details have already been erased or brought back. Refresh to see the latest.', 404);
    return NextResponse.json({ success: true });
  }

  return fail('Something was off with that request. Please refresh and try again.', 400);
}
