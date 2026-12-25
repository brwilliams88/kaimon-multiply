// The Trophy case on the trainer page: one wooden case with glass that holds every
// Gym badge (on stands), the table medals (on a rail), the License patches and the
// Hundred Tower cups, with the Item Bag in its drawer. The plaque and trim take the
// trainer's jacket color. Every slot opens a sheet: badges and patches the badge
// sheet, medals what the next medal needs, the drawer the full Item Bag.
import { regionsOf, regionByKey, regionTag, landById } from '../core/lands.js';
import { signHTML, withSigns } from './equation.js';
import { metDividia, landBadges } from './twoLands.js';
import { tableTier, LEVEL_LABEL, RULES } from '../core/facts.js';
import { papaWon, patchName, bagRows, bagEmpty } from '../core/extras.js';
import { papa2Won, PAPA2_KEY } from '../core/battle.js';
import { towerState, towerRelevant, towerLockedLine } from '../core/tower.js';
import { nozomiWon, HARBOR_BELL } from '../core/nozomi.js';
import { creatureArt } from '../core/art.js';
import { badgeImg, itemImg, ballImg, uiImg, ITEMS } from '../core/assets.js';
import { JACKETS } from './avatars.js';
import { lookOf } from './wardrobe.js';
import { patchSVG } from './patchArt.js';
import { openItem, hintArt, SPIN_ITEMS } from './items.js';
import { spinHTML, bindSpin } from './spin.js';
import { esc, on, sheet } from './dom.js';
import { sfx } from '../core/sound.js';

const INK = '#14213D';

// Papa's Gym badge: a kettlebell with Boss Papa's red P (it's a CrossFit gym).
// second: the badge of his second gym in Dividia, violet with a 2 on the handle.
export const papaBadgeSVG = (cls = '', second = false) => `<svg class="papa-badge ${cls}" viewBox="0 0 64 64" aria-hidden="true">
  <path d="M19.5 29 C16 9 48 9 44.5 29" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/>
  <path d="M19.5 29 C16 9 48 9 44.5 29" fill="none" stroke="${second ? '#A98BFF' : '#3A3A45'}" stroke-width="6" stroke-linecap="round"/>
  <circle cx="32" cy="40" r="19.5" fill="${second ? '#4B2FB3' : '#2B2B33'}" stroke="${INK}" stroke-width="3"/>
  <path d="M18.5 35 A14.5 14.5 0 0 1 27 25.8" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="3.2" stroke-linecap="round"/>
  <path d="M26 51 V30 H33.5 A6.6 6.6 0 0 1 33.5 43.2 H26" fill="none" stroke="#fff" stroke-width="8.5" stroke-linejoin="round" stroke-linecap="round"/>
  <path d="M26 51 V30 H33.5 A6.6 6.6 0 0 1 33.5 43.2 H26" fill="none" stroke="#E8492A" stroke-width="4.6" stroke-linejoin="round" stroke-linecap="round"/>${second ? `
  <circle cx="50" cy="51" r="10.5" fill="#FFD23F" stroke="${INK}" stroke-width="3"/><path d="M46.6 48.4 A3.6 3.6 0 1 1 52.6 51 L46.8 55.4 H53.6" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
