// Fair Share: in Dividia a wild Kaimon sometimes shows up as a whole pack. The card is
// still the plain division fact (24 ÷ 6): 24 berries, 6 Kaimon, how many each? A right
// answer deals the berries out and the pack always joins (one catch, plus bonus XP).
import { parseFactId } from './facts.js';

export const FAIR = {
  chance: 1 / 6, // of the cards that could be one
  first: 2,      // never on the first two cards of a round
  perRound: 2,   // at most this many in a round
  xp: 20,        // bonus XP on top of the answer's own
};

// Can this fact be a pack? 2 to 10 Kaimon, and at least 2 berries each.
export function canShare(factId) {
  const f = parseFactId(factId);
  return f?.op === 'div' && f.right >= 2 && f.right <= 10 && f.answer >= 2;
}
// Is this card a pack? n: card number in the round (from 0). had: packs so far.
export const wantsPack = ({ fact, species, n = 0, had = 0 }, r = Math.random) =>
  n >= FAIR.first && had < FAIR.perRound && ['common', 'uncommon'].includes(species?.rarity) && canShare(fact) && r() < FAIR.chance;

// The card in a sentence.
export const shareWords = (card) => `${card.left} berries, ${card.right} Kaimon. How many each?`;
