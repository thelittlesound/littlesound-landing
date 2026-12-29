// Maps a Brevo transactional webhook event to the email_log columns it fills.
// Pure, so it can be tested. Brevo sends one JSON event per request, e.g.
// {"event":"opened","email":"…","message-id":"<…@smtp-relay.mailin.fr>","date":"2026-12-24 10:00:00","ts_event":1766570400,"tag":"onb-welcome"}

export type LogUpdate = Partial<{
  delivered_at: string;
  opened_at: string;
  clicked_at: string;
  bounced_at: string;
  bounce_type: string;
  spam_at: string;
  unsubscribed_at: string;
}>;

export interface ParsedEvent {
  messageId: string;
  /** The column that records this event (to fill only if still empty). */
  column: keyof LogUpdate;
  update: LogUpdate;
}

export function parseBrevoEvent(body: unknown): ParsedEvent | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  const event = typeof b.event === 'string' ? b.event : '';
  const messageId = typeof b['message-id'] === 'string' ? (b['message-id'] as string).trim() : '';
  if (!event || !messageId) return null;
  const ts = typeof b.ts_event === 'number' ? b.ts_event : typeof b.ts === 'number' ? b.ts : null;
  const at = ts ? new Date(ts * 1000).toISOString() : new Date().toISOString();

  switch (event) {
    case 'delivered':
      return { messageId, column: 'delivered_at', update: { delivered_at: at } };
    case 'opened':
    case 'unique_opened':
    case 'proxy_open':
    case 'unique_proxy_open':
      return { messageId, column: 'opened_at', update: { opened_at: at } };
    case 'click':
      return { messageId, column: 'clicked_at', update: { clicked_at: at } };
    case 'hard_bounce':
    case 'soft_bounce':
    case 'blocked':
    case 'invalid_email':
    case 'error':
      return { messageId, column: 'bounced_at', update: { bounced_at: at, bounce_type: event } };
    case 'spam':
      return { messageId, column: 'spam_at', update: { spam_at: at } };
    case 'unsubscribed':
      return { messageId, column: 'unsubscribed_at', update: { unsubscribed_at: at } };
    default:
      return null; // request, deferred, etc.: nothing to record
  }
}
