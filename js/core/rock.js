// Rock-o-dile, drawn by Maxwell: what Slip-o-croc grows into. His page says "Lv 50",
// "super legendary" and "Place: Foursquare Quarry".
//
//   meeting it    in a practice round alone, on a card from the ÷4s, once the trainer has the
//                 Square Badge. Never before the fourth ÷4 card of the round, then about 1 in
//                 6. Once a day at most, and only until the quarry's one has been caught. A
//                 miss on that card doesn't scare it off.
//   the battle    a big wild battle (battle.js). It is Lv 50 because of its stone armor: four
//                 plates, and four right answers break each one. Every right answer counts the
//                 same. Each plate that breaks takes 4 levels off and lets the Buddy catch its
//                 breath. Every card is from the 4s, times and division. 4 × 4 = 16 answers.
//   winning       it joins at Lv 34, the level it has left, and 1 in 8 is shiny.
//   losing        costs nothing. It digs back down and can come up again another day.
//   evolving      Slip-o-croc grows into it at Lv 34 as well, like any other Kaimon.
//
// Two-device play and Times Two never ask for it. Saved as a wild battle, a normal catch and
// one empty claim for the day it was met, 'rk:<day>'.
import { byId } from '../data/creatures.js';
import { today } from './store.js';
import { IS_PREVIEW } from './env.js';
import { factsForTables, parseFactId, cardFor, pickNext } from './facts.js';
import { claimed, grant } from './items.js';

export const ROCK = 'rockodile';
export const QUARRY = 'd4';
export const PLATES = 4, EACH = 4;             // four plates, four right answers each
export const ROCK_LEVELS = [50, 46, 42, 38, 34]; // with 0, 1, 2, 3 and 4 plates broken
export const HIT = 44;                         // what every right answer does
export const BREATH = 24;                      // HP the Buddy gets back when a plate breaks
export const FROM_CARD = 4, CHANCE = 1 / 6;

export const rockKey = (day) => `rk:${day}`;
// Caught in the quarry. One that grew from Slip-o-croc is not a catch, so this one still comes.
export const quarryCaught = (p) => (p?.dex?.[ROCK]?.caught || 0) > 0;
export const rockReady = (p, now = Date.now()) => !!p?.battles?.champs?.[QUARRY] && !quarryCaught(p) && !claimed(p, rockKey(today(now)));
// fours: how many ÷4 cards this round has had, this one too. It never rolls when it can't come.
export function rockComes(p, fours, r = Math.random, now = Date.now()) {
  if (!rockReady(p, now)) return false;
  if (IS_PREVIEW && String(p.id).startsWith('test-rock-')) return fours >= 2; // the test trainer (testTrainers.js)
  return fours >= FROM_CARD && r() < CHANCE;
}
export const metRock = (p, now = Date.now()) => grant(p, rockKey(today(now)), []);

// Everything with a 4 in it, times and division. The ones with a 1 are left out: too easy for Lv 50.
export const foursPool = () => factsForTables([4, QUARRY]).filter((id) => !parseFactId(id).family.slice(0, 2).includes(1));
export const foursDealer = (p) => { const pool = foursPool(); return (S) => cardFor(pickNext(p, pool, S.recent, S.requeue, S.n)); };

const MAX = PLATES * EACH * HIT;
// Plates broken so far. A wild Kaimon's HP never goes under 1 (battle.js), so 1 is all of them.
export const platesBroken = (hp) => (hp <= 1 ? PLATES : Math.floor((MAX - hp) / (HIT * EACH)));
// How much of each plate is left: [4, 4, 2, 0] and so on, the one being broken first.
export const plateParts = (hp) => {
  const right = hp <= 1 ? PLATES * EACH : Math.round((MAX - hp) / HIT);
  return Array.from({ length: PLATES }, (_, i) => EACH - Math.max(0, Math.min(EACH, right - i * EACH)));
};
// What battle.js needs for it (wild.big there).
export function rockBattle(p) {
  return {
    species: byId(ROCK), lv: ROCK_LEVELS[0], table: QUARRY,
    big: {
      hp: MAX, soften: () => HIT, deal: foursDealer(p), type: 'stone', attack: 'Four Square Slam', luck: 1 / 8,
      plates: { broken: platesBroken, parts: plateParts, levels: ROCK_LEVELS, breath: BREATH },
      hello: 'The ground shook, and Rock-o-dile climbed out!', call: 'Rock-o-dile!', sub: 'Every card is from the 4s',
      start: 'Four right answers break a plate!',
      worn: 'The armor is off. Throw a ball!',
      gone: 'Rock-o-dile dug back down', goneLine: 'It’s deep in the quarry again. Nothing is lost, and it can come up another day.',
      ran: 'dug back down', leave: 'It digs back into the quarry. It can come up again another day, and your answers still count.',
    },
  };
}
