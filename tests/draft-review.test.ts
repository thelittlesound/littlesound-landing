import { decide, describeItem } from '@/lib/date-agent-logic';
import { dateInQuote, lookReason, safeDates, seasonTied, yearDoubtful, yearProven, yearSettled } from '@/lib/draft-review';
import { allRows } from '@/lib/all-rows';

let pass = 0, fail = 0;
const ok = (c: unknown, m: string) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const it = (o: Record<string, unknown> = {}) => ({
  kind: 'session' as const, label: null, start_date: null, end_date: null, days_of_week: null,
  start_time: null, end_time: null, location: null, notes: null, source_excerpt: null, ...o,
}) as any;

// The year
ok(yearProven(it({ start_date: '2027-06-28', source_excerpt: '2027 Camps June 28' })), 'year written');
ok(yearProven(it({ start_date: '2027-01-10', source_excerpt: 'Starting 1/10/27 Sunday' })), 'short year written');
ok(yearProven(it({ start_date: '2027-01-25', end_date: '2027-03-29', source_excerpt: 'Mondays, 5:15, January 25–March 29' })), 'weekday fits both ends');
ok(!yearProven(it({ start_date: '2026-01-25', end_date: '2026-03-29', source_excerpt: 'Mondays, January 25–March 29' })), 'weekday does not fit another year');
ok(yearProven(it({ start_date: '2027-04-12', end_date: '2027-04-16', source_excerpt: 'April 12-16' })), 'Monday to Friday week');
ok(!yearProven(it({ start_date: '2027-06-15', end_date: '2027-06-19', source_excerpt: '6/15-6/19' })), "last year's week lands Tuesday to Saturday");
ok(yearDoubtful(it({ start_date: '2027-06-15', end_date: '2027-06-19', source_excerpt: '6/15-6/19' })), 'and looks doubtful');
ok(yearDoubtful(it({ start_date: '2027-02-11', end_date: '2027-02-15', source_excerpt: 'February 11-15' })), 'Thursday to Monday camp');
ok(!yearDoubtful(it({ start_date: '2027-07-06', end_date: '2027-07-09', source_excerpt: 'Jul 06 - Jul 09' })), 'short holiday week is fine');
const week = (a: string, b: string, q: string) => it({ start_date: a, end_date: b, source_excerpt: q });
const weeks = [week('2027-04-12', '2027-04-16', 'Apr 12-16'), week('2027-06-21', '2027-06-25', 'Jun 21-25'), week('2027-06-28', '2027-07-02', 'Jun 28-Jul 2')];
const short = week('2027-07-06', '2027-07-09', 'Jul 6-9');
ok(yearSettled([...weeks, short], [short]) && !yearSettled([...weeks.slice(1), short], [short]), 'three proven weeks settle the page, two do not');
const bad = week('2027-02-11', '2027-02-15', 'Feb 11-15');
ok(!yearSettled([...weeks, bad], [bad]), 'one that argues against the year stops it');

// Seasons and quotes
ok(seasonTied(it({ label: 'Summer Camp (June–August)', days_of_week: ['MO'] })), 'undated summer camp');
ok(!seasonTied(it({ label: 'Fridays at the library', days_of_week: ['FR'] })) && !seasonTied(it({ label: 'Spring', start_date: '2027-03-01' })), 'plain weekly and dated are fine');
ok(dateInQuote(it({ start_date: '2027-06-21', source_excerpt: 'Jun 21 - 25' })) && dateInQuote(it({ start_date: '2027-02-22', source_excerpt: '2/22 - 2/23' })) && dateInQuote(it({})), 'date shown in the quote');
ok(!dateInQuote(it({ start_date: '2027-03-02', source_excerpt: 'Registration opens at noon!' })) && !dateInQuote(it({ start_date: '2027-06-02', source_excerpt: 'June 21' })), 'date missing from the quote');

