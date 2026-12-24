// The world map on Home: Multara (one island), Dividia (ten islets) and the Missing
// Number Bridge between them. It is a menu, not a place to wander: every spot is a
// button, and the only motion is a short slide between lands and a little depth.
//
// Top half: layout data and pure functions (what goes where, what a spot says for a
// save), tested in tests/map.test.mjs. Bottom half: drawing and touch.
// Everything is measured in map units. CSS turns a unit into pixels (--u in map.css),
// so the map resizes by itself.
import { TYPES } from '../data/creatures.js';
import { LANDS, currentLand, regionsOf, regionByKey, regionKey, regionTag, tablesFor } from '../core/lands.js';
import { DIV_SIGN_SMALL, signHTML, withSigns } from './equation.js';
import { LEVEL_LABEL, tableOfFact } from '../core/facts.js';
import { medalProgress, nextUp, turnOf } from '../core/nextup.js';
import { bossUnlocked, gymOpen, papa2Open, papa2Won } from '../core/battle.js';
import { towerState } from '../core/tower.js';
import { hasArt, sceneSrc, gymSrc, mapSrc, itemImg, badgeImg, typeIcon, gymImg, trainerFace } from '../core/assets.js';
import { spinHTML, bindSpin } from './spin.js';
import { esc, signText, on, sheet, reducedMotion } from './dom.js';

const INK = '#14213D';

// ---------- layout ----------
// The world is one long strip: Multara, the gap with the bridge, Dividia. The window
// shows one land plus the whole bridge, so sliding by `pan` changes lands.
//   view   how much of the strip the window shows    H  its height
//   land   width of one land                         gap  the water between them
//   r      radius of a spot
// Spots are inside their own land (0 to land). Row 1 is at the bottom, near the
// thumb, and next to the bridge: the path climbs from there.
const at = (list) => Object.fromEntries(list);
const PHONE = {
  id: 'phone', view: 390, H: 482, land: 300, gap: 74, r: 27, islet: [44, 38],
  mul: at([['m1', [54, 396]], ['m2', [150, 408]], ['m3', [246, 394]], ['m4', [248, 304]], ['m5', [151, 316]], ['m6', [55, 302]], ['m7', [52, 210]], ['m8', [148, 222]], ['m9', [246, 212]], ['m10', [246, 120]], ['papa', [150, 128]], ['tower', [54, 116]]]),
  div: at([['d1', [54, 396]], ['d2', [150, 408]], ['d3', [246, 394]], ['d4', [248, 304]], ['d5', [151, 316]], ['d6', [55, 302]], ['d7', [52, 210]], ['d8', [148, 222]], ['d9', [246, 212]], ['d10', [246, 120]], ['papa2', [150, 128]]]),
  ferry: [52, 116], bridge: [337, 398],
  coast: [[26, 88], [66, 72], [104, 78], [130, 92], [172, 84], [206, 68], [250, 64], [284, 84], [294, 126], [288, 158], [272, 176], [286, 200], [295, 236], [280, 268], [292, 302], [296, 338], [274, 360], [290, 392], [291, 432], [262, 452], [214, 450], [180, 466], [132, 468], [104, 452], [60, 462], [20, 446], [6, 404], [18, 364], [5, 326], [8, 286], [28, 262], [8, 232], [5, 192], [24, 166], [8, 132]],
};
const WIDE = {
  id: 'wide', view: 760, H: 510, land: 560, gap: 140, r: 36, islet: [62, 50],
  mul: at([['m1', [78, 396]], ['m2', [212, 410]], ['m3', [348, 394]], ['m4', [482, 404]], ['m5', [484, 268]], ['m6', [350, 254]], ['m7', [214, 270]], ['m8', [80, 256]], ['m9', [80, 126]], ['m10', [214, 140]], ['papa', [350, 124]], ['tower', [484, 132]]]),
  div: at([['d1', [78, 396]], ['d2', [212, 410]], ['d3', [348, 394]], ['d4', [482, 404]], ['d5', [484, 268]], ['d6', [350, 254]], ['d7', [214, 270]], ['d8', [80, 256]], ['d9', [80, 126]], ['d10', [214, 140]], ['papa2', [350, 124]]]),
  ferry: [488, 136], bridge: [630, 398],
  coast: [[34, 84], [90, 62], [146, 74], [186, 94], [240, 84], [292, 60], [360, 62], [412, 88], [462, 70], [520, 74], [550, 116], [546, 164], [516, 196], [540, 232], [553, 282], [522, 322], [530, 356], [552, 402], [542, 452], [496, 480], [436, 464], [392, 470], [340, 460], [284, 468], [236, 490], [170, 484], [128, 460], [70, 468], [22, 444], [8, 392], [30, 344], [22, 316], [6, 264], [18, 214], [40, 190], [12, 156], [10, 116]],
};
export const LAYOUTS = { phone: PHONE, wide: WIDE };
export const landX = (L, land) => (land === 'div' ? L.land + L.gap : 0); // where a land starts on the strip
export const worldW = (L) => L.land * 2 + L.gap;
export const panFor = (L, land) => (land === 'div' ? worldW(L) - L.view : 0);
// Every spot of a land in path order (also the keyboard order), in strip units.
export const spotsOf = (L, land) => Object.entries(L[land]).map(([key, [x, y]]) => ({ key, land, x: x + landX(L, land), y }));

