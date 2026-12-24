// Unit tests for multiply, divide and missing-number facts (js/core/facts.js).
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { golden, seeded } from './fixtures/golden.mjs';

const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };

const F = await import('../js/core/facts.js');
const { newProfile, today } = await import('../js/core/store.js');
const { regionsOf } = await import('../js/core/lands.js');
const DAY = 86400000;
const goldRec = () => ({ a: 10, c: 10, ms: 20000, days: Array.from({ length: 10 }, (_, i) => today(Date.now() - (i + 2) * DAY)), fastDays: Array.from({ length: 10 }, (_, i) => today(Date.now() - (i + 2) * DAY)), lastMiss: 0 });

test('Multara is exactly as it was in v1.2.2: levels, cards, quests, battles', async () => {
  const was = JSON.parse(readFileSync(new URL('./fixtures/multiply-golden.json', import.meta.url), 'utf8'));
  const now = JSON.parse(JSON.stringify(await golden(new URL('..', import.meta.url).pathname.replace(/\/$/, ''))));
  for (const who of Object.keys(was)) for (const k of Object.keys(was[who])) assert.deepEqual(now[who][k], was[who][k], `${who}: ${k}`);
});

test('parseFactId: both kinds of fact', () => {
  assert.deepEqual(F.parseFactId('42/6'), { id: '42/6', op: 'div', a: 42, b: 6, answer: 7, left: 42, sym: '÷', right: 6, region: 'd6', table: 'd6', family: [6, 7, 42] });
  assert.deepEqual(F.parseFactId('6x7'), { id: '6x7', op: 'mul', a: 6, b: 7, answer: 42, left: 6, sym: '×', right: 7, region: 'm6', table: 6, family: [6, 7, 42] });
  assert.equal(F.factTextFull('42/6'), '42 ÷ 6 = 7');
  assert.equal(F.factText('6x7'), '6 × 7');
  assert.deepEqual(F.twinsOf('42/6'), ['6x7', '7x6']);
  assert.equal(F.partnerFact('42/6'), '42/7');
  assert.equal(F.partnerFact('36/6'), null);
  assert.equal(F.partnerFact('3x7'), '7x3');
});

