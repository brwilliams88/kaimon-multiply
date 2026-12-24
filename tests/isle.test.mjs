// The Isle of X (js/core/isle.js): unlocking, one chamber a day, x cards from practiced
// facts, the battle with XYbuddy, and progress that is the same on every device.
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.fetch = async () => { throw new Error('no network in tests'); };
globalThis.addEventListener ??= () => {};
globalThis.innerWidth ??= 390; globalThis.innerHeight ??= 844;
globalThis.window ??= globalThis;
globalThis.document ??= { addEventListener() {}, querySelector: () => null, documentElement: { classList: { contains: () => false } } };
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const I = await import('../js/core/isle.js');
const F = await import('../js/core/facts.js');
const A = await import('../js/core/actions.js');
const { newProfile } = await import('../js/core/store.js');
const { applySnapshot } = await import('../js/core/sync.js');
const { applySystems, systemsSnap } = await import('../js/core/items.js');
const { catchUp, OLD_KINDS } = await import('../js/core/catchup.js');
const { opponent, rewardFor } = await import('../js/core/battle.js');
const { pickEncounter } = await import('../js/core/game.js');
const L = await import('../js/core/legends.js');
const { SPECIES, byId } = await import('../js/data/creatures.js');
const { trainerSrc, trainerFace } = await import('../js/core/assets.js');
const { eqHTML, eqFit, typedX, typedSigns, X_SIGN } = await import('../js/ui/equation.js');
const { xText } = await import('../js/ui/dom.js');
const { lessonHTML, lessonInline } = await import('../js/ui/trickArt.js');

const copy = (x) => JSON.parse(JSON.stringify(x));
const at = (d, h = 12, m = 0) => new Date(2026, 11, d, h, m).getTime(); // December, this device's time
// Run fn with the clock at t: events get that time too.
const RealDate = Date;
function clock(t, fn) {
  globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [t])); } static now() { return t; } };
  try { return fn(); } finally { globalThis.Date = RealDate; }
}
const known = (n = 5) => { const days = Array.from({ length: n }, (_, i) => `2026-11-0${i + 1}`); return { a: n, c: n, ms: n * 2000, days, fastDays: days, lastMiss: 0 }; };
function champ({ facts = true } = {}) {
  const p = newProfile('Ada', 0, 'p-isle');
  p.starter = 'kaimo'; p.createdAt = 1;
  p.battles.boss = 1; p.battles.champs.dpapa = 1;
  if (facts) for (const land of ['mul', 'div']) for (const id of F.factsForLand(land)) p.facts[id] = known();
  return p;
}
const clearTo = (p, n) => { for (let i = 1; i <= n; i++) clock(at(i), () => I.clearChamber(p, i)); };
const shape = (p, now) => { const { days, cleared, next, ready, pending, daily, ran } = I.caveState(p, now); return { days, cleared, next, ready, pending, daily, ran }; };

test('the island opens when Boss Papa is beaten in both lands, and its story is told once', () => {
  const p = newProfile('Ada');
  assert.equal(I.isleOpen(p), false);
  p.battles.boss = 1; assert.equal(I.isleOpen(p), false);
  p.battles.boss = 0; p.battles.champs.dpapa = 1; assert.equal(I.isleOpen(p), false);
  assert.equal(L.storyNext(p, 'mul'), null);
  p.battles.boss = 1; assert.equal(I.isleOpen(p), true);
  assert.equal(L.storyNext(p, 'mul'), 'map');
  p.tips = { 'div-story': 1, 'div-bird': 1 }; assert.equal(L.storyNext(p, 'div'), 'map');
  A.tipDone(p, 'isle-map');
  assert.equal(L.storyNext(p, 'mul'), null);
  assert.equal(I.isleOpen(null), false);
});

