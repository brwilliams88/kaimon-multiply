// Dividia end to end in the rules: cards, encounters, gyms, Next up, quests, reports.
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };

const St = await import('../js/core/store.js');
const F = await import('../js/core/facts.js');
const B = await import('../js/core/battle.js');
const G = await import('../js/core/game.js');
const N = await import('../js/core/nextup.js');
const Q = await import('../js/core/quests.js');
const LR = await import('../js/core/lightning.js');
const C = await import('../js/core/coop.js');
const I = await import('../js/core/insights.js');
const R = await import('../js/core/report.js');
const W = await import('../js/core/wild.js');
const L = await import('../js/core/levels.js');
const { answer, battle } = await import('../js/core/actions.js');
const { regionsOf, tablesFor } = await import('../js/core/lands.js');

const DAY = 86400000, now = Date.now();
const days = (n) => Array.from({ length: n }, (_, i) => St.today(now - (i + 1) * DAY));
const rec = (n) => ({ a: n, c: n, ms: n * 2000, days: days(n), fastDays: days(n), lastMiss: 0, last: now - DAY });
function trainer(land = 'div') {
  const p = St.newProfile('Kai', 0);
  p.starter = 'kaimo'; p.stats.answers = 200;
  St.setLand(p, land);
  return p;
}
const medal = (p, t, n = 2) => { for (const id of F.factsForRegion(t)) p.facts[id] = rec(n); };

test('changing lands is remembered on this device and changes nothing else', () => {
  const p = trainer('mul'), before = JSON.stringify({ ...p, land: 0 });
  assert.equal(tablesFor(p)[0], 1);
  St.setLand(p, 'div');
  assert.equal(tablesFor(p)[0], 'd1');
  assert.equal(JSON.stringify({ ...p, land: 0 }), before);
});

test('every Dividia region has wild Kaimon and a Gym Leader', () => {
  const p = trainer();
  for (const r of regionsOf('div')) {
    const s = G.pickEncounter(p, r.table);
    assert.ok(s, r.key);
    assert.ok(L.arrivalLevel(p, s) >= 1);
    const o = B.opponent(p, 'champ', r.table);
    assert.equal(o.name, r.champion);
    assert.equal(o.title, `÷${r.n}s Gym Leader · ${r.name}`);
    assert.deepEqual(o.tables, [r.table]);
    assert.equal(o.team.length, 2);
    assert.ok(o.team.every((m) => m.species && m.lv === (m.lv | 0) && m.hp > 0));
    assert.deepEqual(W.wildOpponent(s, 5, r.table).tables, [r.table]);
  }
  for (const k of ['quiz', 'grunt']) { const o = B.opponent(p, k); assert.ok(o.team.every((m) => m.species && m.lv > 0)); assert.ok(o.tables.every((t) => /^d/.test(t))); }
  assert.ok(B.opponent(p, 'quiz').facts.every((id) => id.includes('/')));
  assert.ok(B.opponent(p, 'boss').tables.every((t) => typeof t === 'number'), 'Boss Papa always asks times tables');
});

test('a gym opens on its own Bronze, and a win is saved under a string key', () => {
  const p = trainer();
  medal(p, 6, 12);
  assert.equal(B.gymOpen(p, 'd6'), false, 'a Multara medal does not open it');
  medal(p, 'd6');
  assert.equal(B.gymOpen(p, 'd6'), true);
  assert.equal(B.nextGym(p), 'd6');
  assert.deepEqual(B.rewardFor(p, 'champ', 'd6'), { ball: 'mega', n: 1 });
  battle(p, 'champ', 'd6', true);
  assert.deepEqual(p.battles.champs, { d6: 1 });
  assert.equal(B.rewardFor(p, 'champ', 'd6').ball, 'super');
  assert.equal(G.badgeCount(p), 0);
  const m = Q.milestones(p).filter((x) => x.ok && /gym/.test(x.key));
  assert.deepEqual(m.map((x) => [x.key, x.text]), [['d:gym:6', 'You beat the ÷6s Gym Leader!']]);
  // Two wins in Dividia never open Papa's Gym; ten in Multara still do.
  for (let n = 1; n <= 10; n++) battle(p, 'champ', 'd' + n, true);
  assert.equal(B.bossUnlocked(p), false);
  for (let n = 1; n <= 10; n++) battle(p, 'champ', n, true);
  assert.equal(B.bossUnlocked(p), true);
});

