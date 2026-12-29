import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { dayText, eraseAccount, firstNameOf, removeFromBrevo, sendAccountEmail, type Closure } from '@/lib/account-server';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

// Daily (vercel.json), everything with a 30-day promise:
//   1. children removed and things cleared 30+ days ago are erased;
//   2. closed accounts get one reminder in their last 5 days;
//   3. accounts closed 30+ days ago are erased (and any erase that stopped
//      partway is finished);
//   4. erased families' emails still waiting to leave Brevo.
// Requires "Authorization: Bearer <CRON_SECRET>", like the other cron routes.
const STOP_AFTER_MS = 45_000;
const REMIND_MS = 5 * 86_400_000;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const started = Date.now();
  const now = new Date().toISOString();
  const problems: string[] = [];

  const kids = await supabaseAdmin.from('removed_kids').delete({ count: 'exact' }).lte('erase_after', now);
  if (kids.error) problems.push(`removed_kids: ${kids.error.message}`);
  const cleared = await supabaseAdmin.from('cleared_items').delete({ count: 'exact' }).lte('erase_after', now);
  if (cleared.error) problems.push(`cleared_items: ${cleared.error.message}`);

  let reminded = 0;
  let erased = 0;
  const { data: closures, error } = await supabaseAdmin
    .from('account_closures')
    .select('user_id, closed_at, erase_after, reminded_at, erasing')
    .lte('erase_after', new Date(Date.now() + REMIND_MS).toISOString())
    .order('erase_after', { ascending: true });
  if (error) problems.push(`account_closures: ${error.message}`);
  for (const c of (closures ?? []) as Closure[]) {
    if (Date.now() - started > STOP_AFTER_MS) break; // the rest tomorrow
    try {
      const due = c.erase_after <= now || new Date(c.erase_after).getTime() <= Date.now();
      if (!due && c.reminded_at) continue;
      const { data: u, error: userErr } = await supabaseAdmin.auth.admin.getUserById(c.user_id);
      if (userErr || !u?.user?.email) throw new Error(userErr?.message ?? 'no email on the account');
      if (due) {
        if ((await eraseAccount(c.user_id, u.user.email, true)) === 'erased') erased += 1;
      } else if (await sendAccountEmail('reminder', { email: u.user.email, firstName: await firstNameOf(c.user_id) }, dayText(c.erase_after))) {
        await supabaseAdmin.from('account_closures').update({ reminded_at: now }).eq('user_id', c.user_id);
        reminded += 1;
      }
    } catch (e) {
      problems.push(`account ${c.user_id}: ${e instanceof Error ? e.message : 'failed'}`);
    }
  }

  const { data: waiting } = await supabaseAdmin.from('brevo_removals').select('email').limit(100);
  let brevoLeft = 0;
  for (const r of waiting ?? []) if (!(await removeFromBrevo(r.email as string))) brevoLeft += 1;

  if (problems.length) console.error('[family-cleanup]', problems);
  return NextResponse.json({ erasedKids: kids.count ?? 0, erasedCleared: cleared.count ?? 0, reminded, erased, brevoLeft, problems: problems.length }, { status: problems.length ? 500 : 200 });
}
