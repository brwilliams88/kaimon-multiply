// Approved art (assets/). One place that knows every file name, so screens never
// build paths by hand. All art is WebP with transparency unless noted.
import { TYPES } from '../data/creatures.js';
import { ART_FILES } from '../data/artFiles.js';
import { regionByKey, landOfKey } from './lands.js';

// Is this picture in assets/? artFiles.js is written by tools/gen-sw.mjs from the
// folders themselves, so new art shows up on its own and a missing file is never asked for.
const SETS = Object.fromEntries(Object.entries(ART_FILES).map(([dir, names]) => [dir, new Set(names)]));
export const hasArt = (dir, name) => !!SETS[dir]?.has(String(name));
// A small drawing as an image address, for pictures that don't exist yet.
export const svgUri = (svg) => 'data:image/svg+xml,' + encodeURIComponent(svg);

const img = (src, cls = '', alt = '') => `<img class="${cls}" src="${src}" alt="${alt}" draggable="false" decoding="async">`;

// Balls get cooler as they get stronger: blue, emerald, gold, prismatic diamond.
// The Split Ball (Fair Share catches in Dividia) is violet with a gold seam. Until it is
// drawn, a shape in those colors stands in.
const splitShape = (open) => svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g stroke="#14213D" stroke-width="6" stroke-linejoin="round"><path d="M7 ${open ? 40 : 50} A43 43 0 0 1 93 ${open ? 40 : 50} Z" fill="#A98BFF"/><path d="M7 ${open ? 60 : 50} A43 43 0 0 0 93 ${open ? 60 : 50} Z" fill="#7C4DFF"/></g><path d="M12 50 H88" stroke="#FFD23F" stroke-width="7"/><circle cx="50" cy="${open ? 26 : 32}" r="6" fill="#FFD23F"/><circle cx="50" cy="${open ? 74 : 68}" r="6" fill="#FFD23F"/></svg>`);
export const ballSrc = (kind, open = false) => (kind === 'split' && !hasArt('balls', `split-${open ? 'open' : 'closed'}`) ? splitShape(open) : `assets/balls/${kind}-${open ? 'open' : 'closed'}.webp`);
export const ballImg = (kind, cls = '') => img(ballSrc(kind), `ball-img ${cls}`);

export const ITEMS = ['bag', 'evolution-crystal', 'good-work-stamp', 'hint-lamp', 'lucky-clover', 'medal-bronze', 'medal-silver', 'medal-gold', 'medal-star', 'mega-crystal', 'power-snack', 'sparkle-charm', 'streak-flame', 'time-freeze', 'xp-star'];
export const itemImg = (name, cls = '') => img(`assets/items/${name}.webp`, `item-img ${cls}`);

// The berries of a Fair Share card, drawn here until there is a picture.
const berryShape = svgUri('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g stroke="#14213D" stroke-width="6" stroke-linejoin="round"><circle cx="50" cy="59" r="34" fill="#4C6FFF"/><path d="M50 32 L36 14 L49 20 L58 8 L60 21 L73 22 Z" fill="#4CB963"/></g><ellipse cx="38" cy="49" rx="9" ry="6" fill="#fff" opacity=".8" transform="rotate(-35 38 49)"/></svg>');
export const berryImg = (cls = '') => (hasArt('items', 'berry') ? itemImg('berry', cls) : img(berryShape, `item-img ${cls}`));

export const typeSrc = (type) => `assets/types/${type}.webp`;
export const typeIcon = (type, cls = '') => img(typeSrc(type), `type-ic ${cls}`);

// A Dividia badge that isn't drawn yet is a plain round badge with its number on it.
function badgeSrc(table) {
  const r = regionByKey(table);
  if (!r || hasArt('badges', r.table)) return `assets/badges/${table}.webp`;
  const t = TYPES[r.type];
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="43" fill="${t.color}" stroke="#14213D" stroke-width="6"/><circle cx="50" cy="50" r="31" fill="${t.light}" stroke="#14213D" stroke-width="4"/><text x="50" y="62" text-anchor="middle" font-family="sans-serif" font-weight="900" font-size="34" fill="#14213D">${r.n}</text></svg>`);
}
export const badgeImg = (table, cls = '') => img(badgeSrc(table), `badge-img ${cls}`);

