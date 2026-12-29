// The family welcome series and tester emails: subject, preview line, HTML
// and plain text for each. Pure (no database, no sending), so it can be tested.
//
// Design approved 2026-12-21 (Design canvas "Little Sound family emails"):
// cream page, Little Sound wordmark, Cormorant headline (Georgia where a mail
// app has no web fonts), DM Sans body, one teal pill button, signed by Kelly.
// Rules (plan doc, 2026-12-20): every sentence true today, one job per email,
// no Plus wording, every link on thelittlesound.com.

import { esc } from './notify';

export type FamilyEmailKind =
  | 'welcome'
  | 'day2-none'
  | 'day2-saved'
  | 'day7'
  | 'day14'
  | 'tester-checkin'
  | 'tester-feedback';

export interface FamilyEmailInput {
  firstName: string | null;
  siteUrl: string;
  /** For day2-saved: how many activities they've saved. */
  savedCount?: number;
  /** Signed one-click link that turns tips off (every email has it). */
  newsUnsubscribeUrl: string | null;
}

export interface BuiltEmail {
  subject: string;
  preview: string;
  html: string;
  text: string;
  /** Brevo tag: statistics and webhook events are split by this. */
  tag: string;
}

// ── Pieces ──────────────────────────────────────────────────────────────────

const INK = '#1C3A4A';
const BODY = '#3A5A6A';
const MUTED = '#4F6672';
const TEAL = '#0D5C6E';
const SERIF = "'Cormorant Garamond',Georgia,'Times New Roman',serif";
const SANS = "'DM Sans',Helvetica,Arial,sans-serif";

export type Block =
  | { p: string; strong?: boolean }
  | { steps: { title: string; text: string; icon: 'search' | 'save' | 'calendar' }[] }
  | { list: string[] }
  /** One white card of activities (registration alerts). Plain text; escaped here. */
  | { activities: { title: string; by: string | null; href: string | null; text: string }[] }
  | { button: { label: string; href: string }; after?: { lead: string; label: string; href: string } };

// Numbered tan circles beside each step. Text, not pictures: Gmail and
// others hide inline SVG, which left an empty gap (seen 2026-12-29).
const stepNumber = (n: number) =>
  `<div style="width:28px;height:28px;border-radius:50%;border:1.5px solid #C4A882;color:#7A5C30;font-family:${SANS};font-size:14px;font-weight:600;line-height:26px;text-align:center;">${n}</div>`;

function blockHtml(b: Block): string {
  if ('p' in b) {
    return `<p style="margin:0 0 20px;font-family:${SANS};font-size:16px;line-height:1.6;color:${INK};${b.strong ? 'font-weight:600;' : ''}">${b.p}</p>`;
  }
  if ('list' in b) {
    return `<ol style="margin:0 0 20px;padding-left:22px;font-family:${SANS};font-size:16px;line-height:1.6;color:${INK};">${b.list
      .map((li) => `<li style="margin:0 0 8px;">${li}</li>`)
      .join('')}</ol>`;
  }
  if ('activities' in b) {
    const rows = b.activities
      .map((a, i) => {
        const name = a.href
          ? `<a href="${esc(a.href)}" style="color:${TEAL};font-weight:600;">${esc(a.title)}</a>`
          : `<strong style="color:${INK};font-weight:600;">${esc(a.title)}</strong>`;
        const by = a.by ? `<div style="font-size:14px;color:${MUTED};margin:2px 0 0;">${esc(a.by)}</div>` : '';
        return `<tr><td style="padding:${i ? '16px' : '0'} 0 ${i < b.activities.length - 1 ? '16px' : '0'};${i ? 'border-top:1px solid #E8DFC8;' : ''}font-family:${SANS};"><div style="font-size:16px;line-height:1.4;">${name}</div>${by}<div style="font-size:15px;line-height:1.5;color:${BODY};margin:6px 0 0;">${esc(a.text)}</div></td></tr>`;
      })
      .join('');
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFFFFF;border-radius:16px;margin:0 0 24px;"><tr><td style="padding:22px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table></td></tr></table>`;
  }
  if ('steps' in b) {
    const rows = b.steps
      .map(
        (s, i) => `<tr><td valign="top" width="40" style="padding:${i ? '18px' : '0'} 0 0 0;">${stepNumber(i + 1)}</td><td valign="top" style="padding:${i ? '18px' : '0'} 0 0 0;font-family:${SANS};"><div style="font-size:16px;font-weight:600;color:${INK};margin:0 0 4px;">${s.title}</div><div style="font-size:15px;line-height:1.5;color:${BODY};">${s.text}</div></td></tr>`
      )
      .join('');
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFFFFF;border-radius:16px;margin:0 0 24px;"><tr><td style="padding:22px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table></td></tr></table>`;
  }
  const after = b.after
    ? `<p style="margin:12px 0 0;font-family:${SANS};font-size:15px;color:${INK};text-align:center;">${b.after.lead} <a href="${b.after.href}" style="color:${TEAL};font-weight:600;">${b.after.label}</a></p>`
    : '';
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 28px;"><tr><td align="center"><a href="${b.button.href}" style="display:block;background:${TEAL};color:#FFFFFF;text-decoration:none;font-family:${SANS};font-size:16px;font-weight:600;line-height:54px;height:54px;border-radius:999px;text-align:center;max-width:420px;">${b.button.label}</a>${after}</td></tr></table>`;
}

