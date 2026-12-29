'use client';

import { useState, type FormEvent } from 'react';
import { LineIcon } from '@/app/components/LineIcon';
import { newKidId } from '@/lib/calendar-grid';
import { INTERESTS } from '@/lib/family-profile';
import type { AccountKid } from '../../load';
import { CARD, ErrorNote, INPUT, LABEL, OUTLINE, PRIMARY, Shell, send } from '../../ui';

export default function ChildForm({ kid }: { kid: AccountKid | null }) {
  const [id] = useState(() => kid?.id ?? newKidId()); // one id, so a second tap can't add them twice
  const [name, setName] = useState(kid?.name ?? '');
  const [age, setAge] = useState(kid?.age != null ? String(kid.age) : '');
  const [interests, setInterests] = useState<string[]>(kid?.interests ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    const problem = await send('/api/families/kids', { action: 'save', kid: { id, name, age: age.trim(), interests } });
    if (problem) {
      setError(problem);
      setBusy(false);
      return;
    }
    window.location.href = '/families/account';
  }

  const who = name.trim() || (kid ? kid.label : '');
  return (
    <Shell back="/families/account" backLabel="Family details" title={kid ? `${kid.label}’s details` : 'Add a child'}>
      <form onSubmit={save} noValidate className={`${CARD} flex flex-col gap-5`}>
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-[2fr_1fr] gap-3">
            <label className={LABEL}>First name<input type="text" autoComplete="off" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} className={INPUT} /></label>
            <label className={LABEL}>Age<input type="text" inputMode="numeric" autoComplete="off" maxLength={2} value={age} onChange={(e) => setAge(e.target.value)} className={INPUT} /></label>
          </div>
          <p className="text-[14px] leading-relaxed text-text-mid">A nickname is fine. We never ask for a last name or birthday.</p>
        </div>
        <div className="flex flex-col gap-2.5" role="group" aria-label="Interests">
          <p className="text-[14px] font-medium text-teal-800">{who ? `What ${who} likes` : 'What they like'}</p>
          <div className="flex flex-wrap gap-2">
            {INTERESTS.map((x) => {
              const on = interests.includes(x);
              return (
                <button
                  key={x}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setInterests((p) => (on ? p.filter((y) => y !== x) : [...p, x]))}
                  className={`min-h-[44px] px-4 rounded-pill text-[14px] font-medium border-2 transition-colors inline-flex items-center gap-1.5 ${on ? 'bg-teal-800 border-teal-800 text-white' : 'bg-white border-cream-700 text-text-mid hover:border-blue-grey-300'}`}
                >
                  <LineIcon name={x} size={16} color={on ? '#F5EFE0' : '#A8865A'} className="shrink-0" />
                  {x}
                </button>
              );
            })}
          </div>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="grid grid-cols-[1fr_2fr] gap-3">
          <a href="/families/account" className={`${OUTLINE} !px-3`}>Cancel</a>
          <button type="submit" disabled={busy} className={PRIMARY}>{busy ? 'Saving…' : kid ? 'Save changes' : 'Add to your family'}</button>
        </div>
      </form>
      {kid && (
        <a href={`/families/account/child/${kid.id}/remove`} className="self-center min-h-[44px] inline-flex items-center text-[15px] font-semibold text-error-dark underline underline-offset-2">
          Remove {kid.label}
        </a>
      )}
    </Shell>
  );
}
