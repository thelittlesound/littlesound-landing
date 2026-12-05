'use client';

// Agent tab → suggested new listings (approved mockup 2026-12-04,
// https://claude.ai/artifact/LDH4Lye6xLQUjbpXJBk32N).
// "Ready to add": where it runs and ages both came from the provider's own
// site; one click adds every ticked row. "Needs a look": the reason, the fix
// fields, and Add / Hold / Dismiss. Held ones wait in their own box.

import { useMemo, useState } from 'react';
import { type DateItem } from '@/lib/activity-dates';
import { describeItem } from '@/lib/date-agent-logic';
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
}

type Edit = { neighborhood?: string; age_min?: string; age_max?: string };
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

export default function SuggestionsInbox({
  suggestions,
  today,
  onToast,
  reload,
}: {
  suggestions: Suggestion[];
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
  const ticked = ready.filter((r) => !skip.has(r.s.id));
  const busy = !!acting || !!bulk;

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
          const r = await post(id, action);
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
      </div>

      {areas.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by area">
          {pill('All', total, null)}
          {areas.map(({ a, n }) => pill(a, n, a))}
        </div>
      )}

      {total === 0 && !held.length && <p className="text-sm text-text-mid">None right now.</p>}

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
                      <td className="py-3 px-2">{kind(s)}</td>
                      <td className="py-3 px-2">{s.neighborhood}</td>
                      <td className="py-3 px-2">{agesText(s.age_min, s.age_max)}</td>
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
            <h3 className="font-display text-2xl text-teal-800">Needs a look · {look.length}</h3>
            <p className="text-sm text-text-mid">Fix it here and add, hold it for later, or dismiss it.</p>
          </div>
          {look.length > 0 && (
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
            {look.map(({ s, reasons, area: a }) => (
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
  held?: boolean;
}) {
  const where = edit?.neighborhood ?? s.neighborhood ?? '';
  const ages = agesText(s.age_min, s.age_max);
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
