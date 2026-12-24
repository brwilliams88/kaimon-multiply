// A backup code restored on another device and then signed in to family sync: play the code
// already holds must count once (p.back in store.js and sync.js).
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

let mem = {}; // the storage of the device in use
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
globalThis.location = { hostname: 'brwilliams88.github.io', host: 'brwilliams88.github.io' };
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true, userAgent: 'test' }, configurable: true });
console.warn = () => {};
const copy = (x) => JSON.parse(JSON.stringify(x));
const db = { profiles: [], events: [], fail: null };
globalThis.fetch = async (url, { method = 'GET', body } = {}) => {
  const u = new URL(url), q = u.searchParams, reply = (x) => ({ ok: true, status: 200, text: async () => JSON.stringify(x ?? null) });
  if (db.fail?.(u, method)) return { ok: false, status: 500, text: async () => '{"message":"down"}' };
  if (method === 'POST') {
    for (const r of JSON.parse(body)) {
      if (u.pathname.endsWith('/profiles')) db.profiles = [...db.profiles.filter((x) => x.id !== r.id), r];
      else if (!db.events.some((e) => e.id === r.id)) db.events.push({ ...r, seq: db.events.length + 1 });
    }
    return reply(null);
  }
  if (u.pathname.endsWith('/profiles')) return reply(db.profiles);
  let out = db.events;
  for (const c of q.getAll('seq')) { const v = +c.split('.')[1]; out = out.filter((r) => (c.startsWith('gt.') ? r.seq > v : r.seq <= v)); }
  if (q.get('k')) out = out.filter((r) => 'eq.' + r.k === q.get('k'));
  const id = q.get('profile_id'); if (id) out = out.filter((r) => id.includes(r.profile_id));
  return reply(copy(out.slice(0, 1000)));
};
// Each device is its own copy of the game with its own storage. newDevice moves to a new one.
let store, sync, emit, made = 0;
const root = mkdtempSync(join(tmpdir(), 'kaimon-restore-'));
writeFileSync(join(root, 'package.json'), '{"type":"module"}');
test.after(() => rmSync(root, { recursive: true, force: true }));
async function newDevice() {
  mem = {};
  const dir = join(root, 'd' + ++made);
  cpSync(new URL('../js', import.meta.url), dir, { recursive: true });
  const get = (f) => import(pathToFileURL(join(dir, 'core', f)));
  [store, sync, { emit }] = [await get('store.js'), await get('sync.js'), await get('actions.js')];
}

const play = (p, n) => { for (let i = 0; i < n; i++) emit(p, 'a', { f: `${1 + (i % 10)}x${1 + (i % 7)}`, ok: 1, ms: 1500, x: 12, b: 'kaimo' }); store.save(); };
const sync2 = async () => assert.equal(await sync.syncNow(), true);
const signIn = () => store.setSyncState({ email: 'x', access: 'a', refresh: 'r', exp: Date.now() + 9e8, family: 'f', lastSeq: 0, lastSync: 0 });
const me = () => store.profileById('pKai');
const total = (p = me()) => [p.stats.answers, Object.values(p.facts).reduce((n, r) => n + r.a, 0), p.balls.super];
// A family trainer with 120 cards sent and 60 waiting, plus 2 Super Balls of each.
async function start() {
  db.profiles = []; db.events = []; db.fail = null; await newDevice(); signIn();
  const p = store.newProfile('Kai', 0, 'pKai'); p.starter = 'kaimo'; store.addProfile(p);
  play(p, 100); sync.joinFamily(p); await sync2(); play(p, 20); emit(p, 'ball', { b: 'super', n: 2 }); await sync2();
  play(p, 60); emit(p, 'ball', { b: 'super', n: 2 }); store.save();
  assert.deepEqual(total(), [180, 180, 4]); assert.equal(p.outbox.length, 61);
  return p;
}
// The same code as 1.2.2 and 1.2.3 make it: none of the fields 2.0 keeps.
function oldCode() {
  const p = JSON.parse(decodeURIComponent(escape(atob(store.exportBackup()))));
  for (const k of ['readTo', 'snapped', 'joined', 'firstSnap', 'cut', 'caughtUp', 'back']) delete p[k];
  return btoa(unescape(encodeURIComponent(JSON.stringify(p))));
}
const WANT = [180, 180, 4];

for (const [name, make] of [['2.0', () => store.exportBackup()], ['older', oldCode]]) {
  test(`${name} code with play waiting, restored, then signed in: 180 stays 180`, async () => {
    await start(); const code = make();
    await newDevice(); store.importBackup(code); signIn();
    await sync2(); assert.deepEqual(total(), WANT);
    await sync2(); assert.deepEqual(total(), WANT);
    assert.equal(me().outbox.length, 0); assert.equal(me().back, undefined, 'nothing left over');
    // And a third device gets it all, once.
    await newDevice(); signIn(); await sync2(); assert.deepEqual(total(), WANT);
  });
  test(`${name} code restored on a device that is already signed in`, async () => {
    await start(); const code = make();
    await newDevice(); signIn(); await sync2(); assert.equal(me().stats.answers, 120);
    store.importBackup(code); await sync2(); await sync2(); assert.deepEqual(total(), WANT);
  });
  test(`${name} code, and the old device sends the same play before or after`, async () => {
    const p = await start(), code = make(), left = copy(p.outbox);
    const send = () => { for (const ev of left) if (!db.events.some((e) => e.id === ev.id)) db.events.push({ id: ev.id, seq: db.events.length + 1, profile_id: 'pKai', device: ev.dev, t: ev.t, k: ev.k, d: ev.d }); };
    send(); await newDevice(); store.importBackup(code); signIn(); await sync2(); send(); await sync2();
    assert.deepEqual(total(), WANT);
  });
  test(`${name} code on a device that never signs in: everything stays, and play goes on`, async () => {
    await start(); const code = make();
    await newDevice(); store.importBackup(code); assert.deepEqual(total(), WANT);
    assert.equal(await sync.syncNow(), false); play(me(), 5); assert.equal(me().stats.answers, 185);
    assert.equal(me().outbox.length, 66);
    signIn(); await sync2(); assert.equal(me().stats.answers, 185); // much later
  });
}

