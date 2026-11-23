import Stripe from 'stripe';

// Payments are built and tested in Stripe test mode and stay switched off for
// families until a lawyer has reviewed the terms (Evan, 2026-11-22).
// Keys live only in Vercel env vars (STRIPE_SECRET_KEY,
// NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY, STRIPE_WEBHOOK_SECRET).
//
// Safety: a live key is refused unless STRIPE_LIVE_ENABLED is 'true', so a
// pasted live key can't start charging real cards by accident.
export function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  const isTestKey = key.startsWith('sk_test_') || key.startsWith('rk_test_');
  if (!isTestKey && process.env.STRIPE_LIVE_ENABLED !== 'true') return null;
  return new Stripe(key);
}

// Stripe Tax needs our head-office address and a Washington registration set
// up in the Stripe dashboard first; until then checkout runs without tax.
export function automaticTaxEnabled(): boolean {
  return process.env.STRIPE_AUTOMATIC_TAX === 'true';
}
