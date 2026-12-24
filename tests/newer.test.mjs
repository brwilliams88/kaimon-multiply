// Data from a newer version of the game (2.0: division facts like '42/6', new Kaimon, new
// gyms, new event kinds) arriving on this version. Nothing may be lost, break or count twice.
// Since 2.0 knows its own Kaimon and facts, futurecroc and friends, '5+3' and floor 4 stand for the next ones.
// Run: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
globalThis.location = { hostname: 'brwilliams88.github.io' }; // only the real game syncs (env.js)
console.warn = () => {};

// ---- a small stand-in for Supabase ----
const db = { profiles: [], events: [], reads: [], fail: null };
const reply = (data, status = 200) => ({ ok: status < 400, status, text: async () => (data == null ? '' : JSON.stringify(data)) });
globalThis.fetch = async (url, { method = 'GET', body } = {}) => {
  const u = new URL(url), q = u.searchParams;
  if (db.fail?.(u, method)) return reply({ message: 'offline' }, 500);
  if (u.pathname.endsWith('/profiles')) {
    if (method === 'GET') return reply(db.profiles);
    for (const r of JSON.parse(body)) { const i = db.profiles.findIndex((x) => x.id === r.id); if (i < 0) db.profiles.push(r); else db.profiles[i] = { ...db.profiles[i], ...r }; }
    return reply(null);
  }
  if (method === 'POST') {
    for (const r of JSON.parse(body)) if (!db.events.some((x) => x.id === r.id)) db.events.push({ ...r, seq: db.events.length + 1 });
    return reply(null);
  }
  db.reads.push(u.search);
  let rows = db.events;
  for (const c of q.getAll('seq')) { const n = +c.slice(c.indexOf('.') + 1); rows = rows.filter((r) => (c.startsWith('gt.') ? r.seq > n : r.seq <= n)); }
  if (q.get('k')) rows = rows.filter((r) => 'eq.' + r.k === q.get('k'));
  const pid = q.get('profile_id');
  if (pid?.startsWith('in.')) rows = rows.filter((r) => pid.slice(4, -1).split(',').includes(r.profile_id));
  if (pid?.startsWith('eq.')) rows = rows.filter((r) => r.profile_id === pid.slice(3));
  return reply(JSON.parse(JSON.stringify(rows.slice(0, +q.get('limit') || 1000))));
};

const store = await import('../js/core/store.js');
const { apply, emit, answer, caught } = await import('../js/core/actions.js');
const sync = await import('../js/core/sync.js');
const C = await import('../js/core/catchup.js');
const L = await import('../js/core/levels.js');
const M = await import('../js/core/megas.js');
const coop = await import('../js/core/coop.js');
const { myTeam } = await import('../js/core/battle.js');
const { weeklyReport, reportText } = await import('../js/core/report.js');
const { bagRows } = await import('../js/core/extras.js');
const { byId } = await import('../js/data/creatures.js');

const T0 = Date.now() - 3600000;
let n = 0;
const other = (k, d, pid = 'pKai') => ({ id: 'dad-' + n++, profile_id: pid, device: 'dad', t: T0 + n, k, d });
const push = (...evs) => evs.forEach((e) => db.events.push({ ...e, seq: db.events.length + 1 }));
const copy = (x) => JSON.parse(JSON.stringify(x));
const make = () => { const p = store.newProfile('Kai', 0, 'pKai'); p.starter = 'kaimo'; p.family = true; p.mons = {}; return p; };
const row = (p, settings = {}, at = p.updatedAt) => ({ id: p.id, name: p.name, avatar: 0, settings: { ...p.settings, starter: p.starter, setAt: {}, ...settings }, created_at: p.createdAt, updated_at: at, deleted: false });
// Starts a signed-in device with one family trainer.
function device(st = {}) {
  db.events = []; db.profiles = []; db.reads = []; db.fail = null;
  const p = make();
  store.putProfile(p);
  db.profiles.push(row(p));
  store.setSyncState({ email: 'x', access: 'a', refresh: 'r', exp: Date.now() + 9e8, family: 'f', lastSeq: 0, lastSync: 0, supScan: 1, ...st });
  return store.profileById('pKai');
}
const sync2 = async () => { assert.equal(await sync.syncNow(), true); };
// What a 2.0 device sends.
const NEW = () => [
  other('a', { f: '42/6', ok: 1, ms: 2000, x: 12, b: 'kaimo' }),
  other('a', { f: '42/6', ok: 0, ms: 9000, x: 0, b: 'kaimo' }),
  other('seen', { n: 'futurecroc' }),
  other('catch', { n: 'futurecroc', s: 0, g: 0, lv: 7 }),
  other('catch', { n: 'futurecroc', s: 0, g: 0, lv: 7, dup: 1 }),
  other('a', { f: '6x7', ok: 1, ms: 2000, x: 12, b: 'futurecroc', s: ['kaimo', 'futurebuddy'] }),
  other('bud', { k: 'futurecroc' }),
  other('evo', { n: 'futurecroc', to: 'futurix' }),
  other('prize', { r: 'd:gym:7', g: [['i', 'megaCrystal', 1], ['i', 'prism', 2]] }),
  other('mega', { n: 'futurix', u: 1 }),
  other('battle', { o: 'champ', tb: 'd7', w: 1, b: 'kaimo', x: 0 }),
  other('battle', { o: 'tower', tb: 4, w: 1, b: 'kaimo', x: 0 }),
  other('zap', { n: 5 }),
];
// The same device as a version before 1.2.3 would have left it: it dropped these.
function asOld(p) {
  delete p.mons.futurecroc; delete p.mons.futurebuddy; delete p.megas; p.tower = { floors: {} };
  p.items.megaCrystal = 1; // the Mega was dropped, so its crystal was never used up
  delete p.caughtUp;
}