</svg>`;

// Kai keeps his red jacket; everyone else's case matches the jacket they picked.
export const jacketColor = (p) => {
  const L = lookOf(p);
  return L.char === 'kai' ? JACKETS.red : (JACKETS[L.color] || JACKETS.green);
};

// ---- slots
// The little name under a slot. With both lands in the case Multara's say × too, so ×1s
// and ÷1s never look alike.
const slotTag = (tag, two) => withSigns(two && /^\d/.test(tag) ? '×' + tag : tag);
function badgeBtn(b, two) {
  const label = b.won ? `${b.badge}, ${b.tag}, earned` : `${b.tag} badge, not yet`;
  return `<button class="trc-badge${b.won ? ' won' : ''}" data-badge="${b.table}" style="--rc:${b.color}" aria-label="${esc(label)}">
    <span class="trc-bimg">${b.won ? spinHTML(`badge-${b.table}`, { cls: 'trc-bi' }) : badgeImg(b.table, 'trc-bi')}</span><span class="trc-tag" aria-hidden="true">${slotTag(b.tag, two)}</span></button>`;
}
function papaBtn(p) {
  const won = papaWon(p);
  return `<button class="trc-badge trc-papa${won ? ' won' : ''}" data-badge="papa" aria-label="${won ? 'Papa badge, earned' : 'Papa’s Gym badge, not yet'}">
    <span class="trc-bimg">${papaBadgeSVG('trc-bi')}</span><span class="trc-tag" aria-hidden="true">Papa</span></button>`;
}
// His second gym's badge, at the end of Dividia's, once this trainer has been to Dividia.
function papa2Btn(p) {
  const won = papa2Won(p);
  return `<button class="trc-badge trc-papa${won ? ' won' : ''}" data-badge="papa2" aria-label="${won ? 'Papa 2 badge, earned' : 'Papa’s Gym 2 badge, not yet'}">
    <span class="trc-bimg">${papaBadgeSVG('trc-bi', true)}</span><span class="trc-tag" aria-hidden="true">Papa 2</span></button>`;
}
// An empty medal: a dashed ring with a ribbon outline, so the shape says "a medal goes here".
const EMPTY_MEDAL = `<svg class="trc-mi trc-mempty" viewBox="0 0 48 48" aria-hidden="true"><path d="M17 4 L24 18 L31 4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-dasharray="3 3" stroke-linejoin="round"/><circle cx="24" cy="31" r="12" fill="currentColor" fill-opacity=".08" stroke="currentColor" stroke-width="2.4" stroke-dasharray="3.4 3"/></svg>`;
function medalBtn(p, r, two) {
  const tier = tableTier(p, r.table);
  return `<button class="trc-medal${tier ? ' won' : ''}" data-medal="${r.table}" aria-label="${regionTag(r.table)} medal, ${tier ? LEVEL_LABEL[tier] : 'not yet'}">
    <span class="trc-mimg">${tier ? itemImg('medal-' + tier, 'trc-mi') : EMPTY_MEDAL}</span><span class="trc-tag" aria-hidden="true">${slotTag(regionTag(r.table), two)}</span></button>`;
}
function patchBtn(b) {
  return `<button class="trc-patch${b.won ? ' won' : ''}" data-badge="${b.table}" aria-label="${esc(patchName(b))}, ${b.won ? 'earned' : 'not yet'}">${b.won ? patchSVG(b.type, 'trc-pi', b.land) : `<span class="trc-pempty${b.land === 'div' ? ' hex' : ''}" aria-hidden="true"></span>`}</button>`;
}
// Hundred Tower cups: one per floor; the legendary itself once it is caught.
const CUP = `<svg class="trc-cup" viewBox="0 0 48 48" aria-hidden="true"><path d="M14 8 H34 V18 A10 10 0 0 1 14 18 Z" fill="currentColor" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><path d="M14 11 H8 A6 6 0 0 0 14 21 M34 11 H40 A6 6 0 0 1 34 21" fill="none" stroke="${INK}" stroke-width="2.6"/><path d="M21 27 H27 L28 34 H20 Z" fill="currentColor" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/><rect x="14" y="34" width="20" height="7" rx="2" fill="currentColor" stroke="${INK}" stroke-width="2.6"/><path d="M18 11 V17" stroke="#fff" stroke-opacity=".6" stroke-width="2.4" stroke-linecap="round"/></svg>`;
function towerBtns(p) {
  return towerState(p).floors.map((f) => `<button class="trc-tower${f.caught ? ' won' : ''}" data-towercup="${f.n}" aria-label="Tower floor ${f.n}, ${f.caught ? `${esc(f.species.name)} caught` : 'not yet'}">
    <span class="trc-twart">${f.caught ? creatureArt(f.species, { mode: 'full' }) : CUP}</span><span class="trc-tag" aria-hidden="true">Floor ${f.n}</span></button>`).join('');
}
// Keepsakes: one-of-a-kind things from the game's stories. The shelf shows once there is one.
const keepsakes = (p) => [nozomiWon(p) && HARBOR_BELL].filter(Boolean);
const keepBtn = (k) => `<button class="trc-tower won" data-keepsake="${k.id}" aria-label="${esc(k.name)}"><span class="trc-twart trc-keep">${spinHTML(k.id, { cls: 'trc-ki' })}</span><span class="trc-tag" aria-hidden="true">${esc(k.tag)}</span></button>`;
// The drawer: the Item Bag, with a peek at the best few things inside.
function drawerBtn(p) {
  const rows = bagRows(p).filter((r) => r.key !== 'capture' && r.count > 0);
  const n = rows.reduce((t, r) => t + r.count, 0);
  const line = bagEmpty(p) ? 'Capture Balls inside' : `${n} thing${n === 1 ? '' : 's'} inside`;
  const peek = rows.slice(0, 4).map((r) => `<span class="trc-peek">${bagArt(r, 'trc-peek-i')}<b>${r.count}</b></span>`).join('');
  return `<button class="trc-drawer" data-bagopen aria-label="Item Bag, ${line}">
    <span class="trc-bagart">${itemImg('bag', 'trc-bagimg')}</span>
    <span class="trc-bagtxt"><strong>Item Bag</strong><small>${line}</small></span>
    ${peek ? `<span class="trc-peeks" aria-hidden="true">${peek}</span>` : ''}
    <span class="trc-go" aria-hidden="true">›</span>
  </button>`;
}

