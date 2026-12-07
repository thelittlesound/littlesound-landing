import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { secondLookStep, autoAddIfReady } from '@/lib/second-look';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

// Daily (vercel.json), after the discovery run: adds any waiting suggestion
// that's already ready, then gives the oldest unchecked one its second look
// (lib/second-look.ts). One AI step fits in a run; the inbox's "Second look
// for all" does the rest on demand. Same CRON_SECRET guard as the others.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { data, error } = await supabaseAdmin
    .from('suggested_listings')
    .select('*')
    .eq('status', 'pending')
    .is('second_look_at', null)
    .order('created_at', { ascending: true })
    .limit(40);
  if (error) return NextResponse.json({ error: 'Run supabase/age-words.sql first.' }, { status: 503 });

  const rows = (data ?? []) as Record<string, any>[];
  let added = 0;
  const waiting: Record<string, any>[] = [];
  for (const s of rows) {
    if (await autoAddIfReady(s)) added += 1;
    else waiting.push(s);
  }
  const looked: string[] = [];
  const started = Date.now();
  for (const s of waiting) {
    if (looked.length && Date.now() - started > 8_000) break;
    const r = await secondLookStep(s);
    looked.push(`${s.business}: ${r.added ? 'added' : r.note}`);
  }
  return NextResponse.json({ added, looked });
}
