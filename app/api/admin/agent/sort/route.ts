import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { requireAdmin } from '@/lib/admin-auth';
import { settleAll } from '@/lib/second-look';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

// POST: settle every waiting suggestion that doesn't need its site read
// (lib/suggestion-triage.ts). No AI. Returns the ids that do need reading;
// the inbox then gives each a second look.
export async function POST() {
  if (!(await requireAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { data, error } = await supabaseAdmin.from('suggested_listings').select('*').eq('status', 'pending').order('created_at', { ascending: true }).limit(500);
  if (error) return NextResponse.json({ error: 'Could not load the suggestions.' }, { status: 500 });
  const r = await settleAll((data ?? []) as Record<string, any>[], Date.now() + 45_000);
  return NextResponse.json({ added: r.added, skipped: r.skipped, held: r.held, toRead: r.toRead.map((s) => s.id) });
}
