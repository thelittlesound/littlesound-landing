import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

// Daily (vercel.json): erases children removed more than 30 days ago for good.
// Requires "Authorization: Bearer <CRON_SECRET>", like the other cron routes.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { error, count } = await supabaseAdmin
    .from('removed_kids')
    .delete({ count: 'exact' })
    .lte('erase_after', new Date().toISOString());
  if (error) {
    console.error('[family-cleanup] removed_kids error:', error.message);
    return NextResponse.json({ error: 'Could not erase expired rows' }, { status: 500 });
  }
  return NextResponse.json({ erasedKids: count ?? 0 });
}
