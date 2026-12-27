// The world map on Home: Multara (one island), Dividia (ten islets) and the Missing
// Number Bridge between them. It is a menu, not a place to wander: every spot is a
// button. The map is one painted world under one camera with two levels: a land close
// up (where Home opens), and the whole world zoomed out. Zooming is the same painting
// getting bigger, so nothing swaps.
//
// Top half: layout data and pure functions (what goes where, what a spot says for a
// save, where the camera looks), tested in tests/map.test.mjs. Bottom half: drawing
// and touch. Everything is measured in map units. CSS turns a unit into pixels (--u in
// map.css), so the map resizes by itself.
//
// Motion: the camera is a CSS transition and everything that moves by itself is a CSS
// keyframe on transform or opacity. No script runs while the map is still.
import { ISLETS, PLAYFUL } from '../core/islets.js'; // the little islands of the world view
import { TYPES, byId } from '../data/creatures.js';
import { LANDS, currentLand, regionsOf, regionByKey, regionKey, regionTag, tablesFor } from '../core/lands.js';
import { DIV_SIGN, signHTML, withSigns, eqHTML } from './equation.js';
import { LEVEL_LABEL, tableOfFact, cardFor, factTextFull, askWords, tellWords } from '../core/facts.js';
import { medalProgress, nextUp, turnOf } from '../core/nextup.js';
import { bossUnlocked, gymOpen, papa2Open, papa2Won } from '../core/battle.js';
import { towerState } from '../core/tower.js';
import { papaJoinLine } from '../core/papaJoin.js';
import { regionSpecies } from '../core/game.js';
import { hasArt, sceneSrc, gymSrc, mapSrc, fxSrc, uiImg, iconImg, itemImg, badgeImg, typeIcon, gymImg, trainerFace } from '../core/assets.js';
import { kaimonSrc, REAL_ART } from '../core/art.js';
import { spinHTML, bindSpin } from './spin.js';
import { rideFx } from './rideFx.js'; // foam, spray and mist on the ride to the Isle of X
import { xStone } from './isleFx.js'; // the x stone, in 3D where the device can
import { esc, signText, on, sheet, reducedMotion, say } from './dom.js';
import { sfx } from '../core/sound.js';

const INK = '#14213D';

// ---------- layout ----------
// The world is one long strip: Multara, the sea with the bridge, Dividia. In a land view
// the window shows one land, the bridge and the edge of the other land.
//   view, H   the window, in units           land, landH   one land's painted plate
//   gap       the sea between the plates     top           how far down each plate starts
//   k         units for one pixel of a plate (places are written as plate pixels, read
//             off the paintings, so a repainted plate only needs new numbers here)
//   r         radius of a spot's coin        mark          a land's markers (below)
// A spot's place is the foot of its landmark, and its marker (a coin and a name plate)
// sits there. The order is the path through the land, and the keyboard order.
// mark, for each land: w, h the box a marker's button fills; drop how far its bottom is
// under the spot's place; row: the name stands beside the coin (Multara, whose landmarks
// are packed tight) instead of under it (Dividia, where there is water to hang over, and
// the coin is wide because it holds the sign); fs the size of the name.
const at = (list) => Object.fromEntries(list);
const PHONE = {
  id: 'phone', view: 390, H: 482, land: 321, landH: 481.5, gap: 70, k: 321 / 1024, r: 14, bar: 60, sailZ: 2,
  mark: { mul: { w: 90, h: 58, drop: 16, row: true, fs: 12.5 }, div: { w: 76, h: 60, drop: 38, fs: 13 } }, hit: [76, 58],
  top: { mul: 42, div: 26 },
  mul: at([['m1', [255, 1330]], ['m2', [640, 1335]], ['m3', [780, 1100]], ['m4', [466, 1095]], ['m5', [178, 1060]], ['m6', [320, 810]], ['m7', [690, 835]], ['m8', [825, 570]], ['m9', [515, 545]], ['m10', [215, 610]], ['papa', [360, 300]], ['tower', [710, 318]]]),
  div: at([['d1', [264, 1290]], ['d2', [510, 1314]], ['d3', [850, 1312]], ['d4', [850, 1030]], ['d5', [520, 1030]], ['d6', [190, 890]], ['d7', [384, 698]], ['d8', [855, 752]], ['d9', [875, 440]], ['d10', [556, 422]], ['papa2', [190, 488]]]),
  ends: { mul: [955, 1030], div: [40, 1070] }, // where the bridge lands on each plate
  // What moves, by land: [kind, x, y, size in units, delay in seconds].
  amb: {
    mul: [['spark', 218, 390, 10, 0], ['spark', 108, 522, 7, 1.4], ['spark', 322, 478, 8, 2.3], ['comet', 120, 330, 15, 0], ['bolt', 180, 928, 12, 0], ['gear', 868, 441, 17, 0], ['puff', 818, 388, 11, 0], ['puff', 818, 388, 11, 2.4], ['glow', 523, 444, 30, 0], ['flag', 384, 96, 12, 0], ['spark', 760, 96, 8, 0.8],
      ['fall', 428, 1006, 8, 0.2], ['fall', 446, 1012, 8, 0.9], ['shine', 662, 1246, 8, 0.6], ['shine', 268, 690, 8, 3.4]],
    div: [['puff', 520, 776, 13, 0], ['puff', 520, 776, 13, 2.6], ['fall', 462, 572, 9, 0], ['fall', 488, 578, 9, 0.5], ['fall', 512, 572, 9, 1], ['mist', 488, 642, 26, 0], ['drone', 195, 262, 13, 0], ['drone', 195, 262, 10, -5.5], ['bee', 190, 700, 4.6, 0], ['bee', 190, 700, 4.6, -2.2], ['cloudlet', 878, 250, 24, 0], ['lamp', 600, 1128, 16, 0], ['glow', 248, 1118, 30, 0], ['spark', 252, 1100, 8, 1], ['boat', 500, 1452, 15, 0], ['shine', 838, 880, 7, 1.6]],
  },
  // The sea's own pieces, in world units. signDx: how far the bridge's sign steps aside in each
  // land's view, so the window's edge never cuts it. mystery: the far island in the fog, which
  // only the world view shows. isle: how wide it is once the fog has lifted (the Isle of X), how
  // wide Bridgeon is on the ride there, and side: its name stands beside it, not under it. ferry: where the S.S. Equals ties up at each land
  // and how wide it is. dock: Multara's ferry dock (Dividia's is painted on Lonestar Dunes): its
  // land end stands on the sand of the shore, so it never looks adrift.
  // bridgeon: where Bridgeon's back comes up, under the bridge. clock: the face of Countdown
  // Castle's clock on the Dividia plate, and its radius. dress: far things for the world view.
  ferry: { mul: [322, 430], div: [392, 434], w: 34, hit: 56 }, dock: [239, 391, 62], bridgeon: [378, 392, 26], signDx: { mul: -5, div: 12 },
  mystery: [512, -72, 64], isle: { w: 78, ride: 240, side: true },
  logo: { mul: [358, 181, 8.5], div: [215, 306, 9] }, // the round emblem on each Papa's Gym: the game draws its P
  clock: { at: [583, 230], r: 10 }, peeks: 3,
  glints: [[344, 250], [20, 62], [410, 227], [607, 377], [438, 477]],
  dress: [['compass', 20, 548, 86], ['islet-1', 490, 560, 62], ['islet-2', 340, -82, 50], ['sandbar', 140, 590, 66], ['reef', 392, 596, 48], ['rocks', 640, 560, 46], ['buoy', 349, 520, 15], ['pod', 566, 618, 52]],
  swim: [['whale', 262, 560, 48]],
  clouds: [['cloud-3', 358, 150, 34], ['cloud-4', 684, 478, 52], ['cloud-3', 8, 474, 30]],
};
const WIDE = {
  id: 'wide', view: 760, H: 510, land: 640, landH: 426.7, gap: 90, k: 640 / 1536, r: 17, bar: 60, sailZ: 1.8,
  mark: { mul: { w: 124, h: 70, drop: 19, row: true, fs: 15 }, div: { w: 100, h: 70, drop: 48, fs: 15 } }, hit: [100, 70],
  top: { mul: 80, div: 52 },
  mul: at([['m1', [310, 860]], ['m2', [680, 880]], ['m3', [1085, 890]], ['m4', [1265, 650]], ['m5', [905, 640]], ['m6', [590, 632]], ['m7', [245, 650]], ['m8', [430, 428]], ['m9', [740, 436]], ['m10', [1185, 418]], ['papa', [890, 240]], ['tower', [575, 256]]]),
  div: at([['d1', [250, 852]], ['d2', [550, 921]], ['d3', [925, 742]], ['d4', [1225, 872]], ['d5', [1335, 571]], ['d6', [1035, 426]], ['d7', [678, 611]], ['d8', [240, 496]], ['d9', [140, 166]], ['d10', [515, 266]], ['papa2', [1195, 150]]]),
  ends: { mul: [1462, 612], div: [62, 712] },
  amb: {
    mul: [['spark', 1170, 218, 12, 0], ['spark', 1068, 286, 8, 1.4], ['spark', 1262, 334, 9, 2.3], ['comet', 1080, 150, 18, 0], ['bolt', 902, 534, 13, 0], ['gear', 487, 318, 30, 0], ['puff', 424, 272, 13, 0], ['puff', 424, 272, 13, 2.4], ['glow', 806, 366, 36, 0], ['flag', 894, 58, 14, 0], ['spark', 610, 76, 9, 0.8],
      ['fall', 1278, 560, 10, 0.2], ['fall', 1296, 566, 10, 0.9], ['shine', 690, 816, 10, 0.6], ['shine', 640, 482, 10, 3.4]],
    div: [['puff', 1340, 366, 16, 0], ['puff', 1340, 366, 16, 2.6], ['fall', 664, 500, 11, 0], ['fall', 690, 506, 11, 0.5], ['fall', 716, 500, 11, 1], ['mist', 690, 574, 32, 0], ['drone', 1045, 62, 14, 0], ['drone', 1045, 62, 11, -5.5], ['bee', 1040, 322, 5.4, 0], ['bee', 1040, 322, 5.4, -2.2], ['cloudlet', 140, 96, 30, 0], ['lamp', 656, 738, 18, 0], ['glow', 256, 766, 36, 0], ['spark', 260, 746, 9, 1], ['boat', 860, 936, 17, 0], ['shine', 520, 870, 9, 1.6]],
  },
  ferry: { mul: [628, 422], div: [732, 436], w: 46, hit: 70 }, dock: [513, 364, 86], bridgeon: [702, 372, 38], signDx: { mul: 0, div: 0 },
  mystery: [1238, -100, 84], isle: { w: 100, ride: 300 },
  logo: { mul: [890, 146, 9.5], div: [1061, 86, 10] },
  clock: { at: [522, 127], r: 12.5 }, peeks: 4,
  glints: [[684, 150], [10, 70], [938, 164], [909, 302], [1197, 319]],
  dress: [['compass', 60, 578, 96], ['islet-1', 1130, 590, 88], ['islet-2', 710, -120, 70], ['sandbar', 280, 560, 112], ['reef', 850, 580, 78], ['rocks', 440, 618, 64], ['rocks', 1040, -92, 44], ['buoy', 676, 548, 22], ['pod', 990, 634, 84], ['cloud-wisp', 642, -98, 96]],
  swim: [['whale', 556, 572, 72]],
  clouds: [['cloud-3', 686, 140, 44], ['cloud-4', 1330, 498, 70], ['cloud-3', 16, 500, 40]],
};
export const LAYOUTS = { phone: PHONE, wide: WIDE };
export const landX = (L, land) => (land === 'div' ? L.land + L.gap : 0); // where a land's plate starts on the strip
export const worldW = (L) => L.land * 2 + L.gap;
export const panFor = (L, land) => (land === 'div' ? worldW(L) - L.view : 0);
const f1 = (n) => +n.toFixed(1);
// A place on a land's plate (plate pixels) in world units.
export const onPlate = (L, land, [px, py]) => [f1(landX(L, land) + px * L.k), f1(L.top[land] + py * L.k)];
// Every spot of a land in path order (also the keyboard order), in world units.
export const spotsOf = (L, land) => Object.entries(L[land]).map(([key, pt]) => { const [x, y] = onPlate(L, land, pt); return { key, land, x, y }; });
// The box a spot's button fills: its marker, and for a row marker the lower part of the
// landmark above it. Its bottom is `drop` under the spot's place.
export const markOf = (L, land) => L.mark[land];
export function hitBox(L, s) { const m = markOf(L, s.land); return { x0: s.x - m.w / 2, x1: s.x + m.w / 2, y0: s.y + m.drop - m.h, y1: s.y + m.drop }; }
// The part of that box the coin and the name cover.
export function labelBox(L, s) { const m = markOf(L, s.land), b = hitBox(L, s); return m.row ? { ...b, y0: b.y1 - L.r * 2 - 5 } : b; }
// Where something small sits by a spot's marker without covering any other spot's: the
// trainer's pin, or a peeking Kaimon. It is always on its own landmark, straight above its
// marker (C), or touching the marker's left (A) or right (B) side.
//   size   how big it is        lift   room to leave over the marker (a Gym flag)
//   order  which places to try first
// Returns its middle, its side, and how much of another marker it covers (0: clear).
export function perch(L, land, key, { size = L.r * 1.8, lift = 0, order = 'CAB' } = {}) {
  const spots = spotsOf(L, land), s = spots.find((q) => q.key === key), me = labelBox(L, s), m = markOf(L, land), pan = panFor(L, land);
  const side = m.row ? m.w / 2 - 4 : L.r * (/^d\d/.test(key) ? TWO : 1) + 1, level = m.row ? (me.y0 + me.y1) / 2 - 2 : me.y0 + L.r;
  const at = { C: [s.x + (m.row ? L.r * 0.7 : 0), me.y0 - (m.row ? 0 : lift) - size * 0.56], A: [s.x - side - size / 2, level], B: [s.x + side + size / 2, level] };
  const clash = ([x, y]) => {
    const b = { x0: x - size / 2, x1: x + size / 2, y0: y - size / 2, y1: y + size / 2 };
    if (b.x0 < pan + 2 || b.x1 > pan + L.view - 2 || b.y0 < L.bar) return 1e6; // off the window, or under the land buttons
    return spots.reduce((n, q) => { if (q.key === key) return n; const h = labelBox(L, q); return n + Math.max(0, Math.min(b.x1, h.x1) - Math.max(b.x0, h.x0)) * Math.max(0, Math.min(b.y1, h.y1) - Math.max(b.y0, h.y0)); }, 0);
  };
  const tries = [...order].map((k) => ({ x: f1(at[k][0]), y: f1(at[k][1]), size: f1(size), side: k, clash: clash(at[k]) }));
  return tries.find((t) => !t.clash) || tries.sort((a, b) => a.clash - b.clash)[0];
}
const TWO = 103 / 60; // how much wider than tall Dividia's two-part coin is
// Where a quest's bubble sits: up beside its region's landmark, on the side that covers
// no other spot's marker. avoid: boxes to keep off too (the trainer's pin, when it is on
// this same region): [{ x, y, size }].
// The trainer's pin: big enough to find at a glance (PIN marker radii across, half as big
// again as it was). Where the markers are packed too tight for that it is a size smaller,
// so it never sits on another place's coin. A sliver of a neighbour's sign is fine: the
// pin is drawn over the signs.
export const PIN = 2.7;
const PIN_SIZES = [PIN, 2.3, 1.8], PIN_SLIVER = 0.02;
export function pinFor(L, land, key, lift = 0) {
  let best = null;
  for (const k of PIN_SIZES) {
    best = perch(L, land, key, { size: L.r * k, lift });
    if (best.clash <= best.size * best.size * PIN_SLIVER) break;
  }
  return best;
}
export function questSpot(L, land, key, avoid = []) {
  const spots = spotsOf(L, land), s = spots.find((q) => q.key === key), me = labelBox(L, s), m = markOf(L, land), pan = panFor(L, land), size = L.r * 1.8;
  const up = me.y0 - size * (m.row ? 0.6 : 0.53), dx = m.row ? m.w * 0.36 : L.r * TWO + size * 0.22; // level with the foot of the landmark
  const over = (b, h) => Math.max(0, Math.min(b.x1, h.x1) - Math.max(b.x0, h.x0)) * Math.max(0, Math.min(b.y1, h.y1) - Math.max(b.y0, h.y0));
  const tries = [[s.x + dx, up], [s.x - dx, up], [s.x + dx * 0.55, up], [s.x - dx * 0.55, up], [s.x, up], [s.x + dx, up - size * 0.8], [s.x - dx, up - size * 0.8], [s.x, up - size]].map(([x, y]) => {
    const b = { x0: x - size / 2, x1: x + size / 2, y0: y - size / 2, y1: y + size / 2 };
    let clash = b.x0 < pan + 2 || b.x1 > pan + L.view - 2 || b.y0 < L.bar ? 1e6 : 0;
    for (const q of spots) if (q.key !== key) clash += over(b, labelBox(L, q));
    for (const a of avoid) if (a) clash += over(b, { x0: a.x - a.size / 2, x1: a.x + a.size / 2, y0: a.y - a.size / 2, y1: a.y + a.size / 2 });
    return { x: f1(x), y: f1(y), size: f1(size), clash };
  });
  return tries.find((t) => !t.clash) || tries.sort((a, b) => a.clash - b.clash)[0];
}
// The bridge: its two ends and its middle, in world units.
export function bridgeLine(L) {
  const a = onPlate(L, 'mul', L.ends.mul), b = onPlate(L, 'div', L.ends.div);
  return { a, b, mid: [f1((a[0] + b[0]) / 2), f1((a[1] + b[1]) / 2)], len: f1(Math.hypot(b[0] - a[0], b[1] - a[1])), tilt: f1(Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI) };
}

