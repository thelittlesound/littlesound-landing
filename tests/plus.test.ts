import {
  kidsFor, fitReason, stageOf, signupOpenings, soonCount,
  seasonOf, nextSeason, seasonsFrom, seasonLabel,
  costOf, buildBudget, datedSeason, headlineSeason, money, FAMILY_KEY,
  openingWhen, type SignupActivity, type SignupKid, type BudgetPick,
} from '@/lib/plus';
import type { DateItem } from '@/lib/activity-dates';

let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };

const reg = (start: string, end: string | null = null, time: string | null = null): DateItem => ({
  kind: 'registration', label: null, start_date: start, end_date: end, days_of_week: null, start_time: time, end_time: null, location: null, notes: null, source_excerpt: null,
});
const ses = (start: string, end: string | null = null): DateItem => ({
  kind: 'session', label: null, start_date: start, end_date: end, days_of_week: null, start_time: null, end_time: null, location: null, notes: null, source_excerpt: null,
});
const act = (id: string, o: Partial<SignupActivity> = {}): SignupActivity => ({ id, title: `Program ${id}`, provider: 'P', category: 'Sports', ageMin: 6, ageMax: 12, agesKnown: true, ...o });

const ella: SignupKid = { id: 'k_ella0001', name: 'Ella', age: 10, interests: ['Sports', 'Arts'] };
const jack: SignupKid = { id: 'k_jack0001', name: 'Jack', age: 5, interests: ['Arts'] };
const kids = [ella, jack];
const none = new Map<string, string | null>();

// Who an activity is for
ok(kidsFor(act('1'), kids, none).join() === ella.id, 'sports 6–12 fits Ella (likes Sports), not Jack (5)');
ok(kidsFor(act('2', { category: 'Arts', ageMin: 3, ageMax: 12 }), kids, none).length === 2, 'arts 3–12 fits both');
ok(kidsFor(act('3', { category: 'STEM' }), kids, none).length === 0, 'interest not picked → no fit');
ok(kidsFor(act('4', { category: 'Early Childhood', ageMin: 3, ageMax: 5 }), kids, none).join() === jack.id, 'Early Childhood auto-matches a 5-year-old');
ok(kidsFor(act('5', { agesKnown: false, category: 'Arts' }), kids, none).length === 0, 'unknown ages never claimed as a fit');
ok(kidsFor(act('6', { title: 'Girls Volleyball' }), kids, none).length === 0, 'single-gender programs not suggested');
ok(kidsFor(act('7', { category: 'STEM' }), kids, new Map([['7', jack.id]])).join() === jack.id, 'saved for Jack → Jack, even off-interest');
ok(kidsFor(act('8', { category: 'STEM', ageMin: 8, ageMax: 12 }), kids, new Map([['8', null]])).join() === ella.id, 'saved for no child → whoever fits by age');
ok(kidsFor(act('9', { agesKnown: false }), [ella], new Map([['9', null]])).join() === ella.id, 'saved with unknown ages still shows');
ok(kidsFor(act('10', { category: 'Camps', theme: 'Arts', ageMin: 4, ageMax: 6 }), kids, none).join() === jack.id, 'camp theme matches interest');
const noInterests: SignupKid = { id: 'k_none0001', name: 'Sam', age: 8, interests: [] };
ok(kidsFor(act('11', { category: 'STEM' }), [noInterests], none).length === 1, 'no interests picked → any category at their age');

ok(fitReason(act('1'), ella) === 'Likes Sports', 'reason: liked category');
ok(fitReason(act('10', { category: 'Camps', theme: 'Arts' }), jack) === 'Likes Arts', 'reason: camp theme');
ok(fitReason(act('4', { category: 'Early Childhood' }), jack) === 'Early Childhood', 'reason: Early Childhood never says "likes"');
ok(fitReason(act('11', { category: 'STEM' }), noInterests) === 'Fits age 8', 'reason: age only');

// Stages
const T = '2026-11-22';
ok(stageOf('2026-11-22', null, T) === 'week', 'opens today → this week');
ok(stageOf('2026-11-29', null, T) === 'week' && stageOf('2026-11-30', null, T) === 'month', '7-day edge');
ok(stageOf('2026-12-23', null, T) === 'month' && stageOf('2026-12-24', null, T) === 'later', '31-day edge');
ok(stageOf('2027-06-01', null, T) === null, 'beyond the horizon → hidden');
ok(stageOf('2026-11-01', '2026-12-01', T) === 'open', 'opened, not closed → open now');
ok(stageOf('2026-11-01', '2026-11-10', T) === null && stageOf('2026-11-01', null, T) === null, 'past openings dropped');

