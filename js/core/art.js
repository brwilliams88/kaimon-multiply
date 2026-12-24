// Kaimon art. Approved illustrations live in assets/kaimon/<art>.webp (shiny/ and
// mega/ beside them), where <art> is the species' own file name (`art` in
// creatures.js), never its Kaidex number. A Kaimon with no picture yet gets a
// neutral placeholder. Silhouettes are a CSS filter on the art.
import { TYPES, SPECIES, byId, byNum } from '../data/creatures.js';
import { hasArt, svgUri } from './assets.js';

const INK = '#14213D';
// Species whose pictures exist, by art name.
export const REAL_ART = new Set(SPECIES.filter((s) => hasArt('kaimon', s.art)).map((s) => s.art));
export const MEGA_ART = new Set(SPECIES.filter((s) => s.mega && hasArt('kaimon/mega', s.art)).map((s) => s.art));

// who: a species, its id, its art name or its Kaidex number.
const speciesOf = (who) => typeof who === 'object' && who ? (who.art ? who : byId(who.id)) : typeof who === 'number' ? byNum(who) : byId(who) || SPECIES.find((s) => s.art === who);
// The picture to show. Mega or shiny art that isn't drawn yet falls back to the
// normal picture, and a Kaimon with no picture at all to the placeholder.
export function kaimonSrc(who, { shiny = false, mega = false } = {}) {
  const s = speciesOf(who);
  const dir = [mega && 'kaimon/mega', shiny && 'kaimon/shiny', 'kaimon'].find((d) => d && s && hasArt(d, s.art));
  return dir ? `assets/${dir}/${s.art}.webp` : placeholder(s);
}

// A neutral stand-in for a picture that isn't drawn yet: a navy-outlined shape in the
// Kaimon's own light color. It is a real image address, so silhouettes, flips and
// every other effect work on it, and the browser never asks for a file that isn't there.
function placeholder(s) {
  const t = TYPES[s?.type] || TYPES.dragon;
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><g fill="${t.light}" stroke="${INK}" stroke-width="7" stroke-linejoin="round"><path d="M62 74 L52 30 L92 54 Z M138 74 L148 30 L108 54 Z"/><ellipse cx="70" cy="174" rx="20" ry="12"/><ellipse cx="130" cy="174" rx="20" ry="12"/><path d="M100 46 C146 46 164 84 164 118 C164 154 138 174 100 174 C62 174 36 154 36 118 C36 84 54 46 100 46 Z"/></g><path d="M80 98 C80 72 120 72 120 98 C120 114 100 114 100 130" fill="none" stroke="${INK}" stroke-width="11" stroke-linecap="round"/><circle cx="100" cy="150" r="7" fill="${INK}"/></svg>`);
}

// mode: 'full' | 'seen' (dark silhouette) | 'unknown' (faded silhouette)
// The shiny mark: a gold sticker sparkle with the navy outline used across the app.
export const shinyStar = (cls = '') => `<svg class="shiny-star ${cls}" viewBox="0 0 28 28" aria-hidden="true"><path d="M12 2.5 L14.4 9.6 L21.5 12 L14.4 14.4 L12 21.5 L9.6 14.4 L2.5 12 L9.6 9.6 Z" fill="#FFD23F" stroke="#14213D" stroke-width="2" stroke-linejoin="round"/><path d="M22 16.5 L23.1 19.9 L26.5 21 L23.1 22.1 L22 25.5 L20.9 22.1 L17.5 21 L20.9 19.9 Z" fill="#FFF3C4" stroke="#14213D" stroke-width="1.6" stroke-linejoin="round"/></svg>`;

// Shiny Kaimon get twinkling sparkles on top of their art (shown only with .kart-shiny,
// so the Kaidex can flip between normal and shiny colors).
const SPARKLES = '<span class="sparkles" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>';
export function creatureArt(s, { mode = 'full', shiny = false, mega = !!s.megaForm } = {}) { // Mega hook: a Mega form draws its Mega art
  const cls = ['kart', 'kart-' + mode, shiny && mode === 'full' ? 'kart-shiny' : '', mega && mode === 'full' && MEGA_ART.has(s.art) ? 'kart-mega' : ''].join(' '); // Mega hook: kart-mega
  const sp = mode === 'full' ? SPARKLES : '';
  const src = kaimonSrc(s, { shiny: shiny && mode === 'full', mega });
  return `<span class="${cls}" data-art="${s.art}"><img src="${src}" alt="" draggable="false" decoding="async">${sp}</span>`;
}

// Flip a rendered Kaimon between its normal and shiny art (the Kaidex toggle).
export function setShiny(kart, on) {
  if (!kart) return;
  kart.classList.toggle('kart-shiny', on);
  const im = kart.querySelector('img');
  if (im && kart.dataset.art) im.src = kaimonSrc(kart.dataset.art, { shiny: on });
}
