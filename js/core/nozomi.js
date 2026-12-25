// Nozomi's Swim Lessons: Little Leader Nozomi comes back at Halfmoon Harbor in Dividia and
// asks the trainer to be her swim coach. Three lessons on three separate days, each a round
// of real practice cards, then a tag team battle against a Team Papa grunt. It is a find:
// nothing else in the game waits for it, and Next up never points at it.
//
// Saving adds nothing new to the log (the same way as the Cave of X, isle.js):
//   a card       is an ordinary answer for its own fact
//   a lesson     is a prize claim that gives nothing: 'nz:l:<n>:<day>'
//   the battle   is a battle with a Team Papa grunt ('battle', o: 'grunt')
//   winning it   is a claim that gives nothing: 'nz:win'. Her two prizes come from that one
//                claim, so they are given once ever on any device: the Swim Goggles
//                (wardrobe.js) and the Harbor Bell, a keepsake for the trophy case
//   a daily lap  is a claim that gives nothing: 'nz:lap:<day>'
// The day is part of the key, so every device ends up with the same claims in any order. A
// version that doesn't know the quest keeps the claims and does nothing with them.
import { byId } from '../data/creatures.js';
import { today } from './store.js';
import { tablesFor } from './lands.js';
import { factsForTables, pickNext } from './facts.js';
import { divBadges, myTeam, attack } from './battle.js';
import { claimed, grant } from './items.js';
import { trainerBody, trainerFace, iconImg } from './assets.js';

export const SWIM = { name: 'Nozomi’s Swim Lessons', place: 'Halfmoon Harbor', region: 'd2', who: 'Nozomi', art: 'nozomi-swim', art2: 'nozomi-swim2' };
export const NEED_BADGES = 2; // Dividia badges before she sails over
export const ROUND = 8;       // cards in a lesson
export const PASS = 6;        // right answers that get her across
// reach: how far across the cove she swims (1: the buoy).
export const LESSONS = [
  { n: 1, name: 'Kick, kick, kick', about: 'Two floaties on. Kick those feet!', reach: 0.7 },
  { n: 2, name: 'Big arms', about: 'One floatie now. Reach and pull!', reach: 0.85 },
  { n: 3, name: 'All the way to the buoy', about: 'No floaties. Go ring that bell!', reach: 1 },
];
export const lessonOf = (n) => LESSONS.find((l) => l.n === +n) || null;

// ---------- progress ----------
const KEY = /^nz:l:([1-3]):(\d{4}-\d\d-\d\d)$/;
export const lessonKey = (n, day) => `nz:l:${n}:${day}`;
export const lapKey = (day) => `nz:lap:${day}`;
export const WIN_KEY = 'nz:win';
// The first day each lesson was passed: { 1: '2026-12-26', 2: '2026-12-27' }.
export function lessonDays(p) {
  const out = {};
  for (const k of Object.keys(p?.got || {})) {
    const m = KEY.exec(k);
    if (m && (!out[m[1]] || m[2] < out[m[1]])) out[m[1]] = m[2];
  }
  return out;
}
export const nozomiWon = (p) => claimed(p, WIN_KEY);
export const nozomiMet = (p) => !!p?.tips?.['nz-hello'];

// Everything the map and the screens need to know.
//   state: 'hidden' (not here yet), 'new' (here, not met yet), 'lesson' (lesson n is up),
//          'rest' (a lesson was passed today, n is tomorrow's), 'finale' (the tag team
//          battle is up) or 'done' (won: she stays at the harbor for a daily lap)
//   show: she is at the harbor. todo: there is something to do now, so the map shows a "!".
// Once she has been met she stays, even if a grown-up's surprise takes badges back.
export function nozomiQuest(p, now = Date.now()) {
  const days = lessonDays(p), day = today(now), passed = Math.max(0, ...Object.keys(days).map(Number));
  const won = !!p && nozomiWon(p), met = nozomiMet(p) || passed > 0 || won;
  const show = !!p && (met || divBadges(p).length >= NEED_BADGES);
  const n = passed < LESSONS.length ? passed + 1 : null;
  const state = !show ? 'hidden' : won ? 'done' : !n ? 'finale' : Object.values(days).includes(day) ? 'rest' : met ? 'lesson' : 'new';
  const lap = state === 'done' && !claimed(p, lapKey(day));
  return { state, show, n: state === 'lesson' || state === 'rest' || state === 'new' ? n : null, passed, days, day, lap, todo: ['new', 'lesson', 'finale'].includes(state) || lap };
}
// Her pictures: floaties on until lesson 3 is up, and never again after that.
export function swimArt(p, now = Date.now()) {
  const q = nozomiQuest(p, now);
  return q.passed >= LESSONS.length || (q.state === 'lesson' && q.n === LESSONS.length) ? SWIM.art2 : SWIM.art;
}
// Is this lesson up right now?
export const canSwim = (p, n, now) => { const q = nozomiQuest(p, now); return ['new', 'lesson'].includes(q.state) && q.n === +n; };

