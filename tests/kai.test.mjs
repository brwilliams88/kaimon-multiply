// Kai's two Kaimon of 2.0: Mossyshark at sea (js/core/mossy.js) and Glitcher in practice
// (js/core/glitcher.js). When they turn up, what is saved, how long their battles are, and
// that nobody else's game changes.
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.fetch = async () => { throw new Error('no network in tests'); };
globalThis.addEventListener ??= () => {};
globalThis.innerWidth ??= 390; globalThis.innerHeight ??= 844;
globalThis.window ??= globalThis;
globalThis.document ??= { addEventListener() {}, querySelector: () => null, documentElement: { classList: { contains: () => false } } };
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
globalThis.location = { hostname: 'brwilliams88.github.io', search: '', pathname: '/', href: 'https://brwilliams88.github.io/' }; // the real game
const M = await import('../js/core/mossy.js');
const G = await import('../js/core/glitcher.js');
const F = await import('../js/core/facts.js');
const A = await import('../js/core/actions.js');
const B = await import('../js/core/battle.js');
const Game = await import('../js/core/game.js');
const Gate = await import('../js/core/duoGate.js');
const { coopEncounter } = await import('../js/core/coop.js');
const { byId, SPECIES } = await import('../js/data/creatures.js');
const { newProfile } = await import('../js/core/store.js');
const { systemsSnap } = await import('../js/core/items.js');
const { applySnapshot } = await import('../js/core/sync.js');
const { xpFor } = await import('../js/core/levels.js');
const { eqHTML, typedSigns } = await import('../js/ui/equation.js');
const { lessonInline, triangleSVG } = await import('../js/ui/trickArt.js');
const { teaseHTML } = await import('../js/ui/mossy.js');

const DAY = 86400000, NOW = new Date(2026, 11, 24, 12).getTime();
const seeded = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
function trainer({ badges = 1, right = 0, lv = 0 } = {}) {
  const p = newProfile('Ada', 0, 'p-kai');
  p.starter = 'kaimo';
  for (let i = 1; i <= badges; i++) p.battles.champs[i] = 1;
  p.stats.correct = right;
  if (lv) p.mons = { kaimo: { 0: { a: xpFor(lv), e: 0, c: 1 } } };
  return p;
}

test('a paid fare is one empty claim, once a day each way', () => {
  const p = trainer(), before = JSON.stringify([p.balls, p.items, p.xp]);
  assert.deepEqual(M.payFare(p, 'div', NOW).d, { r: 'fare:2026-12-24:div', g: [] });
  assert.equal(M.payFare(p, 'div', NOW), null);
  M.payFare(p, 'mul', NOW); M.payFare(p, 'div', NOW + DAY);
  assert.equal(M.paidFares(p), 3);
  assert.equal(JSON.stringify([p.balls, p.items, p.xp]), before, 'it gives nothing');
  p.got['x:ch:1:2026-12-24'] = 1; p.got['fare:oops'] = 1;
  assert.equal(M.paidFares(p), 3);
});

test('two devices end up with the same fares in any order, and a snapshot keeps them', () => {
  const evs = ['fare:2026-12-20:div', 'fare:2026-12-21:mul', 'gl:2026-12-21', 'fare:2026-12-20:div'].map((r, i) => ({ id: 'e' + i, t: NOW + i, k: 'prize', d: { r, g: [] } }));
  const a = trainer(), b = trainer();
  evs.forEach((e) => A.apply(a, e)); [...evs].reverse().forEach((e) => A.apply(b, e));
  assert.deepEqual([M.paidFares(a), M.paidFares(b), G.lastMet(a), G.lastMet(b)], [2, 2, '2026-12-21', '2026-12-21']);
  const c = trainer(); applySnapshot(c, JSON.parse(JSON.stringify(systemsSnap(a))));
  assert.equal(M.paidFares(c), 2);
});

