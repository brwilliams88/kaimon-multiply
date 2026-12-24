// How long Dividia battles last, and how often Split Strike fires, before and after the
// strong-team HP (stretch in js/core/battle.js). Uses the real rules.
//   node tools/split-sim.mjs [battles per row]
const N = +process.argv[2] || 1000;
let seed = 7;
const rand = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
Math.random = rand;
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { newProfile } = await import('../js/core/store.js');
const B = await import('../js/core/battle.js');
const { factsForTables } = await import('../js/core/facts.js');
const { SPECIES, byId } = await import('../js/data/creatures.js');

const pick = (a) => a[Math.floor(rand() * a.length)];
const mon = (s, lv) => ({ species: s, lv, hp: B.maxHpFor(s, lv), max: B.maxHpFor(s, lv) });
const PLAIN = SPECIES.filter((s) => typeof s.region === 'number' || /^d\d/.test(s.region)), MEGAS = SPECIES.filter((s) => s.mega);
// Teams, from the level of the gym's strongest Kaimon.
const TEAMS = {
  weak: (lv) => [1, 2, 3].map(() => mon(pick(PLAIN), Math.max(1, Math.round(lv * 0.5)))),
  matched: (lv) => [1, 2, 3].map(() => mon(pick(PLAIN), lv)),
  strong: () => [1, 2, 3].map(() => mon(pick(PLAIN), 50)),
  mega: () => [mon({ ...pick(MEGAS), megaForm: true }, 50), mon(pick(PLAIN), 40), mon(pick(PLAIN), 40)],
  kairo: () => [mon(byId('mythic'), 30), mon(pick(PLAIN), 30), mon(pick(PLAIN), 30)],
  kairos: () => [mon(byId('kairos'), 50), mon(pick(PLAIN), 40), mon(pick(PLAIN), 40)],
};
const KIDS = { perfect: { acc: 1, ms: () => 1200 + rand() * 900 }, '80%': { acc: 0.8, ms: () => 1500 + rand() * 4500 }, slow: { acc: 0.8, ms: () => 5000 + rand() * 5000 } };
function fight(opp, mine, kid) {
  const pool = factsForTables(opp.tables);
  let me = 0, foe = 0, streak = 0, cards = 0, right = 0, meter = 0, splits = 0;
  while (cards < 300) {
    cards++;
    if (rand() < kid.acc) {
      const [n, d] = pick(pool).split('/').map(Number), st = B.splitStep(meter, n / d);
      streak++; right++; meter = st.meter; if (st.strike) splits++;
      const h = B.attack(mine[me], B.powerFor(kid.ms()), streak, opp.team[foe]);
      opp.team[foe].hp -= (st.strike ? B.splitHit(h) : h).dmg;
      if (opp.team[foe].hp <= 0 && ++foe >= opp.team.length) return { cards, right, splits, won: 1 };
    } else {
      streak = 0; mine[me].hp -= B.HIT_BACK;
      if (mine[me].hp <= 0 && ++me >= mine.length) return { cards, right, splits, won: 0 };
    }
  }
  return { cards, right, splits, won: 0 };
}
const GYMS = [['÷1s gym', 'champ', 'd1'], ['÷5s gym', 'champ', 'd5'], ['÷10s gym', 'champ', 'd10'], ['Rival 3', 'rival', 3], ['Rival 9', 'rival', 9], ['Papa 2', 'dboss', null]];
console.log('battle    team     kid      | before: cards right split none win | after: cards right (most) split none win | HP');
for (const [label, kind, table] of GYMS) for (const [tn, team] of Object.entries(TEAMS)) for (const [kn, kid] of Object.entries(KIDS)) {
  const out = [];
  for (const on of [false, true]) {
    seed = 99;
    const z = { cards: 0, right: 0, splits: 0, won: 0, none: 0, most: 0, hp: 0 };
    for (let i = 0; i < N; i++) {
      const p = newProfile('Sim'); p.land = 'div';
      const opp = B.opponent(p, kind, table), mine = team(Math.max(...opp.team.map((m) => m.lv)));
      const avg = kn === 'perfect' ? 1650 : kn === '80%' ? 3750 : 7500;
      for (const id of factsForTables(opp.tables)) p.facts[id] = { a: 8 / kid.acc, c: 8, ms: 8 * avg, days: [], fastDays: [] };
      if (on) B.stretch(p, opp, mine);
      z.hp += opp.team.reduce((n, m) => n + m.max, 0);
      const r = fight(opp, mine, kid);
      for (const k of ['cards', 'right', 'splits', 'won']) z[k] += r[k];
      z.none += !r.splits; z.most = Math.max(z.most, r.right);
    }
    const f = (x) => (x / N).toFixed(1).padStart(5);
    out.push(`${f(z.cards)} ${f(z.right)} (${String(z.most).padStart(2)}) ${f(z.splits)} ${(z.none * 100 / N).toFixed(0).padStart(3)}% ${(z.won * 100 / N).toFixed(0).padStart(3)}%`, (z.hp / N).toFixed(0));
  }
  console.log(`${label.padEnd(9)} ${tn.padEnd(8)} ${kn.padEnd(8)} | ${out[0]} | ${out[2]} | ${out[1]} > ${out[3]}`);
}
