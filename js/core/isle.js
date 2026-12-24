// The Isle of X: a tiny far-off island that shows up once Boss Papa is beaten in both
// lands. In its cave a letter stands for a missing number. Five chambers, one a day, each
// a round of "solve for x" cards made from facts the trainer already practiced. The last
// one is a flashcard battle with XYbuddy, the great fire bird, and winning lets you catch
// it. After that the cave has one round of x cards a day.
//
// Saving adds nothing new to the log:
//   an x card    is a missing-number card: answer(p, fact, ok, ms, via, team, { ask: MISS })
//   a chamber    is a prize claim that gives nothing (items.js grant): 'x:ch:<n>:<day>'
//   a daily run  the same: 'x:run:<day>'
//   the battle   is a wild battle with XYbuddy ('battle', o: 'wild'), and a normal catch
// The day is part of the key, so every device ends up with the same set of claims whatever
// order they come in. A chamber counts from the first day it was cleared. A version that
// doesn't know the island keeps the claims and does nothing with them.
import { byId } from '../data/creatures.js';
import { today } from './store.js';
import { landOfFact, tablesFor } from './lands.js';
import { factsForTables, levelOf, levelRank, parseFactId, pickNext, twinsOf, xCard, MISS } from './facts.js';
import { papaWon } from './extras.js';
import { papa2Won, myTeam, attack } from './battle.js';
import { claimed, grant } from './items.js';
import { creatureArt } from './art.js';
import { ballImg } from './assets.js';

// Every name in one place.
export const ISLE = { name: 'The Isle of X', cave: 'The Cave of X', daily: 'Solve for x', taste: 'A first taste of algebra' };
// Who keeps the cave: a kind old treasure hunter who has looked for X his whole life.
// Mostly "Captain Al". The full name is a joke he tells once, when you meet him.
export const KEEPER = { id: 'captain-al', name: 'Captain Al', full: 'Al Gebra' };
export const ISLE_BIRD = 'xybuddy';
export const ROUND = 8; // cards in a chamber
export const NEED = 6;  // right answers that open it
export const LAST = 5;  // the chamber with the battle

// shapes: m is a × card and d a ÷ card, a hides the first number and b the second.
// lock: the equation on its door. n is the number the letter stands for there.
const ALL = ['ma', 'mb', 'da', 'db'];
export const CHAMBERS = [
  { n: 1, name: 'First Light', about: 'Find x in times facts', shapes: ['ma', 'mb'], lock: ['3x4', 'a'] },
  { n: 2, name: 'The Split', about: 'Find the number we divide by', shapes: ['db'], lock: ['12/3', 'b'] },
  { n: 3, name: 'The Big One', about: 'Find the number that gets shared', shapes: ['da'], lock: ['12/4', 'a'] },
  { n: 4, name: 'The Mix-Up', about: 'Every kind of x at once', shapes: ALL, lock: ['3x4', 'b'] },
  { n: 5, name: 'The Fire Nest', about: 'Something glows down there...', shapes: ALL, lock: null },
];
export const chamberOf = (n) => CHAMBERS.find((c) => c.n === +n) || null;

// ---------- progress ----------
const KEY = /^x:ch:([1-5]):(\d{4}-\d\d-\d\d)$/;
export const chamberKey = (n, day) => `x:ch:${n}:${day}`;
export const runKey = (day) => `x:run:${day}`;
// The first day each chamber was cleared: { 1: '2026-12-26', 2: '2026-12-27' }.
export function chamberDays(p) {
  const out = {};
  for (const k of Object.keys(p?.got || {})) {
    const m = KEY.exec(k);
    if (m && (!out[m[1]] || m[2] < out[m[1]])) out[m[1]] = m[2];
  }
  return out;
}
export const birdCaught = (p) => !!p?.dex?.[ISLE_BIRD]?.caught;

export const isleTold = (p) => !!p?.tips?.['isle-map']; // the story of the torn map
// Boss Papa beaten in both lands opens the island. The map on Home uses the same rule. Once
// a trainer has found it (heard its story, or opened a door), it stays open, even when a
// grown-up's surprise takes the badges back. The Hundred Tower works the same way.
export const isleOpen = (p) => !!p && ((papaWon(p) && papa2Won(p)) || isleTold(p) || Object.keys(chamberDays(p)).length > 0);

// For the weekly report: doors opened and "solve for x" rounds done on these days
// ('2026-12-26', as in p.play). Worked out from the claims, so nothing more is saved.
export function isleWeek(p, days) {
  const on = new Set(days);
  const doors = Object.values(chamberDays(p)).filter((d) => on.has(d)).length;
  return { doors, runs: [...on].filter((d) => claimed(p, runKey(d))).length };
}

// Everything the screens need to know.
//   cleared: how many chambers are open (a later one counts the ones before it)
//   next: the chamber to do now, or null. resting: one was cleared today, so it waits.
//   pending: XYbuddy is beaten and not caught yet. daily: the cave is a daily run now.
export function caveState(p, now = Date.now()) {
  const days = chamberDays(p), day = today(now);
  const cleared = Math.max(0, ...Object.keys(days).map(Number));
  const resting = Object.values(days).includes(day);
  const pending = cleared >= LAST && !birdCaught(p), daily = cleared >= LAST && !pending;
  const next = cleared < LAST ? cleared + 1 : null;
  return {
    open: isleOpen(p), days, day, cleared, next, resting: !!next && resting, ready: next && !resting ? next : null,
    pending, daily, ran: daily && claimed(p, runKey(day)), dailyReady: daily && !claimed(p, runKey(day)) && days[LAST] !== day,
  };
}

