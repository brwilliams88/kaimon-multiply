// Fry and Crunchfry, by Kai (js/core/fry.js): four french fries, a battle with only 10s,
// nothing new in the save, and the same on every device.
import test from 'node:test';
import assert from 'node:assert/strict';
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.fetch = async () => { throw new Error('no network in tests'); };
globalThis.addEventListener ??= () => {}; globalThis.innerWidth ??= 390; globalThis.innerHeight ??= 844; globalThis.window ??= globalThis;
globalThis.document ??= { addEventListener() {}, querySelector: () => null, documentElement: { classList: { contains: () => false } } };
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const I = await import('../js/core/islets.js'), F = await import('../js/core/fry.js');
const { byId, SPECIES } = await import('../js/data/creatures.js');
const { newProfile, today } = await import('../js/core/store.js');
const { parseFactId } = await import('../js/core/facts.js');
const A = await import('../js/core/actions.js');
const { roster, xpFor } = await import('../js/core/levels.js');
const { dexCounts } = await import('../js/core/game.js');
const { mergeSystems, systemsSnap } = await import('../js/core/items.js');
const { attack, myTeam } = await import('../js/core/battle.js');
const { legendVisit } = await import('../js/core/legends.js');

const at = (d, h = 12) => new Date(2027, 0, d, h).getTime(), RealDate = Date;
function clock(t, fn) { globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [t])); } static now() { return t; } }; try { return fn(); } finally { globalThis.Date = RealDate; } }
const trainer = (id = 'kai') => { const p = newProfile('Kai'); p.id = id; p.starter = 'kaimo'; p.stats.answers = 500; p.settings.tables = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]; return p; };
const visits = (p, n, from = 1) => { for (let d = from; d < from + n; d++) clock(at(d), () => I.finishVisit(p, 'palm', at(d))); return p; };

test('one fry a visit, never more than four, and catching Fry starts over', () => {
  const p = trainer();
  assert.equal(I.friesFound(p), 0);
  for (let d = 1; d <= 6; d++) { visits(p, 1, d); assert.equal(I.friesFound(p), Math.min(4, d)); }
  assert.ok(clock(at(7), () => F.caughtFry(p, at(7))));
  assert.equal(I.friesFound(p), 0);
  visits(p, 2, 8);
  assert.equal(I.friesFound(p), 2);
});

test('Fry comes up at low tide with four fries, stays until 9, and comes on top of the day’s visit', () => {
  for (const id of ['kai', 'nozomi', 'p1', 'p2', 'p3']) {
    const p = visits(trainer(id), 3);
    for (let h = 0; h < 24; h++) assert.equal(I.fryUp(p, at(3, h)), false);
    visits(p, 1, 4);
    const low = I.lowTide(p, today(at(4)));
    for (let h = 0; h < 24; h++) {
      const up = h >= low && h < I.FRY_UNTIL;
      assert.equal(I.fryUp(p, at(4, h)), up, `${id} ${h}`);
      if (up) { assert.equal(I.awake(p, at(4, h)), 'bar'); assert.equal(I.tideLow(p, at(4, h)), true); assert.equal(I.fryWhen(p, at(4, h)), 'now'); }
      else { assert.equal(I.awake(p, at(4, h)), null, 'visited today'); assert.match(I.fryWhen(p, at(4, h)), h < low ? /^at \d+ o’clock today$/ : /^at \d+ o’clock tomorrow$/); }
    }
    clock(at(4, low), () => F.caughtFry(p, at(4, low)));
    assert.equal(I.awake(p, at(4, low)), null, 'one Fry, and the day is done');
  }
});

test('two devices of a family agree, in any order', () => {
  const a = visits(trainer(), 2), b = visits(trainer(), 2, 3);
  const one = visits(trainer(), 0), two = visits(trainer(), 0);
  mergeSystems(one, systemsSnap(a)); mergeSystems(one, systemsSnap(b));
  mergeSystems(two, systemsSnap(b)); mergeSystems(two, systemsSnap(a));
  assert.equal(I.friesFound(one), 4); assert.equal(I.friesFound(two), 4);
});

