// Transactional email via Brevo, for server routes. No-ops (with a log line)
// when BREVO_API_KEY isn't set, e.g. local dev. Never throws — a failed
// notification shouldn't fail the action that triggered it.

const BREVO_API_KEY = process.env.BREVO_API_KEY;
export const TEAM_EMAIL = 'hello@thelittlesound.com';
// Every email is signed by Kelly (decided 2026-12-20), so it comes from her name.
export const SENDER_NAME = 'Kelly at Little Sound';

export interface EmailOptions {
  to: string;
  toName?: string;
  subject: string;
  html: string;
  /** Plain-text version, for mail apps that show text only (and spam filters that like both). */
  text?: string;
  replyTo?: string;
  /** Brevo tags: Brevo's statistics and webhook events are split by these. */
  tags?: string[];
  /** Extra headers, e.g. List-Unsubscribe. */
  headers?: Record<string, string>;
}

/** Sends and returns Brevo's message id (null if it wasn't sent). Never throws. */
export async function sendEmailWithId(opts: EmailOptions): Promise<string | null> {
  if (!BREVO_API_KEY) {
    console.log(`[notify] BREVO_API_KEY not set — skipped email "${opts.subject}" to ${opts.to}`);
    return null;
  }
  try {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': BREVO_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sender: { name: SENDER_NAME, email: TEAM_EMAIL },
        // No name is fine; a blank one makes Brevo refuse the whole email (2027-01-01).
        to: [opts.toName?.trim() ? { email: opts.to, name: opts.toName.trim() } : { email: opts.to }],
        replyTo: { email: opts.replyTo ?? TEAM_EMAIL },
        subject: opts.subject,
        htmlContent: opts.html,
        ...(opts.text ? { textContent: opts.text } : {}),
        ...(opts.tags && opts.tags.length ? { tags: opts.tags } : {}),
        ...(opts.headers ? { headers: opts.headers } : {}),
      }),
    });
    if (!res.ok) {
      console.error('[notify] Brevo error', res.status, await res.text());
      return null;
    }
    const body = await res.json().catch(() => ({}));
    return typeof body.messageId === 'string' ? body.messageId : 'sent';
  } catch (e) {
    console.error('[notify] Brevo request failed', e);
    return null;
  }
}

export async function sendEmail(opts: EmailOptions): Promise<boolean> {
  return (await sendEmailWithId(opts)) !== null;
}

/** Escape user-supplied text before putting it in an email. */
export function esc(value: string | null | undefined): string {
  return (value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Little Sound-styled email shell. `body` must already be escaped HTML. */
export function emailShell(heading: string, body: string, cta?: { label: string; href: string }) {
  return `
<div style="font-family:'DM Sans',Helvetica,sans-serif;max-width:560px;margin:0 auto;padding:32px 24px;color:#1C3A4A;">
  <h2 style="font-family:Georgia,serif;font-weight:400;color:#0D5C6E;margin:0 0 16px;">${heading}</h2>
  <div style="font-size:15px;line-height:1.6;color:#3A5A6A;">${body}</div>
  ${cta ? `<p style="margin-top:24px;"><a href="${cta.href}" style="display:inline-block;background:#0D5C6E;color:#fff;text-decoration:none;font-weight:600;padding:12px 24px;border-radius:999px;">${cta.label}</a></p>` : ''}
  <p style="font-size:12px;color:#7A9AAA;margin-top:32px;">Little Sound · Seattle · hello@thelittlesound.com</p>
</div>`;
}