const dates = new Map<string, DateItem[]>([
  ['1', [reg('2026-12-02', null, '09:00'), reg('2026-12-02', null, '09:00'), reg('2026-03-01', '2026-03-10')]],
  ['2', [reg('2026-12-15')]],
  ['4', [reg('2026-11-15', '2026-12-31')]],
  ['10', [ses('2027-07-06', '2027-07-10')]],
]);
const r = signupOpenings({ activities: [act('1'), act('2', { category: 'Arts', ageMin: 3, ageMax: 12 }), act('3', { category: 'STEM' }), act('4', { category: 'Early Childhood', ageMin: 3, ageMax: 5 }), act('10', { category: 'Camps', theme: 'Arts', ageMin: 4, ageMax: 6 }), act('12', { category: 'Arts', ageMin: 3, ageMax: 12 }), act('1')], kids, dates, saved: new Map([['2', null]]), today: T });
ok(r.openings.length === 3, `three openings (dupes, past and non-fits dropped), got ${r.openings.length}`);
ok(r.openings[0].activityId === '4' && r.openings[0].stage === 'open', 'open now comes first');
ok(r.openings[1].activityId === '1' && r.openings[1].time === '09:00', 'then soonest');
ok(r.openings.find((o) => o.activityId === '2')!.saved && r.openings.find((o) => o.activityId === '2')!.reason === null, 'saved: marked, no reason');
ok(r.openings.find((o) => o.activityId === '1')!.reason === 'Likes Sports', 'unsaved: one true reason');
ok(r.undatedTotal === 2 && r.undated[jack.id] === 2 && r.undated[ella.id] === 1, `undated counts per child (${JSON.stringify(r.undated)})`);
ok(soonCount(r.openings) === 2, 'tile count = next month only');

ok(openingWhen('2026-12-02', '09:00', T) === 'Wed, Dec 2 at 9am', `opening when (${openingWhen('2026-12-02', '09:00', T)})`);
ok(openingWhen(T, null, T) === 'today' && openingWhen('2026-11-23', '13:30', T) === 'tomorrow at 1:30pm', 'today / tomorrow');
ok(openingWhen('2027-01-05', null, T) === 'Tue, Jan 5, 2027', 'other year shows the year');

// Seasons
ok(seasonOf('2026-12-05') === '2027-winter' && seasonOf('2027-02-28') === '2027-winter', 'winter spans the new year');
ok(seasonOf('2027-03-01') === '2027-spring' && seasonOf('2027-06-01') === '2027-summer' && seasonOf('2026-11-22') === '2026-fall', 'season boundaries');
ok(nextSeason('2026-fall') === '2027-winter' && nextSeason('2027-winter') === '2027-spring', 'next season');
ok(seasonsFrom(T).join() === '2026-fall,2027-winter,2027-spring,2027-summer', 'four tabs from today');
ok(seasonLabel('2027-winter') === 'Winter 2026–27' && seasonLabel('2027-spring') === 'Spring 2027', 'labels');