test('Mossyshark: seen far off, teased, up at ten paid fares, until it is caught', () => {
  const p = trainer(), pay = (n) => { for (let i = 0; i < n; i++) M.payFare(p, 'div', NOW + M.paidFares(p) * DAY); };
  assert.equal(M.farIsland(p, () => 0.99), false); assert.equal(M.farIsland(p, () => 0), true);
  assert.equal(M.mossyTease(p), null, 'nothing before it is seen'); assert.equal(teaseHTML(p), '');
  pay(3); assert.equal(M.farIsland(p, () => 0.99), true, 'surely seen by the third');
  A.seen(p, M.MOSSY); assert.equal(M.farIsland(p, () => 0.99), false);
  pay(4); assert.equal(M.mossyTease(p).n, 7); assert.match(teaseHTML(p), /following the ship\.\.\.<\/span><b>7 of 10/);
  pay(2); assert.equal(M.mossyNear(p), false);
  pay(1); assert.equal(M.mossyNear(p), true); assert.equal(M.farIsland(p, () => 0), false, 'it is right here');
  A.battle(p, 'wild', null, false, [], { n: M.MOSSY, lv: 35, c: 0 });
  assert.equal(M.mossyNear(p), true, 'a lost battle takes nothing away');
  A.caught(p, M.MOSSY, byId(M.MOSSY), { lv: 35, o: 'wild' });
  assert.deepEqual([M.mossyNear(p), M.mossyTease(p), M.farIsland(p, () => 0)], [false, null, false]);
  assert.ok(Game.JOINERS.includes(M.MOSSY)); assert.ok(!Game.JOINERS.includes(G.GLITCHER));
});

test('Mossyshark deals fact families from both lands, within the tables a grown-up left on', () => {
  const p = trainer(); for (const t of [2, 5, 6]) for (let i = 1; i <= 10; i++) A.answer(p, `${t}x${i}`, true, 2000, 'pad');
  const deal = M.familyDealer(p), S = { recent: [], requeue: [], n: 0, fact: null }, seen = [];
  for (; S.n < 30; S.n++) { const c = deal(S); S.fact = c.id; S.recent.push(c.id); if (S.recent.length > 3) S.recent.shift(); seen.push(c); F.onAnswer(S, c.id, S.n % 5 !== 0); }
  assert.ok(seen.some((c) => c.op === 'mul') && seen.some((c) => c.op === 'div'));
  for (let i = 0; i + 1 < seen.length; i += 2) assert.deepEqual([...seen[i].family].sort(), [...seen[i + 1].family].sort());
  p.settings.tables = [2];
  const d2 = M.familyDealer(p), T = { recent: [], requeue: [], n: 0, fact: null };
  for (; T.n < 20; T.n++) { const c = d2(T); T.fact = c.id; if (c.op === 'mul') assert.equal(c.a, 2, c.id); }
});

const chanceAt = (right) => G.glitcherChance(trainer({ right }), NOW);
test('Glitcher: never before a badge, once a day, tiny at first, and it grows until everybody meets him', () => {
  assert.equal(G.glitcherChance(trainer({ badges: 0, right: 9000 }), NOW), 0);
  let asked = 0; G.glitchesIn(trainer({ badges: 0, right: 9000 }), () => { asked++; return 0; }, NOW); assert.equal(asked, 0, 'no roll when he cannot come');
  assert.ok(chanceAt(30) < 1 / 1500 && chanceAt(30) < chanceAt(200) && chanceAt(200) < chanceAt(500));
  assert.equal(chanceAt(500), G.CHANCE.top); assert.equal(chanceAt(50000), G.CHANCE.top, 'never often, even for a trainer with years of answers');
  // Nobody misses out: how many right answers it takes, over many trainers.
  const curve = Array.from({ length: 600 }, (_, n) => chanceAt(n)), r = seeded(11);
  const took = Array.from({ length: 2000 }, () => { let n = 1; while (r() >= (curve[n] ?? G.CHANCE.top)) n++; return n; }).sort((a, b) => a - b);
  assert.ok(took[1000] > 200 && took[1000] < 400, 'half by ' + took[1000]); assert.ok(took[1980] < 1100, 'nearly all by ' + took[1980]);
  const p = trainer({ right: 800 });
  p.play['2026-12-20'] = { a: 50, c: 40 };
  G.metGlitcher(p, NOW);
  assert.deepEqual([G.glitcherChance(p, NOW), G.lastMet(p)], [0, '2026-12-24'], 'once a day');
  assert.equal(G.canFlicker(p), false); assert.equal(G.canFlicker(trainer()), true); assert.equal(G.canFlicker(trainer({ badges: 0 })), false);
  const t = trainer(); t.id = 'test-glitch-1'; assert.equal(G.glitcherChance(t, NOW), 0, 'the test trainer means nothing in the real game');
});

