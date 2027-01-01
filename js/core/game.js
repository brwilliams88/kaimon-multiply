import { buddyOf, roster, everOwned } from './levels.js';
// Kaimon core rules: encounters, Capture Balls, catching, partner evolution, mythic cameos.
import { SPECIES, MYTHIC_ID, FUTURE_ID } from '../data/creatures.js';
import { tableTier, levelRank, countAtLeast } from './facts.js';
import { luckWeight } from './items.js'; // [systems] Lucky Lantern
import { regionByKey, regionsOf, landOfKey, numberOf } from './lands.js';

export const BALLS = {
  capture: { name: 'Capture Ball', power: 1 },
  super:   { name: 'Super Ball', power: 1.6 },
  mega:    { name: 'Mega Ball', power: 2.4 },
  legend:  { name: 'Legend Ball', power: 99 },
};

const BASE_CATCH = { common: 0.62, uncommon: 0.45, rare: 0.28, legendary: 0.12, mythic: 0.05 };

// The Kaimon that live in a region (its save key).
export const regionSpecies = (table) => SPECIES.filter((s) => s.region === table);
// Some Kaimon only come close to a strong Buddy (minBuddy in creatures.js).
export const canCatch = (profile, s) => !s.minBuddy || buddyOf(profile).level >= s.minBuddy;
// Until then one may slip past on a card in its region: seen, but not caught. Returns
// the species or null. More likely until it has been seen once.
export function shyPeek(profile, table) {
  const s = regionSpecies(table).find((x) => !canCatch(profile, x));
  return s && Math.random() < (profile.dex[s.id]?.seen ? 1 / 60 : 1 / 20) ? s : null;
}

// Which wild Kaimon shows up for a fact. Higher stages appear once the
// region's table reaches Bronze (stage 2) and Silver (stage 3).
// opts.visitors: practice alone (play.js) asks for more variety, see variedWeights below.
//   Times Two and two-device play never do, and get exactly what they always got.
// opts.not: the id of the one just before. It never comes twice in a row if another can.
export function pickEncounter(profile, table, { visitors = false, not = null } = {}) {
  if (visitors || not) {
    const all = visitors ? variedWeights(profile, table) : homeWeights(profile, table);
    const others = all.filter(([s]) => s.id !== not);
    return drawFrom(others.length ? others : all);
  }
  return drawFrom(homeWeights(profile, table));
}
function homeWeights(profile, table) {
  const tier = levelRank(tableTier(profile, table) || 'learning');
  const pool = regionSpecies(table).filter((s) => canCatch(profile, s));
  const weighted = [];
  for (const s of pool) {
    let w = 0;
    if (s.rarity === 'rare' && s.stage === 1) w = 8;
    else if (s.stages === 1) w = 25;
    else if (s.stage === 1) w = 50;
    else if (s.stage === 2 && tier >= 2) w = 16;
    else if (s.stage === 3 && tier >= 3) w = 6;
    if (w) weighted.push([s, luckWeight(profile, s, w)]); // [systems] Lucky Lantern
  }
  return weighted;
}
function drawFrom(weighted) {
  const total = weighted.reduce((t, [, w]) => t + w, 0);
  let r = Math.random() * total;
  for (const [s, w] of weighted) { r -= w; if (r <= 0) return s; }
  return weighted[0][0];
}