test('every kind of 2.0 event is kept, and every screen helper still works', async () => {
  const p = device();
  push(...NEW());
  await sync2();
  assert.equal(p.facts['42/6'].a, 2); assert.equal(p.facts['42/6'].c, 1);
  assert.equal(p.dex.futurecroc.caught, 2);
  assert.deepEqual(p.mons.futurecroc[0], { a: L.xpFor(7), e: L.DUP_XP + 12, c: 2 });
  assert.equal(p.mons.futurebuddy[0].e, 6);
  assert.equal(p.bud.k, 'futurecroc'); assert.equal(p.evos.futurecroc.to, 'futurix');
  assert.ok(p.megas.futurix.at); assert.equal(p.items.megaCrystal, 0); assert.equal(p.items.prism, 2);
  assert.equal(p.battles.champs.d7, 1); assert.ok(p.got['d:gym:7']); assert.equal(p.tower.floors[4].w, 1);
  assert.equal(L.buddyOf(p).id, 'kaimo');
  assert.ok(L.roster(p).owned.every((m) => m.species));
  assert.ok(myTeam(p).every((m) => m.species)); assert.ok(bagRows(p).length);
  p.starter = 'futurebird'; assert.ok(L.buddyOf(p).species); p.starter = 'kaimo';
  // Playing on works, and what was kept stays.
  const keep = copy([p.mons.futurecroc, p.evos, p.megas, p.battles.champs]);
  answer(p, '3x4', true, 1500); caught(p, 'mossfawn', null, { lv: 3 });
  assert.deepEqual([p.mons.futurecroc, p.evos, p.megas, p.battles.champs], keep);
});

test('a Kaimon you own never disappears when a newer version evolved it into a new one', () => {
  const p = make();
  apply(p, other('catch', { n: 'mossfawn', g: 0, lv: 5 }));
  apply(p, other('evo', { n: 'mossfawn', to: 'futurix' }));
  assert.ok(L.roster(p).byId.mossfawn);
  assert.equal(p.evos.mossfawn.to, 'futurix');
});

test('the weekly report has no NaN and no false "no misses" with facts from a newer version', () => {
  const p = make(), now = Date.now();
  for (let i = 0; i < 30; i++) apply(p, { ...other('a', { f: i % 2 ? '5+3' : '6x7', ok: i % 2 ? 0 : 1, ms: 2000, x: 1, b: 'kaimo' }), t: now });
  const r = p.play[store.today(now)];
  r.t.s5 = [15, 0]; r.up = { '5+3': 3, '6x7': 2 };
  const w = weeklyReport(p, undefined, now);
  assert.doesNotMatch(reportText(w) + JSON.stringify(w), /NaN|undefined|5\+3/);
  assert.deepEqual(w.tables.map((x) => x.table), [6]);
  assert.ok(!w.insights.tips.some((x) => x.k === 'clean'));
  assert.equal(w.cards, 30);
});

