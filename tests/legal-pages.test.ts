import { readFileSync } from 'fs';
import { join } from 'path';

let pass = 0, fail = 0;
const ok = (c: unknown, m: string) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const root = process.env.LS_ROOT ?? process.cwd();
const read = (p: string) => readFileSync(join(root, p), 'utf8');

const list = read('middleware.ts').match(/GATE_EXEMPT_PATHS = \[([^\]]*)\]/)![1].match(/'([^']+)'/g)!.map((x) => x.slice(1, -1));
const open = (path: string) => list.some((p) => path === p || path.startsWith(`${p}/`));

ok(open('/privacy') && open('/terms'), 'privacy and terms need no site password');
for (const p of ['/', '/discover', '/about', '/families/signup', '/families/dashboard', '/providers/signup', '/admin', '/privacy-notes', '/images/founders.png'])
  ok(!open(p), `${p} still needs the site password`);

const waitlist = read('app/api/waitlist/route.ts');
ok(waitlist.includes('status: 410') && !waitlist.includes('fetch(') && !waitlist.includes('request'), 'the old list takes nothing');

const api = read('app/api/families/signup/route.ts');
ok(api.indexOf('agreed !== true') > 0 && api.indexOf('agreed !== true') < api.indexOf('auth.signUp('), 'no account without the agreement');
ok(api.indexOf("from('profiles').upsert(") < api.indexOf('agreed_at:') && !api.split("from('profiles').upsert(")[1].split('});')[0].includes('agreed'), 'the record is saved after the profile, on its own');
const form = read('app/families/signup/page.tsx');
ok(form.includes('agreed: false,') && form.includes('if (!form.agreed) e.agreed') && form.includes("I&apos;m 18 or older"), 'the box starts unticked and is required on step 1');
ok(read('app/privacy/page.tsx').includes('Last updated: {PRIVACY_UPDATED}') && read('app/terms/page.tsx').includes('Last updated: {TERMS_UPDATED}'), 'saved dates are the dates on the pages');
for (const f of ['app/families/layout.tsx', 'app/discover/page.tsx', 'app/unlock/page.tsx']) ok(read(f).includes('<LegalStrip'), `${f} has the links`);

console.log(`${pass} passed, ${fail} failed`);
