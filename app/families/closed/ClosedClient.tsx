'use client';

import { useState } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase-browser';
import CloseForm from '../account/close/CloseForm';
import { CARD, Done, ErrorNote, ON_TEAL, OUTLINE, PRIMARY, send } from '../account/ui';

export default function ClosedClient(p: { name: string; email: string; closedOn: string; until: string; over: boolean; kids: string[]; plan: 'free' | 'tester' | 'paying'; paidUntil: string | null }) {
  const [erase, setErase] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function restore() {
    setBusy(true);
    setError('');
    const problem = await send('/api/families/account', { action: 'restore' });
    if (problem) {
      setError(problem);
      setBusy(false);
      return;
    }
    window.location.href = '/families/dashboard';
  }
  async function leave() {
    setBusy(true);
    await createSupabaseBrowserClient().auth.signOut().catch(() => {});
    window.location.href = '/';
  }

  if (p.over) {
    return (
      <Done title="This account is being erased.">
        <p>The 30 days are up, so your family’s information is being erased for good.</p>
        <p>You’re welcome to start fresh with a new account once that’s finished, usually within a day.</p>
        <button type="button" onClick={leave} disabled={busy} className={ON_TEAL}>Sign out</button>
      </Done>
    );
  }
  if (erase) return <CloseForm email={p.email} paying={p.plan === 'paying'} eraseOnly />;

  const kids = p.kids.length > 1 ? `${p.kids.slice(0, -1).join(', ')} and ${p.kids[p.kids.length - 1]}` : p.kids[0];
  return (
    <main className="min-h-screen bg-cream-500 px-4 pb-16 pt-28">
      <div className="max-w-[560px] mx-auto flex flex-col gap-4">
        <header className="px-1">
          <h1 className="font-display font-light text-[42px] leading-[1.05] text-teal-800 break-words">Welcome back{p.name ? `, ${p.name}` : ''}.</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-text-mid">You closed your account on {p.closedOn}. Everything is still here until {p.until}.</p>
        </header>
        <section className={`${CARD} flex flex-col gap-2.5 text-[15px] leading-relaxed text-text-mid`}>
          <h2 className="text-[16px] font-semibold text-text-dark">What comes back</h2>
          <ul className="list-disc pl-[18px] flex flex-col gap-1.5">
            {kids && <li>{kids.charAt(0).toUpperCase() + kids.slice(1)}, with their interests</li>}
            <li>Your saved activities and plans</li>
            <li>Your calendar link and email choices</li>
            {p.plan === 'tester' && <li>Your free Plus</li>}
          </ul>
          {p.plan === 'paying' && (
            <p className="pt-3 border-t border-cream-700">Plus is yours{p.paidUntil ? ` until ${p.paidUntil}` : ''}, already paid for. It won’t renew unless you turn that back on.</p>
          )}
        </section>
        {error && <ErrorNote>{error}</ErrorNote>}
        <button type="button" onClick={restore} disabled={busy} className={PRIMARY}>{busy ? 'One moment…' : 'Restore my account'}</button>
        <button type="button" onClick={leave} disabled={busy} className={OUTLINE}>Leave it closed</button>
        <button type="button" onClick={() => setErase(true)} className="self-center min-h-[44px] text-[15px] font-semibold text-error-dark underline underline-offset-2">Erase everything now</button>
      </div>
    </main>
  );
}
