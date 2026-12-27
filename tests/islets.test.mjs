// The little islands of the world view (js/core/islets.js) and shiny Buddies
// (js/core/looks.js): when an island wakes, prizes given once, and the same on every device.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.fetch = async () => { throw new Error('no network in tests'); };
globalThis.addEventListener ??= () => {};
globalThis.innerWidth ??= 390; globalThis.innerHeight ??= 844;
globalThis.window ??= globalThis;
globalThis.document ??= { addEventListener() {}, querySelector: () => null, documentElement: { classList: { contains: () => false } } };
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const I = await import('../js/core/islets.js');
const K = await import('../js/core/looks.js');
const { byId, SPECIES } = await import('../js/data/creatures.js');
const { newProfile, today, setSetting } = await import('../js/core/store.js');
const { sceneSrc, fxSrc } = await import('../js/core/assets.js');
const { applySystems, mergeSystems, systemsSnap } = await import('../js/core/items.js');
const M = await import('../js/ui/map.js');

const at = (d, h = 12) => new Date(2027, 0, d, h).getTime(); // January 2027, this device's time
const RealDate = Date;
function clock(t, fn) {
  globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [t])); } static now() { return t; } };
  try { return fn(); } finally { globalThis.Date = RealDate; }
}
const trainer = (id = 'kai', answers = 500) => { const p = newProfile('Kai'); p.id = id; p.stats.answers = answers; return p; };
const visit = (p, id, t) => clock(t, () => I.finishVisit(p, id, t));

test('the islands sleep until a trainer has answered 60 cards', () => {
  const news = trainer('n', I.FROM_ANSWERS - 1), old = trainer('n', I.FROM_ANSWERS);
  let woke = 0;
  for (let d = 1; d <= 28; d++) for (let h = 0; h < 24; h++) { assert.equal(I.awake(news, at(d, h)), null); if (I.awake(old, at(d, h))) woke++; }
  assert.ok(woke > 0);
});

test('at most one visit a day, and the lighthouse once a week', () => {
  for (const id of ['kai', 'nozomi', 'p1', 'p2']) {
    const p = trainer(id), light = {}, kinds = new Set();
    for (let d = 1; d <= 31; d++) {
      let today1 = 0;
      for (let h = 7; h < 21; h++) {
        const up = I.awake(p, at(d, h));
        if (!up) continue;
        if (I.fryUp(p, at(d, h))) { assert.equal(up, 'bar'); p.got[I.fryKey(today(at(d, h)))] = at(d, h); continue; } // Fry comes on top of the day's visit (fry.test.mjs)
        assert.ok(visit(p, up, at(d, h)), `${id} ${d} ${up}`);
        today1++; kinds.add(up);
        if (up === 'light') { const w = I.mondayOfDay(today(at(d, h))); light[w] = (light[w] || 0) + 1; }
      }
      assert.ok(today1 <= 1, `${id} day ${d}`);
    }
    assert.deepEqual([...kinds].sort(), ['bar', 'light', 'palm']);
    for (const n of Object.values(light)) assert.equal(n, 1);
  }
});

test('an island that was not visited waits: the lighthouse stays dark until the week ends', () => {
  const p = trainer(), mon = 4, dark = I.darkDay(p, '2027-01-04');
  for (let i = 0; i < 7; i++) assert.equal(I.awake(p, at(mon + i)) === 'light', i >= dark);
});

test('low tide is five hours in the daytime', () => {
  const p = trainer();
  for (let d = 1; d <= 31; d++) {
    const hours = Array.from({ length: 24 }, (_, h) => h).filter((h) => I.tideLow(p, at(d, h)));
    assert.equal(hours.length, 5); assert.ok(hours[0] >= 8 && hours[4] < 20);
  }
});

test('the claims keep their keys, and give once on any device', () => {
  assert.equal(I.claimKey('light', '2027-01-08'), 'sea:light:2027-01-04');
  assert.equal(I.claimKey('light', '2027-01-10'), 'sea:light:2027-01-04'); // Sunday
  assert.equal(I.claimKey('palm', '2027-01-08'), 'sea:palm:2027-01-08');
  assert.equal(I.claimKey('bar', '2027-01-08'), 'sea:bar:2027-01-08');
  const a = trainer(), b = trainer(), t = at(8);
  a.family = true; // in Family Save, so what happens is kept to be sent
  assert.deepEqual(visit(a, 'light', t), [['i', 'lantern', 1]]);
  assert.equal(visit(a, 'light', t), null);
  assert.equal(I.awake(a, t), null);
  // The other device hears about it: nothing more to win there today.
  assert.equal(a.outbox.length, 1);
  for (const e of a.outbox) assert.equal(applySystems(b, JSON.parse(JSON.stringify(e))), true);
  assert.equal(I.awake(b, t), null);
  assert.equal(visit(b, 'light', t), null);
  assert.equal(b.items.lantern, a.items.lantern);
  const c = trainer(); mergeSystems(c, systemsSnap(a)); assert.equal(I.awake(c, t), null); // a snapshot says the same
});

