import { normalizeCode, cleanMaxUses, cleanNote, usedText, activeUsers, REDEEM_MESSAGE } from '@/lib/promo';

let pass = 0, fail = 0;
const ok = (c: unknown, m: string) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };

ok(normalizeCode('wintertest') === 'WINTERTEST', 'any case');
ok(normalizeCode(' winter-test ') === 'WINTERTEST', 'spaces and dashes dropped');
ok(normalizeCode('ab') === null && normalizeCode('x'.repeat(33)) === null, 'too short / too long');
ok(normalizeCode('WIN!TER') === null && normalizeCode(42) === null && normalizeCode(null) === null, 'bad input');
ok(normalizeCode('Holiday2026') === 'HOLIDAY2026', 'digits allowed');
ok(cleanMaxUses('') === null && cleanMaxUses(undefined) === null, 'empty = no limit');
ok(cleanMaxUses('10') === 10 && cleanMaxUses(1) === 1, 'numbers');
ok(cleanMaxUses('0') === 'bad' && cleanMaxUses('2.5') === 'bad' && cleanMaxUses('abc') === 'bad' && cleanMaxUses(20000) === 'bad', 'bad limits');
ok(cleanNote('  Kelly’s   preschool  friends ') === 'Kelly’s preschool friends' && cleanNote('') === null, 'note tidy');
ok(usedText(12, 20) === '12 of 20' && usedText(4, null) === '4 (no limit)', 'used text');
ok(activeUsers([{ user_id: 'a', ended_at: null }, { user_id: 'b', ended_at: '2026-12-10' }]).join() === 'a', 'active users');
ok(REDEEM_MESSAGE.invalid.startsWith("That code isn't working"), 'mockup wording');

console.log(`${pass} passed, ${fail} failed`);
