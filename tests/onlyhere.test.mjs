// The new icon help must never call a trainer safe while play exists only on this device
// (js/core/onlyHere.js, js/core/logCheck.js), end to end with real syncing.
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
globalThis.location = { hostname: 'brwilliams88.github.io', host: 'brwilliams88.github.io', origin: 'https://brwilliams88.github.io', pathname: '/kaimon-multiply/', href: '', search: '', hash: '' };
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true, userAgent: 'test' }, configurable: true });
console.warn = () => {};
const copy = (x) => JSON.parse(JSON.stringify(x));
const db = { profiles: [], events: [], writes: 0, fail: null, onRead: null };
globalThis.fetch = async (url, { method = 'GET', body } = {}) => {
  const u = new URL(url), q = u.searchParams, reply = (x) => ({ ok: true, status: 200, text: async () => JSON.stringify(x ?? null) });
  if (db.fail?.(u, method)) return { ok: false, status: 500, text: async () => '{"message":"down"}' };
  if (method === 'POST') {
    db.writes++;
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
  const id = q.get('profile_id'); if (id) out = out.filter((r) => (id.startsWith('eq.') ? id.slice(3) === r.profile_id : id.includes(r.profile_id)));
  const res = reply(copy(out.slice(0, 1000)));
  db.onRead?.();
  return res;
};

const store = await import('../js/core/store.js');
const sync = await import('../js/core/sync.js');
const { emit } = await import('../js/core/actions.js');
const only = await import('../js/core/onlyHere.js');
const { proveInLog, surplus } = await import('../js/core/logCheck.js');
const { iconPlan, backupSig } = await import('../js/core/welcome2.js');

const play = (p, n) => { for (let i = 0; i < n; i++) emit(p, 'a', { f: `${1 + (i % 10)}x${1 + (i % 7)}`, ok: 1, ms: 1500, x: 12, b: 'kaimo' }); store.save(); };
const sync2 = async () => assert.equal(await sync.syncNow(), true);
function signIn() { store.setSyncState({ email: 'x', access: 'a', refresh: 'r', exp: Date.now() + 9e8, family: 'f', lastSeq: 0, lastSync: 0 }); }
// A guest who played n cards, switched on in family sync and fully sent.
async function synced(id, n) {
  const p = store.newProfile(id.toUpperCase(), 0, id); p.starter = 'kaimo'; store.putProfile(p); play(p, n);
  sync.joinFamily(p); await sync2(); await sync2();
  return store.profileById(id);
}
function fresh() { for (const p of store.allProfiles()) store.deleteProfile(p.id); Object.assign(db, { profiles: [], events: [], fail: null, onRead: null }); signIn(); }
// What the helper does when a grown-up opens it.
async function helper(backups = {}) {
  const now = (proofs) => iconPlan({ platform: 'iphone', profiles: store.allProfiles(), sync: sync.status(), backups, marks: only.onlyHere(), proofs });
  const ask = now({}).lost.filter((t) => t.why === 'unproven').map((t) => t.id), before = db.writes;
  const pl = now(ask.length ? await proveInLog(ask).catch(() => ({})) : {});
  assert.equal(db.writes, before, 'the check never writes');
  return { kind: pl.kind, lost: pl.lost.map((t) => [t.name, t.why]) };
}
// As 1.2.3 switches a trainer off: no queue, and no note that it was ever in.
const offInOld = (p) => { p.family = false; p.outbox = []; for (const k of ['joined', 'readTo', 'snapped', 'firstSnap', 'cut', 'caughtUp']) delete p[k]; };

test('a clean synced trainer is safe, with cards, catches and friends, and after more play', async () => {
  fresh(); const p = await synced('clean', 40);
  emit(p, 'catch', { n: 'bolty', s: 1, g: 0, lv: 5 }); emit(p, 'pal', { id: 'x1', n: 'Leo' }); emit(p, 'pa', { id: 'x1', f: '2x3', ok: 1, ms: 900 }); emit(p, 'pc', { id: 'x1', n: 'bolty' });
  emit(p, 'battle', { o: 'champ', tb: 3, w: 1, b: 'kaimo', x: 0 }); emit(p, 'sess', { ms: 9, best: 2 });
  assert.deepEqual(await helper(), { kind: 'first', lost: [['CLEAN', 'waiting']] });
  await sync2(); assert.deepEqual(await helper(), { kind: 'steps', lost: [] });
  // Switched off and on by 2.0, with everything in the queue.
  sync.leaveFamily(p); play(p, 30); sync.joinFamily(p); await sync2(); await sync2();
  assert.deepEqual(await helper(), { kind: 'steps', lost: [] });
  assert.deepEqual(only.onlyHere(), {});
});

test('repro A: switched off in 1.2.3, 400 cards, updated, switched on: not safe, and named', async () => {
  fresh(); const p = await synced('repa', 1567);
  offInOld(p); play(p, 400);
  sync.joinFamily(p); await sync2(); await sync2();
  assert.equal(p.stats.answers, 1967); assert.equal(p.outbox.length, 0); assert.equal(sync.status().error, null);
  assert.equal(only.onlyHere().repa, 'dropped');
  assert.deepEqual(await helper(), { kind: 'first', lost: [['REPA', 'marked']] });
  assert.equal((await helper({ repa: backupSig(p) })).kind, 'steps'); // a saved code
  play(p, 1); await sync2();
  assert.equal((await helper({ repa: 'old' })).kind, 'first');
  // Without the mark, the family log still shows it.
  assert.ok(surplus(p, db.events).includes('answers'));
  store.hideProfile('repa'); assert.equal((await sync.addBackFromFamily('repa')).stats.answers, 1568, 'what a reinstall would bring back');
});

test('repro B: 3,500 cards while switched off in 2.0: not safe, and named', async () => {
  fresh(); const p = await synced('repb', 20);
  sync.leaveFamily(p); play(p, 3000); assert.equal(only.onlyHere().repb, undefined);
  play(p, 500); assert.equal(only.onlyHere().repb, 'full');
  sync.joinFamily(p); await sync2(); await sync2();
  assert.equal(p.outbox.length, 0);
  assert.deepEqual(await helper(), { kind: 'first', lost: [['REPB', 'marked']] });
  assert.ok(surplus(p, db.events).includes('answers'));
});

test('a mark survives a reload and more syncs, and is never sent or put in the trainer', async () => {
  const again = await import('../js/core/onlyHere.js?reload');
  assert.equal(again.onlyHere().repa, 'dropped'); assert.equal(again.onlyHere().repb, 'full');
  again.markOnlyHere('repa', 'short'); assert.equal(again.onlyHere().repa, 'dropped');
  await sync2(); await sync2();
  assert.deepEqual(await helper(), { kind: 'first', lost: [['REPB', 'marked']] });
  assert.doesNotMatch(mem['kaimon.save.v1'], /onlyHere|dropped/); // so older versions and backup codes never meet it
  assert.doesNotMatch(JSON.stringify([db.events, db.profiles]), /onlyHere|dropped|"full"/);
});

test('more play here than in the log is found and marked, with no other sign of it', async () => {
  fresh(); const p = await synced('extra', 50);
  p.stats.answers += 5; p.facts['1x1'].a += 5; store.save();
  assert.equal((await helper()).kind, 'first');
  assert.equal(only.onlyHere().extra, 'short');
  assert.deepEqual(await helper(), { kind: 'first', lost: [['EXTRA', 'marked']] });
});

test('a family with no copy of the trainer is not safe', async () => {
  fresh(); await synced('gone', 5);
  db.profiles = [];
  assert.equal((await helper()).kind, 'first'); assert.equal(only.onlyHere().gone, 'short');
});

test('a log that can’t be read, an old sign-in, or play arriving meanwhile proves nothing and marks nothing', async () => {
  fresh(); const p = await synced('later', 10), want = { kind: 'first', lost: [['LATER', 'unproven']] };
  db.fail = (u) => u.pathname.endsWith('/events'); assert.deepEqual(await helper(), want); db.fail = null;
  const st = store.syncState(); store.setSyncState({ ...st, exp: Date.now() }); assert.deepEqual(await helper(), want); store.setSyncState(st);
  db.onRead = () => { db.onRead = null; p.stats.answers++; }; assert.equal((await helper()).kind, 'first'); p.stats.answers--;
  assert.equal(only.onlyHere().later, undefined);
  assert.equal((await helper()).kind, 'steps');
});

// As 1.2.3 switches a trainer on again: the whole trainer goes up as another snapshot.
function onInOld(p) {
  const { facts, dex, balls, items, stats, mythic, battles, play: days, xp, tips, mons, evos, bud, got, pals } = copy(p);
  db.events.push({ id: 'again-' + db.events.length, seq: db.events.length + 1, profile_id: p.id, device: store.deviceId(), t: Date.now(), k: 'snap', d: { facts, dex, balls, items, stats, mythic, battles, play: days, xp, tips, mons, evos, bud, got, pals } });
  p.family = true;
}
test('switched off and on inside 1.2.3: counts match but balls and items are only here, so not safe', async () => {
  fresh(); const p = await synced('twice', 60);
  offInOld(p); play(p, 20);
  for (const [k, d] of [['ball', { b: 'super', n: 9 }], ['ball', { b: 'mega', n: 4 }], ['item', { i: 'snack', n: 6 }], ['item', { i: 'megaCrystal', n: 1 }]]) emit(p, k, d);
  onInOld(p); await sync2(); await sync2();
  assert.equal(p.stats.answers, 80);
  assert.deepEqual(await helper(), { kind: 'first', lost: [['TWICE', 'marked']] });
  assert.equal(only.onlyHere().twice, 'resent'); // marked for good, whatever is in the bag
  store.hideProfile('twice'); const q = await sync.addBackFromFamily('twice'); // a reinstall
  assert.deepEqual([q.stats.answers, q.balls.super, q.balls.mega, q.items.snack, q.items.megaCrystal || 0], [80, 0, 0, 0, 0]);
});
test('50 cards hidden behind another device’s play in a log with two snapshots: not safe', async () => {
  fresh(); const p = await synced('hidden', 60);
  offInOld(p); play(p, 50); onInOld(p);
  db.events.push(...Array.from({ length: 50 }, (_, i) => ({ id: 'o' + i, seq: db.events.length + 1 + i, profile_id: 'hidden', device: 'other', t: Date.now(), k: 'a', d: { f: '1x1', ok: 1, ms: 900, x: 12, b: 'kaimo' } })));
  await sync2(); assert.equal((await helper()).kind, 'first'); assert.equal(only.onlyHere().hidden, 'resent');
});
test('balls, items and crystals are compared too, and used ones are not a surplus', async () => {
  fresh(); const p = await synced('bag', 20);
  emit(p, 'ball', { b: 'super', n: 3 }); emit(p, 'ball', { b: 'super', n: -1 }); emit(p, 'item', { i: 'megaCrystal', n: 1 }); emit(p, 'item', { i: 'evolve', n: 1 }); emit(p, 'item', { i: 'snack', n: 2 }); emit(p, 'use', { i: 'snack' });
  await sync2(); assert.equal((await helper()).kind, 'steps');
  for (const put of [() => { p.balls.super++; return () => p.balls.super--; }, () => { p.items.megaCrystal++; return () => p.items.megaCrystal--; }, () => { p.items.evolve++; return () => p.items.evolve--; }]) {
    const back = put(); assert.equal(surplus(p, db.events).length, 1); back();
  }
  p.items.megaCrystal++; assert.equal((await helper()).kind, 'first'); assert.equal(only.onlyHere().bag, 'short');
});

test('only more balls or snacks here: a code this time, no mark, and safe again once the bags agree', async () => {
  fresh(); const p = await synced('balls', 20), want = { kind: 'first', lost: [['BALLS', 'bag']] };
  emit(p, 'ball', { b: 'super', n: 1 }); emit(p, 'item', { i: 'snack', n: 1 }); await sync2();
  // Two devices that used their last one at the same time end up a little apart, like this.
  p.balls.super++; p.items.snack++; store.save();
  assert.deepEqual(await helper(), want); assert.deepEqual(await helper(), want);
  assert.equal(only.onlyHere().balls, undefined);
  assert.equal((await helper({ balls: backupSig(p) })).kind, 'steps'); // a saved code
  const code = backupSig(p);
  p.balls.super--; assert.deepEqual(await helper(), want); // the snack still differs
  assert.notEqual(backupSig(p), code, 'a used ball needs a new code');
  p.items.snack--; assert.equal((await helper()).kind, 'steps');
  // With anything else missing too, it is marked.
  p.balls.super++; p.stats.answers++; assert.equal((await helper()).kind, 'first'); assert.equal(only.onlyHere().balls, 'short');
});
test('what older versions leave behind is marked at the start; guests and clean trainers are not', () => {
  only.markFromBefore([
    { id: 'off123', family: false, caughtUp: { v: 1 } }, { id: 'off20', family: false, caughtUp: { v: 2 }, joined: 1, readTo: 9 }, { id: 'guest', family: false },
    { id: 'lost', family: true, readTo: -1 }, { id: 'first', family: true, readTo: -1, firstSnap: 'e' }, { id: 'ok', family: true, readTo: 40 }, { id: 'v122', family: true },
  ], { lastSeq: 50 });
  only.markFromBefore([{ id: 'v122out', family: true }], null);
  const m = only.onlyHere();
  assert.deepEqual(['off123', 'off20', 'guest', 'lost', 'first', 'ok', 'v122', 'v122out'].map((k) => m[k]), ['before', undefined, undefined, 'place', undefined, undefined, undefined, 'place']);
});