// 3D spin strips (js/ui/spin.js): 24 frames side by side, in one or both sizes. A name
// with no strip yet has no sizes, and the flat picture is shown instead.
export const spinSizes = (name) => [192, 384].filter((n) => hasArt('spin', `${name}-${n}`));
export const spinSrc = (name, size) => `assets/spin/${name}-${size}.webp`;

export const uiSrc = (name) => `assets/ui/${name}.webp`;
export const uiImg = (name, cls = '') => img(uiSrc(name), `ui-img ${cls}`);
export const fxSrc = (name) => `assets/fx/${name}.webp`;

// Trainers. Gym Leaders by table; six Team Papa grunts; Boss Papa.
const LEADERS = { 1: 'nozomi', 2: 'captain-tide', 3: 'blaze', 4: 'skye', 5: 'volt', 6: 'professor-quartz', 7: 'coach-glacier', 8: 'gizmo', 9: 'nyx', 10: 'commander-nova' };
// Every trainer has base, talking, won and lost poses (v0.5.2 added the rest).
const FULL_POSES = { has: () => true };
export function trainerKey(opp) {
  if (opp.kind === 'boss' || opp.kind === 'dboss') return 'boss-papa';
  if (opp.kind === 'rival') return 'rival';
  if (opp.kind === 'quiz') return 'teacher-k';
  if (opp.kind === 'grunt') return 'grunt-' + (opp.grunt || 1);
  const r = regionByKey(opp.table);
  return r?.land === 'div' ? 'leader-' + r.key : LEADERS[opp.table] || 'nozomi'; // Dividia: leader-d1 to leader-d10
}
// A Dividia leader or the rival with no art yet: a plain trainer shape in the region's color.
function leaderShape(r) {
  const t = TYPES[r?.type] || TYPES.dragon;
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><g stroke="#14213D" stroke-width="12" stroke-linejoin="round"><path d="M206 372 H306 L312 498 H266 L256 420 L246 498 H200 Z" fill="${t.ink}"/><path d="M182 236 C140 250 128 300 122 372 L160 380 L186 312 V386 H326 V312 L352 380 L390 372 C384 300 372 250 330 236 Z" fill="${t.color}"/><circle cx="256" cy="144" r="92" fill="${t.light}"/></g></svg>`);
}
// Captain Al, who keeps the Cave of X (js/core/isle.js), until he is painted: an old
// treasure hunter with a white beard, a big hat and a spyglass. face: just his head.
const captainShape = (face) => svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${face ? '136 8 240 240' : '0 0 512 512'}">${face ? '<rect x="130" width="260" height="260" fill="#FFE9A3"/>' : ''}<g stroke="#14213D" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"><path d="M206 392 H250 V486 H190 Q186 466 206 462 Z M262 392 H306 V462 Q326 466 322 486 H262 Z" fill="#7A4A2B"/><path d="M170 232 C142 262 138 330 146 410 H366 C374 330 370 262 342 232 Z" fill="#1F8A8C"/><path d="M222 226 H290 L280 410 H232 Z" fill="#FFF3D6"/><path d="M146 346 H366 V374 H146 Z" fill="#8A4B2A"/><path d="M238 340 H274 V380 H238 Z" fill="#FFD23F"/><path d="M168 246 C122 262 104 300 112 338 C132 352 150 346 158 330 L182 288 Z M344 246 C396 240 420 206 426 172 C414 152 392 152 382 166 L352 206 Z" fill="#26A6A8"/><circle cx="134" cy="346" r="21" fill="#F6C79B"/><circle cx="406" cy="156" r="21" fill="#F6C79B"/><path d="M384 146 L456 84 L478 110 L406 172 Z" fill="#E0A03A"/><path d="M446 78 L472 56 L500 90 L474 112 Z" fill="#FFD23F"/><circle cx="256" cy="150" r="74" fill="#F6C79B"/><path d="M184 152 C176 226 212 268 256 270 C300 268 336 226 328 152 C312 186 290 184 256 178 C222 184 200 186 184 152 Z" fill="#fff"/><path d="M228 208 Q256 230 284 208 Q256 196 228 208 Z" fill="#B4442F"/><path d="M256 176 C236 172 212 178 204 198 C226 206 246 200 256 188 C266 200 286 206 308 198 C300 178 276 172 256 176 Z" fill="#fff"/><path d="M134 108 C168 72 344 72 378 108 C346 128 166 128 134 108 Z" fill="#B9793C"/><path d="M182 96 C186 34 214 20 256 28 C298 20 326 34 330 96 C300 108 212 108 182 96 Z" fill="#D39A55"/><path d="M182 84 C214 98 298 98 330 84 V98 C300 110 212 110 182 98 Z" fill="#C93B2B"/><path d="M212 132 q14 -12 28 0 M272 132 q14 -12 28 0" fill="none" stroke="#fff" stroke-width="12"/></g><g fill="#14213D"><ellipse cx="228" cy="150" rx="10" ry="13"/><ellipse cx="284" cy="150" rx="10" ry="13"/></g><g fill="#fff"><circle cx="231" cy="145" r="4"/><circle cx="287" cy="145" r="4"/></g><g fill="#F08A6B" opacity=".6"><ellipse cx="204" cy="170" rx="12" ry="7"/><ellipse cx="308" cy="170" rx="12" ry="7"/></g><path d="M246 166 q10 9 20 0" fill="none" stroke="#14213D" stroke-width="6" stroke-linecap="round"/></svg>`);
// pose: base | talking | won | lost. Won and lost fall back to base and talking.
export function trainerSrc(key, pose = 'base') {
  if (/^(leader-|rival|captain-al)/.test(key)) {
    const have = [pose, pose === 'won' ? 'talking' : 'base', 'base'].find((x) => hasArt('trainers', `${key}/${x}`));
    if (!have && key === 'captain-al') return captainShape(pose === 'face');
    return have ? `assets/trainers/${key}/${have}.webp` : leaderShape(key === 'rival' ? { type: 'leaf' } : regionByKey(key.slice(7)));
  }
  if (!FULL_POSES.has(key)) pose = pose === 'won' ? 'talking' : pose === 'lost' ? 'base' : pose;
  return `assets/trainers/${key}/${pose}.webp`;
}
// Player trainers (kai, p01 to p14, and the make-your-own looks). A Wardrobe hat has
// its own art for the two poses where a trainer stands still: base-<hat>.webp is
// 512 x 576 (64 px more on top for the hat; the bottom 512 rows line up with
// base.webp) and face-<hat>.webp is 192 like face.webp. Every other pose is hatless.
// Make-your-own looks get repainted (hair, skin, jacket), so their hat is a layer of its
// own that is never repainted: hat-<hat>.webp (same size as base-<hat>.webp) and
// facehat-<hat>.webp (same size as face-<hat>.webp), drawn on top after the repaint.
export const HAT_POSES = ['base', 'face'];
export const playerSrc = (folder, pose = 'base', hat = '') => `assets/trainers/${folder}/${hat && HAT_POSES.includes(pose) ? `${pose}-${hat}` : pose}.webp`;
export const playerHatSrc = (folder, pose, hat) => `assets/trainers/${folder}/${pose === 'face' ? 'facehat' : 'hat'}-${hat}.webp`;
// Round face crops. Boss Papa's face.webp sits low and to the right with his hat cut
// off, so his circle is cut from his full body art: x, y are the middle of his head
// and hat, w is how much of the art's width shows (all as parts of the art). The
// circle around it must clip (overflow: hidden), as every face circle does.
const FACE_CROP = { 'boss-papa': { x: 274 / 512, y: 102 / 512, w: 228 / 512 } };
export function trainerFace(key, cls = '') {
  const c = FACE_CROP[key];
  if (!c) return img(/^(leader-|rival|captain-al)/.test(key) ? trainerSrc(key, 'face') : `assets/trainers/${key}/face.webp`, `face-img ${cls}`);
  const pct = (n) => `${(n * 100).toFixed(2)}%`;
  return img(trainerSrc(key, 'base'), `face-img face-crop ${cls}`).replace('<img ', `<img style="--fc-s:${(1 / c.w).toFixed(3)};--fc-x:${pct(0.5 - c.x)};--fc-y:${pct(0.5 - c.y)}" `);
}
export const trainerBody = (key, pose = 'base', cls = '') => img(trainerSrc(key, pose), `body-img ${cls}`);

