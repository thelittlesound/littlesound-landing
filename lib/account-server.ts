// Server-only: closing, restoring and erasing a family account
// (supabase/account-changes.sql, approved mockup 2026-12-29).
import { createClient } from '@supabase/supabase-js';
import { supabaseAdmin } from './supabase';
import { getStripe } from './stripe';
import { hasPlus } from './billing';
import { sendEmailWithId } from './notify';
import { buildAccountEmail, type AccountEmailKind } from './account-emails';
import { SITE_URL } from './site';

/** "January 28", Seattle time. */
export const dayText = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'America/Los_Angeles' });

export interface Closure {
  user_id: string;
  closed_at: string;
  erase_after: string;
  reminded_at: string | null;
  erasing: boolean;
}

/** Everyone whose account is closed. Throws if it can't be read, so no one closed is emailed by mistake. */
export async function closedUserIds(): Promise<Set<string>> {
  const { data, error } = await supabaseAdmin.from('account_closures').select('user_id');
  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((r) => r.user_id as string));
}

export async function getClosure(userId: string): Promise<Closure | null> {
  const { data } = await supabaseAdmin.from('account_closures').select('user_id, closed_at, erase_after, reminded_at, erasing').eq('user_id', userId).maybeSingle();
  return (data as Closure | null) ?? null;
}

/** Checks a password without touching anyone's session. */
export async function checkPassword(email: string, password: string): Promise<'ok' | 'wrong' | 'wait'> {
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) return error.status === 429 ? 'wait' : 'wrong';
  await client.auth.signOut({ scope: 'local' });
  return 'ok';
}

/**
 * Makes sure a paying family isn't charged again: `now` ends the subscription,
 * otherwise it runs out at the end of what they've paid for. Throws if Stripe
 * can't confirm, so an account is never closed or erased with billing left on.
 */
export async function stopBilling(userId: string, now: boolean): Promise<void> {
  const { data: row, error } = await supabaseAdmin.from('family_billing').select('stripe_subscription_id, stripe_status').eq('user_id', userId).maybeSingle();
  if (error) throw new Error(`billing read failed: ${error.message}`);
  const id = row?.stripe_subscription_id as string | null | undefined;
  if (!id || row?.stripe_status === 'canceled' || row?.stripe_status === 'incomplete_expired') return;
  const stripe = getStripe();
  if (!stripe) throw new Error('Stripe is not configured but this family has a subscription');
  try {
    if (now) await stripe.subscriptions.cancel(id);
    else await stripe.subscriptions.update(id, { cancel_at_period_end: true });
  } catch (e: any) {
    if (e?.code !== 'resource_missing') throw e; // already gone at Stripe: nothing to stop
  }
}

export async function sendAccountEmail(kind: AccountEmailKind, to: { email: string; firstName: string | null }, until?: string): Promise<boolean> {
  const { subject, html, text, tag } = buildAccountEmail(kind, { firstName: to.firstName, until, siteUrl: SITE_URL });
  return (await sendEmailWithId({ to: to.email, toName: to.firstName ?? undefined, subject, html, text, tags: [tag] })) !== null;
}

export async function firstNameOf(userId: string): Promise<string | null> {
  const { data } = await supabaseAdmin.from('profiles').select('first_name').eq('id', userId).maybeSingle();
  return (data?.first_name as string | null) ?? null;
}

/** Takes an erased family's email off every Brevo list. Retried daily until Brevo confirms. */
export async function removeFromBrevo(email: string): Promise<boolean> {
  const key = process.env.BREVO_API_KEY;
  if (!key) return false;
  try {
    const res = await fetch(`https://api.brevo.com/v3/contacts/${encodeURIComponent(email)}`, { method: 'DELETE', headers: { 'api-key': key, accept: 'application/json' } });
    if (!res.ok && res.status !== 404) {
      console.error('[account] Brevo contact removal failed:', res.status);
      return false;
    }
  } catch (e) {
    console.error('[account] Brevo contact removal failed:', e);
    return false;
  }
  await supabaseAdmin.from('brevo_removals').delete().eq('email', email);
  return true;
}

/**
 * Erases a family for good. `dueOnly`: only if they closed 30+ days ago
 * (checked again in the database, so someone who just came back is safe).
 * A step that fails leaves the closure row, and the daily job finishes it.
 */
export async function eraseAccount(userId: string, email: string, dueOnly: boolean): Promise<'erased' | 'not-due'> {
  const firstName = await firstNameOf(userId);
  await stopBilling(userId, true);
  const { data, error } = await supabaseAdmin.rpc('erase_family_data', { p_user: userId, p_email: email, p_due_only: dueOnly });
  if (error) throw new Error(`erase_family_data: ${error.message}`);
  if (data === 'missing') return 'not-due';
  if (data === 'login') {
    const { error: delErr } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (delErr) throw new Error(`deleteUser: ${delErr.message}`);
    await removeFromBrevo(email.toLowerCase());
  }
  await sendAccountEmail('erased', { email, firstName });
  return 'erased';
}

// ── Testers who canceled Plus themselves: 30 days to turn it back on ─────────

const DAYS_30 = 30 * 86_400_000;

/** Until when a tester can turn Plus back on, or null. */
export async function testerPlusUntil(userId: string): Promise<string | null> {
  const { data } = await supabaseAdmin.from('family_billing').select('plus_tester, stripe_status, tester_canceled_at').eq('user_id', userId).maybeSingle();
  const at = data?.tester_canceled_at as string | null | undefined;
  if (!at || hasPlus(data)) return null;
  const until = new Date(at).getTime() + DAYS_30;
  return until > Date.now() ? new Date(until).toISOString() : null;
}
