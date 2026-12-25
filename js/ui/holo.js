// The holo card: a collectible card that tilts toward a finger or mouse, with a band of
// light, rainbow foil for special Kaimon, a picture that stands out of the card, and a
// back you can flip to. Kaimon core: no subject logic, so any screen can reuse it.
//
//   el.innerHTML = holoCardHTML(species, { mode, shiny, mega, back, ... });
//   const card = bindHolo(el.querySelector('.holo'));
//   card.flip(); card.setLook({ shiny: true }); card.hint(); card.destroy();
//
// Only transform and opacity change while it moves. One requestAnimationFrame loop runs
// while the card is moving and stops by itself when it settles, so an idle card costs nothing.
import { TYPES } from '../data/creatures.js';
import { creatureArt } from '../core/art.js';
import { typeIcon, habitatSrc, cssUrl } from '../core/assets.js';

// Names of the kids who drew a Kaimon stay off the cards until this is true.
export const CREDITS_ON = true;

export const sketchKey = (s) => s.sketch || null;
export const sketchSrc = (key) => `assets/sketches/${key}.webp`;
// What the drawing became: the Kaimon itself, or its Mega form when that is what the kid
// drew. Use these wherever a name or a picture goes beside a drawing.
export const drawnName = (s) => (s.sketchMega && s.mega ? s.mega.name : s.name);
export const drawnArt = (s, opt = {}) => creatureArt(s, { ...opt, mega: !!s.sketchMega });
export function creditLine(s, on = CREDITS_ON) {
  const by = s.drawnBy;
  return on && by ? `Drawn by ${by}` : 'A kid drew this one';
}

// The "drawn by a kid" mark: a pencil in front of a star. It goes on the sleeve and the card.
export const kidMark = (cls = '') => `<svg class="kid-mark ${cls}" viewBox="0 0 48 48" aria-hidden="true"><path d="M20 2 L25.4 13.6 L38 15 L28.6 23.6 L31.2 36 L20 29.7 L8.8 36 L11.4 23.6 L2 15 L14.6 13.6 Z" fill="#FFD23F" stroke="#14213D" stroke-width="3" stroke-linejoin="round"/><g transform="translate(46 13) rotate(135)" stroke="#14213D" stroke-width="2.8" stroke-linejoin="round"><path d="M0 -6.5 H27 L38 0 L27 6.5 H0 Q-3 6.5 -3 3.5 V-3.5 Q-3 -6.5 0 -6.5 Z" fill="#fff"/><path d="M0 -6.5 H27 V6.5 H0 Q-3 6.5 -3 3.5 V-3.5 Q-3 -6.5 0 -6.5 Z" fill="#FF6B4A"/><path d="M5 -6.5 V6.5" fill="none"/><path d="M33.5 -2.7 L38 0 L33.5 2.7 Z" fill="#14213D"/></g></svg>`;
// Said once, when a trainer gets one for the first time.
export const kidLine = (s) => (s.sketch && s.drawnBy && CREDITS_ON ? `A kid named ${s.drawnBy} drew ${s.sketchMega ? `its Mega form, ${drawnName(s)}` : 'this Kaimon'}! Flip its Kaidex card to see the drawing.` : '');

export const typesOf = (s) => (s.types?.length ? s.types : [s.type]);
export const typeChips = (s) => typesOf(s).map((k) => `<span class="type-tag" style="--rc:${TYPES[k].color}">${typeIcon(k)}${TYPES[k].name}</span>`).join('');

// Which foil a card gets: 'rainbow' for the special ones, 'light' for everyone else.
export function foilFor(s, { shiny = false, mega = false, mode = 'full' } = {}) {
  if (mode !== 'full') return 'light';
  return shiny || mega || s.rarity === 'legendary' || s.rarity === 'mythic' ? 'rainbow' : 'light';
}

