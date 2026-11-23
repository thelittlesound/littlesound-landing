// Provider payouts through Stripe Connect (approved mockup 2026-11-22, canvas
// https://claude.ai/artifact/JC4SS4Xw37LyeA2N2DFz5c, artboard 5). Pure and
// client-safe: plans, the example a provider sees, and what a Stripe
// connected account's state means for them.
//
// Tiers (doc https://claude.ai/artifact/BsDboC6iq7tZsRCDi51Cu7): Listed stays
// free; Partner 10% per registration, no monthly fee; Pro 5% + $49 a month.
// Little Sound covers card fees for now. Nothing is charged until families
// can register through Little Sound.

export type PayoutPlan = 'partner' | 'pro';

export const PAYOUT_PLANS: Record<PayoutPlan, { name: string; rate: number; monthlyCents: number; price: string; blurb: string }> = {
  partner: { name: 'Partner', rate: 0.1, monthlyCents: 0, price: '10% per registration', blurb: 'No monthly fee. We earn only when we fill a spot.' },
  pro: { name: 'Pro', rate: 0.05, monthlyCents: 4900, price: '5% + $49 a month', blurb: 'For busier programs: a lower rate and more tools as they arrive.' },
};

export function isPayoutPlan(x: unknown): x is PayoutPlan {
  return x === 'partner' || x === 'pro';
}

/** What a provider keeps from one registration (we cover card fees). */
export function keepsCents(priceCents: number, plan: PayoutPlan): number {
  return Math.round(priceCents * (1 - PAYOUT_PLANS[plan].rate));
}

/** Monthly registrations through us where Pro starts costing less than Partner. */
export function proBreakEvenCents(): number {
  const p = PAYOUT_PLANS;
  return Math.round(p.pro.monthlyCents / (p.partner.rate - p.pro.rate));
}

export type PayoutStage = 'none' | 'started' | 'action' | 'review' | 'ready';

export interface PayoutStatus {
  stage: PayoutStage;
  detailsSubmitted: boolean;
  payoutsEnabled: boolean;
  transfers: string | null;
  bankLast4: string | null;
  /** How many items Stripe still needs now. */
  due: number;
}

/** A Stripe (v1) connected account → where the provider stands. */
export function statusFromAccount(acct: any): PayoutStatus {
  if (!acct) return { stage: 'none', detailsSubmitted: false, payoutsEnabled: false, transfers: null, bankLast4: null, due: 0 };
  const detailsSubmitted = !!acct.details_submitted;
  const payoutsEnabled = !!acct.payouts_enabled;
  const transfers = typeof acct.capabilities?.transfers === 'string' ? acct.capabilities.transfers : null;
  const req = acct.requirements ?? {};
  const due = new Set([...(req.currently_due ?? []), ...(req.past_due ?? [])]).size;
  const bank = (acct.external_accounts?.data ?? []).find((b: any) => b?.default_for_currency) ?? acct.external_accounts?.data?.[0];
  const bankLast4 = typeof bank?.last4 === 'string' ? bank.last4 : null;
  let stage: PayoutStage;
  if (!detailsSubmitted) stage = 'started';
  else if (transfers === 'active' && payoutsEnabled) stage = 'ready';
  else if (due > 0 || req.disabled_reason === 'requirements.past_due') stage = 'action';
  else stage = 'review';
  return { stage, detailsSubmitted, payoutsEnabled, transfers, bankLast4, due };
}

/** Which of the three steps to open on: plan → payout details → ready. */
export function startStep(plan: PayoutPlan | null, stage: PayoutStage): 1 | 2 | 3 {
  if (!plan) return 1;
  if (stage === 'ready' || stage === 'review') return 3;
  return 2;
}