// ---------- what the map says for a save ----------
// The spot the Next up card is about, or null when it isn't about one place.
export function hereOf(nu) {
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
    progress: s.top ? 'Every fact is a Star!' : `${s.count} of 10 facts at ${LEVEL_LABEL[s.next]}`,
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

// Papa's Gym and the Hundred Tower. go: the button starts something now.
export function placeState(p, key) {
  const { won, total } = landCount(p, 'mul');
  if (key === 'papa') {
    const open = bossUnlocked(p);
    return { key, name: "Papa's Gym", open, won: p.battles.boss > 0, btn: open ? 'Battle Boss Papa' : null,
      line: !open ? `To open it, win every badge in Multara. You have ${won} of ${total}.` : p.battles.boss > 0 ? 'Boss Papa wants a rematch.' : 'You won every badge. Boss Papa is waiting!' };
  }
  if (key === 'papa2') {
    const d = landCount(p, 'div'), open = papa2Open(p), beat = papa2Won(p);
    return { key, name: "Papa's Gym 2", open, won: beat, btn: open ? 'Battle Boss Papa' : null,
      line: !open ? `To open it, win every badge in Dividia. You have ${d.won} of ${d.total}.` : beat ? 'Boss Papa and Halfzilla want a rematch.' : 'You won every badge. Boss Papa is waiting at the second location!' };
  }
  const st = towerState(p);
  return { key, name: 'Hundred Tower', open: st.open, won: st.open && st.caught === st.floors.length, btn: st.open ? 'Go to the tower' : null,
    line: !st.open ? 'To open it, beat Boss Papa and catch the Kaimon that comes after.' : `${st.caught} of ${st.floors.length} legendaries caught.` };
}

// What a screen reader says for a spot.
export function spotLabel(p, key, here = false) {
  const r = regionByKey(key), tail = here ? ' Next up is here.' : '';
  if (!r) { const s = placeState(p, key); return `${s.name}. ${s.open ? 'Open.' : 'Locked.'}${tail}`; }
  const s = regionState(p, key);
  if (!s.on) return `${r.name}. ${theFacts(r)}. Turned off.`;
  return `${r.name}. ${theFacts(r)}.${s.tier ? ` ${LEVEL_LABEL[s.tier]} medal.` : ''}${s.won ? ' Badge won.' : s.gym === 'ready' ? ' Gym open.' : ''}${tail}`;
}

// ---------- pictures ----------
// Every picture on the map comes through here. null means "not painted yet", and the
// map draws a shape instead. To swap in real art, drop in the file and run gen-sw.
//   spot      the round picture of a region, Papa's Gym or the tower
//   land      mul-phone, mul-wide (the island), d1 to d10 and papa2 (islets), bridge, ferry
export function mapPic(what, key) {
  if (what !== 'spot') return mapSrc(key);
  if (key === 'papa' || key === 'papa2') return gymSrc('papa', true);
  if (key === 'tower') return sceneSrc('tower', true);
  const t = regionByKey(key).table;
  return hasArt('scenes/thumb', t) ? sceneSrc(String(t), true) : null;
}

// ---------- drawing: shapes ----------
const f1 = (n) => +n.toFixed(1);
// A smooth closed line through points.
export function smooth(pts) {
  const n = pts.length, P = (i) => pts[(i + n) % n];
  let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const [a, b, c, e] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
    d += `C${f1(b[0] + (c[0] - a[0]) / 6)} ${f1(b[1] + (c[1] - a[1]) / 6)} ${f1(c[0] - (e[0] - b[0]) / 6)} ${f1(c[1] - (e[1] - b[1]) / 6)} ${f1(c[0])} ${f1(c[1])}`;
  }
  return d + 'Z';
}
// A lumpy round shape. The same seed always gives the same shape.
const blob = (x, y, rx, ry, seed) => smooth(Array.from({ length: 9 }, (_, i) => {
  const a = (i / 9) * Math.PI * 2, k = 1 + 0.09 * Math.sin(seed * 12.9 + i * 2.4) + 0.05 * Math.cos(seed * 4.1 + i * 4.7);
  return [x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k];
}));

