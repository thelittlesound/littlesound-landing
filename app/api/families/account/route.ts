import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { checkPassword, dayText, eraseAccount, firstNameOf, getClosure, sendAccountEmail, stopBilling } from '@/lib/account-server';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

// { action: 'close', password }  off now, 30 days to come back
// { action: 'erase', password }  gone now, can't be undone
// { action: 'restore' }          bring a closed account back
export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) return fail('Your session expired. Please sign in again.', 401);
  const body = await request.json().catch(() => ({}));

  if (body.action === 'restore') {
    const { data, error } = await supabaseAdmin
      .from('account_closures')
      .delete()
      .eq('user_id', user.id)
      .eq('erasing', false)
      .gt('erase_after', new Date().toISOString())
      .select('user_id');
    if (error) {
      console.error('restore account error:', error);
      return fail('Could not bring your account back. Please try again.', 500);
    }
    if (!data?.length && (await getClosure(user.id))) return fail('The 30 days are up, and this account is being erased.', 410);
    return NextResponse.json({ success: true });
  }

  if (body.action !== 'close' && body.action !== 'erase') return fail('Choose how you’d like to leave.', 400);
  if (typeof body.password !== 'string' || !body.password) return fail('Enter your password to confirm.', 400);
  const check = await checkPassword(user.email, body.password);
  if (check === 'wait') return fail('Too many tries. Please wait a few minutes.', 429);
  if (check === 'wrong') return fail('That isn’t your password. Nothing was changed.', 403);

  if (body.action === 'erase') {
    try {
      await eraseAccount(user.id, user.email, false);
    } catch (e) {
      console.error('erase account error:', e);
      return fail('We couldn’t finish erasing your account just now. Please try again, or email hello@thelittlesound.com and we’ll do it for you.', 500);
    }
    await supabase.auth.signOut().catch(() => {}); // clears this browser's cookies
    return NextResponse.json({ success: true });
  }

  try {
    await stopBilling(user.id, false);
  } catch (e) {
    console.error('close account billing error:', e);
    return fail('We couldn’t stop your Plus renewal, so nothing was closed. Please try again.', 500);
  }
  const { error } = await supabaseAdmin.from('account_closures').upsert({ user_id: user.id }, { onConflict: 'user_id', ignoreDuplicates: true });
  const closure = error ? null : await getClosure(user.id);
  if (!closure) {
    console.error('close account error (run supabase/account-changes.sql):', error);
    return fail('Could not close your account. Please try again.', 500);
  }
  const until = dayText(closure.erase_after);
  const emailed = await sendAccountEmail('closed', { email: user.email, firstName: await firstNameOf(user.id) }, until);
  await supabase.auth.signOut().catch(() => {}); // every device
  return NextResponse.json({ success: true, until, emailed });
}
