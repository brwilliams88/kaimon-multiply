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
const { levelOf } = await import('../js/core/facts.js');

const T0 = Date.now() - 3600000;
let n = 0;
const other = (k, d, pid = 'pKai') => ({ id: 'dad-' + n++, profile_id: pid, device: 'dad', t: T0 + n, k, d });
const push = (...evs) => evs.forEach((e) => db.events.push({ ...e, seq: db.events.length + 1 }));
const copy = (x) => JSON.parse(JSON.stringify(x));
const make = () => { const p = store.newProfile('Kai', 0, 'pKai'); p.starter = 'kaimo'; p.family = true; p.readTo = 0; p.mons = {}; return p; };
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
  r.settings = { ...r.settings, subTables: [6, 7], land: 'd', newAt: 5, setAt: { subTables: 50, gone: 9 } }; r.updated_at = p.updatedAt - 1000;
  await sync2();
  await new Promise((r) => setTimeout(r, 3));
  store.setSetting(p, 'sound', false); await sync2();
  assert.deepEqual(db.profiles[0].settings.subTables, [6, 7]); assert.equal(db.profiles[0].settings.land, 'd');
  assert.deepEqual([db.profiles[0].settings.setAt.subTables, db.profiles[0].settings.setAt.gone], [50, 9]);
  // The 2.0 device changes it again; this one writes later still, with an older copy.
  db.profiles[0].settings = { ...db.profiles[0].settings, subTables: [8], land: 'm' };
  await new Promise((r) => setTimeout(r, 3)); // a later moment than the last write
  store.setSetting(p, 'music', false); await sync2();
  assert.deepEqual(db.profiles[0].settings.subTables, [8]); assert.equal(db.profiles[0].settings.land, 'm');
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
  const cut = 13; // it remembers how far the older version had read
  assert.deepEqual(copy(p), { ...old, cut }); assert.equal(sync.status().error, null);
  db.fail = null; db.reads = []; await sync2();
  assert.equal(db.reads.length, 1, 'waits before reading the log again');
  store.setSyncState({ ...store.syncState(), catchWait: { n: 1, until: 0 } });
  // A step that breaks half way: the real trainer is never touched.
  C.LATER.push(() => { throw new Error('slip'); });
  await sync2(); C.LATER.pop();
  assert.deepEqual(copy(p), { ...old, cut });
  store.setSyncState({ ...store.syncState(), catchWait: { n: 1, until: 0 } });
  await sync2();
  assert.deepEqual(copy(p), want);
  assert.equal(store.syncState().catchWait, undefined);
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
    const { cut, ...now } = copy(p); assert.deepEqual(now, old); // cut: how far the older version had read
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

// ---- signing out and back in ----
const PLAY = () => [
  other('snap', { facts: { '2x2': { a: 5, c: 5, ms: 5000, days: ['2026-11-01'], fastDays: [], lastMiss: 0 } }, dex: { bolty: { seen: 2, caught: 1, shiny: 0 } }, balls: { super: 2 }, stats: { answers: 5, correct: 5 }, xp: 60, mons: { bolty: { 0: { a: 300, e: 0, c: 1 } } } }),
  ...Array.from({ length: 40 }, (_, i) => other('a', { f: `6x${1 + (i % 10)}`, ok: i % 4 ? 1 : 0, ms: 1500, x: i % 4 ? 12 : 0, b: 'kaimo' })),
  other('seen', { n: 'mossfawn' }), other('esc', { n: 'mossfawn' }), other('catch', { n: 'mossfawn', s: 1, g: 0, lv: 4 }), other('ball', { b: 'super', n: 3 }), other('item', { i: 'snack', n: 2 }),
  other('sess', { ms: 60000, best: 9 }), other('open', { ms: 70000 }), other('prize', { r: 'q:1', g: [['x', 'xp', 20], ['i', 'charm', 1]], b: 'kaimo' }), other('battle', { o: 'champ', tb: 6, w: 1, x: 40, b: 'kaimo' }), other('battle', { o: 'tower', tb: 1, w: 1, x: 0, b: 'kaimo' }), ...NEW(),
];
const signIn = async (opts) => { const back = signedInto('f'); try { await sync.verifyCode('x', '1', opts); await sync2(); } finally { back(); } };
const readOf = (p) => { const { readTo, ...rest } = copy(p); return rest; };

test('signing out and in three times, and a PIN-reset code, change nothing', async () => {
  const p = device(); push(...PLAY()); await sync2();
  answer(p, '3x4', true, 1200); await sync2();
  const want = copy(p);
  for (let i = 0; i < 3; i++) { sync.signOut(); await signIn(); assert.deepEqual(copy(p), want); }
  await signIn({ existingOnly: true }); // the PIN reset signs in without signing out
  assert.deepEqual(copy(p), want);
  // The email link signs in the same way.
  globalThis.location = { hash: '#access_token=a.e30.c&refresh_token=r&expires_in=99999', pathname: '/', search: '' }; globalThis.history = { replaceState() {} };
  const back = signedInto('f');
  try { await sync.completeLinkSignIn(); await sync2(); } finally { back(); delete globalThis.location; delete globalThis.history; }
  assert.deepEqual(copy(p), want);
});