test('losing to Glitcher takes nothing off his chance; only catching him starts it again', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, `${a} ${b}`);
  const p = trainer({ right: 290 }), was = G.glitcherChance(p, NOW);
  G.metGlitcher(p, NOW); A.battle(p, 'wild', 7, false, [], { n: 'glitcher', lv: 37, c: 0 });
  assert.equal(G.glitcherChance(p, NOW), 0);
  near(G.glitcherChance(p, NOW + DAY), was);
  // How many more right answers until half of those who lost at 290, and at 500, see him again.
  const half = (from) => { let left = 1, n = 0; while (left > 0.5) left *= 1 - chanceAt(from + ++n); return n; };
  assert.ok(half(0) > 270 && half(0) < 300, 'new: ' + half(0)); assert.ok(half(290) > 105 && half(290) < 125, 'at 290: ' + half(290)); assert.ok(half(500) > 78 && half(500) < 88, 'at 500: ' + half(500));
  // Caught: it counts from that day on, at a quarter of the chance.
  p.dex.glitcher = { seen: 2, caught: 1, shiny: 0, first: NOW, last: NOW };
  p.play = { '2026-12-20': { a: 50, c: 40 }, '2026-12-24': { a: 9, c: 9 }, '2026-12-26': { a: 40, c: 30 } };
  assert.equal(G.rightSince(p, NOW + 2 * DAY), 30); near(G.glitcherChance(p, NOW + 2 * DAY), 7.5 / G.CHANCE.ramp);
  // A later meeting that was lost changes nothing.
  G.metGlitcher(p, NOW + 2 * DAY); near(G.glitcherChance(p, NOW + 3 * DAY), 7.5 / G.CHANCE.ramp);
  // A clock set a year ahead never hides him: neither a meeting nor a catch from a day to come.
  const q = trainer({ right: 800 }); G.metGlitcher(q, NOW + 365 * DAY); assert.equal(G.glitcherChance(q, NOW), G.CHANCE.top);
  q.dex.glitcher = { seen: 1, caught: 1, shiny: 0, first: NOW + 365 * DAY, last: NOW + 365 * DAY }; assert.equal(G.rightSince(q, NOW), 800);
  p.dex.glitcher.last = NOW + 365 * DAY; assert.equal(G.rightSince(p, NOW + 2 * DAY), 30, 'then the first catch counts');
});

