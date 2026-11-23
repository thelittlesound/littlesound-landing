'use client';

import { useEffect, useRef, useState } from 'react';
import { LineIcon } from '@/app/components/LineIcon';
import { PAYOUT_PLANS, keepsCents, proBreakEvenCents, startStep, type PayoutPlan, type PayoutStatus } from '@/lib/payouts';

const STEPS = ['Choose plan', 'Payout details', 'Ready'];
const usd = (c: number) => '$' + (c / 100).toLocaleString('en-US', { maximumFractionDigits: 0 });

// Stripe's Connect embedded components, loaded from Stripe (no npm package).
const CONNECT_JS = 'https://connect-js.stripe.com/v1.0/connect.js';
function loadConnect(): Promise<any> {
  const w = window as any;
  if (w.StripeConnect?.init) return Promise.resolve(w.StripeConnect);
  return new Promise((resolve, reject) => {
    w.StripeConnect = w.StripeConnect || {};
    w.StripeConnect.onLoad = () => resolve(w.StripeConnect);
    if (!document.querySelector(`script[src="${CONNECT_JS}"]`)) {
      const s = document.createElement('script');
      s.src = CONNECT_JS;
      s.async = true;
      s.onerror = () => reject(new Error('load'));
      document.head.appendChild(s);
    }
  });
}

