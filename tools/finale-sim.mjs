// How long the finale at Papa's second gym lasts (js/core/finale.js). Uses the real rules.
// tests/finale.test.mjs checks the numbers.
//   node tools/finale-sim.mjs [battles per row]
const N = +process.argv[2] || 1000;
let seed = 7;
const rand = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
Math.random = rand;
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { newProfile } = await import('../js/core/store.js');
const B = await import('../js/core/battle.js');
const F = await import('../js/core/finale.js');
const { factsForTables, parseFactId } = await import('../js/core/facts.js');
const { SPECIES, byId } = await import('../js/data/creatures.js');

const pick = (a) => a[Math.floor(rand() * a.length)];
const mon = (s, lv) => ({ species: s, lv, hp: B.maxHpFor(s, lv), max: B.maxHpFor(s, lv) });
const PLAIN = SPECIES.filter((s) => typeof s.region === 'number' || /^d\d/.test(s.region)), MEGAS = SPECIES.filter((s) => s.mega);
const three = (a, b) => [mon(pick(PLAIN), a), mon(pick(PLAIN), b), mon(pick(PLAIN), b)];
// new: a trainer who just won the tenth badge (its last gym's Kaimon are about Lv 25).
export const TEAMS = { new: () => three(24, 20), strong: () => three(50, 50), mega: () => [mon({ ...pick(MEGAS), megaForm: true }, 50), mon(pick(PLAIN), 40), mon(pick(PLAIN), 40)], kairo: () => [mon(byId('mythic'), 40), ...three(30, 30).slice(1)], kairos: () => [mon(byId('kairos'), 50), ...three(40, 40).slice(1)] };
export const KIDS = { perfect: [1, 1200, 2100], '80%': [0.8, 1500, 6000], '70%': [0.7, 2000, 7000], '50%': [0.5, 3000, 9000], 'slow 80%': [0.8, 5000, 10000] };
export function battle(team, [acc, lo, hi]) {
  const p = newProfile('Sim'); p.land = 'div';
  const opp = B.opponent(p, 'dboss', null), mine = team(), pool = factsForTables(opp.tables);
  for (const id of pool) p.facts[id] = { a: 8 / acc, c: 8, ms: 4 * (lo + hi), days: [], fastDays: [] };
  B.stretch(p, opp, mine);
  let me = 0, foe = 0, streak = 0, cards = 0, right = 0, meter = 0, misses = 0, wind = 0, total = 0;
  while (cards < 300) {
    cards++;
    if (rand() < acc) {
      const st = B.splitStep(meter, parseFactId(pick(pool)).answer);
      streak++; right++; meter = st.meter;
      const h = B.attack(mine[me], B.powerFor(lo + rand() * (hi - lo)), streak, opp.team[foe]), hit = st.strike ? B.splitHit(h) : h, T = opp.team[foe];
      T.hp -= F.finaleHit(opp, foe, hit.dmg, { wind: !!wind, row: misses, total, strike: st.strike });
      misses = 0;
      if (F.secondWindNow(foe, T, wind)) wind = right;
      if (T.hp <= 0 && ++foe >= opp.team.length) return { cards, right, wind, won: true };
    } else {
      streak = 0; misses++; total++; mine[me].hp -= wind ? F.WIND_BACK : B.HIT_BACK;
      if (mine[me].hp <= 0 && ++me >= mine.length) return { cards, right, wind, won: false };
    }
  }
  return { cards, right, wind, won: false };
}
export function table(n = N) {
  const rows = [];
  for (const [tn, team] of Object.entries(TEAMS)) for (const [kn, kid] of Object.entries(KIDS)) {
    seed = 99;
    const z = Array.from({ length: n }, () => battle(team, kid)), won = z.filter((x) => x.won), avg = (k) => won.reduce((a, x) => a + x[k], 0) / (won.length || 1), all = (k) => won.map((x) => x[k]);
    rows.push({ team: tn, kid: kn, cards: avg('cards'), most: Math.max(...all('cards')), over16: z.filter((x) => x.cards > 16).length, right: avg('right'), least: Math.min(...all('right')), rightMost: Math.max(...all('right')), won: won.length / n });
  }
  return rows;
}
if (process.argv[1]?.endsWith('finale-sim.mjs')) {
  const show = (r) => `${r.cards.toFixed(1).padStart(5)} (${String(r.most).padStart(2)}) ${String(r.over16).padStart(4)}  ${r.right.toFixed(1).padStart(5)} (${r.least}-${r.rightMost})`.padEnd(32) + `${(r.won * 100).toFixed(0).padStart(4)}%`;
  console.log('team    kid       | cards (most), battles over 16, right (range), won');
  for (const r of table()) console.log(`${r.team.padEnd(7)} ${r.kid.padEnd(9)} | ${show(r)}`);
}
