// A private test copy must never write to the real family log, count usage or send mail.
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
globalThis.location = { hostname: 'kaimon-preview.example', host: 'kaimon-preview.example', origin: 'https://kaimon-preview.example', pathname: '/', href: 'https://kaimon-preview.example/', search: '', hash: '' };

const calls = [];
const FAMILY = {
  profiles: [
    { id: 'pkai', name: 'Kai', avatar: 0, settings: { starter: 'kaiko', tables: [1, 2] }, created_at: 1, updated_at: 5, deleted: false },
    { id: 'pgone', name: 'Old', avatar: 0, settings: {}, created_at: 1, updated_at: 5, deleted: true },
  ],
  events: [
    { id: 'e1', seq: 1, profile_id: 'pkai', device: 'd9', t: 1_760_000_000_000, k: 'a', d: { f: '6x7', ok: 1, ms: 1000, x: 15, b: 'kaiko' } },
    { id: 'e2', seq: 2, profile_id: 'pkai', device: 'd9', t: 1_760_000_001_000, k: 'catch', d: { n: 'mossfawn', s: 0, g: 0, lv: 3 } },
    { id: 'e3', seq: 3, profile_id: 'pgone', device: 'd9', t: 1_760_000_001_000, k: 'catch', d: { n: 'mossfawn', s: 0, g: 0, lv: 3 } },
  ],
};
globalThis.fetch = async (url, { method = 'GET', body } = {}) => {
  const u = new URL(url);
  calls.push({ method, host: u.hostname, path: u.pathname, body: body ? JSON.parse(body) : null });
  const out = u.pathname.endsWith('/verify') ? { access_token: 'tok', refresh_token: 'ref', expires_in: 3600 }
    : u.pathname.endsWith('/my_family') ? 'fam1'
    : u.pathname.endsWith('/profiles') ? FAMILY.profiles
    : u.pathname.endsWith('/events') ? FAMILY.events : {};
  return { ok: true, status: 200, text: async () => JSON.stringify(out), json: async () => out };
};

const E = await import('../js/core/env.js');
const St = await import('../js/core/store.js');
const Sy = await import('../js/core/sync.js');
const An = await import('../js/core/analytics.js');
const Ma = await import('../js/core/mailer.js');
const { answer } = await import('../js/core/actions.js');

const writes = () => calls.filter((c) => !E.readOnlyCall(c.path, c.method) || !/supabase\.co$/.test(c.host));

test('only the real address is the real game', () => {
  assert.equal(E.isPreviewHost('brwilliams88.github.io'), false);
  for (const h of ['brwilliams88.github.io.', 'BrWilliams88.GitHub.io', 'BRWILLIAMS88.GITHUB.IO.']) assert.equal(E.isPreviewHost(h), false, h);
  for (const h of ['brwilliams88.github.io..', '.brwilliams88.github.io', 'brwilliams88.github.io.evil.com']) assert.equal(E.isPreviewHost(h), true, h);
  for (const h of ['localhost', '127.0.0.1', '', undefined, 'evil-brwilliams88.github.io', 'brwilliams88.github.io.example', 'playkaimon.com']) assert.equal(E.isPreviewHost(h), true, String(h));
  assert.equal(E.IS_PREVIEW, true);
  assert.match(E.previewBanner(), /Private test copy/);
});

test('reading is allowed, anything that changes the family is not', () => {
  for (const [p, m] of [['/rest/v1/profiles?select=*', 'GET'], ['/rest/v1/events?seq=gt.0', 'GET'], ['/auth/v1/verify', 'POST'], ['/rest/v1/rpc/my_family', 'POST']]) assert.equal(E.readOnlyCall(p, m), true, p);
  for (const [p, m] of [['/rest/v1/profiles', 'POST'], ['/rest/v1/events', 'POST'], ['/rest/v1/events', 'DELETE'], ['/rest/v1/rpc/ensure_family', 'POST'], ['/rest/v1/rpc/ensure_updates', 'POST'], ['/rest/v1/rpc/set_updates', 'POST'], ['/rest/v1/rpc/anything_new', 'POST'], ['/rest/v1/usage_events', 'POST']]) assert.equal(E.readOnlyCall(p, m), false, p);
});