test('what others play, and what is played here, while signed out counts once', async () => {
  const p = device(); push(...PLAY()); await sync2();
  sync.signOut();
  answer(p, '3x4', true, 1200); push(other('a', { f: '6x7', ok: 1, ms: 900, x: 12, b: 'kaimo' }));
  const a = p.stats.answers, f = p.facts['6x7'].a;
  await signIn(); sync.signOut(); await signIn();
  assert.equal(p.stats.answers, a + 1); assert.equal(p.facts['6x7'].a, f + 1); assert.equal(p.facts['3x4'].a, 1);
});

test('first-time joins still get the whole log: a new device, and a trainer never seen here', async () => {
  const p = device(); push(...PLAY()); await sync2();
  const want = readOf(p);
  store.deleteProfile('pKai'); store.setSyncState(null);
  const guest = store.newProfile('Guest', 0, 'pGuest'); guest.starter = 'kaiko'; store.putProfile(guest);
  await signIn();
  const got = readOf(store.profileById('pKai'));
  for (const k of ['facts', 'dex', 'stats', 'play', 'xp', 'mons', 'balls', 'items', 'got', 'battles', 'tower', 'megas']) assert.deepEqual(got[k], want[k], k);
  // Another trainer turns up later, while the first one is already read.
  db.profiles.push({ ...row(p), id: 'pNoz', name: 'Nozomi' }); push(other('a', { f: '1x1', ok: 1, ms: 900, x: 1, b: 'kaimo' }, 'pNoz'));
  sync.signOut(); await signIn();
  assert.equal(store.profileById('pNoz').facts['1x1'].a, 1);
  assert.deepEqual(readOf(store.profileById('pKai')).facts, want.facts);
  store.deleteProfile('pNoz'); store.deleteProfile('pGuest');
});

test('a kind skipped before signing out is still picked up after signing in on a newer version', async () => {
  const p = device(); push(...NEW()); await sync2();
  sync.signOut();
  p.caughtUp = { v: 0, k: C.OLD_KINDS.filter((k) => k !== 'stamp') }; // a version that didn't know 'stamp'
  push(other('stamp', {})); db.events.at(-1).seq = p.readTo; // one it had read past
  p.stats.stars = 0;
  await signIn(); assert.equal(p.stats.stars, 1);
  sync.signOut(); await signIn(); assert.equal(p.stats.stars, 1);
});

// ---- signed out before trainers kept their place in the log ----
// Nothing on the device may go down or count twice.
function signedOutOld(p, was) { for (const k of Object.keys(p)) delete p[k]; Object.assign(p, copy(was)); for (const k of ['readTo', 'snapped', 'caughtUp']) delete p[k]; store.setSyncState(null); }
const progress = (p) => { const { readTo, snapped, caughtUp, outbox, setAt, ...rest } = copy(p); return rest; };

test('place unknown: a changed "Counts as fast" setting, or another time zone, lowers and raises nothing', async () => {
  const p = device(); push(...PLAY());
  for (let d = 1; d <= 10; d++) push({ ...other('a', { f: '7x8', ok: 1, ms: 4000, x: 1, b: 'kaimo' }), t: T0 - d * 86400000 });
  await sync2();
  assert.equal(levelOf(p.facts['7x8']), 'gold');
  const tz = process.env.TZ;
  try {
    for (const zone of [tz, 'Pacific/Kiritimati', 'Pacific/Pago_Pago']) {
      const was = copy(p); was.settings.fastMs = 3000;
      if (zone) process.env.TZ = zone; else delete process.env.TZ;
      signedOutOld(p, was); await signIn();
      assert.deepEqual(progress(p), progress(was)); assert.equal(levelOf(p.facts['7x8']), 'gold');
      sync.signOut(); await signIn(); assert.deepEqual(progress(p), progress(was));
    }
  } finally { if (tz == null) delete process.env.TZ; else process.env.TZ = tz; }
});

test('place unknown: event kinds the older version could not use still arrive, once', async () => {
  const p = device(); push(...PLAY()); await sync2();
  const was = copy(p); signedOutOld(p, was); p.caughtUp = { v: 0, k: C.OLD_KINDS.filter((k) => k !== 'stamp') };
  push(other('stamp', {}));
  await signIn(); assert.equal(p.stats.stars, 1);
  sync.signOut(); await signIn(); assert.equal(p.stats.stars, 1);
});

