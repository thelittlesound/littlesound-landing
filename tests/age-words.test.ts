import { agesFromWords, seasonYear, siteName } from '@/lib/age-words';

let pass = 0, fail = 0;
const ok = (c: unknown, m: string) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const r = (w: string) => agesFromWords(w, '2026-12-06');
const is = (w: string, min: number, max: number) => {
  const x = r(w);
  ok(x && x.ageMin === min && x.ageMax === max, `${w} → ${min}–${max} (got ${x ? `${x.ageMin}–${x.ageMax}` : 'null'})`);
};

is('all ages', 0, 18);
ok(r('All ages and beginners welcome')!.note === 'All ages', 'all ages label');
is('kids and teens', 5, 18);
ok(r('kids and teens')!.note === 'Kids and teens', 'their words, capitalized');
is('children and teenagers', 5, 18);
is('teens', 13, 18);
is('preschoolers', 3, 5);
is('babies, toddlers and preschoolers', 0, 5);
is('elementary to high school', 5, 18);
is('middle school', 11, 14);
is('U9–U19', 7, 18);
is('U12', 10, 11);
is('10u–18u', 8, 17);
is('12U', 10, 11);
is('U-10 and 14-U', 8, 13);
ok(r('10U–18U')!.ageMin === r('U10–U18')!.ageMin && r('10u-18u')!.ageMax === r('U10-U18')!.ageMax, '10U and U10 are the same');
is('born 2009–2017', 9, 17);
ok(r('kids') === null && r('youth') === null && r('children') === null, 'kids/youth/children alone say nothing');
ok(r('') === null && agesFromWords(null, '2026-12-06') === null, 'empty');
ok(seasonYear('2026-12-06') === 2026 && seasonYear('2027-03-01') === 2026 && seasonYear('2027-08-15') === 2027, 'season year');
ok(siteName('https://www.icodeschool.com/renton-wa/') === 'icodeschool.com' && siteName('nope') === null, 'site name');

console.log(`${pass} passed, ${fail} failed`);
