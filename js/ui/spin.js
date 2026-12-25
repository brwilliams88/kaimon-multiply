// 3D spins: a ball, badge or crystal that a kid can turn with a finger. Kaimon core: no
// subject logic. The turning is a strip of 24 pictures (assets/spin/), so there is no
// WebGL and nothing to compute. At rest it IS the flat picture. No frame runs until
// someone touches it, and the loop stops by itself as soon as it is back at the front.
//
//   el.innerHTML = spinHTML('badge-7', { label: 'Gear Badge', cls: 'bd-pic' });
//   const spin = bindSpin(el.querySelector('.sp3'), { hello: true });
//   await spin.play({ turns: 1, ms: 900 }); spin.stop(); spin.destroy();
//
// Names: 'capture', 'super', 'mega', 'legend', 'split' (the balls), 'badge-<table>' ('badge-7',
// 'badge-d3'), 'crystal-evolve', 'crystal-mega', and on the Isle of X 'xybuddy', 'x-stone' and 'cave-key',
// and 'mossyshark', 'glitcher' and 'harbor-bell' (kaiSpin.js). A name with no strip yet gives back the
// flat picture, and bindSpin(null) is fine, so callers never need to check.
//
// ---------------------------------------------------------------------------------------
// HOW THE BIG MOMENTS SHOULD USE IT (play.js, coopCatch.js, battle.js, mega.js, tower.js)
//
// For all three:
//   * Leave out `label`: the scene is already described, so the spin stays decoration.
//   * Nobody drags in the middle of a moment, so bind with { touch: false }.
//   * bindSpin() early and call spin.load() right away. play() on a strip that is not
//     there within 0.4 seconds (LATE) does nothing, so a slow phone keeps today's
//     flat animation and the moment is never held up.
//   * Do not await play() to move the story along. Keep the timers that are there now.
//   * With reduced motion play() does nothing. No extra check is needed.
//   * Call spin.destroy() when the overlay or card goes away.
//   * The strip size picks itself from the size on screen. Balls and badges ship at 192,
//     the same as their flat art. The crystals also have 384.
//
// 1. The ball throw (.throw-ball, 44 to 90 px, 192 strip)
//      markup:  spinHTML(ball, { cls: 'ball-svg ball-img' }) in place of the <img>
//      setup:   const spin = bindSpin($('.throw-ball .sp3', zone), { touch: false }); spin.load();
//               const ballEl = $('.throw-ball .sp3-flat', zone);   // still an <img>, for the open ball
//      throw:   zone.classList.add('thrown');
//               spin.play({ turns: -1, ms: q ? 300 : 420 });       // same numbers as the nap after it
//               The ball flies left, so it rolls left. Set --spin to about -40deg so the
//               flat rotation and the 3D turn do not fight.
//      open:    spin.stop(); ballEl.src = ballSrc(ball, true);     // stop first: the strip has no open ball
//      Quick mode deals cards fast: destroy() in the same place the zone is thrown away.
//
// 2. Winning a gym badge (.cer-badge, 96 to 230 px, 192 strip, same sharpness as the art)
//      markup:  spinHTML(`badge-${opp.table}`, { cls: 'cer-badge-img' }) in place of badgeImg()
//      after the drop lands (the cer-badge animation is .6s, the sound is at 380 ms):
//               setTimeout(() => spin.play({ ms: 1500 }), 650);    // one rock, left and right
//      Let the kid play with it afterwards: bind without { touch: false } and give it a
//      label, then take aria-hidden off .cer-badge.
//      Clean up in the Continue handler, next to ov.remove().
//
// 3. The crystal moments (the Mega sheet and the Tower's "You found a Mega Crystal!")
//      markup:  spinHTML('crystal-mega', { cls: 'mc-img' }) or 'crystal-evolve'. The gold is
//               painted into both the strip and the flat picture, so no CSS tint anywhere.
//      find:    spin.play({ turns: 1, ms: 1200 }) once the card has popped in
//      use:     spin.play({ turns: 3, ms: 1500 }) with the 1500 ms wait while the Kaimon
//               glows, then stop() as the 'flash' class goes on.
// ---------------------------------------------------------------------------------------
import { ballImg, badgeImg, itemImg, iconImg, spinSizes, spinSrc } from '../core/assets.js';
import { kaimonSrc } from '../core/art.js';
import { byId } from '../data/creatures.js';

