// The 2.0 welcome: who gets it, and what would be lost if the app were removed.
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SINCE, addressToOpen, backupSig, iconPlan, listNames, lossText, needsPin, older, planFresh, planWelcome, syncHelps, trainerSafety } from '../js/core/welcome2.js';

const T = (id, over = {}) => ({ id, name: id.toUpperCase(), family: false, outbox: [], stats: { answers: 50, correct: 40 }, xp: 480, dex: { kaimo: { caught: 1 } }, trophies: [], pals: {}, ...over });
const SYNC = { signedIn: true, lastSync: 1000, error: null }, OFF = { signedIn: false, lastSync: 0, error: null };
const proven = (ps) => Object.fromEntries(ps.map((p) => [p.id, backupSig(p)]));
// Everyone here was just compared with the family log, unless a test says otherwise.
const plan = (profiles, sync = SYNC, over = {}) => iconPlan({ platform: 'iphone', profiles, sync, backups: {}, proofs: proven(profiles), ...over });
const why = (pl) => pl.lost.map((t) => [t.name, t.why]);

import { SHORT_TEXT } from '../js/core/urls.js';

// ---------- who gets the welcome ----------
test('only trainers who had played before 2.0 get it, whichever version they came from', () => {
  const ps = [T('a'), T('b', { stats: { answers: 0 } })];
  for (const prev of ['0.4.9', '1.2.3', '1.10.0', null]) assert.deepEqual(planWelcome({ version: '2.0.0', prev, saved: null, profiles: ps }), { due: ['a'] }, String(prev));
  assert.deepEqual(planWelcome({ version: '2.1.3', prev: '1.2.3', saved: null, profiles: ps }), { due: ['a'] }); // skipped 2.0
});
test('new players, new devices and 2.0 devices never get it', () => {
  assert.equal(planWelcome({ version: '2.0.0', prev: null, saved: null, profiles: [] }), null);
  assert.equal(planWelcome({ version: '2.0.1', prev: '2.0.0', saved: null, profiles: [T('a')] }), null);
  assert.equal(planWelcome({ version: '1.2.3', prev: '1.2.2', saved: null, profiles: [T('a')] }), null); // not out yet
});
test('what was decided stays: a trainer made later is not added, a seen one is not asked again', () => {
  assert.deepEqual(planWelcome({ version: '2.0.0', prev: '2.0.0', saved: { due: ['a'] }, profiles: [T('a'), T('new')] }), { due: ['a'] });
  assert.deepEqual(planWelcome({ version: '2.0.0', prev: '1.2.3', saved: { due: [] }, profiles: [T('a')] }), { due: [] });
});
test('the 2.1 card: only devices that already ran 2.0, once, and never on top of the welcome', () => {
  const ps = [T('a'), T('b', { stats: { answers: 0 } }), T('c')], f = (o) => planFresh({ version: '2.1.0', prev: '2.0.1', saved: null, profiles: ps, welcome: null, ...o });
  assert.deepEqual(f({}), { due: ['a', 'c'] });
  assert.deepEqual(f({ prev: '2.0.0', version: '2.2.0' }), { due: ['a', 'c'] }); // skipped 2.1.0
  assert.deepEqual(f({ welcome: { due: ['c'] } }), { due: ['a'] }); // c still has the whole welcome coming, with this news in it
  for (const prev of ['1.2.3', '2.1.0', '2.1.4', null]) assert.equal(f({ prev }), null, String(prev));
  assert.equal(f({ version: '2.0.1', prev: '2.0.0' }), null);
  assert.deepEqual(f({ prev: '2.1.0', saved: { due: [] } }), { due: [] });
});
test('versions compare by number', () => {
  assert.ok(older('1.10.0', SINCE)); assert.ok(older('1.9.0', '1.10.0')); assert.ok(!older('2.0.0', '2.0.0')); assert.ok(!older('2.0.1', '2.0.0'));
});

