import { hasPlus, isPlusPlanKey, periodEndIso, invoiceSubscriptionId, idOf, PLUS_PRICE_LOOKUPS } from '@/lib/billing';
import { readFileSync } from 'node:fs';

let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };

ok(!hasPlus(null) && !hasPlus(undefined) && !hasPlus({}), 'no billing row → Free');
ok(hasPlus({ plus_tester: true }), 'tester → Plus without paying');
ok(hasPlus({ stripe_status: 'active' }) && hasPlus({ stripe_status: 'trialing' }), 'active/trialing → Plus');
ok(hasPlus({ stripe_status: 'past_due' }), 'past_due keeps Plus while Stripe retries');
ok(!hasPlus({ stripe_status: 'canceled' }) && !hasPlus({ stripe_status: 'unpaid' }) && !hasPlus({ stripe_status: 'incomplete' }), 'ended or unpaid → Free');
ok(hasPlus({ plus_tester: true, stripe_status: 'canceled' }), 'tester flag wins over a canceled test subscription');

ok(isPlusPlanKey('yearly') && isPlusPlanKey('founding') && isPlusPlanKey('monthly'), 'three plans');
ok(!isPlusPlanKey('toString') && !isPlusPlanKey('pro') && !isPlusPlanKey(3), 'unknown plans refused');
ok(PLUS_PRICE_LOOKUPS.founding === 'plus_founding_yearly', 'founding lookup key matches Stripe');

ok(periodEndIso({ current_period_end: 1800000000 }) === new Date(1800000000 * 1000).toISOString(), 'period end (old API shape)');
ok(periodEndIso({ items: { data: [{ current_period_end: 1800000000 }] } }) !== null, 'period end (new API shape)');
ok(periodEndIso({}) === null, 'no period end → null');
ok(invoiceSubscriptionId({ subscription: 'sub_1' }) === 'sub_1', 'invoice sub id (old shape)');
ok(invoiceSubscriptionId({ parent: { subscription_details: { subscription: 'sub_2' } } }) === 'sub_2', 'invoice sub id (new shape)');
ok(invoiceSubscriptionId({}) === null, 'one-off invoice → none');
ok(idOf('cus_1') === 'cus_1' && idOf({ id: 'cus_2' }) === 'cus_2' && idOf(null) === null, 'idOf');

// Safety checks on the source.
const root = process.env.LS_ROOT;
const mw = readFileSync(`${root}/middleware.ts`, 'utf8');
ok(mw.includes("'/api/stripe/webhook'"), 'webhook skips the site password gate');
for (const f of ['app/api/stripe/checkout/route.ts', 'app/api/stripe/portal/route.ts']) {
  ok(readFileSync(`${root}/${f}`, 'utf8').includes('requireAdmin()'), `${f} is admin-only while testing`);
}
const wh = readFileSync(`${root}/app/api/stripe/webhook/route.ts`, 'utf8');
ok(wh.includes('constructEvent(body, signature, secret)'), 'webhook checks Stripe signature');
const sk = readFileSync(`${root}/lib/stripe.ts`, 'utf8');
ok(sk.includes("STRIPE_LIVE_ENABLED !== 'true'"), 'live keys refused unless switched on');
const cust = readFileSync(`${root}/lib/stripe-customer.ts`, 'utf8');
ok(!/kids|child_name|interests/.test(cust.replace(/\/\/.*$/gm, '')), 'Stripe customer gets no children\'s details');
const sql = readFileSync(`${root}/supabase/billing.sql`, 'utf8');
ok(!/for (update|insert|delete)/.test(sql) && sql.includes('for select'), 'families can read, not write, billing');

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