test('the claims: empty, and the keys never change', () => {
  const p = trainer(); p.family = true;
  clock(at(9), () => F.caughtFry(p, at(9)));
  assert.deepEqual(p.outbox.map((e) => [e.k, e.d]), [['prize', { r: 'sea:fry:2027-01-09', g: [] }]]);
  assert.equal(clock(at(9), () => F.caughtFry(p, at(9))), null);
});

test('every card has a 10 in it, a number is missing now and then, and division only once they have tried it', () => {
  const p = trainer();
  assert.ok(F.tensPool(p).length >= 8 && F.tensPool(p).every((x) => x.includes('x')));
  p.facts['42/6'] = { a: 1, c: 1, ms: 0, days: [], fastDays: [], lastMiss: 0 };
  const deal = F.tensDealer(p), S = { n: 0, recent: [], requeue: [] }, ids = new Set();
  let missing = 0;
  for (; S.n < 200; S.n++) {
    const c = deal(S);
    ids.add(c.id); S.recent = [...S.recent, c.id].slice(-3);
    assert.ok(parseFactId(c.id).family.slice(0, 2).includes(10), c.id);
    if (c.ask) missing++;
    assert.ok(Number.isInteger(c.answer) && c.answer >= 1 && c.answer <= 100);
  }
  assert.equal(missing, 50);
  assert.ok([...ids].some((x) => x.includes('/')) && [...ids].some((x) => x.includes('x')));
});

test('the battle is 7 to 10 right answers for a weak Buddy and a strong one', () => {
  for (const lv of [3, 15, 30, 50]) {
    const p = trainer(); p.mons = { kaimo: { 0: { a: xpFor(lv), e: 0, c: 1 } } };
    const { big, species } = F.fryBattle(p, at(3));
    assert.equal(big.hp, 550); // Kai's number
    for (const pw of [0.15, 0.5, 1]) {
      let hp = big.hp, n = 0;
      while (hp > 0 && n < 40) { hp -= big.soften(attack(myTeam(p)[0], pw, n, { species }).dmg); n++; }
      assert.ok(n >= 7 && n <= 10, `Lv ${lv}, power ${pw}: ${n}`);
    }
    assert.doesNotMatch(JSON.stringify(big), /\u2014|undefined/);
  }
});

test('Fry is #111, joins at Lv 29, grows into Crunchfry at 30, and nobody meets either anywhere else', () => {
  assert.deepEqual([byId('fry').num, byId('crunchfry').num, byId('fry').evolveAt, byId('fry').stages], [111, 112, 30, 2]);
  const p = trainer(), total = SPECIES.length, before = dexCounts(p).caught;
  A.caught(p, 'fry', byId('fry'), { lv: F.fryBattle(p).lv, o: 'wild', luck: 1 });
  assert.equal(p.dex.fry.shiny, 1);
  assert.equal(roster(p).byId.fry.level, 29);
  A.makeBuddy(p, 'fry');
  A.emit(p, 'prize', { r: 't', g: [['x', 'xp', xpFor(30) - xpFor(29)]], b: 'fry' });
  assert.deepEqual(A.evolveReady(p).map((x) => x.to), ['crunchfry']);
  assert.equal(roster(p).byId.crunchfry.level, 30); assert.equal(roster(p).byId.fry, undefined);
  assert.deepEqual([dexCounts(p).caught - before, dexCounts(p).total], [2, total], 'both count');
  // A second Fry later is a Fry of its own.
  A.caught(p, 'fry', byId('fry'), { lv: 29, o: 'wild' });
  assert.ok(roster(p).byId.fry && roster(p).byId.crunchfry);
  for (let i = 0; i < 500; i++) for (const land of ['mul', 'div']) assert.ok(!['fry', 'crunchfry'].includes(legendVisit(p, { land })?.id));
});
