'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { createSupabaseBrowserClient } from '@/lib/supabase-browser';
import { MAX_KIDS, NEIGHBORHOODS } from '@/lib/family-profile';
import type { AccountKid } from './load';
import { CARD, ErrorNote, INPUT, LABEL, OUTLINE, PRIMARY, Shell, send } from './ui';

interface Family {
  email: string;
  firstName: string;
  lastName: string;
  neighborhood: string;
  kids: AccountKid[];
}
type Field = 'name' | 'neighborhood' | 'email' | 'password';

interface Undo {
  id: string;
  label: string;
  until: string;
}

export default function AccountClient({ family, removed, cleared, plusUntil, emailNote }: { family: Family; removed: Undo[]; cleared: Undo[]; plusUntil: string | null; emailNote: 'done' | 'half' | null }) {
  const router = useRouter();
  const [open, setOpen] = useState<Field | null>(null);
  const [form, setForm] = useState({ first: '', last: '', area: '', email: '', password: '', next: '' });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [restoreError, setRestoreError] = useState('');
  const [note, setNote] = useState(
    emailNote === 'done'
      ? 'Your new email is confirmed. Use it to sign in from now on.'
      : emailNote === 'half'
        ? 'Thanks, that’s one address confirmed. Now open the link we sent to your other address to finish.'
        : ''
  );

  function start(field: Field) {
    setOpen(field);
    setError('');
    setNote('');
    setForm({ first: family.firstName, last: family.lastName, area: family.neighborhood, email: '', password: '', next: '' });
  }
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  /** Checks their current password before a sign-in detail changes. */
  async function signInChange(change: { email: string } | { password: string }): Promise<string | null> {
    const supabase = createSupabaseBrowserClient();
    const { error: wrong } = await supabase.auth.signInWithPassword({ email: family.email, password: form.password });
    if (wrong) return wrong.status === 429 ? 'Too many tries. Please wait a few minutes.' : 'That isn’t your current password. Please try again.';
    const { error: failed } = await supabase.auth.updateUser(
      change,
      'email' in change ? { emailRedirectTo: `${window.location.origin}/families/account` } : undefined
    );
    return failed ? failed.message || 'Could not save that. Please try again.' : null;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!open || busy) return;
    setError('');
    if (open === 'password' && form.next.length < 8) return setError('Use at least 8 characters for your new password.');
    if (open === 'email') {
      const to = form.email.trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(to)) return setError('Enter a valid email address.');
      if (to === family.email.toLowerCase()) return setError('That’s already your email.');
    }
    setBusy(open);
    try {
      const problem =
        open === 'name'
          ? await send('/api/families/profile', { first_name: form.first, last_name: form.last })
          : open === 'neighborhood'
            ? await send('/api/families/profile', { neighborhood: form.area })
            : open === 'email'
              ? await signInChange({ email: form.email.trim() })
              : await signInChange({ password: form.next });
      if (problem) return setError(problem);
      setOpen(null);
      setNote(
        open === 'email'
          ? `Check your inbox at ${form.email.trim()} and open the link to confirm. If we also sent one to ${family.email}, open that too. Until then, keep signing in with ${family.email}.`
          : open === 'password'
            ? 'Your password is changed.'
            : 'Saved.'
      );
      router.refresh();
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  async function restore(id: string, url: string, body: unknown) {
    setBusy(id);
    setRestoreError('');
    const problem = await send(url, body);
    setBusy(null);
    if (problem) return setRestoreError(problem);
    router.refresh();
  }

  // Everything with a 30-day way back, in one card.
  const undo = [
    ...removed.map((r) => ({ ...r, text: `can come back until ${r.until}. After that, their details are erased for good.`, button: 'Bring back', url: '/api/families/kids', body: { action: 'restore', kidId: r.id } })),
    ...cleared.map((r) => ({ ...r, text: `can come back until ${r.until}. After that, they’re erased for good.`, button: 'Bring back', url: '/api/families/clear', body: { action: 'restore', id: r.id } })),
    ...(plusUntil ? [{ id: 'plus', label: 'Plus', text: `is off. You can turn it back on, free, until ${plusUntil}.`, button: 'Turn on', url: '/api/families/plus', body: { action: 'restore' } }] : []),
  ];

  const row = (field: Field, label: string, value: string, fields: ReactNode) => (
    <div className="border-t border-cream-700 py-3">
      {open === field ? (
        <form onSubmit={submit} noValidate className="flex flex-col gap-3.5 py-1">
          {fields}
          {error && <ErrorNote>{error}</ErrorNote>}
          <div className="grid grid-cols-[1fr_2fr] gap-3">
            <button type="button" onClick={() => setOpen(null)} className={`${OUTLINE} !px-3`}>Cancel</button>
            <button type="submit" disabled={!!busy} className={PRIMARY}>{busy === field ? 'Saving…' : 'Save'}</button>
          </div>
        </form>
      ) : (
        <div className="flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-[13px] text-text-mid">{label}</p>
            <p className="text-[16px] text-text-dark break-words">{value}</p>
          </div>
          <button type="button" onClick={() => start(field)} aria-label={`Change ${label.toLowerCase()}`} className="min-h-[44px] pl-3 text-[14px] font-semibold text-teal-800 hover:text-teal-700">
            Change
          </button>
        </div>
      )}
    </div>
  );
  const current = (
    <label className={LABEL}>
      Your current password
      <input type="password" autoComplete="current-password" value={form.password} onChange={set('password')} className={INPUT} />
    </label>
  );

  return (
    <Shell back="/families/dashboard" backLabel="My dashboard" title="Family details" intro="Keep this current so our ideas fit your kids.">
      {note && <p role="status" className="text-[14.5px] leading-relaxed text-success-dark bg-success-light rounded-[14px] px-4 py-3 break-words">{note}</p>}

      <section className={CARD}>
        <h2 className="font-display text-[26px] font-normal text-text-dark mb-1.5">Kids</h2>
        {family.kids.map((k) => (
          <div key={k.id} className="flex items-center gap-3 py-3.5 border-t border-cream-700">
            <span aria-hidden="true" className="shrink-0 w-10 h-10 rounded-pill text-white text-[16px] font-semibold flex items-center justify-center" style={{ background: k.color }}>
              {k.label.charAt(0).toUpperCase()}
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-[16px] font-semibold text-text-dark break-words">{k.name && k.age != null ? `${k.name}, ${k.age}` : k.label}</p>
              <p className="text-[13px] leading-snug text-text-mid">{k.interests.join(', ') || 'No interests picked yet'}</p>
            </div>
            <a href={`/families/account/child/${k.id}`} aria-label={`Edit ${k.label}`} className="min-h-[44px] inline-flex items-center px-4 rounded-pill border-[1.5px] border-cream-700 text-[14px] font-semibold text-teal-800 hover:border-teal-700">
              Edit
            </a>
          </div>
        ))}
        {family.kids.length === 0 && <p className="border-t border-cream-700 pt-3.5 text-[15px] text-text-mid">Add your kids to get picks matched to each of them.</p>}
        {family.kids.length < MAX_KIDS && (
          <a href="/families/account/child/new" className="min-h-[44px] inline-flex items-center text-[15px] font-semibold text-teal-800 hover:text-teal-700">+ Add a child</a>
        )}
      </section>

      {undo.length > 0 && (
        <section className={CARD}>
          <h2 className="text-[16px] font-semibold text-text-dark mb-1">{removed.length === undo.length ? 'Recently removed' : 'You can still undo'}</h2>
          {undo.map((r) => (
            <div key={r.id} className="flex items-center gap-3 py-3 border-t border-cream-700 first-of-type:border-t-0">
              <p className="flex-1 min-w-0 text-[14.5px] leading-snug text-text-mid break-words">
                <span className="font-semibold text-text-dark">{r.label}</span> {r.text}
              </p>
              <button type="button" disabled={!!busy} onClick={() => restore(r.id, r.url, r.body)} aria-label={`${r.button}: ${r.label}`} className="shrink-0 min-h-[44px] px-4 rounded-pill bg-teal-800 text-white text-[14px] font-semibold hover:bg-teal-700 disabled:opacity-60">
                {busy === r.id ? 'One moment…' : r.button}
              </button>
            </div>
          ))}
          {restoreError && <ErrorNote>{restoreError}</ErrorNote>}
        </section>
      )}

      <section className={`${CARD} !pb-2`}>
        <h2 className="font-display text-[26px] font-normal text-text-dark mb-1.5">You</h2>
        {row('name', 'Name', [family.firstName, family.lastName].filter(Boolean).join(' ') || 'Not added yet', (
          <div className="grid grid-cols-2 gap-3">
            <label className={LABEL}>First name<input type="text" autoComplete="given-name" maxLength={40} value={form.first} onChange={set('first')} className={INPUT} /></label>
            <label className={LABEL}>Last name<input type="text" autoComplete="family-name" maxLength={60} value={form.last} onChange={set('last')} className={INPUT} /></label>
          </div>
        ))}
        {row('neighborhood', 'Neighborhood', family.neighborhood || 'Not added yet', (
          <label className={LABEL}>
            Neighborhood
            <select value={form.area} onChange={set('area')} className={INPUT}>
              <option value="">Prefer not to say</option>
              {NEIGHBORHOODS.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        ))}
        {row('email', 'Email', family.email, (
          <>
            <label className={LABEL}>New email<input type="email" autoComplete="email" value={form.email} onChange={set('email')} className={INPUT} /></label>
            {current}
          </>
        ))}
        {row('password', 'Password', 'Hidden', (
          <>
            {current}
            <label className={LABEL}>New password<input type="password" autoComplete="new-password" placeholder="At least 8 characters" value={form.next} onChange={set('next')} className={INPUT} /></label>
            <a href="/families/forgot-password" className="self-start min-h-[44px] inline-flex items-center text-[14px] font-medium text-teal-800 underline underline-offset-2">Forgot your current password?</a>
          </>
        ))}
      </section>

      <section className={`${CARD} flex flex-col gap-3`}>
        <h2 className="font-display text-[26px] font-normal text-text-dark">Change or cancel</h2>
        <p className="text-[15px] leading-relaxed text-text-mid">Your plans, a child, your emails or your whole account. You choose what goes and what stays.</p>
        <a href="/families/account/change" className="self-start min-h-[44px] inline-flex items-center px-5 rounded-pill border-[1.5px] border-cream-700 text-[14px] font-semibold text-teal-800 hover:border-teal-700">See your choices</a>
      </section>
    </Shell>
  );
}
