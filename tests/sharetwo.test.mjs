// Share Two: Times Two in Dividia (js/core/coop.js, js/ui/shareTwo.js).
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
globalThis.addEventListener ??= () => {};
globalThis.innerWidth ??= 390; globalThis.innerHeight ??= 844;
globalThis.window ??= globalThis;
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
globalThis.document ??= { addEventListener() {}, removeEventListener() {}, querySelector: () => null, body: { dataset: {} }, documentElement: { classList: { add() {}, remove() {}, contains: () => false } } };
const C = await import('../js/core/coop.js');
const { newProfile } = await import('../js/core/store.js');
const { factsForTables, cardFor } = await import('../js/core/facts.js');
const { typedSigns } = await import('../js/ui/equation.js');
const { coopTileHTML } = await import('../js/ui/coop.js');
const { prizeHTML, shareHello, coopLogo } = await import('../js/ui/shareTwo.js');

const half = new Set(factsForTables(['d2']));

test('the prize is always an even split and a real ÷2 fact', () => {
  for (let n = 0; n <= 60; n++) for (let r = 0; r <= n; r++) {
    const z = C.sharePrize(r, n);
    assert.ok(half.has(z.fact), z.fact);
    assert.equal(z.each * 2, z.berries);
    assert.equal(cardFor(z.fact).answer, z.each);
    assert.ok(z.each >= 2 && z.each <= 10);
  }
  assert.equal(C.sharePrize(24, 24).berries, 20);
  assert.ok(C.sharePrize(20, 24).berries > C.sharePrize(10, 24).berries, 'more right, more berries');
});

test('the results show it with a drawn sign in Dividia, and nothing in Multara', () => {
  const A = { n: 'Mika', look: null, right: 7, answered: 12 }, B = { n: 'Leo', look: null, right: 7, answered: 12 };
  const html = prizeHTML(A, B, 'div');
  assert.match(html, /12 berries, 2 trainers\. <b>6 each\.<\/b>/);
  assert.equal(html.match(/<i style/g).length, 12);
  assert.deepEqual(typedSigns(html), []);
  assert.doesNotMatch(html, /<button/);
  assert.equal(prizeHTML(A, B, 'mul'), '');
  assert.equal(prizeHTML({ ...A, right: 0 }, { ...B, right: 0 }, 'div'), '', 'nothing right, no prize');
});

test('the name goes with the land, and Multara keeps Times Two', () => {
  const p = newProfile('Ada', 0, 'p-two'); p.starter = 'kaimo'; p.stats.answers = 9;
  assert.match(coopTileHTML(p), /<strong>Times Two<\/strong>/);
  assert.match(coopLogo('mul'), /<img class="tt-logo" src="assets\/ui\/times-two\.webp" alt="Times Two"/);
  assert.equal(shareHello('mul'), '');
  p.land = 'div';
  assert.match(coopTileHTML(p), /<strong>Share Two<\/strong>/);
  assert.match(coopLogo('div'), /op-div/);
  assert.deepEqual(typedSigns(coopLogo('div')), []);
});

test('Teacher K says what Share Two is once per device, and never on a trainer', () => {
  const p = newProfile('Ada', 0, 'p-two'), was = JSON.stringify(p);
  assert.match(shareHello('div'), /This is Share Two!/);
  assert.equal(shareHello('div'), '');
  assert.equal(JSON.stringify(p), was);
});

test('Catch Party in Dividia deals division cards from Dividia regions to both players', () => {
  const p = newProfile('Ada', 0, 'p-two'); p.starter = 'kaimo'; p.land = 'div';
  const pal = C.savePal(p, { name: 'Leo' });
  for (const who of [{ k: 'host' }, { k: 'pal', id: pal.id }]) {
    const pl = C.playerFor(p, who, 'l'), pool = C.poolFor(pl, 0, 'div');
    assert.ok(pool.length >= 40 && pool.every((id) => id.includes('/')));
    for (const id of pool) assert.equal(C.coopEncounter(pl.prof, cardFor(id).table).land, 'div');
  }
  const src = readFileSync(new URL('../js/ui/coopCatch.js', import.meta.url), 'utf8');
  assert.match(src, /T\.pack = land === 'div'/, 'packs only in Dividia');
});
