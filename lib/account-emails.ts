// Emails about closing an account. Pure. These are account emails, so they
// don't depend on tips or alerts being on. Same branded design and signature
// as the welcome series (Evan, 2026-12-29).
import { esc } from './notify';
import { shell, type Block } from './family-emails';

export type AccountEmailKind = 'closed' | 'reminder' | 'erased';

export function buildAccountEmail(kind: AccountEmailKind, o: { firstName: string | null; until?: string; siteUrl: string }) {
  const name = o.firstName?.trim() ? esc(o.firstName.trim()) : '';
  const hi = name ? `Hi ${name},` : 'Hi there,';
  const until = esc(o.until ?? '');
  const back: Block = { button: { label: 'Bring my account back', href: `${o.siteUrl}/families/login?next=/families/closed` } };
  const make = (subject: string, preview: string, heading: string, why: string, blocks: Block[]) => ({
    subject,
    tag: `account-${kind}`,
    ...shell({ preview, heading, blocks, footer: { why, unsubscribeUrl: null, siteUrl: o.siteUrl, settings: false } }),
  });

  if (kind === 'closed') {
    return make('Your Little Sound account is closed', `You have until ${until} to change your mind.`, 'Your account is closed.', 'You’re getting this because your Little Sound account was closed.', [
      { p: hi },
      { p: 'Your page, calendar link and emails are off, as you asked.' },
      { p: `If you change your mind, sign in by <strong>${until}</strong> and everything comes back. After that, we erase it for good. We’ll send one reminder before then.` },
      back,
      { p: 'If you didn’t close your account, sign in now to bring it back, then change your password.' },
    ]);
  }
  if (kind === 'reminder') {
    return make(`Your Little Sound account will be erased after ${o.until}`, 'If you’d like to keep it, sign in and bring it back.', 'Last chance to come back.', 'You’re getting this because your Little Sound account is closed.', [
      { p: hi },
      { p: `You closed your account, and we erase it for good after <strong>${until}</strong>.` },
      { p: 'If that’s what you want, there’s nothing to do. If you’d like to keep it, sign in and bring it back.' },
      back,
    ]);
  }
  return make('Your Little Sound account is erased', 'Your family’s information is gone from Little Sound.', 'Everything is erased.', 'You’re getting this because your Little Sound account was erased.', [
    { p: hi },
    { p: 'Your family’s information is gone from Little Sound, and this is the last email you’ll get from us.' },
    { p: 'Thank you for giving us a try. You’re welcome to start fresh any time.' },
  ]);
}