test('unknown settings on the family row are never dropped or rolled back', async () => {
  const p = device();
  const r = db.profiles[0];
  // This device changed something later than the 2.0 device did, so it writes the row.
  r.settings = { ...r.settings, divTables: [6, 7], land: 'd', newAt: 5, setAt: { divTables: 50, gone: 9 } }; r.updated_at = p.updatedAt - 1000;
  await sync2();
  await new Promise((r) => setTimeout(r, 3));
  store.setSetting(p, 'sound', false); await sync2();
  assert.deepEqual(db.profiles[0].settings.divTables, [6, 7]); assert.equal(db.profiles[0].settings.land, 'd');
  assert.deepEqual([db.profiles[0].settings.setAt.divTables, db.profiles[0].settings.setAt.gone], [50, 9]);
  // The 2.0 device changes it again; this one writes later still, with an older copy.
  db.profiles[0].settings = { ...db.profiles[0].settings, divTables: [8], land: 'm' };
  await new Promise((r) => setTimeout(r, 3)); // a later moment than the last write
  store.setSetting(p, 'music', false); await sync2();
  assert.deepEqual(db.profiles[0].settings.divTables, [8]); assert.equal(db.profiles[0].settings.land, 'm');
  assert.equal(db.profiles[0].settings.sound, false);
});

test('Times Two friends keep unknown facts, Kaimon and fields; a run it can’t play is not offered', () => {
  const p = make();
  apply(p, other('pal', { id: 'f1', n: 'Max', land: 'd' }));
  apply(p, other('pa', { id: 'f1', f: '42/6', ok: 1, ms: 900 }));
  apply(p, other('pc', { id: 'f1', n: 'futurecroc' }));
  const q = make();
  apply(q, other('pal', { id: 'f1', n: 'Maxy' }));
  coop.mergeCoopSnap(q, copy(coop.coopSnap(p)));
  for (const x of [p, q]) { assert.equal(x.pals.f1.land, 'd'); assert.equal(x.pals.f1.facts['42/6'].c, 1); assert.equal(x.pals.f1.dex.futurecroc.caught, 1); }
  assert.ok(coop.palTables(q.pals.f1).length);
  const run = { id: 'r1', with: { k: 'pal', id: 'f1' }, step: 1, teams: [[{ n: 'futurecroc', lv: 5, hp: 9, max: 9 }], [{ n: 'kaimo', lv: 5, hp: 9, max: 9 }]] };
  apply(p, other('rsv', run));
  assert.equal(coop.savedRun(p), null); assert.equal(p.rush.id, 'r1');
  apply(p, other('rsv', { ...run, step: 40, teams: [run.teams[1], run.teams[1]] })); assert.equal(coop.savedRun(p), null);
  apply(p, other('rsv', { ...run, teams: [run.teams[1], run.teams[1]] })); assert.ok(coop.savedRun(p));
});

test('a snapshot with 2.0 data merges in whole', () => {
  const a = make(), b = make();
  NEW().forEach((e) => apply(a, e));
  sync.applySnapshot(b, copy({ facts: a.facts, dex: a.dex, battles: a.battles, tower: a.tower, megas: a.megas, got: a.got, items: a.items, ...L.monsSnap(a), land: 'd' }));
  assert.deepEqual(b.facts['42/6'].days, a.facts['42/6'].days);
  assert.deepEqual(b.mons.futurecroc, a.mons.futurecroc);
  assert.equal(b.dex.futurecroc.caught, 2);
  assert.equal(b.battles.champs.d7, 1); assert.ok(b.megas.futurix.at); assert.equal(b.tower.floors[4].w, 1); assert.ok(b.got['d:gym:7']);
});

test('catch-up: a device from before 1.2.3 gets back exactly what it dropped, once', async () => {
  const p = device();
  push(...NEW()); await sync2();
  const want = copy(p);
  asOld(p);
  await sync2();
  assert.deepEqual(copy(p), want);
  assert.deepEqual(p.caughtUp, { v: C.SCHEMA, k: C.KINDS });
  // Stamped: no more full reads. Forced again: still nothing changes.
  db.reads = []; await sync2();
  assert.equal(db.reads.length, 1);
  for (let i = 0; i < 3; i++) { delete p.caughtUp; await sync2(); }
  assert.deepEqual(copy(p), want);
});

test('catch-up leaves today’s data exactly as it is', async () => {
  const p = device();
  push(other('a', { f: '6x7', ok: 1, ms: 2000, x: 12, b: 'kaimo' }), other('catch', { n: 'mossfawn', s: 1, g: 0, lv: 4 }), other('ball', { b: 'super', n: 3 }),
    other('mega', { n: 'octomech', u: 1 }), other('battle', { o: 'champ', tb: 6, w: 1, x: 40, b: 'kaimo' }), other('prize', { r: 'q:1', g: [['x', 'xp', 20]], b: 'kaimo' }), other('pal', { id: 'f1', n: 'Max' }));
  await sync2();
  answer(p, '2x3', true, 1200); await sync2();
  const want = copy(p);
  delete p.caughtUp; await sync2();
  assert.deepEqual(copy(p), want);
});

