'use client';

import { useState, type ReactNode } from 'react';
import { LineIcon } from '@/app/components/LineIcon';
import { ErrorNote, Shell } from '../ui';

const ROW = 'w-full min-h-[64px] flex items-center gap-3 px-5 py-3.5 border-t border-cream-700 text-left hover:bg-cream-300 transition-colors disabled:opacity-60';

function Text({ title, detail, red }: { title: string; detail: string; red?: boolean }) {
  return (
    <>
      <span className="flex-1 min-w-0 flex flex-col gap-0.5">
        <span className={`text-[16px] font-semibold break-words ${red ? 'text-error-dark' : 'text-text-dark'}`}>{title}</span>
        <span className="text-[14px] leading-snug text-text-mid">{detail}</span>
      </span>
      <LineIcon name="go" size={20} color="#A8865A" className="shrink-0" />
    </>
  );
}
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="bg-white rounded-[20px] shadow-[0_2px_16px_rgba(10,74,90,0.09)] overflow-hidden">
      <h2 className="font-display text-[24px] font-normal text-text-dark px-5 pt-4 pb-3">{title}</h2>
      {children}
    </section>
  );
}

export default function ChangeClient({ kids, plan }: { kids: { id: string; label: string }[]; plan: 'free' | 'tester' | 'paying' }) {
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');

  // Paying families change or cancel in Stripe's own pages.
  async function stripe() {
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

  return (
    <Shell back="/families/account" backLabel="Family details" title="What would you like to change?" intro="Pick one. Nothing happens until you confirm it.">
      {error && <ErrorNote>{error}</ErrorNote>}
      {plan !== 'free' && (
        <Group title="Your plan">
          {plan === 'tester' ? (
            <a href="/families/account/plus" className={ROW}><Text title="Cancel Plus" detail="Go back to the free plan" /></a>
          ) : (
            <button type="button" onClick={stripe} disabled={opening} className={ROW}>
              <Text title="Change or cancel Plus" detail={opening ? 'Opening…' : 'Opens your secure payment page'} />
            </button>
          )}
        </Group>
      )}
      <Group title="Your family">
        {kids.map((k) => (
          <a key={k.id} href={`/families/account/child/${k.id}/remove`} className={ROW}>
            <Text title={`Remove ${k.label}`} detail={kids.length > 1 ? 'Everyone else stays as they are' : 'You can bring them back for 30 days'} />
          </a>
        ))}
        <a href="/families/account/clear" className={ROW}><Text title="Clear saved activities and plans" detail="Start fresh and keep your family details" /></a>
        <a href="/families/account/emails" className={ROW}><Text title="Stop emails" detail="Choose which ones, or all of them" /></a>
      </Group>
      <Group title="Your account">
        <a href="/families/account/close" className={ROW}><Text title="Close or erase my account" detail="Take a break, or remove everything" red /></a>
      </Group>
    </Shell>
  );
}
