// The real game still syncs, counts and emails (the other half of env.test.mjs).
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
globalThis.location = { hostname: 'brwilliams88.github.io', host: 'brwilliams88.github.io', origin: 'https://brwilliams88.github.io', pathname: '/kaimon-multiply/', href: 'https://brwilliams88.github.io/kaimon-multiply/', search: '', hash: '' };
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true, userAgent: 'test' }, configurable: true });
const calls = [];
globalThis.fetch = async (url, { method = 'GET', body } = {}) => {
  const path = new URL(url).pathname;
  calls.push({ method, path, body: body ? JSON.parse(body) : null });
  const out = path.endsWith('/verify') ? { access_token: 'tok', refresh_token: 'ref', expires_in: 3600 } : path.endsWith('/ensure_family') ? 'fam1' : [];
  return { ok: true, status: 200, text: async () => JSON.stringify(out) };
};
const { IS_PREVIEW, previewBanner } = await import('../js/core/env.js');
const St = await import('../js/core/store.js');
const Sy = await import('../js/core/sync.js');
const An = await import('../js/core/analytics.js');
const Ma = await import('../js/core/mailer.js');
const { answer } = await import('../js/core/actions.js');

test('the real game signs in, starts a family and sends its events', async () => {
  assert.equal(IS_PREVIEW, false);
  assert.equal(previewBanner(), '');
  assert.equal(An.isOn(), true);
  assert.equal(Ma.senderReady(), true);
  await Sy.requestCode('papa@example.com');
  assert.equal(calls.at(-1).body.create_user, true);
  await Sy.verifyCode('papa@example.com', '123456');
  assert.ok(calls.some((c) => c.path.endsWith('/ensure_family')));
  const p = St.addProfile(St.newProfile('Kai', 0)); p.starter = 'kaimo'; p.family = true;
  answer(p, '42/6', true, 1000, 'pad');
  assert.equal(await Sy.syncNow(), true);
  const sent = calls.find((c) => c.method === 'POST' && c.path.endsWith('/events'));
  assert.equal(sent.body[0].d.f, '42/6');
  assert.deepEqual(p.outbox, []);
  await assert.rejects(Sy.copyFamilyHere(), /test copy/);
});