test('Next up stays in the land, and starts where Multara is Gold', () => {
  const p = trainer();
  medal(p, 8, 12);
  const first = N.nextUp(p);
  assert.deepEqual([first.kind, first.table, first.first], ['region', 'd8', true]);
  medal(p, 'd2');
  for (let n = 1; n <= 10; n++) p.battles.champs[n] = 1;
  const all = N.suggestions(p);
  assert.ok(!all.some((s) => s.kind === 'boss'));
  assert.ok(all.every((s) => !s.table || /^d/.test(s.table)));
  assert.deepEqual([all[0].kind, all[0].table], ['gym', 'd2']);
  St.setLand(p, 'mul');
  assert.equal(N.suggestions(p)[0].kind, 'boss');
});

test('quests, the Lightning Round and Catch Party ask divide facts in Dividia', () => {
  const p = trainer();
  let seen = 0;
  for (let i = 1; i <= 40; i++) for (const q of Q.questsFor(p, `2027-01-${i}`)) if (q.kind === 'table') { seen++; assert.match(q.text, /^Answer 8 cards in the ÷\d+s$/); }
  assert.ok(seen > 5);
  p.play[St.today()] = { open: 0, ms: 0, a: 5, c: 5, n: 0, h: {}, bonus: 0, td: { d4: [5, 5] } };
  assert.equal(Q.questProgress(p, { kind: 'table', t: 'd4', goal: 8 }), 5);
  assert.ok(LR.boltPool(p).length >= 10 && LR.boltPool(p).every((id) => id.includes('/')));
  const host = { k: 'host', prof: p }, pal = { k: 'pal', pal: { facts: {} }, prof: {} };
  assert.ok(C.poolFor(host, 0, 'div').every((id) => id.includes('/')));
  assert.deepEqual(C.palTables(pal.pal, 1, 'div'), ['d1', 'd10', 'd2', 'd5', 'd3']);
  assert.ok(C.poolFor(host).every((id) => id.includes('x')), 'Gym Rush stays in Multara');
});

test('reports: division has its own part and never leaks into the times tables', () => {
  const p = trainer();
  answer(p, '42/6', true, 1500, 'pad'); answer(p, '48/6', false, 1500, 'pad'); answer(p, '6x7', false, 1500, 'pad');
  const r = R.weeklyReport(p);
  assert.deepEqual(r.tables.map((x) => x.table), [6]);
  assert.deepEqual(r.trickiest.map((x) => x.f), ['6x7']);
  assert.deepEqual(r.division.tables.map((x) => [x.table, x.answers, x.right]), [['d6', 2, 1]]);
  assert.deepEqual(r.division.trickiest.map((x) => x.f), ['48/6']);
  assert.match(R.reportText(r), /÷6s: 2 cards, 50% right/);
  assert.ok(!/NaN|undefined/.test(R.reportText(r)));
  assert.equal(R.weeklyReport(trainer()).division, null);
  const ins = I.insights(p, { land: 'div' });
  assert.equal(ins.land, 'div');
  assert.equal(ins.talk, null);
  for (const t of ins.tips) assert.ok(!/NaN|undefined/.test(JSON.stringify(I.tipText(t))));
  assert.equal(I.factInfo(p, '42/6').answer, 7);
});

test('nothing Dividia saves uses a plain 1 to 10', () => {
  const p = trainer(); p.family = true;
  answer(p, '42/6', true, 1500, 'pad');
  battle(p, 'champ', 'd6', true); battle(p, 'grunt', 'd3', true); battle(p, 'wild', 'd3', true, null, { n: 'mossfawn', lv: 4, c: 0 });
  for (const e of p.outbox) if (e.k === 'battle') assert.equal(typeof e.d.tb, 'string');
  assert.deepEqual(Object.keys(p.battles.champs), ['d6']);
  assert.deepEqual([...new Set(p.outbox.map((e) => e.k))].sort(), ['a', 'battle'], 'only event kinds older versions know');
});
