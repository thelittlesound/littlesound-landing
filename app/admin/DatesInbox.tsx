'use client';

// Agent tab → dates waiting for review (approved mockup 2027-01-01,
// https://claude.ai/artifact/6g16174qX5FndaLu2y9LNX). "Ready to approve" comes
// ticked and goes live in one click; "Kept back" is grouped by what's
// wrong and needs nothing from anyone. Below: the publish-without-asking switch and what it published.

import { useMemo, useState } from 'react';
import type { DateItem } from '@/lib/activity-dates';
import { describeItem } from '@/lib/date-agent-logic';
import { LOOK_GROUPS, dateInQuote, isLeftOut, lookReason } from '@/lib/draft-review';

export interface Draft {
  id: string;
  activityId: string;
  title: string;
  business: string;
  createdAt: string;
  items: DateItem[];
  warnings: string[];
  reason: string | null;
  sourceUrls: string[];
  current: DateItem[];
}
export interface AutoPublished {
  activityId: string;
  title: string;
  business: string;
  at: string;
  url: string | null;
  items: DateItem[];
}

const SHOWN = 3;
const btnPrimary = 'bg-teal-800 text-white rounded-full px-5 min-h-[44px] text-sm font-semibold hover:bg-teal-700 disabled:opacity-50';
const btnSecondary = 'border border-blue-grey-300 bg-white text-teal-800 rounded-full px-5 min-h-[44px] text-sm font-medium hover:border-teal-700 disabled:opacity-50';
const card = 'bg-white rounded-2xl border border-cream-700 p-5';
const box = 'mt-0.5 w-[22px] h-[22px] shrink-0 accent-teal-800 cursor-pointer';
const safeUrl = (u: string | null | undefined) => (u && /^https?:\/\//i.test(u) ? u : null);
const site = (u: string) => u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function Dates({ items, today, all }: { items: DateItem[]; today: string; all: boolean }) {
  if (!items.length) return <p className="text-sm text-text-mid">No dates</p>;
  const list = all ? items : items.slice(0, SHOWN);
  return (
    <ul className="text-sm text-text-dark space-y-0.5">
      {list.map((i, k) => <li key={k}>{describeItem(i, today)}</li>)}
      {items.length > list.length && <li className="text-text-mid">and {items.length - list.length} more</li>}
    </ul>
  );
}

export default function DatesInbox({
  drafts,
  autoPublished,
  autoPublish,
  today,
  disabled,
  onToast,
  reload,
}: {
  drafts: Draft[];
  autoPublished: AutoPublished[];
  autoPublish: boolean;
  today: string;
  /** The agent is running: its results would change under the list. */
  disabled: boolean;
  onToast: (msg: string, ok: boolean) => void;
  reload: () => void;
}) {
  const [skip, setSkip] = useState<Set<string>>(new Set()); // unticked Ready rows
  const [picked, setPicked] = useState<Set<string>>(new Set()); // ticked Needs-a-look rows
  const [open, setOpen] = useState<Set<string>>(new Set()); // rows showing every detail
  const [shut, setShut] = useState<Set<string>>(new Set(LOOK_GROUPS.map((g) => g.key))); // closed groups: optional reading
  const [showPublished, setShowPublished] = useState(false);
  const [bulk, setBulk] = useState<{ done: number; total: number } | null>(null);
  const [saving, setSaving] = useState(false);

  const rows = useMemo(() => drafts.map((d) => ({ d, look: lookReason(d) })), [drafts]);
  const ready = rows.filter((r) => !r.look).map((r) => r.d);
  const look = rows.filter((r) => r.look);
  const ticked = ready.filter((d) => !skip.has(d.id));
  const chosen = look.filter((r) => picked.has(r.d.id)).map((r) => r.d);
  const publishable = chosen.filter((d) => d.items.length > 0);
  const busy = disabled || !!bulk || saving;

  const flip = (set: typeof setSkip, id: string) =>
    set((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  // Three at a time through the same endpoint as a single approval.
  async function runBulk(list: Draft[], action: 'approve' | 'dismiss') {
    if (!list.length) return;
    setBulk({ done: 0, total: list.length });
    let next = 0, ok = 0, failed = 0, signedOut = false;
    const worker = async () => {
      while (!signedOut && next < list.length) {
        const d = list[next++];
        try {
          const res = await fetch(`/api/admin/agent/drafts/${d.id}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action }),
          });
          if (res.status === 401) signedOut = true;
          else if (res.ok) ok += 1;
          else if (res.status !== 409) failed += 1; // 409 = already handled
        } catch {
          failed += 1;
        }
        setBulk((b) => (b ? { ...b, done: b.done + 1 } : b));
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    setBulk(null);
    setPicked(new Set());
    onToast(
      signedOut
        ? 'Signed out: sign in again to finish'
        : `${action === 'approve' ? 'Published dates for' : 'Dismissed'} ${plural(ok, 'listing')}${failed ? ` · ${failed} failed (still in the list)` : ''}`,
      !signedOut && failed === 0
    );
    reload();
  }

  async function send(url: string, method: string, body: unknown, okMsg: string) {
    setSaving(true);
    try {
      const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (res.status === 401) { window.location.href = '/admin/login'; return; }
      const r = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(r.error || 'Failed');
      onToast(okMsg, true);
      reload();
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Failed', false);
    } finally {
      setSaving(false);
    }
  }

  function row(d: Draft, why: string | null, on: boolean, toggle: () => void) {
    const all = open.has(d.id);
    const url = safeUrl(d.sourceUrls[0]);
    // A Ready row still shows what the agent flagged, so nothing is hidden.
    const flagged = !why && d.reason?.startsWith('The AI flagged: ') ? d.reason.slice(16) : null;
    const line = why ?? (flagged && !isLeftOut(flagged) ? flagged : null);
    const notes = d.warnings.filter((w) => w !== line && !isLeftOut(w));
    const noDate = !why && d.items.some((i) => !dateInQuote(i));
    return (
      <li key={d.id} className="flex items-start gap-3.5 border-t border-cream-700 py-3">
        <input type="checkbox" checked={on} onChange={toggle} disabled={busy} aria-label={`Select ${d.title}, ${d.business}`} className={box} />
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            <div className="flex-1 basis-[260px] min-w-0">
              <p className="text-[15px] font-semibold text-text-dark leading-snug">{d.title}</p>
              <p className="text-sm text-text-mid">
                {url ? <a href={url} target="_blank" rel="noopener noreferrer" className="text-teal-700 underline">{d.business}</a> : d.business}
              </p>
            </div>
            <div className="flex-1 basis-[300px] min-w-0 space-y-1">
              {line && <p className="text-sm text-warning-dark">{line}</p>}
              <Dates items={d.items} today={today} all={all} />
              {noDate && <p className="text-[13px] text-warning-dark">The quoted wording leaves out at least one date. Worth opening the page.</p>}
            </div>
          </div>
          {all && (
            <div className="mt-2 rounded-xl bg-cream-300 border border-cream-700 px-4 py-3 text-sm text-text-mid space-y-2">
              <div>
                <p className="font-semibold text-text-dark">Live now</p>
                {d.current.length ? <Dates items={d.current} today={today} all /> : <p>Nothing</p>}
              </div>
              {notes.length > 0 && (
                <div>
                  <p className="font-semibold text-text-dark">The agent&apos;s notes</p>
                  <ul className="list-disc pl-5 space-y-0.5">{notes.map((w, i) => <li key={i}>{w}</li>)}</ul>
                </div>
              )}
              <p className="break-words">
                Read from:{' '}
                {d.sourceUrls.filter(safeUrl).map((u, i) => (
                  <a key={u + i} href={u} target="_blank" rel="noopener noreferrer" className="text-teal-700 underline break-all">{i ? ', ' : ''}{site(u)}</a>
                ))}
              </p>
              <p>To fix a date first, edit this listing in the Dates tab.</p>
            </div>
          )}
          <button type="button" onClick={() => flip(setOpen, d.id)} aria-expanded={all} className="min-h-[44px] text-sm font-medium text-teal-700 hover:text-teal-800">
            {all ? 'Hide details' : 'Details'}
          </button>
        </div>
      </li>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl font-light text-teal-800">Dates waiting for you</h2>
          <p className="text-sm text-text-mid">
            {drafts.length === 0 ? 'Nothing waiting right now.' : `${ready.length} ready to approve together.${look.length ? ` ${plural(look.length, 'listing')} kept back.` : ''}`}
          </p>
        </div>
        {bulk && <p role="status" className="text-sm text-teal-800 font-medium">Working… {bulk.done} of {bulk.total}</p>}
      </div>

      {ready.length > 0 && (
        <div className={card}>
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4">
            <div className="flex-1 basis-[300px] min-w-0">
              <h3 className="text-lg font-semibold text-text-dark">Ready to approve ({ready.length})</h3>
              <p className="text-sm text-text-mid">Every date came from wording on their site, and nothing we check for looks wrong. Untick any you don&apos;t want.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => setSkip(ticked.length === ready.length ? new Set(ready.map((d) => d.id)) : new Set())} className={btnSecondary}>
                {ticked.length === ready.length ? 'Untick all' : 'Tick all'}
              </button>
              <button type="button" disabled={busy || !ticked.length} onClick={() => runBulk(ticked, 'approve')} className={btnPrimary}>Approve {ticked.length}</button>
            </div>
          </div>
          <ul>{ready.map((d) => row(d, null, !skip.has(d.id), () => flip(setSkip, d.id)))}</ul>
        </div>
      )}

      {look.length > 0 && (
        <div className={card}>
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4">
            <div className="flex-1 basis-[300px] min-w-0">
              <h3 className="text-lg font-semibold text-text-dark">Kept back ({look.length})</h3>
              <p className="text-sm text-text-mid">Optional. Something looks wrong on their site, so families don&apos;t see these dates. The agent checks again when the site changes.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy || !chosen.length} onClick={() => runBulk(chosen, 'dismiss')} className={btnSecondary}>Dismiss {chosen.length}</button>
              <button type="button" disabled={busy || !publishable.length} onClick={() => runBulk(publishable, 'approve')} className={btnPrimary}>Approve {publishable.length}</button>
            </div>
          </div>
          {LOOK_GROUPS.map((g) => {
            const list = look.filter((r) => r.look!.group === g.key);
            if (!list.length) return null;
            const closed = shut.has(g.key);
            return (
              <div key={g.key} className="border-t border-cream-700">
                <button type="button" aria-expanded={!closed} onClick={() => flip(setShut, g.key)} className="w-full min-h-[52px] flex items-center justify-between gap-3 text-left text-teal-800">
                  <span className="text-base font-semibold">{g.label} ({list.length})</span>
                  <span className="text-sm font-medium">{closed ? 'Show' : 'Hide'}</span>
                </button>
                {!closed && <ul>{list.map((r) => row(r.d, r.look!.why, picked.has(r.d.id), () => flip(setPicked, r.d.id)))}</ul>}
              </div>
            );
          })}
        </div>
      )}

      <div className="bg-teal-800 text-white rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-semibold">Publish without asking</h3>
          <label className="flex items-center gap-2.5 min-h-[44px] text-[15px] font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={autoPublish}
              disabled={busy}
              onChange={(e) => send('/api/admin/agent', 'POST', { on: e.target.checked }, e.target.checked ? 'Dates that pass every check will publish on their own' : 'New dates will wait for you')}
              className="w-5 h-5 accent-gold"
            />
            {autoPublish ? 'On' : 'Off'}
          </label>
        </div>
        <p className="text-sm">New dates go live on their own only when all four are true:</p>
        <ul className="list-disc pl-5 text-sm space-y-1">
          <li>the wording behind every date is on the provider&apos;s page, word for word</li>
          <li>the year is on the page, or the weekdays only fit that year</li>
          <li>the agent raised no doubts about the dates it kept</li>
          <li>you haven&apos;t set that listing&apos;s dates by hand</li>
        </ul>
        {autoPublished.length > 0 && (
          <button type="button" aria-expanded={showPublished} onClick={() => setShowPublished((v) => !v)} className="min-h-[44px] rounded-full border border-white/60 px-5 text-sm font-semibold hover:bg-white/10">
            {showPublished ? 'Hide the list' : `See what published in the last 14 days (${autoPublished.length})`}
          </button>
        )}
      </div>

      {showPublished && autoPublished.length > 0 && (
        <div className={card}>
          <h3 className="text-lg font-semibold text-text-dark">Published without asking ({autoPublished.length})</h3>
          <p className="text-sm text-text-mid pb-3">Newest first. Taking dates down leaves the listing on Discover without dates until its site changes.</p>
          <ul>
            {autoPublished.map((p) => {
              const url = safeUrl(p.url);
              return (
                <li key={p.activityId} className="flex flex-wrap items-start gap-x-5 gap-y-2 border-t border-cream-700 py-3">
                  <div className="flex-1 basis-[240px] min-w-0">
                    <p className="text-[15px] font-semibold text-text-dark leading-snug">{p.title}</p>
                    <p className="text-sm text-text-mid">
                      {url ? <a href={url} target="_blank" rel="noopener noreferrer" className="text-teal-700 underline">{p.business}</a> : p.business}
                      {' · '}
                      {new Date(p.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Los_Angeles' })}
                    </p>
                  </div>
                  <div className="flex-1 basis-[260px] min-w-0"><Dates items={p.items} today={today} all={false} /></div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => send(`/api/admin/dates/${encodeURIComponent(p.activityId)}`, 'PUT', { items: [], sourceUrl: '' }, `Took down the dates for ${p.title}`)}
                    className={btnSecondary}
                  >
                    Take down
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
