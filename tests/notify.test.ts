// What we hand to Brevo. A blank recipient name made Brevo refuse the email (2027-01-01).
process.env.BREVO_API_KEY = 'test';
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };

(async () => {
  let sent: any = null;
  globalThis.fetch = (async (_url: any, init: any) => { sent = JSON.parse(init.body); return new Response('{"messageId":"m1"}'); }) as any;
  const { sendEmailWithId } = await import('@/lib/notify');
  const base = { to: 'a@example.com', subject: 's', html: '<p>h</p>' };
  for (const toName of [undefined, '', '  ']) {
    ok((await sendEmailWithId({ ...base, toName })) === 'm1' && !('name' in sent.to[0]) && sent.to[0].email === 'a@example.com', `no name is left out (${JSON.stringify(toName)})`);
  }
  await sendEmailWithId({ ...base, toName: ' Jo ' });
  ok(sent.to[0].name === 'Jo', 'a real name is kept');
  ok(sent.replyTo.email === 'hello@thelittlesound.com', 'replies go to hello@ by default');
  console.log(`${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
})();
