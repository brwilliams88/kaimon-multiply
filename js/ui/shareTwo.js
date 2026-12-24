// Share Two: what Times Two is called in Dividia. Its name on screen, Teacher K's one line
// about it, and the prize shared out on the results. The games are in coop.js and friends.
import { DIV_SIGN, eqHTML, eqFit } from './equation.js';
import { berryImg, trainerFace, uiSrc } from '../core/assets.js';
import { cardFor } from '../core/facts.js';
import { coopName, sharePrize } from '../core/coop.js';
import { faceOf } from './coop.js';
import { esc, num } from './dom.js';

// The name as a logo. Times Two is a picture; Share Two is drawn here with the ÷ sign.
export const coopLogo = (land) => (land === 'div'
  ? `<span class="tt-logo st-logo" role="img" aria-label="${coopName(land)}"><span class="st-logo-in" aria-hidden="true"><b>SHARE</b><b class="two">${DIV_SIGN}TWO</b></span></span>`
  : `<img class="tt-logo" src="${uiSrc('times-two')}" alt="${coopName(land)}" draggable="false">`);

// Teacher K says what it is, the first time on this device. Never saved with a trainer.
const HELLO = 'kaimon.intro.shareTwo';
export function shareHello(land) {
  if (land !== 'div') return '';
  try { if (localStorage.getItem(HELLO)) return ''; localStorage.setItem(HELLO, String(Date.now())); } catch { return ''; }
  return `<div class="st-hello">${trainerFace('teacher-k')}<p><b>This is Share Two!</b> Every card is dividing, and you two share the prize.</p></div>`;
}

// The prize, dealt out one berry each in turn. Only words and pictures: nothing to tap.
export function prizeHTML(A, B, land) {
  if (land !== 'div' || !(num(A.right) + num(B.right))) return ''; // a prize always comes from answering
  const z = sharePrize(num(A.right) + num(B.right), num(A.answered) + num(B.answered)), card = cardFor(z.fact);
  const pile = (pl, side) => `<div class="st-half">${faceOf(pl.look, side + ' sm')}<b class="st-name">${esc(pl.n)}</b><span class="st-berries">${Array.from({ length: z.each }, (_, i) => `<i style="--i:${i * 2 + (side === 'r' ? 1 : 0)}">${berryImg()}</i>`).join('')}</span></div>`;
  return `<section class="res-card st-prize" aria-label="${z.berries} berries, 2 trainers. ${z.each} each.">
    <div class="st-eq" style="${eqFit(card, { done: true })}">${eqHTML(card, { done: true })}</div>
    <div class="st-halves" aria-hidden="true">${pile(A, 'l')}${pile(B, 'r')}</div>
    <p class="st-line">${z.berries} berries, 2 trainers. <b>${z.each} each.</b></p>
  </section>`;
}
