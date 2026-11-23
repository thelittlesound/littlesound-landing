// Plain billing rules, with no Stripe or database calls, so they can be tested.

// Plus prices in Stripe, found by lookup key (set up in the Stripe test account
// on 2026-11-22). Founding families keep $29 for as long as they stay subscribed.
export const PLUS_PRICE_LOOKUPS = {
  yearly: 'plus_yearly', // $49 a year
  founding: 'plus_founding_yearly', // $29 a year
  monthly: 'plus_monthly', // $5.99 a month
} as const;

export type PlusPlanKey = keyof typeof PLUS_PRICE_LOOKUPS;

export function isPlusPlanKey(x: unknown): x is PlusPlanKey {
  return typeof x === 'string' && Object.prototype.hasOwnProperty.call(PLUS_PRICE_LOOKUPS, x);
}

// Stripe subscription statuses that keep Plus on. past_due keeps it on while
// Stripe retries a failed card, so a family isn't cut off by one bad charge.
const PLUS_STATUSES = new Set(['active', 'trialing', 'past_due']);

export type BillingRow = { plus_tester?: boolean | null; stripe_status?: string | null } | null | undefined;

// Plus is on for December testers (set by us) or for a paying subscription.
export function hasPlus(row: BillingRow): boolean {
  if (!row) return false;
  if (row.plus_tester) return true;
  return !!row.stripe_status && PLUS_STATUSES.has(row.stripe_status);
}

// Newer Stripe API versions moved the period end onto the subscription item.
export function periodEndIso(sub: any): string | null {
  const s = sub?.current_period_end ?? sub?.items?.data?.[0]?.current_period_end;
  return typeof s === 'number' ? new Date(s * 1000).toISOString() : null;
}

// The subscription id on an invoice moved between API versions too.
export function invoiceSubscriptionId(invoice: any): string | null {
  const s = invoice?.subscription ?? invoice?.parent?.subscription_details?.subscription;
  if (!s) return null;
  return typeof s === 'string' ? s : s.id ?? null;
}

export function idOf(x: any): string | null {
  if (!x) return null;
  return typeof x === 'string' ? x : x.id ?? null;
}
