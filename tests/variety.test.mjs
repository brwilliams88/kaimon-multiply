// Which wild Kaimon come in practice alone (js/core/game.js pickEncounter with visitors):
// nobody twice in a row, visitors from the other half of the fact family, a common one from
// anywhere now and then, and no place with only one or two. Times Two and two-device play keep the draw they had.
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { look, trainerAt, PLACES, TIERS } = await import('../tools/variety-sim.mjs');
const G = await import('../js/core/game.js');
const A = await import('../js/core/actions.js');
const { tableTier, levelRank, factsForTables } = await import('../js/core/facts.js');
const { numberOf } = await import('../js/core/lands.js');
const { luckWeight } = await import('../js/core/items.js');
const { arrivalLevel } = await import('../js/core/levels.js');
const { wildOpponent, wantsBattle } = await import('../js/core/wild.js');
const { SPECIES, byId } = await import('../js/data/creatures.js');
const ids = (t) => G.visitorsAt(t).map((s) => s.id).sort();
const seeded = (s) => { const f = () => { f.calls++; return (s = (s * 16807) % 2147483647) / 2147483647; }; f.calls = 0; return f; };
const withLuck = (r, fn) => { const real = Math.random; Math.random = r; try { return fn(); } finally { Math.random = real; } };

// The draw as it was before visitors, written out again here to compare with.
function before(profile, table) {
  const tier = levelRank(tableTier(profile, table) || 'learning'), weighted = [];
  for (const s of SPECIES.filter((x) => x.region === table && G.canCatch(profile, x))) {
    const w = s.rarity === 'rare' && s.stages === 1 ? 8 : s.stages === 1 ? 25 : s.stage === 1 ? 50 : s.stage === 2 && tier >= 2 ? 16 : s.stage === 3 && tier >= 3 ? 6 : 0;
    if (w) weighted.push([s, luckWeight(profile, s, w)]);
  }
  let r = Math.random() * weighted.reduce((t, [, w]) => t + w, 0);
  for (const [s, w] of weighted) { r -= w; if (r <= 0) return s; }
  return weighted[0][0];
}

test('without the option the draw is what it always was, with one roll each', () => {
  for (const lit of [0, 15]) for (const t of PLACES) for (const tier of TIERS) {
    const p = trainerAt(t, tier); p.lantern = lit;
    const a = seeded(77), b = seeded(77);
    const now = withLuck(a, () => Array.from({ length: 200 }, () => G.pickEncounter(p, t).id)), then = withLuck(b, () => Array.from({ length: 200 }, () => before(p, t).id));
    assert.deepEqual(now, then, `${t} ${tier}`);
    assert.equal(a.calls, 200);
  }
  const read = (f) => readFileSync(new URL('../js/' + f, import.meta.url), 'utf8');
  assert.match(read('core/coop.js'), /return pickEncounter\(prof, table\);/);
  for (const f of ['core/coop.js', 'core/catchGame.js', 'core/duoPlay.js', 'ui/coopCatch.js']) assert.doesNotMatch(read(f), /visitors/, f);
  assert.match(read('ui/play.js'), /guide \? undefined : \{ visitors: true, not: S\.last \}/);
});

test('every place, every tier: variety from the first visit, and nobody twice in a row', () => {
  for (const t of PLACES) for (const tier of TIERS) {
    const r = look(t, tier, { n: 8000 }), at = `${t} ${tier} ${JSON.stringify(r.who)}`;
    assert.equal(r.twice, 0, at);
    assert.ok(r.who.filter((x) => !x.wanderer).length >= ([2, 'd2'].includes(t) ? 3 : 4), at);
    assert.ok(r.top <= 0.41, at);
    assert.ok(r.few < 0.04, at);
    if (t !== 'd6') assert.ok(r.visitors > 0.17 && r.visitors < 0.3, at); // the ÷6s have one small Kaimon of their own
    // About 1 in 10 is a wanderer, and the locals are still most of what comes.
    assert.ok(r.wanderers > 0.075 && r.wanderers < 0.125, at);
    if (t !== 'd6') assert.ok(1 - r.wanderers - r.visitors > 0.6, at);
    // The bigger forms still wait for their medals.
    for (const x of r.who) { const s = byId(x.id); if (s.stage === 2) assert.notEqual(tier, 'learning', at); if (s.stage === 3) assert.equal(tier, 'silver', at); }
  }
});

test('visitors come both ways, small ones only, and never a near-twin or a shy one', () => {
  assert.deepEqual(ids('d6'), ['gemmo', 'glimmole', 'scarasix']); assert.deepEqual(ids(6), ['buzzlet']);
  assert.deepEqual(ids(2), ['halfin']); assert.deepEqual(ids('d2'), ['twinfin']); // no Puddlepup beside Harbor Puddlepup
  assert.deepEqual(ids(7), ['huedrop', 'sevenguin']); assert.deepEqual(ids('d7'), ['snoozle']); // nor two Flurrypups
  assert.deepEqual(ids('d1'), ['mossfawn', 'unibud']); // Slip-o-croc is shy
  for (const t of PLACES) for (const s of G.visitorsAt(t)) {
    assert.equal(s.stage, 1); assert.ok(!s.minBuddy); assert.ok(['common', 'uncommon'].includes(s.rarity)); assert.notEqual(s.region, t);
    assert.ok(!G.regionSpecies(t).some((x) => (x.variantOf || x.id) === (s.variantOf || s.id)), `${s.id} at ${t}`);
  }
  for (const t of ['legend', 'gift', 0, null]) assert.deepEqual(G.visitorsAt(t), []);
});