export const FRAMES = 24;
const QUARTER = FRAMES / 4;
const MAX_ROCK = 70; // degrees a badge leans at frame 6
const PEEK = 3;      // the three-quarter view, for reduced motion
const LATE = 400;    // ms: a turn that could not start by then is skipped

const BALLS = new Set(['capture', 'super', 'mega', 'legend', 'split']);
// 'lean': only the front of it is good, so it never turns further than REACH frames to a side.
export const REACH = { glitcher: 3 };
export const kindOf = (name) => (name.startsWith('badge-') ? 'rock' : REACH[name] ? 'lean' : 'turn');
// Their 3D pose is not quite the flat picture, so the two always melt into each other.
const SOFT = new Set(['mossyshark', 'glitcher', 'harbor-bell']);
// Each strip, nudged so frame 0 lies exactly on its flat picture: [x %, y %, scale].
const FIT = {
  capture: [-0.5, 0, 0.98], super: [-0.5, 0, 0.98], mega: [-0.5, 0, 0.98], legend: [-0.5, 0.5, 0.98], split: [-0.5, 0, 0.98],
  'badge-1': [-0.5, 1.5, 1.01], 'badge-2': [-0.5, 1, 0.99], 'badge-3': [-1, 1.5, 1], 'badge-4': [-0.5, 0.5, 1.01], 'badge-5': [0.5, -1.5, 0.95],
  'badge-6': [-0.5, 0.5, 1.04], 'badge-7': [0, -0.5, 1.02], 'badge-8': [0, 0.5, 0.99], 'badge-9': [-0.5, 0.5, 0.99], 'badge-10': [-0.5, -1, 0.99],
  'badge-d1': [-0.5, -1, 0.99], 'badge-d2': [-3.6, 0.5, 0.96], 'badge-d3': [-0.5, 1, 0.99], 'badge-d4': [0, -0.5, 0.99], 'badge-d5': [-0.5, 0.5, 0.98],
  'badge-d6': [-0.5, 1.5, 1], 'badge-d7': [-0.5, 0.5, 1.01], 'badge-d8': [-0.5, 2.6, 1.02], 'badge-d9': [-1, 0.5, 1.01], 'badge-d10': [-0.5, 1, 0.97],
  'crystal-evolve': [-0.5, 1, 1.1], 'crystal-mega': [-0.5, 1, 1.1],
  xybuddy: [0, 1, 1.15], 'x-stone': [0, 0, 1], 'cave-key': [0, 0, 1],
  mossyshark: [0, -4.2, 1.09], glitcher: [-1, 0, 1.11], 'harbor-bell': [0, 0.5, 1.1], // the two flat ones ARE frame 0
};

