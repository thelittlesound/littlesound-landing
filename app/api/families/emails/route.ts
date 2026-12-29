import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { createSupabaseServerClient } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';

// Which emails a family gets: { alerts, reminders, news }, all booleans.
export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Your session expired. Please sign in again.' }, { status: 401 });
  const b = await request.json().catch(() => ({}));
  if (![b.alerts, b.reminders, b.news].every((x) => typeof x === 'boolean')) {
    return NextResponse.json({ error: 'Something was off with that request. Please refresh and try again.' }, { status: 400 });
  }
  const { data, error } = await supabaseAdmin
    .from('profiles')
    .upsert({ id: user.id, email: user.email ?? null, email_alerts: b.alerts, email_reminders: b.reminders, email_news: b.news }, { onConflict: 'id' })
    .select('id');
  if (error || !data?.length) {
    console.error('email choices error:', error);
    return NextResponse.json({ error: 'Could not save your choices. Please try again.' }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}
