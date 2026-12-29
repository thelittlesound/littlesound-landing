'use client';

import { useState } from 'react';
import type { DateItem } from '@/lib/activity-dates';
import { buildCalendar } from '@/lib/ics';
import { sessionEvent } from '@/lib/family-calendar';

export interface CalendarSession {
  key: string;
  text: string;
  item: DateItem;
}
export interface CalendarPick {
  activityId: string;
  key: string;
  status: 'active' | 'changed' | 'gone';
  changeNote: string | null;
  text: string;
  kidId: string | null;
  /** Day it was added (YYYY-MM-DD): where an undated weekly class starts. */
  anchor: string;
}

// ── "Your calendar" panel: subscribe links + email alerts switch ─────────────

export function CalendarPanel({ feedUrl, emailAlerts, emailNews }: { feedUrl: string; emailAlerts: boolean; emailNews: boolean }) {
  const [url, setUrl] = useState(feedUrl);
  const [alerts, setAlerts] = useState(emailAlerts);
  const [news, setNews] = useState(emailNews);
  const [copied, setCopied] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const webcal = url.replace(/^https:/, 'webcal:');
  const google = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`;
  const outlook = `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(url)}&name=${encodeURIComponent('Little Sound')}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setMsg('Copy didn’t work here. Press and hold the link below to copy it.');
    }
  }

  async function reset() {
    setBusy(true);
    setMsg('');
    try {
      const res = await fetch('/api/families/calendar/reset', { method: 'POST' });
      const r = await res.json().catch(() => ({}));
      if (!res.ok || !r.url) throw new Error(r.error || 'Could not reset the link.');
      setUrl(r.url);
      setConfirmReset(false);
      setMsg('New link made. The old one has stopped working, so subscribe again with the buttons above.');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Could not reset the link.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleAlerts(next: boolean) {
    setAlerts(next);
    setMsg('');
    const res = await fetch('/api/families/alerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: next }),
    }).catch(() => null);
    if (!res || !res.ok) {
      setAlerts(!next);
      setMsg('Couldn’t save that. Please try again.');
    }
  }

  async function toggleNews(next: boolean) {
    setNews(next);
    setMsg('');
    const res = await fetch('/api/families/news', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: next }),
    }).catch(() => null);
    if (!res || !res.ok) {
      setNews(!next);
      setMsg('Couldn’t save that. Please try again.');
    }
  }

  const pill =
    'inline-flex items-center justify-center h-10 rounded-full px-4 text-[13px] font-semibold border border-blue-grey-300 text-teal-800 bg-white hover:bg-blue-grey-300/20 transition-colors';

  return (
    <div className="bg-cream-500 rounded-[18px] p-5 mb-5">
      <p className="text-[14px] text-text-mid mb-4">
        Everything in your Little Sound calendar (sessions you added, with your kids&apos; names, plus registration
        dates) can also show up in the calendar app you already use, and stays up to date when providers change
        their schedules.
      </p>
      <div className="flex flex-wrap gap-2 mb-2">
        <a href={google} target="_blank" rel="noopener noreferrer" className={pill}>Google Calendar</a>
        <a href={webcal} className={pill}>Apple / iPhone</a>
        <a href={outlook} target="_blank" rel="noopener noreferrer" className={pill}>Outlook</a>
        <button type="button" onClick={copy} className={pill}>{copied ? 'Copied ✓' : 'Copy link'}</button>
      </div>
      <p className="text-[12px] text-text-muted mb-4">
        Calendar apps check for changes on their own schedule; Google can take up to a day. This link is private to
        your family.{' '}
        {confirmReset ? (
          <span>
            Make a new link? The old one stops working.{' '}
            <button type="button" onClick={reset} disabled={busy} className="font-semibold text-error underline disabled:opacity-50">
              {busy ? 'Resetting…' : 'Yes, reset'}
            </button>{' '}
            <button type="button" onClick={() => setConfirmReset(false)} className="underline">Cancel</button>
          </span>
        ) : (
          <button type="button" onClick={() => setConfirmReset(true)} className="underline">Reset link</button>
        )}
      </p>
      <input
        readOnly
        value={url}
        onFocus={(e) => e.currentTarget.select()}
        aria-label="Your private calendar link"
        className="w-full text-[12px] text-text-mid bg-white/70 border border-cream-700 rounded-lg px-3 py-2 mb-4"
      />
      <label className="flex items-start gap-3 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={alerts}
          onChange={(e) => toggleAlerts(e.target.checked)}
          className="mt-1 h-4 w-4 accent-teal-800"
        />
        <span className="text-[14px] text-text-dark">
          Email me when registration is about to open for anything I&apos;ve saved, and if a session I added changes.
          <span className="block text-[12px] text-text-muted mt-0.5">&ldquo;Remind me&rdquo; on the Signup radar adds an email the day before and the morning it opens.</span>
        </span>
      </label>
      <label className="flex items-start gap-3 cursor-pointer select-none mt-3">
        <input
          type="checkbox"
          checked={news}
          onChange={(e) => toggleNews(e.target.checked)}
          className="mt-1 h-4 w-4 accent-teal-800"
        />
        <span className="text-[14px] text-text-dark">
          Send me tips for getting started and the occasional seasonal note from Kelly.
        </span>
      </label>
      {msg && <p className="text-[13px] text-gold-deep mt-3">{msg}</p>}
    </div>
  );
}