function blockText(b: Block): string {
  const strip = (h: string) =>
    h
      .replace(/<a [^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g, '$2 ($1)')
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"');
  if ('p' in b) return strip(b.p);
  if ('list' in b) return b.list.map((li, i) => `${i + 1}. ${strip(li)}`).join('\n');
  if ('activities' in b) return b.activities.map((a) => `- ${a.title}${a.by ? ` (${a.by})` : ''}: ${a.text}${a.href ? `\n  ${a.href}` : ''}`).join('\n');
  if ('steps' in b) return b.steps.map((s) => `- ${s.title}: ${strip(s.text)}`).join('\n');
  const after = b.after ? `\n${b.after.lead} ${b.after.label}: ${b.after.href}` : '';
  return `${b.button.label}: ${b.button.href}${after}`;
}

/** The branded email: used by the welcome series and the account emails (lib/account-emails.ts). */
export function shell(opts: {
  preview: string;
  heading: string;
  blocks: Block[];
  /** `settings: false`: no "Email settings" link (a closed or erased account has none). */
  footer: { why: string; unsubscribeUrl: string | null; siteUrl: string; settings?: boolean; unsubscribeLabel?: string };
}): { html: string; text: string } {
  const { preview, heading, blocks, footer } = opts;
  const settings = `${footer.siteUrl}/families/account/emails`;
  const unsubscribe = footer.unsubscribeLabel ?? 'Unsubscribe from tips';
  const footerLinks = [
    footer.unsubscribeUrl ? `<a href="${esc(footer.unsubscribeUrl)}" style="color:${MUTED};">${unsubscribe}</a>` : '',
    footer.settings === false ? '' : `<a href="${settings}" style="color:${MUTED};">Email settings</a>`,
    `<a href="${footer.siteUrl}" style="color:${MUTED};">thelittlesound.com</a>`,
  ]
    .filter(Boolean)
    .join(' &middot; ');

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${heading}</title>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@300;400&amp;family=DM+Sans:wght@400;500;600&amp;display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:#F5EFE0;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${preview}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5EFE0;"><tr><td align="center" style="padding:32px 16px 40px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;"><tr><td style="padding:0 8px;">
<div style="font-family:${SERIF};font-size:27px;font-weight:400;color:${TEAL};margin:0 0 22px;">Little Sound</div>
<h1 style="margin:0 0 22px;font-family:${SERIF};font-weight:300;font-size:36px;line-height:1.12;color:${INK};">${heading}</h1>
${blocks.map(blockHtml).join('\n')}
<div style="font-family:${SERIF};font-size:27px;font-weight:400;color:${TEAL};margin:8px 0 2px;">Kelly</div>
<div style="font-family:${SANS};font-size:15px;font-weight:600;color:${INK};">Kelly Sherman</div>
<div style="font-family:${SANS};font-size:14px;color:${MUTED};">Co-founder, Little Sound</div>
<div style="font-family:${SERIF};font-style:italic;font-size:18px;color:#1A7A8A;margin:12px 0 28px;">Less searching. More living.</div>
<div style="border-top:1px solid #E3DAC6;padding-top:18px;font-family:${SANS};font-size:13px;line-height:1.6;color:${MUTED};">${footer.why}<br>${footerLinks}</div>
</td></tr></table>
</td></tr></table>
</body></html>`;

  const plainHeading = heading.replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, '');
  const text = [
    plainHeading,
    '',
    blocks.map(blockText).join('\n\n'),
    '',
    'Kelly Sherman',
    'Co-founder, Little Sound',
    'Less searching. More living.',
    '',
    '--',
    footer.why,
    footer.unsubscribeUrl ? `${unsubscribe}: ${footer.unsubscribeUrl}` : '',
    footer.settings === false ? '' : `Email settings: ${settings}`,
  ]
    .filter((l, i, a) => !(l === '' && a[i - 1] === ''))
    .join('\n')
    .trim();
  return { html, text };
}

const WHY = "You're getting this because you created a Little Sound account.";

// ── The emails ──────────────────────────────────────────────────────────────

export function buildFamilyEmail(kind: FamilyEmailKind, input: FamilyEmailInput): BuiltEmail {
  const site = input.siteUrl;
  const name = input.firstName?.trim() ? esc(input.firstName.trim()) : '';
  const hi = name ? `Hi ${name},` : 'Hi there,';
  const discover = `${site}/discover`;
  const dashboard = `${site}/families/dashboard`;
  const footer = { why: WHY, unsubscribeUrl: input.newsUnsubscribeUrl, siteUrl: site };
  const tag = kind === 'welcome' ? 'onb-welcome' : kind.startsWith('tester') ? kind : `onb-${kind}`;

  const make = (subject: string, preview: string, heading: string, blocks: Block[]): BuiltEmail => ({
    subject,
    preview,
    tag,
    ...shell({ preview, heading, blocks, footer }),
  });

  switch (kind) {
    case 'welcome':
      return make(
        'Welcome to Little Sound',
        'Start with one activity your kids would love.',
        name ? `Welcome, ${name}.<br>Let&#39;s find something good.` : 'Welcome.<br>Let&#39;s find something good.',
        [
          {
            p: "I'm Kelly. My husband Evan and I are Seattle parents of two, and we built Little Sound because finding activities for our kids meant bouncing between websites, juggling dozens of tabs and giving up a lot of evenings.",
          },
          { p: "Here's how to make it work for you:", strong: true },
          {
            steps: [
              { icon: 'search', title: 'Find something your kids would love', text: 'Search activities, camps and sports across Seattle and nearby, by age and neighborhood.' },
              { icon: 'save', title: 'Save it', text: "When registration dates are posted, we'll email you before signup opens, so you're not refreshing a camp's website at midnight." },
              { icon: 'calendar', title: 'Plan the season', text: 'Add the sessions you pick to your Little Sound calendar, and sync it to the calendar app you already use.' },
            ],
          },
          {
            button: { label: 'Find an activity', href: discover },
            after: { lead: 'Or head straight to', label: 'your family page', href: dashboard },
          },
          { p: "One favor: reply and tell me what you're looking for this season. I read every reply." },
        ]
      );

    case 'day2-none':
      return make(
        'The one thing that makes this work',
        "Save one activity and we'll take it from there.",
        'Save one thing.<br>We&#39;ll take it from there.',
        [
          { p: hi },
          {
            p: "A quick tip: Little Sound starts working for you once you've saved an activity. Save anything your kids might like, even one you're not sure about yet.",
          },
          {
            p: "When its registration dates are posted, we'll email you before signup opens. No more checking camp websites to see whether it has started.",
          },
          { button: { label: 'Browse activities', href: discover } },
          { p: "On Discover, set your kids' ages and tap <strong>Save</strong> on anything that looks good." },
        ]
      );

    case 'day2-saved': {
      const n = input.savedCount ?? 0;
      const saved = n === 1 ? 'one activity' : `${n} activities`;
      return make(
        "You'll hear from us before signup opens",
        'Here is what happens with the activities you saved.',
        'Nice start.<br>Here&#39;s what happens next.',
        [
          { p: hi },
          { p: `You've saved ${saved}. From here, we keep an eye on them for you:` },
          {
            list: [
              "When registration dates are posted, we'll email you in the week before signup opens, and again when it opens.",
              "If a session you've added to your calendar changes or is cancelled, we'll tell you.",
            ],
          },
          { button: { label: 'See your saved activities', href: dashboard } },
          { p: 'You can turn these alerts off anytime from your family page.' },
        ]
      );
    }

    case 'day7':
      return make(
        'Put the season on your calendar',
        "Add the sessions you're going for and sync them to your phone.",
        'Put the season<br>on your calendar.',
        [
          { p: hi },
          {
            p: "Once you've picked a class or camp, open it on your family page and add the session you're going for. It goes on your Little Sound calendar.",
          },
          {
            p: 'Then sync that calendar to Google, Apple or Outlook from your family page. It stays up to date when a provider changes a date, so you only have to check one place.',
          },
          { button: { label: 'Open your family page', href: dashboard } },
        ]
      );

    case 'day14':
      return make(
        'A quick question from Kelly',
        'What are you still looking for?',
        'What are you<br>still looking for?',
        [
          { p: hi },
          {
            p: "You've had Little Sound for a couple of weeks now, and I'd love to know one thing: what are you still looking for?",
          },
          { p: "A kind of activity, a part of town, an age we don't cover well yet. Anything helps." },
          { p: 'Just hit reply. I read every one, and what you tell us shapes what we add next.' },
        ]
      );

    case 'tester-checkin':
      return make(
        'Did everything work?',
        'Two quick questions from Kelly.',
        'Did everything<br>work?',
        [
          { p: hi },
          { p: 'Thanks again for trying Little Sound. Two quick questions:' },
          { list: ['Did your tester code work?', 'Has anything been confusing or broken so far?'] },
          { p: 'Just hit reply. Even a one-line answer helps us a lot.' },
        ]
      );

    case 'tester-feedback':
      return make(
        'Five questions, five minutes',
        'Your honest answers shape what we build next.',
        'Five questions,<br>five minutes.',
        [
          { p: hi },
          { p: "You've been using Little Sound for about ten days. Here's what we'd love to know:" },
          {
            list: [
              'What were you looking for when you signed up?',
              'Did you find it? If not, what was missing?',
              'Did an alert ever arrive at the right moment?',
              'What almost made you stop using it?',
              'Would you tell a friend about it? Why or why not?',
            ],
          },
          { p: 'Hit reply and answer whichever you like. Short answers are perfect, and honest ones help most.' },
        ]
      );
  }
}
