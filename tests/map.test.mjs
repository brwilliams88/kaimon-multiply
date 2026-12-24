// Unit tests for the world map's layout and words (js/ui/map.js).
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
globalThis.addEventListener ||= () => {};
globalThis.document ||= { addEventListener() {}, visibilityState: 'visible' };

const M = await import('../js/ui/map.js');
const { newProfile } = await import('../js/core/store.js');
const { factsForRegion } = await import('../js/core/facts.js');

const rec = (d, f = d) => ({ a: d * 2, c: d * 2, ms: d * 4000, days: Array.from({ length: d }, (_, i) => `2026-10-${10 + i}`), fastDays: Array.from({ length: f }, (_, i) => `2026-10-${10 + i}`), lastMiss: 0 });
const fresh = () => newProfile('Mika', 0, 'p1');
const learn = (p, key, days, n = 10) => factsForRegion(key).slice(0, n).forEach((id) => { p.facts[id] = rec(days); });
const badges = (p, land) => { for (let i = 1; i <= 10; i++) p.battles.champs[land === 'div' ? 'd' + i : i] = 1; };

const ten = (c) => Array.from({ length: 10 }, (_, i) => c + (i + 1));

test('every region, Papa\'s Gym twice and the tower are on the map, in order', () => {
  for (const L of Object.values(M.LAYOUTS)) {
    assert.deepEqual(M.spotsOf(L, 'mul').map((s) => s.key), [...ten('m'), 'papa', 'tower']);
    assert.deepEqual(M.spotsOf(L, 'div').map((s) => s.key), [...ten('d'), 'papa2']);
  }
});

test('spots fit the window, are big enough to tap and never touch', () => {
  const narrowest = { phone: 320, wide: 560 };
  for (const L of Object.values(M.LAYOUTS)) {
    assert.ok(L.r * 2 * narrowest[L.id] / L.view >= 44, L.id);
    for (const land of ['mul', 'div']) {
      const pan = M.panFor(L, land), spots = M.spotsOf(L, land);
      for (const s of spots) {
        assert.ok(s.x - pan - L.r >= 0 && s.x - pan + L.r <= L.view, s.key);
        assert.ok(s.y - L.r > 56 && s.y + L.r + 28 <= L.H, s.key); // clear of the land buttons, room for a name
        for (const o of spots) if (o !== s) assert.ok(Math.hypot(o.x - s.x, o.y - s.y) > L.r * 2 + 20, `${s.key} ${o.key}`);
      }
      const bx = L.bridge[0] - pan; // the whole bridge shows from both lands
      assert.ok(bx - L.gap / 2 >= 0 && bx + L.gap / 2 <= L.view);
    }
  }
});

test('the pin follows Next up', () => {
  assert.equal(M.hereOf({ kind: 'region', table: 7 }), 'm7');
  assert.equal(M.hereOf({ kind: 'gym', table: 'd4' }), 'd4');
  assert.equal(M.hereOf({ kind: 'boss' }), 'papa');
  assert.equal(M.hereOf({ kind: 'tricky', facts: ['42/6'] }), 'd6');
  for (const kind of ['quiz', 'rest', 'master']) assert.equal(M.hereOf({ kind }), null);
});

test('a new trainer: gyms locked, with one short line on how to open them', () => {
  const p = fresh(), s = M.regionSheet(p, 'm7');
  assert.equal(s.gym, 'locked');
  assert.equal(s.gymBtn, null);
  assert.equal(s.practice, 'Practice the 7s');
  assert.equal(s.progress, '0 of 10 facts at Bronze');
  assert.equal(s.gymLine, 'To open it, get every 7s fact right on 2 different days.');
  assert.equal(M.regionSheet(p, 'd7').practice, 'Practice the ÷7s');
  assert.equal(M.regionSheet(p, 'd7').what, 'Dividing by 7');
  assert.ok(!M.placeState(p, 'papa').open && !M.placeState(p, 'tower').open);
});

