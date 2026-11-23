import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { getStripe, automaticTaxEnabled } from '@/lib/stripe';
import { getOrCreateCustomer } from '@/lib/stripe-customer';
import { PLUS_PRICE_LOOKUPS, isPlusPlanKey } from '@/lib/billing';

export const dynamic = 'force-dynamic';

// Starts a Stripe-hosted Checkout for Little Sound Plus.
// While payments are in testing, only admins can use it: December testers get
// Plus unlocked by us (family_billing.plus_tester) and never see a checkout.
export async function POST(request: NextRequest) {
  const stripe = getStripe();
  if (!stripe) return NextResponse.json({ error: 'Payments are not available yet.' }, { status: 503 });

  const user = await requireAdmin();
  if (!user) return NextResponse.json({ error: 'Not available.' }, { status: 403 });

  const body = await request.json().catch(() => null);
  const plan = body?.plan ?? 'yearly';
  if (!isPlusPlanKey(plan)) return NextResponse.json({ error: 'Unknown plan.' }, { status: 400 });

  try {
    const prices = await stripe.prices.list({ lookup_keys: [PLUS_PRICE_LOOKUPS[plan]], active: true, limit: 1 });
    const price = prices.data[0];
    if (!price) return NextResponse.json({ error: 'That plan is not set up in Stripe.' }, { status: 500 });

    const customer = await getOrCreateCustomer(stripe, user.id, user.email ?? null);
    const origin = request.nextUrl.origin;
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer,
      client_reference_id: user.id,
      line_items: [{ price: price.id, quantity: 1 }],
      subscription_data: { metadata: { supabase_user_id: user.id } },
      ...(automaticTaxEnabled() ? { automatic_tax: { enabled: true }, customer_update: { address: 'auto' as const } } : {}),
      success_url: `${origin}/families/dashboard?plus=welcome`,
      cancel_url: `${origin}/families/dashboard?plus=cancelled`,
    });
    return NextResponse.json({ url: session.url });
  } catch (e: any) {
    console.error('stripe checkout error:', e?.message ?? e);
    return NextResponse.json({ error: 'Could not start checkout. Please try again.' }, { status: 500 });
  }
}