// ---------- the camera ----------
// Where the window looks: its top left corner in world units and how far it is zoomed.
// 'land' shows one land at full size. 'world' pulls back until the whole strip fits, and
// sits it in the middle of the space under the land buttons. 'sail' goes in close on the
// S.S. Equals at a land's stop.
export function camera(L, mode, land) {
  if (mode === 'sail') { // close on the ferry at a land's stop, for a crossing
    const z = L.sailZ, [fx, fy] = L.ferry[land];
    return { x: f1(fx - L.view / 2 / z), y: f1(Math.max(0, Math.min(L.H - L.H / z + 30, fy - L.H * 0.6 / z))), z };
  }
  if (mode !== 'world') return { x: panFor(L, land), y: 0, z: 1 };
  const z = +(L.view / worldW(L)).toFixed(4);
  const y0 = Math.min(L.top.mul, L.top.div), y1 = Math.max(L.top.mul, L.top.div) + L.landH;
  return { x: 0, y: f1((y0 + y1) / 2 - (L.bar + L.H) / 2 / z), z };
}
// The land under a point of the window (0 to 1 across) in the world view.
export const landAt = (L, fx) => (fx * worldW(L) < L.land + L.gap / 2 ? 'mul' : 'div');
// The spot nearest to a world point, for a tap on a landmark's picture. Its landmark
// stands above its coin, so the reach is measured from a little higher up. null when
// the tap is far from all of them.
export function nearestSpot(L, land, x, y) {
  let best = null, far = L.hit[0] * 0.7;
  for (const s of spotsOf(L, land)) { const d = Math.hypot(s.x - x, (s.y - L.r * 1.6 - y) * 0.85); if (d < far) { far = d; best = s.key; } }
  return best;
}

// ---------- what the map says for a save ----------
// The spot the Next up card is about, or null when it isn't about one place.
export function hereOf(nu) {
  if (nu?.kind === 'boss' && nu.second) return 'papa2'; // Papa's Gym 2 (nextup.js)
  if (nu?.kind === 'boss') return 'papa';
  const t = nu?.table ?? (nu?.kind === 'tricky' && nu.facts?.length ? tableOfFact(nu.facts[0]) : null);
  return t == null ? null : regionKey(t);
}

// The times table for the Missing Number Bridge: always a multiply one, whichever land
// the trainer is in. Hidden numbers are for facts a trainer knows, so it takes turns
// between the tables with a medal, then falls back to the one that is furthest along.
export function bridgeTable(p, now = Date.now()) {
  const tables = tablesFor(p, 'mul').map((t) => ({ t, ...medalProgress(p, t) }));
  const known = tables.filter((m) => m.tier);
  if (known.length) return known[turnOf(p, now) % known.length].t;
  return tables.reduce((a, b) => (b.count > a.count || (b.count === a.count && b.frac > a.frac) ? b : a)).t;
}

const theFacts = (r) => (r.land === 'div' ? `Dividing by ${r.n}` : `The ${regionTag(r.table)} times table`);

// One region for this save. gym: 'won' | 'ready' | 'locked' (rules from battle.js).
export function regionState(p, key) {
  const r = regionByKey(key), tag = regionTag(r.table);
  const m = medalProgress(p, r.table);
  const on = tablesFor(p, r.land).includes(r.table);
  const won = !!p.battles.champs[r.table], open = gymOpen(p, r.table);
  return { r, tag, on, won, tier: m.tier, next: m.next, count: m.count, frac: m.frac, top: m.top, gym: !open ? 'locked' : won ? 'won' : 'ready' };
}

// The words on a region's sheet. gymBtn is null while the gym is locked.
export function regionSheet(p, key) {
  const s = regionState(p, key), { r, tag } = s;
  return {
    ...s, title: r.name, what: theFacts(r),
    progress: s.top ? 'Every fact is a Star!' : s.count || !s.frac ? `${s.count} of 10 facts at ${LEVEL_LABEL[s.next]}` : `On the way to ${LEVEL_LABEL[s.next]}`, // some facts are part of the way there: not "0 of 10"
    practice: s.on ? `Practice the ${tag}` : null,
    gymBtn: s.on && s.gym !== 'locked' ? (s.won ? 'Battle again' : 'Battle!') : null,
    gymLine: !s.on ? `The ${tag} are turned off. A grown-up can turn them on.`
      : s.gym === 'locked' ? `To open it, get every ${tag} fact right on 2 different days.`
      : s.won ? `You won the ${r.badge}!` : `The gym is open. Win the ${r.badge}!`,
  };
}

export function landCount(p, land) {
  const tables = tablesFor(p, land);
  return { won: tables.filter((t) => p.battles.champs[t]).length, total: tables.length };
}

// Papa's Gym and the Hundred Tower. btn: the button starts something now. join: how close
// Papazilla (or Halfzilla, at the second gym) is to joining the trainer ('' before the first win).
export function placeState(p, key) {
  const { won, total } = landCount(p, 'mul');
  if (key === 'papa') {
    const open = bossUnlocked(p);
    return { key, name: "Papa's Gym", open, won: p.battles.boss > 0, btn: open ? 'Battle Boss Papa' : null, join: papaJoinLine(p, 'papa'),
      line: !open ? `To open it, win every badge in Multara. You have ${won} of ${total}.` : p.battles.boss > 0 ? 'Boss Papa wants a rematch.' : 'You won every badge. Boss Papa is waiting!' };
  }
  if (key === 'papa2') {
    const d = landCount(p, 'div'), open = papa2Open(p), beat = papa2Won(p);
    return { key, name: "Papa's Gym 2", open, won: beat, btn: open ? 'Battle Boss Papa' : null, join: papaJoinLine(p, 'papa2'),
      line: !open ? `To open it, win every badge in Dividia. You have ${d.won} of ${d.total}.` : beat ? 'Boss Papa and Halfzilla want a rematch.' : 'You won every badge. Boss Papa is waiting at the second location!' };
  }
  const st = towerState(p);
  return { key, name: 'Hundred Tower', open: st.open, won: st.open && st.caught === st.floors.length, btn: st.open ? 'Go to the tower' : null,
    line: !st.open ? 'To open it, beat Boss Papa and catch the Kaimon that comes after.' : `${st.caught} of ${st.floors.length} legendaries caught.` };
}

