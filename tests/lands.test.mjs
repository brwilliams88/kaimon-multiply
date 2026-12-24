// Unit tests for lands and regions (js/core/lands.js).
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };

const L = await import('../js/core/lands.js');
const { REGIONS, TYPES } = await import('../js/data/creatures.js');

test('two lands, ten regions each, Multara taken from REGIONS as is', () => {
  assert.deepEqual(L.LANDS.map((l) => [l.id, l.name, l.sym]), [['mul', 'Multara', '×'], ['div', 'Dividia', '÷']]);
  for (const id of ['mul', 'div']) assert.deepEqual(L.regionsOf(id).map((r) => r.n), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  L.regionsOf('mul').forEach((r, i) => { for (const k of ['table', 'name', 'type', 'badge', 'champion']) assert.equal(r[k], REGIONS[i][k]); });
  assert.equal(L.regionByKey('m7').name, 'Frostpeak');
  assert.equal(L.regionByKey('d7').name, 'Rainbow Falls');
  assert.equal(L.regionByKey('d10').champion, 'Count Tenn');
  const types = L.regionsOf('div').map((r) => r.type);
  assert.equal(new Set(types).size, 10);
  for (const t of types) assert.ok(TYPES[t], t);
});

test('save keys: plain numbers for Multara, strings for Dividia', () => {
  assert.equal(L.saveKeyOf('m7'), 7);
  assert.equal(L.saveKeyOf('d7'), 'd7');
  assert.equal(L.keyOf('div', 7), 'd7');
  assert.equal(L.keyOf('mul', 10), 'm10');
  for (const k of [7, '7', 'm7']) assert.equal(L.regionKey(k), 'm7');
  for (const k of [0, 11, 'd11', 'x7', null, undefined, '']) assert.equal(L.regionByKey(k), null, String(k));
  for (const r of L.regionsOf('div')) assert.equal(typeof r.table, 'string');
  assert.equal(L.regionTag(7), '7s');
  assert.equal(L.regionTag('d7'), '÷7s');
});

test('facts and trainers know their land', () => {
  assert.equal(L.landOfFact('6x7'), 'mul');
  assert.equal(L.landOfFact('42/6'), 'div');
  assert.equal(L.currentLand({}), 'mul');
  assert.equal(L.currentLand({ land: 'div' }), 'div');
  assert.equal(L.currentLand({ land: 'someday' }), 'mul');
});

test('tablesFor: each land has its own list, all ten by default', () => {
  const p = { settings: { tables: [2, 5] } };
  assert.deepEqual(L.tablesFor(p), [2, 5]);
  assert.equal(L.tablesFor(p, 'div').length, 10);
  p.settings.divTables = ['d3', 'd2'];
  assert.deepEqual(L.tablesFor(p, 'div'), ['d2', 'd3']);
  p.settings.divTables = [4];
  assert.deepEqual(L.tablesFor(p, 'div'), ['d4']);
  p.settings.divTables = []; p.settings.tables = [];
  assert.equal(L.tablesFor(p, 'div').length, 10);
  assert.equal(L.tablesFor(p, 'mul').length, 10);
  assert.deepEqual(L.sortTables(['d10', 'd2', 'd1']), ['d1', 'd2', 'd10']);
});

test('until Dividia has its own Kaimon, a region of the same type stands in', () => {
  const used = L.regionsOf('div').map((r) => { const s = L.standInFor(r.key); assert.equal(s.type, r.type); return s.key; });
  assert.equal(new Set(used).size, 10);
  assert.equal(L.standInFor(7).key, 'm7');
});
