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
const { byId } = await import('../js/data/creatures.js');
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
    assert.equal(o.team.length, r.n === 1 ? 3 : 2);
    assert.ok(o.team.every((m) => m.species && m.lv === (m.lv | 0) && m.hp > 0));
    // The ÷8s star is Octobuddy, whose home is Multara's 8s.
    if (r.n > 1) assert.ok(o.team.every((m) => m.species.region === r.table || (r.n === 8 && m.species.id === 'octobuddy')), 'its own Kaimon');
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

test('a brand new trainer starts with the easy tables, in both lands, whatever the first game asked', () => {
  for (const land of ['mul', 'div']) {
    const key = (n) => (land === 'div' ? 'd' + n : n), p = trainer();
    St.setLand(p, land);
    assert.deepEqual([N.nextUp(p).table, N.nextUp(p).first], [key(1), true]);
    // A first game: one or two cards from many tables.
    for (const [a, b] of [[3, 2], [3, 4], [7, 2], [6, 3], [4, 5]]) answer(p, land === 'div' ? `${a * b}/${a}` : `${a}x${b}`, a !== 3, 3000, 'pad');
    assert.deepEqual(N.suggestions(p).slice(0, 3).map((s) => s.table), [1, 2, 10].map(key));
    for (let turn = 0; turn < 4; turn++) assert.equal(N.nextUp(p, { turn }).table, [1, 2, 1, 10].map(key)[turn]);
    // Only the 3s and 7s turned on: the 3s come first.
    const q = trainer(); St.setLand(q, land);
    q.settings[land === 'div' ? 'divTables' : 'tables'] = [key(7), key(3)];
    assert.equal(N.nextUp(q).table, key(3));
  }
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
  assert.match(R.reportText({ ...r, pic: null }), /Dividing: 2 cards, \d+ min, 50% right/);
  assert.match(R.reportText(r), /of 100 division facts by heart/); // two of the three cards were division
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

test('Starkeeper Solo: Wholet, Splitten and a Wholowl at Lv 9', () => {
  const o = B.opponent(trainer(), 'champ', 'd1');
  assert.deepEqual(o.team.map((m) => [m.species.name, m.lv]), [['Wholet', 5], ['Splitten', 7], ['Wholowl', 9]]);
  assert.ok(o.team.reduce((n, m) => n + m.hp, 0) <= 125, 'about as long as any other gym');
});

test('Seb-Bee brings only bees, and Otto’s star is a Mega Octobuddy', () => {
  const p = trainer(), names = (t) => B.opponent(p, 'champ', t).team.map((m) => [m.species.name, m.lv, m.hp]);
  assert.equal(B.opponent(p, 'champ', 'd6').name, 'Seb-Bee');
  assert.deepEqual(names('d6'), [['Buzzlet', 15, 55], ['Hexabee', 17, 60]]);
  assert.deepEqual(names('d8'), [['Clampion', 19, 55], ['Mega Octobuddy', 21, 60]]);
  battle(p, 'champ', 'd6', true); battle(p, 'champ', 'd8', true);
  assert.deepEqual(names('d6'), [['Hexabee', 23, 64], ['Queenvolt', 25, 69]]);
  assert.deepEqual(names('d8'), [['Clampion', 27, 64], ['Mega Octobuddy', 29, 69]]);
});

test('the rival battles after 3, 6 and 9 Dividia badges, each until it is won', () => {
  const p = trainer(), win = (n) => battle(p, 'champ', 'd' + n, true);
  for (let n = 1; n <= 10; n++) battle(p, 'champ', n, true);
  assert.equal(B.rivalReady(p), null, 'Multara badges do not count');
  win(4); win(2);
  assert.equal(B.rivalReady(p), null);
  win(9);
  assert.equal(B.rivalReady(p), 3);
  const o = B.opponent(p, 'rival', 3);
  assert.equal(o.name, 'Maxbetter');
  assert.deepEqual(o.tables, ['d2', 'd4', 'd9'], 'only facts from gyms already won');
  assert.ok(o.team.some((m) => m.species.id === 'slipocroc'));
  battle(p, 'rival', o.table, true);
  assert.equal(B.rivalReady(p), null);
  assert.equal(B.divBadges(p).length, 3, 'a rival win is not a badge');
  win(1); win(3); win(5);
  assert.equal(B.rivalReady(p), 6);
});

test('Papa’s second gym: opens with every Dividia badge, never counts as the first one, and Halfzilla splits', () => {
  const p = trainer(); p.family = true;
  assert.equal(B.papa2Open(p), false);
  for (let n = 1; n <= 10; n++) battle(p, 'champ', 'd' + n, true);
  assert.equal(B.papa2Open(p), true);
  const o = B.opponent(p, 'dboss');
  assert.deepEqual(o.team.slice(2).map((m) => [m.species.id, m.split || 1]), [['halfzilla', 1], ['halfzilla', 2], ['halfzilla', 4]]);
  assert.ok(o.team.slice(0, 2).every((m) => m.species.land === 'div'));
  assert.notEqual(o.team[0].species.id, o.team[1].species.id);
  assert.equal(B.rewardFor(p, 'dboss', o.table).ball, 'legend');
  battle(p, 'dboss', o.table, true);
  assert.equal(B.papa2Won(p), true);
  assert.equal(p.battles.boss, 0);
  assert.equal(B.rewardFor(p, 'dboss', o.table).ball, 'mega');
  assert.deepEqual([...new Set(p.outbox.map((e) => e.d.o))], ['champ'], 'saved in a shape every version keeps');
});

test('Dividia words: every leader has all their lines, jokes are kind, and nothing has an em dash', async () => {
  const D = await import('../js/data/dividia.js'), J = await import('../js/data/dadjokes.js');
  for (const r of regionsOf('div')) { const g = D.DIV_GYMS[r.key]; assert.ok(g.gym && g.hello && g.gift && g.scene.out.length === 2 && g.scene.in.length === 3, r.key); }
  const all = JSON.stringify([D, J.DIV_JOKES, regionsOf('div')]);
  assert.ok(!/\u2014|pok[eé]mon|maxwell|sebi|sebby/i.test(all));
  for (const l of Object.values(J.DIV_JOKES)) assert.ok(l.length >= 4);
  for (let i = 0; i < 30; i++) assert.ok(J.DIV_JOKES.appear.includes(J.dadJoke('appear', 'div')));
});

test('Split Strike: three right answers fill it, the next one uses it, and it never stacks with a special move', () => {
  let meter = 0; const fired = [];
  for (let i = 1; i <= 12; i++) { const st = B.splitStep(meter); meter = st.meter; if (st.strike) fired.push(i); }
  assert.deepEqual(fired, [4, 8, 12]);
  assert.deepEqual(B.splitStep(3, 1), { meter: 3, strike: false });
  const me = { species: byId('halfin'), lv: 10 };
  const plain = B.attack(me, 0.5, 1), special = B.attack(me, 0.5, 3);
  assert.equal(B.splitHit(special).special, false);
  assert.ok(B.splitHit(plain).dmg > plain.dmg && B.splitHit(plain).dmg <= plain.dmg * 1.7);
  assert.ok(Math.abs(B.splitHit(special).dmg - B.splitHit(plain).dmg) <= 1);
});
