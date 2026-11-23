import type Stripe from 'stripe';
import { supabaseAdmin } from './supabase';

// One Stripe customer per family account. Stripe gets only the parent's email
// and our account id: never children's names, ages or interests.
export async function getOrCreateCustomer(stripe: Stripe, userId: string, email: string | null): Promise<string> {
  const { data: row } = await supabaseAdmin
    .from('family_billing')
    .select('stripe_customer_id')
    .eq('user_id', userId)
    .maybeSingle();
  if (row?.stripe_customer_id) return row.stripe_customer_id;

  const customer = await stripe.customers.create({
    email: email ?? undefined,
    metadata: { supabase_user_id: userId },
  });
  const { error } = await supabaseAdmin
    .from('family_billing')
    .upsert({ user_id: userId, stripe_customer_id: customer.id, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (error) throw new Error(`family_billing save failed: ${error.message}`);
  return customer.id;
}

export async function customerIdFor(userId: string): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from('family_billing')
    .select('stripe_customer_id')
    .eq('user_id', userId)
    .maybeSingle();
  return data?.stripe_customer_id ?? null;
}
