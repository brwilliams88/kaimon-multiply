// Kaidex dates and the got-away count come back with Family Save: first seen, first caught,
// last caught. In any order, once, and in families where some devices run an older version.
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

let mem = {}, now = Date.UTC(2026, 9, 1, 18); // the storage of the device in use, and its clock
const DAY = 86400000;
Date.now = () => (now += 1000);
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
globalThis.location = { hostname: 'brwilliams88.github.io', host: 'brwilliams88.github.io' };
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true, userAgent: 'test' }, configurable: true });
console.warn = () => {};
const copy = (x) => JSON.parse(JSON.stringify(x));
// The family server, in memory. Set before any version of the game loads: nothing real is ever asked.
const db = { profiles: [], events: [] };
globalThis.fetch = async (url, { method = 'GET', body } = {}) => {
  const u = new URL(url), q = u.searchParams, reply = (x) => ({ ok: true, status: 200, text: async () => JSON.stringify(x ?? null) });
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

const repo = fileURLToPath(new URL('..', import.meta.url)), root = mkdtempSync(join(tmpdir(), 'kaimon-dates-'));
writeFileSync(join(root, 'package.json'), '{"type":"module"}');
test.after(() => rmSync(root, { recursive: true, force: true }));
// A released version's own code, or null where the tags are not here.
const code = {};
function codeOf(v) {
  if (v === 'now') return join(repo, 'js');
  if (code[v] !== undefined) return code[v];
  try {
    const dir = join(root, v); mkdirSync(dir);
    execFileSync('tar', ['-x', '-C', dir], { input: execFileSync('git', ['-C', repo, 'archive', v, 'js'], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }) });
    return (code[v] = join(dir, 'js'));
  } catch { return (code[v] = null); }
}
let made = 0;
// A device: its own copy of a version, and its own storage. was: another device, to update that one.
async function device(v, was = null) {
  const dir = join(root, 'd' + ++made); cpSync(codeOf(v), dir, { recursive: true });
  const D = { mem: was ? was.mem : {} }; mem = D.mem;
  const get = (f) => import(pathToFileURL(join(dir, 'core', f)));
  [D.store, D.sync, D.A] = [await get('store.js'), await get('sync.js'), await get('actions.js')];
  D.on = () => { mem = D.mem; return D; };
  D.kai = () => D.store.profileById('pKai');
  D.signIn = () => D.on().store.setSyncState({ email: 'x', access: 'a', refresh: 'r', exp: now + 9e10, family: 'f', lastSeq: 0, lastSync: 0 });
  D.go = async () => { assert.equal(await D.on().sync.syncNow(), true); return D; };
  return D;
}
const dates = (D) => Object.fromEntries(Object.entries(copy(D.kai().dex)).map(([id, e]) => [id, { firstSeen: e.firstSeen, first: e.first, last: e.last, esc: e.esc }]));
const counts = (D) => Object.fromEntries(Object.entries(copy(D.kai().dex)).map(([id, e]) => [id, [e.seen, e.caught, e.shiny]]));
const meet = (D, id, how) => { const p = D.kai(); D.A.seen(p, id); if (how === 'esc') D.A.escaped(p, id); else if (how) D.A.emit(p, 'catch', { n: id, s: 0, g: 0, lv: 4 }); D.store.save(); };

// Weeks of play on one device, and then a first backup. Then a little more.
async function start(v) {
  db.profiles = []; db.events = [];
  const D = await device(v), p = D.store.newProfile('Kai', 0, 'pKai'); p.starter = 'kaimo'; D.store.addProfile(p);
  meet(D, 'mossfawn', 'esc'); now += 3 * DAY; meet(D, 'mossfawn', 'esc'); now += DAY; meet(D, 'mossfawn', 1); now += 5 * DAY; meet(D, 'mossfawn', 1);
  meet(D, 'puddlepup', 'esc'); meet(D, 'zippit', 1);
  now += 9 * DAY; D.signIn(); D.sync.joinFamily(D.kai()); await D.go();
  now += DAY; meet(D, 'mossfawn', 'esc'); meet(D, 'zippit', 1); meet(D, 'gustwing', 1); await D.go();
  assert.equal(D.kai().dex.mossfawn.esc, 3);
  return D;
}
const fresh = async (v) => { const D = await device(v); D.signIn(); return D.go(); };

for (const v of ['now', 'v2.0.1', 'v2.0.0', 'v1.2.3']) test(`a backup made by ${v}: a new device gets every date and got-away count`, async (t) => {
  if (!codeOf(v)) return t.skip('no tags here');
  const A = await start(v), B = await fresh('now');
  assert.deepEqual(dates(B), dates(A.on())); assert.deepEqual(counts(B), counts(A));
  // Both play on, in turns.
  now += DAY; meet(B.on(), 'mossfawn', 1); meet(B, 'puddlepup', 1); await B.go(); now += DAY; meet(A.on(), 'puddlepup', 'esc'); await A.go(); await B.go(); await A.go();
  assert.deepEqual(dates(B), dates(A)); assert.deepEqual(counts(B), counts(A));
});

