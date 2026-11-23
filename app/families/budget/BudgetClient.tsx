'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { LineIcon } from '@/app/components/LineIcon';
import { money, seasonLabel, type BudgetItem, type BudgetSeason } from '@/lib/plus';

type Season = BudgetSeason & { name: string };

export default function BudgetClient({
  seasons,
  undated,
  looks,
  start,
}: {
  seasons: Season[];
  undated: BudgetItem[];
  looks: Record<string, { color: string; ink: string }>;
  start: string;
}) {
  const router = useRouter();
  const [tab, setTab] = useState(start);
  const [editing, setEditing] = useState<string | null>(null); // activity id or "limit|kidKey"
  const [value, setValue] = useState('');
  const [seasonPick, setSeasonPick] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const season = seasons.find((s) => s.key === tab) ?? seasons[0];

  async function post(body: Record<string, unknown>) {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/families/budget', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not save that. Please try again.');
        setBusy(false);
        return false;
      }
      setEditing(null);
      router.refresh();
    } catch {
      setError('Could not save that. Please try again.');
    }
    setBusy(false);
    return true;
  }

  function openItem(i: BudgetItem) {
    setEditing(i.activityId);
    setValue(i.cost.kind === 'yours' ? String(i.cost.cents / 100) : '');
    setSeasonPick(i.seasonChosen && i.season ? i.season : '');
    setError('');
  }

  function openLimit(kidKey: string, cents: number | null) {
    setEditing(`limit|${kidKey}`);
    setValue(cents != null ? String(cents / 100) : '');
    setError('');
  }

  const editor = (i: BudgetItem) => (
    <div className="mt-3 flex flex-col gap-3 bg-cream-300 rounded-[14px] p-3.5">
      <label className="flex flex-col gap-1 text-[13px] font-medium text-teal-800">
        What you&apos;ll pay (optional)
        <span className="flex items-center gap-2">
          <span className="text-[15px] text-text-mid">$</span>
          <input
            type="text"
            inputMode="decimal"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={i.listed ? `Listed ${i.listed}` : 'Amount'}
            className="h-11 flex-1 min-w-0 rounded-[12px] border-2 border-cream-700 px-3 text-[15px] text-text-dark bg-white focus:outline-none focus:border-teal-800"
          />
        </span>
      </label>
      <label className="flex flex-col gap-1 text-[13px] font-medium text-teal-800">
        Counts toward
        <select
          value={seasonPick}
          onChange={(e) => setSeasonPick(e.target.value)}
          className="h-11 rounded-[12px] border-2 border-cream-700 px-3 text-[15px] text-text-dark bg-white focus:outline-none focus:border-teal-800"
        >
          <option value="">{i.season && !i.seasonChosen ? `From its dates (${seasonLabel(i.season)})` : 'Not sure yet'}</option>
          {seasons.map((s) => (
            <option key={s.key} value={s.key}>{s.label}</option>
          ))}
        </select>
      </label>
      <div className="flex gap-2">
        <button type="button" onClick={() => setEditing(null)} className="min-h-[44px] px-4 rounded-pill border-2 border-cream-700 bg-white text-[14px] font-semibold text-text-mid">
          Cancel
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => post({ activityId: i.activityId, amount: value.trim() === '' ? null : value, season: seasonPick || null })}
          className="min-h-[44px] flex-1 rounded-pill bg-teal-800 text-white text-[14px] font-semibold hover:bg-teal-700 disabled:opacity-60"
        >
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  );

  const row = (i: BudgetItem) => (
    <li key={i.activityId} className="px-4 sm:px-5 py-3 border-b border-cream-500 last:border-b-0">
      <div className="flex gap-3 items-center">
        <span className="w-9 h-9 rounded-pill border border-cream-700 bg-cream-300 flex items-center justify-center shrink-0">
          <LineIcon name={i.category ?? ''} size={18} color="#A8865A" />
        </span>
        <span className="flex flex-col gap-0.5 flex-1 min-w-0">
          <span className="text-[14px] font-semibold leading-snug text-text-dark">{i.title}</span>
          <span className="text-[12px] text-text-mid">
            {i.cost.kind === 'listed' || i.cost.kind === 'yours' ? i.cost.text : i.provider ?? ''}
          </span>
        </span>
        <span className="flex flex-col items-end gap-0.5 shrink-0">
          {i.cost.kind === 'listed' || i.cost.kind === 'yours' ? (
            <span className="text-[15px] font-semibold text-text-dark whitespace-nowrap">{money(i.cost.cents)}</span>
          ) : i.cost.kind === 'rate' ? (
            <span className="text-[12px] font-semibold text-gold-deep whitespace-nowrap">{i.cost.text}</span>
          ) : (
            <span className="text-[12px] font-semibold text-gold-deep whitespace-nowrap">Fees on their site</span>
          )}
          {editing !== i.activityId && (
            <button type="button" onClick={() => openItem(i)} className="min-h-[32px] text-[12px] font-semibold text-teal-700 hover:text-teal-800">
              {i.cost.kind === 'rate' || i.cost.kind === 'unknown' ? 'Add what you’ll pay' : 'Edit'}
            </button>
          )}
        </span>
      </div>
      {editing === i.activityId && editor(i)}
    </li>
  );

  return (
    <main className="min-h-screen bg-cream-500 px-4 py-16 pt-28">
      <div className="max-w-[760px] mx-auto">
        <a href="/families/dashboard" className="inline-flex items-center gap-1.5 min-h-[44px] text-[14px] font-semibold text-teal-700 hover:text-teal-800 mb-3">
          <span className="inline-flex -scale-x-100"><LineIcon name="go" size={18} color="#A8865A" /></span>
          My dashboard
        </a>

        <header className="bg-teal-800 rounded-[28px] px-6 py-7 sm:px-10 sm:py-9 text-white flex flex-col gap-4">
          <div>
            <p className="text-[12px] font-semibold tracking-[0.15em] text-gold mb-2">PLUS · SEASON BUDGET</p>
            <h1 className="font-display font-light text-[40px] sm:text-[52px] leading-[1.05]">Know the total before you sign up.</h1>
          </div>
          <div className="grid grid-cols-4 gap-1.5 bg-white/[0.08] rounded-pill p-1" role="group" aria-label="Season">
            {seasons.map((s) => (
              <button
                key={s.key}
                type="button"
                aria-pressed={s.key === season?.key}
                onClick={() => setTab(s.key)}
                className={`min-h-[40px] rounded-pill text-[14px] font-semibold transition-colors ${s.key === season?.key ? 'bg-white text-teal-800' : 'text-white hover:bg-white/10'}`}
              >
                {s.name}
              </button>
            ))}
          </div>
        </header>

        {season && (
          <>
            <section className="mt-6 flex flex-col gap-1" aria-label="Family total">
              <p className="text-[12px] font-semibold tracking-[0.15em] uppercase text-text-mid">{season.label} · whole family</p>
              <p className="flex items-baseline gap-2.5 flex-wrap">
                <span className="font-display text-[56px] leading-none text-teal-800">{money(season.totalCents)}</span>
                <span className="text-[14px] text-text-mid">listed so far</span>
              </p>
              {season.notCounted > 0 && (
                <p className="text-[13px] text-gold-deep">
                  {season.notCounted} {season.notCounted === 1 ? 'activity isn’t' : 'activities aren’t'} counted: no total listed yet. Add what you&apos;ll pay to include {season.notCounted === 1 ? 'it' : 'them'}.
                </p>
              )}
            </section>

            {season.kids.map((k) => {
              const look = looks[k.kidKey] ?? looks.family;
              const pct = k.limitCents ? Math.min(100, Math.round((k.totalCents / k.limitCents) * 100)) : 0;
              const over = k.limitCents != null && k.totalCents > k.limitCents;
              return (
                <section key={k.kidKey} className="mt-5 bg-white rounded-[24px] shadow-[0_2px_16px_rgba(10,74,90,0.09)] overflow-hidden" aria-label={k.name}>
                  <div className="px-4 sm:px-5 pt-4 pb-3 flex flex-col gap-2.5 border-t-[6px]" style={{ borderTopColor: look.color }}>
                    <div className="flex justify-between items-baseline gap-3">
                      <h2 className="text-[18px] font-semibold text-text-dark">{k.name}</h2>
                      <span className="font-display text-[32px] font-medium leading-none" style={{ color: look.ink }}>{money(k.totalCents)}</span>
                    </div>
                    {k.kidKey !== 'family' && editing !== `limit|${k.kidKey}` && (
                      k.limitCents != null ? (
                        <div className="flex flex-col gap-1.5">
                          <div className="h-2.5 rounded-pill bg-cream-500 overflow-hidden">
                            <div className="h-full rounded-pill" style={{ width: `${pct}%`, background: over ? '#C0544A' : look.color }} />
                          </div>
                          <p className="text-[13px] text-text-mid flex justify-between gap-2">
                            <span className={over ? 'text-error-dark font-semibold' : ''}>
                              {over ? `${money(k.totalCents - k.limitCents)} over` : `${money(k.limitCents - k.totalCents)} left`} of your {money(k.limitCents)} limit
                            </span>
                            <button type="button" onClick={() => openLimit(k.kidKey, k.limitCents)} className="font-semibold text-teal-700 hover:text-teal-800">Change</button>
                          </p>
                        </div>
                      ) : (
                        <button type="button" onClick={() => openLimit(k.kidKey, null)} className="self-start min-h-[36px] text-[13px] font-semibold text-teal-700 hover:text-teal-800">
                          Set a {season.name.toLowerCase()} limit for {k.name}
                        </button>
                      )
                    )}
                    {editing === `limit|${k.kidKey}` && (
                      <div className="flex flex-col gap-2 bg-cream-300 rounded-[14px] p-3.5">
                        <label className="flex flex-col gap-1 text-[13px] font-medium text-teal-800">
                          {season.name} limit for {k.name}
                          <span className="flex items-center gap-2">
                            <span className="text-[15px] text-text-mid">$</span>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={value}
                              onChange={(e) => setValue(e.target.value)}
                              placeholder="e.g. 1000"
                              className="h-11 flex-1 min-w-0 rounded-[12px] border-2 border-cream-700 px-3 text-[15px] text-text-dark bg-white focus:outline-none focus:border-teal-800"
                            />
                          </span>
                        </label>
                        <div className="flex gap-2">
                          <button type="button" onClick={() => setEditing(null)} className="min-h-[44px] px-4 rounded-pill border-2 border-cream-700 bg-white text-[14px] font-semibold text-text-mid">
                            Cancel
                          </button>
                          {k.limitCents != null && (
                            <button type="button" disabled={busy} onClick={() => post({ kidKey: k.kidKey, season: season.key, limit: null })} className="min-h-[44px] px-4 rounded-pill border-2 border-cream-700 bg-white text-[14px] font-semibold text-text-mid">
                              Remove
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => post({ kidKey: k.kidKey, season: season.key, limit: value.trim() === '' ? null : value })}
                            className="min-h-[44px] flex-1 rounded-pill bg-teal-800 text-white text-[14px] font-semibold hover:bg-teal-700 disabled:opacity-60"
                          >
                            {busy ? 'Saving…' : 'Save'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  {k.items.length ? (
                    <ul className="border-t border-cream-700">{k.items.map(row)}</ul>
                  ) : (
                    <p className="border-t border-cream-700 px-4 sm:px-5 py-4 text-[14px] text-text-mid">
                      Nothing saved for {k.kidKey === 'family' ? 'this' : k.name} in {season.name.toLowerCase()} yet.{' '}
                      {k.kidKey !== 'family' && (
                        <a href={`/discover?for=${encodeURIComponent(k.kidKey)}`} className="font-semibold text-teal-700 hover:text-teal-800">Find activities</a>
                      )}
                    </p>
                  )}
                </section>
              );
            })}
          </>
        )}

        {undated.length > 0 && (
          <section className="mt-7 bg-white rounded-[24px] shadow-[0_2px_16px_rgba(10,74,90,0.09)] overflow-hidden" aria-label="No season yet">
            <div className="px-4 sm:px-5 pt-4 pb-3">
              <h2 className="text-[16px] font-semibold text-text-dark">No season yet</h2>
              <p className="text-[13px] leading-snug text-text-mid mt-1">These saved activities have no dates on file. Tap one to choose the season it counts toward.</p>
            </div>
            <ul className="border-t border-cream-700">{undated.map(row)}</ul>
          </section>
        )}

        <p className="mt-6 text-[13px] leading-relaxed text-text-mid">
          Totals use the costs providers list for the activities you&apos;ve saved. A weekly price counts the weeks you&apos;ve added to your
          calendar. When a provider lists a monthly or per-class price, or no fee at all, we leave it out rather than guess. You can add the
          amount yourself.
        </p>

        {error && (
          <p className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-[420px] z-50 rounded-[14px] bg-error text-white text-[14px] px-4 py-3 shadow-lg" role="alert">
            {error}
          </p>
        )}
      </div>
    </main>
  );
}
