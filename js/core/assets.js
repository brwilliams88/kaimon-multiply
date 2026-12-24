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
  if (kind === 'isle') return 'cave-lair'; // the Cave of X
  if (kind === 'legend' || kind === 'tower') return 'tower'; // Hundred Tower hook
  if (kind === 'quiz') return 'training';
  if (table && regionByKey(table)) return String(table);
  return 'training';
}
// A place that isn't painted yet: sky, sea and a row of islands in its region's color
// (inside: a plain hall). Special places: 'papa2' (Papa's Gym in Dividia), 'bridge'
// (the Missing Number Bridge) and 'ferry' (the S.S. Equals).
const PLACE_TYPE = { papa2: 'papa', bridge: 'legend', ferry: 'water', isle: 'water', cave: 'shadow', 'cave-lair': 'fire' };
// The Isle of X, painted in shapes: the island with its cave and an X in the sand, the
// inside of the cave, and the glowing nest at the bottom.
const rock = (d, fill) => `<path d="${d}" fill="${fill}" stroke="#14213D" stroke-width="9" stroke-linejoin="round"/>`;
const spikes = (y, dir, fill) => Array.from({ length: 9 }, (_, i) => { const x = i * 150 - 20, h = [150, 90, 210, 70, 120, 80, 190, 100, 160][i]; return rock(`M${x} ${y} L${x + 60} ${y + dir * h} L${x + 125} ${y} Z`, fill); }).join('');
const ISLE_SHAPES = {
  isle: `<defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="#5E6BC4"/><stop offset=".6" stop-color="#F3A98B"/><stop offset="1" stop-color="#FFD98C"/></linearGradient></defs><rect width="1280" height="853" fill="url(#s)"/><circle cx="250" cy="170" r="66" fill="#FFF3C4"/><g fill="#fff" opacity=".55"><ellipse cx="1010" cy="150" rx="150" ry="30"/><ellipse cx="1090" cy="122" rx="90" ry="30"/><ellipse cx="520" cy="96" rx="110" ry="20"/></g><path d="M0 560 H1280 V853 H0 Z" fill="#2E8FBF"/><path d="M0 600 q40 -16 80 0 t80 0 M1040 620 q40 -16 80 0 t80 0 M60 760 q40 -16 80 0 t80 0 M980 790 q40 -16 80 0 t80 0" fill="none" stroke="#BDE9FA" stroke-width="9" stroke-linecap="round"/>
    ${rock('M190 690 C230 590 1050 590 1100 690 C1060 780 240 785 190 690 Z', '#F6D791')}${rock('M330 640 L420 400 L510 330 L590 210 L690 150 L780 260 L880 340 L960 640 C860 668 440 670 330 640 Z', '#7C76B8')}<path d="M590 210 L690 150 L780 260 L700 330 L640 300 Z M420 400 L510 330 L540 470 L450 560 Z" fill="#A6A0DC"/><path d="M560 350 L610 290 M800 420 L850 480 M470 600 L500 560" stroke="#5A5496" stroke-width="10" stroke-linecap="round"/>${rock('M530 652 C520 470 580 400 645 400 C712 400 770 470 760 652 C700 662 590 662 530 652 Z', '#1C1A45')}<path d="M590 656 C586 560 610 500 645 500 C682 500 706 560 700 656 Z" fill="#FF9F45" opacity=".55"/><path d="M618 657 C616 600 630 560 646 560 C664 560 676 600 672 657 Z" fill="#FFD23F" opacity=".8"/>
    <g stroke="#14213D" stroke-width="30" stroke-linecap="round"><path d="M880 684 L960 736 M960 682 L880 738"/></g><g stroke="#E8472B" stroke-width="15" stroke-linecap="round"><path d="M880 684 L960 736 M960 682 L880 738"/></g>
    <g stroke="#14213D" stroke-width="8" stroke-linejoin="round"><path d="M268 690 C276 620 270 560 300 500 L322 506 C300 570 306 630 300 692 Z" fill="#B87A45"/><path d="M308 500 C250 440 200 450 170 490 C220 480 260 490 308 504 C260 510 226 540 220 584 C254 548 284 530 312 506 C330 540 360 560 400 560 C380 520 350 505 314 500 C350 470 380 465 420 480 C390 440 340 440 308 500 Z" fill="#4CB963"/></g>`,
  cave: `<defs><radialGradient id="g" cx=".5" cy=".55" r=".75"><stop stop-color="#5A4FA8"/><stop offset=".55" stop-color="#352F78"/><stop offset="1" stop-color="#1D1A4A"/></radialGradient></defs><rect width="1280" height="853" fill="url(#g)"/><path d="M0 190 C160 280 90 470 0 560 Z M1280 160 C1110 270 1190 480 1280 600 Z" fill="#292462"/>${spikes(-6, 1, '#292462')}<path d="M0 700 C260 640 420 720 640 690 C860 660 1050 720 1280 676 V853 H0 Z" fill="#4A4192" stroke="#14213D" stroke-width="9"/><path d="M0 780 C300 740 520 800 760 772 C960 750 1120 790 1280 762 V853 H0 Z" fill="#5E54B0"/>${[[130, 640, '#7FE3E8'], [1120, 610, '#F59BD0'], [330, 300, '#FFD98C'], [960, 330, '#7FE3E8']].map(([x, y, c]) => `<g transform="translate(${x} ${y})" stroke="#14213D" stroke-width="7" stroke-linejoin="round"><path d="M-34 50 L-46 0 L-22 -40 L-4 6 L-4 50 Z" fill="${c}"/><path d="M-6 50 L-10 -20 L16 -74 L40 -14 L34 50 Z" fill="${c}"/></g>`).join('')}`,
  'cave-lair': `<defs><radialGradient id="g" cx=".5" cy=".5" r=".72"><stop stop-color="#FFE08A"/><stop offset=".34" stop-color="#FF9A4A"/><stop offset=".7" stop-color="#A83A5E"/><stop offset="1" stop-color="#3A1F5C"/></radialGradient></defs><rect width="1280" height="853" fill="url(#g)"/>${spikes(-6, 1, '#5B2A66')}<g fill="#FFE9B0" opacity=".8">${[[210, 420, 9], [340, 250, 6], [470, 480, 7], [820, 280, 8], [930, 460, 6], [1080, 330, 9], [620, 200, 6], [150, 260, 5], [1160, 520, 7]].map(([x, y, q]) => `<circle cx="${x}" cy="${y}" r="${q}"/>`).join('')}</g><path d="M0 660 C260 600 440 690 640 660 C860 630 1050 690 1280 640 V853 H0 Z" fill="#7A3363" stroke="#14213D" stroke-width="9"/><path d="M0 760 C300 716 520 790 760 752 C960 724 1120 770 1280 736 V853 H0 Z" fill="#94426E"/>`,
};
const placeShapes = new Map();
function placeShape(key, inside) {
  const id = key + inside;
  if (!placeShapes.has(id)) {
    const t = TYPES[regionByKey(key)?.type || PLACE_TYPE[key]] || TYPES.water;
    placeShapes.set(id, ISLE_SHAPES[key] ? svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 853" preserveAspectRatio="xMidYMid slice">${ISLE_SHAPES[key]}</svg>`) : svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 853" preserveAspectRatio="xMidYMid slice"><rect width="1280" height="853" fill="${t.light}"/>${inside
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
// Boss Papa's torn map with the X (the Isle of X).
const tornMap = svgUri('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path d="M52 96 L98 82 L132 100 L190 70 L236 92 L300 66 L352 88 L410 70 L462 96 L450 160 L468 214 L440 262 L456 318 L430 352 L442 408 L390 432 L346 416 L286 446 L232 424 L170 448 L120 426 L66 436 L74 372 L50 322 L72 262 L48 208 L66 152 Z" fill="#F6DDA2" stroke="#14213D" stroke-width="13" stroke-linejoin="round"/><path d="M190 72 L206 250 L172 446 M352 90 L338 250 L346 414" fill="none" stroke="#D9B26A" stroke-width="7"/><path d="M96 150 q22 -14 44 0 t44 0 M92 190 q22 -14 44 0" fill="none" stroke="#6FB7D6" stroke-width="9" stroke-linecap="round"/><path d="M250 330 C236 250 300 200 366 222 C430 246 424 340 372 366 C320 388 262 380 250 330 Z" fill="#A9D98C" stroke="#14213D" stroke-width="9"/><path d="M112 372 C150 330 128 280 176 262 C222 246 230 300 262 296" fill="none" stroke="#14213D" stroke-width="11" stroke-linecap="round" stroke-dasharray="3 25"/><path d="M306 262 L370 330 M370 260 L304 332" stroke="#14213D" stroke-width="36" stroke-linecap="round"/><path d="M306 262 L370 330 M370 260 L304 332" stroke="#E8472B" stroke-width="18" stroke-linecap="round"/><g transform="translate(118 330)"><circle r="21" fill="#E8472B" stroke="#14213D" stroke-width="7"/><text y="10" text-anchor="middle" font-family="sans-serif" font-weight="900" font-size="28" fill="#fff">P</text></g></svg>');
export const tornMapImg = (cls = '') => (hasArt('items', 'torn-map') ? itemImg('torn-map', cls) : img(tornMap, `item-img ${cls}`));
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
