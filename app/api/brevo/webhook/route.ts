import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { supabaseAdmin } from '@/lib/supabase';
import { parseBrevoEvent } from '@/lib/brevo-events';

export const dynamic = 'force-dynamic';

// Brevo → email_log: delivered, opened, clicked, bounced, spam, unsubscribed
// for each welcome-series and tester email, so we can see engagement per
// family next to what they did on the site (2026-12-24).
//
// Set up in Brevo: Transactional → Settings → Webhooks → new webhook, URL
// https://www.thelittlesound.com/api/brevo/webhook?key=<BREVO_WEBHOOK_SECRET>
// with every event ticked. Let past the site password in middleware.ts.
// Emails we didn't log (alerts, admin notices) are ignored. Always answers
// 200 for a good key, so Brevo doesn't keep retrying.

function keyOk(given: string | null): boolean {
  const expected = process.env.BREVO_WEBHOOK_SECRET;
  if (!expected || !given || given.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

export async function POST(request: NextRequest) {
  if (!keyOk(request.nextUrl.searchParams.get('key'))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const body = await request.json().catch(() => null);
  const events = Array.isArray(body) ? body : [body];
  let recorded = 0;
  for (const raw of events) {
    const ev = parseBrevoEvent(raw);
    if (!ev) continue;
    // First time only: a second open or click keeps the first one's time.
    const { data, error } = await supabaseAdmin
      .from('email_log')
      .update(ev.update)
      .eq('message_id', ev.messageId)
      .is(ev.column, null)
      .select('id');
    if (error) console.error('[brevo webhook] update error:', error.message);
    else recorded += data?.length ?? 0;
  }
  return NextResponse.json({ ok: true, recorded });
}
