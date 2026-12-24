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
// The painted sticker icons (assets/ui/icons). Decoration beside words, so no alt text.
export const iconImg = (name, size, cls = '', lazy = false) => `<img class="ui-icon ${cls}" src="${uiSrc(`icons/${name}`)}" alt="" aria-hidden="true" width="${size}" height="${size}"${lazy ? ' loading="lazy"' : ''} draggable="false" decoding="async">`;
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
// pose: base | talking | won | lost. Won and lost fall back to base and talking.
export function trainerSrc(key, pose = 'base') {
  if (/^(leader-|rival)/.test(key)) {
    const have = [pose, pose === 'won' ? 'talking' : 'base', 'base'].find((x) => hasArt('trainers', `${key}/${x}`));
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
  if (!c) return img(/^(leader-|rival)/.test(key) ? trainerSrc(key, 'face') : `assets/trainers/${key}/face.webp`, `face-img ${cls}`);
  const pct = (n) => `${(n * 100).toFixed(2)}%`;
  return img(trainerSrc(key, 'base'), `face-img face-crop ${cls}`).replace('<img ', `<img style="--fc-s:${(1 / c.w).toFixed(3)};--fc-x:${pct(0.5 - c.x)};--fc-y:${pct(0.5 - c.y)}" `);
}
export const trainerBody = (key, pose = 'base', cls = '') => img(trainerSrc(key, pose), `body-img ${cls}`);

// Scenes. Regions use their table number. Opaque, about 1280 wide; thumbs are 480 wide.
export function sceneKey({ table, kind } = {}) {
  if (kind === 'dboss' || (kind === 'grunt' && landOfKey(table) === 'div')) return 'papa2'; // Papa's Gym in Dividia
  if (kind === 'boss' || kind === 'grunt') return 'papa';
  if (kind === 'rival') return 'ferry';
  if (kind === 'nozomi') return 'swim'; // Nozomi's cove at Halfmoon Harbor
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
  if (region === 'legend' && s.land === 'div') return s.id === 'bridgeon' ? sceneSrc('bridge', true) : s.id === 'mossyshark' ? sceneSrc('ferry', true) : null; // nobody knows where the others live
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
