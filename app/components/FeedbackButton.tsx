'use client';

// "Share feedback" on every page while we test (approved mockup 2027-01-01,
// https://claude.ai/artifact/Kvik2BqNRQFx34Pdrfaw71). Shown only when the
// switch in /admin → Feedback is on. What's typed stays until it's sent.

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { FEEDBACK_KINDS, NAME_MAX, NOTE_MAX, showsFeedback, type FeedbackKind } from '@/lib/feedback';

const field = 'w-full rounded-[12px] border-[1.5px] border-cream-700 bg-white px-4 text-[16px] font-normal text-text-dark focus:outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/20';
const primary = 'min-h-[52px] rounded-pill bg-teal-700 text-white text-[16px] font-semibold hover:bg-teal-800 transition-colors disabled:opacity-60';

export default function FeedbackButton() {
  const pathname = usePathname() ?? '/';
  const [on, setOn] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [view, setView] = useState<'closed' | 'form' | 'sent'>('closed');
  const [kind, setKind] = useState<FeedbackKind | null>(null);
  const [note, setNote] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const wasOpen = useRef(false);
  const shown = on && showsFeedback(pathname);

  // Without the site password this leads to /unlock, which isn't JSON: stay hidden.
  function check() {
    return fetch('/api/feedback', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => { setOn(d.on === true); setSignedIn(d.signedIn === true); })
      .catch(() => {});
  }
  useEffect(() => { check(); }, []);

  // Room under the footer links on phones, so the button never covers them (globals.css).
  useEffect(() => {
    document.documentElement.toggleAttribute('data-feedback', shown);
  }, [shown]);

  useEffect(() => {
    if (view !== 'closed') title.current?.focus();
    else if (wasOpen.current) button.current?.focus();
    wasOpen.current = view !== 'closed';
  }, [view]);

  useEffect(() => {
    if (view === 'closed') return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setView('closed'); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view]);

  if (!shown) return null;

  async function send() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, note, name, page: pathname, device: window.innerWidth < 768 ? 'phone' : 'computer' }),
      });
      const r = await res.json().catch(() => ({}));
      if (!res.ok || !r.success) throw new Error(r.error || '');
      setKind(null);
      setNote('');
      setView('sent');
    } catch (e) {
      const said = e instanceof Error && !(e instanceof TypeError) ? e.message : '';
      setError(said || 'That didn’t send. Your note is still here, so please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (view === 'closed') {
    return (
      <button
        ref={button}
        type="button"
        onClick={() => { setError(null); setView('form'); check(); }}
        className="fixed right-4 bottom-6 sm:right-6 z-40 min-h-[48px] px-5 inline-flex items-center gap-2 rounded-pill border-2 border-white bg-teal-700 text-white text-[16px] font-medium shadow-lg hover:bg-teal-800 transition-colors"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 5h16v11H11l-4 4v-4H4z" />
        </svg>
        Share feedback
      </button>
    );
  }

  return (
    <>
      <div className="sm:hidden fixed inset-0 z-[60] bg-teal-900/60" aria-hidden="true" onClick={() => setView('closed')} />
      <div
        role="dialog"
        aria-labelledby="feedback-title"
        className="fixed z-[61] inset-x-0 bottom-0 max-h-[92dvh] overflow-y-auto rounded-t-[28px] bg-cream-300 px-6 pt-6 pb-8 flex flex-col gap-4 font-body text-text-dark shadow-xl sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[380px] sm:max-h-[calc(100dvh-96px)] sm:rounded-[28px] sm:border sm:border-cream-700 sm:pb-6"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="feedback-title" ref={title} tabIndex={-1} className="font-display text-[30px] font-medium leading-tight focus:outline-none">
            {view === 'sent' ? 'Got it. Thank you!' : 'How is it going?'}
          </h2>
          <button type="button" aria-label="Close" onClick={() => setView('closed')} className="w-11 h-11 -mr-2 shrink-0 flex items-center justify-center rounded-full hover:bg-cream-500">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {view === 'sent' ? (
          <>
            <p role="status" className="text-[16px] text-text-mid">Your note is on its way to Kelly and Evan. Spot something else? Send as many as you like.</p>
            <button type="button" className={primary} onClick={() => setView('closed')}>Keep exploring</button>
            <button type="button" className="min-h-[48px] text-[16px] font-medium text-teal-800 underline underline-offset-2" onClick={() => setView('form')}>Send another note</button>
          </>
        ) : (
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <div role="group" aria-label="What kind of feedback?" className="flex flex-col gap-2">
              {FEEDBACK_KINDS.map((k) => (
                <button
                  key={k.key}
                  type="button"
                  aria-pressed={kind === k.key}
                  onClick={() => { setError(null); setKind(kind === k.key ? null : k.key); }}
                  className={`min-h-[48px] px-5 rounded-pill border-[1.5px] text-left text-[16px] font-medium transition-colors ${
                    kind === k.key ? 'bg-teal-800 border-teal-800 text-white' : 'bg-white border-cream-700 hover:border-teal-700'
                  }`}
                >
                  {k.label}
                </button>
              ))}
            </div>
            <label className="flex flex-col gap-1.5 text-[16px] font-medium">
              Tell us more
              <textarea rows={3} maxLength={NOTE_MAX} value={note} onChange={(e) => { setError(null); setNote(e.target.value); }} className={`${field} py-3 resize-none`} />
            </label>
            {!signedIn && (
              <label className="flex flex-col gap-1.5 text-[16px] font-medium">
                Your name
                <input type="text" autoComplete="given-name" maxLength={NAME_MAX} value={name} onChange={(e) => setName(e.target.value)} className={`${field} min-h-[48px]`} />
              </label>
            )}
            {error && <p role="alert" className="text-[15px] text-error-dark bg-error-light rounded-[12px] px-4 py-3">{error}</p>}
            <button type="submit" disabled={busy} className={primary}>{busy ? 'Sending…' : 'Send'}</button>
            <p className="text-center text-[14px] text-text-mid">
              {signedIn ? 'We’ll see your name and which page you were on.' : 'We’ll see which page you were on.'}
            </p>
          </form>
        )}
      </div>
    </>
  );
}