test('every device of a family sees the same island, chest and napper', () => {
  const a = trainer('same'), b = trainer('same');
  for (let d = 1; d <= 31; d++) {
    const day = today(at(d));
    assert.equal(I.awake(a, at(d)), I.awake(b, at(d)));
    assert.deepEqual(I.chest(a, day), I.chest(b, day));
    assert.equal(I.napper(a, day).id, I.napper(b, day).id);
  }
});

test('the napper is a first form from a real place, and a new one while there are any', () => {
  const p = trainer();
  for (const s of SPECIES.slice(0, 60)) p.dex[s.id] = { seen: 1, caught: 1, shiny: 0 };
  for (let d = 1; d <= 31; d++) {
    const s = I.napper(p, today(at(d)));
    assert.equal(s.stage, 1, s.id);
    assert.ok(!['legendary', 'mythic'].includes(s.rarity), s.id);
    assert.ok(!p.dex[s.id]?.caught, s.id);
  }
});

test('the cards of a visit are real facts of this trainer', () => {
  const p = trainer(), pool = I.visitPool(p), S = { n: 0, recent: [], requeue: [] };
  assert.ok(pool.length > 40);
  for (let i = 0; i < 30; i++) assert.ok(I.visitNext(p, pool, S));
});

test('all the pictures are there, and the map has every spot once, asleep unless it is up', () => {
  for (const x of Object.values(I.ISLETS)) assert.ok(existsSync(sceneSrc(x.scene)), x.scene);
  for (const n of ['chest', 'chest-open']) assert.ok(existsSync(fxSrc(n)), n);
  for (const L of Object.values(M.LAYOUTS)) {
    const html = M.seaSpotsHTML(L, { up: 'palm', tide: false });
    for (const id of Object.keys(I.ISLETS)) assert.equal(html.split(`data-seaspot="${id}"`).length - 1, 1, `${L.id} ${id}`);
    for (const id of Object.keys(I.PLAYFUL)) assert.equal(html.split(`data-playful="${id}"`).length - 1, 1, `${L.id} ${id}`);
    assert.equal(html.split('Something sparkles there!').length - 1, 1);
  }
});

test('the words out at sea are short, plain and have no long dashes', () => {
  const words = [...Object.values(I.ISLETS).flatMap((x) => x.asleep), ...Object.values(I.PLAYFUL).flatMap((x) => x.says)];
  for (const w of words) { assert.ok(w.length <= 60, w); assert.doesNotMatch(w, /[\u2013\u2014]/); }
  assert.doesNotMatch(readFileSync('js/ui/islet.js', 'utf8'), /\u2014/);
});

// ---------- shiny Buddies ----------
test('only a trainer who caught a shiny can pick it, and it starts out normal', () => {
  const p = trainer(), s = byId('puddlepup');
  p.dex.puddlepup = { seen: 1, caught: 3, shiny: 0 };
  assert.equal(K.setShiny(p, s, true), false); assert.equal(K.shinyOn(p, s), false);
  p.dex.puddlepup.shiny = 1;
  assert.equal(K.shinyOn(p, s), false);
  K.setShiny(p, s, true); assert.equal(K.shinyOn(p, s), true);
  assert.match(K.mineArt(p, s), /shiny/);
  K.setShiny(p, s, false); assert.equal(K.shinyOn(p, s), false);
  p.settings.shinyOn = 'nope'; assert.equal(K.shinyOn(p, s), false); // a broken value is just no pick
});

test('a shiny that evolves stays shiny, and earlier forms do not become shiny', () => {
  const p = trainer(), one = byId('puddlepup'), two = SPECIES.find((x) => x.line === one.line && x.stage === 2);
  p.dex.puddlepup = { seen: 1, caught: 1, shiny: 1 }; p.dex[two.id] = { seen: 1, caught: 1, shiny: 0 };
  K.setShiny(p, one, true);
  assert.equal(K.shinyOn(p, two), true);
  K.setShiny(p, two, false); assert.equal(K.shinyOn(p, two), false); assert.equal(K.shinyOn(p, one), true);
  const q = trainer(); q.dex[two.id] = { seen: 1, caught: 1, shiny: 1 };
  assert.equal(K.hasShiny(q, one), false);
});

test('the pick is a setting this version knows, so the newest one wins on every device', () => {
  assert.match(readFileSync('js/core/sync.js', 'utf8'), /MY_SETTINGS = new Set\(\[[^\]]*'shinyOn'/);
  const p = trainer(); p.dex.puddlepup = { seen: 1, caught: 1, shiny: 1 };
  K.setShiny(p, byId('puddlepup'), true);
  assert.ok(p.setAt.shinyOn > 0);
  assert.deepEqual(p.settings.shinyOn, { puddlepup: 1 });
});
