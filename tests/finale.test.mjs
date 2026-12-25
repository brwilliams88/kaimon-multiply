// The finale at Papa's second gym (js/core/finale.js): how long it is, its two halves, the
// Final rep, and that nothing about saving, and nobody else's battle, changed.
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
globalThis.document ??= { addEventListener() {}, querySelector: () => null, visibilityState: 'visible', documentElement: { classList: { contains: () => false } } };
globalThis.window ??= globalThis; globalThis.addEventListener ??= () => {}; globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const { table } = await import('../tools/finale-sim.mjs'); // seeds Math.random and gives it a localStorage
const F = await import('../js/core/finale.js');
const B = await import('../js/core/battle.js');
const A = await import('../js/core/actions.js');
const M = await import('../js/core/music.js');
const X = await import('../js/core/facts.js');
const { newProfile } = await import('../js/core/store.js');
const { regionsOf, tablesFor } = await import('../js/core/lands.js');
const { typedSigns, withSigns } = await import('../js/ui/equation.js');
const read = (f) => readFileSync(new URL('../js/' + f, import.meta.url), 'utf8');

function trainer() {
  const p = newProfile('Ada', 0, 'p-fin'); p.starter = 'kaimo'; p.land = 'div';
  for (const land of ['mul', 'div']) for (const r of regionsOf(land)) p.battles.champs[r.table] = 1;
  for (const id of X.factsForTables([...tablesFor(p, 'mul'), ...tablesFor(p, 'div')])) p.facts[id] = { a: 4, c: 4, ms: 8000, days: ['2026-12-01', '2026-12-02'], fastDays: [], lastMiss: 0 };
  return p;
}

test('how long it is, over 1,000 battles a row', () => {
  for (const r of table(1000)) {
    const at = `${r.team} ${r.kid}: ${JSON.stringify(r)}`;
    if (r.kid === 'perfect') { assert.ok(r.least >= 8 && r.right >= 9 && r.right < 10, at); assert.ok(r.rightMost <= 11, at); assert.equal(r.won, 1, at); }
    // Luck has a tail: a kid can miss the Final rep four times. So a handful in a thousand, not none.
    if (r.kid === '80%') { assert.ok(r.cards >= 11.5 && r.cards <= 14, at); assert.ok(r.over16 <= 5, at); assert.ok(r.won > 0.99, at); }
    if (r.kid === 'slow 80%') { assert.ok(r.cards <= 14 && r.over16 <= 15, at); assert.ok(r.won > 0.99, at); }
    if (r.kid === '70%') assert.ok(r.cards <= 14 && r.won > 0.97, at);
    if (r.team === 'new' && r.kid === '50%') assert.ok(r.won > 0.6 && r.won < 0.95, 'it can be lost: ' + at);
  }
});

test('Halfzilla always lives to get its second wind, once, and then splits', () => {
  for (const dmg of [1, 9, 24, 60, 400]) for (const row of [0, 1, 4]) for (const total of [0, 3, 9]) for (const strike of [false, true]) {
    const opp = B.opponent(trainer(), 'dboss', null);
    let foe = 0, wind = 0, n = 0, reps = 0;
    while (foe < opp.team.length) {
      const T = opp.team[foe];
      if (F.isFinalRep(opp, foe)) { reps++; assert.ok(F.finaleHit(opp, foe, dmg, { wind: true }) >= T.hp, 'any right answer ends it'); }
      T.hp -= F.finaleHit(opp, foe, dmg, { wind: wind > 0, row, total, strike }); n++;
      if (F.secondWindNow(foe, T, wind)) { wind++; assert.equal(foe, 2); assert.equal(T.species.id, 'halfzilla'); }
      if (T.hp <= 0) foe++;
      assert.ok(n < 20);
    }
    assert.deepEqual([wind, reps], [1, 1], `${dmg} ${row} ${total}`);
  }
});

test('second half: whole fact families, each saved as its own fact', () => {
  const p = trainer(), deal = F.finaleCards(p), S = { recent: [], requeue: [], n: 0, fact: null }, real = new Set(X.factsForTables([...tablesFor(p, 'mul'), ...tablesFor(p, 'div')])), ops = new Set();
  let first = null;
  for (; S.n < 24; S.n++) {
    const c = deal(S), was = p.facts[c.id].a;
    assert.ok(real.has(c.id)); assert.equal(c.ask, null, 'a plain card'); ops.add(c.op);
    if (S.n % 2) assert.deepEqual([...c.family].sort(), first); else first = [...c.family].sort();
    A.answer(p, c.id, true, 2000, 'pad'); assert.equal(p.facts[c.id].a, was + 1);
    S.fact = c.id; S.recent.push(c.id); if (S.recent.length > 3) S.recent.shift(); X.onAnswer(S, c.id, true);
  }
  assert.deepEqual([...ops].sort(), ['div', 'mul']);
});

test('losing costs nothing, and Papa gives one real tip about the card missed most', () => {
  const p = trainer(), keep = () => JSON.stringify([p.balls, p.items, p.dex, p.battles.champs, p.xp, p.got]), was = keep();
  A.battle(p, 'dboss', B.PAPA2_KEY, false);
  assert.equal(keep(), was); assert.equal(B.papa2Won(p), false);
  assert.equal(F.lossLine(['42/6', '6x7', '42/6']), `${F.PAPA_TIP} ${X.trickFor('42/6')} Now go again!`);
  assert.match(F.lossLine(['6x7']), /Times 6: times 5/); assert.ok(F.lossLine([]).length > 20);
  A.battle(p, 'dboss', B.PAPA2_KEY, true); assert.equal(B.papa2Won(p), true); assert.equal(p.battles.champs.dpapa, 1, 'saved where it always was');
});

test('only this battle has a finale, and co-op never asks for it', () => {
  const p = trainer();
  for (const [k, t] of [['champ', 7], ['champ', 'd7'], ['grunt'], ['quiz'], ['boss'], ['rival', 3], ['rival', 9], ['isle'], ['nozomi']]) assert.equal(B.opponent(p, k, t).finale, undefined, k);
  assert.equal(B.opponent(p, 'dboss').finale, true);
  for (const f of ['core/coop.js', 'core/rushGame.js', 'core/catchGame.js', 'core/duoPlay.js', 'ui/coopRush.js', 'ui/duo.js']) assert.ok(!read(f).includes('finale'), f);
  assert.equal(M.setLift(true), undefined); assert.equal(M.musicStatus().lift, false, 'no boss2 playing, nothing lifted');
});

test('the words: short, kid-readable, and every ÷ can be drawn', () => {
  for (const l of [...F.WIND_LINES, F.PAPA_TIP]) { assert.ok(l.length <= 46, l); assert.doesNotMatch(l, /\u2014|\btires?\b/); }
  assert.deepEqual(typedSigns(withSigns(F.lossLine(['42/6']))), []);
  const ui = read('ui/battle.js');
  assert.match(ui, /secondWindNow\(S\.foe, foe, S\.wind\)/); assert.match(ui, /if \(isFinalRep\(opp, S\.foe\)\) return finalBlow/);
});