for (const v of ['v2.0.1', 'v2.0.0', 'v1.2.3']) {
  test(`${v} reads this version's backup as it read its own: same counts, no dates, nothing odd`, async (t) => {
    if (!codeOf(v)) return t.skip('no tags here');
    await start('now');
    const snap = db.events.find((e) => e.k === 'snap').d;
    await start(v);
    const old = db.events.find((e) => e.k === 'snap').d;
    if (v !== 'v1.2.3') assert.deepEqual(Object.keys(snap).sort(), Object.keys(old).sort(), 'no new field in what is sent');
    assert.deepEqual(Object.keys(snap.dex.mossfawn).sort(), Object.keys(old.dex.mossfawn).sort());
    const A = await start('now'), B = await fresh(v);
    assert.deepEqual(counts(B), counts(A));
    now += DAY; meet(B.on(), 'zippit', 1); await B.go(); await A.go(); assert.deepEqual(counts(B), counts(A));
  });
  test(`${v} restored a trainer without dates: after the update they come back, once`, async (t) => {
    if (!codeOf(v)) return t.skip('no tags here');
    const A = await start(v), B = await fresh(v);
    assert.notDeepEqual(dates(B), dates(A), 'the gap this fixes');
    meet(B.on(), 'puddlepup', 'esc'); // waiting to go up while it updates
    const N = await device('now', B); await N.go(); await A.go();
    assert.deepEqual(dates(N), dates(A)); assert.deepEqual(counts(N), counts(A));
    assert.equal(N.kai().dex.puddlepup.esc, 2);
    const was = copy(N.kai()); await N.go(); N.kai().caughtUp.v = 2; await N.go(); assert.deepEqual(copy(N.kai()), was, 'doing it again changes nothing');
  });
}

test('the same dates in every order, with an older snapshot, a newer one, or one with no dates', async () => {
  const D = await device('now'), { applySnapshot } = D.sync, { apply } = D.A;
  const T = now, ev = (k, t) => ({ id: k + t, k, t: T + t * DAY, d: { n: 'mossfawn', g: 0, lv: 3 } });
  const perms = (l) => (l.length < 2 ? [l] : l.flatMap((x, i) => perms([...l.slice(0, i), ...l.slice(i + 1)]).map((r) => [x, ...r])));
  const run = (list) => { const p = D.store.newProfile('Kai', 0, 'x'); p.starter = 'kaimo'; for (const x of list) if (x.k) apply(p, x); else applySnapshot(p, copy(x)); const e = p.dex.mossfawn; return [e.firstSeen, e.first, e.last, e.esc, e.caught]; };
  const plays = [ev('seen', 6), ev('catch', 7), ev('catch', 5), ev('esc', 8)];
  for (const [e, want] of [
    [{ seen: 9, caught: 2, shiny: 0, firstSeen: T, first: T + DAY, last: T + 3 * DAY, esc: 4 }, [T, T + DAY, T + 7 * DAY, 5, 4]],
    [{ seen: 9, caught: 2, shiny: 0, firstSeen: T + 6.5 * DAY, first: T + 6 * DAY, last: T + 9 * DAY, esc: 1 }, [T + 6 * DAY, T + 5 * DAY, T + 9 * DAY, 2, 4]],
    [{ seen: 9, caught: 2, shiny: 0 }, [T + 6 * DAY, T + 5 * DAY, T + 7 * DAY, 1, 4]],
    [{ seen: 9, caught: 2, shiny: 0, firstSeen: null, first: 0, last: 'x' }, [T + 6 * DAY, T + 5 * DAY, T + 7 * DAY, 1, 4]],
  ]) for (const list of perms([{ dex: { mossfawn: e } }, ...plays])) assert.deepEqual(run(list), want);
  // A Kaimon that was never met stays without dates.
  const p = D.store.newProfile('Kai', 0, 'x'); applySnapshot(p, { dex: { zippit: { seen: 1, caught: 0, shiny: 0, firstSeen: T } } });
  assert.deepEqual(p.dex.zippit, { seen: 1, caught: 0, shiny: 0, firstSeen: T });
});

test('a second snapshot (switched off and on) never counts a got-away twice', async () => {
  const A = await start('now'), first = db.events.find((e) => e.k === 'snap');
  db.events.push({ ...copy(first), id: 'again', seq: db.events.length + 1, device: 'old', d: { ...copy(first.d), dex: copy(A.kai().dex) } });
  const B = await fresh('now'); assert.deepEqual(dates(B), dates(A));
});

test('a backup code already carries the dates', async () => {
  const A = await start('now'), was = dates(A), text = A.on().store.exportBackup();
  const B = await device('now'); B.store.importBackup(text); assert.deepEqual(dates(B), was);
});
