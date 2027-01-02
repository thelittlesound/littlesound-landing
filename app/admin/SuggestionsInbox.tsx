'use client';

// Agent tab → suggested new listings (approved mockup 2026-12-04,
// https://claude.ai/artifact/LDH4Lye6xLQUjbpXJBk32N).
// "Ready to add": where it runs and ages both came from the provider's own
// site; one click adds every ticked row. "Needs a look": the reason, the fix
// fields, and Add / Hold / Dismiss. Held ones wait in their own box.

import { useMemo, useState } from 'react';
import { type DateItem } from '@/lib/activity-dates';
import { describeItem } from '@/lib/date-agent-logic';
import { CATEGORY_NAMES } from '@/lib/categories';
import { NEIGHBORHOOD_CHOICES } from '@/lib/discovery-logic';
import { AREA_ORDER, REASONS, REASON_LABEL, agesText, reviewReasons, suggestionArea, type Reason } from '@/lib/review-inbox';

export interface Suggestion {
  id: string;
  business: string | null;
  title: string;
  category: string | null;
  subcategory?: string | null;
  age_min: number | null;
  age_max: number | null;
  price: number | null;
  price_unit: string | null;
  description: string | null;
  website: string | null;
  neighborhood: string | null;
  items: DateItem[];
  found_on?: string | null;
  level?: string | null;
  serves?: string | null;
  source_url?: string | null;
  status?: string;
  /** Ages in the provider's words ("Kids and teens"); age_min/age_max are the range behind them. */
  ages_note?: string | null;
  /** Area buckets: the places its site names. */
  area_note?: string | null;
  /** What the second look found (lib/second-look.ts), one line per fact. */
  second_look?: string | null;
  second_look_at?: string | null;
  auto_added?: boolean | null;
  added_activity_id?: string | null;
  reviewed_at?: string | null;
}

type Edit = { category?: string; neighborhood?: string; age_min?: string; age_max?: string };
const SHOW_READY = 30;

const btnPrimary = 'bg-teal-800 text-white rounded-full px-5 min-h-[44px] text-sm font-semibold hover:bg-teal-700 disabled:opacity-50';
const btnSecondary = 'border border-blue-grey-300 bg-white text-teal-800 rounded-full px-5 min-h-[44px] text-sm font-medium hover:border-teal-700 disabled:opacity-50';
const btnQuiet = 'border border-blue-grey-300 bg-white text-text-mid rounded-full px-5 min-h-[44px] text-sm font-medium hover:border-teal-700 disabled:opacity-50';
const chipWarn = 'bg-warning-light text-warning-dark';
const chipInfo = 'bg-blue-grey-100 text-teal-800';

