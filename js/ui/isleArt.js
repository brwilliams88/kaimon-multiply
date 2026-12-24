// Pieces of the Cave of X: painted torches and locks (assets/ui/icons), and the two things
// the game draws so the numbers on them are real: the lesson's scale and the doors.
import { xCard } from '../core/facts.js';
import { chamberOf } from '../core/isle.js';
import { eqHTML } from './equation.js';
import { uiImg } from '../core/assets.js';

const INK = '#14213D';
const pathy = (d, fill, w = 5) => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;

// ---------- a torch: out, or burning ----------
export const torch = (lit = false, cls = '') => `<span class="tch${lit ? ' lit' : ''} ${cls}" aria-hidden="true">${uiImg('icons/torch-unlit')}${uiImg('icons/torch-lit', 'tch-lit')}</span>`;

// ---------- a door ----------
// The equation on a chamber's lock, on one line.
export function lockEq(n) {
  const [id, spot] = chamberOf(n).lock;
  const box = document.createElement('div');
  box.innerHTML = eqHTML(xCard(id, spot));
  return box.querySelector('.eqx-row').innerHTML;
}
const STONES = [[14, 96, 26], [10, 138, 30], [12, 182, 28], [186, 92, 28], [190, 134, 26], [186, 178, 30]];
// state: 'open' (cleared), 'ready', 'rest' (come back tomorrow) or 'locked'. big: the one on
// the results, which opens. plate: html on the lock.
export function door(n, state, { big = false, plate = '' } = {}) {
  const wood = { ready: ['#D98B4A', '#B96F35'], open: ['#D98B4A', '#B96F35'], rest: ['#9C86B8', '#7E6A9C'], locked: ['#7F78AE', '#676096'] }[state];
  const leaf = `<g class="dr-leaf">${pathy('M56 226 V104 C56 62 82 42 120 42 C158 42 184 62 184 104 V226 Z', wood[0], 6)}<path d="M88 52 V223 M120 45 V223 M152 52 V223" stroke="${wood[1]}" stroke-width="5"/>${pathy('M52 84 H88 M52 196 H88 M152 84 H188 M152 196 H188', 'none', 9)}</g>`;
  return `<span class="dr dr-${state}${big ? ' dr-big' : ''}" aria-hidden="true">
    <svg viewBox="0 0 240 240">${pathy('M22 232 V104 C22 44 64 10 120 10 C176 10 218 44 218 104 V232 Z', '#A9A2DC', 7)}<g fill="none" stroke="#7A72B8" stroke-width="5" stroke-linecap="round">${STONES.map(([x, y, w]) => `<path d="M${x + 14} ${y} h${w - 6}"/>`).join('')}<path d="M120 14 V38 M66 30 L82 50 M174 30 L158 50"/></g>
      ${pathy('M52 230 V104 C52 60 80 38 120 38 C160 38 188 60 188 104 V230 Z', '#241F55', 6)}${big ? '<radialGradient id="drGlow" cx=".5" cy=".52" r=".66"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".3" stop-color="#FFF0B0"/><stop offset=".7" stop-color="#FFB347"/><stop offset="1" stop-color="#E8743B"/></radialGradient>' : ''}<path class="dr-light" d="M60 228 V106 C60 66 86 46 120 46 C154 46 180 66 180 106 V228 Z" fill="${big ? 'url(#drGlow)' : '#FFB347'}"/>${leaf}
      <path d="M10 232 H230" stroke="${INK}" stroke-width="9" stroke-linecap="round"/></svg>
    ${plate ? `<span class="dr-lock"><span class="dr-pad">${uiImg('icons/lock-closed')}${uiImg('icons/lock-open', 'pad-open')}</span><span class="dr-plate">${plate}</span></span>` : ''}
  </span>`;
}

// ---------- the balance scale of the lesson ----------
// left and right are html on the two pans. The beam can lean (tilt, in degrees).
export const scale = (left, right, cls = '') => `<div class="scl ${cls}"><svg viewBox="0 0 400 290" aria-hidden="true">
    ${pathy('M187 46 H213 L222 258 H178 Z', '#D98B4A', 6)}${pathy('M112 280 C112 258 148 250 200 250 C252 250 288 258 288 280 Z', '#B96F35', 6)}
    <g class="scl-beam">${pathy('M44 34 H356 V52 H44 Z', '#FFD23F', 6)}<circle cx="200" cy="43" r="19" fill="#FF6B4A" stroke="${INK}" stroke-width="6"/></g>
    ${[['l', 64], ['r', 336]].map(([k, x]) => `<g class="scl-pan ${k}"><path d="M${x} 47 L${x - 54} 184 M${x} 47 L${x + 54} 184" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><circle cx="${x}" cy="45" r="7" fill="${INK}"/>${pathy(`M${x - 62} 184 H${x + 62} C${x + 58} 216 ${x + 34} 228 ${x} 228 C${x - 34} 228 ${x - 58} 216 ${x - 62} 184 Z`, '#8FD0F5', 6)}</g>`).join('')}</svg>
  <span class="scl-num l">${left}</span><span class="scl-num r">${right}</span></div>`;
