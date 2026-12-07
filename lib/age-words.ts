// Ages in the provider's own words (approved mockup 2026-12-06). When a site
// says "kids and teens" or "all ages" instead of numbers, the card quotes the
// words ("per icodeschool.com") and search uses a fixed range behind them.
// Never a guess from the type of program: no age words, no range.
// Pure and client-safe.

/** Fixed ranges for the words providers use. Several words → their union. */
const WORDS: [RegExp, number, number][] = [
  [/\binfants?\b|\bbab(y|ies)\b/, 0, 1],
  [/\btoddlers?\b/, 1, 3],
  [/\bpre-?school(ers?)?\b|\bpre-?k\b/, 3, 5],
  [/\bkindergarten\b/, 5, 6],
  [/\belementary\b|\bgrade school\b/, 5, 11],
  [/\btweens?\b/, 9, 12],
  [/\bmiddle school(ers?)?\b/, 11, 14],
  [/\bteens?\b|\bteenagers?\b/, 13, 18],
  [/\bhigh school(ers?)?\b/, 14, 18],
];

export interface WordAges {
  ageMin: number;
  ageMax: number;
  /** What the card shows: their words, tidied ("Kids and teens", "All ages"). */
  note: string;
}

/** The school/sports season a date falls in: Aug–Dec → that year, Jan–Jul → the year before. */
export function seasonYear(today: string): number {
  const [y, m] = today.split('-').map(Number);
  return m >= 8 ? y : y - 1;
}

const tidy = (s: string) => {
  const t = s.replace(/\s+/g, ' ').replace(/^["'“”‘’\s]+|["'“”‘’.\s]+$/g, '').trim();
  return t ? t[0].toUpperCase() + t.slice(1) : t;
};

/**
 * The range behind a provider's age words, or null when the words don't say.
 * today (YYYY-MM-DD) is for birth years ("born 2009–2017" → ages this season).
 */
export function agesFromWords(words: unknown, today: string): WordAges | null {
  if (typeof words !== 'string') return null;
  const note = tidy(words).slice(0, 60);
  const w = note.toLowerCase();
  if (!w) return null;
  if (/\ball ages\b|\bany age\b|\bevery age\b|\bages? 0\s*(-|–|to)\s*99\b/.test(w)) return { ageMin: 0, ageMax: 18, note: 'All ages' };

  // U-ages: "U9–U19" → 7–18, "U12" → 10–11 (Under-12 players are 10 and 11).
  // "10U" is the same as "U10" (Evan, 2026-12-07).
  const u = [...w.matchAll(/\bu-?(\d{1,2})\b|\b(\d{1,2})-?u\b/g)]
    .map((m) => Number(m[1] ?? m[2]))
    .filter((n) => n >= 4 && n <= 20);
  if (u.length) return { ageMin: Math.max(0, Math.min(...u) - 2), ageMax: Math.min(18, Math.max(...u) - 1), note };

  // Birth years: "born 2009–2017", "2015-2018 birth years".
  const years = [...w.matchAll(/\b(20[0-2]\d)\b/g)].map((m) => Number(m[1]));
  if (years.length && /born|birth/.test(w)) {
    const season = seasonYear(today);
    const min = season - Math.max(...years);
    const max = season - Math.min(...years);
    if (min >= 0 && max <= 19) return { ageMin: min, ageMax: Math.min(18, max), note };
  }

  let min = Infinity;
  let max = -Infinity;
  for (const [re, a, b] of WORDS) {
    if (re.test(w)) {
      min = Math.min(min, a);
      max = Math.max(max, b);
    }
  }
  // "Kids and teens", "children and teenagers": kids start at 5.
  if (max === 18 && min === 13 && /\b(kids|children|youth)\b/.test(w)) min = 5;
  if (min === Infinity) return null; // "kids", "youth" or "children" alone don't say
  return { ageMin: min, ageMax: max, note };
}

/** "https://www.icodeschool.com/renton-wa/" → "icodeschool.com" (for "per …"). */
export function siteName(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, '') || null;
  } catch {
    return null;
  }
}