test('once the island is found it stays open, even when a grown-up takes the badges back', () => {
  const R = at(3), sup = { id: 's1', k: 'sup', t: R, d: { id: 's1', take: { badges: true }, scene: [], rules: null } };
  const early = champ(); A.apply(early, sup);
  assert.equal(early.battles.boss, 0);
  assert.equal(I.isleOpen(early), false, 'never found: the two gyms open it as always');
  const p = champ(); clock(at(1), () => { A.tipDone(p, 'isle-map'); I.clearChamber(p, 1); });
  A.apply(p, sup);
  assert.deepEqual([p.battles.boss, p.battles.champs.dpapa], [0, undefined]);
  assert.equal(I.isleOpen(p), true);
  assert.equal(I.caveState(p, at(4)).ready, 2);
  assert.equal(clock(at(4), () => I.clearChamber(p, 2)), true, 'the cave goes on');
  const door = champ(); clock(at(1), () => I.clearChamber(door, 1)); door.battles.boss = 0;
  assert.equal(I.isleOpen(door), true, 'an open door is enough');
});

test('one chamber a day, in order, by the trainer’s own midnight', () => {
  const p = champ();
  assert.deepEqual([I.caveState(p, at(1)).ready, I.caveState(p, at(1)).cleared], [1, 0]);
  assert.equal(clock(at(1), () => I.clearChamber(p, 2)), false, 'no skipping ahead');
  assert.equal(clock(at(1, 23, 58), () => I.clearChamber(p, 1)), true);
  assert.equal(I.caveState(p, at(1, 23, 59)).resting, true);
  assert.equal(clock(at(1, 23, 59), () => I.clearChamber(p, 2)), false);
  assert.equal(I.caveState(p, at(2, 0, 1)).ready, 2, 'two minutes later it is tomorrow');
  assert.equal(clock(at(2, 0, 1), () => I.clearChamber(p, 2)), true);
  assert.equal(I.caveState(p, at(2, 23)).ready, null);
  assert.equal(I.caveState(p, at(9)).ready, 3, 'days off cost nothing');
  assert.deepEqual(I.chamberDays(p), { 1: '2026-12-01', 2: '2026-12-02' });
  assert.equal(clock(at(9), () => I.clearChamber(p, 1)), true, 'already open');
  assert.equal(Object.keys(p.got).length, 2, 'and nothing more was written');
  assert.deepEqual(I.isleWeek(p, ['2026-12-02', '2026-12-03']), { doors: 1, runs: 0 });
});

test('devices that clear chambers offline end up the same, in any order, with nothing lost', () => {
  const evs = [];
  const on = (list) => { const p = champ(); p.family = true; p.outbox = []; for (const [n, t] of list) clock(t, () => I.clearChamber(p, n)); evs.push(...p.outbox); };
  on([[1, at(1, 9)], [2, at(2, 9)]]);
  on([[1, at(1, 18)], [2, at(3, 9)]]); // chamber 1 on the same day as the first device
  on([[1, at(2, 8)]]);
  assert.equal(evs.length, 5);
  const states = new Set();
  const all = (list) => (list.length < 2 ? [list] : list.flatMap((x, i) => all([...list.slice(0, i), ...list.slice(i + 1)]).map((r) => [x, ...r])));
  for (const order of all(evs)) {
    const p = champ();
    for (const e of [...order, order[0], order[3]]) A.apply(p, copy(e)); // two of them twice
    states.add(JSON.stringify([Object.keys(p.got).sort(), shape(p, at(3)), shape(p, at(2)), I.isleWeek(p, ['2026-12-01', '2026-12-03'])]));
  }
  assert.equal(states.size, 1, '120 orders, one result');
  const p = champ(); evs.forEach((e) => A.apply(p, copy(e)));
  assert.deepEqual(I.chamberDays(p), { 1: '2026-12-01', 2: '2026-12-02' }, 'each from its first day');
  // Two chambers on one day (clocks that disagree): both stay open, and the next waits for tomorrow.
  const q = champ(); q.got = { 'x:ch:1:2026-12-05': 1, 'x:ch:2:2026-12-05': 1 };
  assert.deepEqual([I.caveState(q, at(5)).cleared, I.caveState(q, at(5)).ready, I.caveState(q, at(6)).ready], [2, null, 3]);
  // A later chamber's claim that came first still counts for the ones before it.
  q.got = { 'x:ch:3:2026-12-05': 1 };
  assert.equal(I.caveState(q, at(6)).ready, 4);
});