// ---------- rules (tested in tests/spin.test.mjs) ----------
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const smooth = (k) => k * k * (3 - 2 * k);
// Any position, even below 0 or past the end, as a frame number 0 to 23.
export const frameAt = (pos) => ((Math.round(pos) % FRAMES) + FRAMES) % FRAMES;
// Where a drag of dx pixels takes an object that started at `from` on a picture `size` wide.
// Balls and crystals: about two widths is a full turn. Badges lean with the finger, up to
// 70 degrees each way, and stop there.
export function dragTo(kind, from, dx, size, reach = 3) {
  if (kind === 'lean') return clamp(from + (dx / Math.max(50, size * 0.6)) * reach, -reach, reach);
  if (kind === 'turn') return from + (dx / Math.max(150, size * 2)) * FRAMES;
  const lean = Math.sin((from / FRAMES) * 2 * Math.PI) + dx / Math.max(50, size * 0.8);
  return (Math.asin(clamp(lean, -1, 1)) / (2 * Math.PI)) * FRAMES || 0;
}
// Where it comes to rest after letting go: always a front view. A quick flick (speed is
// frames per ms) carries a ball or crystal on, one extra turn at most.
export const restAt = (kind, pos, speed = 0) => (kind !== 'turn' ? 0 : Math.round((pos + clamp(speed * 220, -FRAMES, FRAMES)) / FRAMES) * FRAMES || 0);
// A swing to both sides and back to the front, like a bell: how far it is out at k (0 to 1).
// times: how often it goes back and forth, each time a little less.
export const swingAt = (k, reach, times = 1) => reach * Math.sin(k * times * 2 * Math.PI) * (1 - k * (1 - 1 / times)) || 0;
// The strip to load for a picture `css` pixels wide: the small one until it would look soft.
export function pickSize(sizes, css, dpr = 1) {
  if (!sizes.length) return 0;
  const list = [...sizes].sort((a, b) => a - b), need = css * dpr;
  return list.find((n) => n * 1.25 >= need) || list[list.length - 1];
}

// ---------- markup ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// The flat picture.
function flat(name, cls = '') {
  if (BALLS.has(name)) return ballImg(name, cls);
  if (name.startsWith('badge-')) return badgeImg(name.slice(6), cls);
  if (name === 'x-stone' || name === 'cave-key') return itemImg(name, cls);
  if (name === 'harbor-bell') return iconImg('bell', 128, cls);
  if (name === 'xybuddy' || name === 'mossyshark' || name === 'glitcher') return `<img class="${cls} ld" src="${kaimonSrc(byId(name))}" alt="" draggable="false" decoding="async">`;
  return itemImg(name === 'crystal-mega' ? 'mega-crystal' : 'evolution-crystal', cls);
}
export const canSpin = (name) => spinSizes(name).length > 0;

// size: width in px (leave it out when a class sizes the picture). cls: the class the flat
// picture had. label: what it is, which makes it a real button. Without a label it is
// decoration, for a picture inside a button or a moment that is described some other way.
export function spinHTML(name, { size = 0, label = '', cls = '' } = {}) {
  const box = size ? ` style="width:${+size}px;height:${+size}px"` : '';
  if (!canSpin(name)) return flat(name, cls).replace('alt=""', `alt="${esc(label)}"${box}`);
  const [x, y, k] = FIT[name] || [0, 0, 1];
  const inside = `${flat(name, 'sp3-flat')}<span class="sp3-win" style="--sx:${x}%;--sy:${y}%;--sk:${k}"></span>`;
  const attrs = `class="sp3 ${cls}${SOFT.has(name) ? ' soft' : ''}" data-spin="${esc(name)}"${box}`;
  return label ? `<button type="button" ${attrs} aria-label="${esc(label)}. Tap to spin.">${inside}</button>` : `<span ${attrs} aria-hidden="true">${inside}</span>`;
}

// ---------- the live part ----------
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const NOOP = { el: null, load: async () => false, play: async () => false, stop() {}, destroy() {}, running: false, frame: 0 };
let mover = null;         // the one object that is moving by itself
const greeted = new Set(); // hello keys used since the app opened

