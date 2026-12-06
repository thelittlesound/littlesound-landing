// Promo codes (2026-12-06, approved mockup https://claude.ai/artifact/2u3q8eQwtnBnvg9HdvGNFf):
// a code turns Plus on for free until an admin ends it. Pure: safe to test.

export const CODE_RE = /^[A-Z0-9]{3,32}$/;
/** Failed tries allowed per account per hour. */
export const ATTEMPT_LIMIT = 10;

/** "winter-test " → "WINTERTEST"; null when it can't be a code. */
export function normalizeCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.replace(/[\s-]/g, '').toUpperCase();
  return CODE_RE.test(code) ? code : null;
}

/** How many families may use it: a whole number from 1 to 10,000, or empty for no limit. */
export function cleanMaxUses(raw: unknown): number | null | 'bad' {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 10_000 ? n : 'bad';
}

export function cleanNote(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const t = raw.replace(/\s+/g, ' ').trim().slice(0, 120);
  return t || null;
}

export type RedeemOutcome = 'ok' | 'invalid' | 'full' | 'already' | 'too_many' | 'has_plus';

export const REDEEM_MESSAGE: Record<Exclude<RedeemOutcome, 'ok'>, string> = {
  invalid: "That code isn't working. Check the spelling, or ask whoever sent it to you.",
  full: 'That code has been used by as many families as it allows. Ask whoever sent it to you.',
  already: "You've already used this code.",
  too_many: 'Too many tries for now. Please wait an hour and try again.',
  has_plus: 'Plus is already on for your family.',
};

export interface CodeUse {
  user_id: string;
  ended_at: string | null;
}

/** "12 of 20", "4 (no limit)". */
export function usedText(uses: number, max: number | null): string {
  return max == null ? `${uses} (no limit)` : `${uses} of ${max}`;
}

/** Families still on Plus through this code. */
export function activeUsers(uses: CodeUse[]): string[] {
  return uses.filter((u) => !u.ended_at).map((u) => u.user_id);
}
