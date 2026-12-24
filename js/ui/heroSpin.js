// The 3D turns inside a big moment: a ball in the air, a badge just won, a crystal just
// found. Thin helpers over spin.js. Nothing here waits, asks for a tap or saves. If the
// strip of pictures is not there in time, or motion is reduced, the flat picture stays.
import { spinSizes, spinSrc } from '../core/assets.js';
import { bindSpin, canSpin, pickSize, spinHTML } from './spin.js';
import { reducedMotion } from './dom.js';

// Fetches a strip that is very likely to be needed in the next second or two. css: how
// wide the picture will be. Keeps the last two, so a phone can drop the rest.
const warm = new Map();
export function warmSpin(name, css = 90) {
  if (!canSpin(name) || warm.has(name) || reducedMotion()) return;
  const im = new Image();
  im.decoding = 'async';
  im.fetchPriority = 'low'; // behind everything the next card needs
  im.onerror = () => { if (warm.get(name) === im) warm.delete(name); };
  im.src = spinSrc(name, pickSize(spinSizes(name), css, devicePixelRatio || 1));
  warm.set(name, im);
  if (warm.size > 2) warm.delete(warm.keys().next().value);
}

// Has that strip arrived? For a picture that is made at the very moment it moves.
export const isWarm = (name) => !!warm.get(name)?.complete && warm.get(name).naturalWidth > 1;

// The markup. cls: the class the flat picture had. ball: it opens in the middle of the
// moment, so the swap back to the flat picture is instant.
export const heroHTML = (name, cls = '', ball = false) => spinHTML(name, { cls: `${cls} hs${ball ? ' hs-ball' : ''}` });

const NONE = { ready: false, turn: async () => false, end() {} };
// Takes hold of one picture before its moment starts. `ready` says if the strip is in
// place right now. Always call end(): it stops, and lets go of everything.
export function holdSpin(el) {
  if (!el?.classList.contains('sp3') || reducedMotion()) return NONE;
  const spin = bindSpin(el, { touch: false });
  spin.play(); spin.stop(); // loads the strip and puts it in place, without moving
  return { get ready() { return !!el.querySelector('.sp3-film'); }, turn: spin.play, end: spin.destroy };
}

// Decoration that nothing waits for: turns once, `wait` ms from now, then lets go by
// itself. opts go to play(). Call end() if the picture goes away sooner.
export function turnOnce(el, { wait = 500, ...opts } = {}) {
  const spin = holdSpin(el);
  if (spin === NONE) return NONE;
  const t = setTimeout(() => spin.turn(opts).then(spin.end), wait);
  return { ...NONE, end() { clearTimeout(t); spin.end(); } };
}

// The same, for a picture further down a page: it loads and turns once it is on screen.
// Not seen within 20 seconds, it stays flat.
export function turnWhenSeen(el, opts = {}) {
  if (!el?.classList.contains('sp3') || reducedMotion()) return;
  const eye = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { stop(); turnOnce(el, opts); } }, { threshold: 0.9 });
  const t = setTimeout(() => eye.disconnect(), 20000);
  const stop = () => { clearTimeout(t); eye.disconnect(); };
  eye.observe(el);
}
