import { test } from 'node:test';
import assert from 'node:assert/strict';
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.fetch = async () => { throw new Error('no network in tests'); };
const { canShare, wantsPack, shareWords, FAIR } = await import('../js/core/fairshare.js');
const { cardFor } = await import('../js/core/facts.js');
const { BALLS } = await import('../js/core/game.js');
const { newProfile } = await import('../js/core/store.js');
const { answer } = await import('../js/core/actions.js');

test('a pack is the division fact itself, in words', () => {
  const c = cardFor('24/6');
  assert.equal(shareWords(c), '24 berries, 6 Kaimon. How many each?');
  assert.equal(c.answer, 4);
});
test('only facts that can be shared, only easy Kaimon, never at the start, at most two a round', () => {
  assert.ok(canShare('24/6') && canShare('4/2'));
  assert.ok(!canShare('6/1') && !canShare('6/6') && !canShare('6x4'));
  const at = (o, r = () => 0) => wantsPack({ fact: '24/6', species: { rarity: 'common' }, n: 5, had: 0, ...o }, r);
  assert.equal(at({}), true);
  assert.equal(at({ n: 1 }), false);
  assert.equal(at({ had: FAIR.perRound }), false);
  assert.equal(at({ species: { rarity: 'rare' } }), false);
  assert.equal(at({}, () => 0.5), false);
});
test('the bonus XP rides on the answer, and the Split Ball is never a ball you own', () => {
  const p = newProfile('Test'), q = newProfile('Test');
  const a = answer(p, '24/6', true, 2000, 'pad'), b = answer(q, '24/6', true, 2000, 'pad', null, { xp: FAIR.xp });
  assert.equal(b.xp, a.xp + FAIR.xp);
  assert.equal(q.xp, p.xp + FAIR.xp);
  assert.equal(answer(q, '24/6', false, 2000, 'pad', null, { xp: FAIR.xp }).xp, 0);
  assert.ok(!BALLS.split);
});
