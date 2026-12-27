// Papazilla and Halfzilla join after 3 wins over Boss Papa (js/core/papaJoin.js).
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
globalThis.location = { hostname: 'brwilliams88.github.io' };
globalThis.fetch = async () => { throw new Error('no network in tests'); };
const J = await import('../js/core/papaJoin.js');
const { apply, battle } = await import('../js/core/actions.js');
const { applySnapshot } = await import('../js/core/sync.js');
const { catchUp, OLD_KINDS } = await import('../js/core/catchup.js');
const { surplus } = await import('../js/core/logCheck.js');
const { newProfile } = await import('../js/core/store.js');
const G = await import('../js/core/game.js'); const { dexCounts } = G;
const { weeklyReport } = await import('../js/core/report.js');
const { questProgress } = await import('../js/core/quests.js');
const { myTeam, opponent } = await import('../js/core/battle.js');
const L = await import('../js/core/levels.js');
const { SPECIES, byId } = await import('../js/data/creatures.js');

const copy = (x) => JSON.parse(JSON.stringify(x));
const trainer = (family = false) => { const p = newProfile('Kai', 0, 'pKai'); p.starter = 'kaimo'; p.createdAt = 1e12; p.family = family; return p; };
const win = (p, kind) => { battle(p, kind, kind === 'dboss' ? 'dpapa' : null, true); return J.papaJoins(p); }; // what battle.js does
const fresh = () => { for (const k of Object.keys(mem)) delete mem[k]; };

for (const [kind, id, key, name] of [['boss', 'papazilla', 'papa', 'Papazilla'], ['dboss', 'halfzilla', 'papa2', 'Halfzilla']]) {
  test(`${name} joins at the third win, once, and the lines count down`, () => {
    fresh();
    const p = trainer();
    assert.equal(J.papaJoinLine(p, key), '');
    assert.deepEqual(win(p, kind), []);
    assert.equal(J.papaJoinLine(p, key), `Beat Boss Papa 2 more times and ${name} may want to join you.`);
    assert.deepEqual(win(p, kind), []);
    assert.equal(J.papaJoinLine(p, key), `Beat Boss Papa 1 more time and ${name} may want to join you.`);
    battle(p, kind, kind === 'dboss' ? 'dpapa' : null, false);
    assert.deepEqual(J.papaJoins(p), [], 'losing never counts');
    assert.deepEqual(win(p, kind), [id]);
    assert.equal(J.papaJoinLine(p, key), `${name} trains with you now!`);
    assert.deepEqual(win(p, kind), []);
    assert.deepEqual([p.dex[id].caught, p.dex[id].shiny, L.roster(p).byId[id].level], [1, 0, 45]);
    // It can battle for you, and Boss Papa still brings his own.
    p.team = [id];
    assert.ok(myTeam(p).some((m) => m.species.id === id));
    assert.ok(opponent(p, kind).team.some((m) => m.species.id === id));
  });
}

test('a save with 5 wins from before gets it once', () => {
  fresh();
  const p = trainer(); p.battles.boss = 5;
  assert.equal(J.papaJoinLine(p, 'papa'), 'Papazilla is packing its gym bag. It wants to join you!');
  assert.deepEqual(J.papaJoins(p), ['papazilla']);
  assert.deepEqual(J.papaJoins(p), []);
  assert.equal(p.dex.papazilla.caught, 1);
});

test('closing the app during the show: it joined already, and this device shows it again', () => {
  fresh();
  const p = trainer(); p.battles.boss = 3;
  J.papaJoins(p);
  const again = copy(p); // the saved trainer, after a reload
  assert.deepEqual(J.papaReady(again), []);
  assert.deepEqual(J.papaToShow(again), ['papazilla']);
  J.papaShown(again, 'papazilla');
  assert.deepEqual(J.papaToShow(again), []);
  assert.ok(!JSON.stringify(again).includes('papaJoin'), 'nothing about the show is saved with the trainer');
  // A note without the catch (the save never landed) shows nothing and gives it again.
  mem['kaimon.papaJoin'] = JSON.stringify({ pKai: ['papazilla'] });
  const lost = trainer(); lost.battles.boss = 3;
  assert.deepEqual(J.papaToShow(lost), []);
  assert.deepEqual(J.papaJoins(lost), ['papazilla']);
});

test('two devices that each see the third win end up the same: one Papazilla, same level, no extra XP', () => {
  fresh();
  const a = trainer(true), b = trainer(true);
  for (const p of [a, b]) { p.battles.boss = 2; }
  a.outbox = []; b.outbox = [];
  assert.deepEqual(win(a, 'boss'), ['papazilla']);
  assert.deepEqual(win(b, 'boss'), ['papazilla']);
  const ea = copy(a.outbox), eb = copy(b.outbox);
  assert.deepEqual(ea.map((e) => e.k), ['battle', 'catch'], 'the win and the catch go together');
  assert.deepEqual(ea[1].d, eb[1].d, 'the same catch, word for word');
  eb.forEach((e) => apply(a, e)); ea.forEach((e) => apply(b, e));
  for (const p of [a, b]) {
    assert.deepEqual(J.papaReady(p), []);
    const R = L.roster(p), own = R.owned.filter((m) => m.id === 'papazilla');
    assert.equal(own.length, 1); assert.equal(own[0].level, 45); assert.equal(own[0].xp, L.xpFor(45));
    assert.equal(p.battles.boss, 4);
  }
  assert.deepEqual(a.stats.catches, b.stats.catches); assert.equal(a.xp, b.xp);
  // The proof that a trainer is safe in the family log (logCheck.js) still holds.
  const c = trainer(true), log = [...Array(2)].map((_, i) => ({ id: 'w' + i, t: 1e12 + i, k: 'battle', d: { o: 'boss', w: 1, x: 0 } })).concat(ea, eb);
  log.forEach((e) => apply(c, e));
  assert.deepEqual(surplus(c, log), []);
});

