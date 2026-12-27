// Fry, drawn by Kai: a sea dragon that shoots french fries out of its mouth, with four more
// on the tip of its tail.
//
//   finding it   every visit to a little island turns up one french fry (islets.js). After
//                four, there are four fries sticking out of the sand at the next low tide.
//                They are the tip of its tail.
//   the battle   a big wild battle (battle.js). Every card is from the 10s, times and
//                division, because Kai's page says "found in 10 table". Now and then a
//                number is missing. Winning catches it. Losing costs nothing: it is still
//                there while the tide is low, and at the next one.
//   after that   four more fries bring another Fry, and 1 in 8 is a shiny one (the sweet
//                potato kind). Fry grows into Crunchfry like any other Kaimon: by level.
//
// Saved as a wild battle, a normal catch and one empty claim, 'sea:fry:<day>' (islets.js).
import { byId } from '../data/creatures.js';
import { today } from './store.js';
import { factsForTables, parseFactId, cardFor, missCard, pickNext } from './facts.js';
import { arrivalLevel } from './levels.js';
import { grant } from './items.js';
import { evenHits } from './glitcher.js';
import { fryKey, fryWhen, SHINY } from './islets.js';

export const FRY = 'fry';
export const CRUNCHFRY = 'crunchfry';
export const MISSING_EVERY = 4; // every fourth card has a number missing

// Everything with a 10 in it: 7 × 10, 10 × 7, 70 ÷ 10 and 70 ÷ 7. Division only
// for a trainer who has tried it, and facts with a 1 only when there is little else.
export function tensPool(p) {
  const div = Object.keys(p.facts || {}).some((id) => id.includes('/') && p.facts[id].a);
  const all = [...factsForTables([10]), ...(div ? factsForTables(['d10']) : [])];
  const no1 = all.filter((id) => !parseFactId(id).family.slice(0, 2).includes(1));
  return no1.length >= 8 ? no1 : all;
}
export function tensDealer(p) {
  const pool = tensPool(p);
  return (S) => {
    const id = pickNext(p, pool, S.recent, S.requeue, S.n);
    return S.n % MISSING_EVERY === MISSING_EVERY - 1 ? missCard(id) : cardFor(id);
  };
}
export const caughtFry = (p, now = Date.now()) => grant(p, fryKey(today(now)), []);
export const fryAgain = (p, now = Date.now()) => (fryWhen(p, now) === 'now' ? 'The tide is still low, so you can try again right away.' : `Look for the four fries ${fryWhen(p, now)}.`);

// The HP Kai gave it, and hits to match: still 7 to 10 right answers for any Buddy.
function kaisHP(p, species) {
  const { hp, soften } = evenHits(p, species, [7, 10]), up = species.cardHP / hp;
  return { hp: species.cardHP, soften: (dmg) => Math.ceil(soften(dmg) * up) };
}
// What battle.js needs for it (wild.big there).
export function fryBattle(p, now = Date.now()) {
  const species = byId(FRY);
  return {
    species, lv: arrivalLevel(p, species), table: null,
    big: {
      ...kaisHP(p, species), deal: tensDealer(p), type: 'fire', scene: 'islet-bar', alone: true, music: true,
      attack: 'Burning Fries', luck: SHINY, caught: () => caughtFry(p),
      hello: 'Fry wants its fries back!', call: 'Fry!', sub: 'Every card is from the 10s',
      worn: 'Fry is out of fries. Throw a ball!',
      gone: 'Fry dove under the sand', goneLine: `It took its fries along. ${fryAgain(p, now)}`,
      leave: `It dives back under the sand. ${fryAgain(p, now)} Your answers still count.`,
    },
  };
}