test('sign in, copy the family once, and never send anything back', async () => {
  await Sy.requestCode('papa@example.com');
  assert.equal(calls.at(-1).body.create_user, false);
  await Sy.verifyCode('papa@example.com', '123456');
  assert.ok(!calls.some((c) => c.path.endsWith('ensure_family')));
  // Signed in: every way to write is refused before it reaches the network.
  const p = St.addProfile(St.newProfile('Local', 0)); p.starter = 'kaimo'; p.family = true;
  answer(p, '6x7', true, 1000, 'pad');
  const before = calls.length;
  assert.equal(await Sy.syncNow(), false);
  Sy.joinFamily(p);
  await assert.rejects(Sy.deleteEverywhere(p), /test copy/);
  await assert.rejects(Sy.setUpdates(true), /test copy/);
  await assert.rejects(Sy.ensureUpdates(), /test copy/);
  assert.equal(calls.length, before);
  assert.ok(St.profileById(p.id), 'and nothing here was deleted');

  assert.deepEqual(await Sy.copyFamilyHere(), ['Kai']);
  const kai = St.profileById('pkai');
  assert.equal(kai.starter, 'kaiko');
  assert.equal(kai.facts['6x7'].c, 1);
  assert.equal(kai.dex.mossfawn.caught, 1);
  assert.equal(kai.family, false);
  assert.equal(St.profileById('pgone'), null);
  assert.equal(Sy.status().signedIn, false, 'the sign-in is forgotten');
  answer(kai, '6x7', true, 1000, 'pad');
  assert.deepEqual(kai.outbox, []);
  // Copying again replaces the copy, so nothing doubles.
  await Sy.verifyCode('papa@example.com', '123456');
  await Sy.copyFamilyHere();
  assert.equal(St.profileById('pkai').facts['6x7'].c, 1);
  assert.deepEqual(writes(), []);
});

test('usage counts and emails are off', async () => {
  const before = calls.length;
  assert.equal(An.isOn(), false);
  An.setOn(true);
  assert.equal(An.isOn(), false, 'the switch can\u2019t turn it on here');
  assert.equal(An.track('open'), null);
  assert.equal(await An.flush(), 0);
  assert.equal(await An.lookupPlace(), null);
  assert.equal(Ma.senderReady(), false);
  const p = St.newProfile('Kai', 0);
  p.settings.reportOn = true; p.settings.reportTo = ['papa@example.com']; p.createdAt = 1;
  St.putProfile(p);
  assert.deepEqual(await Ma.autoSendReports({}), []);
  await assert.rejects(Ma.invite(p, 'papa@example.com'));
  assert.equal(calls.length, before);
});

test('every file that talks to a server is on this list, and the feedback sheet checks for a test copy first', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const read = (f) => readFileSync(new URL('../js/' + f, import.meta.url), 'utf8');
  const files = ['core', 'ui', 'data'].flatMap((d) => readdirSync(new URL(`../js/${d}/`, import.meta.url)).filter((f) => f !== 'changelog.js').map((f) => `${d}/${f}`));
  // update.js only asks this site for version.json. The others are covered above or below.
  assert.deepEqual(files.filter((f) => /\bfetch\(|sendBeacon|XMLHttpRequest|WebSocket/.test(read(f))).sort(), ['core/analytics.js', 'core/link.js', 'core/logCheck.js', 'core/mailer.js', 'core/sync.js', 'core/update.js', 'ui/feedback.js']);
  // link.js is two-device play: on a test copy it only ever opens rooms that start with
  // test: (duo.js roomFor, tests/duo.test.mjs), and nothing sent there is stored.
  assert.match(read('core/duo.js'), /roomFor = \(code, preview = IS_PREVIEW\) => \(preview \? 'test:tt:' : 'tt:'\) \+ code/);
  assert.match(read('core/duo.js'), /room: roomFor\(c\), me/);
  assert.equal(files.filter((f) => /openLink\(/.test(read(f))).join(), 'core/link.js');
  // logCheck.js only reads the family log, for the new icon help.
  assert.doesNotMatch(read('core/logCheck.js'), /method|body:|rpc/i);
  const fb = read('ui/feedback.js');
  for (const fn of ['sendRows', 'sendMail']) { const body = fb.slice(fb.indexOf(`async function ${fn}(`)); assert.ok(body.indexOf('IS_PREVIEW') > 0 && body.indexOf('IS_PREVIEW') < body.indexOf('fetch('), fn); }
});