const GROUND = { leaf: '#8FD694', water: '#F7DFA4', fire: '#F2A07B', wind: '#BFEBDD', spark: '#F9DC73', stone: '#D8B591', frost: '#E6F5FC', metal: '#BAC5D5', shadow: '#A994DC', cosmic: '#A5B1EC', papa: '#EFA3A3', tower: '#FFF1C2' };
// Small things that grow on the land, standing on (0, 0), about 24 units tall.
const PROPS = {
  leaf: '<path d="M-2 0V-8H2V0Z" fill="#9C6B3F"/><circle cy="-15" r="9" fill="#3FA34D"/>',
  water: '<path d="M-2 0C-1-7 0-11 3-16L6-15C3-10 2-6 3 0Z" fill="#C98F55"/><path d="M4-16C-2-23-9-20-11-13-6-16-1-16 4-16 0-13-1-10-1-7 4-9 6-12 5-15 9-13 12-9 12-6 15-14 10-21 4-16Z" fill="#46B35A"/>',
  fire: '<path d="M-13 0L-5-17H5L13 0Z" fill="#8A4632"/><path d="M-6-14.5L-5-17H5L7-12.5 3-9 0-13-3-8Z" fill="#FFB02E"/>',
  wind: '<path d="M-10-4C-16-4-15-13-9-12-8-19 3-20 5-14 12-16 15-5 8-4Z" fill="#fff"/>',
  spark: '<path d="M3-22L-8-9H-1L-4 0 8-13H1Z" fill="#FFD23F"/>',
  stone: '<path d="M-12 0L-10-9-4-13 2-9 4 0Z" fill="#B08968"/><path d="M1 0L3-15 7-20 12-14 11 0Z" fill="#F0A7D0"/>',
  frost: '<path d="M-2 0V-4H2V0Z" fill="#9C6B3F"/><path d="M-10-3L0-23 10-3Z" fill="#5BB8C9"/><path d="M-5-13L0-23 5-13 2-14.5 0-11-2-14.5Z" fill="#fff"/>',
  metal: '<path d="M-12 0V-10L-4-15V-10L4-15V-1H4V0Z" fill="#94A1B8"/><path d="M4 0V-22H10V0Z" fill="#E8894A"/>',
  shadow: '<path d="M-6 0V-15L0-23 6-15V0Z" fill="#6E50B5"/><path d="M-2-6V-11H2V-6Z" fill="#FFD23F"/>',
  cosmic: '<path d="M0-22L3-14.5 11-14 5-9 7-1 0-5.5-7-1-5-9-11-14-3-14.5Z" fill="#FFD23F"/>',
};
const prop = (type, x, y, s) => (PROPS[type] ? `<g transform="translate(${f1(x)} ${f1(y)}) scale(${s})" stroke="${INK}" stroke-width="${f1(2 / s)}" stroke-linejoin="round">${PROPS[type]}</g>` : '');
const typeOf = (key) => regionByKey(key)?.type || (key === 'tower' ? 'tower' : 'papa');
const picture = (src, x, y, w, h) => `<image href="${src}" x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}"/>`;

