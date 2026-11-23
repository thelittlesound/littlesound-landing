'use client';

import { useState } from 'react';
import { LineIcon } from '@/app/components/LineIcon';

function names(list: string[]): string {
  if (!list.length) return 'your kids';
  if (list.length === 1) return list[0];
  return `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}

export default function PlusClient({ kidNames }: { kidNames: string[] }) {
  const [plan, setPlan] = useState<'founding' | 'monthly'>('founding');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function start() {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.url) {
        window.location.href = data.url;
        return;
      }
      setError(data.error || 'Could not start checkout. Please try again.');
    } catch {
      setError('Could not start checkout. Please try again.');
    }
    setBusy(false);
  }

  const option = (key: 'founding' | 'monthly') => {
    const on = plan === key;
    return `w-full text-left bg-white rounded-[20px] p-5 flex gap-3.5 items-start border-2 transition-colors ${on ? 'border-teal-700' : 'border-cream-700 hover:border-blue-grey-300'}`;
  };
  const dot = (key: 'founding' | 'monthly') => (
    <span className="w-[22px] h-[22px] rounded-pill border-2 border-teal-700 flex items-center justify-center shrink-0 mt-0.5">
      <span className={`w-2.5 h-2.5 rounded-pill ${plan === key ? 'bg-teal-700' : ''}`} />
    </span>
  );

  return (
    <main className="min-h-screen bg-cream-500 px-4 py-16 pt-28">
      <div className="max-w-[720px] mx-auto">
        <a href="/families/dashboard" className="inline-flex items-center gap-1.5 min-h-[44px] text-[14px] font-semibold text-teal-700 hover:text-teal-800 mb-3">
          <span className="inline-flex -scale-x-100"><LineIcon name="go" size={18} color="#A8865A" /></span>
          My dashboard
        </a>

        <div className="bg-teal-800 rounded-[28px] px-6 pt-7 pb-12 sm:px-10 sm:pt-10 text-white">
          <p className="text-[12px] font-semibold tracking-[0.15em] text-gold mb-3">LITTLE SOUND PLUS</p>
          <h1 className="font-display font-light text-[42px] sm:text-[56px] leading-[1.05] mb-3">Never miss a signup again.</h1>
          <p className="text-[16px] leading-relaxed max-w-[560px]">
            Plus watches every program that fits {names(kidNames)} and tells you before registration opens. It also adds up what each
            child&apos;s season costs.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-3 px-3 sm:px-6 -mt-6">
          <div className="bg-white rounded-[20px] p-5 shadow-[0_4px_12px_rgba(10,74,90,0.10)] flex gap-3.5">
            <span className="w-12 h-12 rounded-pill border border-cream-700 bg-cream-300 flex items-center justify-center shrink-0">
              <LineIcon name="fresh" size={24} color="#A8865A" />
            </span>
            <div>
              <h2 className="text-[17px] font-semibold text-text-dark mb-1">Signup-opening reminders</h2>
              <p className="text-[14px] leading-relaxed text-text-mid">For any program that fits your kids, not only the ones you saved. An email in the week before, and again the morning it opens.</p>
            </div>
          </div>
          <div className="bg-white rounded-[20px] p-5 shadow-[0_4px_12px_rgba(10,74,90,0.10)] flex gap-3.5">
            <span className="w-12 h-12 rounded-pill border border-cream-700 bg-cream-300 flex items-center justify-center shrink-0">
              <LineIcon name="chart" size={24} color="#A8865A" />
            </span>
            <div>
              <h2 className="text-[17px] font-semibold text-text-dark mb-1">Season budget for each child</h2>
              <p className="text-[14px] leading-relaxed text-text-mid">See what a season adds up to before you commit. Built from the costs providers list; we never guess a fee.</p>
            </div>
          </div>
        </div>

        <section aria-label="Choose how to pay" className="mt-9 flex flex-col gap-3 max-w-[560px] mx-auto">
          <h2 className="font-display text-[30px] text-teal-800">Choose how to pay</h2>
          <button type="button" aria-pressed={plan === 'founding'} onClick={() => setPlan('founding')} className={option('founding')}>
            {dot('founding')}
            <span className="flex flex-col gap-1.5 flex-1">
              <span className="flex justify-between items-center gap-2 flex-wrap">
                <span className="font-semibold text-[16px] text-text-dark">Yearly</span>
                <span className="text-[12px] font-semibold px-2.5 py-1 rounded-pill bg-warning-light text-gold-deep">Founding price</span>
              </span>
              <span className="flex items-baseline gap-2">
                <span className="font-display text-[40px] leading-none text-teal-800">$29</span>
                <span className="text-[14px] text-text-mid">a year</span>
                <span className="text-[14px] text-text-mid line-through">$49</span>
              </span>
              <span className="text-[13px] text-text-mid">Locked in for as long as you stay subscribed.</span>
            </span>
          </button>
          <button type="button" aria-pressed={plan === 'monthly'} onClick={() => setPlan('monthly')} className={option('monthly')}>
            {dot('monthly')}
            <span className="flex flex-col gap-1.5 flex-1">
              <span className="font-semibold text-[16px] text-text-dark">Monthly</span>
              <span className="flex items-baseline gap-2">
                <span className="font-display text-[40px] leading-none text-teal-800">$5.99</span>
                <span className="text-[14px] text-text-mid">a month</span>
              </span>
              <span className="text-[13px] text-text-mid">Good if you only need help before summer.</span>
            </span>
          </button>
          <p className="text-[13px] text-text-mid">Plus sales tax where your state, county or city requires it.</p>

          <button
            type="button"
            onClick={start}
            disabled={busy}
            className="mt-1 min-h-[52px] rounded-pill bg-teal-700 text-white text-[16px] font-semibold shadow-[0_4px_12px_rgba(10,74,90,0.10)] hover:bg-teal-600 transition-colors disabled:opacity-60"
          >
            {busy ? 'Opening secure checkout…' : plan === 'founding' ? 'Start Plus for $29 a year' : 'Start Plus for $5.99 a month'}
          </button>
          {error && <p className="text-[14px] text-error-dark bg-error-light rounded-[12px] px-4 py-3" role="alert">{error}</p>}

          <ul className="flex flex-col gap-2.5 mt-1">
            <li className="flex gap-2.5 items-start text-[14px] leading-snug text-text-mid">
              <LineIcon name="honest" size={20} color="#A8865A" className="shrink-0" />
              Cancel anytime from your dashboard. No booking or card fees, ever.
            </li>
            <li className="flex gap-2.5 items-start text-[14px] leading-snug text-text-mid">
              <LineIcon name="connect" size={20} color="#A8865A" className="shrink-0" />
              Secure checkout by Stripe. Stripe gets your email, never your children&apos;s details.
            </li>
          </ul>

          <div className="mt-6 bg-cream-300 border border-cream-700 rounded-[20px] p-5">
            <h2 className="text-[16px] font-semibold text-teal-800 mb-1.5">Everything you use today stays free</h2>
            <p className="text-[14px] leading-relaxed text-text-mid">
              Search, picks for each child, saving, Family Rhythm, the calendar feed and alerts for saved activities. Money never changes a child&apos;s picks.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
