// Test trainers and "Pretend it is tomorrow" on a private test copy.
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
globalThis.location = { hostname: 'kaimon-preview.example', search: '', hash: '' };
globalThis.fetch = async () => { throw new Error('no network in tests'); };

const E = await import('../js/core/env.js');
const St = await import('../js/core/store.js');
const T = await import('../js/core/testTrainers.js');
const A = await import('../js/core/actions.js');
const I = await import('../js/core/isle.js');
const B = await import('../js/core/battle.js');
const X = await import('../js/core/extras.js');
const G = await import('../js/core/game.js');
const L = await import('../js/core/legends.js');
const { catchUp, needsCatchUp } = await import('../js/core/catchup.js');
const { claimRewards } = await import('../js/core/quests.js');
const { claimGymCrystals } = await import('../js/core/megas.js');
const { papaJoins } = await import('../js/core/papaJoin.js');
const { hatCheck } = await import('../js/core/wardrobe.js');

// badges: [Multara, Dividia]. cave: [doors open, door ready now].
const EXPECT = {
  new: { badges: [0, 0], papa: false, papa2: false, cave: [0, 1], dex: 0 },
  half: { badges: [5, 0], papa: false, papa2: false, cave: [0, 1], dex: 11 },
  mul: { badges: [10, 0], papa: true, papa2: false, cave: [0, 1], dex: 14 },
  div: { badges: [10, 6], papa: true, papa2: false, cave: [0, 1], dex: 21 },
  papa2: { badges: [10, 10], papa: true, papa2: false, cave: [0, 1], dex: 25 },
  done: { badges: [10, 10], papa: true, papa2: true, cave: [0, 1], dex: 28 },
  cave3: { badges: [10, 10], papa: true, papa2: true, cave: [2, 3], dex: 28 },
  cave5: { badges: [10, 10], papa: true, papa2: true, cave: [4, 5], dex: 28 },
  xy: { badges: [10, 10], papa: true, papa2: true, cave: [5, null], dex: 29 },
  nz1: { badges: [10, 2], papa: true, papa2: false, cave: [0, 1], dex: 17 },
  mossy: { badges: [10, 2], papa: true, papa2: false, cave: [0, 1], dex: 17 },
  glitch: { badges: [5, 0], papa: false, papa2: false, cave: [0, 1], dex: 11 },
  fry: { badges: [10, 2], papa: true, papa2: false, cave: [0, 1], dex: 17 },
  crunch: { badges: [10, 2], papa: true, papa2: false, cave: [0, 1], dex: 18 },
  rock: { badges: [10, 6], papa: true, papa2: false, cave: [0, 1], dex: 21 },
  slip: { badges: [10, 6], papa: true, papa2: false, cave: [0, 1], dex: 22 },
  nz3: { badges: [10, 2], papa: true, papa2: false, cave: [0, 1], dex: 17 },
};

test('every test trainer loads through the game\u2019s own load and shows what it says', async () => {
  const mine = St.addProfile(St.newProfile('Test: New', 0, 'p-mine')); // same name, not a test trainer
  for (const { key, name } of T.TEST_TRAINERS) {
    const made = T.addTestTrainer(key);
    assert.equal(St.active().id, made.id, key);
    // A second copy of the store reads the save back, as a fresh start would.
    const fresh = await import('../js/core/store.js?load=' + key);
    const p = fresh.profileById(made.id);
    assert.ok(p, key + ' was saved');
    assert.equal(p.name, name);
    assert.ok(name.length <= 16, name);
    const want = EXPECT[key];
    assert.deepEqual([X.badgesWon(p), B.divBadges(p).length], want.badges, key);
    assert.equal(X.papaWon(p), want.papa, key);
    assert.equal(B.papa2Won(p), want.papa2, key);
    assert.equal(I.isleOpen(p), want.papa2, key);
    const cave = I.caveState(p);
    assert.deepEqual([cave.cleared, cave.ready], want.cave, key);
    assert.equal(G.dexCounts(p).caught, want.dex, key);
    assert.ok(Object.values(I.chamberDays(p)).every((d) => d < St.today()), key + ': past days');
    assert.deepEqual(p.outbox, [], key);
    assert.equal(p.family, false);
    // The app's catch-up steps change nothing that matters.
    assert.equal(needsCatchUp(p), false);
    const look = () => JSON.stringify([p.battles, p.dex, p.facts, I.chamberDays(p)]);
    const before = look();
    catchUp(p, [], { applyOne: A.apply });
    assert.deepEqual(papaJoins(p), [], key);
    A.evolveReady(p); claimGymCrystals(p); hatCheck(p);
    assert.equal(look(), before, key);
    assert.deepEqual(claimRewards(p), [], key + ': no pile of prizes on Home');
    St.importBackup(St.exportBackup()); // the backup code check accepts it too
  }
  assert.equal(St.allProfiles().length, T.TEST_TRAINERS.length + 1);
  assert.equal(St.profileById('p-mine'), mine);
});

test('the details each one is for', () => {
  const p = (k) => T.addTestTrainer(k);
  assert.equal(p('new').starter, null);
  assert.equal(B.teamMons(p('half'))[0].level, 12);
  const mul = p('mul');
  assert.equal(mul.dex.mythic.caught, 1);
  assert.equal(mul.tips['div-story'], undefined);
  assert.equal(B.rivalReady(p('div')), 6, 'Maxbetter waits at 6 badges');
  assert.equal(L.storyNext(p('done'), 'div'), 'map', 'the torn map story is still to come');
  assert.equal(L.storyNext(p('cave3'), 'div'), null);
  assert.equal(I.caveState(p('cave5')).ready, I.LAST);
  const xy = p('xy');
  assert.equal(I.birdCaught(xy), true);
  assert.equal(I.caveState(xy).dailyReady, true);
});

test('adding one again replaces only that one', () => {
  const ids = () => St.allProfiles().map((p) => p.id);
  const before = ids().filter((id) => !id.startsWith('test-cave3-'));
  const again = T.addTestTrainer('cave3', Date.now() + 1000);
  assert.deepEqual(ids().filter((id) => !id.startsWith('test-cave3-')), before);
  assert.deepEqual(ids().filter((id) => id.startsWith('test-cave3-')), [again.id]);
});

test('pretend it is tomorrow opens the next door, and back to today undoes it', () => {
  const p = T.addTestTrainer('cave3');
  const now = St.today();
  assert.equal(I.clearChamber(p, 3), true);
  assert.equal(I.caveState(p).resting, true);
  E.setDayOffset(1);
  assert.notEqual(St.today(), now);
  assert.equal(I.caveState(p).ready, 4);
  assert.match(E.previewBanner(), /Test day \+1.*Back to today/);
  E.setDayOffset(0);
  assert.equal(St.today(), now);
  assert.doesNotMatch(E.previewBanner(), /Test day/);
});