export const MAX_TILT = 12; // degrees
const clamp = (n) => Math.max(-1, Math.min(1, n));
// Where a point sits on the card: -1 to 1 each way, 0 in the middle.
export const pointOn = (r, x, y) => ({ x: clamp(((x - r.left) / r.width) * 2 - 1), y: clamp(((y - r.top) / r.height) * 2 - 1) });
// The card turns to face the point, so the side under the finger dips away.
export const tiltFor = ({ x, y }) => ({ rx: -y * MAX_TILT || 0, ry: x * MAX_TILT || 0 });

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const STAR = 'M12 1 L14.6 9.4 L23 12 L14.6 14.6 L12 23 L9.4 14.6 L1 12 L9.4 9.4 Z';
// [left %, top %, size %] around the edge of the picture, never over a face.
const SPOTS = [[[9, 22, 8], [85, 33, 5.5], [14, 63, 5]], [[84, 19, 7], [7, 43, 4.5], [87, 60, 7]]];
const stars = (spots) => spots.map(([l, t, w]) => `<svg viewBox="0 0 24 24" style="left:${l}%;top:${t}%;width:${w}%"><path d="${STAR}"/></svg>`).join('');

const artHTML = (s, { mode, shiny, mega }) => {
  const art = creatureArt(s, { mode, shiny: shiny && !mega, mega });
  return `<div class="holo-shadow holo-pic" aria-hidden="true">${art}</div><div class="holo-mon holo-pic">${art}</div>`;
};

// A card. Everything but the species is optional:
//   mode 'full' | 'seen'; shiny, mega: which picture; name, num: text on the front
//   scene: a picture URL (its home scene by default); foot: HTML for the bottom of the front
//   back: HTML for the back (no back means the card does not flip)
//   nameTag: 'h2' when the name is the title of the screen or sheet
export function holoCardHTML(s, { mode = 'full', shiny = false, mega = false, name = mega ? s.mega?.name || s.name : s.name, num = '', scene = habitatSrc(s), foot = typeChips(s), back = '', nameTag = 'p' } = {}) {
  const t = TYPES[typesOf(s)[0]];
  return `<div class="holo holo-${mode}${scene ? '' : ' holo-sky'}" data-foil="${foilFor(s, { shiny, mega, mode })}" style='--rc:${t.color};--rl:${t.light}${scene ? `;--scene:${cssUrl(scene)}` : ''}'>
    <div class="holo-tilt"><div class="holo-flip">
      <div class="holo-face holo-front">
        <div class="holo-clip">
          <div class="holo-window"><div class="holo-scene"></div></div>
          <div class="holo-foil"></div>
        </div>
        <div class="holo-top"><${nameTag} class="holo-name${name.length > 10 ? ' long' : ''}">${esc(name)}</${nameTag}>${num ? `<span class="holo-num">${esc(num)}</span>` : ''}</div>
        <div class="holo-arts">${artHTML(s, { mode, shiny, mega })}</div>
        <div class="holo-stars" aria-hidden="true"><div>${stars(SPOTS[0])}</div><div>${stars(SPOTS[1])}</div></div>
        <div class="holo-foot">${foot}</div>
        ${s.sketch && mode === 'full' ? kidMark('holo-kid') : ''}
        <div class="holo-clip holo-over" aria-hidden="true"><div class="holo-glare"></div></div>
      </div>
      ${back ? `<div class="holo-face holo-back" aria-hidden="true" inert>${back}<div class="holo-clip holo-over" aria-hidden="true"><div class="holo-glare"></div></div></div>` : ''}
    </div></div>
  </div>`;
}

