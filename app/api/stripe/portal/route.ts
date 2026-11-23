import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { getStripe } from '@/lib/stripe';
import { customerIdFor } from '@/lib/stripe-customer';

export const dynamic = 'force-dynamic';

// Opens Stripe's customer portal (cancel, change card, receipts).
// Admin-only while payments are in testing, like checkout.
export async function POST(request: NextRequest) {
  const stripe = getStripe();
  if (!stripe) return NextResponse.json({ error: 'Payments are not available yet.' }, { status: 503 });

  const user = await requireAdmin();
  if (!user) return NextResponse.json({ error: 'Not available.' }, { status: 403 });

  const customer = await customerIdFor(user.id);
  if (!customer) return NextResponse.json({ error: 'No membership on this account yet.' }, { status: 404 });

  try {
    const session = await stripe.billingPortal.sessions.create({
      customer,
      return_url: `${request.nextUrl.origin}/families/dashboard`,
    });
    return NextResponse.json({ url: session.url });
  } catch (e: any) {
    console.error('stripe portal error:', e?.message ?? e);
    return NextResponse.json({ error: 'Could not open membership settings. Please try again.' }, { status: 500 });
  }
}