test('100 divide facts: whole answers 1 to 10, each in the region it divides by', () => {
  const all = F.factsForLand('div');
  assert.equal(new Set(all).size, 100);
  for (const r of regionsOf('div')) {
    const ids = F.factsForRegion(r.key);
    assert.deepEqual(ids.map(F.answerOf), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    for (const id of ids) assert.equal(F.tableOfFact(id), r.key);
  }
  assert.deepEqual(F.factsForRegion('m3'), F.factsForTables([3]));
  assert.deepEqual(F.factsForLand('div', ['d2']), F.factsForRegion('d2'));
  assert.deepEqual(F.factsForRegion('nope'), []);
});

test('divide levels are their own records and never touch multiply', () => {
  const p = newProfile('Kai', 0);
  for (let i = 0; i < 12; i++) F.applyAnswer(p, '42/6', true, 1500, Date.now() - i * DAY);
  assert.equal(F.levelOf(p.facts['42/6']), 'gold');
  assert.equal(p.facts['6x7'], undefined);
  assert.equal(F.countAtLeast(p, 'gold'), 0);
  assert.equal(F.countAtLeast(p, 'gold', 'div'), 1);
  assert.equal(F.tableTier(p, 'd6'), null);
  for (const id of F.factsForRegion('d6')) p.facts[id] = goldRec();
  assert.equal(F.tableTier(p, 'd6'), 'gold');
  assert.equal(F.tableTier(p, 6), null);
});

test('smart start: divide facts with a Gold multiply twin come in first', () => {
  const p = newProfile('Kai', 0), real = Math.random;
  p.facts['9x8'] = goldRec(); p.facts['7x6'] = goldRec();
  assert.equal(F.cardKind(p, '72/8'), 'easy');
  assert.equal(F.cardKind(p, '42/6'), 'easy');
  assert.equal(F.cardKind(p, '6/3'), 'new');
  Math.random = seeded(3);
  try {
    const S = { recent: [], requeue: [] }, got = [];
    for (let n = 0; n < 4; n++) { const id = F.pickNext(p, F.factsForLand('div'), S.recent, S.requeue, n); got.push(id); S.recent.push(id); p.facts[id] = { a: 1, c: 1, ms: 2000, days: [today()], fastDays: [today()], lastMiss: 0 }; }
    assert.deepEqual([...got].sort(), ['42/6', '42/7', '72/8', '72/9']);
  } finally { Math.random = real; }
  assert.equal(F.suggestedTables(p, 'div').length, 10);
  assert.ok(F.suggestedTables(p, 'div').every((t) => /^d\d+$/.test(t)));
});

test('a missed divide card comes back, and a round works end to end', () => {
  const p = newProfile('Kai', 0), pool = F.factsForRegion('d4');
  const S = { n: 0, recent: [], requeue: [] };
  const first = F.pickNext(p, pool, [], S.requeue, 0);
  F.applyAnswer(p, first, false, 2000, Date.now()); F.onAnswer(S, first, false);
  const later = [];
  for (S.n = 1; S.n < 15; S.n++) { const id = F.pickNext(p, pool, later.slice(-3), S.requeue, S.n); later.push(id); F.applyAnswer(p, id, true, 2000, Date.now()); F.onAnswer(S, id, true); }
  assert.ok(later.slice(0, 5).includes(first));
  assert.ok(later.every((id) => pool.includes(id)));
  assert.deepEqual(F.trickyFacts(p, ['d4']), [first]);
});

test('teaching a divide fact: the family, counting up, and the missing number', () => {
  assert.equal(F.missingLine('42/6'), '6 × ? = 42');
  assert.equal(F.trickFor('42/6'), 'Think 6 × ? = 42. 6 × 7 = 42, so 42 ÷ 6 = 7.');
  assert.deepEqual(F.hintLadder('42/6'), [6, 12, 18, 24, 30, 36, 42]);
  assert.equal(F.trickSplit('42/6').total, 42);
  assert.equal(F.turnaroundHint({ facts: { '42/7': goldRec() } }, '42/6'), null);
  for (const id of F.factsForLand('div')) assert.ok(!/NaN|undefined|\u2014/.test(F.trickFor(id) + F.askWords(F.cardFor(id))));
});

test('missing-number cards ask a multiply fact and hide one of its numbers', () => {
  assert.deepEqual([F.cardFor('6x7', 'b').answer, F.cardFor('6x7', 'a').answer, F.cardFor('6x7').answer], [7, 6, 42]);
  assert.equal(F.cardFor('6x7', 'b').total, 42);
  assert.equal(F.askWords(F.cardFor('6x7', 'b')), '6 times what is 42?');
  assert.equal(F.askWords(F.cardFor('6x7', 'a')), 'What times 7 is 42?');
  assert.equal(F.askWords(F.cardFor('6x7')), 'What is 6 times 7?');
  assert.equal(F.askWords(F.cardFor('42/6')), 'What is 42 divided by 6?');
  assert.equal(F.tellWords(F.cardFor('6x7', 'a')), '6 times 7 is 42');
  for (const id of F.factsForLand('mul')) { const c = F.cardFor(id, F.MISS); assert.ok(c.ask === 'a' || c.ask === 'b'); assert.ok(c.answer >= 1 && c.answer <= 10); }
  assert.equal(F.cardFor('42/6', 'b').ask, null, 'only multiply facts have a missing-number card');
});

test('answer events: divide and missing-number cards are saved so older versions stay safe', async () => {
  const { answer, apply } = await import('../js/core/actions.js');
  const { applySnapshot } = await import('../js/core/sync.js');
  const { dayTally } = await import('../js/core/lands.js');
  const p = newProfile('Kai', 0); p.starter = 'kaimo'; p.family = true;
  answer(p, '42/6', true, 2000, 'pad');
  answer(p, '6x7', true, 2000, 'pad', null, { ask: F.MISS });
  answer(p, '42/6', false, 2000, 'pad');
  const [div, miss] = p.outbox.map((e) => e.d);
  assert.equal(miss.f, '6x7');
  assert.equal(miss.q, 'miss');
  assert.equal(div.q, undefined);
  for (const e of p.outbox) assert.equal(typeof e.d.x, 'number', 'd.x is XP on every device');
  assert.equal(p.facts['6x7'].c, 1);
  assert.equal(p.facts['42/7'], undefined);
  const day = p.play[today()];
  assert.deepEqual(day.t, { 6: [1, 1] });
  assert.deepEqual(day.td, { d6: [2, 1] });
  assert.deepEqual([dayTally(day, 6), dayTally(day, 'd6'), dayTally(day, 'd1')], [[1, 1], [2, 1], [0, 0]]);
  // The same events on another device, and a snapshot, end up the same.
  const q = newProfile('Kai', 0); q.starter = 'kaimo';
  for (const e of p.outbox) apply(q, JSON.parse(JSON.stringify(e)));
  assert.deepEqual(q.facts, p.facts);
  const s = newProfile('Kai', 0); s.starter = 'kaimo';
  applySnapshot(s, JSON.parse(JSON.stringify({ facts: p.facts, play: p.play })));
  assert.deepEqual(s.play[today()].td, { d6: [2, 1] });
});
