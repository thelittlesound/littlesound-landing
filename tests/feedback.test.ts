import { readFileSync } from 'node:fs';
import { cleanFeedback, cleanPage, pageName, showsFeedback, shortKind } from '@/lib/feedback';

let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };

ok(cleanPage('/discover?for=kid123&age=6&q=autism#x') === '/discover', 'searches, ages and child codes are dropped');
ok(cleanPage('/families/account/child/kid123') === '/families/account/child', "a child's code is dropped from the path");
ok(cleanPage('/families/account/child/kid123/remove') === '/families/account/child/remove', 'and on the remove page');
ok(cleanPage('https://evil.example') === '/' && cleanPage('//evil') === '/' && cleanPage(null) === '/' && cleanPage('/') === '/', 'odd pages become the homepage');
ok(pageName('/discover') === 'Discover' && pageName('/providers/login') === '/providers/login', 'page names');
ok(!showsFeedback('/admin') && !showsFeedback('/admin/login') && !showsFeedback('/unlock') && showsFeedback('/') && showsFeedback('/families/signup'), 'where the button shows');

const good = cleanFeedback({ kind: 'like', note: '  Nice \r\n one ', name: ' Sam  Lee ', page: '/discover?age=4', device: 'phone' });
ok(!('error' in good) && good.note === 'Nice \n one' && good.name === 'Sam Lee' && good.page === '/discover' && good.device === 'phone', 'a note is tidied');
ok('error' in cleanFeedback({}) && 'error' in cleanFeedback({ kind: 'nope', note: '  ' }) && 'error' in cleanFeedback(null), 'an empty note is refused');
ok(!('error' in cleanFeedback({ kind: 'missing' })) && !('error' in cleanFeedback({ note: 'hi' })), 'a choice alone or words alone is enough');
ok('error' in cleanFeedback({ note: 'x'.repeat(2001) }), 'too long is refused, not cut');
ok(shortKind(null) === 'Note' && shortKind('confusing') === 'Confusing', 'short words');

const read = (f: string) => readFileSync(`${process.env.LS_ROOT}/${f}`, 'utf8');
const sql = read('supabase/feedback.sql');
ok((sql.match(/enable row level security/g) ?? []).length === 2, 'both tables are server only');
ok(/after delete on public\.profiles/.test(sql) && /delete from site_feedback where user_id = old\.id/.test(sql), 'erasing a family erases its feedback');
ok(read('app/api/admin/feedback/route.ts').split('await requireAdmin()').length === 3, 'both admin calls check for an admin');

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
