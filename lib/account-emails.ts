// Emails about closing an account. Pure. These are account emails, so they
// don't depend on tips or alerts being on. Signed by Kelly, like the rest.
import { emailShell, esc } from './notify';

export type AccountEmailKind = 'closed' | 'reminder' | 'erased';

export function buildAccountEmail(kind: AccountEmailKind, o: { firstName: string | null; until?: string; siteUrl: string }) {
  const hi = `<p style="margin:0 0 16px;">Hi${o.firstName ? ` ${esc(o.firstName)}` : ''},</p>`;
  const sign = '<p style="margin:24px 0 0;">Kelly<br>Co-founder, Little Sound</p>';
  const p = (t: string) => `<p style="margin:0 0 16px;">${t}</p>`;
  const back = { label: 'Bring my account back', href: `${o.siteUrl}/families/login?next=/families/closed` };
  const until = esc(o.until ?? '');
  if (kind === 'closed') {
    return {
      subject: 'Your Little Sound account is closed',
      html: emailShell('Your account is closed.', hi + p('Your page, calendar link and emails are off, as you asked.') + p(`If you change your mind, sign in by <strong>${until}</strong> and everything comes back. After that, we erase it for good. We’ll send one reminder before then.`) + p('If you didn’t close your account, sign in now to bring it back, then change your password.') + sign, back),
      tag: 'account-closed',
    };
  }
  if (kind === 'reminder') {
    return {
      subject: `Your Little Sound account will be erased after ${o.until}`,
      html: emailShell('Last chance to come back.', hi + p(`You closed your account, and we erase it for good after <strong>${until}</strong>.`) + p('If that’s what you want, there’s nothing to do. If you’d like to keep it, sign in and bring it back.') + sign, back),
      tag: 'account-reminder',
    };
  }
  return {
    subject: 'Your Little Sound account is erased',
    html: emailShell('Everything is erased.', hi + p('Your family’s information is gone from Little Sound, and this is the last email you’ll get from us.') + p('Thank you for giving us a try. You’re welcome to start fresh any time.') + sign),
    tag: 'account-erased',
  };
}