// The line from one spot to the next, bent a little.
const leg = (a, b, i) => { const k = i % 2 ? 0.12 : -0.12; return `M${a.x} ${a.y}Q${f1((a.x + b.x) / 2 - (b.y - a.y) * k)} ${f1((a.y + b.y) / 2 + (b.x - a.x) * k)} ${b.x} ${b.y}`; };
const props = (L, spots) => {
  const s = f1(L.r / 27 * 0.92);
  return spots.map((q, i) => prop(typeOf(q.key), q.x - L.r - 7 * s, q.y - 1, s) + prop(typeOf(q.key), q.x + L.r + 7 * s, q.y + (i % 2 ? 9 : 5), f1(s * 0.78))).join('');
};

function island(L, p) {
  const spots = spotsOf(L, 'mul'), art = mapPic('land', 'mul-' + L.id); // phone and wide have their own shape
  const legs = spots.slice(1).map((b, i) => ({ d: leg(spots[i], b, i), won: !!p.battles.champs[regionByKey(spots[i].key)?.table] }));
  const road = `<g fill="none" stroke-linecap="round"><path d="${legs.map((l) => l.d).join('')}" stroke="${INK}" stroke-width="${L.r * 0.36}"/><path d="${legs.map((l) => l.d).join('')}" stroke="#FFF8E7" stroke-width="${L.r * 0.2}"/>${legs.filter((l) => l.won).map((l) => `<path d="${l.d}" stroke="#FFD23F" stroke-width="${L.r * 0.2}"/>`).join('')}</g>`;
  if (art) return picture(art, 0, 0, L.land, L.H) + road;
  const d = smooth(L.coast);
  return `<path d="${d}" fill="#BDE7FF" stroke="#BDE7FF" stroke-width="22" stroke-linejoin="round"/>
    <path d="${d}" transform="translate(0 9)" fill="#C99A5B" stroke="${INK}" stroke-width="3.5"/>
    <path d="${d}" fill="#FBE7B2" stroke="${INK}" stroke-width="3.5"/>
    <clipPath id="wm-coast"><path d="${d}"/></clipPath>
    <g clip-path="url(#wm-coast)"><path d="${d}" fill="#9ADB9C" stroke="#FBE7B2" stroke-width="13"/>
    ${spots.map((q, i) => `<path d="${blob(q.x, q.y + 8, L.r * 1.86, L.r * 1.66, i + 1)}" fill="${GROUND[typeOf(q.key)]}" stroke="#fff" stroke-opacity=".55" stroke-width="2.5"/>`).join('')}
    <path d="${d}" fill="none" stroke="#FBE7B2" stroke-width="13"/></g>
    <path d="${d}" fill="none" stroke="${INK}" stroke-width="3.5"/>
    ${road}${props(L, spots)}`;
}

// A plank bridge between two points.
const planks = (d, w) => `<g fill="none"><path d="${d}" stroke="${INK}" stroke-width="${w + 6}"/><path d="${d}" stroke="#E3AE6C" stroke-width="${w}"/><path d="${d}" stroke="#A66F38" stroke-width="${w}" stroke-dasharray="2 6"/></g>`;