// Scenes. Regions use their table number. Opaque, about 1280 wide; thumbs are 480 wide.
export function sceneKey({ table, kind } = {}) {
  if (kind === 'dboss' || (kind === 'grunt' && landOfKey(table) === 'div')) return 'papa2'; // Papa's Gym in Dividia
  if (kind === 'boss' || kind === 'grunt') return 'papa';
  if (kind === 'rival') return 'ferry';
  if (kind === 'isle') return 'cave-lair'; // the Cave of X
  if (kind === 'legend' || kind === 'tower') return 'tower'; // Hundred Tower hook
  if (kind === 'quiz') return 'training';
  if (table && regionByKey(table)) return String(table);
  return 'training';
}
// A place that isn't painted yet: sky, sea and a row of islands in its region's color
// (inside: a plain hall). Special places: 'papa2' (Papa's Gym in Dividia), 'bridge'
// (the Missing Number Bridge) and 'ferry' (the S.S. Equals).
const PLACE_TYPE = { papa2: 'papa', bridge: 'legend', ferry: 'water' };
const placeShapes = new Map();
function placeShape(key, inside) {
  const id = key + inside;
  if (!placeShapes.has(id)) {
    const t = TYPES[regionByKey(key)?.type || PLACE_TYPE[key]] || TYPES.water;
    placeShapes.set(id, svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 853" preserveAspectRatio="xMidYMid slice"><rect width="1280" height="853" fill="${t.light}"/>${inside
      ? `<path d="M0 560 H1280 V853 H0 Z" fill="${t.color}" opacity=".55"/><path d="M160 560 V220 M420 560 V180 M860 560 V180 M1120 560 V220" stroke="${t.color}" stroke-width="46" opacity=".45"/>`
      : `<circle cx="960" cy="190" r="90" fill="#fff" opacity=".7"/><path d="M0 470 Q220 330 420 470 T860 470 T1280 440 V853 H0 Z" fill="${t.color}" opacity=".35"/><path d="M0 620 Q320 520 640 610 T1280 600 V853 H0 Z" fill="${t.color}" opacity=".6"/>`}</svg>`));
  }
  return placeShapes.get(id);
}
const place = (dir, key) => (hasArt(dir, key) || (!regionByKey(key) && !PLACE_TYPE[key]) || typeof regionByKey(key)?.table === 'number' ? `assets/${dir}/${key}.webp` : placeShape(key, dir.endsWith('inside')));
export const sceneSrc = (key, thumb = false) => place(thumb ? 'scenes/thumb' : 'scenes', key);
// Where a Kaimon lives, for its Kaidex page (thumb size): its region, the training field
// for starters, Papa's Gym for Papazilla, the Hundred Tower for legendaries. The mythic
// line lives nowhere anyone knows, so it gets no scene.
export function habitatSrc(s) {
  const region = s.region;
  if (region === 'gift') return sceneSrc('ferry', true);
  if (s.land === 'div' && region === 'papa') return sceneSrc('papa2', true);
  if (region === 'legend' && s.land === 'div') return s.id === 'bridgeon' ? sceneSrc('bridge', true) : null; // nobody knows where the other two live
  if (region === 0) return sceneSrc('training', true);
  if (region === 'papa' || region === 'legend') return sceneSrc(region === 'papa' ? 'papa' : 'tower', true);
  return regionByKey(region) ? sceneSrc(String(region), true) : null;
}
// Gym buildings: one per table, plus 'papa' (Papa's Gym). Same sizes as scenes.
export const gymSrc = (key, thumb = false) => place(thumb ? 'scenes/gyms/thumb' : 'scenes/gyms', key);
export const gymImg = (key, cls = '') => img(gymSrc(key, true), `gym-img ${cls}`);
// Inside each gym: the battle hall (Times Two's Gym Rush). Papa's Gym uses its own scene.
export const gymInsideSrc = (key) => (key === 'papa' || key === 'papa2' ? sceneSrc(key) : place('scenes/gyms/inside', key));

// Painted pieces of the world map (js/ui/map.js): 'mul-phone', 'mul-wide', 'd1' to 'd10', 'papa2', 'bridge',
// 'ferry'. null while a piece isn't painted, and the map draws a shape instead.
export const mapSrc = (name) => (hasArt('map', name) ? `assets/map/${name}.webp` : null);

export const LOGO = 'assets/brand/logo.webp';
// Kaimon Math: the new logo and app icon. Drop the final files in under these names.
export const LOGO_MATH = 'assets/brand/logo-math.webp';
export const ICON_MATH = 'assets/brand/icon-math.webp';
export const CARD_BACK = 'assets/brand/card-back.webp';
export const titleSrc = (wide) => `assets/title/${wide ? 'wide' : 'phone'}.webp`;

// For CSS custom properties (--scene). A relative url() inside a variable resolves
// against the stylesheet that uses it (css/), so hand CSS a full URL instead.
export const cssUrl = (src) => `url("${new URL(src, document.baseURI).href}")`;
