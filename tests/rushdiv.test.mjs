import { test } from 'node:test';
import assert from 'node:assert/strict';
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.fetch = async () => { throw new Error('no network in tests'); };
const C = await import('../js/core/coop.js');
const { newProfile } = await import('../js/core/store.js');
const { apply } = await import('../js/core/actions.js');
const { applySnapshot } = await import('../js/core/sync.js');
const { catchUp, KINDS, OLD_KINDS } = await import('../js/core/catchup.js');
const { regionByKey } = await import('../js/core/lands.js');
const { DIV_GYMS } = await import('../js/data/dividia.js');
const { factsForTables } = await import('../js/core/facts.js');
const copy = (x) => JSON.parse(JSON.stringify(x));
const trainer = () => { const p = newProfile('Kai'); p.starter = 'kaimo'; return p; };
const runFor = (p, land, step = 2) => ({ id: 'r1', ...(land === 'div' ? { land } : {}), with: { k: 'pal', id: 'f1', n: 'Mia' }, len: 'normal', lv: 9, step, cur: 0, teams: [C.teamOf(p), C.packTeam('leaf', 9)], act: [0, 0], sup: [0, 0], pts: 5 });

test('Dividia has all ten gyms and Papa’s second gym, each with a leader, a scene and its own facts', () => {
  const p = trainer();
  assert.equal(new Set(C.RUSH_DIV).size, 11);
  C.RUSH_DIV.forEach((g, i) => {
    const foe = C.rushFoe(p, i, 12, 'div');
    assert.equal(foe.g, g);
    assert.ok(foe.name && foe.team.every((m) => m.species && m.hp > 0));
    const sc = DIV_GYMS[g].scene;
    assert.ok(sc.out.length && sc.in.length);
    if (i < 10) { assert.equal(foe.name, regionByKey(g).champion); assert.ok(factsForTables([g]).every((id) => id.includes('/'))); }
  });
  assert.equal(C.rushFoe(p, 10, 12, 'div').team.at(-1).species.id, 'halfzilla');
  assert.equal(C.rushFoe(p, 10, 12).team.at(-1).species.id, 'papazilla');
  assert.equal(C.gymLabel('d7'), 'the ÷7s'); assert.equal(C.gymLabel(7), 'the 7s'); assert.equal(C.gymLabel('dpapa'), 'Boss Papa');
});
test('each land keeps its own saved run, and a Dividia run is a new kind of event', () => {
  const p = trainer();
  C.saveRun(p, runFor(p, 'mul', 1)); C.saveRun(p, runFor(p, 'div', 4));
  assert.equal(C.savedRun(p).step, 1); assert.equal(C.savedRun(p, 'div').step, 4);
  C.clearRun(p, 'r1', 'div');
  assert.equal(C.savedRun(p, 'div'), null); assert.equal(C.savedRun(p).step, 1);
  C.saveRun(p, runFor(p, 'div', 4)); C.clearRunsWith(p, 'f1');
  assert.equal(C.savedRun(p, 'div'), null); assert.equal(C.savedRun(p), null);
  assert.ok(KINDS.includes('rsd') && !OLD_KINDS.includes('rsd'));
});
test('a Dividia run reaches a device that updates later, by event and by snapshot', () => {
  const a = trainer(), run = copy(C.packRun(runFor(a, 'div', 3)));
  const rows = [{ id: 'e1', seq: 1, device: 'x', k: 'rsd', t: 1e12, d: run }];
  const old = trainer(); old.caughtUp = { v: 1, k: OLD_KINDS };
  catchUp(old, rows, { cut: 1, me: 'me', applyOne: apply });
  assert.equal(C.savedRun(old, 'div').step, 3);
  apply(a, rows[0]);
  const snap = { id: 'e2', seq: 1, device: 'x', k: 'snap', t: 1e12, d: copy({ ...C.coopSnap(a) }) };
  const one = (p, ev) => (ev.k === 'snap' ? applySnapshot(p, ev.d) : apply(p, ev));
  const late = trainer(); late.caughtUp = { v: 1, k: OLD_KINDS };
  catchUp(late, [snap], { cut: 1, me: 'me', applyOne: one });
  assert.equal(C.savedRun(late, 'div').step, 3);
});
test('Dividia Gym Rush records are their own list, how far first', () => {
  const p = trainer(), w = { k: 'pal', id: 'f1', n: 'Mia', prof: p };
  C.recordGame(p, w, { r: 'a', g: 'rushd', gy: 2, pts: 900, end: 1 }); C.recordGame(p, w, { r: 'b', g: 'rushd', gy: 5, pts: 1, end: 1 }); C.recordGame(p, w, { r: 'c', g: 'rush', gy: 1, end: 1 });
  assert.deepEqual(C.records(p, 'rushd').map((r) => r.r), ['b', 'a']);
  assert.equal(C.records(p, 'rush').length, 1);
});
