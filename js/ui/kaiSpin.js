// Mossyshark, Glitcher and the Harbor Bell in 3D (spin.js): on the catch, on the front of
// their Kaidex card, and on the shelf. Decoration only: nothing waits for it or saves. The
// flat picture stays with Reduce Motion, and when a strip is missing or late.
import { creatureArt } from '../core/art.js';
import { spinHTML, bindSpin, canSpin } from './spin.js';
import { turnOnce } from './heroSpin.js';
import { tear } from './glitch.js';
import { reducedMotion } from './dom.js';

const IN_3D = new Set(['mossyshark', 'glitcher']);
// Only the normal colors were made in 3D, so a shiny one keeps its own flat picture.
export const spins3d = (s, { shiny = false, mega = false } = {}) => !!s && IN_3D.has(s.id) && !shiny && !mega && canSpin(s.id);
// The Kaimon's picture as usual, with its 3D strip on top when it has one.
export const spinArt = (s, look = {}) => (spins3d(s, look) ? creatureArt(s, look).replace(/<img [^>]*>/, spinHTML(s.id, { cls: 'ks' })) : creatureArt(s, look));

// The catch: Mossyshark turns round once. Glitcher rocks, with a tear at each end of it.
export function catchTurn(box, s) {
  const el = box?.querySelector('.sp3.ks');
  if (!el || reducedMotion()) return;
  if (s.id !== 'glitcher') { turnOnce(el, { wait: 800, ms: 1700 }); return; }
  turnOnce(el, { wait: 800, ms: 1900 });
  for (const ms of [760, 2560]) setTimeout(() => { if (el.isConnected) tear(box); }, ms);
}

// The front of a holo card: a sideways drag turns the Kaimon while the card tilts. A tap
// still flips the card. Call it again after the card's picture changed (holo.js onArt).
export function turnOnCard(holo, s, look = {}) {
  const mon = holo?.querySelector('.holo-mon'), front = holo?.querySelector('.holo-front');
  if (!mon || !front || !spins3d(s, look) || reducedMotion()) return { destroy() {} };
  mon.innerHTML = spinArt(s, look);
  return bindSpin(mon.querySelector('.sp3'), { surface: front, tap: false });
}