// ── Per-activity session picker (on each saved activity) ─────────────────────
//
// Controlled by DashboardClient, which also feeds the month calendar, so an
// add or remove in either place shows in both.

const SHOW_FIRST = 6;

export function SessionPicker({
  activity,
  sessions,
  picks,
  today,
  busy,
  kidName,
  onToggle,
}: {
  /** The child this activity was saved for: sessions added go to them. */
  kidName?: string;
  activity: { activityId: string; title: string; provider: string | null; website: string | null; neighborhood: string | null };
  sessions: CalendarSession[];
  /** This activity's picks. */
  picks: CalendarPick[];
  today: string;
  /** "activityId|sessionKey" being saved, if any. */
  busy: string | null;
  /** Add (when not picked) or remove (when picked). */
  onToggle: (key: string, isPicked: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const live = picks.filter((p) => p.status !== 'gone');
  const picked = new Set(live.map((p) => p.key));
  const gone = picks.filter((p) => p.status === 'gone');
  const changed = new Map(live.filter((p) => p.status === 'changed').map((p) => [p.key, p.changeNote]));

  if (!sessions.length && !gone.length) return null;

  function download(s: CalendarSession) {
    const event = sessionEvent(activity, s.item, 'download', today);
    if (!event) return;
    const ics = buildCalendar({ name: activity.title, events: [event] });
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${activity.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'session'}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  const shown = showAll ? sessions : sessions.slice(0, SHOW_FIRST);
  const count = picked.size;
  const isBusy = (key: string) => busy === `${activity.activityId}|${key}`;

  return (
    <div className="mt-3">
      {sessions.length > 0 && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className={`inline-flex items-center gap-1.5 h-9 rounded-full px-4 text-[13px] font-semibold transition-colors ${
            count ? 'bg-teal-800 text-white hover:bg-teal-700' : 'border border-blue-grey-300 text-teal-800 hover:bg-blue-grey-300/20'
          }`}
        >
          {count ? `✓ ${count} in your calendar` : 'Add to my calendar'}
          <span aria-hidden="true">{open ? '▴' : '▾'}</span>
        </button>
      )}

      {open && sessions.length > 0 && (
        <div className="mt-3 border border-cream-700 rounded-[14px] divide-y divide-cream-700">
          <p className="px-4 py-2.5 text-[12px] text-text-muted">
            {kidName
              ? `Pick the session ${kidName} is in. It goes on ${kidName}’s calendar.`
              : 'Pick the session your child is in. You can choose which child in the calendar above.'}
          </p>
          {shown.map((s) => {
            const isPicked = picked.has(s.key);
            return (
              <div key={s.key} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] text-text-dark">{s.text}</p>
                  {isPicked && changed.get(s.key) && (
                    <p className="text-[12px] text-gold-deep mt-0.5">Updated by the provider · {changed.get(s.key)}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => download(s)}
                  title="Download this session for any calendar app"
                  aria-label={`Download ${s.text} as a calendar file`}
                  className="text-[12px] font-medium text-text-muted hover:text-teal-800 shrink-0"
                >
                  .ics
                </button>
                <button
                  type="button"
                  onClick={() => onToggle(s.key, isPicked)}
                  disabled={isBusy(s.key)}
                  title={isPicked ? 'Remove from your calendar' : 'Add to your calendar'}
                  className={`shrink-0 h-8 rounded-full px-3.5 text-[12px] font-semibold transition-colors disabled:opacity-50 ${
                    isPicked ? 'bg-teal-800 text-white hover:bg-error' : 'border border-blue-grey-300 text-teal-800 hover:bg-blue-grey-300/20'
                  }`}
                >
                  {isBusy(s.key) ? '…' : isPicked ? 'Added ✓' : 'Add'}
                </button>
              </div>
            );
          })}
          {sessions.length > SHOW_FIRST && (
            <button type="button" onClick={() => setShowAll((v) => !v)} className="w-full px-4 py-2.5 text-[13px] font-semibold text-teal-700 text-left">
              {showAll ? 'Show fewer' : `Show all ${sessions.length} sessions`}
            </button>
          )}
        </div>
      )}

      {gone.map((p) => (
        <div key={p.key} className="mt-2 flex items-center gap-3 text-[13px] bg-error/5 border border-error/20 rounded-[12px] px-3 py-2">
          <span className="flex-1 text-error-dark">No longer on their schedule: {p.text}</span>
          <button type="button" onClick={() => onToggle(p.key, true)} disabled={isBusy(p.key)} className="font-semibold text-error-dark underline disabled:opacity-50">
            Remove
          </button>
        </div>
      ))}
    </div>
  );
}
