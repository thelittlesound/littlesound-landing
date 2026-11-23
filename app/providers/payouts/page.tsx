import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { supabaseAdmin } from '@/lib/supabase';
import { getStripe } from '@/lib/stripe';
import { getPayoutRow, payoutsOpenFor, refreshFromStripe, rowStatus } from '@/lib/payouts-server';
import PayoutsClient from './PayoutsClient';

export const dynamic = 'force-dynamic';

// Provider payout setup (approved mockup, artboard 5). Admin-only until launch.
export default async function PayoutsPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/providers/login');
  if (!(await payoutsOpenFor(user.id))) redirect('/providers/dashboard');

  const [row, { data: prof }] = await Promise.all([
    getPayoutRow(user.id),
    supabaseAdmin.from('provider_profiles').select('business_name').eq('id', user.id).maybeSingle(),
  ]);
  let status = rowStatus(row);
  const stripe = getStripe();
  if (stripe && row?.stripe_account_id) {
    try {
      status = await refreshFromStripe(stripe, user.id, row.stripe_account_id);
    } catch (e: any) {
      console.error('payouts page refresh error:', e?.message ?? e);
    }
  }
  return (
    <PayoutsClient
      businessName={prof?.business_name ?? ''}
      plan={row?.plan ?? null}
      status={status}
      publishableKey={process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? ''}
    />
  );
}
