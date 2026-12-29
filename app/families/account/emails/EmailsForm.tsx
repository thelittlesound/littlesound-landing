'use client';

import { useState } from 'react';
import { CARD, Choice, DANGER, ErrorNote, OUTLINE, PRIMARY, Shell, send } from '../ui';

type Picks = { alerts: boolean; reminders: boolean; news: boolean };

export default function EmailsForm({ start }: { start: Picks }) {
  const [on, setOn] = useState<Picks>(start);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const any = on.alerts || on.reminders || on.news;
  const flip = (k: keyof Picks) => () => {
    setSaved(false);
    setOn((p) => ({ ...p, [k]: !p[k] }));
  };

  async function save() {
    setBusy(true);
    setError('');
    const problem = await send('/api/families/emails', on);
    setBusy(false);
    if (problem) return setError(problem);
    setSaved(true);
  }

  return (
    <Shell back="/families/account/change" backLabel="Change or cancel" title="Your emails" intro="Checked emails keep coming. Uncheck any you don’t want.">
      <div className={`${CARD} flex flex-col gap-3`}>
        <Choice type="checkbox" name="alerts" checked={on.alerts} onChange={flip('alerts')} title="Registration alerts" detail="When signups open for activities you saved, or a session you added changes." />
        <Choice type="checkbox" name="reminders" checked={on.reminders} onChange={flip('reminders')} title="Reminders you asked for" detail="The day before and the morning of a signup you tapped Remind me on. Tapping it again turns these back on." />
        <Choice type="checkbox" name="news" checked={on.news} onChange={flip('news')} title="Tips from Kelly" detail="Ideas for getting more from Little Sound." />
        {any && (
          <button type="button" onClick={() => { setSaved(false); setOn({ alerts: false, reminders: false, news: false }); }} className="self-start min-h-[44px] text-[15px] font-semibold text-teal-800 underline underline-offset-2">
            Uncheck all
          </button>
        )}
      </div>
      <p className="px-1 text-[15px] leading-relaxed text-text-mid">We’ll still email you about your account itself, like a password reset you ask for.</p>
      {error && <ErrorNote>{error}</ErrorNote>}
      {saved && <p role="status" className="text-[14.5px] text-success-dark bg-success-light rounded-[14px] px-4 py-3">{any ? 'Your choices are saved.' : 'Done. We won’t send you any of these.'}</p>}
      <button type="button" onClick={save} disabled={busy} className={any ? PRIMARY : DANGER}>{busy ? 'Saving…' : any ? 'Save my choices' : 'Stop all emails'}</button>
      <a href="/families/account" className={OUTLINE}>{saved ? 'Back to Family details' : 'Cancel'}</a>
    </Shell>
  );
}
