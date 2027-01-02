'use client';

// /admin → Feedback: testers' notes, and the switch for the button (approved
// mockup 2027-01-01, https://claude.ai/artifact/Kvik2BqNRQFx34Pdrfaw71).

import { useCallback, useEffect, useState } from 'react';
import { FEEDBACK_KINDS, pageName, shortKind } from '@/lib/feedback';

interface Note {
  id: string;
  who: string | null;
  kind: string | null;
  note: string;
  page: string;
  device: string;
  created_at: string;
  done_at: string | null;
}

const TAG: Record<string, string> = {
  like: 'bg-success-light text-success-dark',
  confusing: 'bg-warning-light text-warning-dark border border-warning/40',
  missing: 'bg-blue-grey-100 text-teal-800',
};
const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Los_Angeles' });

export default function FeedbackPanel({ onToast }: { onToast: (msg: string, ok: boolean) => void }) {
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [on, setOn] = useState(false);
  const [missing, setMissing] = useState(false);
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/feedback', { cache: 'no-store' });
    if (res.status === 401) { window.location.href = '/admin/login'; return; }
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { onToast(d.error || 'Could not load the feedback. Please refresh.', false); return; }
    setMissing(!!d.tableMissing);
    setOn(!!d.on);
    setNotes(d.notes ?? []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { load(); }, [load]);

  async function post(body: Record<string, unknown>, okMsg: string) {
    setBusy(true);
    try {
      const res = await fetch('/api/admin/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const r = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(r.error || 'Failed');
      onToast(okMsg, true);
      await load();
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Failed', false);
    } finally {
      setBusy(false);
    }
  }

  const all = notes ?? [];
  const open = all.filter((n) => !n.done_at);
  const filters = [
    { key: 'all', label: 'All', items: open },
    ...FEEDBACK_KINDS.map((k) => ({ key: k.key as string, label: k.short, items: open.filter((n) => n.kind === k.key) })),
    { key: 'done', label: 'Done', items: all.filter((n) => n.done_at) },
  ];
  const list = filters.find((f) => f.key === filter)?.items ?? [];

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="font-display text-[36px] font-light text-teal-800 leading-tight">Feedback</h2>
        {notes && !missing && (
          <label className="flex items-center gap-2.5 min-h-[44px] text-[15px] font-medium text-text-dark">
            <input
              type="checkbox"
              checked={on}
              disabled={busy}
              onChange={(e) => post({ action: 'switch', on: e.target.checked }, e.target.checked ? 'The button is on the site' : 'The button is hidden')}
              className="w-5 h-5 accent-teal-700"
            />
            Show the button on the site
          </label>
        )}
      </div>

      {missing && (
        <div className="bg-warning-light border border-warning/40 rounded-xl px-4 py-3 text-sm text-warning-dark">
          Run <code>supabase/feedback.sql</code> in Supabase first.
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {filters.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={`min-h-[44px] px-4 rounded-full border text-[15px] font-medium ${
              filter === f.key ? 'bg-teal-800 border-teal-800 text-white' : 'bg-white border-blue-grey-300 text-teal-800 hover:border-teal-700'
            }`}
          >
            {f.label} {f.items.length}
          </button>
        ))}
      </div>

      {!notes ? (
        <p className="text-sm text-text-mid">Loading…</p>
      ) : list.length === 0 ? (
        <p className="text-[15px] text-text-mid">{all.length === 0 ? 'No notes yet. They show up here as testers send them.' : 'Nothing here.'}</p>
      ) : (
        <ul className="space-y-4">
          {list.map((n) => (
            <li key={n.id} className="bg-white rounded-2xl shadow-[0_2px_14px_rgba(13,92,110,0.08)] p-5 flex flex-wrap items-center gap-x-6 gap-y-3">
              <div className="flex-1 basis-[260px] min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <span className={`text-[13px] font-semibold px-3 py-1 rounded-full ${TAG[n.kind ?? ''] ?? 'bg-cream-500 text-text-mid'}`}>{shortKind(n.kind)}</span>
                  <span className="text-[14px] text-text-mid break-words min-w-0">{n.who ?? 'No name'}, on {pageName(n.page)}, {n.device}, {when(n.created_at)}</span>
                </div>
                {n.note && <p className="text-[16px] text-text-dark whitespace-pre-wrap break-words">{n.note}</p>}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => post({ action: n.done_at ? 'reopen' : 'done', id: n.id }, n.done_at ? 'Reopened' : 'Marked done')}
                className="min-h-[44px] rounded-full px-5 text-[15px] font-medium border border-teal-700 text-teal-800 hover:bg-teal-100 disabled:opacity-50"
              >
                {n.done_at ? 'Reopen' : 'Mark done'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
