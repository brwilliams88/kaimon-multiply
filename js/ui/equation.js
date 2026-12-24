// The one place that draws an equation. Practice, battles, Times Two and the
// Lightning Round all use it, for × cards, ÷ cards and missing-number cards.
//
//   el.innerHTML = eqHTML(cardFor('42/6'));                 42 ÷ 6 = [?]
//   el.innerHTML = eqHTML(cardFor('6x7', 'b'));             6 × [?] = 42
//   el.innerHTML = eqHTML(cardFor('6x7'), { done: true });  6 × 7 = 42
//
// The spot the player fills is an .answer-val, so screens type into it the same way
// on every card. done shows the answer (.ans) there instead.
import { cardFor } from '../core/facts.js';

// The ÷ sign is drawn, not typed. A typed ÷ with the sticker outline around it closes
// up into a blob that reads as a plus sign, and telling ÷ from + is the whole game in
// Dividia. The drawn one keeps its two dots well clear of the bar at every size.
// It takes its color from the text around it and its outline from --op-ink.
const divSign = (dot, cy, y, h) => `<svg class="op-div" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><g><circle cx="50" cy="${cy}" r="${dot}"/><rect x="8" y="${y}" width="84" height="${h}" rx="${h / 2}"/><circle cx="50" cy="${100 - cy}" r="${dot}"/></g></svg><span class="sr-only">÷</span>`;
export const DIV_SIGN = divSign(12.5, 13.5, 39, 22);
// For tiny spots (map markers): slimmer pieces, further apart, so a thick outline fits between them.
export const DIV_SIGN_SMALL = divSign(9, 10, 43, 14);

// A sign ready to show: the drawn ÷, or the typed sign for anything else.
export const signHTML = (sym) => (sym === '÷' ? DIV_SIGN : sym);

// Text with every ÷ swapped for the drawn sign. Pass text that is already safe to show.
export const withSigns = (safeText) => String(safeText).replaceAll('÷', DIV_SIGN);

export function eqHTML(card, { done = false } = {}) {
  const c = typeof card === 'string' ? cardFor(card) : card;
  const slot = done ? `<span class="ans">${c.answer}</span>` : '<span class="answer-val empty" data-ph="?"></span>';
  const num = (v, side) => (c.ask === side ? slot : `<span>${v}</span>`);
  // Only 100 ÷ 10 and 10 × ? = 100 are this wide: css/lands.css draws them smaller on phones.
  const long = `${c.left}${c.right}${c.ask ? c.total : ''}`.length > 4 ? ' long' : '';
  return `${num(c.left, 'a')}<span class="times${long}${c.sym === '÷' ? ' is-div' : ''}">${signHTML(c.sym)}</span>${num(c.right, 'b')}<span class="eq">=</span>${c.ask ? `<span>${c.total}</span>` : slot}`;
}
