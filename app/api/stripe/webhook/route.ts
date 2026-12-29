import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getStripe } from '@/lib/stripe';
import { idOf, invoiceSubscriptionId, periodEndIso } from '@/lib/billing';

export const dynamic = 'force-dynamic';

// Stripe tells us here when a membership starts, renews, fails or ends.
// The site password gate skips this path (middleware.ts); the Stripe
// signature check below is what keeps it safe.
//
// Every event re-reads the subscription from Stripe, so events arriving twice
// or out of order still leave family_billing correct.
export async function POST(request: NextRequest) {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) return NextResponse.json({ error: 'Not configured.' }, { status: 503 });

  const body = await request.text();
  const signature = request.headers.get('stripe-signature');
  if (!signature) return NextResponse.json({ error: 'Missing signature.' }, { status: 400 });

  let event: any;
  try {
    event = stripe.webhooks.constructEvent(body, signature, secret);
  } catch (e: any) {
    console.error('stripe webhook signature failed:', e?.message ?? e);
    return NextResponse.json({ error: 'Bad signature.' }, { status: 400 });
  }

  try {
    const obj = event.data?.object;
    let subscriptionId: string | null = null;
    switch (event.type) {
      case 'checkout.session.completed':
        if (obj?.mode === 'subscription') subscriptionId = idOf(obj.subscription);
        break;
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted':
        subscriptionId = idOf(obj);
        break;
      case 'invoice.paid':
      case 'invoice.payment_failed':
        subscriptionId = invoiceSubscriptionId(obj);
        break;
    }
    if (subscriptionId) {
      const sub = await stripe.subscriptions.retrieve(subscriptionId);
      await saveSubscription(sub);
    }
    return NextResponse.json({ received: true });
  } catch (e: any) {
    console.error('stripe webhook error:', event?.type, e?.message ?? e);
    // A 500 makes Stripe retry the event later.
    return NextResponse.json({ error: 'Could not process event.' }, { status: 500 });
  }
}

async function saveSubscription(sub: any) {
  const customerId = idOf(sub.customer);
  let userId: string | null = sub.metadata?.supabase_user_id ?? null;
  if (!userId && customerId) {
    const { data } = await supabaseAdmin
      .from('family_billing')
      .select('user_id')
      .eq('stripe_customer_id', customerId)
      .maybeSingle();
    userId = data?.user_id ?? null;
  }
  // Erasing an account ends its subscription, and Stripe tells us after the
  // family is gone: nothing left to update, so don't make Stripe retry.
  if (!userId && sub.status === 'canceled') return;
  if (!userId) throw new Error(`no family for subscription ${sub.id}`);

  const { error } = await supabaseAdmin.from('family_billing').upsert(
    {
      user_id: userId,
      stripe_customer_id: customerId,
      stripe_subscription_id: sub.id,
      stripe_status: sub.status,
      stripe_price_lookup: sub.items?.data?.[0]?.price?.lookup_key ?? null,
      current_period_end: periodEndIso(sub),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );
  if (error?.code === '23503' && sub.status === 'canceled') return; // erased account
  if (error) throw new Error(`family_billing save failed: ${error.message}`);
}