test('catch-up counts play from this device and from after the update once', async () => {
  const p = device();
  push(...NEW()); await sync2();
  asOld(p);
  emit(p, 'catch', { n: 'futurecroc', s: 0, g: 0, lv: 9, dup: 1 }); // here, before the first sync
  push(other('catch', { n: 'futurecroc', s: 0, g: 0, lv: 9, dup: 1 })); // and on the other device
  await sync2();
  assert.equal(p.mons.futurecroc[0].c, 4); assert.equal(p.mons.futurecroc[0].e, 3 * L.DUP_XP + 12);
  assert.equal(p.items.megaCrystal, 0);
  assert.equal(p.outbox.length, 0);
});

test('catch-up: event kinds and fields a newer version adds are used exactly once', async () => {
  const p = device();
  push(...NEW()); await sync2();
  assert.equal(p.zap, undefined);
  // "Update": this version now knows 'zap'. (A real one adds a case to apply; here a LATER step reads it.)
  const calls = [];
  C.KINDS.push('zap');
  C.LATER.push((q, { scratch, events, from }) => { calls.push([from, scratch.facts['42/6'].a, events.filter((e) => e.k === 'zap').length]); q.zap = events.filter((e) => e.k === 'zap').reduce((s, e) => s + e.d.n, 0); });
  try {
    const used = [];
    const applyOne = (q, e) => { if (e.k === 'zap' && q !== p) return; if (e.k === 'zap') used.push(e.id); else apply(q, e); };
    push(other('zap', { n: 7 })); // arrived after the update: the normal pull used it
    const rows = copy(db.events), cut = rows.length - 1;
    C.catchUp(p, rows, { cut, me: 'me', applyOne });
    assert.equal(used.length, 1);
    C.catchUp(p, rows, { cut, me: 'me', applyOne });
    assert.equal(used.length, 1, 'stamped with zap: not used again');
    assert.equal(p.zap, 12); assert.deepEqual(calls, [[C.SCHEMA, 2, 2], [C.SCHEMA, 2, 2]]);
  } finally { C.KINDS.pop(); C.LATER.pop(); }
});

test('a failed catch-up changes nothing, waits, and never fails the sync', async () => {
  const p = device();
  push(...NEW()); await sync2();
  const want = copy(p);
  asOld(p); const old = copy(p);
  db.fail = (u) => /profile_id=in/.test(decodeURIComponent(u.search));
  await sync2();
  assert.deepEqual(copy(p), old); assert.equal(sync.status().error, null);
  db.fail = null; db.reads = []; await sync2();
  assert.equal(db.reads.length, 1, 'waits before reading the log again');
  store.setSyncState({ ...store.syncState(), catchWait: { n: 1, until: 0 } });
  // A step that breaks half way: the real trainer is never touched.
  C.LATER.push(() => { throw new Error('slip'); });
  await sync2(); C.LATER.pop();
  assert.deepEqual(copy(p), old);
  store.setSyncState({ ...store.syncState(), catchWait: { n: 1, until: 0 } });
  await sync2();
  assert.deepEqual(copy(p), want);
  assert.equal(store.syncState().catchWait, undefined); assert.equal(store.syncState().catchTo, undefined);
});

test('a long log is read in pages; a page that fails is not counted twice; one bad event doesn’t stop the rest', async () => {
  const p = device();
  for (let i = 0; i < 2300; i++) push(other('a', { f: '6x7', ok: 1, ms: 900, x: 1, b: 'futurecroc' }));
  push(other('snap', null), other('stamp', {}));
  db.fail = (u) => /seq=gt\.2000/.test(u.search);
  assert.equal(await sync.syncNow(), false);
  assert.equal(p.facts['6x7'].a, 2000);
  db.fail = null; await sync2();
  assert.equal(p.facts['6x7'].a, 2300); assert.equal(p.mons.futurecroc[0].e, 2300); assert.equal(p.stats.stars, 1);
  delete p.mons.futurecroc; delete p.caughtUp; db.reads = [];
  await sync2();
  assert.equal(p.mons.futurecroc[0].e, 2300); assert.equal(p.facts['6x7'].a, 2300);
  assert.equal(db.reads.length, 1 + 3, 'one pass, 1000 at a time');
});

