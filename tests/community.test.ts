import { COMMUNITY_MIN, keepPrivate, visibleCategories } from '@/lib/community';
import { CATEGORY_NAMES, normalizeInterests } from '@/lib/categories';
import { picksFor } from '@/lib/picks';
import { kidsFor } from '@/lib/plus';
import { summerIdeas, summerWeeks } from '@/lib/summer';
import { buildAlertEmail, planFamily } from '@/lib/family-alerts';
import { kindsOf } from '@/lib/kinds';
import { parse } from '@/lib/search';
import { allQueries, cleanClub, isNewCommunity, CITY_AREA } from '@/lib/discovery-logic';

let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };

// What's kept private
ok(keepPrivate({ title: 'Girl Scout Troops', category: 'Community' }), 'the whole Community category');
ok(['LGBTQ+ Youth Group', 'Black Girls/Enbies Matter', 'Camp for trans youth', 'BIPOC Climbing Night', 'Filipino Youth Dance', 'Native American Youth Basketball'].every((title) => keepPrivate({ title, category: 'Sports' })), 'identity groups filed under any category');
ok(keepPrivate({ title: 'Camp Ten Trees', category: 'Camps', description: 'A summer camp for LGBTQ+ kids and their friends.' }) && keepPrivate({ title: 'X', category: 'Arts', serves: 'Latino students' }), 'said in the description or who can join');
ok(['Black Belt Kids Karate', 'Native Plants Garden Class', 'Saturday Japanese Classes', 'All Gender Track and Field', 'Asian Cooking for Kids', 'Kids Soccer'].every((title) => !keepPrivate({ title, category: 'Sports' })), 'ordinary listings are untouched');
ok(!keepPrivate({ title: 'Art Camp', category: 'Camps', description: 'Fun for everyone. Our staff welcome LGBTQ+ families.' }), 'merely welcoming is not "for"');

// Never suggested for a child
const L = (id: string, o: Record<string, unknown> = {}) => ({ id, title: 'T' + id, provider: 'P' + id, category: 'Arts', neighborhood: 'Citywide', website: '', ageMin: 5, ageMax: 18, price: 0, level: null, ...o }) as any;
const kid = { id: 'k_ella0001', name: 'Ella', age: 12, interests: [] as string[] };
const list = [L('1', { category: 'Community', title: 'LGBTQ+ Youth Group' }), L('2', { title: 'Queer Youth Art Night' }), L('3')];
ok(picksFor(kid, 'new', list).picks.map((p) => p.a.id).join() === '3', 'not in "Something new" picks');
ok(list.map((a) => kidsFor(a, [kid], new Map()).length).join() === '0,0,1', 'not in signups opening, so not in Plus emails');
ok(kidsFor(list[0], [kid], new Map([['1', null]])).length === 1, 'still there once a parent saved it');
const { weeks } = summerWeeks('2027-01-01');
const camps = [L('1', { category: 'Camps', title: 'Summer Camp for Trans Youth' }), L('2', { category: 'Camps', title: 'Summer Camp' })];
const ideas = (saved: Map<string, string | null>) => summerIdeas({ catalog: camps, dates: new Map(), kid, week: weeks[0], saved, planned: new Set(), window: { from: weeks[0].start, to: weeks[9].start }, today: '2027-01-01' }).map((i) => i.activityId).join();
ok(ideas(new Map()) === '2' && ideas(new Map([['1', null]])).includes('1'), 'not a summer idea unless saved');
ok(normalizeInterests(['Community', 'Arts']).join() === 'Arts', 'not an interest');