// What publishes without asking
const base = { items: [it({ start_date: '2027-04-12', end_date: '2027-04-16', source_excerpt: 'April 12-16' })], yearInferred: [true], verified: [true], warnings: [] as string[], current: [], currentHumanEdited: false, today: '2027-01-01' };
ok(decide(base).action === 'publish', 'weekday-proven camp publishes, though months away');
ok(decide({ ...base, autoPublish: false }).action === 'review', 'switch off: waits');
ok(decide({ ...base, warnings: ['Anything at all'] }).action === 'review', 'any doubt waits');
ok(decide({ ...base, verified: [false] }).action === 'review', 'unmatched wording waits');
ok(decide({ ...base, currentHumanEdited: true, current: [it({ start_date: '2027-05-01' })] }).action === 'review', 'hand-set dates wait');
const far = decide({ ...base, items: [it({ start_date: '2027-06-05', source_excerpt: 'June 5' })] });
ok(far.action === 'review' && /say the year/.test(far.reason), 'no year, months away');
const near = decide({ ...base, items: [it({ start_date: '2027-01-20', source_excerpt: 'January 20' })] });
ok(near.action === 'review' && !/say the year/.test(near.reason) && lookReason({ items: [it({ start_date: '2027-01-20', source_excerpt: 'January 20' })], warnings: [], reason: near.reason }) === null, 'no year but soon: one click, not automatic');
ok(decide({ ...base, items: [bad] }).action === 'review' && /say the year/.test(decide({ ...base, items: [bad] }).reason), 'soon but crosses a weekend: needs a look');
ok(decide({ ...base, yearInferred: [false], items: [it({ start_date: '2027-06-05', source_excerpt: 'June 5' })] }).action === 'publish', 'year stated on the page');
ok(decide({ ...base, items: [it({ label: 'Spring games', days_of_week: ['SA'], source_excerpt: 'Saturdays' })] }).action === 'review', 'undated season class waits');
ok(decide({ ...base, current: base.items }).action === 'noop' && decide({ ...base, current: base.items, autoPublish: false }).action === 'noop', 'unchanged stays unchanged');
ok(decide({ ...base, items: [], yearInferred: [], verified: [] }).action === 'none', 'nothing found');

// Dates of a suggested listing going live
const n = (...items: any[]) => safeDates(items, '2027-01-01').length;
ok(n(week('2027-07-07', '2027-07-11', 'July 7th – July 11th'), week('2027-07-14', '2027-07-18', 'July 14th – July 18th')) === 0, 'camps from a past summer are left off');
ok(n(week('2027-12-28', '2027-12-30', 'December 28-30')) === 0, 'a break that just ended is not next year\'s');
ok(n(week('2027-01-15', '2027-01-15', 'Jan 15 at 10:00 am')) === 1, 'soon, no year: shown');
ok(n(...weeks, short) === 4, 'a settled page keeps every week');
ok(n(it({ label: 'Summer Camp', days_of_week: ['MO'] }), it({ label: 'Judo', days_of_week: ['MO'] })) === 1, 'undated summer class is left off');

// Sorting
const d = (reason: string, warnings: string[] = [reason.replace('The AI flagged: ', '')], items = base.items) => ({ items, warnings, reason });
ok(lookReason(d('The AI flagged: Dropped AI item 3 (needs an open or close date).')) === null, 'a left-out entry is no reason to wait');
ok(lookReason(d('The AI flagged: Camp dates are marked "subject to change".')) === null, 'subject to change is ready');
ok(lookReason(d('The AI flagged: Kinder Choir end time differs: one page says 4:50, another 4:45.'))?.group === 'conflict', 'times differ');
ok(lookReason(d('x', ['It appears to be a different, past-season session and was not recorded.'])) === null, '"different" is not "differs"');
ok(lookReason(d('The AI flagged: The range covers both Issaquah and Everett.'))?.group === 'place', 'other place');
ok(lookReason(d('The AI flagged: 2027-09-01 is a placeholder for the month.'))?.group === 'missing', 'guessed date');
ok(lookReason({ items: [], warnings: [], reason: 'The site no longer shows the 1 upcoming date we have.' })?.group === 'missing', 'site dropped the dates');
ok(lookReason(d("1 of 1 date couldn’t be matched word-for-word on the page", []))?.group === 'missing', 'unmatched');
ok(lookReason(d('You set this listing’s dates by hand; the agent found different ones', []))?.group === 'conflict', 'by hand');
ok(describeItem(base.items[0], '2027-01-01').includes('Apr 12'), 'describe');
ok(describeItem(it({ end_date: '2027-02-18', days_of_week: ['TU'] }), '2027-01-01') === 'until Feb 18 Tue', 'end date only reads as until');

// More than 1,000 rows
(async () => {
  const table = Array.from({ length: 2345 }, (_, i) => i);
  let calls = 0;
  const r = await allRows<number>(async (a, b) => { calls++; return { data: table.slice(a, b + 1), error: null }; });
  ok(r.data.length === 2345 && r.data[2344] === 2344 && calls === 3, 'reads past 1,000 rows');
  ok((await allRows<number>(async (a) => ({ data: a ? [] : table.slice(0, 1000), error: null }))).data.length === 1000, 'exactly 1,000');
  ok((await allRows(async () => ({ data: null, error: { message: 'x' } }))).error?.message === 'x', 'passes an error on');
  console.log(`${pass} passed, ${fail} failed`);
})();
