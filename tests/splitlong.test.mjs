// Dividia battles last long enough for Split Strike, and nothing else changes.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { newProfile } = await import('../js/core/store.js');
const B = await import('../js/core/battle.js');
const C = await import('../js/core/coop.js');
const { factsForTables } = await import('../js/core/facts.js');
const { byId } = await import('../js/data/creatures.js');
const { regionsOf } = await import('../js/core/lands.js');
const { towerOpponent } = await import('../js/core/tower.js');

const mon = (id, lv, mega) => { const s = mega ? { ...byId(id), megaForm: true } : byId(id), hp = B.maxHpFor(s, lv); return { species: s, lv, hp, max: hp }; };
const STRONG = { 'Lv 50': mon('elderoak', 50), Mega: mon('kaizenith', 50, true), Kairo: mon('mythic', 30), Kairos: mon('kairos', 50) };
const FIGHTS = [...regionsOf('div').map((r) => ['champ', r.table]), ['rival', 3], ['rival', 6], ['rival', 9], ['dboss', null]];
const hps = (o) => o.team.map((m) => m.max);
function trainer(ms = 2000) {
  const p = newProfile('Kai');
  for (const id of factsForTables(regionsOf('div').map((r) => r.table))) p.facts[id] = { a: 5, c: 5, ms: 5 * ms, days: [], fastDays: [] };
  return p;
}
// Plays it out: right is how often an answer is right (in a fixed order), ms how fast.
function play(opp, me, ms, missEvery = 0) {
  const hp = hps(opp); let foe = 0, meter = 0, streak = 0, right = 0, splits = 0;
  for (let i = 1; foe < hp.length && i < 200; i++) {
    if (missEvery && i % missEvery === 0) { streak = 0; continue; }
    const st = B.splitStep(meter), hit = B.attack(me, B.powerFor(ms), ++streak, opp.team[foe]);
    meter = st.meter; right++; if (st.strike) splits++;
    hp[foe] -= (st.strike ? B.splitHit(hit) : hit).dmg;
    if (hp[foe] <= 0) foe++;
  }
  return { right, splits };
}

test('a strong team sees Split Strike in every Dividia battle, twice in the last ones, in 8 to 12 right answers', () => {
  for (const [name, me] of Object.entries(STRONG)) for (const [kind, table] of FIGHTS) {
    const p = trainer(), opp = B.stretch(p, B.opponent(p, kind, table), [me]), r = play(opp, me, 1500);
    const last = kind === 'dboss' || table === 9;
    assert.ok(r.splits >= (last ? 2 : 1), `${name} ${kind} ${table}: ${r.splits} splits`);
    assert.ok(r.right >= 8 && r.right <= 12, `${name} ${kind} ${table}: ${r.right} right answers`);
  }
});

test('no strong team ever needs more than 14 right answers at its own pace, however slow', () => {
  for (const [name, me] of Object.entries(STRONG)) for (const [kind, table] of FIGHTS) for (const ms of [2000, 3500, 5000, 9000]) {
    const p = trainer(ms), base = B.opponent(p, kind, table), was = play(base, me, ms, 5).right;
    const now = play(B.stretch(p, base, [me]), me, ms, 5).right;
    assert.ok(now <= Math.max(14, was), `${name} ${kind} ${table} at ${ms} ms: ${now}`);
  }
});

test('a new or weaker team gets exactly the battle it had', () => {
  for (const [kind, table] of FIGHTS) {
    const p = trainer(), opp = B.opponent(p, kind, table), before = hps(opp), ace = Math.max(...opp.team.map((m) => m.lv));
    for (const id of ['kaimo', 'kaiko', 'kipbun', 'voltfoal']) for (const lv of [1, 5, ace - 1]) assert.deepEqual(hps(B.stretch(p, opp, [mon(id, Math.min(lv, ace - 1))])), before, `${kind} ${table} Lv ${lv}`);
  }
});

test('HP never goes down, only HP changes, and picking a weaker team puts it back', () => {
  for (const [kind, table] of FIGHTS) {
    const p = trainer(), opp = B.opponent(p, kind, table), before = hps(opp), rest = opp.team.map((m) => [m.species.id, m.lv, m.split]), saved = JSON.stringify(p);
    B.stretch(p, opp, [STRONG.Kairos]);
    assert.ok(opp.team.every((m, i) => m.max >= before[i] && m.hp === m.max));
    assert.deepEqual(opp.team.map((m) => [m.species.id, m.lv, m.split]), rest);
    assert.deepEqual(hps(B.stretch(p, opp, [mon('kaimo', 3)])), before);
    assert.equal(JSON.stringify(p), saved, 'nothing is saved');
  }
});

test('Multara, the Tower, quizzes, ambushes and Times Two keep their numbers', () => {
  const p = trainer();
  const g7 = B.stretch(p, B.opponent(p, 'champ', 7), [STRONG.Kairos]);
  assert.deepEqual(g7.team.map((m) => [m.lv, m.hp, m.max]), [[17, 55, 55], [19, 60, 60]]);
  p.battles.champs[7] = 1;
  assert.deepEqual(B.stretch(p, B.opponent(p, 'champ', 7), [STRONG.Kairos]).team.map((m) => [m.lv, m.hp, m.max]), [[25, 64, 64], [27, 69, 69]]);
  for (let t = 1; t <= 10; t++) { const o = B.opponent(p, 'champ', t), was = JSON.stringify(o); assert.equal(JSON.stringify(B.stretch(p, o, [STRONG.Kairos])), was); }
  assert.deepEqual(hps(B.stretch(p, B.opponent(p, 'boss'), [STRONG.Kairos])), [60, 60, 80]);
  p.land = 'div';
  assert.deepEqual(hps(B.stretch(p, B.opponent(p, 'grunt'), [STRONG.Kairos])), [50]);
  assert.deepEqual(hps(B.stretch(p, B.opponent(p, 'quiz'), [STRONG.Kairos])), [50, 55, 60]);
  assert.deepEqual([1, 2, 3].map((n) => hps(B.stretch(p, towerOpponent(p, n), [STRONG.Kairos]))[0]), [140, 170, 200]);
  for (const land of ['mul', 'div']) assert.deepEqual([0, 6, 9].map((i) => C.rushFoe(p, i, 12, land).team[0].hp), [0, 6, 9].map((i) => C.gymHp(12 + i)), land);
});
