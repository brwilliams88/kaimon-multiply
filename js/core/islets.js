// The little islands of the world view (compass on the map). Three of them are secret spots
// that wake up now and then, one at a time, with a small sparkle and nothing else to say so:
//
//   light   the lighthouse. Its light goes out once a week, on a different day each week, and
//           waits until it is lit again (or the week ends). Prize: a Lucky Lantern
//   palm    the palm island. Now and then a treasure is hidden there. Prize: a chest
//   bar     the sandbar with three trees. It only comes up at low tide, for part of the day,
//           at a different time each day. A Kaimon naps there, and it may be shiny
//
// Every visit is a round of real cards: five right answers, however many tries it takes.
// Nothing waits for a visit, and Next up never points at one. At most one visit a day.
//
// Saving adds nothing new to the log. A visit is one prize claim (items.js grant), given
// once on any device: 'sea:light:<Monday of that week>', 'sea:palm:<day>', 'sea:bar:<day>'.
// Don't change these keys. The Kaimon on the sandbar is a normal catch.
// Fry (2.4, js/core/fry.js): every visit also turns up one french fry. With four of them,
// Fry itself is under the sandbar at the next low tide, and stays until 9 in the evening.
// Fries are counted from the claims below, so nothing new is saved. Catching Fry leaves an
// empty claim, 'sea:fry:<day>', and the count starts over: another Fry can come later.
//
// Which island wakes on which day comes from the trainer and the day alone, so every device
// of a family shows the same one.
import { byId } from '../data/creatures.js';
import { today } from './store.js';
import { IS_PREVIEW } from './env.js';
import { tablesFor, regionsOf } from './lands.js';
import { factsForTables, pickNext } from './facts.js';
import { hashStr, seeded } from './quests.js';
import { claimed, grant } from './items.js';
import { canCatch, regionSpecies } from './game.js';

export const NEED = 5;          // right answers in a visit
export const FROM_ANSWERS = 60; // cards answered before the islands start to wake
export const TIDE = { first: 8, last: 15, hours: 5 }; // low tide starts at 8 to 15 o'clock and lasts 5 hours
export const SHINY = 1 / 8;     // the napping Kaimon

export const FRIES = 4;         // french fries before Fry comes up
export const FRY_UNTIL = 21;    // with four fries found, Fry waits until this hour

export const ISLETS = {
  light: { id: 'light', art: 'islet-2', scene: 'islet-light', name: 'The Lighthouse', label: 'A little lighthouse', asleep: ['The light is on. All is well out here.', 'Blink. Blink. The ships say thank you.'] },
  palm: { id: 'palm', art: 'islet-1', scene: 'islet-palm', name: 'Palm Island', label: 'A tiny island with palm trees', asleep: ['Just sand today. Lots and lots of sand.', 'A crab waved at you. It is busy.'] },
  bar: { id: 'bar', art: 'sandbar', scene: 'islet-bar', name: 'Low Tide Sandbar', label: 'A sandbar with three small trees', asleep: ['The tide is high. Come back when the water is low.', 'Splash! Too deep right now.'] },
};
// Tap surprises: a small move and a line, just for fun.
export const PLAYFUL = {
  whale: { label: 'A whale', act: 'spout', says: ['Phwoosh! The whale says hi.', 'The whale is counting fish. By twos.'] },
  pod: { label: 'Three dolphins', act: 'leap', says: ['Eee-eee! That is dolphin for hello.', '3 dolphins, 2 flips each. That is 6 flips!'] },
  reef: { label: 'A coral reef', act: 'wiggle', says: ['A clam snapped shut. How shellfish!', 'Tiny fish live here. They go to school.'] },
  rocks: { label: 'Some rocks', act: 'wiggle', says: ['This is a rock. It rocks.', 'You found a rock. It was not hiding.'] },
  buoy: { label: 'A buoy', act: 'ring', says: ['Ding ding! Oh buoy!'] },
};
export const lineFor = (list, n) => list[Math.abs(n) % list.length];

// ---------- the calendar ----------
const DAY = 86400000;
const noon = (day) => Date.parse(day + 'T12:00:00Z');
const plus = (day, n) => new Date(noon(day) + n * DAY).toISOString().slice(0, 10);
export const mondayOfDay = (day) => plus(day, -((new Date(noon(day)).getUTCDay() + 6) % 7));
const roll = (p, tag) => seeded(hashStr(`${p.id}:sea:${tag}`));
export const claimKey = (id, day) => `sea:${id}:${id === 'light' ? mondayOfDay(day) : day}`;

// The weekday (0 Monday to 4 Friday) the lighthouse goes dark in a week.
export const darkDay = (p, day) => Math.floor(roll(p, 'light:' + mondayOfDay(day))() * 5);
// Low tide on a day: the hour it starts.
export const lowTide = (p, day) => TIDE.first + Math.floor(roll(p, 'tide:' + day)() * (TIDE.last - TIDE.first + 1));

