import { NextRequest, NextResponse } from 'next/server';
import { requireProvider } from '@/lib/provider-auth';
import { supabaseAdmin } from '@/lib/supabase';
import { getStripe } from '@/lib/stripe';
import { isPayoutPlan } from '@/lib/payouts';
import { getPayoutRow, payoutsOpenFor, refreshFromStripe, rowStatus } from '@/lib/payouts-server';

export const dynamic = 'force-dynamic';

// Provider payout setup (Stripe Connect). Admin-only until launch
// (lib/payouts-server.ts payoutsOpenFor). Actions:
//   { action: 'plan', plan: 'partner' | 'pro' }  save the plan they chose
//   { action: 'session' }  create their connected account if needed and an
//                          Account Session for Stripe's embedded onboarding
//   { action: 'refresh' }  re-read the account from Stripe (after onboarding)
//   { action: 'dashboard' } a one-time link to their Stripe Express dashboard
//
// The connected account (Accounts v1 with controller settings, which our
// stripe-node 17 supports): Little Sound pays Stripe's fees and is responsible
// for losses (marketplace with destination charges, decided 2026-11-22),
// Stripe collects the verification details, Express dashboard for payouts,
// transfers capability only (money reaches them as transfers from us).
export async function POST(request: NextRequest) {
  const user = await requireProvider();
  if (!user) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 });
  if (!(await payoutsOpenFor(user.id))) return NextResponse.json({ error: 'Not available yet.' }, { status: 403 });
  const stripe = getStripe();
  if (!stripe) return NextResponse.json({ error: 'Payments are not available yet.' }, { status: 503 });

  const body = await request.json().catch(() => ({}));
  const action = body?.action;
  const row = await getPayoutRow(user.id);

  if (action === 'plan') {
    if (!isPayoutPlan(body.plan)) return NextResponse.json({ error: 'Choose Partner or Pro.' }, { status: 400 });
    const { error } = await supabaseAdmin
      .from('provider_payouts')
      .upsert({ provider_id: user.id, plan: body.plan, updated_at: new Date().toISOString() }, { onConflict: 'provider_id' });
    if (error) {
      console.error('provider_payouts plan error:', error);
      return NextResponse.json({ error: 'Could not save your plan. Please try again.' }, { status: 500 });
    }
    return NextResponse.json({ success: true });
  }

  if (action === 'session') {
    if (!row?.plan) return NextResponse.json({ error: 'Choose a plan first.' }, { status: 400 });
    try {
      let accountId = row.stripe_account_id;
      if (!accountId) {
        const { data: prof } = await supabaseAdmin
          .from('provider_profiles')
          .select('business_name, website, email')
          .eq('id', user.id)
          .maybeSingle();
        const website = typeof prof?.website === 'string' && /^https?:\/\//.test(prof.website) ? prof.website : undefined;
        const account = await stripe.accounts.create(
          {
            country: 'US',
            email: prof?.email || user.email || undefined,
            business_profile: {
              name: prof?.business_name || undefined,
              url: website,
              product_description: "Children's activities, classes and camps listed on Little Sound",
            },
            controller: {
              fees: { payer: 'application' },
              losses: { payments: 'application' },
              requirement_collection: 'stripe',
              stripe_dashboard: { type: 'express' },
            },
            capabilities: { transfers: { requested: true } },
            metadata: { little_sound_provider_id: user.id },
          },
          { idempotencyKey: `ls-connect-${user.id}` }
        );
        accountId = account.id;
        const { error } = await supabaseAdmin
          .from('provider_payouts')
          .update({ stripe_account_id: accountId, updated_at: new Date().toISOString() })
          .eq('provider_id', user.id);
        if (error) console.error('provider_payouts account save error:', error);
      }
      const session = await stripe.accountSessions.create({
        account: accountId,
        components: { account_onboarding: { enabled: true, features: { external_account_collection: true } } },
      });
      return NextResponse.json({ clientSecret: session.client_secret });
    } catch (e: any) {
      console.error('stripe connect session error:', e?.message ?? e);
      // detail: Stripe's own message, while only admins can reach this (testing).
      return NextResponse.json({ error: 'Could not open the secure form. Please try again.', detail: e?.message ?? null }, { status: 500 });
    }
  }

  if (action === 'refresh') {
    if (!row?.stripe_account_id) return NextResponse.json({ status: rowStatus(row) });
    try {
      return NextResponse.json({ status: await refreshFromStripe(stripe, user.id, row.stripe_account_id) });
    } catch (e: any) {
      console.error('stripe connect refresh error:', e?.message ?? e);
      return NextResponse.json({ status: rowStatus(row) });
    }
  }

  if (action === 'dashboard') {
    if (!row?.stripe_account_id || !row.details_submitted) return NextResponse.json({ error: 'Finish your payout details first.' }, { status: 400 });
    try {
      const link = await stripe.accounts.createLoginLink(row.stripe_account_id);
      return NextResponse.json({ url: link.url });
    } catch (e: any) {
      console.error('stripe login link error:', e?.message ?? e);
      return NextResponse.json({ error: 'Could not open your payout dashboard. Please try again.' }, { status: 500 });
    }
  }

  return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
}
