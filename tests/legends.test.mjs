import { test } from 'node:test';
import assert from 'node:assert/strict';
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.fetch = async () => { throw new Error('no network in tests'); };
const L = await import('../js/core/legends.js');
const { newProfile } = await import('../js/core/store.js');
const { answer, apply, tipDone } = await import('../js/core/actions.js');
const { applySnapshot } = await import('../js/core/sync.js');
const { catchUp } = await import('../js/core/catchup.js');
const { byId } = await import('../js/data/creatures.js');
const { wantsBattle } = await import('../js/core/wild.js');
const always = () => 0;

test('the bridge asks facts the trainer knows, and always has enough to ask', () => {
  const p = newProfile('Test');
  assert.equal(L.bridgePool(p).length, 10);
  assert.ok(L.bridgePool(p).every((id) => id.includes('x')));
  for (let b = 1; b <= 10; b++) p.facts[`7x${b}`] = { a: 3, c: 3, ms: 1, days: ['2026-01-01', '2026-01-02', '2026-01-03'], fastDays: [], lastMiss: 0 };
  assert.deepEqual([...L.bridgePool(p)].sort(), Array.from({ length: 10 }, (_, i) => `7x${i + 1}`).sort());
  p.settings.tables = [2];
  assert.ok(L.bridgePool(p).every((id) => id.startsWith('2x')));
});
test('right missing-number cards count toward Bridgeon, and reach every family device', () => {
  const p = newProfile('Test');
  answer(p, '6x7', true, 2000, 'pad', null, { ask: 'miss' });
  answer(p, '6x7', false, 2000, 'pad', null, { ask: 'miss' });
  answer(p, '6x7', true, 2000, 'pad');
  assert.equal(L.bridgeCount(p), 1);
  const q = newProfile('Test'); applySnapshot(q, JSON.parse(JSON.stringify({ ...p, bridge: 5 })));
  assert.equal(q.bridge, 5);
  // An older version read these answers and did not count them.
  const old = newProfile('Test', 0, 'x'); old.family = true; old.caughtUp = { v: 1, k: [] };
  const rows = [1, 2, 3].map((i) => ({ id: 'e' + i, seq: i, device: 'other', k: 'a', t: 1e12, d: { f: '6x7', ok: 1, ms: 9, x: 10, q: 'miss' } }));
  for (let n = 0; n < 2; n++) { catchUp(old, rows, { cut: 0, me: 'me', applyOne: apply }); assert.equal(old.bridge, 3); }
});
test('each legendary of Dividia can be met by its own rule, and by battle', () => {
  const p = newProfile('Test'); p.starter = 'kaimo';
  const div = { land: 'div', table: 'd5' }, br = { land: 'mul', table: 7, ask: 'miss' };
  assert.equal(L.legendVisit(p, div, always), null);
  assert.equal(L.legendVisit(p, br, always), null);
  assert.equal(L.legendFlyby(p, div, always).id, 'xybuddy');
  p.bridge = 60; assert.equal(L.legendVisit(p, br, always).id, 'bridgeon');
  p.battles.champs.dpapa = 1; assert.equal(L.legendVisit(p, { land: 'div', table: 'd1' }, always).id, 'dividix');
  // XYbuddy is caught in the Cave of X only (isle.test.mjs): here it flies past, however strong the Buddy is.
  p.mons = { kaimo: { 0: { a: 150 * 44 * 43, e: 0, c: 1 } } };
  assert.equal(L.legendVisit(p, div, always).id, 'dividix');
  assert.equal(L.legendFlyby(p, div, always).id, 'xybuddy');
  p.dex.xybuddy = { seen: 1, caught: 1, shiny: 0 };
  assert.equal(L.legendFlyby(p, div, always), null);
  for (const id of ['dividix', 'xybuddy', 'bridgeon']) assert.ok(wantsBattle(byId(id), 40, 99));
});
test('ordinary Multara cards never roll for a legendary', () => {
  const p = newProfile('Test'); p.battles.champs.dpapa = 1; p.bridge = 99;
  const never = () => { throw new Error('rolled'); };
  assert.equal(L.legendVisit(p, { land: 'mul', table: 7, ask: null }, never), null);
  assert.equal(L.legendFlyby(p, { land: 'mul', table: 7 }, never), null);
});
test('the story: ferry first, the bird after 10 division answers, each once', () => {
  const p = newProfile('Test');
  assert.equal(L.storyNext(p, 'mul'), null);
  assert.equal(L.storyNext(p, 'div'), 'ferry');
  assert.ok(L.needsDivLesson(p));
  tipDone(p, 'div-story');
  assert.equal(L.storyNext(p, 'div'), null);
  for (let i = 0; i < 10; i++) answer(p, '12/3', true, 2000, 'pad');
  assert.equal(L.storyNext(p, 'div'), 'bird');
  assert.ok(!L.needsDivLesson(p));
  tipDone(p, 'div-bird');
  assert.equal(L.storyNext(p, 'div'), null);
});