export function tideLow(p, now = Date.now()) {
  if (fryUp(p, now)) return true;
  const h = new Date(now).getHours(), low = lowTide(p, today(now));
  return h >= low && h < low + TIDE.hours;
}

const visitedOn = (p, day) => Object.entries(p.got || {}).some(([k, t]) => k.startsWith('sea:') && today(t) === day);
export const ready = (p) => (p?.stats?.answers || 0) >= FROM_ANSWERS;

// ---------- Fry ----------
const VISIT = /^sea:(light|palm|bar):/;
export const fryKey = (day) => `sea:fry:${day}`;
// Fries found since Fry was last caught, 0 to 4.
export function friesFound(p) {
  let n = 0;
  for (const [k] of Object.entries(p?.got || {}).filter(([k]) => k.startsWith('sea:')).sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))) {
    if (VISIT.test(k)) n = Math.min(FRIES, n + 1); else if (k.startsWith('sea:fry:')) n = 0;
  }
  return n;
}
// Is Fry under the sandbar right now?
export function fryUp(p, now = Date.now()) {
  if (!p || friesFound(p) < FRIES) return false;
  if (IS_PREVIEW && String(p.id).startsWith('test-fry-')) return true; // the test trainer (testTrainers.js)
  const h = new Date(now).getHours();
  return h >= lowTide(p, today(now)) && h < FRY_UNTIL;
}
// When to look for it, in words: 'now', 'at 2 o\u2019clock today' or 'at 11 o\u2019clock tomorrow'.
export function fryWhen(p, now = Date.now()) {
  if (fryUp(p, now)) return 'now';
  const h = new Date(now).getHours(), today1 = today(now), low = lowTide(p, today1), later = h < low;
  const at = later ? low : lowTide(p, plus(today1, 1));
  return `at ${((at + 11) % 12) + 1} o\u2019clock ${later ? 'today' : 'tomorrow'}`;
}

// The island that is awake now ('light', 'palm' or 'bar'), or null.
export function awake(p, now = Date.now()) {
  if (!p || !ready(p)) return null;
  if (fryUp(p, now)) return 'bar'; // Fry comes on top of the day's one visit
  const day = today(now);
  if (visitedOn(p, day)) return null;
  const n = (new Date(noon(day)).getUTCDay() + 6) % 7;
  if (n >= darkDay(p, day) && !claimed(p, claimKey('light', day))) return 'light';
  if (roll(p, 'palm:' + day)() < 0.4) return 'palm';
  return tideLow(p, now) ? 'bar' : null;
}

// ---------- the cards ----------
// The trainer's own facts, from both lands: the ones they have tried, and the scheduler picks.
export function visitPool(p) {
  const all = [...factsForTables(tablesFor(p, 'mul')), ...factsForTables(tablesFor(p, 'div'))];
  const tried = all.filter((id) => p.facts[id]?.a);
  return tried.length >= 12 ? tried : all;
}
export const visitNext = (p, pool, S) => pickNext(p, pool, S.recent, S.requeue, S.n);

// ---------- the prizes ----------
// What the chest holds: a good ball, and one more thing. The same on every device that day.
export function chest(p, day) {
  const r = roll(p, 'chest:' + day), a = r(), b = r();
  return [['b', a < 0.25 ? 'mega' : 'super', a < 0.25 ? 1 : 2], b < 0.35 ? ['i', 'snack', 1] : b < 0.6 ? ['i', 'scroll', 1] : b < 0.7 ? ['i', 'charm', 1] : ['x', 'xp', 50]];
}
// Who naps on the sandbar: one the trainer doesn't have yet when there is one (never a last
// form or a shy one), rarer ones first in line.
export function napper(p, day) {
  const on = new Set([...tablesFor(p, 'mul'), ...tablesFor(p, 'div')].map(String));
  const all = ['mul', 'div'].flatMap((l) => regionsOf(l)).filter((r) => on.has(String(r.table))).flatMap((r) => regionSpecies(r.table)).filter((s) => s.stage === 1 && canCatch(p, s));
  const fresh = all.filter((s) => !p.dex[s.id]?.caught), pool = fresh.length ? fresh : all;
  const w = pool.map((s) => (s.rarity === 'rare' ? 4 : s.rarity === 'uncommon' ? 2 : 1));
  let x = roll(p, 'nap:' + day)() * w.reduce((t, n) => t + n, 0);
  return pool.find((s, i) => (x -= w[i]) <= 0) || pool[0] || byId('gemmo');
}
// The visit is done: claims it once and returns what it gave ([] for the sandbar), or null
// when another device already had it.
export function finishVisit(p, id, now = Date.now()) {
  const day = today(now), key = claimKey(id, day);
  if (claimed(p, key)) return null;
  const gives = id === 'light' ? [['i', 'lantern', 1]] : id === 'palm' ? chest(p, day) : [];
  return grant(p, key, gives) ? gives : null;
}