export function trophyCaseHTML(p) {
  // One shelf of badges and one of medals. Once this trainer has been to Dividia, each
  // holds both lands: Multara's first, then Dividia's, each behind a small × or ÷ sign.
  const two = metDividia(p), list = landBadges(p, 'mul'), dv = two ? landBadges(p, 'div') : [], all = [...list, ...dv];
  const won = all.filter((b) => b.won).length + (papaWon(p) ? 1 : 0) + (two && papa2Won(p) ? 1 : 0);
  const shelf = (title, inner) => `<div class="trc-row" role="group" aria-label="${title}"><span class="trc-label" aria-hidden="true">${title}</span>
        ${inner}</div>`;
  const kept = keepsakes(p);
  const RAIL = '<div class="trc-rail" aria-hidden="true"></div>';
  const part = (land, inner, line = '') => {
    if (!two) return line + inner;
    const l = landById(land);
    return `<div class="trc-land" role="group" aria-label="${l.name}"><span class="trc-sign" aria-hidden="true">${signHTML(l.sym)}</span>${line || '<div class="trc-line" aria-hidden="true"></div>'}${inner}</div>`;
  };
  const badges = (land, set, papa) => part(land, `<div class="trc-badges">${set.map((b) => badgeBtn(b, two)).join('')}${papa}</div>`);
  const medals = (land) => part(land, `<div class="trc-medals">${regionsOf(land).map((r) => medalBtn(p, r, two)).join('')}</div>`, RAIL);
  return `<h2 class="section-title">Trophy case <span class="tr-count">${won} of ${all.length + (two ? 2 : 1)} badges</span></h2>
  <section class="trc" style="--jk:${jacketColor(p)}" aria-label="Trophy case">
    <div class="trc-top"><span class="trc-plaque">${esc(p.name)}’s Trophy Case</span></div>
    <div class="trc-glass">
      ${shelf(two ? 'Badges' : 'Gym badges', badges('mul', list, papaBtn(p)) + (two ? badges('div', dv, papa2Btn(p)) : ''))}
      ${shelf('Medals', medals('mul') + (two ? medals('div') : ''))}
      <div class="trc-row trc-last">
        <div role="group" aria-label="Patches"><span class="trc-label" aria-hidden="true">Patches</span><div class="trc-patches">${all.map(patchBtn).join('')}</div></div>
        <div role="group" aria-label="Tower"><span class="trc-label" aria-hidden="true">Tower</span><div class="trc-towers">${towerBtns(p)}</div></div>
        ${kept.length ? `<div role="group" aria-label="Keepsakes"><span class="trc-label" aria-hidden="true">Keepsakes</span><div class="trc-towers">${kept.map(keepBtn).join('')}</div></div>` : ''}
      </div>
      <i class="trc-glint" aria-hidden="true"></i>
    </div>
    ${drawerBtn(p)}
  </section>`;
}

