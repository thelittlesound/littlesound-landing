import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import { ANALYTICS_PAGES, ANALYTICS_SNIPPET, GA_ID } from '@/lib/analytics';

let pass = 0, fail = 0;
const ok = (c: unknown, m: string) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };

// Runs the real snippet in a pretend browser.
function open(path: string, opts: { referrer?: string; nav?: string; saved?: string } = {}) {
  const loc = { href: '', origin: '', pathname: '', search: '', hash: '' };
  const go = (href: string) => {
    const u = new URL(href, 'https://www.thelittlesound.com');
    Object.assign(loc, { href: u.href, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash });
  };
  go(path);
  const scripts: { src?: string }[] = [];
  const w: any = {};
  const d = { referrer: opts.referrer ?? '', createElement: () => ({}), head: { appendChild: (s: any) => scripts.push(s) } };
  new Function('window', 'document', 'location', 'history', 'performance', 'sessionStorage', ANALYTICS_SNIPPET)(
    w, d, loc,
    { state: null, replaceState: (_s: unknown, _t: string, u: string) => go(u) },
    { getEntriesByType: () => [{ type: opts.nav ?? 'navigate' }] },
    { getItem: () => opts.saved ?? null }
  );
  const config = (w.dataLayer ?? []).map((a: any) => Array.from(a)).find((a: any) => a[0] === 'config')?.[2];
  return { w, loc, go, loaded: scripts.length > 0, config, disabled: () => w[`ga-disable-${GA_ID}`] === true };
}

// Every page in the app: only the listed ones load Google.
const root = process.env.LS_ROOT ?? process.cwd();
const pages: string[] = [];
(function walk(dir: string, path: string) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, `${path}/${f}`);
    else if (f === 'page.tsx') pages.push(path || '/');
  }
})(join(root, 'app'), '');
ok(pages.length > 30, 'found the pages');
for (const p of pages) {
  const url = p.replace(/\[\w+\]/g, 'abc123');
  ok(open(url).loaded === ANALYTICS_PAGES.includes(p), `${p}: ${ANALYTICS_PAGES.includes(p) ? 'on' : 'off'}`);
}
ok(ANALYTICS_PAGES.every((p) => pages.includes(p)), 'every listed page exists');
ok(!open('/families/brand-new-page').loaded, 'a page nobody listed is private');
ok(open('/about/').loaded, 'trailing slash');

// Discover: child, age and search leave the address first, and reach the page.
const disc = open('/discover?category=Camps&for=kid123&age=5-7&q=choir%20for%20Ella');
ok(disc.loaded && disc.loc.href === 'https://www.thelittlesound.com/discover?category=Camps', 'address cleaned');
ok(disc.w.__lsDiscover.for === 'kid123' && disc.w.__lsDiscover.age === '5-7' && disc.w.__lsDiscover.q === 'choir for Ella', 'handed to the page');
ok(!JSON.stringify(disc.w.dataLayer.map((a: any) => Array.from(a))).match(/kid123|5-7|Ella/), 'nothing personal queued for Google');
ok(open('/discover', { nav: 'reload', saved: '{"for":"kid123"}' }).w.__lsDiscover.for === 'kid123', 'refresh keeps the child');
ok(open('/discover', { nav: 'back_forward', saved: '{"age":"5-7"}' }).w.__lsDiscover.age === '5-7', 'coming back keeps the age');
ok(!open('/discover', { nav: 'navigate', saved: '{"for":"kid123"}' }).w.__lsDiscover.for, 'a fresh visit starts fresh');
ok(open('/discover', { nav: 'reload', saved: 'not json' }).loaded, 'bad saved value is harmless');

// Moving without a full load.
const move = open('/');
move.go('/discover?category=Camps'); ok(!move.disabled(), 'public to public stays on');
move.go('/families/account/child/kid123'); ok(move.disabled(), 'off on a private page');
move.go('/discover'); ok(move.disabled(), 'stays off until a full load');

// Addresses with anything unexpected, and where they came from.
ok(!open('/?code=abc').loaded && !open('/#access_token=abc').loaded && !open('/?email=a@b.co').loaded, 'sign-in codes and emails turn it off');
ok(open('/?utm_source=x&fbclid=y').loaded, 'campaign links still count');
const O = 'https://www.thelittlesound.com';
ok(open('/discover', { referrer: `${O}/families/account/child/kid123` }).config.page_referrer === `${O}/`, 'private previous page hidden');
ok(open('/discover', { referrer: `${O}/discover?for=kid123` }).config.page_referrer === `${O}/`, 'child code in previous page hidden');
ok(open('/', { referrer: 'https://www.google.com/' }).config.page_referrer === undefined, 'outside referrers untouched');
ok(disc.config.allow_google_signals === false && disc.config.allow_ad_personalization_signals === false, 'ad features off');

// Nobody loads Google another way, or puts a child back in Discover's address.
ok(!readFileSync(join(root, 'app/layout.tsx'), 'utf8').includes('googletagmanager'), 'layout uses the snippet');
ok(!/searchParams\.set\('(for|age|q)'/.test(readFileSync(join(root, 'app/discover/page.tsx'), 'utf8')), 'Discover keeps them out');

console.log(`${pass} passed, ${fail} failed`);
