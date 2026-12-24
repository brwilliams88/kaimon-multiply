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

export function eqHTML(card, { done = false } = {}) {
  const c = typeof card === 'string' ? cardFor(card) : card;
  const slot = done ? `<span class="ans">${c.answer}</span>` : '<span class="answer-val empty" data-ph="?"></span>';
  const num = (v, side) => (c.ask === side ? slot : `<span>${v}</span>`);
  // Only 100 ÷ 10 and 10 × ? = 100 are this wide: css/lands.css draws them smaller on phones.
  const long = `${c.left}${c.right}${c.ask ? c.total : ''}`.length > 4 ? ' long' : '';
  return `${num(c.left, 'a')}<span class="times${long}">${c.sym}</span>${num(c.right, 'b')}<span class="eq">=</span>${c.ask ? `<span>${c.total}</span>` : slot}`;
}