// The two ways across the sea between the lands. The S.S. Equals is the quick way: one
// card for the captain, once a day each way. The Missing Number Bridge is the long way, on
// foot: one finished round of missing-number cards and the trainer is on the far side.
// how: how today's fare for this crossing was used (fareHow), so the label can say so.
export function ferryWords(land, how = null) {
  const to = LANDS.find((l) => l.id !== land) || LANDS[1];
  const used = how === 'row' ? ' No fare again today.' : how ? ' Fare paid today.' : '';
  return { to: to.id, name: 'S.S. Equals', go: `Sail to ${to.name}`, label: `S.S. Equals, the ferry. Sail to ${to.name}.${used}` };
}
export const BRIDGE = {
  name: 'Missing Number Bridge', what: 'Find the hidden number.',
  line: 'One number hides in each of your times facts.',
  ferry: 'In a hurry? Sail on the S.S. Equals.', btn: 'Play',
  label: 'Missing Number Bridge. Find the hidden numbers to walk across.',
};
// Where a finished round walks the trainer to, or null. bridge: it was a bridge round (not a
// table's own missing-number round, and not the guided first game). cross: the land Home asked
// for. here: the land the trainer is in now. Only play.js calls this, when a round is finished.
export const bridgeWalk = ({ bridge, cross, here }) => (bridge && (cross === 'mul' || cross === 'div') && cross !== here ? cross : null);
// The bridge is the long way across, on foot. to: the land a round walks to (the other one),
// or null when this round goes nowhere (the guided first game): then it is just a place to play.
export function bridgeWords(to = null) {
  const land = to && LANDS.find((l) => l.id === to)?.name;
  if (!land) return { ...BRIDGE, walk: '', arrived: '' };
  return { ...BRIDGE, btn: `Walk to ${land}`, walk: `This is the long way across, on foot. Play one round and you walk to ${land}.`, arrived: `You walked across to ${land}!` };
}

// The far island in the fog. Until a trainer has won at Papa's Gym in both lands it is a
// secret: one line, and nowhere to go.
export const MYSTERY = { label: 'A far island in the fog', line: 'Nobody knows what is out there... yet.' };
// Once the fog has lifted it is the Isle of X, and Bridgeon is the way there. Its names
// are here, in one place.
export const ISLE = {
  name: 'Isle of X', label: 'Isle of X. Ride Bridgeon there.', hint: 'Isle of X. Zoom out to see it.',
  ride: 'Ride Bridgeon', rideLine: 'Bridgeon knows the secret way to the Isle of X.',
  soon: 'The cave is still asleep. Come back soon!', // shown if the island's screen is not in this build
};
// The name with its X drawn as a letter (italic, serif, its own color), so it can never be
// read as a times sign.
export const isleNameHTML = () => ISLE.name.replace(/X$/, '<i class="wm-x">X</i>');
// The ride there, in world units: Bridgeon comes up at the bridge, swims up the water
// between the lands and out to the island. ms: how long it takes.
export const RIDE_MS = 1500;
export function ridePath(L) {
  const b = bridgeLine(L), [x, y, w] = L.mystery, top = Math.min(L.top.mul, L.top.div);
  return [[b.mid[0], f1(b.mid[1] + L.r)], [f1(L.land + L.gap / 2), f1(top - L.isle.ride * 0.12)], [f1(x + w / 2 - L.isle.w * 0.5), f1(y + w * 0.35 + L.isle.w * 0.2)]];
}
// The tap or key that ends a trip early (a sail, or the ride to the island) does nothing
// else: for HUSH_MS after it (and after each tap that follows fast), no click gets through,
// on the map or on the screen a skipped ride opens. Without this the tap that skips a sail also pressed the place under the finger.
export const HUSH_MS = 350;
export function tapHush(ms = HUSH_MS) {
  let until = -1e9;
  return { start(now) { until = now + ms; }, quiet: (now) => now < until };
}
// One ride: done() is called once, when it ends or when a touch skips it, never twice.
export function oneRide(done) {
  let over = false;
  const end = () => { if (over) return false; over = true; done(); return true; };
  return { end, skip: end, isOver: () => over };
}

// The fare for a trip on the S.S. Equals: one answer. The captain shows a fact this trainer
// has practiced and asks for its twin in the land they are sailing to: a times fact and its
// division going to Dividia ("6 × 7 = 42, so 42 ÷ 6 = ?"), the other way round going to
// Multara. A trainer with nothing practiced yet gets an easy one from the 2s or the 1s.
// Only tables a grown-up has left on in both lands are used, when there are any.
//   { to, show, ask, known }   show and ask are fact ids
export function fareFor(p, to, rnd = Math.random) {
  const mul = new Set(tablesFor(p, 'mul').map(String)), div = new Set(tablesFor(p, 'div'));
  const tables = (pick) => Array.from({ length: 10 }, (_, k) => k + 1).filter(pick);
  let ts = tables((t) => mul.has(String(t)) && div.has('d' + t));
  if (!ts.length) ts = tables((t) => (to === 'div' ? div.has('d' + t) : mul.has(String(t))));
  if (!ts.length) ts = tables(() => true);
  const ids = (t, i) => ({ m: `${t}x${i}`, d: `${t * i}/${t}` });
  const right = (id) => (p.facts?.[id]?.c || 0) > 0;
  const pairs = ts.flatMap((t) => Array.from({ length: 10 }, (_, k) => [t, k + 1]));
  let pool = pairs.filter(([t, i]) => { const f = ids(t, i); return right(f.m) || (to === 'mul' && right(f.d)); });
  const known = pool.length > 0;
  const real = pool.filter(([t, i]) => t > 1 && i > 1); // "times 1" is no fare at all, when there is anything else
  if (real.length) pool = real;
  if (!known) { const easy = [2, 1].find((t) => ts.includes(t)) ?? ts[0]; pool = [2, 3, 4, 5].map((i) => [easy, i]); }
  const [t, i] = pool[Math.min(pool.length - 1, Math.floor(rnd() * pool.length))], f = ids(t, i);
  return to === 'div' ? { to, show: f.m, ask: f.d, known } : { to, show: f.d, ask: f.m, known };
}
// The fare card's words. say: the whole question for a screen reader.
export function fareWords(card) {
  const land = LANDS.find((l) => l.id === card.to).name, full = factTextFull(card.ask);
  return {
    title: 'All aboard!', ticket: `Ticket to ${land}`, fare: 'The fare is one answer.', prize: 'Fair winds', bonus: `+${FARE.xp} XP`,
    skip: 'Skip the fare and row', go: 'Set sail', later: 'next time',
    say: `${tellWords(cardFor(card.show))}, so ${askWords(cardFor(card.ask)).replace(/^W/, 'w')}`,
    right: `Fair winds! +${FARE.xp} XP.`, wrong: `Good try! ${full}. Hop on anyway.`,
  };
}
// Why pay the fare: a right answer earns fair winds, a little more XP for that answer. It is
// the same bonus a Fair Share pack gives, and it rides on the answer itself (opts.xp of
// answer() in actions.js), so nothing new is saved or sent. Skipping earns nothing.
export const FARE = { xp: 20 };
export const fareBonus = (ok) => (ok ? FARE.xp : 0);
// No ticket means you row. Skipping the fare never takes anything a trainer has earned: it
// costs time, and it is a little funny. The same crossing in a small rowboat, slowly, while
// the S.S. Equals sails past. A tap does not hurry it (that is the point), and the trainer
// is in the new land only when the boat lands. With reduced motion it is a short still
// with the same words.
export const ROW = { ms: 9000, still: 1500, go: 'No ticket? Grab an oar!', done: 'Phew. That was a long row.' };
// A trip on the S.S. Equals takes this long. It is the one number for the trip: the map's
// CSS reads it (--trip on the stage), and Home's second-tap guard, Mossyshark's crossing
// (js/ui/mossy.js), the story that waits for the ship (app.js) and the music's slow change
// (FERRY_FADE in js/core/music.js) all go by it. Rowing must stay clearly slower (ROW.ms).
export const SAIL_MS = 4800;
// There are two ways to the other land: the S.S. Equals, and a round on the Missing Number
// Bridge. Looking is free (the compass, a pinch); a sideways swipe only looks, and says so. And once today's fare for a crossing
// is used, the ship says why it asks nothing.
export const CROSS = { line: 'Sail or walk the bridge to cross.', paid: 'Fare paid today. All aboard!', row: 'No fare again today. All aboard!' };
export const rowPlan = (reduced) => (reduced ? { ms: ROW.still, still: true } : { ms: ROW.ms, still: false });
// How a trainer crosses after tapping the ferry. No card was shown (not the first crossing
// that way today, and so on): the ferry. The card was answered, right or wrong: the ferry.
// The card was skipped: the rowboat.
export const tripFor = ({ card, paid }) => (card && !paid ? 'row' : 'ferry');
// The captain asks once a day each way: the first crossing to a land each day. After that
// the ship just sails. log is what this device remembers for one trainer: { day, mul, div }.
export const fareDue = (log, to, day) => !(log && log.day === day && log[to]);
// how: 'paid' (the card was answered, right or wrong) or 'row' (it was skipped and rowed).
export const fareUsed = (log, to, day, how = 'paid') => ({ ...(log && log.day === day ? log : {}), day, [to]: how });
// How today's fare to a land was used: 'paid', 'row', or null when the captain will still ask.
export const fareHow = (log, to, day) => (fareDue(log, to, day) ? null : log[to] === 'row' ? 'row' : 'paid');
// For the map: how today's fare to each land was used ({ mul, div }).
export const fareState = (log, day) => ({ mul: fareHow(log, 'mul', day), div: fareHow(log, 'div', day) });
// One fare card at a time: a second tap while one is open does nothing.
let fareBusy = false;
export const fareBegin = () => (fareBusy ? false : (fareBusy = true));
export const fareEnd = () => { fareBusy = false; };

// What a screen reader says for a spot.
export function spotLabel(p, key, here = false) {
  const r = regionByKey(key), tail = here ? ' Next up is here.' : '';
  if (!r) { const s = placeState(p, key); return `${s.name}. ${s.open ? 'Open.' : 'Locked.'}${tail}`; }
  const s = regionState(p, key);
  if (!s.on) return `${r.name}. ${theFacts(r)}. Turned off.`;
  return `${r.name}. ${theFacts(r)}.${s.tier ? ` ${LEVEL_LABEL[s.tier]} medal.` : ''}${s.won ? ' Badge won.' : s.gym === 'ready' ? ' Gym open.' : ''}${tail}`;
}

// ---------- pictures ----------
// Every picture on the map comes through here. null means "not painted", and the map
// draws a plain shape or leaves the piece out. To swap in new art, drop the file in
// assets/map/ and run gen-sw.
//   spot      the picture on a region's, Papa's Gym's or the tower's sheet
//   land      a painted piece of the map: the plates (mul-phone, mul-wide, div-phone,
//             div-wide), sea, bridge, ferry, bridgeon, and the small things that move
export function mapPic(what, key) {
  if (what !== 'spot') return mapSrc(key);
  if (key === 'papa' || key === 'papa2') return gymSrc(key === 'papa2' && hasArt('scenes/gyms/thumb', 'papa2') ? 'papa2' : 'papa', true);
  if (key === 'tower') return sceneSrc('tower', true);
  const t = regionByKey(key).table;
  return hasArt('scenes/thumb', t) ? sceneSrc(String(t), true) : null;
}
const art = (name, cls, style = '') => { const src = mapPic('land', name); return src ? `<img class="${cls}" src="${src}" alt="" draggable="false" decoding="async"${style ? ` style="${style}"` : ''}>` : ''; };
const box = (x, y, w, h) => `--x:${f1(x)};--y:${f1(y)};--w:${f1(w)}${h == null ? '' : `;--h:${f1(h)}`}`;

