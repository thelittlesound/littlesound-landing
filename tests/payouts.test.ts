import { PAYOUT_PLANS, isPayoutPlan, keepsCents, proBreakEvenCents, statusFromAccount, startStep } from '@/lib/payouts';
import { readFileSync } from 'node:fs';

let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };

ok(isPayoutPlan('partner') && isPayoutPlan('pro') && !isPayoutPlan('listed') && !isPayoutPlan('toString'), 'two paid plans');
ok(keepsCents(30000, 'partner') === 27000 && keepsCents(30000, 'pro') === 28500, '$300 → $270 / $285');
ok(proBreakEvenCents() === 98000, 'Pro pays off at $980 a month');
ok(PAYOUT_PLANS.pro.monthlyCents === 4900 && PAYOUT_PLANS.partner.monthlyCents === 0, 'monthly fees');

ok(statusFromAccount(null).stage === 'none', 'no account');
ok(statusFromAccount({ details_submitted: false, requirements: { currently_due: ['business_type'] } }).stage === 'started', 'not submitted → started');
const ready = statusFromAccount({
  details_submitted: true, payouts_enabled: true, capabilities: { transfers: 'active' }, requirements: { currently_due: [] },
  external_accounts: { data: [{ last4: '1111' }, { last4: '6789', default_for_currency: true }] },
});
ok(ready.stage === 'ready' && ready.bankLast4 === '6789', 'ready, default bank');
ok(statusFromAccount({ details_submitted: true, capabilities: { transfers: 'pending' }, requirements: { currently_due: [] } }).stage === 'review', 'submitted, pending → review');
ok(statusFromAccount({ details_submitted: true, capabilities: { transfers: 'inactive' }, requirements: { currently_due: ['individual.verification.document'], past_due: ['individual.verification.document'] } }).due === 1, 'due counted once');
ok(statusFromAccount({ details_submitted: true, capabilities: { transfers: 'inactive' }, requirements: { currently_due: ['x'] } }).stage === 'action', 'more info needed → action');

ok(startStep(null, 'none') === 1 && startStep(null, 'ready') === 1, 'no plan → step 1');
ok(startStep('partner', 'none') === 2 && startStep('partner', 'started') === 2 && startStep('pro', 'action') === 2, 'details to finish → step 2');
ok(startStep('partner', 'review') === 3 && startStep('pro', 'ready') === 3, 'done → step 3');

const sql = readFileSync(`${process.env.LS_ROOT}/supabase/payouts.sql`, 'utf8');
ok(!/for (update|insert|delete)/.test(sql) && sql.includes('for select'), 'providers can read, not write, payouts');
ok(!/routing|account_number|ssn|tax_id/i.test(sql), 'no bank or tax numbers stored');

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
