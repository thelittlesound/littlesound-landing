// What the daily family-alerts job should do for one family: which picked
// sessions moved or disappeared (and how to update them), and which emails
// are due. Pure: the cron route does the reading, writing and sending.

import type { DateItem } from './activity-dates';
import { describeItem } from './date-agent-logic';
import { reconcile, registrationAlerts, sessionKey, whenText, type CalendarActivity } from './family-calendar';
import { esc } from './notify';
import { shell } from './family-emails';

export interface PickLike {
  id: string;
  activity_id: string;
  session_key: string;
  item: DateItem;
  status: 'active' | 'changed' | 'gone';
}

export type PickUpdate =
  | { id: string; kind: 'changed'; item: DateItem; key: string; note: string }
  | { id: string; kind: 'gone' };

export interface Alert {
  /** Unique per family in family_alert_log. */
  key: string;
  kind: 'reg-soon' | 'reg-eve' | 'reg-today' | 'changed' | 'gone';
  /** From "Remind me": sent even when general email alerts are off. */
  explicit?: boolean;
  activity: CalendarActivity;
  text: string; // plain text, escaped when put in the email
}

/** What an email may say about a listing it mustn't name: no title, provider, link, label or place. */
function privately(kind: Alert['kind'], when?: string): string {
  if (kind === 'changed') return 'A session you added changed. Your Little Sound calendar is already updated: see it on your dashboard.';
  if (kind === 'gone') return 'A session you added is no longer on their schedule, so we took it off your Little Sound calendar. See your dashboard for details.';
  return `Registration opens ${when}. See your dashboard for details.`;
}
const PRIVATE_TITLE = 'An activity you saved';

export function planFamily(opts: {
  today: string;
  saved: CalendarActivity[];
  picks: PickLike[];
  dates: Map<string, DateItem[]>;
  /** "activityId|YYYY-MM-DD" openings with "Remind me" on. */
  reminders?: Set<string>;
}): { updates: PickUpdate[]; alerts: Alert[] } {
  const { today, saved, picks, dates } = opts;
  const byId = new Map(saved.map((a) => [a.activityId, a]));
  const updates: PickUpdate[] = [];
  const alerts: Alert[] = [];

  for (const p of picks) {
    const a = byId.get(p.activity_id);
    if (!a || p.status === 'gone') continue; // unsaved since, or already reported
    const r = reconcile(p.item, dates.get(p.activity_id) ?? [], today);
    if (r.kind === 'changed') {
      const key = sessionKey(r.item);
      const was = describeItem(p.item, today);
      const now = describeItem(r.item, today);
      updates.push({ id: p.id, kind: 'changed', item: r.item, key, note: `Was ${was}` });
      alerts.push({
        key: `chg|${p.id}|${key}`,
        kind: 'changed',
        activity: a,
        text: a.private ? privately('changed') : `The session you added changed. It's now ${now} (it was ${was}). Your Little Sound calendar is already updated.`,
      });
    } else if (r.kind === 'gone') {
      updates.push({ id: p.id, kind: 'gone' });
      alerts.push({
        key: `gone|${p.id}`,
        kind: 'gone',
        activity: a,
        text: a.private ? privately('gone') : `The session you added (${describeItem(p.item, today)}) is no longer on their schedule, so we took it off your Little Sound calendar. It's worth checking with ${a.provider || 'the provider'}.`,
      });
    }
  }

  for (const a of saved) {
    for (const r of registrationAlerts(a.activityId, dates.get(a.activityId) ?? [], today, opts.reminders)) {
      alerts.push({
        key: r.key,
        kind: r.stage === 'today' ? 'reg-today' : r.stage === 'eve' ? 'reg-eve' : 'reg-soon',
        explicit: r.explicit,
        activity: a,
        text: a.private ? privately('reg-soon', whenText(r.date, r.time, today)) : `Registration opens ${whenText(r.date, r.time, today)}${r.label ? ` (${r.label})` : ''}.`,
      });
    }
  }
  return { updates, alerts };
}

const ORDER: Alert['kind'][] = ['reg-today', 'reg-eve', 'reg-soon', 'changed', 'gone'];

/** One email per family per day, covering every alert that's due. */
export function buildAlertEmail(opts: {
  firstName: string | null;
  alerts: Alert[];
  siteUrl: string;
  unsubscribeUrl: string | null;
  /** Little Sound Plus: alerts also cover listings that fit their kids. */
  plus?: boolean;
}): { subject: string; html: string; text: string } {
  const alerts = [...opts.alerts].sort((x, y) => ORDER.indexOf(x.kind) - ORDER.indexOf(y.kind));
  const one = alerts.length === 1 ? alerts[0] : null;
  const title = (a: Alert) => (a.activity.private ? PRIVATE_TITLE : a.activity.title);
  const subject = one
    ? one.kind === 'reg-today'
      ? `Registration opens today: ${title(one)}`
      : one.kind === 'reg-eve'
      ? `Registration opens tomorrow: ${title(one)}`
      : one.kind === 'reg-soon'
      ? `Registration opens soon: ${title(one)}`
      : one.kind === 'changed'
      ? `Schedule change: ${title(one)}`
      : `No longer listed: ${title(one)}`
    : `${alerts.length} updates for your family's activities`;

  const reg = !!one && one.kind.startsWith('reg');
  const name = opts.firstName?.trim() ? esc(opts.firstName.trim()) : '';
  // Same branded design as the welcome series (Evan, 2026-12-29).
  const { html, text } = shell({
    preview: one ? esc(one.text) : 'What’s coming up for your family.',
    heading: one?.kind === 'reg-today' ? 'Registration opens today.' : one?.kind === 'reg-eve' ? 'Registration opens tomorrow.' : reg ? 'Registration opens soon.' : 'Updates for your family.',
    blocks: [
      { p: name ? `Hi ${name},` : 'Hi there,' },
      { p: opts.plus ? 'Here’s what’s coming up for your saved activities and programs that fit your kids.' : 'Here’s what’s coming up for the activities you saved.' },
      {
        activities: alerts.map((a) => ({
          title: title(a),
          by: a.activity.private ? null : a.activity.provider || null,
          href: !a.activity.private && a.activity.website && /^https?:\/\//i.test(a.activity.website) ? a.activity.website : null,
          text: a.text,
        })),
      },
      { button: { label: 'Open your dashboard', href: `${opts.siteUrl}/families/dashboard` } },
    ],
    footer: {
      why: opts.plus ? 'You’re getting this because you saved these activities or they fit your kids.' : 'You’re getting this because you saved these activities on Little Sound.',
      unsubscribeUrl: opts.unsubscribeUrl,
      unsubscribeLabel: 'Turn off these emails',
      siteUrl: opts.siteUrl,
    },
  });
  return { subject, html, text };
}
