import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { secondLookStep, settleAll } from '@/lib/second-look';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

// Daily (vercel.json), after the discovery run: settles every waiting
// suggestion it can without reading anything (lib/suggestion-triage.ts), then
// reads the sites of the oldest few that need it, all at the same time so they
// fit in one run. One that only lacks ages goes live after a week even if
// it wasn't reached. Same CRON_SECRET guard as the others.
const READ_AT_ONCE = 8;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { data, error } = await supabaseAdmin
    .from('suggested_listings')
    .select('*')
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(300);
  if (error) return NextResponse.json({ error: 'Run supabase/age-words.sql first.' }, { status: 503 });

  const started = Date.now();
  const r = await settleAll((data ?? []) as Record<string, any>[], started + 20_000);
  // A read takes up to ~50s: only start them if there's room before Vercel stops us.
  const batch = Date.now() - started < 6_000 ? r.toRead.slice(0, READ_AT_ONCE) : [];
  const looked = await Promise.all(batch.map(async (s) => `${s.business}: ${(await secondLookStep(s)).note}`));
  return NextResponse.json({ added: r.added, skipped: r.skipped, held: r.held, waiting: r.toRead.length, looked });
}
