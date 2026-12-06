'use client';

// "Your plan" on the family dashboard (approved mockup 2026-11-22, canvas
// https://claude.ai/artifact/JC4SS4Xw37LyeA2N2DFz5c, artboard 1).
// Shown only to Plus families and, until launch, admins (lib/billing-server.ts).

import { useState } from 'react';
import { LineIcon } from '@/app/components/LineIcon';

export interface PlanSummary {
  plus: boolean;
  tester: boolean;
  /** plus_yearly | plus_founding_yearly | plus_monthly (paying only). */
  lookup: string | null;
  renews: string | null;
  /** Just joined: through Stripe Checkout, or with a promo code. */
  welcome: 'checkout' | 'code' | null;
  signups: { soon: number; next: { title: string; when: string; kids: string } | null } | null;
  budget: { season: string; kids: { name: string; total: string; color: string; ink: string }[]; notCounted: number } | null;
}

const PRICE_LINE: Record<string, string> = {
  plus_founding_yearly: '$29 a year, locked in for as long as you stay.',
  plus_yearly: '$49 a year.',
  plus_monthly: '$5.99 a month.',
};

function renewText(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return ` Renews ${d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/Los_Angeles' })}.`;
}

export default function PlanPanel({ plan }: { plan: PlanSummary }) {
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');

  async function managePlan() {
    setOpening(true);
    setError('');
    try {
      const res = await fetch('/api/stripe/portal', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.url) {
        window.location.href = data.url;
        return;
      }
      setError(data.error || 'Could not open your plan settings. Please try again.');
    } catch {
      setError('Could not open your plan settings. Please try again.');
    }
    setOpening(false);
  }

  const free = !plan.plus;
  const plusTag = <span className="text-[11px] font-semibold tracking-[0.1em] text-gold-deep">PLUS</span>;

  return (
    <section aria-label="Your plan" className="grid grid-cols-1 lg:grid-cols-3 gap-3 mb-7">
      {/* Plan card */}
      <div className="bg-teal-800 rounded-[28px] p-6 text-white flex flex-col gap-3.5 shadow-[0_12px_32px_rgba(10,74,90,0.14)]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12px] font-semibold tracking-[0.15em] text-gold">YOUR PLAN</span>
          {plan.tester && <span className="text-[12px] font-semibold px-3 py-1 rounded-pill bg-success-light text-success-dark">Tester · free</span>}
          {plan.plus && !plan.tester && plan.lookup === 'plus_founding_yearly' && (
            <span className="text-[12px] font-semibold px-3 py-1 rounded-pill bg-warning-light text-gold-deep">Founding member</span>
          )}
        </div>
        {free ? (
          <>
            <p className="font-display font-light text-[48px] leading-none">Free</p>
            <p className="text-[15px] leading-relaxed">Search, picks, saving and Family Rhythm are yours, free. Plus keeps watch so you never miss a signup.</p>
            <a
              href="/families/plus"
              className="self-start mt-1 min-h-[44px] inline-flex items-center gap-2 rounded-pill bg-white text-teal-800 text-[15px] font-semibold px-5 hover:bg-cream-300 transition-colors"
            >
              See what Plus adds
              <LineIcon name="go" size={18} color="#0D5C6E" />
            </a>
          </>
        ) : (
          <>
            <p className="font-display font-light text-[48px] leading-none flex items-center gap-2.5">
              Plus <LineIcon name="sparkle" size={28} color="#C4A882" />
            </p>
            {plan.welcome && (
              <p className="text-[14px] font-semibold text-gold">
                {plan.welcome === 'code' ? 'Your code worked. Welcome to Plus.' : 'Welcome to Plus. Thanks for joining.'}
              </p>
            )}
            {plan.tester ? (
              <p className="text-[15px] leading-relaxed">Thanks for testing Little Sound. Plus is on for your family, with nothing to pay.</p>
            ) : (
              <>
                <p className="text-[15px] leading-relaxed">
                  {PRICE_LINE[plan.lookup ?? ''] ?? 'Your Plus membership is active.'}
                  {renewText(plan.renews)}
                </p>
                <button
                  type="button"
                  onClick={managePlan}
                  disabled={opening}
                  className="self-start min-h-[44px] rounded-pill border border-white/50 px-4 text-[14px] font-medium text-white hover:bg-white/10 transition-colors disabled:opacity-60"
                >
                  {opening ? 'Opening…' : 'Manage plan'}
                </button>
                {error && <p className="text-[13px] text-white" role="alert">{error}</p>}
              </>
            )}
          </>
        )}
      </div>

      {/* Signups opening */}
      <a
        href={free ? '/families/plus' : '/families/signups'}
        className="bg-white border border-cream-700 rounded-[20px] p-5 flex gap-3.5 items-start text-text-dark shadow-[0_2px_16px_rgba(10,74,90,0.09)] hover:shadow-[0_4px_20px_rgba(10,74,90,0.14)] transition-shadow"
      >
        <span className="w-12 h-12 rounded-pill border border-cream-700 bg-cream-300 flex items-center justify-center shrink-0">
          <LineIcon name="fresh" size={24} color="#A8865A" />
        </span>
        <span className="flex flex-col gap-1 flex-1 min-w-0">
          <span className="flex justify-between items-center gap-2">
            <span className="font-semibold text-[16px]">Signups opening</span>
            {free && plusTag}
          </span>
          {free || !plan.signups ? (
            <span className="text-[14px] leading-snug text-text-mid">A heads-up before registration opens for any program that fits your kids, saved or not.</span>
          ) : plan.signups.soon > 0 ? (
            <>
              <span className="font-display text-[30px] leading-tight text-teal-800">
                {plan.signups.soon} in the next month
              </span>
              {plan.signups.next && (
                <span className="text-[14px] leading-snug text-text-mid">
                  Next: {plan.signups.next.title} opens {plan.signups.next.when}. For {plan.signups.next.kids}.
                </span>
              )}
            </>
          ) : (
            <span className="text-[14px] leading-snug text-text-mid">
              No signups opening in the next month for your kids yet. We&apos;ll show them here as providers post dates.
            </span>
          )}
        </span>
      </a>

      {/* Season budget */}
      <a
        href={free ? '/families/plus' : '/families/budget'}
        className="bg-white border border-cream-700 rounded-[20px] p-5 flex gap-3.5 items-start text-text-dark shadow-[0_2px_16px_rgba(10,74,90,0.09)] hover:shadow-[0_4px_20px_rgba(10,74,90,0.14)] transition-shadow"
      >
        <span className="w-12 h-12 rounded-pill border border-cream-700 bg-cream-300 flex items-center justify-center shrink-0">
          <LineIcon name="chart" size={24} color="#A8865A" />
        </span>
        <span className="flex flex-col gap-1.5 flex-1 min-w-0">
          <span className="flex justify-between items-center gap-2">
            <span className="font-semibold text-[16px]">Season budget</span>
            {free && plusTag}
          </span>
          {free || !plan.budget ? (
            <span className="text-[14px] leading-snug text-text-mid">What each child&apos;s season adds up to, from the costs providers list.</span>
          ) : plan.budget.kids.length ? (
            <>
              <span className="flex flex-wrap gap-x-5 gap-y-1">
                {plan.budget.kids.map((k) => (
                  <span key={k.name} className="flex flex-col">
                    <span className="text-[12px] text-text-mid">{k.name} · {plan.budget!.season}</span>
                    <span className="font-display text-[28px] leading-tight" style={{ color: k.ink }}>{k.total}</span>
                  </span>
                ))}
              </span>
              <span className="text-[13px] leading-snug text-text-mid">
                From listed costs.
                {plan.budget.notCounted > 0 &&
                  ` ${plan.budget.notCounted} ${plan.budget.notCounted === 1 ? 'activity isn’t' : 'activities aren’t'} counted yet.`}
              </span>
            </>
          ) : (
            <span className="text-[14px] leading-snug text-text-mid">Save activities for each child to see what their season adds up to.</span>
          )}
        </span>
      </a>
    </section>
  );
}
