'use client';

import { useState, type FormEvent } from 'react';
import { CARD, Choice, DANGER, Done, ErrorNote, INPUT, LABEL, ON_TEAL, OUTLINE, Shell, WAITING } from '../ui';

/** `eraseOnly`: from "Welcome back", where the account is already closed. */
export default function CloseForm({ email, paying, eraseOnly = false }: { email: string; paying: boolean; eraseOnly?: boolean }) {
  const [how, setHow] = useState<'close' | 'erase' | null>(eraseOnly ? 'erase' : null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ how: 'close' | 'erase'; until?: string; emailed?: boolean } | null>(null);
  const back = eraseOnly ? '/families/closed' : '/families/account';

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!how || busy) return;
    if (!password) return setError('Enter your password to confirm.');
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/families/account', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: how, password }) });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) return setDone({ how, until: data.until, emailed: data.emailed });
      setError(data.error || 'Something went wrong. Please try again.');
    } catch {
      setError('We lost the connection, so we can’t tell if that finished. Refresh this page to check.');
    }
    setBusy(false);
  }

  if (done?.how === 'close') {
    return (
      <Done title="Your account is closed.">
        <p>Everything is off, and nothing is lost yet. You have until <strong>{done.until}</strong> to change your mind.</p>
        <p>{done.emailed ? 'We’ve emailed you a link to come back.' : 'To come back, just sign in.'} We’ll send one reminder before anything is erased.</p>
        <a href="/families/login?next=/families/closed" className={ON_TEAL}>I want to come back</a>
      </Done>
    );
  }
  if (done) {
    return (
      <Done title="Everything is erased.">
        <p>Your family’s information is gone from Little Sound. We’ve sent one last email to confirm it.</p>
        <p>Thanks for giving us a try. You’re welcome to start fresh any time.</p>
        <a href="/" className={ON_TEAL}>Go to the home page</a>
      </Done>
    );
  }

  return (
    <Shell
      back={eraseOnly ? back : '/families/account/change'}
      backLabel={eraseOnly ? 'Go back' : 'Change or cancel'}
      title={eraseOnly ? 'Erase everything?' : 'Close or erase?'}
      intro={eraseOnly ? 'Your details, kids, saved activities, plans and budgets are erased today. We can’t bring them back.' : 'Two ways to leave. It’s your family’s information, so it’s your call.'}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        {!eraseOnly && (
          <fieldset className={`${CARD} flex flex-col gap-3`}>
            <legend className="sr-only">How would you like to leave?</legend>
            <Choice type="radio" name="how" checked={how === 'close'} onChange={() => setHow('close')} title="Close it, with 30 days to come back" detail="Your page, calendar link and emails turn off today. Sign in within 30 days to restore it all. After that, everything is erased." />
            <Choice type="radio" name="how" checked={how === 'erase'} onChange={() => setHow('erase')} title="Erase everything now" detail="Your details, kids, saved activities, plans and budgets are erased today. We can’t bring them back." />
          </fieldset>
        )}
        <div className={`${CARD} flex flex-col gap-2 text-[15px] leading-relaxed text-text-mid`}>
          <h2 className="text-[16px] font-semibold text-text-dark">Good to know</h2>
          <ul className="list-disc pl-[18px] flex flex-col gap-1.5">
            {paying && <li>Either way, you won’t be charged for Plus again. Stripe, our payment company, keeps past receipts.</li>}
            <li>Spots you’ve booked with a provider aren’t affected. Contact them to cancel.</li>
          </ul>
        </div>
        <div className={CARD}>
          <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
          <label className={`${LABEL} !text-[15px] !font-semibold !text-text-dark`}>
            Enter your password to confirm
            <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={INPUT} />
          </label>
          <a href="/families/forgot-password" className="min-h-[44px] inline-flex items-center text-[14px] font-medium text-teal-800 underline underline-offset-2">Forgot your password?</a>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <button type="submit" disabled={!how || busy} className={how ? DANGER : WAITING}>
          {busy ? (how === 'erase' ? 'Erasing…' : 'Closing…') : !how ? 'Choose one to continue' : how === 'erase' ? 'Erase everything now' : 'Close my account'}
        </button>
        <a href={back} className={OUTLINE}>{eraseOnly ? 'Not now' : 'Keep my account'}</a>
      </form>
    </Shell>
  );
}