// Costs
const saved = (o: any) => ({ activity_id: 'a', title: 'A', provider: 'P', category: 'Camps', price: 300, price_unit: 'season', kid_id: null, ...o });
ok(costOf(saved({}), '2027-spring', undefined, []).kind === 'listed', 'per season → counted');
ok(costOf(saved({ price_unit: 'camp' }), '2027-spring', undefined, []).kind === 'listed', 'per camp → counted');
ok(costOf(saved({ price: null }), '2027-spring', undefined, []).kind === 'unknown', 'no price → fees on their site');
ok(costOf(saved({ price_unit: 'month' }), '2027-spring', undefined, []).kind === 'rate', 'per month → shown, not counted');
ok(costOf(saved({ price_unit: 'class' }), '2027-spring', undefined, []).kind === 'rate', 'per class → shown, not counted');
ok(costOf(saved({ price_unit: 'week' }), '2027-summer', undefined, []).kind === 'rate', 'per week, no weeks picked → not counted');
const wk = (start: string, end: string, kidId: string | null = null, status = 'active'): BudgetPick => ({ activityId: 'a', kidId, status, item: ses(start, end) });
const two = costOf(saved({ price_unit: 'week', price: 325 }), '2027-summer', undefined, [wk('2027-07-06', '2027-07-10'), wk('2027-07-13', '2027-07-17'), wk('2027-07-20', '2027-07-24', null, 'gone')]);
ok(two.kind === 'listed' && two.cents === 65000, 'per week × weeks on the calendar (gone weeks dropped)');
ok(costOf(saved({ price_unit: 'week' }), '2027-summer', undefined, [{ activityId: 'a', kidId: null, status: 'active', item: ses('2027-06-01', '2027-08-31') }]).kind === 'rate', 'a long session is not a camp week');
const yours = costOf(saved({ price: null }), '2027-spring', { activity_id: 'a', season: null, amount_cents: 12000 }, []);
ok(yours.kind === 'yours' && yours.cents === 12000, 'parent amount wins');
ok(money(90500) === '$905' && money(1250) === '$12.50', 'money format');

// Seasons from dates
ok(datedSeason('a', [wk('2027-07-06', '2027-07-10')], [], T) === '2027-summer', 'season from a picked week');
ok(datedSeason('a', [], [ses('2027-03-03', '2027-05-30')], T) === '2027-spring', 'season from the listing');
ok(datedSeason('a', [], [ses('2026-10-01', '2027-01-30')], T) === '2026-fall', 'running now → this season');
ok(datedSeason('a', [], [], T) === null, 'no dates → none');

// Budget
const b = buildBudget({
  saved: [
    saved({ activity_id: 'x', price: 325, price_unit: 'camp', kid_id: ella.id }),
    saved({ activity_id: 'y', price: 300, kid_id: ella.id }),
    saved({ activity_id: 'z', price: null, kid_id: ella.id }),
    saved({ activity_id: 'w', price: 220, price_unit: 'session', kid_id: jack.id }),
    saved({ activity_id: 'v', price: 99, price_unit: 'month', kid_id: null }),
    saved({ activity_id: 'u', price: 50, kid_id: null }),
  ],
  kids: [{ id: ella.id, name: 'Ella' }, { id: jack.id, name: 'Jack' }],
  picks: [],
  dates: new Map([['x', [ses('2027-04-06', '2027-04-10')]], ['w', [ses('2027-03-02', '2027-05-28')]]]),
  entries: [
    { activity_id: 'y', season: '2027-spring', amount_cents: null },
    { activity_id: 'z', season: '2027-spring', amount_cents: null },
    { activity_id: 'v', season: '2027-spring', amount_cents: null },
  ],
  limits: [{ kid_key: ella.id, season: '2027-spring', limit_cents: 100000 }],
  today: T,
});
const spring = b.seasons.find((s) => s.key === '2027-spring')!;
const e = spring.kids.find((k) => k.kidKey === ella.id)!;
ok(e.items.length === 3 && e.totalCents === 62500 && e.notCounted === 1, `Ella spring: 625 listed, 1 not counted (${e.totalCents})`);
ok(e.limitCents === 100000, 'limit carried');
ok(spring.kids.find((k) => k.kidKey === jack.id)!.totalCents === 22000, 'Jack spring from listing dates');
ok(spring.kids.some((k) => k.kidKey === FAMILY_KEY && k.notCounted === 1), 'unassigned item → "not tied to a child", rate not counted');
ok(spring.totalCents === 84500, 'family total');
ok(b.undated.length === 1 && b.undated[0].activityId === 'u', 'no season → undated list');
ok(b.seasons.find((s) => s.key === '2026-fall')!.kids.every((k) => k.kidKey !== FAMILY_KEY), 'family card only where it has items');
ok(headlineSeason(b.seasons)!.key === '2027-spring', 'tile shows the first season with anything');
const one = buildBudget({ saved: [saved({ activity_id: 'q', kid_id: null })], kids: [{ id: ella.id, name: 'Ella' }], picks: [], dates: new Map([['q', [ses('2027-04-01', '2027-04-30')]]]), entries: [], limits: [], today: T });
ok(one.seasons.find((s) => s.key === '2027-spring')!.kids[0].kidKey === ella.id, 'one child: unassigned saves are theirs');

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