// ---------- drawing: the painted world ----------
// A smooth closed line through points, for the plain shapes that stand in for a plate.
export function smooth(pts) {
  const n = pts.length, P = (i) => pts[(i + n) % n];
  let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const [a, b, c, e] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
    d += `C${f1(b[0] + (c[0] - a[0]) / 6)} ${f1(b[1] + (c[1] - a[1]) / 6)} ${f1(c[0] - (e[0] - b[0]) / 6)} ${f1(c[1] - (e[1] - b[1]) / 6)} ${f1(c[0])} ${f1(c[1])}`;
  }
  return d + 'Z';
}
const blob = (x, y, rx, ry, seed) => smooth(Array.from({ length: 9 }, (_, i) => {
  const a = (i / 9) * Math.PI * 2, k = 1 + 0.09 * Math.sin(seed * 12.9 + i * 2.4) + 0.05 * Math.cos(seed * 4.1 + i * 4.7);
  return [x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k];
}));

// A land's plate. With no painting, a plain island (or ten) in sand and grass.
function plate(L, land) {
  const x = landX(L, land), y = L.top[land], src = mapPic('land', `${land}-${L.id}`);
  if (src) return `<img class="wm-plate" src="${src}" alt="" draggable="false" decoding="async" style="${box(x, y, L.land, L.landH)}">`;
  const isle = (d) => `<path d="${d}" fill="#F4E2AE" stroke="${INK}" stroke-width="3"/><path d="${d}" fill="#9ADB9C" transform-origin="center" transform="scale(.9)" style="transform-box:fill-box"/>`;
  const body = land === 'mul' ? isle(blob(L.land / 2, L.landH / 2, L.land * 0.44, L.landH * 0.42, 2))
    : spotsOf(L, land).map((s, i) => isle(blob(s.x - x, s.y - y - L.r, L.hit[0] * 0.56, L.hit[0] * 0.44, i + 3))).join('');
  return `<svg class="wm-plate" viewBox="0 0 ${L.land} ${f1(L.landH)}" style="${box(x, y, L.land, L.landH)}">${body}</svg>`;
}

// The painted bridge. Its towers stand on the two landings, and it leans to reach them.
function bridgeArt(L) {
  const b = bridgeLine(L), w = b.len * 760 / 640, h = w * 266 / 760;
  return art('bridge', 'wm-bridge-art', `${box(b.mid[0] - w / 2, b.mid[1] - h * 0.8, w, h)};--tilt:${b.tilt}deg`);
}

// Things that move by themselves. Each is one small picture (or a dot of light drawn in
// CSS) with one keyframe animation in map.css. A piece with no picture is left out.
// They all sit in one layer over everything that stays still (.wm-live), so the browser
// never has to split the still painting into pieces to draw them.
const AMB_PIC = { spark: 'spark', shine: 'glint', comet: 'comet', bolt: 'bolt', gear: 'gear', gear2: 'gear', puff: 'puff', flag: 'flag', drone: 'drone', cloudlet: 'cloud-3', boat: 'boat' };
const moving = (kind, x, y, s, d = 0) => {
  const st = `--x:${f1(x)};--y:${f1(y)};--s:${s};--d:${d}s`;
  return AMB_PIC[kind] ? art(AMB_PIC[kind], `wa wa-${kind}`, st) : `<i class="wa wa-${kind}" style="${st}"></i>`;
};
const ambient = (L, land, more = '') => `<div class="wm-amb" data-amb="${land}">${L.amb[land].map(([kind, px, py, s, d]) => moving(kind, ...onPlate(L, land, [px, py]), s, d)).join('')}${more}</div>`;

// Countdown Castle's clock tells the real time. Its two hands are turned by CSS alone:
// one turn an hour and one turn every twelve, each started part of the way round.
export function clockHands(now = Date.now()) {
  const t = new Date(now), s = t.getMinutes() * 60 + t.getSeconds(), h = (t.getHours() % 12) * 3600 + s;
  return { min: -s, hour: -h, minDeg: f1(s / 10), hourDeg: f1(h / 120) }; // seconds already gone, and the same as angles
}
function clockHTML(L, now) {
  const [x, y] = onPlate(L, 'div', L.clock.at), h = clockHands(now);
  return `<span class="wm-clock" style="--x:${x};--y:${y};--s:${L.clock.r}"><i class="wm-hand hr" style="--d:${h.hour}s;--a:${h.hourDeg}deg"></i><i class="wm-hand min" style="--d:${h.min}s;--a:${h.minDeg}deg"></i></span>`;
}

// The sea between and around the lands: glints, low clouds, the S.S. Equals going back and
// forth, Bridgeon's back coming up beside the bridge, and a few far things for the world view.
function seaLife(L) {
  const [bx, by, bs] = L.bridgeon, f = L.ferry;
  const back = art('bridgeon', 'wm-rise');
  return `${L.glints.map(([x, y], i) => art('glint', 'wa wa-glint', `--x:${x};--y:${y};--s:${7 + (i % 3) * 2};--d:${f1((i * 1.7) % 6)}s`)).join('')}
    ${L.clouds.map(([name, x, y, w], i) => art(name, 'wm-low', `${box(x - w / 2, y - w / 4, w)};--d:${-i * 9}s`)).join('')}
    ${back ? `<span class="wm-bridgeon" style="${box(bx - bs / 2, by - bs * 0.36, bs)}">${back}</span>` : ''}
    <span class="wm-ferry-art" style="${ferryBox(L, f.w)}"><i class="wm-wake"></i>${art('ferry', 'wm-bob') || FERRY_DRAWN}</span>`;
}
// The S.S. Equals sits at the trainer's land and crosses when the land changes (map.css
// moves it by --dx, --dy). Its picture is in the moving layer; its button is below.
const FERRY_DRAWN = `<svg class="wm-bob" viewBox="-40 -32 80 52"><g stroke="${INK}" stroke-width="3" stroke-linejoin="round"><path d="M8-15V-27H17V-15" fill="#FF6B4A"/><rect x="-26" y="-16" width="52" height="12" rx="6" fill="#fff"/><path d="M-13-4V3M13-4V3" fill="none"/><rect x="-30" y="2" width="60" height="14" rx="7" fill="#FFD23F"/></g></svg>`;
const ferryBox = (L, w) => { const f = L.ferry; return `${box(f.mul[0] - w / 2, f.mul[1] - f.w * 0.9, w)};--dx:${f1(f.div[0] - f.mul[0])};--dy:${f1(f.div[1] - f.mul[1])}`; };
// fare: how today's fare to each land was used (fareState). A used one shows the stamped
// ticket on the button for that crossing.
function ferryHTML(L, land, fare = {}) {
  const f = L.ferry, how = fare[ferryWords(land).to] || null, w = ferryWords(land, how);
  return `<button class="wm-ferry${how ? ' paid' : ''}" data-ferry style="${ferryBox(L, f.hit)};--fh:${f1(f.w * 0.88)}" aria-label="${w.label}"><span class="wm-sail"><b>${w.name}</b><span class="wm-go"><span data-sail>${w.go}</span>${GO_ARROW}${iconImg('ticket-stamped', 28, 'wm-paid')}</span></span></button>`;
}
const GO_ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12H18M13 6.5 18.5 12 13 17.5" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
// Boss Papa's P on the round emblem of each of his gyms (the paintings leave it blank).
const logos = (L) => ['mul', 'div'].map((land) => { const [px, py, d] = L.logo[land], [x, y] = onPlate(L, land, [px, py]); return `<b class="wm-logo" style="--x:${x};--y:${y};--s:${d}">P</b>`; }).join('');
// The rowboat, for a crossing without a ticket. It is put on the map only while someone
// rows (bindMap's row), so it costs nothing the rest of the time. The painted one
// (assets/fx/rowboat.webp: a trainer rowing, facing right) is used when it is there;
// without it the ferry's picture, small, with a drawn oar.
const OAR = `<svg class="wm-oar" viewBox="0 0 40 40" aria-hidden="true"><path d="M30 6 13 30" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/><path d="M14.5 24.5c-4 1-7.5 5-8 10 5 .5 9.5-2 11.5-6Z" fill="#E3AE6C" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/></svg>`;
export function rowboatHTML(L, to) {
  const f = L.ferry, w = f.w * 1.1, painted = hasArt('fx', 'rowboat');
  const from = to === 'div' ? 'mul' : 'div', lane = f.w * 0.62; // it rows a little nearer than the ferry's lane
  const boat = painted ? `<img src="${fxSrc('rowboat')}" alt="" draggable="false">` : `${art('ferry', 'wm-rb-ferry') || FERRY_DRAWN}${OAR}`;
  return `<span class="wm-rowboat${painted ? '' : ' plain'}" aria-hidden="true" style="${box(-w / 2, -w * 0.38, w)};--f0x:${f[from][0]};--f0y:${f1(f[from][1] + lane)};--f1x:${f[to][0]};--f1y:${f1(f[to][1] + lane)};--flip:${to === 'div' ? 1 : -1}"><span class="wm-rb">${boat}</span></span>`;
}
// Things that stay still in the sea: Multara's ferry dock, and far things that only show
// in the world view (a compass, tiny islets, a sandbar, a reef, rocks, a buoy).
const dressing = (L) => art('dock', 'wm-dress', box(...L.dock)) + L.dress.filter(([name]) => !FAR[name]).map(([name, x, y, w]) => art(name, 'wm-dress', box(x, y, w))).join('');
// Some of those far things can be tapped in the world view (js/core/islets.js). Three are
// secret spots: up is the one awake now, and a small sparkle is all that says so. The others
// just do something silly. The first of a kind is the button (Multara's sea has two rocks).
const FAR = Object.fromEntries([...Object.values(ISLETS).map((i) => [i.art, { islet: i.id, label: i.label }]), ...Object.entries(PLAYFUL).map(([k, v]) => [k, { play: k, label: v.label }])]);
export function seaSpotsHTML(L, { up = null, tide = true, fry = false } = {}) {
  const seen = new Set();
  return [...L.dress, ...L.swim].filter(([name]) => FAR[name]).map(([name, x, y, w], i) => {
    const f = FAR[name], pic = art(name, 'wm-far-pic');
    if (!pic) return '';
    if (seen.has(name)) return art(name, 'wm-dress', box(x, y, w));
    seen.add(name);
    const on = f.islet && f.islet === up, cls = `${f.islet ? ' is-' + f.islet : ' play-' + f.play}${on ? ' up' : ''}${f.islet === 'bar' && !tide ? ' high' : ''}`;
    return `<button class="wm-far${cls}" ${f.islet ? `data-seaspot="${f.islet}"` : `data-playful="${f.play}"`} inert style="${box(x, y, w)};--d:${-i * 1.3}s" aria-label="${f.label}${on ? '. Something sparkles there!' : ''}">${pic}${on ? art('glint', 'wm-far-glint') + art('glint', 'wm-far-glint b') : ''}${fry && f.islet === 'bar' ? `<span class="wm-far-fries">${`<img src="${fxSrc('fry')}" alt="" draggable="false">`.repeat(4)}</span>` : ''}</button>`;
  }).join('');
}

// High clouds that frame the world view and part when the camera goes down to a land,
// and XYbuddy crossing the sky once this trainer has seen it.
function sky(p) {
  const bird = byId('xybuddy'), seen = bird && p.dex?.xybuddy?.seen && (mapPic('land', 'xybuddy-fly') || REAL_ART.has(bird.art));
  return `${art('cloud-1', 'wm-cloud c1')}${art('cloud-2', 'wm-cloud c2')}${art('cloud-4', 'wm-cloud c3')}${art('cloud-bank', 'wm-cloud c5')}
    ${seen ? `<img class="wm-bird${mapPic('land', 'xybuddy-fly') ? ' fly' : ''}" src="${mapPic('land', 'xybuddy-fly') || kaimonSrc(bird)}" alt="" draggable="false" decoding="async">` : ''}`;
}

// Kaimon this trainer has caught, peeking out beside their landmarks: the regions with the
// most caught come first. The region Next up is about has the trainer's pin there instead.
export function peekers(p, land, here, max = 2) {
  const out = [];
  for (const r of regionsOf(land)) {
    if (r.key === here) continue;
    const got = regionSpecies(r.table).filter((s) => p.dex[s.id]?.caught).sort((a, b) => b.stage - a.stage);
    if (got.length) out.push({ key: r.key, species: got[0], n: got.length });
  }
  return out.sort((a, b) => b.n - a.n).slice(0, max);
}