// Clear a chamber: only the next one, and only one a day. A chamber another device cleared
// in the meantime is simply open. Returns true when it is open afterwards.
export function clearChamber(p, n, now = Date.now()) {
  const s = caveState(p, now);
  if (s.open && s.ready === +n) grant(p, chamberKey(n, s.day), []);
  return caveState(p, now).cleared >= +n;
}
export const finishRun = (p, now = Date.now()) => (caveState(p, now).dailyReady ? grant(p, runKey(today(now)), []) : null);

// ---------- cards ----------
// Facts to make x cards from, in one land: the trainer's best practiced ones (Silver or
// better, then Bronze, then any they got right before). The 1s are left out when there is
// enough else. Only a trainer with very few practiced facts gets others: divide facts
// whose times fact they know, then the easiest.
export function xPool(p, land) {
  const all = factsForTables(tablesFor(p, land));
  const known = all.filter((id) => (p.facts[id]?.c || 0) > 0);
  const best = ['silver', 'bronze'].map((l) => known.filter((id) => levelRank(levelOf(p.facts[id])) >= levelRank(l))).find((l) => l.length >= ROUND) || known;
  const no1 = best.filter((id) => !parseFactId(id).family.slice(0, 2).includes(1));
  if (no1.length >= ROUND) return no1;
  if (best.length >= ROUND) return best;
  const twin = (id) => twinsOf(id).some((t) => p.facts[t]?.c);
  const size = (id) => { const [a, b, total] = parseFactId(id).family; return total + (a === 1 || b === 1 ? 100 : 0); };
  const rest = all.filter((id) => !known.includes(id)).sort((x, y) => twin(y) - twin(x) || size(x) - size(y));
  return [...known, ...rest.slice(0, ROUND - known.length)];
}

// Deals the x cards of one round or battle. S is the screen's round state (recent, requeue
// and n, as for pickNext), so a missed card comes back a little later, in the same shape.
export function xDealer(p, chamber = LAST, r = Math.random) {
  const shapes = chamberOf(chamber).shapes, pools = {}, last = new Map();
  for (const s of shapes) { const land = s[0] === 'm' ? 'mul' : 'div'; pools[land] ||= xPool(p, land); }
  let bag = [];
  const deal = (S) => {
    if (!bag.length) bag = shapes.map((s) => [r(), s]).sort((a, b) => a[0] - b[0]).map(([, s]) => s);
    const shape = bag[bag.length - 1], land = shape[0] === 'm' ? 'mul' : 'div', waiting = S.requeue.length;
    const id = pickNext(p, pools[land], S.recent, S.requeue, S.n, { mix: false });
    const again = S.requeue.length < waiting && last.has(id);
    if (!again || landOfFact(id) === land) bag.pop();
    const spot = again ? last.get(id) : shape[1];
    last.set(id, spot);
    return xCard(id, spot);
  };
  return { deal, pools };
}

// ---------- the battle ----------
const LV = 41, HITS = 7;
// Its HP: enough for about 7 perfect, quick answers in a row from this Buddy, and never
// more than about a dozen slower ones, so nobody is stuck.
function birdHp(p, foe) {
  const me = myTeam(p)[0];
  const sum = (n, power, run) => Array.from({ length: n }, (_, i) => attack(me, power, (i % run) + 1, foe).dmg).reduce((a, b) => a + b, 0);
  return Math.max(120, Math.min(Math.max(200, sum(HITS, 1, 99)), sum(12, 0.5, 4)));
}
export const canBattleBird = (p, now) => caveState(p, now).ready === LAST;

// In the shape js/ui/battle.js expects from opponent() (see towerOpponent in tower.js).
//   deal: its cards. ask: how they are recorded. log: how the battle is.
export function birdOpponent(p) {
  const s = byId(ISLE_BIRD), had = birdCaught(p), hp = birdHp(p, { species: s });
  return {
    kind: 'isle', table: null, name: s.name, title: 'The great fire bird', rematch: had,
    team: [{ species: s, lv: LV, hp, max: hp }], tables: [...tablesFor(p, 'mul'), ...tablesFor(p, 'div')],
    deal: xDealer(p, LAST).deal, ask: MISS, log: { kind: 'wild', extra: { n: s.id, lv: LV, c: 0 }, xp: 150 },
    art: (pose) => `<span class="tw-guard tw-pose-${pose}">${creatureArt(s)}</span>`,
    ui: {
      type: 'fire', chip: ISLE.cave,
      intro: had ? `Your friend ${s.name} wants to play. Find every x to win!` : `${s.name} guards its nest. Every x you find tires it out!`,
      appear: `${s.name} swoops down in a swirl of fire!`,
      stake: `${ballImg(had ? 'mega' : 'legend', 'ball-svg vsi-ball')}<span><small>${had ? 'Win a Mega Ball' : 'Win to catch it'}</small><strong>${s.name}</strong></span>`,
      win: had ? `You found every x! ${s.name} bows its head. The whole cave is open now.` : `${s.name} is tired out! Quick, throw your Legend Ball!`,
      lose: 'It flew deeper. Come back and try again.',
      homeLabel: (won) => (won && !had ? `Catch ${s.name}!` : 'Back to the cave'),
      go: (go) => (name, params) => (name === 'home' ? go('isle', {}) : go(name, params)), // every way out goes back to the cave
    },
  };
}
export const birdReward = (p) => (birdCaught(p) ? { ball: 'mega', n: 1 } : { ball: 'legend', n: 1 });
