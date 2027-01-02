import { isOneTime, isPastYear, placeFromTitle, triage } from '@/lib/suggestion-triage';

let pass = 0, fail = 0;
const ok = (c: unknown, m: string) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const today = '2027-01-01', now = Date.parse('2027-01-01T20:00:00Z');
const base = { title: 'Youth Judo', category: 'Martial Arts', found_on: 'search:judo|renton', neighborhood: 'Renton' as string | null, age_min: 5 as number | null, age_max: 12 as number | null, created_at: '2027-01-01T00:00:00Z', second_look_at: null as string | null };
const go = (o: Record<string, unknown> = {}) => triage({ ...base, ...o } as any, today, now);
const noAges = { age_min: null, age_max: null }, looked = { second_look_at: '2027-01-01T00:00:00Z' };

ok(go().action === 'add', 'place and ages known');
ok(go(noAges).action === 'look', 'no ages: the agent reads their site first');
ok(go({ ...noAges, ...looked }).action === 'add', 'still no ages: live, shown as unknown');
ok(go({ ...noAges, created_at: '2026-12-20T00:00:00Z' }).action === 'add', 'never read in a week: live');
ok(go({ neighborhood: null }).action === 'look' && go({ neighborhood: null, ...looked }).action === 'skip', 'no place: read, then skip');
ok(go({ neighborhood: null, created_at: '2026-12-20T00:00:00Z' }).action === 'look', 'no place: a week of waiting is no reason to skip it unread');
ok(go({ neighborhood: null, second_look: 'Place: not on their site (x)' }).action === 'skip', 'place already looked for');
ok(go({ neighborhood: 'Kent' }).action === 'skip', 'outside our area');
ok(go({ serves: 'Enrolled students only' }).action === 'hold', 'school only is held');
ok(go({ category: null }).action === 'person', 'no category needs a person');

ok(isOneTime('BOLD & GOLD Open House and Orientation', 'Outdoor') && isOneTime('MY Southeast January Concert', 'Music') && isOneTime('State Qualifier Chess Tournaments', 'Academic') && isOneTime('Girls Summer 2027 Travel Team Tryouts', 'Sports'), 'one-time events');
ok(!isOneTime('Winter Frost One Day Tournament Training Chess Camp', 'Camps') && !isOneTime('Tournament Training Class', 'Sports') && !isOneTime('Travel Basketball Teams', 'Sports') && !isOneTime('Star Lantern Workshop', 'Arts'), 'programs are kept');
ok(isPastYear('Junior Summer Tennis Camps 2026', today) && !isPastYear('Spring 2027', today) && !isPastYear('School year 2026-2027', today) && !isPastYear('Judo', today), 'past years');

const found = { found_on: 'sub_1' };
ok(go({ ...found, title: 'Mid-Winter Break – Redmond', neighborhood: 'Northeast Seattle' }).neighborhood === 'Redmond', "the title's place wins over the listing it was found on");
ok(go({ ...found, title: 'Intensive at Edmonds College', neighborhood: 'Shoreline' }).action === 'skip', 'title names a town outside');
ok(placeFromTitle({ ...base, ...found, title: 'Camps (Edmonds, Kirkland, Redmond)', neighborhood: 'Eastside' } as any) === null, 'several places keep the region');
ok(placeFromTitle({ ...base, title: 'Judo in Bellevue' } as any) === null, 'searches confirm the place themselves');
ok(placeFromTitle({ ...base, ...found, title: 'Kids Camp' } as any) === null, 'no place in the title');
console.log(`${pass} passed, ${fail} failed`);
