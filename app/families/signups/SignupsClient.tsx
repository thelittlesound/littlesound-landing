'use client';

import { useMemo, useState } from 'react';
import { LineIcon } from '@/app/components/LineIcon';
import type { Opening, OpeningStage } from '@/lib/plus';

export interface SignupCard extends Opening {
  when: string;
  closesText: string | null;
  mon: string;
  day: string;
}

interface KidLook {
  id: string;
  name: string;
  age: number | null;
  color: string;
  soft: string;
  ink: string;
  undated: number;
}

const GROUPS: { stage: OpeningStage; title: string }[] = [
  { stage: 'open', title: 'Open now' },
  { stage: 'week', title: 'This week' },
  { stage: 'month', title: 'Later this month' },
  { stage: 'later', title: 'Coming up' },
];

export default function SignupsClient({
  cards,
  kids,
  undatedTotal,
  reminders: initial,
  emailAlerts,
}: {
  cards: SignupCard[];
  kids: KidLook[];
  undatedTotal: number;
  reminders: string[];
  emailAlerts: boolean;
}) {
  const [kid, setKid] = useState<string>('all');
  const [reminders, setReminders] = useState<string[]>(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');

  const shown = useMemo(() => (kid === 'all' ? cards : cards.filter((c) => c.kidIds.includes(kid))), [cards, kid]);
  const byId = new Map(kids.map((k) => [k.id, k]));
  const undated = kid === 'all' ? undatedTotal : byId.get(kid)?.undated ?? 0;
  const selected = kid === 'all' ? null : byId.get(kid) ?? null;

  async function toggle(c: SignupCard) {
    const id = `${c.activityId}|${c.date}`;
    const on = !reminders.includes(id);
    setBusy(id);
    setError('');
    try {
      const res = await fetch('/api/families/reminders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ activityId: c.activityId, date: c.date, on }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError(data.error || 'Could not change that. Please try again.');
      else setReminders((r) => (on ? [...r, id] : r.filter((x) => x !== id)));
    } catch {
      setError('Could not change that. Please try again.');
    }
    setBusy(null);
  }

  const chip = (id: string, label: string, on: boolean, bg: string, ink: string) => (
    <button
      key={id}
      type="button"
      aria-pressed={on}
      onClick={() => setKid(id)}
      className="min-h-[44px] px-[18px] rounded-pill text-[14px] font-semibold border-[1.5px] transition-colors"
      style={on ? { background: bg, borderColor: bg, color: ink } : { background: '#FFFFFF', borderColor: '#E8DFC8', color: '#1C3A4A' }}
    >
      {label}
    </button>
  );

  return (
    <main className="min-h-screen bg-cream-500 px-4 py-16 pt-28">
      <div className="max-w-[760px] mx-auto">
        <a href="/families/dashboard" className="inline-flex items-center gap-1.5 min-h-[44px] text-[14px] font-semibold text-teal-700 hover:text-teal-800 mb-3">
          <span className="inline-flex -scale-x-100"><LineIcon name="go" size={18} color="#A8865A" /></span>
          My dashboard
        </a>

        <header className="bg-teal-800 rounded-[28px] px-6 py-7 sm:px-10 sm:py-9 text-white">
          <p className="text-[12px] font-semibold tracking-[0.15em] text-gold mb-2">PLUS · SIGNUPS OPENING</p>
          <h1 className="font-display font-light text-[40px] sm:text-[52px] leading-[1.05] mb-2">Be first in line.</h1>
          <p className="text-[15px] leading-relaxed max-w-[560px]">We watch every program that fits your kids and tell you before registration opens.</p>
        </header>

        {kids.length > 1 && (
          <div className="flex gap-2 flex-wrap mt-5" role="group" aria-label="Show signups for">
            {chip('all', kids.length === 2 ? 'Both kids' : 'All kids', kid === 'all', '#0D5C6E', '#FFFFFF')}
            {kids.map((k) => chip(k.id, k.name, kid === k.id, k.soft, k.ink))}
          </div>
        )}

        <div className="mt-4 bg-white border border-cream-700 rounded-[16px] px-4 py-3 flex gap-3 items-center">
          <LineIcon name="mail" size={22} color="#A8865A" className="shrink-0" />
          <p className="text-[13px] leading-snug text-text-mid flex-1">
            {emailAlerts
              ? 'We email you in the week before a signup opens and the morning it opens. Remind me adds one the day before.'
              : 'Email alerts are off, so only the signups you tap Remind me on get an email.'}
          </p>
          <a href="/families/dashboard#family-profile" className="text-[13px] font-semibold text-teal-700 hover:text-teal-800 min-h-[44px] inline-flex items-center">
            Change
          </a>
        </div>

        {GROUPS.map((g) => {
          const list = shown.filter((c) => c.stage === g.stage);
          if (!list.length) return null;
          return (
            <section key={g.stage} className="mt-7 flex flex-col gap-2.5" aria-label={g.title}>
              <h2 className="text-[12px] font-semibold tracking-[0.15em] uppercase text-text-mid">{g.title}</h2>
              {list.map((c) => {
                const id = `${c.activityId}|${c.date}`;
                const reminded = reminders.includes(id);
                const hot = c.stage === 'open' || c.stage === 'week';
                return (
                  <article key={`${id}|${c.time ?? ''}`} className="bg-white rounded-[20px] p-4 flex gap-3.5 shadow-[0_2px_16px_rgba(10,74,90,0.09)]">
                    <div className={`w-14 h-16 self-start shrink-0 rounded-[14px] flex flex-col items-center justify-center gap-0.5 ${hot ? 'bg-teal-800 text-white' : 'bg-cream-500 text-teal-800'}`}>
                      <span className="text-[11px] font-semibold tracking-[0.1em]">{c.mon}</span>
                      <span className="text-[24px] font-semibold leading-none tabular-nums">{c.day}</span>
                    </div>
                    <div className="flex flex-col gap-1 flex-1 min-w-0">
                      <h3 className="text-[15px] font-semibold leading-snug text-text-dark">
                        {c.website ? (
                          <a href={c.website} target="_blank" rel="noopener noreferrer" className="hover:text-teal-700">{c.title}</a>
                        ) : (
                          c.title
                        )}
                      </h3>
                      <p className="text-[13px] text-text-mid">{[c.provider, c.neighborhood].filter(Boolean).join(' · ')}</p>
                      <p className="text-[13px] font-medium text-teal-800">
                        {c.when}
                        {c.closesText && <span className="font-normal text-text-mid"> · closes {c.closesText}</span>}
                        {c.label && <span className="font-normal text-text-mid"> · {c.label}</span>}
                      </p>
                      <div className="flex gap-1.5 flex-wrap items-center mt-1">
                        {c.kidIds.map((kidId) => {
                          const k = byId.get(kidId);
                          return k ? (
                            <span key={kidId} className="text-[12px] font-semibold px-2.5 py-0.5 rounded-pill" style={{ background: k.soft, color: k.ink }}>
                              {k.name}
                            </span>
                          ) : null;
                        })}
                        {c.saved ? (
                          <span className="text-[12px] text-gold-deep inline-flex items-center gap-1">
                            <LineIcon name="heart" size={14} color="#A8865A" />
                            Saved
                          </span>
                        ) : (
                          c.reason && <span className="text-[12px] text-text-mid">{c.reason}</span>
                        )}
                        {c.stage !== 'open' && (
                          <button
                            type="button"
                            onClick={() => toggle(c)}
                            disabled={busy === id}
                            aria-pressed={reminded}
                            className={`ml-auto min-h-[36px] px-3.5 rounded-pill text-[13px] font-semibold border-[1.5px] transition-colors disabled:opacity-60 ${
                              reminded ? 'bg-teal-800 border-teal-800 text-white' : 'bg-white border-cream-700 text-teal-700 hover:border-teal-700'
                            }`}
                          >
                            {reminded ? 'Reminder on' : 'Remind me'}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>
          );
        })}

        {!shown.length && (
          <div className="mt-7 bg-white rounded-[20px] p-5 text-[14px] leading-relaxed text-text-mid shadow-[0_2px_16px_rgba(10,74,90,0.09)]">
            {kids.length
              ? `No signup dates posted yet for programs that fit ${selected ? selected.name : 'your kids'}. As providers post them, they show up here.`
              : 'Add your kids’ names and ages to your family profile to see signups that fit each of them.'}
          </div>
        )}

        {undated > 0 && (
          <section className="mt-6 bg-cream-300 border border-cream-700 rounded-[20px] p-5 flex flex-col gap-2">
            <h2 className="text-[15px] font-semibold text-teal-800">Date not posted yet</h2>
            <p className="text-[14px] leading-relaxed text-text-mid">
              {undated} more {undated === 1 ? 'program fits' : 'programs fit'}{selected ? ` ${selected.name}` : ''}, but {undated === 1 ? 'its signup date isn’t' : 'their signup dates aren’t'} posted
              yet. We keep checking providers&apos; sites and add {undated === 1 ? 'it' : 'them'} here when a date appears.
            </p>
            <a
              href={selected ? `/discover?for=${encodeURIComponent(selected.id)}` : '/discover'}
              className="self-start min-h-[44px] inline-flex items-center text-[14px] font-semibold text-teal-700 hover:text-teal-800"
            >
              Browse them on Discover
            </a>
          </section>
        )}

        {error && (
          <p className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-[420px] z-50 rounded-[14px] bg-error text-white text-[14px] px-4 py-3 shadow-lg" role="alert">
            {error}
          </p>
        )}
      </div>
    </main>
  );
}