function islets(L) {
  const spots = spotsOf(L, 'div'), [rx, ry] = L.islet;
  const one = (q, i) => {
    const art = mapPic('land', q.key);
    if (art) return picture(art, q.x - rx * 1.2, q.y + 8 - ry * 1.4, rx * 2.4, ry * 2.8);
    const d = blob(q.x, q.y + 9, rx, ry, i + 3), g = GROUND[typeOf(q.key)];
    return `<path d="${d}" fill="#C99A5B" stroke="${INK}" stroke-width="3" transform="translate(0 7)"/><path d="${d}" fill="#FBE7B2" stroke="${INK}" stroke-width="3"/><path d="${blob(q.x, q.y + 8, rx * 0.86, ry * 0.82, i + 3)}" fill="${g}"/>`;
  };
  return `${spots.map((q, i) => `<path d="${blob(q.x, q.y + 12, rx + 9, ry + 9, i + 3)}" fill="#BDE7FF"/>`).join('')}
    ${planks(spots.slice(1).map((b, i) => leg(spots[i], b, i)).join(''), L.r * 0.3)}
    ${spots.map(one).join('')}${props(L, spots)}`;
}

function bigBridge(L) {
  const [x, y] = L.bridge, w = L.gap / 2 + L.r * 0.75, art = mapPic('land', 'bridge');
  if (art) return picture(art, x - w, y - w * 0.6, w * 2, w * 1.2);
  const h = L.r * 0.3, d = `M${x - w} ${y + h}Q${x} ${y - h * 1.6} ${x + w} ${y + h}`;
  const pier = (k) => `<rect x="${f1(x + k * w * 0.42 - 5)}" y="${y - 2}" width="10" height="${f1(L.r * 0.95)}" rx="3" fill="#C99A5B" stroke="${INK}" stroke-width="3"/>`;
  return `${pier(-1)}${pier(1)}${planks(d, L.r * 0.56)}`;
}

// The S.S. Equals: a ferry shaped like an equals sign.
function ferry(L) {
  const [fx, y] = L.ferry, x = fx + landX(L, 'div'), s = L.r / 27, art = mapPic('land', 'ferry');
  if (art) return picture(art, x - 30 * s, y - 30 * s, 60 * s, 60 * s);
  return `<g transform="translate(${x} ${y}) scale(${f1(s)})" stroke="${INK}" stroke-width="3" stroke-linejoin="round"><ellipse cy="15" rx="37" ry="8" fill="#BDE7FF" stroke="none"/><path d="M8-15V-27H17V-15" fill="#FF6B4A"/><rect x="-26" y="-16" width="52" height="12" rx="6" fill="#fff"/><path d="M-13-4V3M13-4V3" fill="none"/><rect x="-30" y="2" width="60" height="14" rx="7" fill="#FFD23F"/></g>`;
}

const cloud = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M-34 12C-52 12-50-10-32-8-30-28-2-30 4-14 14-24 34-16 30-2 46-4 46 12 32 12Z" fill="#fff" stroke="${INK}" stroke-width="${f1(3 / s)}" stroke-linejoin="round"/>`;
const wave = (x, y) => `M${x} ${y}q5-6 10 0t10 0`;
function sea(L) {
  const W = worldW(L), out = [];
  for (let y = 24, i = 0; y < L.H; y += 34, i++) for (let x = (i % 3) * 37 - 10; x < W + 40; x += 108) out.push(wave(f1(x + (i * 53 % 29)), y));
  return `<path d="${out.join('')}" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2.5" stroke-linecap="round"/>`;
}

// ---------- drawing: spots ----------
const LOCK = '<span class="wm-lock"><svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="2.6" fill="currentColor"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0V10.5" fill="none" stroke="currentColor" stroke-width="2.6"/></svg></span>';
const ring = (frac) => `<svg class="wm-ring" viewBox="0 0 60 60"><circle cx="30" cy="30" r="28.5" fill="#fff" stroke="${INK}" stroke-width="3"/>${frac > 0 ? `<circle class="wm-fill" cx="30" cy="30" r="24.7" pathLength="100" stroke-dasharray="${Math.max(3, Math.round(frac * 100))} 100" transform="rotate(-90 30 30)"/>` : ''}<circle cx="30" cy="30" r="21.8" fill="${INK}"/></svg>`;
const xy = (q) => `--x:${q.x};--y:${q.y}`;
const colors = (type) => { const t = TYPES[type]; return `--rc:${t.color};--rl:${t.light};--ri:${t.ink}`; };
const disc = (key) => {
  const src = mapPic('spot', key), r = regionByKey(key);
  return src ? `<span class="wm-disc"><img src="${src}" alt="" draggable="false" decoding="async"></span>` : `<span class="wm-disc wm-drawn">${typeIcon(r.type)}</span>`;
};