// Pass a lesson: only the next one, and only one a day. One that another device passed in
// the meantime simply counts. Returns true when it is passed afterwards.
export function passLesson(p, n, now = Date.now()) {
  if (canSwim(p, n, now)) grant(p, lessonKey(n, today(now)), []);
  return nozomiQuest(p, now).passed >= +n;
}
// Win the tag team battle, once.
export function winFinale(p, now = Date.now()) {
  if (nozomiQuest(p, now).state === 'finale') grant(p, WIN_KEY, []);
  return nozomiWon(p);
}
// The Harbor Bell: the brass bell from the buoy, on the keepsake shelf of the trophy case
// (js/ui/trophy.js). It is there as soon as the battle is won, and it stays.
export const HARBOR_BELL = { id: 'harbor-bell', name: 'The Harbor Bell', tag: 'Harbor Bell', icon: 'bell', about: 'Nozomi rang it at the end of her first big swim. Then you two saved the cove, and she gave it to her coach.' };
export const finishLap = (p, now = Date.now()) => (nozomiQuest(p, now).lap ? grant(p, lapKey(today(now)), []) : null);

// ---------- cards ----------
// The trainer's own facts from both lands: every one they have tried, and the scheduler
// (facts.js pickNext) picks the ones that are due. A trainer who has tried only a few gets
// the rest of their regions too.
export function swimPool(p) {
  const all = [...factsForTables(tablesFor(p, 'mul')), ...factsForTables(tablesFor(p, 'div'))];
  const tried = all.filter((id) => p.facts[id]?.a);
  return tried.length >= 2 * ROUND ? tried : all;
}
export const swimNext = (p, pool, S) => pickNext(p, pool, S.recent, S.requeue, S.n);

// ---------- the tag team battle ----------
// Every third right answer Nozomi's own Kaimon jumps in (battle.js, opp.tag).
export const TAG_EVERY = 3;
const GRUNT = 'grunt-1', FOES = [['clampion', 0.45], ['anchorgi', 0.55]];
export const GRUNT_JOKES = [
  'Halt! This cove is closed for aqua squats. They are like squats, but soggy.',
  'What do you call a grunt in a floatie? Buoy-ant! Get it? BUOY-ant?',
];
// What the lost-battle card says, by how it went. Kind, and true.
export function loseLine(right = 0, answered = 0) {
  const part = answered ? right / answered : 0;
  if (!right) return 'That was a tough one! Every card you tried is practice. Nozomi is ready when you are.';
  if (part >= 0.7) return 'So close! Tag in again?';
  if (part >= 0.4) return `You got ${right} right! A few more, and the cove is ours. Tag in again?`;
  return `You got ${right} right, and that is a start. Nozomi needed lots of practice too. Tag in again?`;
}
export function tagOpponent(p) {
  let score = null; // the battle's own state, seen whenever it asks for a card (deal). It picks its cards itself
  const art = swimArt(p);
  const me = myTeam(p)[0], first = { species: byId(FOES[0][0]) };
  const sum = (n, power, run) => Array.from({ length: n }, (_, i) => attack(me, power, (i % run) + 1, first).dmg).reduce((a, b) => a + b, 0);
  const dmg = Math.round(Math.max(18, attack(me, 0.6, 1).dmg * 0.7));
  // Enough HP for about 8 quick right answers in a row and two Splash Strikes, and never
  // more than about a dozen slower ones.
  const hp = Math.max(130, Math.min(sum(8, 1, 99), sum(11, 0.5, 4))) + 2 * dmg;
  const lv = Math.max(12, Math.min(45, (me.lv || 12) - 2));
  return {
    kind: 'nozomi', table: null, name: 'Grunt Squat Sam', title: 'Team Papa', rematch: false,
    team: FOES.map(([id, part]) => { const h = Math.round(hp * part); return { species: byId(id), lv, hp: h, max: h }; }),
    tables: [...tablesFor(p, 'mul'), ...tablesFor(p, 'div')], facts: swimPool(p), deal: (S) => { score = S; return null; },
    log: { kind: 'grunt', extra: {}, xp: 80 },
    art: (pose) => (pose === 'face' ? trainerFace(GRUNT) : trainerBody(GRUNT, pose)),
    tag: {
      every: TAG_EVERY, dmg, who: SWIM.who, move: 'Splash Strike', type: 'water', species: byId('fernbuck'),
      face: () => trainerFace(art), body: (pose) => trainerBody(art, pose),
    },
    ui: {
      type: 'water', chip: 'Tag team',
      intro: 'Two against one? I skipped math day, but I think that is not fair. For me!',
      appear: 'Grunt Squat Sam sends out Clampion! Nozomi is with you, Coach!',
      stake: `${iconImg('bell', 40, 'vsi-ball')}<span><small>You and Nozomi</small><strong>Save the cove!</strong></span>`,
      win: 'Fine, the cove is yours. My squats were getting too deep anyway!',
      get lose() { return loseLine(score?.correct, score?.answered); },
      homeLabel: (won) => (won ? 'High five, Nozomi!' : 'Back to the harbor'),
      go: (go) => (name, params) => (name === 'home' ? go('nozomi', {}) : go(name, params)), // every way out goes back to her
    },
  };
}

// ---------- what she says ----------
const LINES = [
  'Coach! I swam ten strokes today. Or two. I lost count!',
  'A fish said hi to me. I said hi back. We are friends now.',
  'I rang the bell so loud, a seagull clapped!',
  'My goggles make everything look like the sea. Even my lunch!',
  'I am little, but I make a BIG splash.',
  'Guess what? I put my whole face in the water!',
  'The buoy waved at me. Okay, it was a wave.',
];
// One line a day, the same all day.
export const dayLine = (now = Date.now()) => LINES[Math.floor(Date.parse(today(now) + 'T00:00:00Z') / 86400000) % LINES.length];
