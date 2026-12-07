import { reviewReasons, suggestionArea, agesText, AREA_ORDER, OTHER_AREA } from '@/lib/review-inbox';

let pass = 0, fail = 0;
const ok = (c: unknown, m: string) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };

const base = { neighborhood: 'Renton', age_min: 5, age_max: 12, serves: null, description: null };
ok(reviewReasons(base).length === 0, 'location + ages = ready');
ok(reviewReasons({ ...base, neighborhood: null }).join() === 'location', 'no location');
ok(reviewReasons({ ...base, age_min: null, age_max: null }).join() === 'ages', 'no ages');
ok(reviewReasons({ ...base, age_max: null }).length === 0, 'a lower age alone is enough');
ok(reviewReasons({ ...base, serves: 'Enrolled students only' }).join() === 'restricted', 'school only');
ok(reviewReasons({ ...base, description: 'A members-only swim team at the club.' }).join() === 'restricted', 'members only');
ok(reviewReasons({ ...base, serves: 'Open to all kids; no membership needed' }).length === 0, 'open programs are not restricted');
ok(reviewReasons({ neighborhood: null, age_min: null, age_max: null }).length === 2, 'two reasons');
ok(reviewReasons({ ...base, neighborhood: 'Kent' }).join() === 'outside', 'farther suburb = outside our area');
ok(reviewReasons({ ...base, neighborhood: 'Issaquah' }).length === 0 && reviewReasons({ ...base, neighborhood: 'Sammamish' }).length === 0, 'Issaquah and Sammamish are in (2026-12-06)');
ok(reviewReasons({ ...base, neighborhood: 'Citywide' }).length === 0 && reviewReasons({ ...base, neighborhood: 'Greenwood' }).length === 0, 'Seattle neighborhoods and Citywide are in');
ok(suggestionArea('search:soccer|tukwila') === 'Tukwila', 'area from search key');
ok(suggestionArea('search:camps|mercer-island') === 'Mercer Island', 'two-word area');
ok(suggestionArea('search:soccer|delridge') === 'Delridge', 'earlier area');
ok(suggestionArea('sub_12') === OTHER_AREA && suggestionArea(null) === OTHER_AREA, 'date-agent finds');
ok(AREA_ORDER[0] === 'West Seattle' && AREA_ORDER.at(-1) === OTHER_AREA && AREA_ORDER.includes('Redmond'), 'pill order');
ok(agesText(5, 14) === '5–14' && agesText(5, 18) === '5+' && agesText(0, 18) === 'All ages', 'ages text');
ok(agesText(6, null) === '6+' && agesText(null, 12) === 'Up to 12' && agesText(null, null) === null && agesText(7, 7) === '7', 'partial ages');

ok(reviewReasons({ ...base, age_min: null, age_max: null, ages_note: 'Kids and teens' }).length === 0, 'their age words count as ages');
ok(reviewReasons({ ...base, neighborhood: 'Eastside' }).length === 0 && reviewReasons({ ...base, neighborhood: 'South End' }).length === 0, 'area buckets are in our area');
console.log(`${pass} passed, ${fail} failed`);
