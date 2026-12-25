// Which wild Kaimon come in practice, and how often (js/core/game.js pickEncounter). Uses
// the real rules, with seeded luck, so it prints the same every time.
//   node tools/variety-sim.mjs [encounters per row] [--old: as Times Two still draws them]
import { fileURLToPath } from 'node:url';
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { pickEncounter, visitorsAt, wanderersAt } = await import('../js/core/game.js');
const { newProfile } = await import('../js/core/store.js');
const { factsForTables } = await import('../js/core/facts.js');
const { regionsOf, regionTag } = await import('../js/core/lands.js');
const { byId } = await import('../js/data/creatures.js');

export const TIERS = ['learning', 'bronze', 'silver'];
export const PLACES = [...regionsOf('mul'), ...regionsOf('div')].map((r) => r.table);
export function trainerAt(table, tier) {
  const p = newProfile('Sim', 0, 'p-sim'); p.starter = 'kaimo';
  const days = Array.from({ length: 5 }, (_, i) => `2026-12-0${i + 1}`);
  if (tier !== 'learning') for (const id of factsForTables([table])) p.facts[id] = { a: 5, c: 5, ms: 9000, days, fastDays: tier === 'silver' ? days : [], lastMiss: 0 };
  return p;
}
// One row: rounds of ten encounters, each starting fresh, as a practice round does.
export function look(table, tier, { n = 20000, varied = true } = {}) {
  const p = trainerAt(table, tier), count = {}, real = Math.random;
  let s = 1224, few = 0, twice = 0;
  Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  try {
    for (let r = 0; r < n / 10; r++) {
      const round = new Set();
      for (let i = 0, last = null; i < 10; i++) {
        const id = pickEncounter(p, table, varied ? { visitors: true, not: last } : undefined).id;
        if (id === last) twice++;
        last = id; round.add(id); count[id] = (count[id] || 0) + 1;
      }
      if (round.size < 3) few++;
    }
  } finally { Math.random = real; }
  const guests = new Set(varied ? visitorsAt(table).map((x) => x.id) : []), far = new Set(varied ? wanderersAt(table).map((x) => x.id) : []);
  const who = Object.entries(count).map(([id, c]) => ({ id, share: c / n, visitor: guests.has(id), wanderer: far.has(id) })).sort((a, b) => b.share - a.share);
  return { table, tier, who, top: who[0].share, visitors: who.reduce((t, x) => t + (x.visitor ? x.share : 0), 0), wanderers: who.reduce((t, x) => t + (x.wanderer ? x.share : 0), 0), few: few / (n / 10), twice: twice / n };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const old = process.argv.includes('--old'), n = +process.argv.slice(2).find((a) => +a) || 20000, pc = (x) => `${Math.round(x * 100)}%`;
  console.log('place  tier      kinds  top   visitors  wanderers  under 3 kinds in 10 | who (* visitor), and how many kinds wander in');
  for (const t of PLACES) for (const tier of TIERS) {
    const r = look(t, tier, { n, varied: !old });
    console.log(`${regionTag(t).padEnd(6)} ${tier.padEnd(9)} ${String(r.who.length).padStart(3)}  ${pc(r.top).padStart(5)} ${pc(r.visitors).padStart(7)} ${pc(r.wanderers).padStart(9)} ${(r.few * 100).toFixed(1).padStart(9)}%           | ${r.who.filter((x) => !x.wanderer).map((x) => `${byId(x.id).name}${x.visitor ? '*' : ''} ${pc(x.share)}`).join(', ')}${old ? '' : `, +${r.who.filter((x) => x.wanderer).length} wanderers`}`);
  }
}