function spotHTML(p, q, here, glow) {
  const r = regionByKey(q.key), label = esc(spotLabel(p, q.key, here));
  if (!r) {
    const s = placeState(p, q.key);
    return `<button class="wm-spot wm-place${s.open ? ' open' : ' locked'}${here ? ' here' : ''}" data-spot="${q.key}" style="${xy(q)};${colors(q.key === 'tower' ? 'legend' : 'papa')}" aria-label="${label}">
      <span class="wm-pic">${disc(q.key)}${s.open ? '' : LOCK}</span><span class="wm-name">${esc(s.name)}</span></button>`;
  }
  const s = regionState(p, q.key), ready = s.on && s.gym === 'ready';
  return `<button class="wm-spot${here ? ' here' : ''}${s.on ? '' : ' off'}" data-spot="${q.key}" style="${xy(q)};${colors(r.type)}" aria-label="${label}">
    <span class="wm-pic">${ring(s.frac)}${disc(q.key)}<b class="wm-n">${r.land === 'div' ? `<small>${DIV_SIGN_SMALL}</small>` : ''}${r.n}${r.land === 'div' ? '' : '<small>s</small>'}</b>
    ${s.tier ? itemImg('medal-' + s.tier, 'wm-medal') : ''}${s.won ? badgeImg(r.table, 'wm-badge') : ''}${ready ? `<span class="wm-gym${glow ? ' sup-glow' : ''}">Gym!</span>` : ''}</span>
    <span class="wm-name">${esc(r.name)}</span></button>`;
}

const svg = (L, body, cls = '') => `<svg class="wm-svg ${cls}" viewBox="0 0 ${worldW(L)} ${L.H}" aria-hidden="true">${body}</svg>`;

// face: the trainer's face for the "you are here" pin. glow: a ready gym glows.
export function mapHTML(p, L, { face = '', glow = false } = {}) {
  const land = currentLand(p), [bx, by] = L.bridge;
  const spots = (id) => {
    const here = hereOf(nextUp({ ...p, land: id }));
    const list = spotsOf(L, id), q = list.find((s) => s.key === here);
    return `<div class="wm-land" data-land-spots="${id}" role="group" aria-label="${LANDS.find((l) => l.id === id).name}"${id === land ? '' : ' inert'}>
      ${list.map((s) => spotHTML(p, s, s.key === here, glow)).join('')}
      ${q ? `<span class="wm-pin" style="${xy(q)}" aria-hidden="true"><span>${face}</span></span>` : ''}</div>`;
  };
  return `<div class="wm-stage wm-${L.id}" style="--view:${L.view};--h:${L.H};--w:${worldW(L)};--r:${L.r}">
    <div class="wm-layer" data-depth="0.45">${svg(L, sea(L))}</div>
    <div class="wm-layer" data-depth="1">${svg(L, bigBridge(L) + island(L, p) + islets(L) + ferry(L))}</div>
    <div class="wm-layer" data-depth="1" data-lift="1">
      ${spots('mul')}
      <button class="wm-bridge" data-bridge style="--x:${bx};--y:${by}" aria-label="Missing Number Bridge. Find the hidden number."><span class="wm-sign" aria-hidden="true">6 × <i>?</i> = 42</span><span class="wm-name">Missing Number Bridge</span></button>
      ${spots('div')}
    </div>
    <div class="wm-layer wm-clouds" data-depth="1.35">${svg(L, L.id === 'phone' ? cloud(352, 150, 0.62) + cloud(330, 268, 0.46) : cloud(655, 150, 1) + cloud(628, 262, 0.66))}</div>
  </div>`;
}

