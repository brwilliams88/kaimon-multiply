// The Missing Number Bridge and Dividia's legendaries: which cards the bridge deals, and
// who may show up on a card. XYbuddy is only ever seen here: it is caught in the Cave of X (isle.js). A legendary is always a wild battle (wild.js),
// so meeting and catching one is all answering.
import { byId } from '../data/creatures.js';
import { isleOpen, isleTold } from './isle.js';
import { tablesFor, startedLand } from './lands.js';
import { factsForTables, levelOf, levelRank, MISS } from './facts.js';
import { papa2Won } from './battle.js';

export const BRIDGE_NEED = 60; // right missing-number cards before Bridgeon shows up
const BRIDGE_MIN = 10;         // facts a bridge round has to choose from, at least

// The bridge's facts: every multiply fact this trainer knows (Bronze or better), in the
// tables a grown-up has on. Not enough of them yet: the ones they have tried, best first,
// and then the easiest of the rest.
export function bridgePool(p) {
  const all = factsForTables(tablesFor(p, 'mul'));
  const rank = (id) => levelRank(levelOf(p.facts[id]));
  const known = all.filter((id) => rank(id) >= levelRank('bronze'));
  if (known.length >= BRIDGE_MIN) return known;
  const right = (id) => (p.facts[id]?.a ? 1 + p.facts[id].c / p.facts[id].a : 0);
  const ease = (id) => { const [a, b] = id.split('x').map(Number); return a * b; };
  const rest = all.filter((id) => !known.includes(id)).sort((x, y) => right(y) - right(x) || ease(x) - ease(y));
  return [...known, ...rest.slice(0, BRIDGE_MIN - known.length)];
}
export const bridgeCount = (p) => p.bridge || 0;

const CHANCE = 1 / 20, AGAIN = 1 / 150; // on each card: before and after it is caught
// Which legendary could be near this card.
export function legendNear(p, { land, ask }) {
  if (ask === MISS && land === 'mul') return bridgeCount(p) >= BRIDGE_NEED ? 'bridgeon' : null;
  if (land !== 'div') return null;
  return papa2Won(p) ? 'dividix' : null;
}
// A legendary for this card, or null. Never rolls when none is near.
export function legendVisit(p, where, r = Math.random) {
  const id = legendNear(p, where);
  return id && r() < (p.dex[id]?.caught ? AGAIN : CHANCE) ? byId(id) : null;
}
// XYbuddy flying past over Highfive Volcano and Cloud Nine: seen, never caught here.
export function legendFlyby(p, { land, table }, r = Math.random) {
  const x = byId('xybuddy');
  if (land !== 'div' || !['d5', 'd9'].includes(table) || p.dex.xybuddy?.caught) return null;
  return r() < 1 / 60 ? x : null;
}

// ---------- the story (js/ui/story.js) ----------
export const BIRD_AFTER = 10; // division answers before the bird from the drawings flies by
export const divAnswers = (p) => Object.values(p.play || {}).reduce((n, d) => n + Object.values(d.td || {}).reduce((m, x) => m + (x[0] || 0), 0), 0);
// What Home should tell next: in Dividia 'ferry' and 'bird', and in either land 'map', once
// Boss Papa is beaten in both (the Isle of X). null: nothing. Each once per trainer.
export function storyNext(p, land) {
  if (land === 'div') {
    if (!p.tips?.['div-story']) return 'ferry';
    if (!p.tips['div-bird'] && divAnswers(p) >= BIRD_AFTER) return 'bird';
  }
  return isleOpen(p) && !isleTold(p) ? 'map' : null;
}
// Teacher K's short lesson comes before the very first division round. Paying the ferry's
// fare is not a round (startedLand).
export const needsDivLesson = (p) => !p.tips?.['div-hello'] && !startedLand(p, 'div');
