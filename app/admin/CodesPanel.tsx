'use client';

// /admin → Codes (approved mockup 2026-12-06, https://claude.ai/artifact/2u3q8eQwtnBnvg9HdvGNFf).
// A code turns Plus on for free until you end it here.

import { useCallback, useEffect, useState } from 'react';
import { usedText } from '@/lib/promo';

interface CodeUse {
  user_id: string;
  email: string | null;
  redeemed_at: string;
  ended_at: string | null;
}
interface Code {
  code: string;
  note: string | null;
  max_uses: number | null;
  open: boolean;
  created_at: string;
  uses: CodeUse[];
}

const card = 'bg-white rounded-2xl shadow-[0_2px_14px_rgba(13,92,110,0.08)] p-5 sm:p-6';
const input = 'min-h-[44px] rounded-xl border border-blue-grey-300 px-3 text-[15px] text-text-dark bg-white focus:outline-none focus:border-teal-800';
const pill = 'min-h-[40px] rounded-full px-4 text-[13px] font-medium border border-blue-grey-300 bg-white text-teal-800 hover:border-teal-700 disabled:opacity-50';
const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Los_Angeles' });

export default function CodesPanel({ onToast }: { onToast: (msg: string, ok: boolean) => void }) {
  const [codes, setCodes] = useState<Code[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [form, setForm] = useState({ code: '', note: '', max_uses: '' });
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [confirmEnd, setConfirmEnd] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/codes', { cache: 'no-store' });
    if (res.status === 401) { window.location.href = '/admin/login'; return; }
    const d = await res.json().catch(() => ({}));
    setMissing(!!d.tableMissing);
    setCodes(d.codes ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function post(key: string, body: Record<string, unknown>, okMsg: string) {
    setBusy(key);
    try {
      const res = await fetch('/api/admin/codes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const r = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(r.error || 'Failed');
      onToast(okMsg, true);
      await load();
      return true;
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Failed', false);
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function create() {
    const code = form.code.replace(/[\s-]/g, '').toUpperCase();
    const ok = await post('create', { action: 'create', code, note: form.note, max_uses: form.max_uses }, `Created ${code}`);
    if (ok) setForm({ code: '', note: '', max_uses: '' });
  }

  const toggle = (code: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(code)) n.delete(code);
      else n.add(code);
      return n;
    });

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-5">
      <div>
        <h2 className="font-display text-[36px] font-light text-teal-800 leading-tight">Codes</h2>
        <p className="text-[15px] text-text-mid">A code turns Plus on for free, with nothing to pay. It stays on until you end it here.</p>
      </div>

      {missing && (
        <div className="bg-warning-light border border-warning/40 rounded-xl px-4 py-3 text-sm text-warning-dark">
          Run <code>supabase/promo-codes.sql</code> in Supabase first.
        </div>
      )}

      <section className={`${card} space-y-4`}>
        <h3 className="font-display text-[26px] text-teal-800">New code</h3>
        <form
          className="flex flex-wrap items-end gap-3.5"
          onSubmit={(e) => { e.preventDefault(); create(); }}
        >
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-text-mid">
            Code
            <input
              value={form.code}
              onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
              placeholder="WINTERTEST"
              maxLength={32}
              autoCapitalize="characters"
              className={`${input} w-52 font-medium tracking-[0.06em]`}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-text-mid">
            Note (only you see it)
            <input value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} placeholder="December testers" maxLength={120} className={`${input} w-64`} />
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-text-mid">
            How many families can use it
            <input type="number" min={1} value={form.max_uses} onChange={(e) => setForm((f) => ({ ...f, max_uses: e.target.value }))} placeholder="No limit" className={`${input} w-36`} />
          </label>
          <button type="submit" disabled={!!busy || !form.code.trim()} className="min-h-[44px] rounded-full px-6 bg-teal-800 text-white text-[15px] font-semibold hover:bg-teal-700 disabled:opacity-50">
            {busy === 'create' ? 'Creating…' : 'Create code'}
          </button>
        </form>
        <p className="text-[13px] text-text-mid">Letters and numbers, no spaces. Families can type it in any case. Leave the number empty for no limit.</p>
      </section>

      <section className={`${card} space-y-3.5`}>
        <h3 className="font-display text-[26px] text-teal-800">Your codes</h3>
        {!codes ? (
          <p className="text-sm text-text-mid">Loading…</p>
        ) : codes.length === 0 ? (
          <p className="text-sm text-text-mid">No codes yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm border-collapse">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-text-mid">
                  <th className="py-2.5 px-2">Code</th>
                  <th className="py-2.5 px-2">Note</th>
                  <th className="py-2.5 px-2">Families</th>
                  <th className="py-2.5 px-2">Status</th>
                  <th className="py-2.5 px-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {codes.map((c) => {
                  const active = c.uses.filter((u) => !u.ended_at).length;
                  const shown = open.has(c.code);
                  return [
                    <tr key={c.code} className={`border-t border-cream-700 ${c.open ? '' : 'text-text-mid'}`}>
                      <td className="py-3.5 px-2 font-semibold tracking-[0.06em]">{c.code}</td>
                      <td className="py-3.5 px-2">{c.note ?? ''}</td>
                      <td className="py-3.5 px-2">{usedText(c.uses.length, c.max_uses)}</td>
                      <td className="py-3.5 px-2">
                        <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${c.open ? 'bg-success-light text-success-dark' : 'bg-blue-grey-100 text-teal-800'}`}>
                          {c.open ? 'Open' : 'Closed'}
                        </span>
                      </td>
                      <td className="py-3.5 px-2">
                        <div className="flex flex-wrap gap-2">
                          {c.uses.length > 0 && (
                            <button type="button" className={pill} onClick={() => toggle(c.code)}>
                              {shown ? 'Hide families' : 'Show families'}
                            </button>
                          )}
                          <button
                            type="button"
                            className={pill}
                            disabled={!!busy}
                            onClick={() => post(c.code + 'open', { action: c.open ? 'close' : 'reopen', code: c.code }, c.open ? `Closed ${c.code}` : `Reopened ${c.code}`)}
                          >
                            {c.open ? 'Close code' : 'Reopen'}
                          </button>
                          {active > 0 &&
                            (confirmEnd === c.code ? (
                              <span className="flex flex-wrap items-center gap-2">
                                <span className="text-[13px]">End Plus for {active} {active === 1 ? 'family' : 'families'}?</span>
                                <button
                                  type="button"
                                  className={`${pill} border-error/40 text-error-dark`}
                                  disabled={!!busy}
                                  onClick={async () => { setConfirmEnd(null); await post(c.code + 'end', { action: 'end', code: c.code }, `Plus ended for ${active}`); }}
                                >
                                  Yes, end Plus
                                </button>
                                <button type="button" className={pill} onClick={() => setConfirmEnd(null)}>Cancel</button>
                              </span>
                            ) : (
                              <button type="button" className={`${pill} border-error/40 text-error-dark`} disabled={!!busy} onClick={() => setConfirmEnd(c.code)}>
                                End Plus for all {active}
                              </button>
                            ))}
                        </div>
                      </td>
                    </tr>,
                    shown ? (
                      <tr key={c.code + '-uses'}>
                        <td colSpan={5} className="px-2 pb-3.5">
                          <div className="bg-cream-300 rounded-xl px-3.5 py-1.5">
                            {c.uses.map((u, i) => (
                              <div key={u.user_id} className={`flex flex-wrap justify-between items-center gap-2 py-2 ${i < c.uses.length - 1 ? 'border-b border-cream-700' : ''}`}>
                                <span>
                                  {u.email ?? 'No email on file'} · used {day(u.redeemed_at)} ·{' '}
                                  {u.ended_at ? (
                                    <span className="text-text-mid">Plus ended {day(u.ended_at)}</span>
                                  ) : (
                                    <span className="text-success-dark font-semibold">Plus on</span>
                                  )}
                                </span>
                                {u.ended_at ? (
                                  <button type="button" disabled={!!busy} className="min-h-[40px] px-3 text-[13px] text-teal-800 underline disabled:opacity-50" onClick={() => post(u.user_id + 'restore', { action: 'restore', code: c.code, user_id: u.user_id }, 'Plus is back on')}>
                                    Turn Plus back on
                                  </button>
                                ) : (
                                  <button type="button" disabled={!!busy} className="min-h-[40px] px-3 text-[13px] text-error-dark underline disabled:opacity-50" onClick={() => post(u.user_id + 'end', { action: 'end', code: c.code, user_id: u.user_id }, 'Plus ended for that family')}>
                                    End Plus
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ) : null,
                  ];
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-[13px] text-text-mid">
          Close code: no new families can use it; families who already did keep Plus. End Plus: those families go back to Free, and everything they saved stays.
        </p>
      </section>
    </div>
  );
}
