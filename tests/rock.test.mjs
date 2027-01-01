// Rock-o-dile, by Maxwell (js/core/rock.js): the quarry, four plates of four, Lv 50 down to
// 34, Slip-o-croc growing into it, and Slip-o-croc itself as rare as it always was.
import test from 'node:test';
import assert from 'node:assert/strict';
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.fetch = async () => { throw new Error('no network in tests'); };
globalThis.addEventListener ??= () => {}; globalThis.innerWidth ??= 390; globalThis.innerHeight ??= 844; globalThis.window ??= globalThis;
globalThis.document ??= { addEventListener() {}, querySelector: () => null, documentElement: { classList: { contains: () => false } } };
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const K = await import('../js/core/rock.js');
const { byId, SPECIES } = await import('../js/data/creatures.js');
const { newProfile, today } = await import('../js/core/store.js');
const { parseFactId } = await import('../js/core/facts.js');
const A = await import('../js/core/actions.js');
const { roster, xpFor, arrivalLevel, hpForLevel } = await import('../js/core/levels.js');
const G = await import('../js/core/game.js');
const { legendVisit } = await import('../js/core/legends.js');
const { HIT_BACK } = await import('../js/core/battle.js');
const { wildHitBack } = await import('../js/core/wild.js');

const trainer = (badge = true) => { const p = newProfile('Maxwell'); p.starter = 'kaimo'; p.stats.answers = 500; p.settings.tables = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]; if (badge) p.battles.champs.d4 = 1; return p; };

test('it needs the Square Badge and the fourth ÷4 card, once a day, until it is caught there', () => {
  const now = Date.now(), yes = () => 0, no = () => 0.99;
  assert.equal(K.rockComes(trainer(false), 9, yes), false);
  const p = trainer();
  assert.equal(K.rockComes(p, 3, () => assert.fail('no roll')), false);
  assert.equal(K.rockComes(p, 4, yes), true); assert.equal(K.rockComes(p, 4, no), false);
  p.family = true;
  K.metRock(p, now);
  assert.deepEqual(p.outbox.map((e) => [e.k, e.d]), [['prize', { r: `rk:${today(now)}`, g: [] }]], 'an empty claim, and the key never changes');
  assert.equal(K.rockComes(p, 9, yes, now), false);
  assert.equal(K.rockComes(p, 9, yes, now + 86400000), true, 'back another day');
  A.caught(p, K.ROCK, byId(K.ROCK), { lv: 34, o: 'wild' });
  assert.equal(K.rockComes(p, 9, yes, now + 86400000), false, 'the quarry has one');
});

test('sixteen right answers: a plate every four, 50, 46, 42, 38, 34', () => {
  const { big, lv } = K.rockBattle(trainer());
  let hp = big.hp; const seen = [lv], parts = [];
  for (let n = 1; n <= 16; n++) {
    hp = Math.max(1, hp - big.soften(1 + n * 30)); // whatever the hit was
    assert.equal(big.plates.broken(hp), Math.floor(n / 4), String(n));
    parts.push(big.plates.parts(hp).join(''));
    if (n % 4 === 0) seen.push(big.plates.levels[big.plates.broken(hp)]);
    assert.equal(hp <= 1, n === 16);
  }
  assert.deepEqual(seen, [50, 46, 42, 38, 34]);
  assert.deepEqual([parts[0], parts[3], parts[9], parts[15]], ['3444', '0444', '0024', '0000']);
  assert.doesNotMatch(JSON.stringify(big), /\u2014|undefined/);
});

test('every card is from the 4s, in both lands, with no easy 1s', () => {
  const p = trainer(), deal = K.foursDealer(p), S = { n: 0, recent: [], requeue: [] }, ids = new Set();
  for (; S.n < 300; S.n++) { const c = deal(S); ids.add(c.id); S.recent = [...S.recent, c.id].slice(-3); const f = parseFactId(c.id).family.slice(0, 2); assert.ok(f.includes(4) && !f.includes(1), c.id); }
  assert.ok([...ids].some((x) => x.includes('/')) && [...ids].some((x) => x.includes('x')));
});