test('catching up from 1.2.3 and joining from a snapshot never give it twice', () => {
  fresh();
  const src = trainer(true); src.battles.boss = 2; src.battles.champs.dpapa = 2; src.outbox = [];
  win(src, 'boss'); win(src, 'dboss');
  const rows = src.outbox.map((e, i) => ({ ...copy(e), seq: i + 1, device: 'x' }));
  const old = trainer(true); old.battles.boss = 2; old.battles.champs.dpapa = 2;
  rows.forEach((e) => apply(old, e)); // 1.2.3 uses these same events
  delete old.mons.halfzilla;          // as if this version had left it out
  old.caughtUp = { v: 1, k: OLD_KINDS };
  catchUp(old, rows, { cut: 99, me: 'me', applyOne: (p, ev) => apply(p, ev) });
  assert.deepEqual(J.papaReady(old), []);
  assert.deepEqual(['papazilla', 'halfzilla'].map((id) => [old.dex[id].caught, L.roster(old).byId[id].level]), [[1, 45], [1, 45]]);
  const joined = trainer(true);
  applySnapshot(joined, copy({ ...src, ...L.monsSnap(src) }));
  assert.deepEqual(J.papaReady(joined), []);
  assert.equal(L.roster(joined).byId.papazilla.level, 45);
});

test('the Kaidex can be finished', () => {
  fresh();
  const p = trainer();
  for (const s of SPECIES) if (s.region !== 'papa') p.dex[s.id] = { seen: 1, caught: 1, shiny: 0 };
  const all = SPECIES.length;
  assert.equal(dexCounts(p).caught, all - 2);
  p.battles.boss = 3; p.battles.champs.dpapa = 3;
  J.papaJoins(p);
  assert.deepEqual(dexCounts(p), { seen: all, caught: all, total: all });
  assert.equal(byId('halfzilla').region, 'papa');
});

test('XYbuddy caught on two offline devices counts once too', () => {
  fresh();
  const at = (d, h) => new Date(2026, 11, d, h).getTime(), p = trainer(true);
  for (const t of [at(22, 9), at(22, 10), at(23, 9)]) apply(p, { id: 'xy' + t, k: 'catch', t, d: { n: 'xybuddy', s: 0, g: 0, lv: 41 } });
  assert.equal(G.totalCatches(p), 1);
  assert.deepEqual([22, 23].map((d) => G.dayCatches(p, '2026-12-' + d).k), [1, 0]);
  const r = weeklyReport(p, at(22, 12), at(24, 12));
  assert.deepEqual([r.caught, r.caughtList.map((x) => [x.id, x.n])], [1, [['xybuddy', 1]]]);
  assert.equal(questProgress(p, { kind: 'catch', goal: 3 }, '2026-12-22'), 1);
});

test('a join from an earlier day that arrives late never takes away from today’s quest', () => {
  fresh();
  const at = (d, h) => new Date(2026, 11, d, h).getTime(), p = trainer(true), q = { kind: 'catch', goal: 3 };
  const got = (n, t) => apply(p, { id: n + t, k: 'catch', t, d: { n, s: 0, g: 0, lv: 45 } });
  got('puddlepup', at(23, 9)); got('puddlepup', at(23, 10)); got('papazilla', at(23, 11));
  assert.equal(questProgress(p, q, '2026-12-23'), 3);
  got('papazilla', at(22, 9));
  assert.equal(questProgress(p, q, '2026-12-23'), 3);
  got('papazilla', at(23, 12));
  assert.equal(questProgress(p, { ...q, goal: 9 }, '2026-12-23'), 3, 'still once a day');
});

test('a join written down twice or more counts once: totals, the report and the quest', () => {
  fresh();
  const { dayCatches, totalCatches } = G;
  const at = (d, h) => new Date(2026, 11, d, h).getTime(), p = trainer(true);
  const got = (n, t) => apply(p, { id: n + t, k: 'catch', t, d: { n, s: 0, g: 0, lv: 45 } });
  got('puddlepup', at(21, 9)); got('puddlepup', at(21, 10));
  got('papazilla', at(22, 9)); got('papazilla', at(22, 9) + 1); got('papazilla', at(23, 9)); // three devices
  got('halfzilla', at(23, 10));
  const saved = copy(p);
  assert.equal(p.stats.catches, 6, 'the saved count stays as it is');
  assert.equal(totalCatches(p), 4);
  assert.deepEqual(['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'].map((d) => dayCatches(p, d).k), [2, 1, 1, 0]);
  const r = weeklyReport(p, at(22, 12), at(24, 12));
  assert.equal(r.caught, 4);
  assert.deepEqual(r.caughtList.map((x) => [x.id, x.n]), [['puddlepup', 2], ['papazilla', 1], ['halfzilla', 1]]);
  assert.equal(questProgress(p, { kind: 'catch', goal: 3 }, '2026-12-22'), 1);
  assert.equal(questProgress(p, { kind: 'catch', goal: 3 }, '2026-12-23'), 2, 'both joined on this day');
  assert.deepEqual(copy(p), saved, 'counting changes nothing');
});
