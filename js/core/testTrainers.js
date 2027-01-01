// Ready-made trainers for a private test copy (the "Test trainers" list in Grown-ups,
// js/ui/testPanel.js). Loaded only on a preview host. Each one is built the way a real
// trainer is: by handing events to apply() in actions.js and by the game's own cave and
// gym functions, with real past days, so nothing here writes progress fields by hand.
import { IS_PREVIEW } from './env.js';
import { today, newProfile, addProfile, allProfiles, deleteProfile } from './store.js';
import { apply, evolveReady } from './actions.js';
import { factsForTables, levelOf, MISS } from './facts.js';
import { answerXP, XP } from './xp.js';
import { buddyOf, xpFor } from './levels.js';
import { regionSpecies } from './game.js';
import { claimGymCrystals } from './megas.js';
import { claimRewards } from './quests.js';
import { PAPA2_KEY, rivalKey } from './battle.js';
import { FLOORS } from './tower.js';
import { clearChamber, ISLE_BIRD, LAST } from './isle.js';
import { passLesson, LESSONS } from './nozomi.js';
import { payFare, MOSSY, FARES } from './mossy.js';
import { MYTHIC_ID } from '../data/creatures.js';

export const TEST_TRAINERS = [
  { key: 'new', label: 'Brand new', name: 'Test: New' },
  { key: 'half', label: 'Halfway through Multara', name: 'Test: Halfway' },
  { key: 'mul', label: 'Multara done, Dividia just opened', name: 'Test: Multara' },
  { key: 'div', label: 'Deep in Dividia', name: 'Test: Dividia' },
  { key: 'papa2', label: 'Papa’s second gym: ready', name: 'Test: Papa 2' },
  { key: 'done', label: 'Both lands done', name: 'Test: Both done' },
  { key: 'cave3', label: 'Cave, door 3 ready', name: 'Test: Cave 3' },
  { key: 'cave5', label: 'Cave, XYbuddy waiting', name: 'Test: XY battle' },
  { key: 'xy', label: 'XYbuddy caught', name: 'Test: XY caught' },
  { key: 'nz1', label: 'Nozomi’s lessons: start', name: 'Test: Swim start' },
  { key: 'nz3', label: 'Nozomi’s lessons: finale ready', name: 'Test: Swim tag' },
  { key: 'mossy', label: 'Mossyshark is near (9 paid fares)', name: 'Test: Mossy' },
  { key: 'fry', label: 'Fry is under the sandbar (4 fries)', name: 'Test: Fry' },
  { key: 'crunch', label: 'Fry is about to evolve', name: 'Test: Crunchfry' },
  { key: 'rock', label: 'Rock-o-dile is in the quarry (÷4s)', name: 'Test: Quarry' },
  { key: 'slip', label: 'Slip-o-croc is about to evolve', name: 'Test: Slip' },
  { key: 'glitch', label: 'Glitcher glitches in next round', name: 'Test: Glitcher' },
];

const DAY = 86400000;
const MUL = [1, 2, 10, 5, 3, 4, 6, 7, 8, 9]; // the order the game suggests learning them
const DIV = Array.from({ length: 10 }, (_, i) => 'd' + (i + 1));

// Noon on the day n days before this one.
const daysAgo = (now, n) => { const d = new Date(now - n * DAY); d.setHours(12, 0, 0, 0); return d.getTime(); };

