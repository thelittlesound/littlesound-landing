// Server-only: the one Stripe API v2 call we need, made directly.
// Stripe no longer lets new Connect platforms create accounts with Accounts v1
// (found 2026-11-22: "Create connected accounts with POST /v2/core/accounts"),
// and our stripe-node 17 has no v2 accounts methods. Account Sessions, account
// retrieval and Express login links stay on the v1 SDK, which works with v2
// accounts. API v2 requests must name an API version; Accounts v2 is GA for
// Connect platforms. STRIPE_V2_VERSION can override the version below.

import { getStripe } from './stripe';

const V2_VERSION = process.env.STRIPE_V2_VERSION || '2026-04-22.dahlia';

export class StripeV2Error extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/**
 * A marketplace recipient: Little Sound pays Stripe's fees and covers losses,
 * the provider gets the Express dashboard, and money reaches them as transfers
 * from our balance (decided 2026-11-22).
 */
export async function createRecipientAccount(opts: {
  email: string | null;
  businessName: string | null;
  website: string | null;
  providerId: string;
}): Promise<string> {
  // Same safety as lib/stripe.ts: refuses a live key unless live is enabled.
  if (!getStripe()) throw new StripeV2Error('Payments are not available yet.', 503);
  const key = process.env.STRIPE_SECRET_KEY as string;
  const body: Record<string, unknown> = {
    dashboard: 'express',
    identity: { country: 'us' },
    defaults: {
      currency: 'usd',
      responsibilities: { fees_collector: 'application', losses_collector: 'application' },
      profile: {
        product_description: "Children's activities, classes and camps listed on Little Sound",
        ...(opts.businessName ? { doing_business_as: opts.businessName } : {}),
        ...(opts.website ? { business_url: opts.website } : {}),
      },
    },
    configuration: { recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } } },
    metadata: { little_sound_provider_id: opts.providerId },
    ...(opts.email ? { contact_email: opts.email } : {}),
    ...(opts.businessName ? { display_name: opts.businessName } : {}),
  };
  const res = await fetch('https://api.stripe.com/v2/core/accounts', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      'Stripe-Version': V2_VERSION,
      'Idempotency-Key': `ls-connect-v2-${opts.providerId}`,
    },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || typeof data?.id !== 'string') {
    throw new StripeV2Error(data?.error?.message || `Stripe returned ${res.status}`, res.status);
  }
  return data.id;
}