// ---------- variety, for practice alone ----------
// × and ÷ by the same number are one fact family, so their Kaimon visit each other: the ones
// from the 6s turn up in the ÷6s, and the other way round. Only small ones (stage 1, or a
// Kaimon with one stage), never a shy one. A near-twin stays home: Puddlepup never visits
// the harbor where Harbor Puddlepup lives (variantOf in creatures.js), nor the other way.
export function visitorsAt(table) {
  const twin = regionsOf(landOfKey(table) === 'div' ? 'mul' : 'div').find((r) => r.n === numberOf(table));
  if (!regionByKey(table) || !twin) return [];
  const locals = regionSpecies(table), look = (s) => s.variantOf || s.id, looks = new Set(locals.map(look));
  return regionSpecies(twin.table).filter((s) => s.stage === 1 && !s.minBuddy && !looks.has(look(s)));
}
// Now and then a common one from anywhere else, in either land, wanders in: only the first of
// a line, never a shy one, and never a near-twin of someone who is here already.
export function wanderersAt(table) {
  if (!regionByKey(table)) return [];
  const look = (s) => s.variantOf || s.id, looks = new Set([...regionSpecies(table), ...visitorsAt(table)].map(look));
  return SPECIES.filter((s) => s.rarity === 'common' && s.stage === 1 && !s.minBuddy && wanders(s, table) && !looks.has(look(s)));
}
// From another number's place, so not a local, not fact family, and not a starter or a legend.
const wanders = (s, table) => !!regionByKey(s.region) && numberOf(s.region) !== numberOf(table);
// For arrivalLevel (levels.js): a wanderer comes at the level a local would, so one from the
// 9s is not far above a new trainer's Buddy in the 1s. Everyone else is passed as they are.
export const asLocal = (s, table) => (wanders(s, table) ? { ...s, region: table } : s);
// The locals, a little more even than before, with the same Bronze and Silver gates. Visitors
// get a quarter of the locals' weight, which is about 1 encounter in 4, or more where one
// Kaimon would be alone: no local is ever more than half of a draw. That is at most about
// 40% of what comes, because nobody comes twice in a row. Wanderers share 8% of the draw,
// which comes out at about 1 encounter in 10 for the same reason.
const VARIED = { first: 30, single: 25, rare: 8, visit: 0.25, most: 0.5, wander: 0.08 };
function variedWeights(profile, table) {
  const locals = homeWeights(profile, table).map(([s, w]) => [s, s.stages > 1 && !(s.rarity === 'rare' && s.stage === 1) ? (s.stage === 1 ? luckWeight(profile, s, VARIED.first) : w) : luckWeight(profile, s, s.rarity === 'rare' ? VARIED.rare : VARIED.single)]);
  const guests = visitorsAt(table), sum = locals.reduce((t, [, w]) => t + w, 0), top = Math.max(...locals.map(([, w]) => w));
  const share = Math.max(sum * VARIED.visit, top / VARIED.most - sum) / (guests.length || 1);
  const near = [...locals, ...guests.map((s) => [s, luckWeight(profile, s, share)])], far = wanderersAt(table);
  const each = near.reduce((t, [, w]) => t + w, 0) * VARIED.wander / (1 - VARIED.wander) / (far.length || 1);
  return [...near, ...far.map((s) => [s, each])];
}

export function ballForStreak(profile, streak) {
  if (streak >= 10) return 'mega';
  if (streak >= 5) return 'super';
  return 'capture';
}

// Catch roll. Rarer Kaimon are harder; better balls and a stronger throw help.
// power (0.15 to 1) comes from the power meter: faster answers throw harder.
// shakes (0 to 3) shows how close it was: 3 = caught, 2 = so close, 0 = popped right out.
export function catchChance(species, ball, power) {
  return Math.min(BASE_CATCH[species.rarity] * BALLS[ball].power + 0.09 * power, 0.97);
}

export function rollCatch(species, ball, power) {
  const p = catchChance(species, ball, power);
  const r = Math.random();
  if (r < p) return { caught: true, shakes: 3 };
  const miss = (r - p) / (1 - p); // 0 = barely missed, 1 = not close
  return { caught: false, shakes: miss < 0.35 ? 2 : miss < 0.7 ? 1 : 0 };
}

// Caught: caught at least once, or owned by evolving into it (or as the starter).
export const dexState = (profile, id, R) => {
  const e = profile.dex[id];
  if (e?.caught || everOwned(profile, id, R)) return 'caught';
  if (e?.seen) return 'seen';
  if (id === MYTHIC_ID && profile.mythic.sightings > 0) return 'seen';
  return 'unknown';
};

// Kairos (Kairo's future form) looks like any empty sleeve until a trainer first spots it.
export const dexVisible = () => true; // all of them show; Kairos is an ordinary empty sleeve until spotted