// ---------- drawing: spots ----------
const LOCK = '<span class="wm-lock"><svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="2.6" fill="currentColor"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0V10.5" fill="none" stroke="currentColor" stroke-width="2.6"/></svg></span>';
// A coin: a white ring that fills toward the next medal, around the region's color.
const coin = (frac) => `<svg class="wm-ring" viewBox="0 0 60 60"><circle cx="30" cy="30" r="28" fill="#fff" stroke="${INK}" stroke-width="4"/>${frac > 0 ? `<circle class="wm-fill" cx="30" cy="30" r="23.4" pathLength="100" stroke-dasharray="${Math.max(4, Math.round(frac * 100))} 100" transform="rotate(-90 30 30)"/>` : ''}<circle class="wm-core" cx="30" cy="30" r="19.6"/><path class="wm-shine" d="M15.5 24.5a15.6 15.6 0 0 1 29 0c-5-3.2-24-3.2-29 0Z"/></svg>`;
// Dividia's coin has two parts, so its sign can never be read as a minus or a plus: a
// white half that holds the drawn ÷ in navy (fat dots, clear gaps, no outline to close
// them up), and the number on the region's color. The ring fills the same way.
const coin2 = (frac) => `<svg class="wm-ring" viewBox="0 0 103 60"><rect x="2" y="2" width="99" height="56" rx="28" fill="#fff" stroke="${INK}" stroke-width="4"/>${frac > 0 ? `<rect class="wm-fill" x="6.6" y="6.6" width="89.8" height="46.8" rx="23.4" pathLength="100" stroke-dasharray="${Math.max(4, Math.round(frac * 100))} 100"/>` : ''}<rect class="wm-core" x="10.4" y="10.4" width="82.2" height="39.2" rx="19.6"/><path d="M30 10.4H51V49.6H30A19.6 19.6 0 0 1 30 10.4Z" fill="#fff" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/></svg>`;
const xy = (q) => `--x:${q.x};--y:${q.y}`;
const colors = (type) => { const t = TYPES[type]; return `--rc:${t.color};--rl:${t.light};--ri:${t.ink}`; };
const PLACE_MARK = { papa: 'P', papa2: 'P', tower: '100' };

// A name on two lines: the words split as evenly as they can be.
const twoLines = (name) => {
  const w = name.split(' ');
  if (w.length < 2) return esc(name);
  const k = w.length > 2 && w[0].length + w[1].length < w.slice(2).join(' ').length + 4 ? 2 : 1;
  return `${esc(w.slice(0, k).join(' '))}<br>${esc(w.slice(k).join(' '))}`;
};

// A spot's marker: a coin with its number, and its name on a plate under it. The medal,
// the badge and the Gym flag are pinned around the coin.
function spotHTML(p, q, here, glow) {
  const r = regionByKey(q.key), label = esc(spotLabel(p, q.key, here));
  if (!r) {
    const s = placeState(p, q.key);
    return `<button class="wm-spot wm-place wm-${q.key === 'tower' ? 'tower' : 'papa'}${s.open ? ' open' : ' locked'}${here ? ' here' : ''}" data-spot="${q.key}" style="${xy(q)};${colors(q.key === 'tower' ? 'legend' : 'papa')}" aria-label="${label}">
      <span class="wm-pic">${coin(0)}<b class="wm-n">${PLACE_MARK[q.key]}</b>${s.open ? '' : LOCK}${flagged(p, q.key) ? `<span class="wm-gym${glow ? ' sup-glow' : ''}">Gym!</span>` : ''}</span><span class="wm-name">${twoLines(s.name)}</span></button>`;
  }
  const s = regionState(p, q.key), ready = s.on && s.gym === 'ready', div = r.land === 'div';
  return `<button class="wm-spot${here ? ' here' : ''}${s.on ? '' : ' off'}" data-spot="${q.key}" style="${xy(q)};${colors(r.type)}" aria-label="${label}">
    <span class="wm-pic${div ? ' wm-two' : ''}">${div ? `${coin2(s.frac)}<i class="wm-sg">${SIGN}</i><b class="wm-n${r.n > 9 ? ' long' : ''}">${r.n}</b>` : `${coin(s.frac)}<b class="wm-n">${r.n}<small>s</small></b>`}
    ${ready ? `<span class="wm-gym${glow ? ' sup-glow' : ''}">Gym!</span>` : ''}</span>
    <span class="wm-name">${twoLines(r.name)}${s.tier ? itemImg('medal-' + s.tier, 'wm-medal') : ''}${s.won ? badgeImg(r.table, 'wm-badge') : ''}</span></button>`;
}
// The drawn sign alone: the button's label already says what the spot is.
const SIGN = DIV_SIGN.replace(/<span class="sr-only">.*?<\/span>/, '');
// Is this spot's gym open and not yet won (so it flies a Gym flag)?
// Boss Papa's two gyms fly it too, from the day they open until he is beaten there.
export const flagged = (p, key) => {
  const r = regionByKey(key);
  if (!r) { if (key !== 'papa' && key !== 'papa2') return false; const s = placeState(p, key); return s.open && !s.won; }
  const s = regionState(p, key);
  return s.on && s.gym === 'ready';
};

// A land's crest: a painted medal with the land's sign drawn on it by the game (the ÷ is
// always the drawn one). With no painting, a plain round badge in the land's color.
const crest = (l) => `<span class="wm-crest wm-crest-${l.id}">${art('crest-' + l.id, 'wm-crest-pic')}<b>${signHTML(l.sym)}</b></span>`;
const SHIELD = '<svg class="wm-shield" viewBox="0 0 16 18" aria-hidden="true"><path d="M8 1.2 14.5 3.4V8.6C14.5 12.6 11.8 15.5 8 16.8 4.2 15.5 1.5 12.6 1.5 8.6V3.4Z" fill="#FFD23F" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';

const globeLabel = (says, here) => `${says}${here ? ' You are here.' : ''} Zoom in.`;
// A land in the world view: the whole land is the button. It has no sign of its own: the
// buttons over the map already name each land and count its badges. The trainer's face
// shows where they really are (hereHTML).
function globeHTML(p, L, id) {
  const l = LANDS.find((x) => x.id === id), c = landCount(p, id), here = currentLand(p) === id;
  const says = `${l.name}. ${c.won} of ${c.total} badges.`;
  return `<button class="wm-globe" data-zoom="${id}" data-says="${says}" inert style="${box(landX(L, id), L.top[id], L.land, L.landH)}" aria-label="${globeLabel(says, here)}"></button>`;
}

// The far island, for the world view only. In the fog it is a secret (the painting's flag is
// blank: the game draws its question mark). When isle is true the fog has lifted: the Isle
// of X, with its name and a small flag with the letter x. lift: the fog is lifting right now
// (the one time it is shown), so the fog is drawn over the island to blow away.
// With no painting there is no island.
const X_FLAG = `<svg class="wm-xflag" viewBox="0 0 30 34" aria-hidden="true"><path d="M5 3V32" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/><path d="M6.5 4.5H25l-4.5 6 4.5 6H6.5Z" fill="#E63946" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><text x="13.5" y="14.2" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-weight="700" font-size="10.5" fill="#fff">x</text></svg>`;
function farHTML(L, { isle = false, lift = false } = {}) {
  const [x, y, w] = L.mystery, cx = x + w / 2, cy = y + w * 0.35;
  const here = art('isle', 'wm-isle-pic');
  if (isle && here) {
    return `<button class="wm-isle${L.isle.side ? ' to-side' : ''}" data-isle inert style="${box(cx, cy, L.isle.w)}" aria-label="${ISLE.label}"><span class="wm-isle-in">${here}${X_FLAG}${art('glint', 'wm-isle-glint')}${lift ? art('mystery', 'wm-fog') : ''}</span><span class="wm-name wm-isle-name">${isleNameHTML()}</span></button>`;
  }
  const pic = art('mystery', 'wm-mystery-pic');
  return pic ? `<button class="wm-mystery" data-mystery inert style="${box(cx, cy, w)}" aria-label="${MYSTERY.label}"><span class="wm-mystery-in">${pic}<b aria-hidden="true">?</b></span></button>` : '';
}
// Bridgeon with a rider, for the ride to the island. It waits out of sight at the bridge.
function riderHTML(L) {
  const [a, b, c] = ridePath(L), w = L.isle.ride;
  return `<img class="wm-rider" src="${fxSrc('bridgeon-ride')}" alt="" draggable="false" decoding="async" aria-hidden="true" style="${box(-w / 2, -w * 0.3, w)};--r0x:${a[0]};--r0y:${a[1]};--r1x:${b[0]};--r1y:${b[1]};--r2x:${c[0]};--r2y:${c[1]}">`;
}
const UP_ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M9.5 7H17V14.5" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// The camera as CSS, one transform for each layer. The sea moves a little less than the
// land and the sky a little more, which is all the depth there is.
export function cameraCSS(L, cam) {
  const zw = L.view / worldW(L), t = (cam.z - zw) / (1 - zw); // 0 in the world view, 1 in a land
  const off = cam.x + L.view / 2 / cam.z - worldW(L) / 2; // how far the window's middle is from the world's
  const move = (x, y, z) => `translate3d(calc(${f1(x)} * var(--u)),calc(${f1(y)} * var(--u)),0) scale(${+z.toFixed(4)})`;
  return { world: move(-cam.x * cam.z, -cam.y * cam.z, cam.z), sea: move(-off * 0.28, 0, 1.06 + t * 0.3), sky: move(-off * 0.5, 0, 1 + t * 0.62) };
}

// face: the trainer's face for the "you are here" pin. glow: a ready gym glows.
// One land's markers: its spots, the Kaimon that peek out, the trainer's pin and any quest
// bubbles. opts: face, glow, markers (as mapHTML).
function landHTML(p, L, id, { face = '', glow = false, markers = [] } = {}) {
  const land = currentLand(p), here = hereOf(nextUp({ ...p, land: id }));
  const list = spotsOf(L, id), q = list.find((s) => s.key === here);
  const peek = peekers(p, id, here, L.peeks).map((k) => { const at = perch(L, id, k.key, { size: L.r * 2, order: 'BA' }); return at.clash ? '' : `<img class="wm-peek" src="${kaimonSrc(k.species)}" alt="" draggable="false" decoding="async" style="${xy(at)};--s:${at.size}">`; }).join('');
  const pin = q && pinFor(L, id, q.key, flagged(p, q.key) ? L.r * 1.5 : 0);
  const m = markOf(L, id);
  // A quest's bubble comes right after its region's button, so that is the keyboard order too.
  const quest = (key) => markers.filter((k) => regionKey(k.region) === key).map((k) => {
    const at = questSpot(L, id, key, [key === here ? pin : null]);
    return `<button class="wm-quest" data-quest="${key}" style="${xy(at)};--s:${at.size}" aria-label="${esc(k.label)}"><span class="wm-quest-face">${k.face || ''}</span>${k.quiet ? '' : iconImg('quest', 40, 'wm-quest-ic')}</button>`;
  }).join('');
  return `<div class="wm-land${m.row ? ' wm-rows' : ''}" data-land-spots="${id}" style="--hw:${m.w};--hh:${m.h};--drop:${m.drop};--fs:${m.fs}" role="group" aria-label="${LANDS.find((l) => l.id === id).name}"${id === land ? '' : ' inert'}>
      <span class="wm-peeks" aria-hidden="true">${peek}</span>
      ${list.map((s) => spotHTML(p, s, s.key === here, glow) + quest(s.key)).join('')}
      ${q ? `<span class="wm-pin to-${pin.side}" style="${xy(pin)};--s:${pin.size}" aria-hidden="true"><span class="wm-tear"><span>${face}</span></span></span>` : ''}</div>`;
}
// The trainer's face in the world view, standing on the place Next up is about in each
// land (the one for the land they are in shows). No place, no face.
// It is big there (HERE px across, whatever the zoom), so by the bridge it steps aside
// far enough to leave the bridge's name clear.
export const HERE = { phone: 50, wide: 60 };
export function hereAt(L, s) {
  const z = L.view / worldW(L), half = HERE[L.id] / 2 / z, [bx, by] = bridgeLine(L).mid, y = f1(s.y - L.r * 1.4);
  const foot = y - 8 / z, top = foot - HERE[L.id] / z; // the face's own box, in world units
  const nameHalf = L.r * 5.2, nameTop = by - L.r * 5.4, nameFoot = by - L.r * 2.2; // the bridge's name in the world view (measured)
  const beside = top < nameFoot && foot > nameTop && Math.abs(s.x - bx) < half + nameHalf + 4;
  return { x: !beside ? s.x : f1(s.x < bx ? bx - nameHalf - half - 4 : bx + nameHalf + half + 4), y };
}
export function hereHTML(p, L, face = '') {
  return `<div class="wm-heres" aria-hidden="true">${['mul', 'div'].map((id) => {
    const s = spotsOf(L, id).find((q) => q.key === hereOf(nextUp({ ...p, land: id }))), at = s && hereAt(L, s);
    return s ? `<span class="wm-here" data-here="${id}" style="--x:${at.x};--y:${at.y}"><span class="wm-tear"><span>${face}</span></span></span>` : '';
  }).join('')}</div>`;
}
// Everything on the map that changes when an answer is saved (rings, medals, the pin, the
// world view's face), for bindMap's refresh: Home calls it after the ferry's fare, the one
// card answered on the map itself.
export const landsHTML = (p, L, opts = {}) => landHTML(p, L, 'mul', opts) + landHTML(p, L, 'div', opts) + hereHTML(p, L, opts.face);