test('Bronze opens the gym, a win shows the badge', () => {
  const p = fresh();
  learn(p, 'd2', 2);
  let s = M.regionSheet(p, 'd2');
  assert.deepEqual([s.gym, s.tier, s.gymBtn], ['ready', 'bronze', 'Battle!']);
  p.battles.champs.d2 = 1;
  s = M.regionSheet(p, 'd2');
  assert.deepEqual([s.gym, s.gymBtn, s.gymLine], ['won', 'Battle again', 'You won the Halfmoon Badge!']);
  assert.equal(M.regionState(p, 'm2').gym, 'locked'); // the other land's 2s are their own
  assert.match(M.spotLabel(p, 'd2', true), /Bronze medal\. Badge won\. Next up is here\./);
});

test('a surprise that needs Bronze locks a won gym again', () => {
  const p = fresh();
  p.battles.champs[3] = 1;
  assert.equal(M.regionState(p, 'm3').gym, 'won');
  p.rules = { gymNeeds: 'bronze' };
  assert.equal(M.regionSheet(p, 'm3').gymBtn, null);
});

test('a table a grown-up turned off has no buttons', () => {
  const p = fresh();
  p.settings.tables = [1, 2];
  const s = M.regionSheet(p, 'm9');
  assert.deepEqual([s.practice, s.gymBtn], [null, null]);
  assert.match(s.gymLine, /turned off/);
  assert.deepEqual(M.landCount(p, 'mul'), { won: 0, total: 2 });
});

test('each Papa\'s Gym opens on its own land\'s badges', () => {
  const p = fresh();
  assert.equal(M.placeState(p, 'papa2').btn, null);
  assert.match(M.placeState(p, 'papa2').line, /win every badge in Dividia/);
  badges(p, 'div');
  assert.equal(M.placeState(p, 'papa').open, false);
  assert.equal(M.placeState(p, 'papa2').btn, 'Battle Boss Papa');
  badges(p, 'mul');
  assert.equal(M.placeState(p, 'papa').btn, 'Battle Boss Papa');
});

test('the bridge always plays a multiply table the trainer knows, in either land', () => {
  const p = fresh();
  assert.equal(M.bridgeTable(p), 1);
  learn(p, 'm5', 1, 6);
  assert.equal(M.bridgeTable(p), 5);
  learn(p, 'm2', 3); learn(p, 'm10', 3);
  p.land = 'div';
  const day = '2026-12-23', now = Date.parse(day + 'T12:00:00'), seen = new Set();
  for (let n = 0; n < 4; n++) { p.play[day] = { n }; seen.add(M.bridgeTable(p, now)); }
  assert.deepEqual([...seen].sort((a, b) => a - b), [2, 10]);
  p.settings.tables = [3];
  assert.equal(M.bridgeTable(p), 3);
});

test('pictures: a region with no art is null (drawn instead), everything else has a file', () => {
  assert.equal(M.mapPic('spot', 'm7'), 'assets/scenes/thumb/7.webp');
  for (const k of ['papa', 'papa2', 'tower']) assert.match(M.mapPic('spot', k), /^assets\/scenes\/.*\.webp$/);
  assert.equal(M.mapPic('land', 'no-such-piece'), null);
});

test('the map draws every spot as a labelled button, with no broken numbers or long dashes', () => {
  const p = fresh();
  learn(p, 'm1', 2); p.land = 'div';
  for (const L of Object.values(M.LAYOUTS)) {
    const html = M.mapHTML(p, L) + M.tabsHTML(p);
    assert.equal((html.match(/data-spot="/g) || []).length, 23);
    assert.equal((html.match(/<button/g) || []).length, (html.match(/<button[^>]*aria-label="[^"]+"/g) || []).length);
    assert.doesNotMatch(html, /NaN|undefined|null|\u2014/);
    assert.match(html, /data-land-spots="mul"[^>]* inert/);
  }
});