// Never named in an email
const act = { activityId: '1', title: 'Secret Group', provider: 'Secret House', website: 'https://secret.example', neighborhood: 'Secretville', private: true };
const base = { label: 'Secret cohort', start_date: null, end_date: null, days_of_week: null, start_time: null, end_time: null, location: 'Secret Hall', notes: null, source_excerpt: 'x' };
const reg = { ...base, kind: 'registration', start_date: '2027-01-05' } as any;
const ses = (d: string) => ({ ...base, kind: 'session', start_date: d, end_date: d }) as any;
const mail = (alerts: any[]) => { const e = buildAlertEmail({ firstName: 'K', alerts, siteUrl: 'https://s.example', unsubscribeUrl: null }); return e.subject + e.html + e.text; };
const p1 = planFamily({ today: '2027-01-01', saved: [act], picks: [], dates: new Map([['1', [reg]]]) });
ok(p1.alerts.length === 1 && !/secret/i.test(mail(p1.alerts)) && /An activity you saved/.test(mail(p1.alerts)), 'registration email: no name, provider, label or link');
const p2 = planFamily({ today: '2027-01-01', saved: [act], picks: [{ id: 'a', activity_id: '1', session_key: 'x', item: ses('2027-02-01'), status: 'active' }], dates: new Map([['1', [ses('2027-02-08')]]]) });
const p3 = planFamily({ today: '2027-01-01', saved: [act], picks: [{ id: 'a', activity_id: '1', session_key: 'x', item: ses('2027-02-01'), status: 'active' }], dates: new Map() });
ok([p2, p3].every((p) => p.alerts.length === 1 && !/secret/i.test(mail(p.alerts))), 'changed and gone emails: same');
ok(/Secret Group/.test(mail(planFamily({ today: '2027-01-01', saved: [{ ...act, private: false }], picks: [], dates: new Map([['1', [reg]]]) }).alerts)), 'other listings are named as before');

// Tile, kinds, search
ok(!visibleCategories(CATEGORY_NAMES, COMMUNITY_MIN - 1).includes('Community') && visibleCategories(CATEGORY_NAMES, COMMUNITY_MIN).includes('Community') && visibleCategories(CATEGORY_NAMES, 3, 'Community').length === 15, 'tile appears at 15');
const kinds = (title: string, subcategory?: string) => kindsOf({ category: 'Community', title, subcategory }).join();
ok(kinds('Girl Scout Troops') === 'clubs' && kinds('Black Girls/Enbies Matter') === 'culture' && kinds('Seattle Youth Commission') === 'lead' && kinds('Filipino Youth Mentoring') === 'mentoring,culture' && kinds('Evenings', 'Teen Spaces') === 'teen', 'kinds: ' + kinds('Filipino Youth Mentoring'));
ok(parse('girl scouts near 98126').cat === 'Community' && parse('girl scouts near 98126').words === 'scouts' && parse('teen center').kind === 'teen' && parse('math tutoring').cat === 'Academic', 'search');

// Finding them
const org = { organization: 'City of Seattle', website: 'https://seattle.gov' };
const listed = [{ business: 'Seattle Parks', title: 'Youth Track & Field', website: 'https://www.seattle.gov/parks' }];
ok(isNewCommunity({ ...org, title: 'Seattle Youth Commission' }, listed, []), 'an organization we know can have a community program');
ok(!isNewCommunity({ ...org, title: 'Track and Field for Teens' }, listed, []), 'but not one we already list');
const gs = { organization: 'Girl Scouts of Western Washington', website: 'https://girlscoutsww.org' };
ok(!isNewCommunity({ ...gs, title: 'Girl Scouts: Join a Troop' }, [], [{ business: gs.organization, title: 'Girl Scout Troops', website: gs.website }]), 'the same thing found twice is listed once');
ok(allQueries().filter((q) => q.sport.category === 'Community').length === 24 && !allQueries().some((q) => q.area === CITY_AREA && q.sport.category !== 'Community'), '24 community searches');
const c = cleanClub({ organization: 'Lambert House', website: 'https://l.example', neighborhood: 'Seattle', age_min: 10, age_max: 22 }, CITY_AREA);
ok(!('skip' in c) && c.neighborhood === 'Citywide' && c.ageMin === 10 && c.ageMax === 18, 'city-wide kept; ages 10–22 → 10 and up');

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