test('progress comes back from the log, a snapshot and a catch-up, and an older version just keeps it', () => {
  const p = champ(); p.family = true; p.outbox = [];
  clearTo(p, 5);
  clock(at(5), () => A.caught(p, 'xybuddy', byId('xybuddy')));
  clock(at(6), () => I.finishRun(p));
  assert.ok(p.outbox.every((e) => OLD_KINDS.includes(e.k)), 'only kinds of event 1.2.3 knows');
  const claims = p.outbox.filter((e) => e.k === 'prize');
  assert.deepEqual(claims.map((e) => e.d.r), ['x:ch:1:2026-12-01', 'x:ch:2:2026-12-02', 'x:ch:3:2026-12-03', 'x:ch:4:2026-12-04', 'x:ch:5:2026-12-05', 'x:run:2026-12-06']);
  assert.ok(claims.every((e) => e.d.g.length === 0), 'the claims give nothing');
  const want = shape(p, at(6));
  assert.equal(want.ran, true);
  const again = champ(); p.outbox.forEach((e) => A.apply(again, copy(e)));
  assert.deepEqual(shape(again, at(6)), want);
  const snap = champ(); applySnapshot(snap, copy({ ...systemsSnap(p), dex: p.dex, mons: p.mons }));
  assert.deepEqual(shape(snap, at(6)), want);
  // A version that doesn't know these keys: the claim lands in p.got and changes nothing else.
  const old = champ(), before = copy(old);
  for (const e of claims) assert.equal(applySystems(old, copy(e)), true);
  const { got, ...rest } = copy(old); delete before.got;
  assert.deepEqual(rest, before);
  // After it updates, its cave is already there.
  old.family = true; old.caughtUp = { v: 1, k: [] };
  catchUp(old, p.outbox.map((e, i) => ({ ...copy(e), seq: i + 1, device: 'other' })), { cut: 99, me: 'me', applyOne: A.apply });
  assert.deepEqual(shape(old, at(6)).days, want.days);
});

test('x cards ask practiced facts only, and every answer is right', () => {
  const p = champ({ facts: false });
  const mine = ['3x4', '6x7', '7x6', '8x3', '9x9', '4x6', '5x7', '2x9', '7x8', '12/3', '42/6', '56/8', '18/9', '24/6', '35/5', '27/9', '81/9', '36/4'];
  for (const id of mine) p.facts[id] = known(2); // Bronze
  p.facts['7x7'] = { ...known(1), a: 3, c: 0 }; // tried, never right
  for (const c of I.CHAMBERS) {
    const { deal } = I.xDealer(p, c.n), S = { n: 0, recent: [], requeue: [] }, spots = new Set();
    for (let i = 0; i < 80; i++, S.n++) {
      const x = deal(S);
      assert.ok(mine.includes(x.id), x.id);
      const [l, r] = [x.ask === 'a' ? x.answer : x.a, x.ask === 'b' ? x.answer : x.b];
      assert.equal(x.op === 'mul' ? l * r : l / r, x.total, JSON.stringify(x));
      spots.add((x.op === 'mul' ? 'm' : 'd') + x.ask);
      S.recent.push(x.id); if (S.recent.length > 3) S.recent.shift();
      F.onAnswer(S, x.id, i % 5 !== 0);
    }
    assert.deepEqual([...spots].sort(), [...c.shapes].sort(), `chamber ${c.n} asks its own shapes`);
  }
});

test('the best facts come first, the 1s stay out, and a thin history still fills a round', () => {
  const p = champ({ facts: false });
  for (const id of F.factsForRegion(6)) p.facts[id] = known(2);
  for (const id of F.factsForRegion(7)) p.facts[id] = known(5);
  assert.deepEqual(I.xPool(p, 'mul').sort(), F.factsForRegion(7).filter((id) => id !== '7x1').sort(), 'Silver ones, without the 1');
  const q = champ({ facts: false });
  q.facts['6x7'] = known(1);
  const mul = I.xPool(q, 'mul'), div = I.xPool(q, 'div');
  assert.ok(mul.includes('6x7') && new Set(mul).size === I.ROUND);
  assert.ok(div.includes('42/6') && div.includes('42/7'), 'divide facts whose times fact is known come first');
  assert.equal(div.length, I.ROUND);
  q.settings.tables = [2]; q.settings.divTables = ['d2'];
  assert.ok(I.xPool(q, 'mul').every((id) => id.startsWith('2x')) && I.xPool(q, 'div').every((id) => id.endsWith('/2')), 'only regions a grown-up has on');
});

