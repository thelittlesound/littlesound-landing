import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { requireAdmin } from '@/lib/admin-auth';
import { secondLookStep } from '@/lib/second-look';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

// POST { id }: one step of the second look for a waiting suggestion
// (lib/second-look.ts). The inbox calls again while `more` is true.
export async function POST(request: NextRequest) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const id = String(body?.id ?? '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Bad id' }, { status: 400 });
  const { data: s, error } = await supabaseAdmin.from('suggested_listings').select('*').eq('id', id).maybeSingle();
  if (error || !s) return NextResponse.json({ error: error?.message ?? 'Not found' }, { status: 404 });
  const r = await secondLookStep(s);
  return NextResponse.json(r, { status: r.error ? 502 : 200 });
}