function builder(p, now) {
  let n = 0;
  const event = (k, d, ago) => apply(p, { id: `${p.id}-${String(++n).padStart(5, '0')}`, t: daysAgo(now, ago) + n, k, d, dev: 'test' });
  const buddy = () => buddyOf(p).key;
  return {
    event,
    // Fast right answers to every fact of these tables, on `days` different days.
    practice(tables, days, from) {
      for (let day = 0; day < days; day++) {
        for (const f of factsForTables(tables)) {
          event('a', { f, ok: 1, ms: 2000, via: 'pad', x: answerXP(levelOf(p.facts[f]), true, 2000, p.settings.fastMs), b: buddy() }, from - day);
        }
        event('sess', { ms: 9 * 60000, best: 20 }, from - day);
      }
    },
    win(o, tb, ago) { event('battle', { o, tb, w: 1, b: buddy(), x: XP[o] || 0 }, ago); },
    catch(id, lv, ago) { event('catch', { n: id, s: 0, g: 0, lv }, ago); },
    // The first Kaimon of each of these regions (stage 1, or the biggest one).
    team(tables, lv, ago, big = false) {
      for (const t of tables) {
        const list = regionSpecies(t).filter((s) => !s.wildOnly).sort((a, b) => (big ? b.stage - a.stage : a.stage - b.stage));
        if (list[0]) this.catch(list[0].id, lv, ago);
      }
    },
    // Tops the Buddy up to a level, as a reward claim that gives XP.
    buddyTo(lv, ago) {
      const more = xpFor(lv) - buddyOf(p).xp;
      if (more > 0) event('prize', { r: 'test:xp', g: [['x', 'xp', more]], b: buddy() }, ago);
    },
    balls(ago) { for (const [b, count] of [['super', 8], ['mega', 5], ['legend', 2]]) event('ball', { b, n: count }, ago); },
    tips(ago, ...names) { for (const name of names) event('tip', { n: name }, ago); },
  };
}

function multaraDone(T) {
  T.practice(MUL, 5, 26);
  for (const t of MUL) T.win('champ', t, 20);
  T.team(MUL, 22, 20, true);
  T.win('boss', null, 19);
  T.catch(MYTHIC_ID, 40, 19);
}
function dividia(T, p, tables, rivals) {
  T.tips(18, 'div-story', 'div-hello', 'div-bird');
  T.catch('splitten', 8, 18);
  T.event('seen', { n: ISLE_BIRD }, 17); // it flew by in the story
  T.practice(tables, 5, 18);
  for (const t of tables) T.win('champ', t, 12);
  for (const n of rivals) T.win('champ', rivalKey(n), 12);
  T.team(tables, 28, 12, true);
  claimGymCrystals(p);
  p.land = 'div';
}
function bothDone(T, p) {
  multaraDone(T);
  dividia(T, p, DIV, [3, 6, 9]);
  T.win('champ', PAPA2_KEY, 10);
  for (const f of FLOORS) { T.win('tower', f.n, 9); T.catch(f.id, 36, 9); }
  T.buddyTo(42, 9);
}
function cave(T, p, now, doors) {
  bothDone(T, p);
  T.tips(8, 'isle-map', 'isle-hello', 'isle-lesson');
  // clearChamber keeps the game's rules: in order, one a day.
  for (let n = 1; n <= doors; n++) {
    if (n === LAST) {
      T.event('battle', { o: 'wild', tb: null, w: 1, b: buddyOf(p).key, x: 150, n: ISLE_BIRD, lv: 41, c: 0, q: MISS }, doors - n + 2);
    }
    // The door's eight cards, so the report counts that day as a day of play.
    for (const f of ['7x8', '42/6', '6x7', '56/7', '8x9', '72/8', '4x6', '24/4']) T.event('a', { f, ok: 1, ms: 3000, via: 'pad', x: 12, b: buddyOf(p).key, q: MISS }, doors - n + 1);
    T.event('sess', { ms: 3 * 60000, best: 8 }, doors - n + 1);
    clearChamber(p, n, daysAgo(now, doors - n + 1));
  }
}

