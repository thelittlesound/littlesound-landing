'use client';

import { useState } from 'react';
import { CARD, Choice, DANGER, ErrorNote, OUTLINE, Shell, WAITING, send } from '../ui';

export default function CancelPlus({ hasBudgets }: { hasBudgets: boolean }) {
  const [keep, setKeep] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ready = !hasBudgets || keep !== null;

  async function cancel() {
    setBusy(true);
    setError('');
    const problem = await send('/api/families/plus', { action: 'cancel', keepBudgets: hasBudgets ? keep : true });
    if (problem) {
      setError(problem);
      setBusy(false);
      return;
    }
    window.location.href = '/families/account';
  }

  return (
    <Shell back="/families/account/change" backLabel="Change or cancel" title="Cancel Plus" intro="Your free Plus ends today, and you’ll be on the free plan. Your kids, saved activities and calendar stay.">
      {hasBudgets && (
        <fieldset className={`${CARD} flex flex-col gap-3`}>
          <legend className="float-left w-full mb-1 text-[16px] font-semibold text-text-dark">What about your season budgets?</legend>
          <p className="text-[15px] leading-relaxed text-text-mid">They’re part of Plus, so you won’t see them on the free plan.</p>
          <Choice type="radio" name="budgets" checked={keep === true} onChange={() => setKeep(true)} title="Keep them for me" detail="They’ll be there if you come back to Plus." />
          <Choice type="radio" name="budgets" checked={keep === false} onChange={() => setKeep(false)} title="Erase them" detail="Your amounts and limits are cleared today, and erased for good after 30 days." />
        </fieldset>
      )}
      <p className="px-1 text-[15px] leading-relaxed text-text-mid">Changed your mind? You can turn Plus back on from Family details for 30 days.</p>
      {error && <ErrorNote>{error}</ErrorNote>}
      <button type="button" onClick={cancel} disabled={!ready || busy} className={ready ? DANGER : WAITING}>
        {busy ? 'Canceling…' : !ready ? 'Choose one to continue' : !hasBudgets ? 'Cancel Plus' : keep ? 'Cancel Plus, keep my budgets' : 'Cancel Plus, erase my budgets'}
      </button>
      <a href="/families/account" className={OUTLINE}>Keep Plus</a>
    </Shell>
  );
}
