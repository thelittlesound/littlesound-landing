// Server-only: provider payouts (Stripe Connect), read and written with the
// service-role key. See lib/payouts.ts for the rules.

import type Stripe from 'stripe';
import { supabaseAdmin } from './supabase';
import { statusFromAccount, type PayoutPlan, type PayoutStatus } from './payouts';

export interface PayoutRow {
  provider_id: string;
  plan: PayoutPlan | null;
  stripe_account_id: string | null;
  details_submitted: boolean;
  payouts_enabled: boolean;
  transfers_status: string | null;
  bank_last4: string | null;
  requirements_due: number;
}

/**
 * Payouts stay off for providers until launch (Evan decides): admins can use
 * them to test; PROVIDER_PAYOUTS_ENABLED=true opens them to every provider.
 */
export async function payoutsOpenFor(userId: string): Promise<boolean> {
  if (process.env.PROVIDER_PAYOUTS_ENABLED === 'true') return true;
  const { data } = await supabaseAdmin.from('admin_users').select('id').eq('id', userId).maybeSingle();
  return !!data;
}

export async function getPayoutRow(userId: string): Promise<PayoutRow | null> {
  const { data, error } = await supabaseAdmin
    .from('provider_payouts')
    .select('provider_id, plan, stripe_account_id, details_submitted, payouts_enabled, transfers_status, bank_last4, requirements_due')
    .eq('provider_id', userId)
    .maybeSingle();
  if (error) console.error('provider_payouts read error:', error);
  return (data as PayoutRow) ?? null;
}

export function rowStatus(row: PayoutRow | null): PayoutStatus {
  if (!row?.stripe_account_id) return statusFromAccount(null);
  return statusFromAccount({
    details_submitted: row.details_submitted,
    payouts_enabled: row.payouts_enabled,
    capabilities: { transfers: row.transfers_status ?? undefined },
    requirements: { currently_due: Array.from({ length: row.requirements_due }, (_, i) => String(i)) },
    external_accounts: { data: row.bank_last4 ? [{ last4: row.bank_last4 }] : [] },
  });
}

/** Re-read the connected account from Stripe and save what changed. */
export async function refreshFromStripe(stripe: Stripe, userId: string, accountId: string): Promise<PayoutStatus> {
  const acct = await stripe.accounts.retrieve(accountId);
  const s = statusFromAccount(acct);
  const { error } = await supabaseAdmin
    .from('provider_payouts')
    .update({
      details_submitted: s.detailsSubmitted,
      payouts_enabled: s.payoutsEnabled,
      transfers_status: s.transfers,
      bank_last4: s.bankLast4,
      requirements_due: s.due,
      updated_at: new Date().toISOString(),
    })
    .eq('provider_id', userId);
  if (error) console.error('provider_payouts update error:', error);
  return s;
}