test('it is a real fight for a Lv 20 Buddy, and 4 in 5 right usually wins it at Lv 30', () => {
  const { big } = K.rockBattle(trainer());
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const [lv, acc, least] of [[20, 0.75, 0.4], [30, 0.8, 0.75], [40, 0.9, 0.95]]) {
    let wins = 0;
    for (let i = 0; i < 4000; i++) {
      const max = hpForLevel(lv); let me = max, hp = big.hp, done = 0;
      while (me > 0 && hp > 1) {
        if (r() < acc) { hp = Math.max(1, hp - big.soften()); const n = big.plates.broken(hp); if (n > done) { done = n; if (n < 4) me = Math.min(max, me + big.plates.breath); } } else me -= wildHitBack(HIT_BACK, big.plates.levels[done], lv);
      }
      if (me > 0) wins++;
    }
    assert.ok(wins / 4000 >= least, `Lv ${lv}, ${acc}: ${wins / 4000}`);
  }
});

test('#113, a Legendary, and Slip-o-croc grows into it at Lv 34', () => {
  const s = byId(K.ROCK), slip = byId('slipocroc');
  assert.deepEqual([s.num, s.name, s.types, s.rarity, s.drawnBy, s.stage, s.stages], [113, 'Rock-o-dile', ['stone'], 'legendary', 'Maxwell', 2, 2]);
  assert.deepEqual([slip.num, slip.rarity, slip.evolveAt], [59, 'rare', 34]);
  const p = trainer();
  assert.equal(arrivalLevel(p, s), 34);
  A.caught(p, 'slipocroc', slip, { lv: 30 });
  A.makeBuddy(p, 'slipocroc');
  A.emit(p, 'prize', { r: 't', g: [['x', 'xp', xpFor(34) - xpFor(30)]], b: 'slipocroc' });
  assert.deepEqual(A.evolveReady(p).map((x) => x.to), [K.ROCK]);
  assert.equal(roster(p).byId[K.ROCK].level, 34);
  assert.equal(K.rockComes(p, 9, () => 0), true, 'one that evolved is not the quarry’s');
  A.caught(p, K.ROCK, s, { lv: 34, o: 'wild' });
  assert.equal(G.dexState(p, K.ROCK), 'caught');
  assert.ok(G.JOINERS.includes(K.ROCK));
});

test('Slip-o-croc is as rare in the wild as before, and nobody meets Rock-o-dile anywhere else', () => {
  const p = trainer(); p.mons = { kaimo: { 0: { a: xpFor(40), e: 0, c: 1 } } };
  let n = 0;
  for (let i = 0; i < 6000; i++) { const id = G.pickEncounter(p, 1).id; if (id === 'slipocroc') n++; }
  const pool = [['mossfawn', 50], ['unibud', 25], ['slipocroc', 8]], share = 8 / pool.reduce((t, [, w]) => t + w, 0);
  assert.ok(Math.abs(n / 6000 - share) < 0.025, String(n / 6000));
  for (let i = 0; i < 800; i++) {
    for (const land of ['mul', 'div']) assert.notEqual(legendVisit(p, { land })?.id, K.ROCK);
    for (const t of [4, 'd4', 1]) assert.notEqual(G.pickEncounter(p, t, { visitors: true }).id, K.ROCK);
  }
  assert.equal(SPECIES.length, 113);
});

test('both of Maxwell’s crocodile drawings are wide, and say so', async () => {
  const { readFileSync } = await import('node:fs');
  for (const s of SPECIES.filter((x) => x.sketchWide)) {
    const b = readFileSync(new URL(`../assets/sketches/${s.sketch}.webp`, import.meta.url));
    assert.equal(b.toString('latin1', 12, 16), 'VP8 ', s.id);
    assert.ok(b.readUInt16LE(26) > b.readUInt16LE(28), s.id);
  }
  assert.deepEqual(SPECIES.filter((x) => x.sketchWide).map((x) => x.id), ['slipocroc', 'rockodile']);
});