// Wires one card. onFlip(isBack) runs on every flip, onArt(look) after setLook put a new picture in. tapFlips: a quick tap turns it over.
export function bindHolo(root, { species = null, mode = 'full', tapFlips = true, onFlip, onArt } = {}) {
  const q = (sel) => root.querySelector(sel);
  const tilt = q('.holo-tilt'), flipEl = q('.holo-flip'), front = q('.holo-front'), back = q('.holo-back');
  const scene = q('.holo-scene'), foil = q('.holo-foil'), glares = [...root.querySelectorAll('.holo-glare')];
  const starSets = [...root.querySelectorAll('.holo-stars > div')];
  let mon = q('.holo-mon'), shadow = q('.holo-shadow');
  const cur = { x: 0, y: 0, a: 0 }, to = { x: 0, y: 0, a: 0 }; // a: how lit the card is, 0 to 1
  let raf = 0, last = 0, unit = 1, flipped = false, dead = false;

  const paint = () => {
    const { x, y, a } = cur;
    const { rx, ry } = tiltFor(cur);
    const mv = (el, dx, dy) => { el.style.transform = `translate3d(${(dx * unit).toFixed(2)}px,${(dy * unit).toFixed(2)}px,0)`; };
    tilt.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
    mv(scene, -x * 7, -y * 6);
    mv(shadow, -x * 9, -y * 6);
    mv(mon, x * 7, y * 6);
    mv(starSets[0], x * 12, y * 10);
    mv(starSets[1], x * 17, y * 14);
    starSets[0].style.opacity = (0.75 + x * 0.25 * a).toFixed(3);
    starSets[1].style.opacity = (0.75 - x * 0.25 * a).toFixed(3);
    // The foil and the light are bigger than the card, so percentages slide them across it.
    foil.style.transform = `translate3d(${(x * 18).toFixed(2)}%,${(y * 14).toFixed(2)}%,0)`;
    foil.style.opacity = (0.6 + a * 0.4).toFixed(3);
    for (const g of glares) {
      g.style.transform = `translate3d(${((x * 0.75 + y * 0.35) * 34).toFixed(2)}%,0,0)`;
      g.style.opacity = (0.4 + a * 0.6).toFixed(3);
    }
  };
  // At rest the inline styles go away, and the CSS shows the same resting look.
  const rest = () => {
    root.classList.remove('live');
    for (const el of [tilt, scene, shadow, mon, foil, ...starSets, ...glares]) { el.style.transform = ''; el.style.opacity = ''; }
  };
  const frame = (now) => {
    raf = 0;
    if (dead || !root.isConnected) { destroy(); return; }
    const k = 1 - Math.exp(-Math.min(50, now - last || 16) / (to.a ? 70 : 130)); // same speed on any screen
    last = now;
    let far = 0;
    for (const key of ['x', 'y', 'a']) { const d = to[key] - cur[key]; cur[key] += d * k; far = Math.max(far, Math.abs(d)); }
    if (far < 0.003) {
      Object.assign(cur, to);
      if (!to.a) { rest(); return; }
      paint();
      return; // holding still: nothing to draw until the next move
    }
    paint();
    raf = requestAnimationFrame(frame);
  };
  const aim = (x, y, a) => {
    if (dead || calm()) return;
    to.x = x; to.y = y; to.a = a;
    if (raf) return;
    if (!root.classList.contains('live')) { unit = root.clientWidth / 300; root.classList.add('live'); }
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };
  const release = () => aim(0, 0, 0);

  // ---------- finger and mouse ----------
  // touch-action: pan-y (CSS) lets the page scroll up and down; the browser then sends
  // pointercancel and the card settles. Sideways drags stay with the card.
  let press = null, box = null;
  const point = (e) => { const p = pointOn(box || (box = root.getBoundingClientRect()), e.clientX, e.clientY); aim(p.x, p.y, 1); };
  const over = (e) => { if (e.pointerType === 'mouse') { box = null; point(e); } };
  const down = (e) => {
    if (e.isPrimary === false || e.button > 0) return;
    clearTimeout(hintT);
    box = null;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, moved: false };
    point(e);
  };
  const move = (e) => {
    if (press && e.pointerId === press.id) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) press.moved = true;
    } else if (e.pointerType !== 'mouse') return;
    else box = null; // hovering: the sheet may have scrolled under the mouse
    clearTimeout(hintT);
    point(e);
  };
  const up = (e) => {
    const p = press;
    if (!p || e.pointerId !== p.id) return;
    press = null;
    if (e.type === 'pointerup' && tapFlips && back && !p.moved && e.timeStamp - p.t < 350) flip();
    if (e.pointerType !== 'mouse' || e.type === 'pointercancel') release();
  };
  const leave = (e) => { if (e.pointerType === 'mouse') { press = null; release(); } };
  const EV = { pointerenter: over, pointerdown: down, pointermove: move, pointerup: up, pointercancel: up, pointerleave: leave };
  for (const [k, fn] of Object.entries(EV)) root.addEventListener(k, fn);

  // ---------- flip ----------
  function flip(on = !flipped) {
    if (!back || on === flipped) return flipped;
    flipped = on;
    flipEl.classList.toggle('flipped', on);
    front.inert = on; back.inert = !on;
    front.setAttribute('aria-hidden', on); back.setAttribute('aria-hidden', !on);
    onFlip?.(on);
    return on;
  }

  // ---------- looks (normal, shiny, Mega) ----------
  let lookN = 0;
  function setLook({ shiny = false, mega = false } = {}) {
    if (!species) return;
    const n = ++lookN;
    const tmp = document.createElement('div');
    tmp.innerHTML = artHTML(species, { mode, shiny, mega });
    const pics = [...tmp.querySelectorAll('img')];
    pics.forEach((im) => im.classList.add('ld'));
    const put = () => {
      if (dead || n !== lookN) return; // a newer pick won
      q('.holo-arts').replaceChildren(...tmp.childNodes);
      mon = q('.holo-mon'); shadow = q('.holo-shadow');
      root.dataset.foil = foilFor(species, { shiny, mega, mode });
      const nm = q('.holo-name');
      nm.textContent = mega ? species.mega?.name || species.name : species.name;
      nm.classList.toggle('long', nm.textContent.length > 10);
      onArt?.({ shiny, mega });
      if (raf || cur.a) paint();
    };
    // Swap once the new picture is ready, so the card never blinks empty.
    const im = pics[0];
    if (im?.decode) im.decode().then(put, put); else put();
  }

  // ---------- phone motion (only ever started from a tap) ----------
  let base = null, moving = false;
  const orient = (e) => {
    if (e.beta == null || press) return;
    if (!root.isConnected) { destroy(); return; }
    const turn = (screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI / 180;
    const b = e.beta, g = e.gamma;
    base = base || { b, g };
    // The way the phone is held becomes the middle, and the middle slowly follows.
    base.b += (b - base.b) * 0.01; base.g += (g - base.g) * 0.01;
    const db = b - base.b, dg = g - base.g;
    if (Math.abs(db) > 90 || Math.abs(dg) > 90) { base = { b, g }; return; } // the angles wrapped around
    const x = clamp((dg * Math.cos(turn) + db * Math.sin(turn)) / 22), y = clamp((db * Math.cos(turn) - dg * Math.sin(turn)) / 22);
    if (Math.abs(x - to.x) + Math.abs(y - to.y) > 0.015 || !to.a) aim(x, y, Math.max(0.35, Math.min(1, Math.hypot(x, y) * 1.4)));
  };
  // Returns true when phone tilt is on. Call it from a tap: iPhones ask for permission.
  async function motion(on = !moving) {
    if (on === moving) return moving;
    if (on) {
      try {
        const D = window.DeviceOrientationEvent;
        if (!D || (D.requestPermission && await D.requestPermission() !== 'granted')) return false;
      } catch { return false; }
      if (dead) return false;
      base = null;
      addEventListener('deviceorientation', orient);
    } else { removeEventListener('deviceorientation', orient); release(); }
    moving = on;
    return on;
  }

  // One small sway, to show the card can move.
  let hintT = 0;
  const hint = (ms = 420) => {
    if (calm()) return;
    hintT = setTimeout(() => { if (press || to.a) return; aim(0.75, -0.35, 1); hintT = setTimeout(release, 380); }, ms);
  };

  function destroy() {
    if (dead) return;
    dead = true;
    clearTimeout(hintT);
    cancelAnimationFrame(raf);
    removeEventListener('deviceorientation', orient);
    for (const [k, fn] of Object.entries(EV)) root.removeEventListener(k, fn);
  }
  return { el: root, flip, setLook, motion, hint, destroy, get flipped() { return flipped; }, get running() { return !!raf; } };
}

// Phone tilt only makes sense on a touch device that has a motion sensor.
export const canMotion = () => 'DeviceOrientationEvent' in window && matchMedia('(pointer: coarse)').matches && !calm();