test('wanderers: common first forms from another number, in either land, never a near-twin', () => {
  for (const t of PLACES) {
    const here = [...G.regionSpecies(t), ...G.visitorsAt(t)], far = G.wanderersAt(t), n = String(t).replace('d', '');
    assert.ok(far.length > 15, `${t}`);
    assert.equal(new Set(far.map((s) => s.id)).size, far.length);
    for (const s of far) {
      const at = `${s.id} at ${t}`;
      assert.equal(s.rarity, 'common', at); assert.equal(s.stage, 1, at); assert.ok(!s.minBuddy, at);
      assert.ok(PLACES.includes(s.region), at); assert.notEqual(String(s.region).replace('d', ''), n, at);
      assert.ok(!here.some((x) => (x.variantOf || x.id) === (s.variantOf || s.id)), at);
    }
    assert.ok(far.some((s) => s.land === 'mul') && far.some((s) => s.land === 'div'));
  }
  const has = (t, id) => G.wanderersAt(t).some((s) => s.id === id);
  assert.ok(has(1, 'buzzlet') && has('d6', 'puddlepup'));
  assert.ok(!has('d2', 'puddlepup') && !has('d5', 'kindlekid') && !has(5, 'kindlekid')); // Volcano Kindlekid visits the 5s
  for (const id of ['kaimo', 'kaiko', 'kipbun', 'splitten']) assert.ok(!PLACES.some((t) => has(t, id)), id);
  for (const t of ['legend', 'gift', 0, null]) assert.deepEqual(G.wanderersAt(t), []);
});

test('a wanderer comes at a local level and never asks for a battle first', () => {
  const lv = (p, s, r) => arrivalLevel(p, s, () => r), top = 0.999;
  for (const t of PLACES) {
    const p = trainerAt(t, 'learning');
    for (const id of factsForTables(PLACES.filter((x) => x !== t))) p.facts[id] = { a: 20, c: 20, ms: 1000, days: Array.from({ length: 20 }, (_, i) => `d${i}`), fastDays: Array.from({ length: 20 }, (_, i) => `d${i}`), lastMiss: 0 };
    assert.equal(tableTier(p, t === 9 ? 8 : 9), 'star'); // strong everywhere but here
    const most = 1 + Math.floor(numberOf(t) / 2) + 3 + ({ learning: 0, bronze: 1, silver: 2, gold: 3, star: 4 })[tableTier(p, t) || 'learning'];
    for (const s of G.wanderersAt(t)) {
      const x = lv(p, G.asLocal(s, t), top);
      assert.ok(x >= 1 && x <= most, `${s.id} at ${t}: ${x} over ${most}`);
      assert.equal(wantsBattle(s, x, 1), false);
    }
  }
  const p = trainerAt(1, 'learning');
  assert.equal(lv(p, byId('kittnyx'), top), 8); assert.equal(lv(p, G.asLocal(byId('kittnyx'), 1), top), 4); assert.equal(lv(p, byId('mossfawn'), top), 4);
  // Locals, fact family and legends keep their own level.
  for (const [id, t] of [['mossfawn', 1], ['unibud', 'd1'], ['multiplix', 3], ['kaimo', 3]]) assert.equal(G.asLocal(byId(id), t), byId(id));
  const play = readFileSync(new URL('../js/ui/play.js', import.meta.url), 'utf8');
  assert.equal(play.split('arrivalLevel(p, asLocal(species, at))').length, 3);
});

test('the last one comes again only when nobody else can', () => {
  const p = trainerAt('d6', 'learning');
  withLuck(seeded(3), () => {
    for (let i = 0; i < 300; i++) assert.notEqual(G.pickEncounter(p, 'd6', { visitors: true, not: 'buzzlet' }).id, 'buzzlet');
    assert.equal(G.pickEncounter(p, 'd6', { not: 'buzzlet' }).id, 'buzzlet', 'alone without visitors');
  });
});

test('the Lucky Lantern still brings more of the less common ones', () => {
  const p = trainerAt('d5', 'learning'), share = () => withLuck(seeded(9), () => Array.from({ length: 4000 }, () => G.pickEncounter(p, 'd5', { visitors: true })).filter((s) => s.rarity !== 'common').length);
  const plain = share(); p.lantern = 15; assert.ok(share() > plain * 1.15);
});

test('catching a visitor is an ordinary catch, and it counts at home', () => {
  const keys = (p, id) => { p.family = true; p.outbox = []; A.caught(p, id, byId(id), { lv: arrivalLevel(p, byId(id)) }); return Object.keys(p.outbox.find((e) => e.k === 'catch').d).sort(); };
  const p = trainerAt('d6', 'learning');
  assert.deepEqual(keys(p, 'gemmo'), keys(trainerAt(6, 'learning'), 'gemmo'));
  assert.equal(p.dex.gemmo.caught, 1);
  assert.ok(G.regionSpecies(6).some((s) => p.dex[s.id]?.caught)); assert.ok(!G.regionSpecies('d6').some((s) => p.dex[s.id]?.caught));
  assert.deepEqual(wildOpponent(byId('gemmo'), 9, 'd6').tables, ['d6'], 'a battle keeps asking the cards of the place');
});
