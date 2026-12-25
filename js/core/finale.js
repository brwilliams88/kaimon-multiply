// The finale at Papa's second gym (battle kind 'dboss', played alone). Two halves:
//
//   first half    his two big Kaimon, then Halfzilla. ÷ cards, as in any Dividia battle.
//   second half   when Halfzilla first drops to half its HP it gets its second wind. From
//                 then on the cards are whole fact families: × and ÷ together, the
//                 trainer's own (familyDealer in mossy.js). Then it splits in two, then four.
//   Final rep     the four small ones go down together with one right answer.
//
// battle.js in js/ui asks opp.finale for all of it. No other battle has one, and Gym Rush
// and two-device play never come here. Nothing about it is saved: the battle, the badge and
// the prizes are recorded as they always were.
import { familyDealer } from './mossy.js';
import { trickFor } from './facts.js';

const BOSS = 2; // Halfzilla's place in the team (battle.js papa2)
// How long it lasts: 9 or 10 right answers with none wrong. Each one takes at most cap and at least floor of
// a Kaimon's HP, so a Mega form or Kairo can't end it in 5 cards and a slow, careful kid
// isn't stuck. wind: Halfzilla after its second wind. small: the two halves.
export const SHARE = { big: { cap: 0.5, floor: 0.45 }, wind: { cap: 0.25, floor: 0.2 }, small: { cap: 0.5, floor: 0.5 } };
const STRIKE = 2; // a Split Strike may take twice as much
// Misses never drag it out. A Kaimon that was just hit is fired up: the next right answer
// hits half as hard again for each miss in a row before it. And from the third miss on, his
// team is worn out and every right answer knocks one down (or gets Halfzilla to its half).
export const FIRED = 0.5, WORN = { misses: 3, up: 2 };
// In the second half a miss costs a little more HP: Halfzilla means it now.
export const WIND_BACK = 16;

// Has Halfzilla just got its second wind? once: it already had it.
export const secondWindNow = (foeIndex, foe, once) => !once && foeIndex === BOSS && foe.hp > 0 && foe.hp <= foe.max / 2;
// Is the next right answer the last one? (The four small ones always go down together.)
export const isFinalRep = (opp, foeIndex) => foeIndex === opp.team.length - 1;
// What one right answer takes. dmg: the hit from attack() and splitHit().
//   wind: the second half has begun. row: misses just before it. total: misses so far.
export function finaleHit(opp, foeIndex, dmg, { wind = false, row = 0, total = row, strike = false } = {}) {
  const foe = opp.team[foeIndex];
  if (isFinalRep(opp, foeIndex)) return Math.max(foe.hp, dmg);
  const fire = 1 + FIRED * row + (total >= WORN.misses ? WORN.up : 0), up = fire * (strike ? STRIKE : 1);
  const { cap, floor } = foeIndex < BOSS ? SHARE.big : foeIndex > BOSS ? SHARE.small : wind ? SHARE.wind : SHARE.big;
  const hit = Math.min(Math.ceil(foe.max * cap * up), Math.max(Math.ceil(foe.max * floor * fire), Math.round(dmg * fire)));
  return Math.max(1, foeIndex === BOSS && !wind ? Math.min(hit, foe.hp - Math.ceil(foe.max * 0.25)) : hit); // Halfzilla always lives to get its second wind
}
export const finaleCards = familyDealer;

// Boss Papa when Halfzilla gets up again. Short: it is on screen for under two seconds.
export const WIND_LINES = [
  'Warm-up is over. Time for the second half!',
  'You did one squat. We do two!',
  'Half down? That is just leg day!',
  'He is not tired. He is only half tired!',
  'Rest day is over, Halfzilla. Lift!',
];
// After a loss: one real tip, about the card that was missed the most.
export const PAPA_TIP = 'I win! But I will share one thing.';
export function lossLine(missed = []) {
  const n = {};
  for (const id of missed) n[id] = (n[id] || 0) + 1;
  const id = missed.length ? [...new Set(missed)].sort((a, b) => n[b] - n[a] || missed.lastIndexOf(b) - missed.lastIndexOf(a))[0] : null;
  return id ? `${PAPA_TIP} ${trickFor(id)} Now go again!` : `${PAPA_TIP} You were close. Now go again!`;
}