export function tabsHTML(p) {
  const land = currentLand(p);
  return `<div class="wm-tabs" role="group" aria-label="Pick a land">${LANDS.map((l) => {
    const c = landCount(p, l.id);
    return `<button class="wm-tab" data-land="${l.id}" aria-pressed="${l.id === land}" aria-label="${l.name}. ${c.won} of ${c.total} badges."><span class="wm-sym">${signHTML(l.sym)}</span><strong>${l.name}</strong><small>${c.won}/${c.total}</small></button>`;
  }).join('')}</div>`;
}

// ---------- sheets ----------
// do: { practice(table), gym(table), boss(), tower() }
export function openSpot(p, key, act) {
  const r = regionByKey(key), src = mapPic('spot', key);
  const art = src ? `<img class="wms-art" src="${src}" alt="" draggable="false">` : `<span class="wms-art wm-drawn">${typeIcon(r.type)}</span>`;
  let html, d;
  if (r) {
    d = regionSheet(p, key);
    html = `<div class="wms" style="${colors(r.type)}"><div class="wms-top">${art}<b class="wms-n" aria-hidden="true">${withSigns(esc(d.tag))}</b></div>
      <h2>${esc(d.title)}</h2><p class="wms-what">${esc(d.what)}</p>
      <div class="wms-prog">${itemImg('medal-' + (d.top ? 'star' : d.next), d.top ? '' : 'wms-next')}<div><p>${signText(d.progress)}</p><span class="bar"><span style="width:${Math.round(d.frac * 100)}%"></span></span></div></div>
      ${d.practice ? `<button class="btn-chunky btn-primary wms-go" data-do="practice">${signText(d.practice)}</button>` : ''}
      <div class="wms-gym ${d.on ? d.gym : 'locked'}"><span class="wms-gympic"${d.won ? '' : ' aria-hidden="true"'}>${gymImg(r.table)}${d.won ? spinHTML(`badge-${r.table}`, { label: r.badge, cls: 'wms-badge' }) : d.gymBtn ? '' : LOCK}</span>
        <div><strong>${esc(r.champion)}'s gym</strong><p>${signText(d.gymLine)}</p></div>
        ${d.gymBtn ? `<button class="btn-chunky" data-do="gym">${d.gymBtn}</button>` : ''}</div></div>`;
  } else {
    d = placeState(p, key);
    html = `<div class="wms" style="${colors(key === 'tower' ? 'legend' : 'papa')}"><div class="wms-top${d.open ? '' : ' shut'}">${art}${key === 'papa' || key === 'papa2' ? `<span class="wms-face" aria-hidden="true">${trainerFace('boss-papa')}</span>` : ''}</div>
      <h2>${esc(d.name)}</h2><p class="wms-what">${esc(d.line)}</p>
      <button class="btn-chunky btn-primary wms-go" ${d.btn ? `data-do="${key === 'tower' ? 'tower' : key === 'papa2' ? 'boss2' : 'boss'}"` : 'data-close'}>${d.btn || 'Okay'}</button></div>`;
  }
  const sh = sheet(html, { cls: 'wms-sheet', x: true, onClose: () => spin.destroy() });
  const spin = bindSpin(sh.el.querySelector('.wms-badge.sp3'), { hello: true });
  on(sh.el, 'click', '[data-do]', (e, el) => { sh.close(); act[el.dataset.do](r?.table); });
}

