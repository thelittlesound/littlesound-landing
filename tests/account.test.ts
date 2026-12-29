import { readFileSync } from 'node:fs';
import { buildAccountEmail } from '@/lib/account-emails';

let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const base = { firstName: 'Jo <b>', until: 'January 28', siteUrl: 'https://www.thelittlesound.com' };
const c = buildAccountEmail('closed', base), r = buildAccountEmail('reminder', base), e = buildAccountEmail('erased', { ...base, firstName: null });
ok(c.html.includes('January 28') && r.html.includes('January 28') && r.subject.includes('January 28'), 'closing emails give the date');
ok(c.html.includes('/families/login?next=/families/closed') && r.html.includes('/families/login?next=/families/closed'), 'and a way back');
ok(!e.html.includes('/families/') && e.html.includes('Hi there,'), 'the erased email has no account link, and works without a name');
for (const m of [c, r, e]) ok(m.html.includes('background:#F5EFE0') && m.html.includes('Less searching. More living.') && !m.html.includes('Email settings') && !m.html.includes('Unsubscribe') && m.text.includes('Kelly\nCo-founder\n') && !/Sherman/.test(m.html + m.text), `${m.tag}: branded, signed, plain text too, no dead settings link`);
ok(!r.subject.includes('undefined') && !/<[a-z]/i.test(buildAccountEmail('closed', { ...base, firstName: 'Jo' }).text), 'subject and plain text are clean');
ok(!c.html.includes('<b>'), 'names are escaped');

const root = process.env.LS_ROOT;
const read = (f: string) => readFileSync(`${root}/${f}`, 'utf8');
const sql = ['family-profiles', 'saved-activities', 'family-calendar', 'summer-plans', 'plus', 'billing', 'promo-codes', 'family-emails', 'removed-kids', 'account-changes'].map((f) => read(`supabase/${f}.sql`)).join('\n');
const eraser = read('supabase/account-changes.sql').split('function public.erase_family_data')[1];
for (const m of sql.matchAll(/create table if not exists public\.(\w+) \(([\s\S]*?)\n\);/g)) {
  if (!/references auth\.users/.test(m[2])) continue;
  ok(new RegExp(`(delete from|update) ${m[1]}\\b`).test(eraser), `erasing covers ${m[1]}`);
}
const mw = read('middleware.ts');
ok(mw.includes("from('account_closures')") && mw.includes("'/families/closed', '/api/families/account'"), 'closed accounts are gated, with a way back');
for (const f of ['app/api/cron/family-alerts/route.ts', 'app/api/cron/onboarding/route.ts']) ok(read(f).includes('closedUserIds()'), `${f} skips closed accounts`);
const acct = read('app/api/families/account/route.ts');
ok(acct.indexOf('checkPassword(user.email') < acct.indexOf('await eraseAccount('), 'erasing needs the password first');

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
