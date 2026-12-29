'use client';

import { useState } from 'react';
import { CARD, ErrorNote, OUTLINE, Shell, send } from '../../../ui';

export default function RemoveChild({ id, label, saved, sessions, plus }: { id: string; label: string; saved: number; sessions: number; plus: boolean }) {
  // Nothing is preselected: what happens to their activities is the family's call.
  const [keep, setKeep] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const asks = saved > 0 || sessions > 0;
  const ready = !asks || keep !== null;

  async function remove() {
    if (!ready || busy) return;
    setBusy(true);
    setError('');
    const problem = await send('/api/families/kids', { action: 'remove', kidId: id, keepActivities: asks ? keep : true });
    if (problem) {
      setError(problem);
      setBusy(false);
      return;
    }
    window.location.href = '/families/account';
  }

  const option = (value: boolean, title: string, detail: string) => (
    <label className={`flex items-start gap-3 p-3.5 rounded-[14px] border-2 cursor-pointer ${keep === value ? 'border-teal-800' : 'border-cream-700'}`}>
      <input type="radio" name="activities" checked={keep === value} onChange={() => setKeep(value)} className="mt-0.5 w-5 h-5 shrink-0 accent-teal-800" />
      <span className="flex flex-col gap-1">
        <span className="text-[16px] font-semibold text-text-dark">{title}</span>
        <span className="text-[14px] leading-relaxed text-text-mid">{detail}</span>
      </span>
    </label>
  );

  return (
    <Shell
      back={`/families/account/child/${id}`}
      backLabel={`${label}’s details`}
      title={`Remove ${label}?`}
      intro={`${label}’s name, age, interests${plus ? ', summer plan and budget limits' : ' and summer plan'} come off your account.`}
    >
      {asks && (
        <fieldset className={`${CARD} flex flex-col gap-3`}>
          <legend className="float-left w-full mb-3 text-[16px] font-semibold text-text-dark">
            {saved === 1 ? `And the activity saved for ${label}?` : saved > 1 ? `And the ${saved} activities saved for ${label}?` : `And what’s on the calendar for ${label}?`}
          </legend>
          {option(true, 'Keep them for the whole family', 'They stay in your list and calendar.')}
          {option(false, 'Remove them too', 'They leave your list and calendar. Anything another child is doing stays.')}
        </fieldset>
      )}
      <div className={`${CARD} flex flex-col gap-2.5 text-[15px] leading-relaxed text-text-mid`}>
        <h2 className="text-[16px] font-semibold text-text-dark">Changed your mind?</h2>
        <p>You can bring {label} back for 30 days from Family details. After that, their details are erased for good.</p>
        <p>This doesn’t cancel a spot you’ve booked. Check with the provider.</p>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      <button
        type="button"
        onClick={remove}
        disabled={!ready || busy}
        className={`min-h-[52px] rounded-pill text-[16px] font-semibold px-6 transition-colors ${ready ? 'bg-error-dark text-white hover:opacity-90' : 'bg-cream-700 text-text-mid'}`}
      >
        {busy ? 'Removing…' : !ready ? 'Choose one to continue' : !asks ? `Remove ${label}` : keep ? `Remove ${label}, keep activities` : `Remove ${label} and activities`}
      </button>
      <a href="/families/account" className={OUTLINE}>Keep {label}</a>
    </Shell>
  );
}