test('a code made after play went up but before it was read back', async () => {
  await start();
  db.fail = (u, m) => m === 'GET' && u.pathname.endsWith('/events'); assert.equal(await sync.syncNow(), false); db.fail = null;
  assert.equal(me().outbox.length, 0);
  const code = store.exportBackup();
  await newDevice(); store.importBackup(code); signIn(); await sync2(); assert.deepEqual(total(), WANT);
});

test('a code made from a restored trainer, restored again', async () => {
  await start(); const code = store.exportBackup();
  await newDevice(); store.importBackup(code); play(me(), 10); const code2 = store.exportBackup();
  await newDevice(); store.importBackup(code2); signIn(); await sync2(); await sync2();
  assert.deepEqual(total(), [190, 190, 4]);
});

test('what the old device and others play after the code still arrives', async () => {
  const p = await start(), dev = store.deviceId(), code = store.exportBackup();
  const late = (id, device) => db.events.push({ id, seq: db.events.length + 1, profile_id: 'pKai', device, t: Date.now() - 9e6, k: 'a', d: { f: '2x3', ok: 1, ms: 900, x: 12, b: 'kaimo' } });
  late('late1', dev); late('late2', 'dad');
  await newDevice(); store.importBackup(code); signIn(); await sync2(); await sync2(); assert.equal(me().stats.answers, 182);
  late('late3', dev); await sync2(); assert.equal(me().stats.answers, 183);
});

test('a code of a trainer switched off with play waiting, restored and switched on', async () => {
  const p = await start(); await sync2(); sync.leaveFamily(p); play(p, 30); const code = store.exportBackup();
  await newDevice(); store.importBackup(code); signIn(); await sync2(); sync.joinFamily(me()); await sync2(); await sync2();
  assert.deepEqual(total(), [210, 210, 4]);
});

test('a guest’s code: the first time on sends the whole trainer once', async () => {
  db.profiles = []; db.events = []; await newDevice();
  const g = store.newProfile('Kai', 0, 'pKai'); g.starter = 'kaimo'; store.addProfile(g); play(g, 25); const code = store.exportBackup();
  await newDevice(); store.importBackup(code); signIn(); sync.joinFamily(me()); await sync2(); await sync2();
  assert.equal(me().stats.answers, 25); assert.equal(me().back, undefined);
});

test('20,000 waiting cards in a code: counted once, and quickly', async () => {
  await start();
  const p = me(), t = Date.now(), dev = store.deviceId();
  for (let i = 0; i < 20000; i++) { p.outbox.push({ id: `${dev}-big-${i}`, t, k: 'sess', d: { ms: 1 }, dev }); p.stats.sessions++; }
  const code = store.exportBackup(), want = p.stats.sessions;
  for (const e of p.outbox) db.events.push({ id: e.id, seq: db.events.length + 1, profile_id: 'pKai', device: dev, t, k: e.k, d: e.d });
  await newDevice(); store.importBackup(code); signIn();
  assert.ok(Array.isArray(me().back)); me().outbox = []; // all of it went up already
  const from = performance.now(); await sync2();
  assert.ok(performance.now() - from < 3000, `${Math.round(performance.now() - from)} ms`);
  assert.equal(me().stats.sessions, want); assert.deepEqual(total(), WANT);
});

test('a restore while a sync is running: the family’s newest play still arrives', async () => {
  await start(); const code = store.exportBackup();
  const others = Array.from({ length: 30 }, (_, i) => ({ id: 'dad' + i, profile_id: 'pKai', device: 'dad', t: Date.now(), k: 'a', d: { f: '2x3', ok: 1, ms: 900, x: 12, b: 'kaimo' } }));
  // At any point of the running sync: after its n-th request.
  const kept = copy([db.profiles, db.events]);
  for (let n = 1; n <= 6; n++) {
    [db.profiles, db.events] = copy(kept);
    await newDevice(); signIn(); await sync2();
    others.forEach((e) => db.events.push({ ...e, seq: db.events.length + 1 }));
    for (let i = 0; i < 1500; i++) db.events.push({ id: `sis${n}-${i}`, seq: db.events.length + 1, profile_id: 'pSis', device: 'dad', t: 1, k: 'open', d: { ms: 1 } }); // a second page to read
    let done = null, left = n;
    db.fail = () => { if (--left === 0) done = sync.restoreBackup(code); return false; };
    const running = sync.syncNow(); while (!done && sync.status().busy) await new Promise((r) => setTimeout(r));
    db.fail = null; done ||= sync.restoreBackup(code);
    await running; const p = await done;
    assert.equal(p, me()); await sync2();
    assert.deepEqual(total(), [210, 210, 4], `after request ${n}`);
  }
});

test('a restore with no sync running is as before; a bad code or a cancelled one changes nothing', async () => {
  await start(); const code = store.exportBackup();
  await newDevice();
  assert.equal((await sync.restoreBackup(code)).id, 'pKai'); assert.equal(store.active().id, 'pKai'); assert.deepEqual(total(), WANT);
  assert.equal(sync.status().signedIn, false); assert.equal(me().outbox.length, 61);
  const was = mem['kaimon.save.v1'];
  await assert.rejects(sync.restoreBackup('nope')); assert.equal(await sync.restoreBackup(code, () => false), null);
  assert.equal(mem['kaimon.save.v1'], was);
});