// ---- sheets
function badgeSheet(p, key) {
  if (key === 'papa') {
    const won = papaWon(p);
    sheet(`<div class="badge-detail${won ? ' won' : ''}"><span class="bd-art">${papaBadgeSVG()}</span>
      <h2>${won ? 'Papa Badge' : 'Papa’s Gym'}</h2>
      <p>${won ? `You beat Boss Papa at Papa’s Gym${p.battles.boss > 1 ? ` ${p.battles.boss} times` : ''}! The last badge of all.` : 'Win all 10 Gym badges, then beat Boss Papa at his gym to win this one.'}</p>
      <button class="btn-chunky btn-primary" data-close>${won ? 'Nice!' : 'Got it'}</button></div>`, { x: true });
    return;
  }
  if (key === 'papa2') {
    const won = papa2Won(p), n = p.battles.champs[PAPA2_KEY];
    sheet(`<div class="badge-detail${won ? ' won' : ''}"><span class="bd-art">${papaBadgeSVG('', true)}</span>
      <h2>${won ? 'Papa 2 Badge' : 'Papa’s Gym 2'}</h2>
      <p>${won ? `You beat Boss Papa and Halfzilla at Papa’s second gym${n > 1 ? ` ${n} times` : ''}! You shared, he split.` : 'Win every Dividia badge, then beat Boss Papa at his second gym to win this one.'}</p>
      <button class="btn-chunky btn-primary" data-close>${won ? 'Nice!' : 'Got it'}</button></div>`, { x: true });
    return;
  }
  const b = landBadges(p, regionByKey(key).land).find((x) => String(x.table) === String(key));
  const ready = !!tableTier(p, b.table);
  const sh = sheet(`<div class="badge-detail${b.won ? ' won' : ''}" style="--rc:${b.color}"><span class="bd-art">${b.won ? spinHTML(`badge-${b.table}`, { label: b.badge }) : badgeImg(b.table)}</span>
    <h2>${esc(b.badge)}</h2>
    <p class="bd-where">${esc(b.leader)} · ${esc(b.region)} · ${withSigns(b.tag)}</p>
    ${b.won
      ? `<p>You won it from ${esc(b.leader)}${p.battles.champs[b.table] > 1 ? ` (${p.battles.champs[b.table]} wins)` : ''}. It sewed this patch on your License:</p><span class="bd-patch">${patchSVG(b.type, '', b.land)}<b>${esc(patchName(b))}</b></span>`
      : `<p>${ready ? `You have a Bronze medal on the ${withSigns(b.tag)}, so you can battle ${esc(b.leader)} now! Win to get this badge and its patch.` : `Get a Bronze medal on the ${withSigns(b.tag)}, then beat ${esc(b.leader)} to win this badge.`}</p>`}
    <button class="btn-chunky btn-primary" data-close>Got it</button></div>`, { x: true, onClose: () => spin.destroy() });
  const spin = bindSpin(sh.el.querySelector('.sp3'), { hello: true });
}
function medalLine(t, tier) { // t: '7s' or '÷7s'
  if (!tier) return `Get every ${t} card right on ${RULES.bronzeDays} different days to win a Bronze medal.`;
  if (tier === 'bronze') return `Next is Silver. Get every ${t} card right and fast on ${RULES.silverDays} different days.`;
  if (tier === 'silver') return `Next is Gold. Get every ${t} card right and fast on ${RULES.goldDays} different days.`;
  if (tier === 'gold') return `Next is Star. Get every ${t} card right and fast on ${RULES.starDays} different days, with no misses for a week.`;
  return `The best medal there is. You know your ${t} by heart!`;
}
function medalSheet(p, t) {
  const tier = tableTier(p, t), tag = regionTag(t);
  sheet(`<div class="badge-detail trc-medal-detail${tier ? ' won' : ''}"><span class="bd-art">${tier ? itemImg('medal-' + tier) : EMPTY_MEDAL}</span>
    <h2>${withSigns(tag)} medal</h2><p class="bd-where">${tier ? LEVEL_LABEL[tier] : 'Not yet'}</p>
    <p>${withSigns(medalLine(tag, tier))}</p>
    <button class="btn-chunky btn-primary" data-close>Got it</button></div>`, { x: true });
}
function keepSheet(p, id) {
  const k = keepsakes(p).find((x) => x.id === id);
  if (!k) return;
  const sh = sheet(`<div class="badge-detail won"><span class="bd-art">${spinHTML(k.id, { label: k.name })}</span><h2>${esc(k.name)}</h2><p class="bd-where">A keepsake from Halfmoon Harbor</p>
    <p>${esc(k.about)}</p>
    <button class="btn-chunky btn-primary" data-close>Ding!</button></div>`, { x: true, onClose: () => spin.destroy() });
  const spin = bindSpin(sh.el.querySelector('.sp3'), { hello: true });
}
function towerSheet(p, n, go) {
  if (towerRelevant(p)) { go('tower'); return; }
  sheet(`<div class="badge-detail trc-tower-detail"><span class="bd-art">${CUP}</span><h2>Hundred Tower</h2><p class="bd-where">Floor ${n}</p>
    <p>${esc(towerLockedLine(p))} A legendary Kaimon waits on every floor.</p>
    <button class="btn-chunky btn-primary" data-close>Got it</button></div>`, { x: true });
}

