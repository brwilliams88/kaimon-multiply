// Mossyshark, drawn by Kai: a giant old shark with an island on its back. It lives in the
// sea between the two lands and follows the S.S. Equals.
//
//   now and then   a crossing shows a far-off island with a fin (that counts as seen)
//   10 paid fares  it comes up beside the ship: a flashcard battle, and winning catches it
//   lost, or left  it dives, and comes back up on the next paid fare
//
// A paid fare is a fare card that was answered, right or wrong. Skipping never counts. A
// fare's answer looks like any other answer in the log, so each paid fare also leaves an
// empty prize claim (items.js grant): 'fare:<day>:<land sailed to>'. The day is in the key,
// so every device ends up with the same count in any order, and a fare paid on two devices
// the same day counts once. A version that doesn't know the key keeps it and does nothing.
// The battle is saved as a wild battle and a normal catch.
import { byId } from '../data/creatures.js';
import { today } from './store.js';
import { landOfFact, tablesFor } from './lands.js';
import { factsForTables, parseFactId, divId, twinsOf, cardFor, pickNext } from './facts.js';
import { arrivalLevel } from './levels.js';
import { grant } from './items.js';
import { evenHits } from './glitcher.js';

export const MOSSY = 'mossyshark';
export const FARES = 10;      // paid fares before it comes up
const SURE_BY = 3;            // paid fares by which the far island has surely been seen
const FAR = 0.3;              // how often a crossing shows it

const KEY = /^fare:\d{4}-\d\d-\d\d:(mul|div)$/;
export const fareKey = (day, to) => `fare:${day}:${to}`;
export const payFare = (p, to, now = Date.now()) => grant(p, fareKey(today(now), to), []);
export const paidFares = (p) => Object.keys(p?.got || {}).filter((k) => KEY.test(k)).length;
export const mossyCaught = (p) => !!p?.dex?.[MOSSY]?.caught;
export const mossySeen = (p) => (p?.dex?.[MOSSY]?.seen || 0) > 0;
// Ready to come up. It does so on a crossing whose fare was paid (js/ui/mossy.js).
export const mossyNear = (p) => !!p && !mossyCaught(p) && paidFares(p) >= FARES;
// Does this crossing show the far-off island?
export function farIsland(p, r = Math.random) {
  if (!p || mossyCaught(p) || mossyNear(p)) return false;
  return !mossySeen(p) && paidFares(p) >= SURE_BY ? true : r() < FAR;
}
// The quiet line on the fare card, once the island has been seen. null: say nothing.
export function mossyTease(p) {
  if (!p || !mossySeen(p) || mossyCaught(p)) return null;
  const n = Math.min(FARES, paidFares(p));
  return n >= FARES ? { line: 'Something big is right under the ship...', n } : { line: 'Something big is following the ship...', n };
}

// ---------- the battle ----------
// Fact families: a card, then its twin from the other land (6 × 7, then 42 ÷ 6).
export function familyDealer(p) {
  const on = new Set([...factsForTables(tablesFor(p, 'mul')), ...factsForTables(tablesFor(p, 'div'))]);
  const tried = [...on].filter((id) => p.facts[id]?.a);
  const no1 = tried.filter((id) => !parseFactId(id).family.slice(0, 2).includes(1));
  const pool = no1.length >= 8 ? no1 : tried.length >= 8 ? tried : [...on];
  const twins = (id) => { const { a, b, answer } = parseFactId(id); return landOfFact(id) === 'div' ? twinsOf(id) : [divId(answer, a), divId(answer, b)]; };
  let twin = null;
  return (S) => {
    let id = twin;
    twin = null;
    if (!id || id === S.fact) { id = pickNext(p, pool, S.recent, S.requeue, S.n); twin = twins(id).find((t) => on.has(t)) || null; }
    return cardFor(id);
  };
}
// When it can be met again. The captain asks for a fare once a day each way, so it may not
// be today.
export const MOSSY_AGAIN = 'It comes up again at your next ferry fare. That may be tomorrow!';
// What battle.js needs for it (wild.big there).
export function mossyBattle(p) {
  const species = byId(MOSSY), lv = arrivalLevel(p, species);
  return {
    species, lv, table: null,
    big: {
      ...evenHits(p, species, [7, 10]), deal: familyDealer(p), type: 'water', scene: 'ferry', alone: true, music: true,
      hello: 'Mossyshark came up beside the ship!', call: 'Mossyshark!', sub: 'Fact families: × and ÷ together',
      worn: 'Mossyshark likes you. Throw a ball!',
      gone: 'Mossyshark dove back down', goneLine: `It is still down there. ${MOSSY_AGAIN}`,
      leave: `It dives back down. ${MOSSY_AGAIN} Your answers still count.`,
    },
  };
}