test('an x card is saved as a missing-number card for its own fact', () => {
  const p = champ(); p.family = true; p.outbox = [];
  const n = p.facts['42/6'].a;
  A.answer(p, F.xCard('42/6', 'a').id, true, 3000, 'pad', null, { ask: F.MISS });
  assert.equal(p.facts['42/6'].a, n + 1);
  const { d } = p.outbox[0];
  assert.deepEqual(Object.keys(d).sort(), ['b', 'f', 'ms', 'ok', 'q', 'via', 'x']);
  assert.deepEqual([d.f, d.q, typeof d.x], ['42/6', 'miss', 'number']);
  assert.deepEqual([F.xCard('42/6', 'a').answer, F.xCard('42/6', 'b').answer, F.xCard('6x7', 'a').answer, F.xCard('6x7', 'b').answer], [42, 6, 6, 7]);
  assert.equal(F.askWords(F.xCard('42/6', 'a')), 'x divided by 6 is 7. What is x?');
  assert.equal(F.tellWords(F.xCard('6x7', 'b')), 'x is 7. 6 times 7 is 42');
});

test('XYbuddy is only seen in the sky now, and its battle waits for chamber 5', () => {
  const p = champ();
  p.mons = { kaimo: { 0: { a: 150 * 50 * 49, e: 0, c: 1 } } }; // the strongest Buddy there is
  for (const table of ['d1', 'd5', 'd9']) assert.notEqual(L.legendNear(p, { land: 'div', table }), 'xybuddy');
  assert.equal(L.legendFlyby(p, { land: 'div', table: 'd5' }, () => 0).id, 'xybuddy');
  for (let i = 0; i < 300; i++) assert.notEqual(pickEncounter(p, i % 2 ? 'd5' : 'd9').id, 'xybuddy');
  assert.equal(SPECIES.length, 110);
  clearTo(p, 4);
  assert.equal(I.canBattleBird(p, at(4)), false);
  assert.equal(I.canBattleBird(p, at(5)), true);
  const o = opponent(p, 'isle');
  assert.deepEqual([o.team[0].species.id, o.team[0].lv, o.ask, o.log.kind], ['xybuddy', 41, 'miss', 'wild']);
  assert.ok(o.team[0].hp >= 120);
  assert.ok(o.deal({ n: 0, recent: [], requeue: [] }).x, 'every move is an x card');
  assert.equal(rewardFor(p, 'isle').ball, 'legend');
});