const site = (u: string | null | undefined) => (u ? u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') : '');
const host = (u: string) => site(u).split('/')[0];
const cost = (s: Suggestion) => (s.price != null ? `$${s.price}${s.price_unit ? ` / ${s.price_unit}` : ''}` : null);
const kind = (s: Suggestion) => [s.category, s.subcategory].filter(Boolean).join(' · ');
/** Ages as the card shows them: their words ("per icodeschool.com") or the stated range. */
const agesOf = (s: Suggestion) => (s.ages_note ? (s.ages_note === 'All ages' ? 'All ages' : `“${s.ages_note}”`) : agesText(s.age_min, s.age_max));
/** Worth a second look: place or ages missing, and not looked at yet. */
const canLook = (s: Suggestion, reasons: Reason[]) => !s.second_look_at && (reasons.includes('location') || reasons.includes('ages'));

export default function SuggestionsInbox({
  suggestions,
  autoAdded = [],
  autoSkipped = [],
  today,
  onToast,
  reload,
}: {
  suggestions: Suggestion[];
  /** Added automatically in the last 30 days (Undo log). */
  autoAdded?: Suggestion[];
  /** Skipped by the rules in the last 30 days. */
  autoSkipped?: Suggestion[];
  today: string;
  onToast: (msg: string, ok: boolean) => void;
  reload: () => void;
}) {
  const [area, setArea] = useState<string | null>(null);
  const [skip, setSkip] = useState<Set<string>>(new Set()); // unticked Ready rows
  const [moreReady, setMoreReady] = useState(false);
  const [showHeld, setShowHeld] = useState(false);
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [acting, setActing] = useState<string | null>(null);
  const [bulk, setBulk] = useState<{ done: number; total: number } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [looking, setLooking] = useState<{ done: number; total: number; added: number } | null>(null);
  const [showAllAuto, setShowAllAuto] = useState(false);
  const [showSkipped, setShowSkipped] = useState(false);
  const [showLook, setShowLook] = useState(false);
  const setEdit = (id: string, field: keyof Edit, value: string) => setEdits((all) => ({ ...all, [id]: { ...all[id], [field]: value } }));

  const rows = useMemo(
    () => suggestions.map((s) => ({ s, area: suggestionArea(s.found_on), reasons: reviewReasons(s), held: s.status === 'held' })),
    [suggestions]
  );
  const areas = AREA_ORDER.map((a) => ({ a, n: rows.filter((r) => r.area === a && !r.held).length })).filter((x) => x.n > 0);
  const inArea = rows.filter((r) => !area || r.area === area);
  const ready = inArea.filter((r) => !r.held && r.reasons.length === 0);
  const look = inArea.filter((r) => !r.held && r.reasons.length > 0);
  const held = inArea.filter((r) => r.held);
  const needsCategory = (s: Suggestion) => !s.category && !edits[s.id]?.category;
  const ticked = ready.filter((r) => !skip.has(r.s.id) && !needsCategory(r.s));
  const busy = !!acting || !!bulk || !!looking;

  // The second look (lib/second-look.ts): one step per call, up to two per
  // suggestion (place, then ages), two suggestions at a time.
  async function secondLook(id: string): Promise<{ ok: boolean; added?: string; note?: string; error?: string; signedOut?: boolean }> {
    let last: { ok: boolean; added?: string; note?: string; error?: string; signedOut?: boolean } = { ok: false };
    for (let step = 0; step < 2; step++) {
      const res = await fetch('/api/admin/agent/second-look', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) });
      if (res.status === 401) return { ok: false, signedOut: true };
      const r = await res.json().catch(() => ({}));
      last = { ok: res.ok, added: r.added, note: r.note, error: r.error };
      if (!res.ok || !r.more) break;
    }
    return last;
  }
  async function lookOne(s: Suggestion) {
    setActing(s.id + 'look');
    try {
      const r = await secondLook(s.id);
      if (r.signedOut) { window.location.href = '/admin/login'; return; }
      if (!r.ok) throw new Error(r.error || 'Failed');
      onToast(r.added ? `Added "${s.title}" automatically` : r.note || 'Done', true);
      reload();
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Failed', false);
    } finally {
      setActing(null);
    }
  }
  // Settle everything the rules can, then have the agent read the rest.
  async function sortAll() {
    setActing('sort');
    let ids: string[] = [];
    try {
      const res = await fetch('/api/admin/agent/sort', { method: 'POST' });
      if (res.status === 401) { window.location.href = '/admin/login'; return; }
      const r = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(r.error || 'Failed');
      ids = r.toRead ?? [];
      onToast(`${r.added} added · ${r.skipped} skipped · ${r.held} held${ids.length ? ` · reading ${ids.length} more sites` : ''}`, true);
      reload();
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Failed', false);
    } finally {
      setActing(null);
    }
    if (ids.length) await lookAll(ids);
  }
  async function lookAll(ids: string[]) {
    setLooking({ done: 0, total: ids.length, added: 0 });
    let next = 0, added = 0, failed = 0, signedOut = false;
    const worker = async () => {
      while (!signedOut && next < ids.length) {
        const r = await secondLook(ids[next++]).catch(() => ({ ok: false } as { ok: boolean; added?: string; signedOut?: boolean }));
        if (r.signedOut) signedOut = true;
        else if (r.added) added += 1;
        else if (!r.ok) failed += 1;
        setLooking((l) => (l ? { ...l, done: l.done + 1, added } : l));
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    setLooking(null);
    onToast(signedOut ? 'Signed out: sign in again to finish' : `Second look done: ${added} added automatically${failed ? ` · ${failed} couldn't be read` : ''}`, !signedOut);
    reload();
  }

  async function post(id: string, action: string, withEdits = false) {
    const res = await fetch(`/api/admin/agent/suggestions/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(withEdits && edits[id] ? { action, edits: edits[id] } : { action }),
    });
    const r = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, error: r.error as string | undefined };
  }

  async function act(id: string, action: string, okMsg: string) {
    setActing(id + action);
    try {
      const r = await post(id, action, action === 'add');
      if (r.status === 401) { window.location.href = '/admin/login'; return; }
      if (!r.ok) throw new Error(r.error || 'Failed');
      onToast(okMsg, true);
      reload();
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Failed', false);
    } finally {
      setActing(null);
    }
  }

  // Ticked Ready rows (or Clear: every suggestion in view), 3 at a time,
  // through the same endpoint as a single click (it claims each one first,
  // so nothing is added twice).
  async function runBulk(ids: string[], action: 'add' | 'clear') {
    setConfirmClear(false);
    setBulk({ done: 0, total: ids.length });
    let next = 0, ok = 0, failed = 0, signedOut = false;
    const worker = async () => {
      while (!signedOut && next < ids.length) {
        const id = ids[next++];
        try {
          const r = await post(id, action, action === 'add');
          if (r.status === 401) signedOut = true;
          else if (r.ok) ok += 1;
          else if (r.status !== 409) failed += 1; // 409 = already handled
        } catch {
          failed += 1;
        }
        setBulk((b) => (b ? { ...b, done: b.done + 1 } : b));
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    setBulk(null);
    onToast(
      signedOut
        ? 'Signed out: sign in again to finish'
        : `${action === 'add' ? 'Added' : 'Cleared'} ${ok} suggestion${ok === 1 ? '' : 's'}${action === 'add' ? ' to Discover' : ''}${failed ? ` · ${failed} failed (still in the list)` : ''}`,
      !signedOut && failed === 0
    );
    reload();
  }

  const toggle = (id: string) =>
    setSkip((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const allTicked = ready.length > 0 && ticked.length === ready.length;

  const pill = (label: string, n: number, value: string | null) => {
    const on = area === value;
    return (
      <button
        key={label}
        type="button"
        onClick={() => setArea(value)}
        aria-pressed={on}
        className={`rounded-full px-4 min-h-[44px] text-sm border ${on ? 'bg-teal-800 border-teal-800 text-white font-semibold' : 'bg-white border-blue-grey-300 text-teal-800 font-medium hover:border-teal-700'}`}
      >
        {label} {n}
      </button>
    );
  };

  const total = rows.filter((r) => !r.held).length;
  const heldAll = rows.length - total;

  return (
    <div className="space-y-5">
      <datalist id="ls-neighborhoods">
        {NEIGHBORHOOD_CHOICES.map((n) => <option key={n} value={n} />)}
      </datalist>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl font-light text-teal-800">Suggested new listings</h2>
          <p className="text-sm text-text-mid">
            {total} waiting{heldAll ? ` · ${heldAll} held` : ''}. Every fact comes from the provider&apos;s own site.
            Adding one puts it on Discover (claimable by the provider later), and the date agent then reads its site for dates.
          </p>
        </div>
        {bulk && <p className="text-sm text-teal-800 font-medium">Working… {bulk.done} of {bulk.total}</p>}
        {looking && <p className="text-sm text-teal-800 font-medium">Second look… {looking.done} of {looking.total} · {looking.added} added</p>}
      </div>

      {areas.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by area">
          {pill('All', total, null)}
          {areas.map(({ a, n }) => pill(a, n, a))}
        </div>
      )}

      {total === 0 && !held.length && <p className="text-sm text-text-mid">None right now.</p>}

      {/* Added automatically (approved mockup 2026-12-06) */}
      {autoAdded.length > 0 && (
        <section className="bg-white rounded-2xl shadow-[0_2px_14px_rgba(13,92,110,0.08)] p-5 sm:p-7 space-y-3">
          <div>
            <h3 className="font-display text-2xl text-teal-800">Added automatically · {autoAdded.length}</h3>
            <p className="text-sm text-text-mid">Every fact came from their own site, so these went live by themselves (last 30 days). If their site gives no ages, Discover says so. Undo takes one off Discover and holds it.</p>
          </div>
          <ul className="divide-y divide-cream-700">
            {(showAllAuto ? autoAdded : autoAdded.slice(0, 8)).map((s) => (
              <li key={s.id} className="py-3 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-1.5">
                  <div className="font-semibold text-[15px] text-text-dark">
                    {s.title} <span className="font-normal text-text-mid">· {s.business}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-success-light text-success-dark">
                      {s.neighborhood}
                      {s.area_note ? ` · ${s.area_note}` : ''}
                    </span>
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${s.ages_note || !agesOf(s) ? 'bg-cream-500 text-gold-deep' : 'bg-success-light text-success-dark'}`}>
                      {agesOf(s) ?? 'Ages not on their site'}
                      {!agesOf(s) ? '' : s.ages_note && host(s.source_url || s.website || '') ? ` · per ${host(s.source_url || s.website || '')}` : ' · stated'}
                    </span>
                    {s.reviewed_at && <span className="text-xs px-2.5 py-1 text-text-mid">{s.reviewed_at.slice(0, 10)}</span>}
                  </div>
                </div>
                <button type="button" className={btnSecondary} disabled={busy} onClick={() => act(s.id, 'undo', `"${s.title}" is off Discover and held`)}>
                  {acting === s.id + 'undo' ? '…' : 'Undo'}
                </button>
              </li>
            ))}
          </ul>
          {!showAllAuto && autoAdded.length > 8 && (
            <button type="button" onClick={() => setShowAllAuto(true)} className="min-h-[44px] text-sm font-medium text-teal-800 underline">
              Show {autoAdded.length - 8} more
            </button>
          )}
        </section>
      )}

      {/* Skipped automatically (lib/suggestion-triage.ts) */}
      {autoSkipped.length > 0 && (
        <section className="bg-white rounded-2xl shadow-[0_2px_14px_rgba(13,92,110,0.08)] p-5 sm:p-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-2xl text-teal-800">Skipped automatically · {autoSkipped.length}</h3>
              <p className="text-sm text-text-mid">One-time events, past years, and programs outside our area or with no confirmed place (last 30 days). Nothing to do here.</p>
            </div>
            <button type="button" aria-expanded={showSkipped} className={btnSecondary} onClick={() => setShowSkipped((v) => !v)}>{showSkipped ? 'Hide' : 'Show'}</button>
          </div>
          {showSkipped && (
            <ul className="divide-y divide-cream-700">
              {autoSkipped.map((s) => (
                <li key={s.id} className="py-3 flex flex-wrap items-start justify-between gap-3">
                  <div className="flex-1 basis-[260px] min-w-0">
                    <div className="font-semibold text-[15px] text-text-dark">
                      {s.title} <span className="font-normal text-text-mid">· {s.business}</span>
                    </div>
                    <p className="text-sm text-text-mid">{(s.second_look ?? '').split('\n').pop()?.replace(/^Skipped: /, '')}</p>
                  </div>
                  <button type="button" className={btnSecondary} disabled={busy} onClick={() => act(s.id, 'unskip', `"${s.title}" is in Held, where you can add it`)}>
                    {acting === s.id + 'unskip' ? '…' : 'Bring back'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Ready to add */}
      {ready.length > 0 && (
        <section className="bg-white rounded-2xl shadow-[0_2px_14px_rgba(13,92,110,0.08)] p-5 sm:p-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-2xl text-teal-800">Ready to add · {ready.length}</h3>
              <p className="text-sm text-text-mid">Where it runs and ages are both on their own site. Untick any you want to skip.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btnSecondary} disabled={busy} onClick={() => setSkip(allTicked ? new Set(ready.map((r) => r.s.id)) : new Set())}>
                {allTicked ? 'Untick all' : 'Tick all'}
              </button>
              <button type="button" className={btnPrimary} disabled={busy || ticked.length === 0} onClick={() => runBulk(ticked.map((r) => r.s.id), 'add')}>
                Add {ticked.length} checked to Discover
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm border-collapse">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-text-mid">
                  <th className="py-2 px-2 w-10"><span className="sr-only">Include</span></th>
                  <th className="py-2 px-2">Program</th>
                  <th className="py-2 px-2">Category</th>
                  <th className="py-2 px-2">Where</th>
                  <th className="py-2 px-2">Ages</th>
                  <th className="py-2 px-2">Cost</th>
                  <th className="py-2 px-2">Facts from</th>
                </tr>
              </thead>
              <tbody>
                {(moreReady ? ready : ready.slice(0, SHOW_READY)).map(({ s }) => {
                  const off = skip.has(s.id);
                  const facts = s.source_url || s.website;
                  return (
                    <tr key={s.id} className={`border-t border-cream-700 align-top ${off ? 'text-text-mid' : 'text-text-dark'}`}>
                      <td className="py-3 px-2">
                        <input type="checkbox" checked={!off} onChange={() => toggle(s.id)} aria-label={`Include ${s.title}`} className="w-5 h-5 accent-teal-800" />
                      </td>
                      <td className="py-3 px-2">
                        <div className="font-semibold">{s.title}</div>
                        <div className="text-[13px] text-text-mid">
                          {[s.business !== s.title ? s.business : null, s.level === 'club' ? 'Club · tryouts' : s.level === 'rec' ? 'Rec · everyone plays' : null, off ? 'unticked, stays in the inbox' : null]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </td>
                      <td className="py-3 px-2">
                        {s.category ? kind(s) : (
                          <div className="flex flex-col items-start gap-1">
                            <select
                              value={edits[s.id]?.category ?? ''}
                              onChange={(e) => setEdit(s.id, 'category', e.target.value)}
                              disabled={busy}
                              aria-label={`Category for ${s.title}`}
                              className="rounded-[10px] border border-warning bg-warning-light px-2 min-h-[44px] text-sm text-text-dark"
                            >
                              <option value="">Pick a category</option>
                              {CATEGORY_NAMES.map((c) => <option key={c} value={c}>{c}</option>)}
                            </select>
                            <button type="button" disabled={busy} onClick={() => act(s.id, 'dismiss', 'Dismissed')} className="min-h-[44px] text-sm text-text-mid underline">
                              Or dismiss it
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-2">{s.neighborhood}</td>
                      <td className="py-3 px-2">{agesOf(s)}</td>
                      <td className={`py-3 px-2 ${cost(s) ? '' : 'text-text-mid'}`}>{cost(s) ?? 'Fees on their site'}</td>
                      <td className="py-3 px-2">
                        {facts && (
                          <a href={facts} target="_blank" rel="noopener noreferrer" title={site(facts)} className="text-teal-800 underline whitespace-nowrap">
                            {host(facts)}
                          </a>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!moreReady && ready.length > SHOW_READY && (
            <button type="button" onClick={() => setMoreReady(true)} className="min-h-[44px] text-sm font-medium text-teal-800 underline">
              Show {ready.length - SHOW_READY} more ready
            </button>
          )}
        </section>
      )}

      {/* Needs a look + held */}
      {(look.length > 0 || held.length > 0) && (
        <section className="bg-white rounded-2xl shadow-[0_2px_14px_rgba(13,92,110,0.08)] p-5 sm:p-7 space-y-4">
          <div>
            <h3 className="font-display text-2xl text-teal-800">{look.length ? `Being sorted · ${look.length}` : 'Held'}</h3>
            <p className="text-sm text-text-mid">
              {look.length
                ? 'Nothing for you to do. The agent reads a few more of these sites each day, then adds or skips each one. Most are settled within a week.'
                : 'Kept aside until you come back to them.'}
            </p>
          </div>
          {look.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={btnPrimary} disabled={busy} onClick={sortAll}>{acting === 'sort' ? 'Sorting…' : 'Sort them all now'}</button>
              <button type="button" aria-expanded={showLook} className={btnSecondary} onClick={() => setShowLook((v) => !v)}>{showLook ? 'Hide the list' : 'Show the list'}</button>
              <span className="text-sm text-text-mid">Keep this tab open while it runs. It uses paid AI for the sites it has to read.</span>
            </div>
          )}
          {showLook && look.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {REASONS.map((r) => {
                const n = look.filter((x) => x.reasons.includes(r)).length;
                return n ? (
                  <span key={r} className={`text-[13px] font-semibold px-3 py-1.5 rounded-full ${r === 'restricted' || r === 'outside' ? chipInfo : chipWarn}`}>
                    {REASON_LABEL[r]} · {n}
                  </span>
                ) : null;
              })}
            </div>
          )}
          <div className="grid md:grid-cols-2 gap-4">
            {showLook && look.map(({ s, reasons, area: a }) => (
              <LookCard
                key={s.id}
                s={s}
                reasons={reasons}
                area={a}
                today={today}
                edit={edits[s.id]}
                setEdit={setEdit}
                busy={busy}
                acting={acting}
                act={act}
                look={lookOne}
              />
            ))}
            {held.length > 0 && !showHeld && (
              <div className="border border-dashed border-gold rounded-2xl p-5 flex flex-col justify-center gap-2 text-sm text-text-mid">
                <div className="font-semibold text-text-dark">Held · {held.length}</div>
                <div>Held suggestions sit here, out of the way, until you come back to them.</div>
                <button type="button" onClick={() => setShowHeld(true)} className="self-start min-h-[44px] text-teal-800 underline font-medium">
                  Show held
                </button>
              </div>
            )}
            {showHeld &&
              held.map(({ s, reasons, area: a }) => (
                <LookCard
                  key={s.id}
                  s={s}
                  reasons={reasons}
                  area={a}
                  today={today}
                  edit={edits[s.id]}
                  setEdit={setEdit}
                  busy={busy}
                  acting={acting}
                  act={act}
                  look={lookOne}
                  held
                />
              ))}
          </div>
          {showHeld && (
            <button type="button" onClick={() => setShowHeld(false)} className="min-h-[44px] text-sm text-teal-800 underline font-medium">
              Hide held
            </button>
          )}
        </section>
      )}

      {inArea.length > 1 && (
        <div className="text-sm text-text-mid">
          {confirmClear ? (
            <span className="flex flex-wrap items-center gap-2">
              Clear all {inArea.length}{area ? ` from ${area}` : ''}? The agent can suggest real programs again next time it searches.
              <button type="button" className={btnQuiet} onClick={() => runBulk(inArea.map((r) => r.s.id), 'clear')}>Yes, clear</button>
              <button type="button" className={btnQuiet} onClick={() => setConfirmClear(false)}>Cancel</button>
            </span>
          ) : (
            <button type="button" disabled={busy} onClick={() => setConfirmClear(true)} className="min-h-[44px] underline">
              Clear all {inArea.length}{area ? ` from ${area}` : ''}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function LookCard({
  s,
  reasons,
  area,
  today,
  edit,
  setEdit,
  busy,
  acting,
  act,
  look,
  held = false,
}: {
  s: Suggestion;
  reasons: Reason[];
  area: string;
  today: string;
  edit: Edit | undefined;
  setEdit: (id: string, field: keyof Edit, value: string) => void;
  busy: boolean;
  acting: string | null;
  act: (id: string, action: string, okMsg: string) => void;
  look: (s: Suggestion) => void;
  held?: boolean;
}) {
  const where = edit?.neighborhood ?? s.neighborhood ?? '';
  const ages = agesOf(s);
  // School-only or outside our area: Hold first, Add only on purpose.
  const restricted = reasons.includes('restricted') || reasons.includes('outside');
  const facts = s.source_url || s.website;
  const field = (warn: boolean) =>
    `rounded-[10px] border px-3 min-h-[40px] text-sm font-normal text-text-dark ${warn ? 'border-warning bg-warning-light' : 'border-cream-700 bg-white'}`;
  return (
    <div className="border border-cream-700 rounded-2xl p-5 flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {held && <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-cream-500 text-text-mid">Held</span>}
        {reasons.map((r) => (
          <span key={r} className={`text-xs font-semibold px-2.5 py-1 rounded-full ${r === 'restricted' || r === 'outside' ? chipInfo : chipWarn}`}>
            {REASON_LABEL[r]}
          </span>
        ))}
      </div>
      <div>
        <div className="font-semibold text-base text-text-dark">{s.title}</div>
        <div className="text-[13px] text-text-mid">
          {[s.business !== s.title ? s.business : null, kind(s), s.neighborhood, ages ? `Ages ${ages}` : null, cost(s), `found in the ${area} search`]
            .filter(Boolean)
            .join(' · ')}
        </div>
      </div>
      {s.serves && <p className="text-[13px] text-text-mid"><span className="font-semibold">Who can join:</span> {s.serves}</p>}
      {s.second_look && (
        <p className="text-[13px] text-text-mid bg-cream-300 rounded-xl px-3 py-2 whitespace-pre-line">
          <span className="font-semibold text-text-dark">Second look: </span>
          {s.second_look}
        </p>
      )}
      {s.description && <p className="text-[13px] text-text-mid">{s.description}</p>}
      {s.items?.length > 0 && (
        <ul className="text-[13px] text-text-dark space-y-0.5">
          {s.items.slice(0, 3).map((i, k) => <li key={k}>{describeItem(i, today)}</li>)}
          {s.items.length > 3 && <li className="text-text-mid">+{s.items.length - 3} more</li>}
        </ul>
      )}
      <div className="flex flex-wrap items-end gap-3">
        {(reasons.includes('location') || reasons.includes('outside') || edit?.neighborhood !== undefined) && (
          <label className="flex flex-col gap-1 text-xs font-semibold text-text-mid">
            Neighborhood
            <input list="ls-neighborhoods" value={where} onChange={(e) => setEdit(s.id, 'neighborhood', e.target.value)} placeholder="Not confirmed" className={`w-44 ${field(!where)}`} />
          </label>
        )}
        {reasons.includes('ages') && (
          <>
            <label className="flex flex-col gap-1 text-xs font-semibold text-text-mid">
              Youngest
              <input type="number" min={0} max={18} value={edit?.age_min ?? ''} onChange={(e) => setEdit(s.id, 'age_min', e.target.value)} className={`w-20 ${field(!edit?.age_min)}`} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-text-mid">
              Oldest
              <input type="number" min={0} max={18} value={edit?.age_max ?? ''} onChange={(e) => setEdit(s.id, 'age_max', e.target.value)} className={`w-20 ${field(!edit?.age_max)}`} />
            </label>
          </>
        )}
        {facts && (
          <a href={facts} target="_blank" rel="noopener noreferrer" className="min-h-[40px] inline-flex items-center text-sm text-teal-800 underline">
            Open their site to check
          </a>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {restricted ? (
          <>
            {!held && (
              <button type="button" className={btnPrimary} disabled={busy} onClick={() => act(s.id, 'hold', `Held "${s.title}"`)}>
                {acting === s.id + 'hold' ? '…' : 'Hold'}
              </button>
            )}
            <button type="button" className={held ? btnPrimary : btnSecondary} disabled={busy || !where} onClick={() => act(s.id, 'add', `Added "${s.title}" to Discover`)}>
              {acting === s.id + 'add' ? '…' : 'Add anyway'}
            </button>
          </>
        ) : (
          <>
            <button type="button" className={btnPrimary} disabled={busy || !where} onClick={() => act(s.id, 'add', `Added "${s.title}" to Discover`)}>
              {acting === s.id + 'add' ? '…' : 'Add'}
            </button>
            {!held && (
              <button type="button" className={btnSecondary} disabled={busy} onClick={() => act(s.id, 'hold', `Held "${s.title}"`)}>
                {acting === s.id + 'hold' ? '…' : 'Hold'}
              </button>
            )}
          </>
        )}
        {!held && canLook(s, reasons) && (
          <button type="button" className={btnSecondary} disabled={busy} onClick={() => look(s)}>
            {acting === s.id + 'look' ? 'Reading their site…' : 'Second look'}
          </button>
        )}
        {held && (
          <button type="button" className={btnSecondary} disabled={busy} onClick={() => act(s.id, 'unhold', `"${s.title}" is back in the inbox`)}>
            {acting === s.id + 'unhold' ? '…' : 'Back to inbox'}
          </button>
        )}
        <button type="button" className={btnQuiet} disabled={busy} onClick={() => act(s.id, 'dismiss', 'Dismissed')}>
          {acting === s.id + 'dismiss' ? '…' : 'Dismiss'}
        </button>
      </div>
      {!where && <p className="text-xs text-warning-dark">Set the neighborhood before adding.</p>}
    </div>
  );
}