test('place unknown: nothing doubles, even if the first sign-in stops half way; what others play next arrives', async () => {
  for (const extra of [0, 500]) { // 500: the device holds more than the log
    const p = device(); push(...PLAY());
    for (let i = 0; i < 1100; i++) push(other('a', { f: '9x9', ok: 1, ms: 900, x: 1, b: 'kaimo' }));
    await sync2();
    p.stats.answers += extra; const was = copy(p);
    signedOutOld(p, was);
    push(other('a', { f: '6x7', ok: 1, ms: 900, x: 12, b: 'kaimo' })); // the gap: stays in the log
    const back = signedInto('f');
    try { await sync.verifyCode('x', '1'); db.fail = (u) => /seq=gt\.1000/.test(u.search); assert.equal(await sync.syncNow(), false); db.fail = null; await sync2(); } finally { back(); }
    assert.deepEqual(progress(p), progress(was));
    push(other('a', { f: '6x7', ok: 1, ms: 900, x: 12, b: 'kaimo' })); await sync2();
    assert.equal(p.facts['6x7'].a, was.facts['6x7'].a + 1); assert.equal(p.stats.answers, was.stats.answers + 1);
    if (extra) continue;
    store.hideProfile('pKai'); // removing and adding back gets the gap too
    assert.equal((await sync.addBackFromFamily('pKai')).facts['6x7'].a, was.facts['6x7'].a + 2);
  }
});

// ---- switching a trainer off and on again in family sync ----
const counts = (p) => [p.stats.answers, p.stats.catches, p.facts['3x4']?.a, p.facts['6x7'].a, p.dex.bolty.caught, p.dex.mossfawn.caught, p.xp, p.balls.super, p.items.snack, p.battles.champs[6], p.play[store.today(T0)].a]; // T0's day: the play is an hour old, which is yesterday just after midnight

test('switching a trainer off and on twice counts everything once, here and on every other device', async () => {
  const p = device(); push(...PLAY()); await sync2();
  answer(p, '3x4', true, 1200); await sync2();
  for (let i = 0; i < 2; i++) {
    sync.leaveFamily(p);
    answer(p, '3x4', true, 1200); // played here while off
    push(other('a', { f: '6x7', ok: 1, ms: 900, x: 12, b: 'kaimo' })); // and by the others
    await sync2(); const n = p.stats.answers;
    sync.joinFamily(p); await sync2(); await sync2();
    assert.equal(p.stats.answers, n + 1); assert.equal(p.facts['3x4'].a, i + 2);
  }
  assert.ok(!db.events.some((e) => e.k === 'snap' && e.device !== 'dad'));
  const want = counts(p);
  sync.signOut(); await signIn(); assert.deepEqual(counts(p), want);
  store.hideProfile('pKai'); assert.deepEqual(counts(await sync.addBackFromFamily('pKai')), want);
});

test('a guest’s first time on sends the whole trainer; off and on before it went out still does', async () => {
  device();
  const g = store.newProfile('Guest', 0, 'pGuest'); g.starter = 'kaiko'; store.putProfile(g);
  for (let i = 0; i < 5; i++) answer(g, '2x3', true, 900);
  navigator.onLine = false;
  sync.joinFamily(g); answer(g, '2x3', true, 900); sync.leaveFamily(g); answer(g, '2x3', true, 900); sync.joinFamily(g);
  navigator.onLine = true;
  await sync2(); await sync2();
  assert.equal(g.facts['2x3'].a, 7);
  store.hideProfile('pGuest'); assert.equal((await sync.addBackFromFamily('pGuest')).facts['2x3'].a, 7);
  store.deleteProfile('pGuest');
});

test('switched off by an older version, then on: no second snapshot', async () => {
  const p = device(); push(...PLAY()); await sync2();
  const want = counts(p);
  p.family = false; p.outbox = []; delete p.readTo; delete p.snapped;
  sync.joinFamily(p); await sync2(); await sync2();
  assert.deepEqual(counts(p), want); assert.equal(p.firstSnap, undefined);
  assert.equal(db.events.filter((e) => e.k === 'snap').length, 1);
});

test('a second snapshot from an older version never doubles or lowers anything', async () => {
  const p = device(); push(...PLAY()); await sync2();
  const want = copy(p);
  const { facts, dex, balls, items, stats, mythic, battles, play, xp, tips, tower, megas, got, mons, evos, bud } = copy(p);
  push(other('snap', { facts, dex, balls, items, stats, mythic, battles, play, xp, tips, tower, megas, got, mons, evos, bud })); await sync2();
  assert.deepEqual(counts(p), counts(want)); assert.deepEqual(p.battles, want.battles); assert.deepEqual(p.play, want.play); assert.deepEqual(p.tower, want.tower); assert.deepEqual(p.facts, want.facts); assert.deepEqual(p.mons, want.mons);
  store.hideProfile('pKai'); assert.deepEqual(counts(await sync.addBackFromFamily('pKai')), counts(want));
  // One with play in it that never went up any other way still counts.
  facts['6x7'].a += 4; stats.answers += 4;
  const q = store.profileById('pKai'), a = q.facts['6x7'].a; push(other('snap', { facts, stats })); await sync2();
  assert.equal(q.facts['6x7'].a, a + 4);
});