const BUILD = {
  new() {},
  half(T) {
    T.tips(25, 'first');
    T.practice(MUL.slice(0, 5), 3, 14);
    for (const t of MUL.slice(0, 5)) T.win('champ', t, 8);
    T.team(MUL.slice(0, 5), 12, 8);
    T.buddyTo(12, 7);
    T.balls(7);
  },
  mul(T) { T.tips(27, 'first'); multaraDone(T); T.buddyTo(24, 15); T.balls(15); },
  div(T, p) { T.tips(27, 'first'); multaraDone(T); dividia(T, p, DIV.slice(0, 6), [3]); T.buddyTo(34, 9); T.balls(9); },
  // All ten Dividia badges, and Boss Papa there is still to come.
  papa2(T, p) { T.tips(27, 'first'); multaraDone(T); dividia(T, p, DIV, [3, 6, 9]); T.buddyTo(38, 9); T.balls(9); },
  done(T, p) { T.tips(27, 'first'); bothDone(T, p); T.balls(8); },
  cave3(T, p, now) { T.tips(27, 'first'); cave(T, p, now, 2); T.balls(8); },
  cave5(T, p, now) { T.tips(27, 'first'); cave(T, p, now, 4); T.balls(8); },
  nz1(T, p) { T.tips(27, 'first'); multaraDone(T); dividia(T, p, DIV.slice(0, 2), []); T.buddyTo(26, 9); T.balls(9); },
  nz3(T, p, now) {
    BUILD.nz1(T, p);
    T.tips(4, 'nz-hello');
    for (const { n } of LESSONS) passLesson(p, n, daysAgo(now, LESSONS.length - n + 1)); // the game's own rule: in order, one a day
  },
  // One paid fare away. The next fare card that is answered brings it up.
  mossy(T, p, now) {
    BUILD.nz1(T, p);
    for (let i = 1; i < FARES; i++) payFare(p, i % 2 ? 'div' : 'mul', daysAgo(now, Math.ceil(i / 2) + 1));
    T.event('seen', { n: MOSSY }, 4);
  },
  // Four little islands visited. The tide is always low for this one (islets.js).
  fry(T, p, now) {
    BUILD.nz1(T, p);
    for (let i = 1; i <= 4; i++) T.event('prize', { r: `sea:palm:${today(daysAgo(now, i))}`, g: [] }, i);
  },
  crunch(T, p) { BUILD.nz1(T, p); T.catch('fry', 29, 3); T.event('bud', { k: 'fry' }, 2); T.event('prize', { r: 'test:fry', g: [['x', 'xp', xpFor(30) - xpFor(29) - 10]], b: 'fry' }, 1); },
  // rock.js looks for this trainer's id: it comes on the second ÷4 card of a round.
  rock(T, p) { BUILD.div(T, p); },
  slip(T, p) { BUILD.div(T, p); T.catch('slipocroc', 31, 3); T.event('bud', { k: 'slipocroc' }, 2); T.event('prize', { r: 'test:slip', g: [['x', 'xp', xpFor(34) - xpFor(31) - 10]], b: 'slipocroc' }, 1); },
  // glitcher.js looks for this trainer's id, and only on a test copy.
  glitch(T, p) { BUILD.half(T, p); },
  xy(T, p, now) {
    T.tips(27, 'first');
    cave(T, p, now, LAST);
    T.catch(ISLE_BIRD, 41, 2);
    T.balls(8);
  },
};

// Adds one test trainer and switches to it. Only an earlier copy of the same test
// trainer is replaced; every other trainer stays as it is.
export function addTestTrainer(key, now = Date.now()) {
  if (!IS_PREVIEW) throw new Error('Only a private test copy can do this.');
  const kind = TEST_TRAINERS.find((x) => x.key === key);
  if (!kind) throw new Error('No test trainer called ' + key);
  const prefix = `test-${key}-`;
  for (const old of allProfiles()) if (old.id.startsWith(prefix)) deleteProfile(old.id);
  const p = newProfile(kind.name, 0, prefix + now.toString(36));
  if (key !== 'new') {
    p.starter = 'kaimo';
    p.createdAt = daysAgo(now, 28);
    BUILD[key](builder(p, now), p, now);
    evolveReady(p);
    claimRewards(p); // what was earned is already in the bag, so Home has no pile of prizes
  }
  return addProfile(p);
}
