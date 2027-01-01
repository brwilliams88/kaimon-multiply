// Rock-o-dile's effects (rules: js/core/rock.js): the ground shakes and it climbs out of a
// practice card, and stone flies when a plate of its armor breaks. Short, and only for show.
// Nothing flashes, and the question never moves.
import { esc, reducedMotion } from './dom.js';
import { sfx } from '../core/sound.js';

function stones(n, cls) {
  const box = document.createElement('span');
  box.className = `rk-stones ${cls}`;
  box.setAttribute('aria-hidden', 'true');
  box.innerHTML = Array.from({ length: n }, (_, i) => `<i style="--dx:${(((i * 47) % 100) - 50) * 2.1}px;--up:${34 + ((i * 31) % 52)}px;--s:${9 + ((i * 7) % 13)}px;--r:${(i * 67) % 360}deg;--d:${(i * 19) % 130}ms;--c:${['#B9A48C', '#8F8578', '#D9C5A6', '#6FB04A'][i % 4]}"></i>`).join('');
  setTimeout(() => box.remove(), 1100);
  return box;
}
// before: the picture of the wild Kaimon that was going to be there.
export function quakeIn(front, before, name) {
  const art = front.querySelector('.wild-art'), zone = front.querySelector('.card-wild'), chip = front.querySelector('.wild-chip');
  if (!art || !zone) return;
  const words = chip?.innerHTML;
  const cover = document.createElement('span');
  cover.className = 'gl-before';
  cover.setAttribute('aria-hidden', 'true');
  cover.innerHTML = before;
  art.appendChild(cover);
  front.classList.add('gl-wait', 'rk-quake');
  if (chip) chip.innerHTML = `Wild <strong>${esc(name)}</strong>`;
  setTimeout(() => { if (cover.isConnected && chip?.isConnected) chip.innerHTML = '<strong>The ground is shaking!</strong>'; }, 450);
  setTimeout(() => {
    front.classList.remove('gl-wait', 'rk-quake');
    if (!cover.isConnected) return;
    cover.classList.add('out');
    if (chip?.isConnected) chip.innerHTML = words;
    sfx.special();
    if (!reducedMotion()) { zone.classList.add('rk-rise'); art.appendChild(stones(14, 'rk-up')); setTimeout(() => zone.classList.remove('rk-rise'), 700); }
    setTimeout(() => cover.remove(), 260);
  }, 1350);
}
export function plateBreak(mon) {
  if (mon && !reducedMotion()) mon.appendChild(stones(16, 'rk-out'));
}
// Under its name: four plates in a square, each going away a quarter at a time.
export const platesHTML = (parts) => `<span class="rk-plates" aria-hidden="true">${parts.map((n) => `<i class="${n ? '' : 'off'}" style="--n:${n}"></i>`).join('')}</span><span class="sr-only">${parts.filter(Boolean).length} stone plates left</span>`;