test('what Mossyshark promises is true: the next fare, maybe tomorrow', () => {
  const { big } = M.mossyBattle(trainer());
  assert.match(M.MOSSY_AGAIN, /next ferry fare\. That may be tomorrow/);
  assert.ok(big.goneLine.includes(M.MOSSY_AGAIN) && big.leave.includes(M.MOSSY_AGAIN));
  const ui = readFileSync(new URL('../js/ui/mossy.js', import.meta.url), 'utf8');
  assert.match(ui, /data-later[^\n]*toast\(MOSSY_AGAIN/); assert.doesNotMatch(ui, /\$\{FARES\} trips/);
});


test('both battles take the promised number of right answers, whatever the Buddy', () => {
  for (const lv of [1, 5, 12, 26, 40, 60, 100]) {
    const p = trainer({ lv });
    for (const [make, lo, hi] of [[G.glitcherBattle, 8, 12], [M.mossyBattle, 7, 10]]) {
      const { big, species } = make(p), me = B.myTeam(p)[0];
      for (const power of [0.15, 0.5, 0.8, 1]) for (const run of [2, 99]) {
        let hp = big.hp, n = 0;
        while (hp > 1) { n++; hp -= big.soften(B.attack(me, power, ((n - 1) % run) + 1, { species }).dmg); }
        assert.ok(n >= lo && n <= hi, `${species.id} Lv ${lv} power ${power}: ${n}`);
      }
      assert.ok(big.soften(9999) <= big.hp / lo);
    }
  }
});

test('Unknown: a readable missing-number card in both lands, taught right', () => {
  const d = F.missCard('42/6'), m = F.missCard('6x7');
  assert.deepEqual([d.answer, d.total, d.ask, d.id], [6, 7, 'b', '42/6']);
  assert.deepEqual(m, F.cardFor('6x7', F.MISS));
  assert.match(eqHTML(d), /<span>42<\/span>.*answer-val.*<span>7<\/span>$/); assert.deepEqual(typedSigns(eqHTML(d)), []);
  assert.match(eqHTML(d, { done: true }), /<span class="ans">6<\/span>/);
  assert.equal(F.askWords(d), 'What do you divide 42 by to get 7?'); assert.equal(F.tellWords(d), '42 divided by 6 is 7');
  assert.match(lessonInline(d), /7 × \? = 42.*7 × 6 = 42/);
  assert.match(triangleSVG(d, { hide: true }), /Fact family: \?, 7 and 42/);
  for (const id of F.factsForTables(['d1', 'd4', 'd10'])) { const c = F.missCard(id); assert.equal(c.left / c.answer, c.total, id); }
  const { big } = G.glitcherBattle(trainer());
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((n) => big.unknown(n)), [false, false, true, false, false, true]);
  const p = trainer(); A.answer(p, '42/6', true, 2000, 'pad', null, { ask: F.MISS });
  assert.equal(p.facts['42/6'].c, 1); assert.equal(p.outbox.at(-1)?.d.q ?? F.MISS, F.MISS);
});

test('neither comes to a game with a friend, on one device or two', () => {
  const p = trainer({ right: 99999, badges: 10 }), two = ['glitcher', 'mossyshark'];
  const r = Math.random; Math.random = seeded(5);
  try {
    for (let i = 0; i < 4000; i++) for (const t of [1 + (i % 10), 'd' + (1 + (i % 10))]) {
      assert.ok(!two.includes(coopEncounter(p, t, { rare: i % 2 === 0 }).id));
      assert.ok(!two.includes(Game.pickEncounter(p, t).id));
    }
  } finally { Math.random = r; }
  for (const land of ['mul', 'div']) for (const id of two) assert.equal(Gate.realWild(land, id), false);
  for (const f of ['core/coop.js', 'core/catchGame.js', 'core/rushGame.js', 'core/duo.js', 'core/duoPlay.js', 'ui/coopCatch.js', 'ui/coopRush.js', 'ui/duo.js', 'core/game.js']) assert.ok(!/glitcher\.js|glitch\.js/.test(readFileSync(new URL('../js/' + f, import.meta.url), 'utf8')), f);
});

test('nobody else\'s battle is a big one, and nobody brings these two', () => {
  const p = trainer({ badges: 10 }); for (let i = 1; i <= 10; i++) p.battles.champs['d' + i] = 1;
  for (const [k, t] of [['champ', 7], ['champ', 'd7'], ['grunt', null], ['quiz', null], ['boss', null], ['dboss', null], ['rival', 3], ['isle', null], ['nozomi', null]]) {
    const o = B.opponent(p, k, t);
    assert.equal(o.big, undefined); assert.ok(!o.team.some((m) => ['glitcher', 'mossyshark', 'fry', 'crunchfry', 'rockodile'].includes(m.species.id)), k);
  }
  assert.equal(B.moveName(byId('glitcher')), 'Glitch Blast');
  assert.deepEqual(SPECIES.filter((s) => s.move).map((s) => s.id), ['glitcher', 'fry', 'crunchfry', 'rockodile']);
});