test('a trainer that arrives new or is added back is already caught up', async () => {
  device();
  push(...NEW()); await sync2();
  const want = copy(store.profileById('pKai').mons);
  store.hideProfile('pKai');
  const p = await sync.addBackFromFamily('pKai');
  assert.deepEqual(copy(p.mons), want); assert.equal(C.needsCatchUp(p), false);
  store.deleteProfile('pKai'); store.setSyncState({ ...store.syncState(), lastSeq: 0 });
  db.reads = []; await sync2();
  assert.deepEqual(copy(store.profileById('pKai').mons), want); assert.equal(db.reads.length, 1);
});

test('KINDS lists every event kind the code can apply', () => {
  const src = ['actions', 'items', 'coop'].map((f) => readFileSync(new URL(`../js/core/${f}.js`, import.meta.url), 'utf8')).join('\n');
  const kinds = new Set([...[...src.matchAll(/case '([a-z]+)':/g)].map((m) => m[1]), ...[...src.matchAll(/ev\.k === '([a-z]+)'/g)].map((m) => m[1]), 'sup', 'snap']);
  assert.deepEqual([...kinds].sort(), [...C.KINDS].sort());
  assert.ok(M.MEGA_IDS.every((id) => byId(id)));
});

// ---- signing out or in while a sync runs ----
// Runs act() while the first request matching re is on its way.
const during = (re, act) => { let done = false; db.fail = (u) => { if (!done && re.test(decodeURIComponent(u.search))) { done = true; act(); } return false; }; };
const CATCH = /profile_id=in/;
const signedInto = (family) => { const old = globalThis.fetch; globalThis.fetch = async (url, o) => (/verify/.test(url) ? reply({ access_token: 'a2', refresh_token: 'r2', expires_in: 9e5 }) : /rpc\//.test(url) ? reply(family) : old(url, o)); return () => { globalThis.fetch = old; }; };

test('signing out while the catch-up runs leaves no session, and changes nothing', async () => {
  for (const re of [CATCH, /seq=gt\.0&/, /select=\*/]) {
    const p = device();
    push(...NEW()); await sync2();
    asOld(p); const old = copy(p);
    store.setSyncState({ ...store.syncState(), ...(re === CATCH ? {} : { lastSeq: 0 }) });
    during(re, () => sync.signOut());
    assert.equal(await sync.syncNow(), false);
    assert.equal(store.syncState(), null);
    assert.deepEqual(copy({ ...p, readTo: 0 }), copy({ ...old, readTo: 0 }));
  }
});

test('signing into another family while the catch-up runs: the new session starts from its own beginning', async () => {
  const p = device();
  push(...NEW()); await sync2();
  asOld(p);
  const back = signedInto('fam2');
  try {
    let v; during(CATCH, () => { v = sync.verifyCode('y', '1'); });
    // The sign-in lands before the catch-up's answer does.
    const slow = globalThis.fetch;
    globalThis.fetch = async (u, o) => { const r = await slow(u, o); if (CATCH.test(decodeURIComponent(u))) await v; return r; };
    assert.equal(await sync.syncNow(), false);
    const s = store.syncState();
    assert.deepEqual([s.family, s.refresh, s.lastSeq, s.lastSync], ['fam2', 'r2', 0, 0]);
    assert.equal(p.caughtUp, undefined);
  } finally { back(); }
});

test('a trainer with nothing in this family’s log is not marked as caught up, and is asked about once', async () => {
  const p = device();
  delete p.caughtUp;
  await sync2(); assert.equal(p.caughtUp, undefined);
  db.reads = []; await sync2(); await sync2();
  assert.ok(!db.reads.some((r) => CATCH.test(decodeURIComponent(r))));
});

test('two tabs catching up at once end up the same as one', async () => {
  const p = device();
  push(...NEW()); await sync2();
  const want = copy(p);
  asOld(p); store.save();
  // A second copy of the game with its own memory and the same saved data.
  const dir = mkdtempSync(join(tmpdir(), 'kaimon-tab-'));
  try {
    cpSync(new URL('../js', import.meta.url), join(dir, 'js'), { recursive: true });
    writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
    const sync2nd = await import(pathToFileURL(join(dir, 'js/core/sync.js')));
    const store2nd = await import(pathToFileURL(join(dir, 'js/core/store.js')));
    assert.deepEqual(await Promise.all([sync.syncNow(), sync2nd.syncNow()]), [true, true]);
    assert.deepEqual(copy(p), want);
    assert.deepEqual(copy(store2nd.profileById('pKai')), want);
    assert.deepEqual(JSON.parse(mem.get('kaimon.save.v1')).profiles.pKai, want);
    assert.equal(await sync2nd.syncNow(), true); assert.equal(await sync.syncNow(), true);
    assert.deepEqual(JSON.parse(mem.get('kaimon.save.v1')).profiles.pKai, want);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
