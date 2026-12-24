// Glitcher's effects: a tear, a glitch-in, breaking up into squares, and the flicker at the
// edge of a screen. All short, all decoration (nothing here holds up an answer), and never
// a flash: parts slide and split into colors, at most twice in a second, and the brightness
// of the screen stays the same. With Reduce Motion there is only a soft fade.
import { active, save } from '../core/store.js';
import { seen } from '../core/actions.js';
import { fxSrc } from '../core/assets.js';
import { today } from '../core/store.js';
import { canFlicker, GLITCHER } from '../core/glitcher.js';
import { esc, reducedMotion } from './dom.js';
import { sfx } from '../core/sound.js';

const TEAR_MS = 460;

// Tear a picture or a card for a moment. A Kaimon's picture splits into three strips with a
// cyan and a pink edge; anything else (the card) only shivers, so its words stay whole.
export function tear(node) {
  if (!node || reducedMotion()) return;
  node.classList.remove('gl-tear');
  void node.offsetWidth;
  node.classList.add('gl-tear');
  const art = node.querySelector('.kart img');
  const strips = art ? strips3(art) : null;
  if (strips) art.closest('.kart').appendChild(strips);
  setTimeout(() => { node.classList.remove('gl-tear'); strips?.remove(); }, TEAR_MS);
}
function strips3(img) {
  const box = document.createElement('span');
  box.className = 'gl-strips';
  box.setAttribute('aria-hidden', 'true');
  box.innerHTML = [0, 1, 2].map((i) => `<img src="${esc(img.getAttribute('src'))}" alt="" class="gl-s${i}" draggable="false">`).join('');
  return box;
}

// Little squares that fly off, for breaking up and for coming in.
function squares(n = 16) {
  const box = document.createElement('span');
  box.className = 'gl-bits';
  box.setAttribute('aria-hidden', 'true');
  box.innerHTML = Array.from({ length: n }, (_, i) => `<i style="--x:${18 + ((i * 37) % 64)}%;--y:${12 + ((i * 53) % 74)}%;--dx:${30 + ((i * 29) % 90)}px;--dy:${((i * 41) % 90) - 55}px;--s:${7 + ((i * 5) % 9)}px;--d:${(i * 23) % 260}ms;--c:${['#5B2BC9', '#35E6FF', '#FF3FD0', '#2B1470'][i % 4]}"></i>`).join('');
  return box;
}
// Leave: he comes apart from one side to the other.
export function breakUp(node) {
  if (!node) return;
  node.classList.add('gl-leave');
  if (!reducedMotion()) { const b = squares(20); node.appendChild(b); setTimeout(() => b.remove(), 1200); }
}

// On a practice card: the wild Kaimon that was going to be there, then a tear, then him.
// The question above it never moves and is never covered.
export function glitchIn(front, before, name) {
  const art = front.querySelector('.wild-art'), chip = front.querySelector('.wild-chip');
  if (!art) return;
  const words = chip?.innerHTML;
  const cover = document.createElement('span');
  cover.className = 'gl-before';
  cover.setAttribute('aria-hidden', 'true');
  cover.innerHTML = before;
  art.appendChild(cover);
  front.classList.add('gl-wait');
  if (chip) chip.innerHTML = `Wild <strong>${esc(name)}</strong>`;
  setTimeout(() => {
    if (!cover.isConnected) return front.classList.remove('gl-wait');
    cover.classList.add('out');
    front.classList.remove('gl-wait');
    if (chip && chip.isConnected) chip.innerHTML = words;
    sfx.special();
    tear(art);
    if (!reducedMotion()) { const b = squares(14); art.appendChild(b); setTimeout(() => b.remove(), 1200); }
    setTimeout(() => cover.remove(), 260);
  }, 900);
}

// ---------- the flicker ----------
// A torn shape at the edge of an ordinary screen for a split second, at most once a day and
// only until he is met. Never in practice or a battle, and never over something open.
const SCREENS = new Set(['home', 'kaidex', 'trainer']);
const ODDS = 1 / 6, DAY_KEY = 'kaimon.glitch.day';
const COVERS = '.sheet-wrap, .overlay, .sup-scene, .story, .w2, .tt-intro, dialog[open]';
let timer = 0;
export function maybeFlicker(screen, r = Math.random) {
  clearTimeout(timer);
  const p = active();
  if (!SCREENS.has(screen) || !canFlicker(p)) return;
  const day = `${p.id}:${today()}`;
  try { if (localStorage.getItem(DAY_KEY) === day) return; } catch { return; }
  if (r() >= ODDS) return;
  timer = setTimeout(() => {
    if (document.body.dataset.screen !== screen || active() !== p || document.hidden || document.querySelector(COVERS)) return;
    try { localStorage.setItem(DAY_KEY, day); } catch { return; }
    flicker(r() < 0.5 ? 'left' : 'right');
    seen(p, GLITCHER);
    save();
  }, 2600 + r() * 2600);
}
export function flicker(side = 'right') {
  const n = document.createElement('div');
  n.className = `gl-flicker ${side}${reducedMotion() ? ' calm' : ''}`;
  n.setAttribute('aria-hidden', 'true');
  n.innerHTML = `<img src="${fxSrc('glitcher-flicker')}" alt="" draggable="false">`;
  const pic = n.firstElementChild;
  const start = () => { if (n.isConnected) return; document.body.appendChild(n); setTimeout(() => n.remove(), 900); };
  if (pic.complete) start(); else { pic.onload = start; pic.onerror = () => {}; }
  return n;
}