// How many Kaimon the Kaidex has and how many this trainer has. Every screen that says a
// number uses this. All of them count, Boss Papa's own two as well (they join you after
// enough wins, see papaJoin.js). list: count only these species (one tab of the binder).
export function dexCounts(profile, list = SPECIES) {
  let seen = 0, caught = 0, total = 0;
  const R = roster(profile);
  for (const s of list) {
    total++;
    const st = dexState(profile, s.id, R);
    if (st !== 'unknown') seen++;
    if (st === 'caught') caught++;
  }
  return { seen, caught, total };
}

// Papazilla, Halfzilla, XYbuddy, Mossyshark and the quarry's Rock-o-dile join a trainer once, but the saved log can hold it twice or
// more: two devices that were offline each wrote it down (papaJoin.js, isle.js).
// Nothing saved is changed. Every number of catches a person sees goes through these two,
// which count each of them once, on the first day it was written down.
// daily: count it once on every day it was written down (the day's quest). An older join that
// arrives late by sync then never takes a catch away from today.
export const JOINERS = SPECIES.filter((s) => s.region === 'papa' || s.id === 'xybuddy' || s.id === 'mossyshark' || s.id === 'rockodile').map((s) => s.id);
export function dayCatches(profile, day, { daily = false } = {}) {
  const r = profile.play?.[day] || {}, kn = { ...r.kn };
  let k = r.k || 0;
  for (const id of JOINERS) {
    if (!kn[id]) continue;
    const first = Object.keys(profile.play).filter((d) => profile.play[d]?.kn?.[id]).sort()[0];
    const n = daily || day === first ? 1 : 0;
    k = Math.max(0, k - (kn[id] - n));
    if (n) kn[id] = n; else delete kn[id];
  }
  return { k, kn };
}
export const totalCatches = (profile) => Math.max(0, JOINERS.reduce((t, id) => t - Math.max(0, (profile.dex?.[id]?.caught || 0) - 1), profile.stats?.catches || 0));

// The Buddy: any Kaimon you own, the starter until you pick another (levels.js).
// partnerOf stays as its old name so older modules keep working.
export function partnerOf(profile) {
  return buddyOf(profile);
}

// Mythic cameo chance per card. Rare at first, more often with table medals.
// Returns false, 'kairo' or 'kairos'. Six months after a trainer starts, some
// cameos are Kairos, Kairo's future form, flying past from the future.
const DAY = 86400000;
export function trainerSince(profile) {
  const days = Object.keys(profile.play || {}).sort();
  const fromPlay = days.length ? new Date(days[0] + 'T12:00:00').getTime() : Infinity;
  const made = profile.createdAt > 1e12 ? profile.createdAt : Infinity;
  const t = Math.min(made, fromPlay);
  return Number.isFinite(t) ? t : Date.now();
}
export function mythicCameo(profile) {
  const medals = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((t) => tableTier(profile, t)).length;
  const sinceLast = Date.now() - (profile.mythic.lastSeen || 0);
  if (sinceLast < 10 * 60 * 1000) return false; // at most once per 10 minutes
  const chance = profile.mythic.sightings === 0 ? 1 / 25 : 1 / (60 - medals * 3);
  if (Math.random() >= chance) return false;
  const future = Date.now() - trainerSince(profile) >= 182 * DAY && !everOwned(profile, FUTURE_ID);
  return future && profile.mythic.sightings > 0 && Math.random() < 0.3 ? 'kairos' : 'kairo';
}

// A year after Kairo is caught, it evolves into Kairos on its own (see readyToEvolve
// in levels.js, which records it like any other evolution).
export function kairoEvolves(profile) {
  const k = profile.dex[MYTHIC_ID];
  return !!(k?.caught && !everOwned(profile, FUTURE_ID) && Date.now() - (k.first || Date.now()) >= 365 * DAY);
}

// Rank on the License and Home. Badges are Gym Leader wins; medals are table levels.
export function trainerTitle(profile) {
  const badges = badgeCount(profile);
  if (countAtLeast(profile, 'star') === 100) return 'Hundred Hero';
  if (badges === 10) return 'Table Master';
  if (badges >= 5) return 'Ace Trainer';
  if (badges >= 2) return 'Explorer';
  return 'Rookie';
}

// Gym badges: one for each Gym Leader beaten.
export function badgeCount(profile) {
  return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((t) => profile.battles?.champs?.[t]).length;
}