// isle: the fog has lifted and the Isle of X shows (Home decides: Papa's Gym won in both
// lands). lift: this is the time the fog lifts, so the map plays that moment.
// What moves (wm-live) is drawn right over the painting and under every sign, so a glow
// or a puff never washes out a letter.
// markers: quests that stand on a region, from Home: [{ region, face, label, onTap }].
//   region  a region key or save key ('d2')      face   a trainer's face, as HTML
//   label   what a screen reader says, and the words on the region's sheet
//   onTap   () what a tap does (Home calls it: for the bubble, and for the sheet's row)
//   quiet   true: nothing to do there right now, so the face shows without the "!" bubble
// Each is a little bubble with the face on that region's landmark, in its land's view.
// fare: how today's fare to each land was used (fareState), for the ferry button.
export function mapHTML(p, L, { face = '', glow = false, now = Date.now(), isle = false, lift = false, markers = [], fare = {}, sea = {} } = {}) {
  const land = currentLand(p), b = bridgeLine(L), css = cameraCSS(L, camera(L, 'land', land));
  const spots = (id) => landHTML(p, L, id, { face, glow, markers });
  return `<div class="wm-stage wm-${L.id}${isle && lift ? ' lift' : ''}" data-at="${land}" style="--view:${L.view};--h:${L.H};--r:${L.r};--fs:${L.mark.div.fs};--zw:${+(L.view / worldW(L)).toFixed(4)}">
    <div class="wm-sea" aria-hidden="true" style="transform:${css.sea}">${art('sea', 'wm-sea-pic')}</div>
    <div class="wm-world" style="transform:${css.world}">
      <div class="wm-art" aria-hidden="true">${plate(L, 'mul')}${plate(L, 'div')}${logos(L)}${dressing(L)}${bridgeArt(L)}</div>
      <div class="wm-live" aria-hidden="true">${seaLife(L)}${ambient(L, 'mul')}${ambient(L, 'div', clockHTML(L, now))}${isle ? riderHTML(L) : ''}</div>
      ${seaSpotsHTML(L, sea)}
      ${spots('mul')}
      <button class="wm-bridge" data-bridge style="--x:${b.mid[0]};--y:${b.mid[1]};--sm:${L.signDx.mul};--sd:${L.signDx.div}" aria-label="${BRIDGE.label}"><span class="wm-name">Missing<br class="wm-br"> Number<br>Bridge</span><span class="wm-sign" aria-hidden="true">6 × <i>?</i> = 42</span></button>
      <button class="wm-info" data-bridge-info style="--x:${b.mid[0]};--y:${b.mid[1]};--sm:${L.signDx.mul};--sd:${L.signDx.div}" aria-label="About the Missing Number Bridge"><span aria-hidden="true">i</span></button>
      ${ferryHTML(L, land, fare)}
      ${spots('div')}
      ${globeHTML(p, L, 'mul')}${globeHTML(p, L, 'div')}
      ${hereHTML(p, L, face)}
      ${farHTML(L, { isle, lift })}
    </div>
    <div class="wm-sky" aria-hidden="true" style="transform:${css.sky}">${sky(p)}</div>
    <p class="wm-say" aria-hidden="true"></p>
    ${isle && mapPic('land', 'isle') ? `<button class="wm-hint" data-isle-hint aria-label="${ISLE.hint}"><span>${isleNameHTML()}${UP_ARROW}</span></button>` : ''}
  </div>`;
}

// The buttons over the map, laid out like the world: Multara, the whole world, Dividia.
// Each land has its crest. world: false leaves the middle button out (the welcome deck's
// picture of the map).
// What a land's button over the map says: the other land's is the way to the ship.
export const tabLabel = (says, here) => `${says}${here ? ' You are here.' : ' Take the S.S. Equals there.'}`;
export function tabsHTML(p, { world = false } = {}) {
  const land = currentLand(p);
  const tab = (l) => {
    const c = landCount(p, l.id);
    const says = `${l.name}. ${c.won} of ${c.total} badges.`;
    return `<button class="wm-tab wm-tab-${l.id}" data-land="${l.id}" data-says="${says}" aria-pressed="${l.id === land}" aria-label="${tabLabel(says, l.id === land)}">${crest(l)}<span class="wm-tab-text"><strong>${l.name}</strong><small>${SHIELD}${c.won}/${c.total}</small></span></button>`;
  };
  const compass = art('compass', 'wm-out-pic') || '<svg class="wm-out-pic" viewBox="0 0 28 28"><circle cx="14" cy="14" r="11.5" fill="#6CCBF4" stroke="currentColor" stroke-width="2.6"/><path d="M14 4 17 14 14 24 11 14Z" fill="#fff" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  return `<div class="wm-tabs${world ? ' has-world' : ''}" role="group" aria-label="Pick a land">${tab(LANDS[0])}${world ? `<button class="wm-out" data-world aria-pressed="false" aria-label="The whole world. Zoom out.">${compass}</button>` : ''}${tab(LANDS[1])}</div>`;
}

// ---------- sheets ----------
// do: { practice(table), gym(table), boss(), tower() }
// A quest's row at the top of its region's sheet (the same markers the map draws).
export const questRowsHTML = (key, quests = []) => quests.map((k, i) => (regionKey(k.region) && regionKey(k.region) === regionKey(key)
  ? `<button class="wms-quest${k.quiet ? ' quiet' : ''}" data-quest-row="${i}"><span class="wms-quest-face" aria-hidden="true">${k.face || ''}${k.quiet ? '' : iconImg('quest', 32, 'wms-quest-ic')}</span><strong>${esc(k.label)}</strong>${GO_ARROW}</button>` : '')).join('');
// quests: the markers from Home; the ones on this region get a row at the top.
export function openSpot(p, key, act, { quests = [] } = {}) {
  const r = regionByKey(key), src = mapPic('spot', key);
  const art = src ? `<img class="wms-art" src="${src}" alt="" draggable="false">` : `<span class="wms-art wm-drawn">${typeIcon(r.type)}</span>`;
  let html, d;
  if (r) {
    d = regionSheet(p, key);
    html = `<div class="wms" style="${colors(r.type)}">${questRowsHTML(key, quests)}<div class="wms-top">${art}<b class="wms-n" aria-hidden="true">${withSigns(esc(d.tag))}</b></div>
      <h2>${esc(d.title)}</h2><p class="wms-what">${esc(d.what)}</p>
      <div class="wms-prog">${itemImg('medal-' + (d.top ? 'star' : d.next), d.top ? '' : 'wms-next')}<div><p>${signText(d.progress)}</p><span class="bar"><span style="width:${Math.round(d.frac * 100)}%"></span></span></div></div>
      ${d.practice ? `<button class="btn-chunky btn-primary wms-go" data-do="practice">${signText(d.practice)}</button>` : ''}
      <div class="wms-gym ${d.on ? d.gym : 'locked'}"><span class="wms-gympic"${d.won ? '' : ' aria-hidden="true"'}>${gymImg(r.table)}${d.won ? spinHTML(`badge-${r.table}`, { label: r.badge, cls: 'wms-badge' }) : d.gymBtn ? '' : LOCK}</span>
        <div><strong>${esc(r.champion)}'s gym</strong><p>${signText(d.gymLine)}</p></div>
        ${d.gymBtn ? `<button class="btn-chunky" data-do="gym">${d.gymBtn}</button>` : ''}</div></div>`;
  } else {
    d = placeState(p, key);
    html = `<div class="wms" style="${colors(key === 'tower' ? 'legend' : 'papa')}"><div class="wms-top${d.open ? '' : ' shut'}">${art}${key === 'papa' || key === 'papa2' ? `<span class="wms-face" aria-hidden="true">${trainerFace('boss-papa')}</span>` : ''}</div>
      <h2>${esc(d.name)}</h2><p class="wms-what">${esc(d.line)}</p>${d.join ? `<p class="wms-join">${esc(d.join)}</p>` : ''}
      <button class="btn-chunky btn-primary wms-go" ${d.btn ? `data-do="${key === 'tower' ? 'tower' : key === 'papa2' ? 'boss2' : 'boss'}"` : 'data-close'}>${d.btn || 'Okay'}</button></div>`;
  }
  const sh = sheet(html, { cls: 'wms-sheet', x: true, onClose: () => spin.destroy() });
  const spin = bindSpin(sh.el.querySelector('.wms-badge.sp3'), { hello: true });
  on(sh.el, 'click', '[data-do]', (e, el) => { sh.close(); act[el.dataset.do](r?.table); });
  on(sh.el, 'click', '[data-quest-row]', (e, el) => { sh.close(); quests[+el.dataset.questRow]?.onTap?.(); });
}

// The Missing Number Bridge's sheet: what it is, and one button to play. play() starts it.
// ride: given once the Isle of X is open. It adds "Ride Bridgeon", the way to the island.
// to: the land one round walks to (bridgeWords), so the sheet and its button can say so.
export function openBridge(play, { ride = null, to = null } = {}) {
  const w = bridgeWords(to);
  const src = sceneSrc('bridge', true);
  const sh = sheet(`<div class="wms wms-bridge${ride ? ' has-ride' : ''}" style="${colors('legend')}"><div class="wms-top"><img class="wms-art" src="${src}" alt="" draggable="false"><span class="wm-sign wms-sign" aria-hidden="true">6 × <i>?</i> = 42</span></div>
    <h2>${w.name}</h2><p class="wms-what">${w.what}</p>${w.walk ? `<p class="wms-walk">${w.walk}</p>` : ''}<p>${w.line}</p>
    <button class="btn-chunky btn-primary wms-go" data-do="play">${w.btn}</button>
    ${ride ? `<div class="wms-ride"><span class="wms-ride-pic" aria-hidden="true"><img src="${fxSrc('bridgeon-ride')}" alt="" draggable="false">${xStone('wms-xstone')}</span><div><strong>${isleNameHTML()}</strong><p>${ISLE.rideLine}</p></div><button class="btn-chunky" data-do="ride">${ISLE.ride}</button></div>` : ''}
    <p class="wms-note">${art('ferry', 'wms-ferry')}<span>${w.ferry}</span></p></div>`, { cls: 'wms-sheet', x: true, onClose: () => spin.destroy() });
  const spin = bindSpin(sh.el.querySelector('.wms-xstone .sp3'), { hello: true, tap: false }); // the x stone turns once to say hello
  on(sh.el, 'click', '[data-do]', (e, b) => { sh.close(); if (b.dataset.do === 'ride') ride(); else play(); });
}