// ---------- who would be lost ----------
test('a guest is lost, signed in or not', () => {
  assert.deepEqual(why(plan([T('a')], OFF)), [['A', 'device']]);
  assert.deepEqual(why(plan([T('a')], SYNC)), [['A', 'device']]);
  assert.equal(plan([T('a')]).kind, 'first');
});
test('synced and fully sent is safe', () => {
  const pl = plan([T('a', { family: true })]);
  assert.equal(pl.kind, 'steps');
  assert.deepEqual(pl.trainers.map((t) => t.by), ['sync']);
});
test('synced with a waiting outbox is not safe', () => {
  assert.deepEqual(why(plan([T('a', { family: true, outbox: [{ id: 'e1' }] })])), [['A', 'waiting']]);
});
test('sync that never finished, failed last time or has an unconfirmed first upload is not safe', () => {
  const a = T('a', { family: true });
  assert.equal(plan([a], { ...SYNC, lastSync: 0 }).kind, 'first');
  assert.equal(plan([a], { ...SYNC, error: 'Error 500' }).kind, 'first');
  assert.equal(plan([{ ...a, firstSnap: 'e1' }]).kind, 'first');
});
test('a family trainer on a signed-out device is not safe', () => {
  assert.deepEqual(why(plan([T('a', { family: true })], OFF)), [['A', 'signedout']]);
});
test('two trainers, one not synced: only that one is named, and the steps stay away', () => {
  const pl = plan([T('a', { family: true }), T('b')]);
  assert.equal(pl.kind, 'first');
  assert.deepEqual(why(pl), [['B', 'device']]);
});
test('Times Two friends are lost with a host that is not safe, and removed friends are not named', () => {
  const pals = { x: { id: 'x', n: 'Leo' }, y: { id: 'y', n: 'Mia' }, z: { id: 'z', n: 'Old', gone: 1 } };
  const [t] = plan([T('a', { pals })]).lost;
  assert.deepEqual(t.friends, ['Leo', 'Mia']);
  assert.match(lossText(t), /only on this device.*Leo and Mia/);
  assert.deepEqual(plan([T('a', { pals, family: true, outbox: [{}] })]).lost[0].friends, ['Leo', 'Mia']);
  assert.equal(plan([T('a', { pals, family: true })]).kind, 'steps');
});
test('stamp notes and photos never sync, so they need a backup code', () => {
  const a = T('a', { family: true, trophies: [{ t: 1, note: 'Quiz' }], pals: { x: { id: 'x', n: 'Leo' } } });
  const pl = plan([a]);
  assert.deepEqual(why(pl), [['A', 'stamps']]);
  assert.deepEqual(pl.lost[0].friends, []);
  assert.equal(plan([a], SYNC, { backups: { a: backupSig(a) } }).kind, 'steps');
});
test('a saved backup code counts until the trainer plays on', () => {
  const a = T('a', { pals: { x: { id: 'x', n: 'Leo', facts: {}, dex: {} } } }), backups = { a: backupSig(a) };
  assert.deepEqual(trainerSafety(a, OFF, { backups }), { id: 'a', name: 'A', friends: [], safe: true, by: 'code' });
  const later = [{ stats: { answers: 51, correct: 40 } }, { dex: { kaimo: { caught: 2 } } }, { trophies: [{ t: 1 }] }, { xp: 500 },
    { pals: { x: { id: 'x', n: 'Leo', facts: { '2x2': { a: 1 } }, dex: {} } } }, { pals: { ...a.pals, y: { id: 'y', n: 'Mia' } } }];
  for (const more of later) assert.equal(trainerSafety({ ...a, ...more }, OFF, { backups }).safe, false, JSON.stringify(more));
  assert.equal(trainerSafety(T('b'), OFF, { backups }).safe, false); // someone else's code
});
test('synced but not compared with the family log, or not since the last play, is not safe', () => {
  const a = T('a', { family: true });
  assert.deepEqual(why(plan([a], SYNC, { proofs: {} })), [['A', 'unproven']]);
  assert.deepEqual(why(plan([{ ...a, stats: { answers: 51, correct: 41 } }], SYNC, { proofs: proven([a]) })), [['A', 'unproven']]);
});
test('a marked trainer is never safe by family sync, only by a fresh code', () => {
  const a = T('a', { family: true, pals: { x: { id: 'x', n: 'Leo', facts: {}, dex: {} } } }), marks = { a: 'full' };
  const pl = plan([a], SYNC, { marks });
  assert.deepEqual(why(pl), [['A', 'marked']]); assert.deepEqual(pl.lost[0].friends, ['Leo']); assert.equal(syncHelps(pl.lost[0]), false);
  assert.equal(plan([a], SYNC, { marks, backups: proven([a]) }).kind, 'steps');
  assert.equal(plan([{ ...a, xp: 999 }], SYNC, { marks, backups: proven([a]) }).kind, 'first');
});
test('the address to open: the easy one on the live game, this page anywhere else', () => {
  assert.equal(addressToOpen({ live: true, host: 'brwilliams88.github.io', path: '/kaimon-multiply/', easy: SHORT_TEXT }), 'playkaimon.com');
  assert.equal(addressToOpen({ live: false, host: 'test.example', path: '/index.html', easy: SHORT_TEXT }), 'test.example');
  assert.equal(addressToOpen({ live: false, host: 'test.example', path: '/copy/', easy: SHORT_TEXT }), 'test.example/copy');
});
test('no trainers at all: nothing to lose', () => assert.equal(plan([], OFF).kind, 'steps'));

// ---------- platforms and the PIN ----------
test('only iPhone and iPad ever hear about removing the app', () => {
  for (const platform of ['iphone', 'ipad']) {
    assert.equal(plan([T('a')], OFF, { platform }).kind, 'first');
    assert.equal(plan([T('a', { family: true })], SYNC, { platform }).kind, 'steps');
  }
  for (const platform of ['android', 'chromebook', 'computer']) for (const p of [T('a'), T('a', { family: true })]) assert.equal(plan([p], SYNC, { platform }).kind, 'auto');
});
test('the parent PIN is asked when one is set, unless it was just typed', () => {
  assert.equal(needsPin({ hasPin: true, unlocked: false }), true);
  assert.equal(needsPin({ hasPin: true, unlocked: true }), false);
  assert.equal(needsPin({ hasPin: false, unlocked: false }), false);
});
test('names read naturally', () => assert.deepEqual([[], ['A'], ['A', 'B'], ['A', 'B', 'C']].map(listNames), ['', 'A', 'A and B', 'A, B and C']));

test('the welcome has no typed division sign, no em dash and no name from a kid', () => {
  for (const f of ['js/core/welcome2.js', 'js/ui/welcome2.js', 'js/ui/iconNotice.js', 'css/welcome2.css']) {
    const src = readFileSync(new URL('../' + f, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /\u2014|Maxwell|Sebby/, f);
    assert.doesNotMatch(src.replace(/door\('div', '÷'/, ''), /÷/, f); // that one goes through signHTML
  }
});
