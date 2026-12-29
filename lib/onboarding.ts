// Which welcome-series or tester email (if any) a family is due today.
// Pure, so it can be tested; the cron route (/api/cron/onboarding) does the
// reading and sending. Plan doc 2026-12-20, decisions 2026-12-20.
//
// Days count from when the family confirmed their email. Each email has a
// three-day window, so a missed run catches up but a family who signed up
// months ago is never sent a "day 2" email. Nobody gets two emails within a
// day. Everything after the welcome waits for the welcome to have gone out,
// so families who signed up before this shipped don't start mid-series.

import type { FamilyEmailKind } from './family-emails';

/** email_log.kind: one row per kind, so each goes once. day2 has two versions. */
export type LogKind = 'welcome' | 'day2' | 'day7' | 'day14' | 'tester-checkin' | 'tester-feedback';

export const WINDOW_DAYS = 3;
const DAY_MS = 86_400_000;

export interface FamilyState {
  confirmedAt: Date;
  now: Date;
  /** Kinds already in email_log for this family. */
  sent: Set<LogKind>;
  /** When the last onboarding/tester email went to them, if any. */
  lastSentAt: Date | null;
  savedCount: number;
  /** Registration alerts on (profiles.email_alerts). */
  alertsOn: boolean;
  /** Tips on (profiles.email_news). */
  newsOn: boolean;
  /** A calendar app has fetched their feed. */
  feedConnected: boolean;
  /** Email is on the Brevo tester list. */
  isTester: boolean;
}

export interface Due {
  log: LogKind;
  email: FamilyEmailKind;
}

export function daysSince(from: Date, now: Date): number {
  return (now.getTime() - from.getTime()) / DAY_MS;
}

const inWindow = (days: number, start: number) => days >= start && days < start + WINDOW_DAYS;

export function dueEmail(s: FamilyState): Due | null {
  const days = daysSince(s.confirmedAt, s.now);
  if (days < 0) return null;

  // The welcome normally goes from the confirm page; this catches a failed send.
  if (!s.sent.has('welcome')) return days < 2 ? { log: 'welcome', email: 'welcome' } : null;

  // One email a day at most.
  if (s.lastSentAt && s.now.getTime() - s.lastSentAt.getTime() < 20 * 3_600_000) return null;
  // Everything below is a tip, which the family can turn off.
  if (!s.newsOn) return null;

  const candidates: (Due | null)[] = [
    !s.sent.has('day2') && inWindow(days, 2)
      ? s.savedCount === 0
        ? { log: 'day2', email: 'day2-none' }
        : s.alertsOn
          ? { log: 'day2', email: 'day2-saved' } // only promise alerts they'll actually get
          : null
      : null,
    s.isTester && !s.sent.has('tester-checkin') && inWindow(days, 3) ? { log: 'tester-checkin', email: 'tester-checkin' } : null,
    !s.sent.has('day7') && !s.feedConnected && inWindow(days, 7) ? { log: 'day7', email: 'day7' } : null,
    s.isTester && !s.sent.has('tester-feedback') && inWindow(days, 10) ? { log: 'tester-feedback', email: 'tester-feedback' } : null,
    !s.sent.has('day14') && inWindow(days, 14) ? { log: 'day14', email: 'day14' } : null,
  ];
  return candidates.find((c) => c !== null) ?? null;
}