// ---- Item Bag: a satchel with a leather flap. Balls ride in one pocket, items in another.
// Each row keeps its data-bag key so items can be tapped to use them.
const HAS_ITEM_ART = new Set(ITEMS);
function bagArt(r, cls = 'bag-art') {
  if (r.kind === 'ball') return ballImg(r.key, cls);
  if (r.key === 'scroll') return hintArt(cls); // Teacher K's face, drawn around her face art
  if (r.art && HAS_ITEM_ART.has(r.art)) return itemImg(r.art, cls);
  return itemImg('bag', `${cls} bag-generic`);
}
// Balls and crystals in the Bag turn in 3D. A ball is its own button. A crystal's row
// already opens its sheet on a tap, so there it only turns when it is dragged. An empty
// spot is just the dim picture.
function bagPic(r) {
  const name = r.kind === 'ball' ? r.key : SPIN_ITEMS[r.key];
  return name ? spinHTML(name, { cls: 'bag-art', label: r.kind === 'ball' && r.count ? r.name : '' }) : bagArt(r);
}
function bagRowHTML(r) {
  const n = r.count === Infinity ? '∞' : '×' + r.count;
  return `<div class="bag-item${r.count ? '' : ' none'}" data-bag="${esc(r.key)}">
    <span class="bag-pic">${bagPic(r)}</span>
    <div class="bag-txt"><strong>${esc(r.name)}</strong><p>${esc(r.does)}</p><p class="bag-earn"><span>Get more</span> ${esc(r.earn)}</p></div>
    <span class="bag-n" aria-label="${r.count === Infinity ? 'Never runs out' : `You have ${r.count}`}">${n}</span>
  </div>`;
}
function bagHTML(p) {
  const rows = bagRows(p);
  const balls = rows.filter((r) => r.kind === 'ball'), items = rows.filter((r) => r.kind !== 'ball');
  const pocket = (title, list) => `<div class="bag-pocket"><h3 class="bag-pocket-title">${title}</h3><div class="bag-grid">${list.map(bagRowHTML).join('')}</div></div>`;
  return `<div class="bag">
    <div class="bag-flap" aria-hidden="true"><i class="bag-rivet"></i><span class="bag-emblem">${itemImg('bag', 'bag-emblem-img')}</span><i class="bag-rivet"></i></div>
    <div class="bag-body">
      ${bagEmpty(p) ? `<div class="bag-empty">${uiImg('kaizo-search', 'bag-kaizo')}<p><strong>Just Capture Balls for now.</strong> Win Gym battles and earn medals to fill your bag!</p></div>` : ''}
      ${pocket('Balls', balls)}
      ${items.length ? pocket('Items', items) : ''}
    </div>
  </div>`;
}
const BALL_KEYS = new Set(['capture', 'super', 'mega', 'legend']);
function bagSheet(p, { go, draw }) {
  const sh = sheet(`<h2>Item Bag</h2>${bagHTML(p)}`, { x: true, cls: 'trc-bag-sheet', onClose: () => spins.forEach((x) => x.destroy()) });
  // Only the first ball says hello, so a kid finds out that they turn.
  const spins = [...sh.el.querySelectorAll('.bag-item:not(.none) .sp3')].map((n, i) => (n.matches('button')
    ? bindSpin(n, { hello: i === 0 && 'bag' })
    : bindSpin(n, { surface: n.closest('.bag-pic'), tap: false })));
  sh.el.addEventListener('click', (e) => {
    const key = e.target.closest('[data-bag]')?.dataset.bag;
    if (!key || BALL_KEYS.has(key)) return; // balls are explained right in the Bag
    // Items open their own sheet (what it does, and Use), with Back to the Bag.
    sh.close();
    if (openItem(p, key, { go, back: () => bagSheet(p, { go, draw }), onUse: draw })) sfx.tap();
  });
}