// ---------- the fare card ----------
const SAILOR = `<svg class="wf-hat" viewBox="0 0 64 44" aria-hidden="true"><g stroke="${INK}" stroke-width="4" stroke-linejoin="round"><path d="M10 26C10 12 20 4 32 4s22 8 22 22Z" fill="#fff"/><rect x="4" y="24" width="56" height="14" rx="7" fill="#2D7FE0"/></g><path d="M32 10l2.2 4.6 5 .6-3.7 3.4 1 5-4.5-2.5-4.5 2.5 1-5-3.7-3.4 5-.6Z" fill="#FFD23F" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/></svg>`;
const DEL_KEY = '<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M11 3h15.5A3.5 3.5 0 0 1 30 6.5v11a3.5 3.5 0 0 1-3.5 3.5H11a2.4 2.4 0 0 1-1.9-.9L2.6 12l6.5-8.1A2.4 2.4 0 0 1 11 3z" fill="currentColor"/><path d="M15.5 8.2l7.6 7.6m0-7.6l-7.6 7.6" stroke="#fff" stroke-width="2.9" stroke-linecap="round"/></svg>';
const GO_KEY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 L10 17.5 L19 7" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
// The card: the captain's hat on the ship, a ticket that says what the fare is and what
// paying it earns (a right answer stamps the ticket and fills the sail; both are painted
// icons), the fact the trainer knows, its twin to answer, a number pad, and a
// quiet way to skip (travel is never held up).
export function fareHTML(card) {
  const w = fareWords(card);
  return `<div class="wms wf" style="${colors('water')}"><div class="wms-top wf-top"><img class="wms-art" src="${mapPic('land', 'sea') || sceneSrc('ferry', true)}" alt="" draggable="false"><span class="wf-ship" aria-hidden="true">${art('ferry', 'wf-boat')}${SAILOR}</span></div>
    <h2>${w.title}</h2>
    <div class="wf-ticket"><span class="wf-tk-pic" aria-hidden="true">${uiImg('icons/ticket', 'wf-tk-plain')}${uiImg('icons/ticket-stamped', 'wf-tk-paid')}</span><span class="wf-tk"><strong>${w.ticket}</strong><small>${w.fare}</small></span><span class="wf-prize"><span class="wf-sail" aria-hidden="true"><i class="wf-gust"></i>${uiImg('icons/sail')}</span><span><strong>${w.prize}</strong><small>${w.bonus}</small></span></span></div>
    <div class="wf-q" role="group" aria-label="${esc(w.say)}"><p class="wf-know" aria-hidden="true">${eqHTML(cardFor(card.show), { done: true })}<span class="wf-so">so</span></p>
      <p class="wf-eq" aria-live="polite">${eqHTML(cardFor(card.ask))}</p></div>
    <p class="wf-say" role="status"></p>
    <div class="wf-pad" role="group" aria-label="Number pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<button class="key" data-k="${d}">${d}</button>`).join('')}<button class="key key-del" data-k="del" aria-label="Delete">${DEL_KEY}</button><button class="key" data-k="0">0</button><button class="key key-go" data-k="go" aria-label="Check answer">${GO_KEY}</button></div>
    <button class="btn-chunky btn-primary wf-go" data-do="sail" hidden>${w.go}</button>
    <button class="wf-skip" data-do="sail">${w.skip}</button></div>`;
}
// Opens the card. record(factId, ok, ms, xp) saves the answer the way every card does
// (the caller owns that; xp is the fair winds bonus, 0 for a wrong answer). sail(paid)
// starts the trip: paid is true when the fare was answered, right or wrong. One answer
// at most, and closing the card with its x stays ashore.
// Only one card can be open: a second call while one is open does nothing and returns null.
export function openFare(card, { record, sail }) {
  if (!fareBegin()) return null;
  const c = cardFor(card.ask), w = fareWords(card);
  const sh = sheet(fareHTML(card), { cls: 'wms-sheet wf-sheet', x: true, onClose: () => { clearTimeout(timer); document.removeEventListener('keydown', key); fareEnd(); } });
  const el = sh.el, val = el.querySelector('.wf-eq .answer-val'), t0 = performance.now();
  let typed = '', done = false, gone = false, timer = 0;
  const go = () => { if (gone) return; gone = true; sh.close(); sail(done); };
  const show = () => { val.textContent = typed; val.classList.toggle('empty', !typed); };
  const check = () => {
    if (done || gone || !typed) return;
    done = true;
    const ok = +typed === c.answer;
    record(card.ask, ok, performance.now() - t0, fareBonus(ok));
    el.querySelector('.wf').classList.add(ok ? 'right' : 'wrong');
    el.querySelector('.wf-eq').innerHTML = eqHTML(c, { done: true });
    el.querySelector('.wf-say').innerHTML = withSigns(esc(ok ? w.right : w.wrong));
    if (!ok) el.querySelector('.wf-prize small').textContent = w.later; // no bonus was won: "Fair winds next time"
    el.querySelector('.wf-pad').hidden = true;
    el.querySelector('.wf-skip').hidden = true;
    const btn = el.querySelector('.wf-go');
    btn.hidden = false;
    if (ok) { sfx.correct(); timer = setTimeout(go, reducedMotion() ? 700 : 1500); } // time to see the stamp; a wrong answer waits for the trainer to read it
    else { sfx.wrong(); btn.focus({ preventScroll: true }); }
  };
  const press = (k) => {
    if (done || gone) return;
    if (k === 'go') return check();
    if (k === 'del') { typed = typed.slice(0, -1); sfx.keyDel?.(); } else if (typed.length < 3) { typed += k; sfx['key' + k]?.(); }
    show();
  };
  on(el, 'click', '[data-k]', (e, b) => press(b.dataset.k));
  on(el, 'click', '[data-do="sail"]', go);
  const key = (e) => {
    if (!el.isConnected) return document.removeEventListener('keydown', key);
    if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); else if (e.key === 'Enter' && !done && typed) { e.preventDefault(); press('go'); }
  };
  document.addEventListener('keydown', key);
  return sh;
}

// Things that cover Home while they are open: sheets, stories, the welcome, battle cards.
const COVERS = '.sheet-wrap, .overlay, .sup-scene, .story, .w2, .tt-intro, dialog[open]';

// ---------- touch ----------
// The camera glides with a CSS transition. Script only runs when a finger moves or a
// button is pressed: there is no loop.
//   land     the land to open on
//   onSwipe  (land) a sideways swipe asked for the other land. Home gives none: there a
//            swipe only looks. The map drags a little, springs back, and says to take the ship.
//   fare     how today's fare to each land was used (fareState), for the ferry button
//   onMode   (mode, land) the view changed ('land' or 'world')
//   intro    open on the world view for a moment, then glide into the land. It waits
//            while the map can't be seen, and any touch ends it.
//   onIntro  () the opening look was seen (or skipped), so it need not play again
//   lift     the fog is lifting off the Isle of X (mapHTML's lift): open on the world view
//            too, and stay a little longer so it can be watched
// Returns { slideTo(land), sail(land), row(land, done), rowing(), ride(done), refresh(html),
// world(), mode(), setFare(fare), sailing(), arrive() (the pin drops in: the trainer just got here),
// say(text, ms), destroy() }.
export function bindMap(el, L, { land, onSwipe = null, onMode = () => {}, intro = false, onIntro = () => {}, lift = false, fare = {} } = {}) {
  intro = intro || lift; // the fog lifting is watched from the world view, like the opening look
  const stage = el.querySelector('.wm-stage'), layer = { world: stage.querySelector('.wm-world'), sea: stage.querySelector('.wm-sea'), sky: stage.querySelector('.wm-sky') };
  const max = panFor(L, 'div');
  let mode = 'land', at = land, cur = camera(L, 'land', land), press = null, pinch = null, dragged = false, dead = false, timer = 0;
  const touches = new Map();
  stage.style.setProperty('--trip', SAIL_MS + 'ms');
  stage.style.setProperty('--row', ROW.ms + 'ms');

  const paint = (cam) => { cur = cam; const css = cameraCSS(L, cam); for (const k in layer) layer[k].style.transform = css[k]; };
  // Go to a view. cut: no glide. Asking again for the view it is already gliding to finishes at once.
  // Countdown Castle's clock rests with everything else, so it is set to the real time
  // again whenever it comes back into view.
  const setClock = () => { const c = stage.querySelector('.wm-clock'); if (c) c.outerHTML = clockHTML(L); };
  // The opening look is over: by its timer, or because the trainer did something.
  const introDone = () => { clearTimeout(timer); timer = 0; if (intro) { intro = false; onIntro(); } };
  const show = (m, id = at, { cut = false, opening = false } = {}) => {
    if (dead) return;
    if (!opening) introDone();
    const same = m === mode && id === at && stage.classList.contains('glide'), was = at;
    mode = m; at = id;
    stage.classList.toggle('world', m === 'world');
    stage.dataset.at = id;
    stage.querySelectorAll('[data-land-spots]').forEach((n) => { n.inert = m === 'world' || n.dataset.landSpots !== id; });
    stage.querySelectorAll('[data-mystery], [data-isle], [data-seaspot], [data-playful]').forEach((n) => { n.inert = m !== 'world'; });
    stage.querySelectorAll('[data-zoom]').forEach((n) => {
      n.inert = m !== 'world';
      const here = n.dataset.zoom === id;
      n.setAttribute('aria-label', globeLabel(n.dataset.says, here));
    });
    endTrip();
    const moving = !(cut || same || reducedMotion());
    stage.classList.toggle('glide', moving);
    stage.classList.toggle('sail', moving && id !== was); // a crossing takes a moment longer: the ferry sails it
    stage.classList.remove('drag');
    ferrySign(id);
    paint(camera(L, m, id));
    if (m === 'world' || id === 'div') setClock();
    onMode(m, id);
  };
  // The ferry's button says where it sails, and whether today's fare for that crossing is used.
  function ferrySign(id = at) {
    const ferry = stage.querySelector('[data-ferry]'), how = fare[ferryWords(id).to] || null, words = ferryWords(id, how);
    if (!ferry) return;
    ferry.setAttribute('aria-label', words.label);
    ferry.querySelector('[data-sail]').textContent = words.go;
    ferry.classList.toggle('paid', !!how);
  }
  layer.world.addEventListener('transitionend', (e) => { if (e.target === layer.world) stage.classList.remove('glide', 'sail'); });

  // A trip on the S.S. Equals (SAIL_MS). The camera goes in close on the ship, follows it
  // over the water from one dock to the other, then pulls back to the land it reached. It
  // is one CSS animation (wmTrip in map.css) through four camera places; the ship's own
  // crossing and its wake are CSS too. Any touch ends it at once, on the new land. The
  // trainer's pin is out of sight with the signs while the boat is out, and drops onto the
  // new land when it lands (landed, for a moment).
  let landTimer = 0, tripEnded = -1e9;
  const landed = () => { tripEnded = performance.now(); clearTimeout(landTimer); stage.classList.add('landed'); landTimer = setTimeout(() => stage.classList.remove('landed'), 800); };
  const endTrip = () => { if (rowing || !stage.classList.contains('trip')) return false; stage.classList.remove('trip', 'to-mul', 'to-div'); landed(); return true; }; // a row is not ended by a touch
  // A touch or a key ended a trip early, or a tap just started one: taps do nothing more for a moment (tapHush).
  const hush = tapHush();
  // A tap that is swallowed starts the moment again, so a run of fast taps presses nothing
  // either: the map takes a tap again once the fingers have been still for HUSH_MS.
  const swallow = (e) => { if (!hush.quiet(performance.now())) return; e.preventDefault(); e.stopPropagation(); hushTaps(); };
  let hushTimer = 0;
  const hushTaps = () => {
    hush.start(performance.now());
    document.addEventListener('click', swallow, true); // the whole page: a skipped ride has already opened the island's screen
    clearTimeout(hushTimer);
    hushTimer = setTimeout(() => document.removeEventListener('click', swallow, true), HUSH_MS + 60);
  };
  const sail = (id) => {
    if (dead || rowing) return;
    if (mode !== 'land' || id === at || reducedMotion()) return show('land', id);
    const from = at, stops = [cur, camera(L, 'sail', from), camera(L, 'sail', id), camera(L, 'land', id)].map((c) => cameraCSS(L, c));
    show('land', id, { cut: true }); // everything is where it will be; the animation plays over it
    for (const k in layer) stops.forEach((c, i) => layer[k].style.setProperty('--c' + i, c[k]));
    stage.classList.add('trip', 'to-' + id);
    // The ship just left on a tap. A fast second tap must not press something else: on a small
    // phone the cards over the map change height as the land changes, and move what is under the finger.
    hushTaps();
  };
  layer.world.addEventListener('animationend', (e) => { if (e.target === layer.world && e.animationName === 'wmTrip') endTrip(); });

  // A crossing in the rowboat, for a trainer who skipped the fare: the same trip, slowly
  // (ROW.ms), with the S.S. Equals sailing past on the way. It cannot be hurried: until it
  // ends the map takes no taps, keys or swipes, and the other ways of moving the camera
  // wait. done() is called when the boat lands. With reduced motion it is a short still.
  const sayEl = stage.querySelector('.wm-say');
  let rowing = false, rowTimer = 0, sayTimer = 0;
  const caption = (text, ms = 0, spoken = text) => { clearTimeout(sayTimer); if (!sayEl) return; if (text) { sayEl.textContent = text; say(spoken); } sayEl.classList.toggle('on', !!text); if (ms) sayTimer = setTimeout(() => caption(''), ms); };
  const row = (id, done = () => {}) => {
    if (dead || rowing) return;
    if (id === at) return done();
    const plan = rowPlan(reducedMotion()), from = at;
    const stops = [cur, camera(L, 'sail', from), camera(L, 'sail', id), camera(L, 'land', id)].map((c) => cameraCSS(L, c));
    show('land', id, { cut: true }); // everything is where it will be; the animation plays over it
    rowing = true;
    stage.inert = true;
    stage.querySelector('.wm-live')?.insertAdjacentHTML('beforeend', rowboatHTML(L, id));
    for (const k in layer) stops.forEach((c, i) => layer[k].style.setProperty('--c' + i, c[k]));
    stage.classList.add('row', 'to-' + id, plan.still ? 'still' : 'trip');
    caption(ROW.go);
    rowTimer = setTimeout(() => {
      rowing = false;
      stage.inert = false;
      stage.classList.remove('trip', 'row', 'still', 'to-mul', 'to-div');
      stage.querySelector('.wm-rowboat')?.remove();
      if (!el.isConnected) return;
      landed();
      caption(ROW.done, 2600, `${ROW.done} ${LANDS.find((l) => l.id === id).name}.`); // a screen reader hears where the boat landed too
      if (document.activeElement === document.body) stage.querySelector('[data-ferry]')?.focus({ preventScroll: true }); // the map took no keys while the boat was out
      done();
    }, plan.ms);
  };
  // New markers after an answer was saved on the map (landsHTML): the lands and the world
  // view's face are swapped in, and nothing else is touched.
  const refresh = (html) => {
    if (dead) return;
    const t = document.createElement('div');
    t.innerHTML = html;
    for (const sel of ['[data-land-spots="mul"]', '[data-land-spots="div"]', '.wm-heres']) { const old = stage.querySelector(sel), fresh = t.querySelector(sel); if (old && fresh) old.replaceWith(fresh); }
    stage.querySelectorAll('[data-land-spots]').forEach((n) => { n.inert = mode === 'world' || n.dataset.landSpots !== at; });
  };

  // The ride to the Isle of X. Bridgeon comes up at the bridge and swims out to the island
  // while the camera pulls back to the whole world (wmRide in map.css). done() is called
  // once, when the ride ends or as soon as a touch or a key skips it. With reduced motion
  // there is no ride to watch: done() at once.
  let trip = null;
  const ride = (done) => {
    if (dead || trip || rowing) return;
    const rider = stage.querySelector('.wm-rider');
    trip = oneRide(() => { clearTimeout(rideTimer); rideAir?.end(); rideAir = null; stage.classList.remove('ride'); trip = null; if (el.isConnected) done(); });
    if (!rider || reducedMotion()) return trip.end();
    show('world');
    stage.classList.add('ride');
    rideAir = rideFx(stage, rider, RIDE_MS);
    rideTimer = setTimeout(() => trip?.end(), RIDE_MS + 80); // the animation's own end, even if the tab was hidden
  };
  let rideTimer = 0, rideAir = null;

  // Where a point of the screen is in the world.
  const worldPoint = (e) => {
    const b = stage.getBoundingClientRect(), u = b.width / L.view;
    return { fx: (e.clientX - b.left) / b.width, x: cur.x + (e.clientX - b.left) / u / cur.z, y: cur.y + (e.clientY - b.top) / u / cur.z };
  };

  const down = (e) => {
    if (rowing) return; // no ticket: no hurrying the rowboat
    introDone(); // any touch ends the opening look
    if (endTrip()) hushTaps(); // and a ferry trip, and then does nothing else
    if (trip) { e.preventDefault(); hushTaps(); trip.skip(); return; } // and the ride to the island
    touches.set(e.pointerId, e);
    if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); press = null; dragged = true; return; }
    dragged = false;
    if (e.isPrimary === false || e.button > 0 || mode !== 'land') return;
    press = { id: e.pointerId, x: e.clientX, t: e.timeStamp, y: e.clientY, scale: L.view / stage.clientWidth, drag: false };
  };
  const move = (e) => {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, e);
    if (pinch && touches.size === 2) {
      // Two fingers: together zooms out, apart zooms in to the land between them.
      const [a, b] = [...touches.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      if (mode === 'land' && d < pinch * 0.8) { pinch = 0; show('world'); }
      else if (mode === 'world' && d > pinch * 1.25) { pinch = 0; stage.querySelector(`[data-zoom="${landAt(L, worldPoint({ clientX: (a.clientX + b.clientX) / 2, clientY: a.clientY }).fx)}"]`)?.click(); }
      return;
    }
    if (!press || e.pointerId !== press.id) return;
    const dx = e.clientX - press.x, dy = e.clientY - press.y;
    if (!press.drag) {
      if (Math.abs(dx) < 9 || Math.abs(dx) < Math.abs(dy)) return;
      press.drag = dragged = true;
      stage.classList.remove('glide'); stage.classList.add('drag');
      try { stage.setPointerCapture(e.pointerId); } catch { /* the finger already left */ }
    }
    const base = panFor(L, at);
    if (!onSwipe) { // only a look: the map gives a little, like a rubber band, and goes no further
      const pull = -dx * press.scale, give = L.view * 0.16;
      paint({ x: base + Math.sign(pull) * give * (1 - Math.exp(-Math.abs(pull) / (give * 1.6))), y: 0, z: 1 });
      return;
    }
    const want = base - dx * press.scale, over = want < 0 ? want : want > max ? want - max : 0;
    paint({ x: want - over * 0.8, y: 0, z: 1 }); // past the edge it pulls back
  };
  const up = (e) => {
    touches.delete(e.pointerId);
    if (touches.size < 2) pinch = null;
    if (!press || e.pointerId !== press.id) return;
    const { drag, x, t, scale } = press;
    press = null;
    if (!drag) return;
    const dx = (e.clientX - x) * scale, quick = Math.abs(dx) / Math.max(1, e.timeStamp - t) > 0.45;
    const next = dx < 0 ? 'div' : 'mul';
    const go = e.type === 'pointerup' && Math.abs(dx) > (quick ? 24 : L.view * 0.2) && next !== at;
    show('land', at); // glide back, unless the swipe picks the other land
    if (go && onSwipe) onSwipe(next); else if (go) nudge(); // on Home a swipe never crosses: the ship does
  };
  // A swipe toward the other land on Home: the ferry's button gives one short wiggle (CSS,
  // none with reduced motion) and the map says how to cross. Once for each swipe.
  let nudgeTimer = 0;
  const nudge = () => {
    const ferry = stage.querySelector('[data-ferry]');
    clearTimeout(nudgeTimer);
    if (ferry) { ferry.classList.remove('nudge'); void ferry.offsetWidth; ferry.classList.add('nudge'); nudgeTimer = setTimeout(() => ferry.classList.remove('nudge'), 900); }
    caption(CROSS.line, 2600);
  };
  // A tap on the painting itself: the nearest landmark, or the land under the finger in the world view.
  const click = (e) => {
    if (rowing) { e.preventDefault(); e.stopPropagation(); return; }
    if (dragged) { dragged = false; if (e.detail) { e.preventDefault(); e.stopPropagation(); } return; } // the tap that ends a drag presses nothing
    if (e.target.closest('button')) return;
    const pt = worldPoint(e);
    const hit = mode === 'world' ? stage.querySelector(`[data-zoom="${landAt(L, pt.fx)}"]`)
      : stage.querySelector(`[data-spot="${nearestSpot(L, at, pt.x, pt.y)}"]`);
    if (hit && !hit.closest('[inert]')) { e.stopPropagation(); hit.click(); }
  };
  const EV = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up };
  for (const [k, fn] of Object.entries(EV)) stage.addEventListener(k, fn);
  stage.addEventListener('click', click, true);
  stage.addEventListener('keydown', () => { if (rowing) return; introDone(); if (endTrip()) hushTaps(); if (trip) { hushTaps(); trip.skip(); } }); // a key skips too, and presses nothing

  // Nothing moves by itself while the map can't be seen: off screen, a hidden tab, or
  // under a sheet or another screen.
  let seen = true, painted = !intro;
  if (intro) Promise.all([...stage.querySelectorAll('img.wm-plate, img.wm-isle-pic, img.wm-fog')].map((n) => (n.decode ? n.decode() : Promise.resolve()).catch(() => {}))).then(() => { painted = true; calm(); });
  const calm = () => {
    if (dead) return;
    const was = stage.classList.contains('calm');
    const still = stage.classList.toggle('calm', !seen || document.hidden || [...document.querySelectorAll(COVERS)].some((n) => !n.contains(stage)));
    if (was && !still) setClock();
    // The opening look counts its moment only while the painted map is in view.
    if (intro && (still || !painted)) { clearTimeout(timer); timer = 0; }
    else if (intro && !timer) { if (lift) stage.classList.add('go'); timer = setTimeout(() => { if (el.isConnected) show('land', at); }, lift ? 3000 : 1400); } // go: the fog starts to lift now, while it can be seen
  };
  const io = globalThis.IntersectionObserver ? new IntersectionObserver(([x]) => { seen = x.isIntersecting; calm(); }) : null;
  io?.observe(stage);
  const mo = globalThis.MutationObserver ? new MutationObserver(calm) : null;
  mo?.observe(document.body, { childList: true });
  document.addEventListener('visibilitychange', calm);
  if (intro && reducedMotion()) { intro = false; onIntro(); } // no glide to show: straight to the land
  show(intro ? 'world' : 'land', land, { cut: true, opening: true });
  calm();

  function destroy() { dead = true; clearTimeout(timer); clearTimeout(landTimer); clearTimeout(nudgeTimer); clearTimeout(rideTimer); rideAir?.end(); clearTimeout(rowTimer); clearTimeout(sayTimer); io?.disconnect(); mo?.disconnect(); document.removeEventListener('visibilitychange', calm); }
  const setFare = (f = {}) => { fare = f; ferrySign(); };
  // The ship is out, or it landed this instant: the tap that skips a trip must not also start one.
  const sailing = () => stage.classList.contains('trip') || performance.now() - tripEnded < 350;
  return { slideTo: (id) => { if (!rowing) show('land', id); }, sail, row, rowing: () => rowing, ride, refresh, world: () => { if (!rowing) show('world'); }, mode: () => mode, setFare, sailing, arrive: landed, say: (text, ms = 2600) => { if (!rowing) caption(text, ms); }, destroy };
}