// ---------- touch ----------
// One animation loop runs only while something moves, then stops (as in holo.js).
// Returns { slideTo(land), destroy() }.
export function bindMap(el, L, { land, onSwipe }) {
  const stage = el.querySelector('.wm-stage'), layers = [...el.querySelectorAll('.wm-layer')].map((n) => ({ n, k: +n.dataset.depth, lift: +n.dataset.lift || 0 }));
  const max = panFor(L, 'div');
  let base = panFor(L, land), raf = 0, last = 0, press = null, dragged = false, dead = false;
  const cur = { pan: base, x: 0, y: 0 }, to = { ...cur };

  const paint = () => {
    for (const { n, k, lift } of layers) {
      // Near things lean a little more than far things.
      const lean = (k - 0.45 + lift * 0.35) * 5;
      n.style.transform = `translate3d(calc(${(-cur.pan * k - cur.x * lean).toFixed(2)} * var(--u)),calc(${(-cur.y * lean).toFixed(2)} * var(--u)),0)`;
    }
  };
  const frame = (now) => {
    raf = 0;
    if (dead || !el.isConnected) return destroy();
    const k = 1 - Math.exp(-Math.min(50, now - last || 16) / (press?.drag ? 35 : 105));
    last = now;
    let far = 0;
    for (const key of ['pan', 'x', 'y']) { const d = to[key] - cur[key]; cur[key] += d * k; far = Math.max(far, Math.abs(d) * (key === 'pan' ? 1 : 5)); }
    if (far < 0.25) { Object.assign(cur, to); paint(); if (!press) stage.classList.remove('live'); return; }
    paint();
    raf = requestAnimationFrame(frame);
  };
  const run = () => {
    if (dead) return;
    if (reducedMotion()) { Object.assign(cur, { pan: base, x: 0, y: 0 }); Object.assign(to, cur); paint(); return; }
    if (raf) return;
    stage.classList.add('live');
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };
  const slideTo = (id) => {
    base = to.pan = panFor(L, id);
    el.querySelectorAll('[data-land-spots]').forEach((n) => { n.inert = n.dataset.landSpots !== id; });
    run();
  };

  const down = (e) => {
    dragged = false;
    if (e.isPrimary === false || e.button > 0) return;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, scale: L.view / stage.clientWidth, drag: false };
  };
  const move = (e) => {
    if (press && e.pointerId === press.id) {
      const dx = e.clientX - press.x, dy = e.clientY - press.y;
      if (!press.drag) {
        if (Math.abs(dx) < 9 || Math.abs(dx) < Math.abs(dy)) return;
        press.drag = dragged = true;
        try { stage.setPointerCapture(e.pointerId); } catch { /* the finger already left */ }
      }
      const want = base - dx * press.scale, over = want < 0 ? want : want > max ? want - max : 0;
      to.pan = want - over * 0.8; // past the edge it pulls back
      to.y = Math.max(-1, Math.min(1, -dy / 90));
      run();
    } else if (!press && e.pointerType === 'mouse') {
      const b = stage.getBoundingClientRect();
      to.x = ((e.clientX - b.left) / b.width) * 2 - 1; to.y = ((e.clientY - b.top) / b.height) * 2 - 1;
      run();
    }
  };
  const up = (e) => {
    if (!press || e.pointerId !== press.id) return;
    const { drag, x, t, scale } = press;
    press = null;
    if (!drag) return;
    const dx = (e.clientX - x) * scale, quick = Math.abs(dx) / Math.max(1, e.timeStamp - t) > 0.45;
    to.pan = base; to.x = to.y = 0;
    const next = dx < 0 ? 'div' : 'mul';
    if (e.type === 'pointerup' && Math.abs(dx) > (quick ? 24 : L.view * 0.2) && panFor(L, next) !== base) onSwipe(next);
    run();
  };
  const leave = () => { if (!press) { to.x = to.y = 0; run(); } };
  // The tap that ends a drag must not press the spot under it.
  const click = (e) => { if (dragged) { dragged = false; if (e.detail) { e.preventDefault(); e.stopPropagation(); } } };
  const EV = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up, pointerleave: leave };
  for (const [k, fn] of Object.entries(EV)) stage.addEventListener(k, fn);
  stage.addEventListener('click', click, true);
  paint();

  function destroy() { dead = true; cancelAnimationFrame(raf); }
  return { slideTo, destroy };
}