// Won badges lean with a sideways drag or the arrow keys. A tap still opens the badge's sheet.
const live = new WeakSet();
function wireSpins(root) {
  root.querySelectorAll('.trc-badge.won .sp3').forEach((n, i) => {
    if (live.has(n)) return;
    live.add(n);
    bindSpin(n, { surface: n.closest('button'), tap: false, hello: i === 0 && 'case' });
  });
  root.querySelectorAll('.trc-keep .sp3').forEach((n) => { if (!live.has(n)) { live.add(n); bindSpin(n, { surface: n.closest('button'), tap: false }); } });
}

export function wireTrophyCase(root, p, { go, draw }) {
  // The trainer page draws itself again after a change, so wire the new badges each time.
  wireSpins(root);
  const again = new MutationObserver(() => { if (root.querySelector('.trc')) wireSpins(root); else again.disconnect(); });
  again.observe(root, { childList: true });
  on(root, 'click', '.trc [data-badge]', (e, el) => { sfx.tap(); badgeSheet(p, el.dataset.badge); });
  on(root, 'click', '.trc [data-medal]', (e, el) => { sfx.tap(); medalSheet(p, el.dataset.medal); });
  on(root, 'click', '.trc [data-towercup]', (e, el) => { sfx.tap(); towerSheet(p, +el.dataset.towercup, go); });
  on(root, 'click', '.trc [data-keepsake]', (e, el) => { sfx.tap(); keepSheet(p, el.dataset.keepsake); });
  on(root, 'click', '.trc [data-bagopen]', () => { sfx.tap(); bagSheet(p, { go, draw }); });
}
