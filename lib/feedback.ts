// The testers' "Share feedback" button (approved mockup 2027-01-01,
// https://claude.ai/artifact/Kvik2BqNRQFx34Pdrfaw71). Pure: safe to test.

export type FeedbackKind = 'like' | 'confusing' | 'missing';

/** What testers pick, and the short word for it in /admin. */
export const FEEDBACK_KINDS: { key: FeedbackKind; label: string; short: string }[] = [
  { key: 'like', label: 'I like this', short: 'Like' },
  { key: 'confusing', label: 'This is confusing', short: 'Confusing' },
  { key: 'missing', label: "Something's missing", short: 'Missing' },
];

export const NOTE_MAX = 2000;
export const NAME_MAX = 80;
/** Notes allowed per hour: one signed-in person, and everyone not signed in together. */
export const HOURLY_LIMIT = { person: 30, signedOut: 60 };

export const shortKind = (kind: string | null) => FEEDBACK_KINDS.find((k) => k.key === kind)?.short ?? 'Note';

/** The button isn't for our own admin pages, or the page before the site password. */
export const showsFeedback = (path: string) => !/^\/(admin|unlock)(\/|$)/.test(path);

/** The page's path only: no search words, no ages, no child's code. */
export function cleanPage(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.startsWith('/') || raw.startsWith('//')) return '/';
  const path = raw.split(/[?#]/)[0].replace(/^(\/families\/account\/child)\/[^/]+/, '$1').replace(/\/+$/, '');
  return path.slice(0, 200) || '/';
}

const PAGE_NAMES: Record<string, string> = {
  '/': 'the homepage',
  '/discover': 'Discover',
  '/about': 'About',
  '/for-families': 'For Families',
  '/for-providers': 'For Providers',
  '/privacy': 'the privacy policy',
  '/terms': 'the terms',
  '/families/signup': 'family signup',
  '/families/login': 'family sign-in',
  '/families/dashboard': 'the family page',
  '/families/signups': 'registration dates',
  '/families/budget': 'the season budget',
  '/families/plus': 'the Plus page',
  '/families/account': 'Family details',
  '/families/account/child': "a child's details",
  '/families/account/child/remove': 'removing a child',
};

/** "Discover"; a page without a name shows its path. */
export const pageName = (path: string) => PAGE_NAMES[path] ?? path;

export interface CleanFeedback {
  kind: FeedbackKind | null;
  note: string;
  name: string | null;
  page: string;
  device: 'phone' | 'computer';
}

/** A tidy note, or what to tell the person. */
export function cleanFeedback(body: any): CleanFeedback | { error: string } {
  const kind = FEEDBACK_KINDS.find((k) => k.key === body?.kind)?.key ?? null;
  const note = typeof body?.note === 'string' ? body.note.replace(/\r\n/g, '\n').trim() : '';
  if (!kind && !note) return { error: 'Pick one, or write a few words, then send.' };
  if (note.length > NOTE_MAX) return { error: 'That note is a little too long. Could you split it in two?' };
  const name = typeof body?.name === 'string' ? body.name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) : '';
  return { kind, note, name: name || null, page: cleanPage(body?.page), device: body?.device === 'phone' ? 'phone' : 'computer' };
}
