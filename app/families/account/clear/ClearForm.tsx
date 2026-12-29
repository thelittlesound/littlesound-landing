'use client';

import { useState } from 'react';
import { CARD, Choice, DANGER, ErrorNote, OUTLINE, Shell, WAITING, send } from '../ui';

export default function ClearForm({ saved, hasSaved, hasSummer, hasBudgets }: { saved: number; hasSaved: boolean; hasSummer: boolean; hasBudgets: boolean }) {
  const [pick, setPick] = useState({ saved: false, summer: false, budgets: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const any = pick.saved || pick.summer || pick.budgets;
  const nothing = !hasSaved && !hasSummer && !hasBudgets;
  const flip = (k: keyof typeof pick) => () => setPick((p) => ({ ...p, [k]: !p[k] }));

  async function clear() {
    setBusy(true);
    setError('');
    const problem = await send('/api/families/clear', { action: 'clear', ...pick });
    if (problem) {
      setError(problem);
      setBusy(false);
      return;
    }
    window.location.href = '/families/account';
  }

  return (
    <Shell back="/families/account/change" backLabel="Change or cancel" title="Start fresh" intro={nothing ? 'There’s nothing to clear yet. Activities you save and weeks you plan will show up here.' : 'Pick what to clear. Your kids and account stay just as they are.'}>
      {!nothing && (
        <>
          <div className={`${CARD} flex flex-col gap-3`}>
            {hasSaved && <Choice type="checkbox" name="saved" checked={pick.saved} onChange={flip('saved')} title="Saved activities" detail={`${saved > 1 ? `All ${saved}, with their` : 'With their'} calendar dates and reminders.`} />}
            {hasSummer && <Choice type="checkbox" name="summer" checked={pick.summer} onChange={flip('summer')} title="Summer plans" detail="The weeks you’ve pencilled in." />}
            {hasBudgets && <Choice type="checkbox" name="budgets" checked={pick.budgets} onChange={flip('budgets')} title="Season budgets" detail="The amounts and limits you’ve entered." />}
          </div>
          <div className={`${CARD} flex flex-col gap-2.5 text-[15px] leading-relaxed text-text-mid`}>
            <h2 className="text-[16px] font-semibold text-text-dark">Changed your mind?</h2>
            <p>You can bring back what you clear for 30 days from Family details. After that, it’s erased for good.</p>
            <p>This doesn’t cancel a spot you’ve booked. Check with the provider.</p>
          </div>
          {error && <ErrorNote>{error}</ErrorNote>}
          <button type="button" onClick={clear} disabled={!any || busy} className={any ? DANGER : WAITING}>{busy ? 'Clearing…' : any ? 'Clear what I picked' : 'Choose what to clear'}</button>
        </>
      )}
      <a href="/families/account" className={OUTLINE}>{nothing ? 'Back to Family details' : 'Keep everything'}</a>
    </Shell>
  );
}