async function api(body: Record<string, unknown>) {
  const res = await fetch('/api/providers/payouts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

export default function PayoutsClient({
  businessName,
  plan: initialPlan,
  status: initialStatus,
  publishableKey,
}: {
  businessName: string;
  plan: PayoutPlan | null;
  status: PayoutStatus;
  publishableKey: string;
}) {
  const [plan, setPlan] = useState<PayoutPlan>(initialPlan ?? 'partner');
  const [status, setStatus] = useState<PayoutStatus>(initialStatus);
  const [step, setStep] = useState<1 | 2 | 3>(startStep(initialPlan, initialStatus.stage));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [formState, setFormState] = useState<'idle' | 'loading' | 'ready' | 'failed'>('idle');
  const mount = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  async function choosePlan() {
    setBusy(true);
    setError('');
    const r = await api({ action: 'plan', plan });
    setBusy(false);
    if (!r.ok) return setError(r.data.error || 'Could not save your plan. Please try again.');
    setStep(2);
  }

  async function refresh(): Promise<PayoutStatus | null> {
    const r = await api({ action: 'refresh' });
    if (r.ok && r.data.status) {
      setStatus(r.data.status);
      return r.data.status as PayoutStatus;
    }
    return null;
  }

  // Step 2: mount Stripe's onboarding form.
  useEffect(() => {
    if (step !== 2) {
      started.current = false; // the form's box is gone: mount it again next time
      return;
    }
    if (started.current || !mount.current) return;
    started.current = true;
    setFormState('loading');
    (async () => {
      try {
        const Connect = await loadConnect();
        const instance = Connect.init({
          publishableKey,
          fetchClientSecret: async () => {
            const r = await api({ action: 'session' });
            if (!r.ok || !r.data.clientSecret) {
              if (r.data.detail) console.error('Stripe:', r.data.detail);
              throw new Error(r.data.error || 'session');
            }
            return r.data.clientSecret as string;
          },
          appearance: {
            overlays: 'dialog',
            variables: {
              colorPrimary: '#1A7A8A',
              colorText: '#1C3A4A',
              colorBackground: '#FFFFFF',
              fontFamily: '"DM Sans", "Helvetica Neue", sans-serif',
              borderRadius: '12px',
              buttonPrimaryColorBackground: '#1A7A8A',
              buttonPrimaryColorText: '#FFFFFF',
            },
          },
          fonts: [{ cssSrc: 'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&display=swap' }],
        });
        const onboarding = instance.create('account-onboarding');
        onboarding.setOnExit(async () => {
          const s = await refresh();
          if (s && (s.stage === 'ready' || s.stage === 'review')) setStep(3);
        });
        if (!mount.current) return;
        mount.current.innerHTML = '';
        mount.current.appendChild(onboarding);
        setFormState('ready');
      } catch {
        setFormState('failed');
      }
    })();
  }, [step, publishableKey]);

  async function openDashboard() {
    setBusy(true);
    setError('');
    const r = await api({ action: 'dashboard' });
    setBusy(false);
    if (r.ok && r.data.url) window.open(r.data.url, '_blank', 'noopener');
    else setError(r.data.error || 'Could not open your payout dashboard. Please try again.');
  }

  const chosen = PAYOUT_PLANS[plan];

  return (
    <main className="min-h-screen bg-cream-500 px-4 py-16 pt-28">
      <div className="max-w-[720px] mx-auto">
        <a href="/providers/dashboard" className="inline-flex items-center gap-1.5 min-h-[44px] text-[14px] font-semibold text-teal-700 hover:text-teal-800 mb-3">
          <span className="inline-flex -scale-x-100"><LineIcon name="go" size={18} color="#A8865A" /></span>
          Provider dashboard
        </a>

        <header className="bg-teal-800 rounded-[28px] px-6 py-7 sm:px-10 sm:py-9 text-white flex flex-col gap-5">
          <div>
            {businessName && <p className="text-[13px] mb-1.5">{businessName}</p>}
            <h1 className="font-display font-light text-[38px] sm:text-[50px] leading-[1.05]">Get paid when families register.</h1>
          </div>
          <ol className="grid grid-cols-3 gap-2" aria-label="Steps">
            {STEPS.map((label, i) => {
              const done = i + 1 <= step;
              return (
                <li key={label} className="flex flex-col gap-1.5" aria-current={i + 1 === step ? 'step' : undefined}>
                  <span className={`h-1 rounded-pill ${done ? 'bg-gold' : 'bg-white/25'}`} />
                  <span className={`text-[12px] font-semibold ${done ? 'text-white' : 'text-white/70'}`}>{label}</span>
                </li>
              );
            })}
          </ol>
        </header>

        {step === 1 && (
          <section className="mt-6 flex flex-col gap-3" aria-label="Choose plan">
            <p className="text-[15px] leading-relaxed text-text-mid">
              Your listing stays free either way. Pick how you&apos;d like to take registrations. You pay only when a family registers, and we cover card fees.
            </p>
            {(['partner', 'pro'] as PayoutPlan[]).map((key) => {
              const p = PAYOUT_PLANS[key];
              const on = plan === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setPlan(key)}
                  className={`text-left bg-white rounded-[20px] p-5 flex flex-col gap-2 border-2 transition-colors ${on ? 'border-teal-700' : 'border-cream-700 hover:border-blue-grey-300'}`}
                >
                  <span className="flex justify-between items-center gap-2">
                    <span className="font-semibold text-[17px] text-text-dark">{p.name}</span>
                    <span className="w-[22px] h-[22px] rounded-pill border-2 border-teal-700 flex items-center justify-center">
                      <span className={`w-2.5 h-2.5 rounded-pill ${on ? 'bg-teal-700' : ''}`} />
                    </span>
                  </span>
                  <span className="font-display text-[30px] leading-tight text-teal-800">{p.price}</span>
                  <span className="text-[14px] leading-snug text-text-mid">{p.blurb}</span>
                  <span className="text-[13px] font-medium text-success-dark bg-success-light rounded-[12px] px-3 py-2">
                    A $300 camp registration pays you {usd(keepsCents(30000, key))}.
                  </span>
                </button>
              );
            })}
            <p className="text-[13px] leading-snug text-text-mid">
              Pro pays off once about {usd(proBreakEvenCents())} a month in registrations comes through Little Sound. Below that, Partner costs you less.
              Nothing is charged until families can register through Little Sound.
            </p>
            <button
              type="button"
              onClick={choosePlan}
              disabled={busy}
              className="mt-2 min-h-[52px] rounded-pill bg-teal-700 text-white text-[16px] font-semibold shadow-[0_4px_12px_rgba(10,74,90,0.10)] hover:bg-teal-600 transition-colors disabled:opacity-60"
            >
              {busy ? 'Saving…' : 'Continue to payout details'}
            </button>
          </section>
        )}

        {step === 2 && (
          <section className="mt-6 flex flex-col gap-4" aria-label="Payout details">
            <h2 className="font-display text-[30px] leading-tight text-teal-800">Where should we send your money?</h2>
            <p className="text-[15px] leading-relaxed text-text-mid">
              Stripe, our payment partner, checks your business and bank details. It usually takes a few minutes, and you can stop and finish later.
              Little Sound never sees your full bank or tax numbers.
            </p>
            <div className="bg-cream-300 border border-cream-700 rounded-[20px] p-4 flex flex-col gap-2.5">
              <p className="text-[12px] font-semibold tracking-[0.15em] text-text-mid">HAVE THESE READY</p>
              {[
                'Your business name and address (or your own, if you run it yourself)',
                'Tax ID: EIN, or SSN for sole proprietors',
                'The bank account payouts should go to',
              ].map((t) => (
                <p key={t} className="flex gap-2.5 items-start text-[14px] leading-snug text-text-dark">
                  <LineIcon name="clipboard" size={20} color="#A8865A" className="shrink-0" />
                  {t}
                </p>
              ))}
            </div>
            <div className="bg-white rounded-[20px] p-4 sm:p-6 min-h-[260px] shadow-[0_2px_16px_rgba(10,74,90,0.09)]">
              {formState !== 'ready' && (
                <p className="text-[14px] text-text-mid">
                  {formState === 'failed' ? 'The secure form didn’t load. Please refresh the page and try again.' : 'Loading Stripe’s secure form…'}
                </p>
              )}
              <div ref={mount} />
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setStep(1)} className="min-h-[48px] px-5 rounded-pill border-2 border-cream-700 bg-white text-[15px] font-semibold text-text-mid">
                Back
              </button>
              {status.stage !== 'none' && status.stage !== 'started' && (
                <button type="button" onClick={() => setStep(3)} className="min-h-[48px] flex-1 rounded-pill bg-teal-700 text-white text-[15px] font-semibold hover:bg-teal-600">
                  See your payout status
                </button>
              )}
            </div>
          </section>
        )}

        {step === 3 && (
          <section className="mt-6 flex flex-col gap-4" aria-label="Payout status">
            <div className="bg-white rounded-[24px] p-6 shadow-[0_2px_16px_rgba(10,74,90,0.09)] flex flex-col gap-4">
              {status.stage === 'ready' ? (
                <span className="self-start text-[12px] font-semibold px-3 py-1 rounded-pill bg-success-light text-success-dark">Payouts ready</span>
              ) : status.stage === 'review' ? (
                <span className="self-start text-[12px] font-semibold px-3 py-1 rounded-pill bg-warning-light text-gold-deep">Stripe is checking your details</span>
              ) : (
                <span className="self-start text-[12px] font-semibold px-3 py-1 rounded-pill bg-error-light text-error-dark">Stripe needs a little more</span>
              )}
              <h2 className="font-display text-[32px] leading-tight text-teal-800">
                {status.stage === 'ready'
                  ? 'You’re set up to get paid.'
                  : status.stage === 'review'
                  ? 'Almost there.'
                  : 'A few details to finish.'}
              </h2>
              {status.stage === 'review' && (
                <p className="text-[14px] leading-relaxed text-text-mid">Stripe usually finishes checking within a day or two. You don&apos;t need to do anything unless they ask.</p>
              )}
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 text-[14px]">
                <dt className="text-text-mid">Plan</dt>
                <dd className="font-semibold text-text-dark">{chosen.name} · {chosen.price}</dd>
                <dt className="text-text-mid">Bank</dt>
                <dd className="font-semibold text-text-dark">{status.bankLast4 ? `Account ending ${status.bankLast4}` : 'Added with Stripe'}</dd>
                <dt className="text-text-mid">Payouts</dt>
                <dd className="font-semibold text-text-dark">On Stripe&apos;s standard schedule</dd>
              </dl>
              <div className="flex flex-wrap gap-2">
                {status.stage === 'action' || status.stage === 'started' ? (
                  <button type="button" onClick={() => setStep(2)} className="min-h-[44px] px-5 rounded-pill bg-teal-700 text-white text-[14px] font-semibold hover:bg-teal-600">
                    Finish with Stripe
                  </button>
                ) : (
                  <button type="button" onClick={openDashboard} disabled={busy} className="min-h-[44px] px-5 rounded-pill border-2 border-teal-700 text-teal-700 text-[14px] font-semibold hover:bg-teal-700 hover:text-white transition-colors disabled:opacity-60">
                    {busy ? 'Opening…' : 'Open payout dashboard'}
                  </button>
                )}
                <button type="button" onClick={() => setStep(1)} className="min-h-[44px] px-4 text-[14px] font-semibold text-teal-700 hover:text-teal-800">
                  Change plan
                </button>
              </div>
            </div>
            <div className="bg-cream-300 border border-cream-700 rounded-[20px] p-4 flex gap-3">
              <LineIcon name="honest" size={22} color="#A8865A" className="shrink-0" />
              <p className="text-[14px] leading-relaxed text-text-mid">
                Families can register through Little Sound once registration opens on your listing. We&apos;ll let you know before it does.
              </p>
            </div>
          </section>
        )}

        {error && <p className="mt-4 text-[14px] text-error-dark bg-error-light rounded-[12px] px-4 py-3" role="alert">{error}</p>}
      </div>
    </main>
  );
}
