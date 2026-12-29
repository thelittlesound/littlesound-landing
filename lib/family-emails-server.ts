// Server-only: sends the welcome series and tester emails, logs each one in
// email_log (so nothing goes twice), and reads the tester list from Brevo.

import { createHmac, timingSafeEqual } from 'crypto';
import { supabaseAdmin } from '@/lib/supabase';
import { sendEmailWithId } from '@/lib/notify';
import { SITE_URL } from '@/lib/site';
import { buildFamilyEmail, type FamilyEmailKind } from '@/lib/family-emails';
import type { LogKind } from '@/lib/onboarding';

// ── "Unsubscribe from tips" links (separate from registration alerts) ───────

function secret(): string | null {
  return process.env.ALERTS_SECRET || process.env.CRON_SECRET || null;
}

function newsSignature(userId: string): string | null {
  const s = secret();
  return s ? createHmac('sha256', s).update(`news:${userId}`).digest('base64url').slice(0, 32) : null;
}

export function newsUnsubscribeUrl(userId: string): string | null {
  const sig = newsSignature(userId);
  return sig ? `${SITE_URL}/api/families/news/unsubscribe?u=${encodeURIComponent(userId)}&t=${sig}` : null;
}

export function verifyNewsUnsubscribe(userId: string, sig: string): boolean {
  const expected = newsSignature(userId);
  if (!expected || sig.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}

// ── Sending ─────────────────────────────────────────────────────────────────

export interface Recipient {
  userId: string;
  email: string;
  firstName: string | null;
}

/**
 * Sends one email and logs it. The log row is written FIRST (unique per
 * family and kind), so two runs at once can't both send; if the send fails,
 * the row is removed so the next run tries again. Never throws.
 */
export async function sendFamilyEmail(
  to: Recipient,
  log: LogKind,
  kind: FamilyEmailKind,
  extra: { savedCount?: number } = {}
): Promise<'sent' | 'already' | 'failed'> {
  // Every email, the welcome included (2026-12-29), carries "Unsubscribe from
  // tips" and the mail-app unsubscribe header. It stops tips only, never
  // account emails or the registration alerts a family turned on.
  const unsub = newsUnsubscribeUrl(to.userId);
  const built = buildFamilyEmail(kind, {
    firstName: to.firstName,
    siteUrl: SITE_URL,
    savedCount: extra.savedCount,
    newsUnsubscribeUrl: unsub,
  });

  const { data: claimed, error: claimErr } = await supabaseAdmin
    .from('email_log')
    .upsert({ user_id: to.userId, kind: log, tag: built.tag, email: to.email }, { onConflict: 'user_id,kind', ignoreDuplicates: true })
    .select('id');
  if (claimErr) {
    console.error('[family-emails] email_log claim error:', claimErr);
    return 'failed';
  }
  if (!claimed || claimed.length === 0) return 'already';
  const rowId = claimed[0].id as string;

  const messageId = await sendEmailWithId({
    to: to.email,
    toName: to.firstName ?? undefined,
    subject: built.subject,
    html: built.html,
    text: built.text,
    tags: [built.tag],
    headers: unsub ? { 'List-Unsubscribe': `<${unsub}>` } : undefined,
  });
  if (!messageId) {
    await supabaseAdmin.from('email_log').delete().eq('id', rowId);
    return 'failed';
  }
  await supabaseAdmin.from('email_log').update({ message_id: messageId }).eq('id', rowId);
  return 'sent';
}

/** The welcome, sent the moment a family confirms. Families only (not providers). */
export async function sendWelcomeIfFamily(userId: string): Promise<void> {
  const { data: profile } = await supabaseAdmin
    .from('profiles')
    .select('email, first_name')
    .eq('id', userId)
    .maybeSingle();
  if (!profile?.email) return; // a provider or admin account: no family welcome
  await sendFamilyEmail(
    { userId, email: profile.email as string, firstName: (profile.first_name as string | null) ?? null },
    'welcome',
    'welcome'
  );
}

// ── Tester list: the Brevo list Kelly sends the invite to ───────────────────

/** Lower-cased emails on the Brevo tester list. Empty if the list isn't set up. */
export async function getTesterEmails(): Promise<Set<string>> {
  const key = process.env.BREVO_API_KEY;
  const listId = Number(process.env.BREVO_TESTER_LIST_ID);
  const out = new Set<string>();
  if (!key || !listId) return out;
  try {
    for (let offset = 0; offset < 5000; offset += 500) {
      const res = await fetch(`https://api.brevo.com/v3/contacts/lists/${listId}/contacts?limit=500&offset=${offset}`, {
        headers: { 'api-key': key, accept: 'application/json' },
        cache: 'no-store',
      });
      if (!res.ok) {
        console.error('[family-emails] Brevo tester list error', res.status, await res.text());
        break;
      }
      const body = await res.json().catch(() => ({}));
      const contacts = Array.isArray(body.contacts) ? body.contacts : [];
      for (const c of contacts) if (typeof c?.email === 'string') out.add(c.email.trim().toLowerCase());
      if (contacts.length < 500) break;
    }
  } catch (e) {
    console.error('[family-emails] Brevo tester list request failed', e);
  }
  return out;
}