test('winning lets a trainer catch XYbuddy once, and never twice', () => {
  const p = champ();
  clearTo(p, 5);
  assert.deepEqual([I.caveState(p, at(5)).pending, I.caveState(p, at(5)).daily], [true, false]);
  clock(at(5), () => A.caught(p, 'xybuddy', byId('xybuddy')));
  const s = I.caveState(p, at(5));
  assert.deepEqual([s.pending, s.daily, s.next, s.dailyReady], [false, true, null, false], 'the daily run starts tomorrow');
  assert.equal(I.canBattleBird(p, at(6)), false);
  assert.equal(p.mons.xybuddy[0].c, 1);
  // One caught the old way: it stays, the battle is a rematch, and there is no second one.
  const q = champ(); q.dex.xybuddy = { seen: 3, caught: 1, shiny: 0 };
  clearTo(q, 4);
  assert.equal(I.canBattleBird(q, at(5)), true);
  assert.equal(opponent(q, 'isle').rematch, true);
  assert.equal(rewardFor(q, 'isle').ball, 'mega');
  clock(at(5), () => I.clearChamber(q, 5));
  assert.equal(I.caveState(q, at(5)).pending, false);
  // The screen saves a catch in one place, behind that same check.
  const src = readFileSync(new URL('../js/ui/isle.js', import.meta.url), 'utf8');
  assert.equal(src.match(/catchIt\(/g).length, 1);
  assert.match(src, /if \(!birdCaught\(p\)\) \{\s+if \(\(p\.balls\.legend[^\n]+\s+catchIt\(/);
});

test('the daily run: once a day, after XYbuddy is caught', () => {
  const p = champ();
  assert.equal(I.finishRun(p, at(1)), null);
  clearTo(p, 5); p.dex.xybuddy = { seen: 1, caught: 1, shiny: 0 };
  assert.equal(I.caveState(p, at(6)).dailyReady, true);
  assert.ok(clock(at(6), () => I.finishRun(p)));
  assert.equal(I.caveState(p, at(6, 23)).dailyReady, false);
  assert.equal(clock(at(6, 23), () => I.finishRun(p)), null);
  assert.equal(I.caveState(p, at(7)).dailyReady, true);
  assert.deepEqual(I.isleWeek(p, ['2026-12-05', '2026-12-06']), { doors: 1, runs: 1 });
});

test('a trainer who only plays Multara gets the same cards as before', () => {
  for (const id of F.factsForLand('mul')) {
    const [a, b] = F.parseFact(id);
    for (const ask of [null, 'a', 'b', F.MISS]) {
      const c = F.cardFor(id, ask), html = eqHTML(c);
      assert.deepEqual([c.x, c.miss], [undefined, undefined]);
      assert.doesNotMatch(html + lessonInline(c), /xl|eqx/);
      if (!ask) assert.equal(html, `<span>${a}</span><span class="times${`${a}${b}`.length > 4 ? ' long' : ''}">×</span><span>${b}</span><span class="eq">=</span><span class="answer-val empty" data-ph="?"></span>`);
    }
  }
  const p = newProfile('Ada'); p.battles.boss = 1;
  assert.equal(I.isleOpen(p), false);
  assert.equal(L.storyNext(p, 'mul'), null);
});

test('the letter x is always drawn: on cards, in lessons, and in the words around them', () => {
  assert.equal(typedX('<h1>Find x</h1>').length, 1);
  assert.equal(typedX('<button>x = 7</button>').length, 1);
  assert.equal(typedX(`<b>${X_SIGN} = 7</b><i>next box × 6</i>`).length, 0);
  for (const id of ['6x7', '10x10', '42/6', '100/10']) for (const spot of ['a', 'b']) for (const done of [false, true]) {
    const c = F.xCard(id, spot), html = eqHTML(c, { done });
    assert.deepEqual([typedX(html), typedSigns(html)], [[], []], html);
    assert.equal(html.match(/class="xl"/g).length, done ? 1 : 2);
    assert.equal(/answer-val/.test(html), !done);
    assert.ok(+eqFit(c, { done }).slice(5) > 1);
    for (const l of [lessonHTML(champ(), c), lessonInline(c)]) {
      assert.deepEqual(typedX(l), []); assert.match(l, /class="xl"/);
      assert.ok(l.replace(/<[^>]*>/g, ' ').includes(String(c.answer)));
    }
    assert.match(lessonHTML(champ(), c), /Captain Al/);
  }
  assert.match(xText('so x = 7.'), /<span class="nw"><span class="xl">.* = 7<\/span>\./);
  assert.match(xText('a < b, 6 ÷ x'), /&lt;.*op-div.*class="xl"/);
  // Between tags, no screen of the island types one.
  for (const f of ['isle.js', 'isleRun.js', 'isleArt.js', 'story.js']) {
    const src = readFileSync(new URL('../js/ui/' + f, import.meta.url), 'utf8');
    assert.doesNotMatch(src, />(?:[^<>`'${}\n]*\s)?x(?:[\s.?!=][^<>`'${}\n]*)?</, f);
  }
  // And every line that has one, and can be put on screen, is made with xText.
  const isle = readFileSync(new URL('../js/ui/isle.js', import.meta.url), 'utf8'), run = readFileSync(new URL('../js/ui/isleRun.js', import.meta.url), 'utf8');
  for (const line of ['xText(words)', 'xText(lead(st))', 'xText(ISLE.daily)', 'xText(t)']) assert.ok(isle.includes(line), line);
  for (const line of ['xText(title)', 'xText(head)', 'xText(al)']) assert.ok(run.includes(line), line);
});

test('Captain Al has every picture', () => {
  assert.equal(I.KEEPER.id, 'captain-al');
  for (const pose of ['base', 'talking', 'won', 'lost', 'face']) assert.ok(existsSync(new URL('../' + trainerSrc(I.KEEPER.id, pose), import.meta.url)), pose);
  assert.match(trainerFace(I.KEEPER.id), /<img/);
});