// surface: the element that takes the finger and the arrow keys (the picture itself, or
//   the button it sits in). tap: a tap plays one turn (off when a tap already does
//   something else). touch: false means only play() moves it.
// hello: one gentle turn the first time it is on screen. Give a text key to say hello only
//   once until the app is opened again, however often the screen is drawn.
export function bindSpin(el, { surface = el, tap = true, touch = true, hello = false } = {}) {
  const name = el?.dataset?.spin;
  if (!name || !canSpin(name)) return NOOP;
  const kind = kindOf(name), reach = REACH[name] || QUARTER, win = el.querySelector('.sp3-win');
  let pos = 0, shown = 0, raf = 0, dead = false, film = null, loading = null, press = null, dragged = false;
  let job = 0;       // goes up with every new thing to do, so an older one that was waiting gives up
  let done = null;   // finishes the promise of the play() that is running
  let timer = 0, helloT = 0;

  // ---------- the strip ----------
  // Fetched once. Resolves true when it can be shown. Anything wrong leaves the flat picture.
  function load() {
    if (loading) return loading;
    const size = pickSize(spinSizes(name), el.clientWidth || 96, devicePixelRatio || 1);
    loading = new Promise((ok) => {
      const im = new Image();
      im.className = 'sp3-film ld'; im.alt = ''; im.draggable = false; im.decoding = 'sync';
      im.onload = () => ok(im.naturalWidth === size * FRAMES ? im : null); // offline, the service worker sends a 1 px blank
      im.onerror = () => ok(null);
      im.src = spinSrc(name, size);
    }).then((im) => { if (im) film = im; else loading = null; return !!im; });
    return loading;
  }
  // Decoded and in place, so the swap from the flat picture never blinks.
  async function ready() {
    if (!await load() || dead) return false;
    if (!film.parentNode) { try { await film.decode(); } catch { return false; } if (dead) return false; if (!film.parentNode) win.append(film); }
    return true;
  }

  const paint = () => {
    const f = frameAt(pos);
    if (!el.classList.contains('live')) el.classList.add('live');
    else if (f === shown) return;
    shown = f;
    film.style.transform = `translateX(${(-f / FRAMES) * 100}%)`;
  };
  const halt = () => {
    cancelAnimationFrame(raf); raf = 0; clearTimeout(timer);
    if (mover === api) mover = null;
    const d = done; done = null; d?.(false);
  };
  const rest = () => { pos = 0; el.classList.remove('live'); };

  // Moves from here to `to` in ms, then comes to rest at the front.
  function glide(to, ms, ease) {
    halt();
    if (mover) mover.stop(); // one at a time
    mover = api;
    const from = pos;
    let t0 = 0;
    const step = (now) => {
      raf = 0;
      if (!el.isConnected) { destroy(); return; }
      t0 = t0 || now;
      const k = Math.min(1, (now - t0) / ms);
      pos = from + (to - from) * ease(k);
      paint();
      if (k < 1) { raf = requestAnimationFrame(step); return; }
      const d = done; done = null; mover = null;
      rest();
      d?.(true);
    };
    raf = requestAnimationFrame(step);
  }
  function home(speed = 0) {
    if (calm()) { rest(); return; }
    if (kind !== 'turn') pos = dragTo(kind, pos, 0, 1, reach); // the shortest way back
    const to = restAt(kind, pos, speed);
    glide(to, 240 + Math.abs(to - pos) * 28, (k) => 1 - (1 - k) ** 3);
  }

  // One full turn, or one rock to each side and back. Negative turns go the other way.
  // Resolves true at the end, false if it was stopped, came too late or motion is reduced.
  // swing: instead of turning, rock this many frames to each side and back (swings: how often).
  async function play({ turns = 1, swing = kind === 'lean' ? reach : 0, swings = 1, ms = kind === 'rock' ? 1500 : 1200, late = LATE } = {}) {
    if (dead || calm()) return false;
    const my = ++job, asked = performance.now();
    if (!await ready() || my !== job || press?.drag || performance.now() - asked > late) return false;
    if (swing) {
      const far = Math.min(swing, reach);
      pos = 0;
      glide(1, ms, (k) => swingAt(k, far, swings)); // a swing ends where it began, at the front
      return new Promise((r) => { done = r; });
    }
    // Already turning: carry on from here to the front, and then the turns.
    const to = (Math.round(pos / FRAMES) + turns) * FRAMES;
    glide(to, ms, smooth);
    return new Promise((r) => { done = r; });
  }
  // Back to the flat picture right now.
  function stop() { job++; press = null; halt(); rest(); }
  // Reduced motion: a tap shows the three-quarter view for a moment, with nothing in between.
  async function peek() {
    const my = ++job;
    if (!await ready() || my !== job) return;
    halt(); pos = PEEK; paint();
    timer = setTimeout(rest, 900);
  }
  const tapped = () => (calm() ? peek() : play({ late: 1500 }));

  // ---------- finger and mouse ----------
  // touch-action: pan-y (CSS) lets the page scroll up and down; the browser then sends
  // pointercancel. Sideways drags stay here.
  const down = (e) => {
    if (e.isPrimary === false || e.button > 0) return;
    dragged = false;
    load();
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, from: pos, drag: false, live: false, lx: e.clientX, lt: e.timeStamp, v: 0 };
  };
  const move = (e) => {
    const p = press;
    if (!p || e.pointerId !== p.id) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (!p.drag) {
      if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(dy)) return;
      p.drag = dragged = true; job++;
      halt();
      p.x = e.clientX; p.from = pos; // start from here, so it does not jump
      try { surface.setPointerCapture(e.pointerId); } catch { /* the finger already left */ }
      ready().then((ok) => {
        if (!ok || press !== p) return;
        p.live = true;
        if (mover) mover.stop();
        pos = p.to ?? p.from; paint();
      });
    }
    const dt = e.timeStamp - p.lt;
    if (dt > 0) { p.v = p.v * 0.6 + ((e.clientX - p.lx) / dt) * 0.4; p.lx = e.clientX; p.lt = e.timeStamp; }
    p.to = dragTo(kind, p.from, e.clientX - p.x, el.clientWidth, reach);
    if (p.live) { pos = p.to; paint(); }
  };
  const up = (e) => {
    const p = press;
    if (!p || e.pointerId !== p.id) return;
    press = null;
    if (!p.live) { if (p.drag && el.classList.contains('live')) home(); return; }
    const held = e.timeStamp - p.lt > 80; // it stopped before letting go, so no coasting
    home(held ? 0 : (p.v / Math.max(150, el.clientWidth * 2)) * FRAMES);
  };
  // The click that ends a drag must not also be a tap.
  const guard = (e) => { if (dragged && e.detail) { dragged = false; e.preventDefault(); e.stopImmediatePropagation(); } };
  const click = () => { tapped(); };
  // Arrow keys turn it frame by frame. It goes back to the front after a short wait.
  const key = async (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!d || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const my = ++job;
    if (!await ready() || my !== job) return;
    halt();
    if (mover) mover.stop();
    pos = kind !== 'turn' ? clamp((Math.abs(pos) > reach ? 0 : pos) + d, -reach, reach) : pos + d;
    paint();
    timer = setTimeout(home, 1100);
  };
  const EV = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up, keydown: key };
  if (touch) {
    for (const [k, fn] of Object.entries(EV)) surface.addEventListener(k, fn);
    surface.addEventListener('click', guard, true);
    if (tap) surface.addEventListener('click', click);
    surface.style.touchAction = 'pan-y';
  }

  // ---------- near the screen, then on it ----------
  // Watchers, not timers: they cost nothing while the page is still.
  const near = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { near.disconnect(); load(); } }, { rootMargin: '160px' });
  near.observe(el);
  let seen = null;
  if (hello && !calm() && !greeted.has(hello)) {
    seen = new IntersectionObserver((es) => {
      if (!es.some((x) => x.isIntersecting)) return;
      seen.disconnect();
      if (typeof hello === 'string') greeted.add(hello);
      helloT = setTimeout(() => { if (!press && !raf && !mover && el.isConnected) play(); }, 420);
    }, { threshold: 0.9 });
    seen.observe(el);
  }

  function destroy() {
    if (dead) return;
    dead = true; job++; press = null;
    clearTimeout(helloT);
    halt(); rest();
    near.disconnect(); seen?.disconnect();
    for (const [k, fn] of Object.entries(EV)) surface.removeEventListener(k, fn);
    surface.removeEventListener('click', guard, true);
    surface.removeEventListener('click', click);
  }
  const api = { el, load, play, stop, destroy, get running() { return !!raf; }, get frame() { return el.classList.contains('live') ? shown : 0; } };
  return api;
}
