'use client';

// "Have a code?" under Your family (approved mockup 2026-12-06). Shown only to
// families without Plus; a good code turns Plus on and reloads the dashboard.

import { useState } from 'react';

export default function CodeBox() {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/families/promo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const r = await res.json().catch(() => ({}));
      if (res.status === 401) { window.location.href = '/families/login'; return; }
      if (!res.ok) throw new Error(r.error || 'Something went wrong. Please try again.');
      window.location.href = '/families/dashboard?plus=code';
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="self-start min-h-[44px] text-[14px] font-medium text-teal-800 underline underline-offset-2 hover:text-teal-700">
        Have a code?
      </button>
    );
  }

  return (
    <form
      className="flex flex-col gap-3 pt-3 border-t border-cream-700"
      onSubmit={(e) => { e.preventDefault(); if (code.trim() && !busy) submit(); }}
    >
      <label htmlFor="promo-code" className="text-[13px] font-semibold text-text-dark">Your code</label>
      <input
        id="promo-code"
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        maxLength={40}
        autoFocus
        className="h-12 rounded-[14px] border border-blue-grey-300 bg-cream-300 px-3.5 text-[16px] font-medium tracking-[0.06em] text-text-dark focus:outline-none focus:border-teal-800"
      />
      <div className="flex gap-2.5">
        <button type="submit" disabled={busy || !code.trim()} className="flex-1 min-h-[48px] rounded-pill bg-teal-800 text-white text-[15px] font-semibold hover:bg-teal-700 disabled:opacity-50">
          {busy ? 'Checking…' : 'Use code'}
        </button>
        <button type="button" onClick={() => { setOpen(false); setError(null); setCode(''); }} className="min-h-[48px] px-5 rounded-pill border border-blue-grey-300 bg-white text-[15px] font-medium text-text-mid">
          Cancel
        </button>
      </div>
      {error ? (
        <p role="alert" className="text-[14px] text-warning-dark bg-warning-light rounded-xl px-3 py-2.5">{error}</p>
      ) : (
        <p className="text-[13px] text-text-mid">Codes come from the Little Sound team.</p>
      )}
    </form>
  );
}
