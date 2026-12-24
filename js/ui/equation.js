// The one place that draws an equation. Practice, battles, Times Two and the
// Lightning Round all use it, for × cards, ÷ cards and missing-number cards.
//
//   el.innerHTML = eqHTML(cardFor('42/6'));                 42 ÷ 6 = [?]
//   el.innerHTML = eqHTML(cardFor('6x7', 'b'));             6 × [?] = 42
//   el.innerHTML = eqHTML(cardFor('6x7'), { done: true });  6 × 7 = 42
//   el.innerHTML = eqHTML(xCard('6x7', 'b'));               6 × x = 42, and x = [?] under it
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

// Text with every ÷ swapped for the drawn sign. A sign and its number ("÷7s") stay together
// on one line. Pass text that is already safe to show; for plain text use signText (dom.js).
export const withSigns = (safeText) => String(safeText).replace(/÷(\d+s?)?/g, (m, n) => (n ? `<span class="op-tag">${DIV_SIGN}${n}</span>` : DIV_SIGN));

// ---------- the letter x (the Cave of X, js/core/isle.js) ----------
// A letter that stands for a number, right next to a times sign. A typed x would look just
// like the ×, so the letter is always drawn: a curly, leaning x like the ones in grown-up
// math books, in its own pink (--x-ink, css/isle.css), which no sign or number ever wears.
export const X_SIGN = '<span class="xl"><svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-linecap="round"><path stroke-width="16" d="M13 33C17 17 34 12 42 28L58 72C66 88 83 83 87 67"/><path stroke-width="9.5" d="M83 21C70 14 60 26 51 48C42 70 31 86 17 79"/></g><circle cx="82" cy="23" r="9.5" fill="currentColor"/><circle cx="18" cy="77" r="9.5" fill="currentColor"/></svg><span class="sr-only">x</span></span>';
// Safe text with every letter x standing on its own drawn, and "x = 7" kept on one line.
// words: what to do with the text around it (signText in dom.js).
export const withX = (text, words = (t) => t) => String(text).split(/\bx\b/).map(words).join(X_SIGN).replace(/<span class="xl">((?:(?!<\/svg>).)*<\/svg><span class="sr-only">x<\/span><\/span>) = (\d+)/g, '<span class="nw"><span class="xl">$1 = $2</span>');
// Letters x that would show as plain text in some markup, for tests (like typedSigns).
export const typedX = (html) => String(html).replace(/<span class="sr(-only)?[^>]*>[^<]*<\/span>/g, '').replace(/<[^>]*>/g, '\n').split('\n').filter((t) => /(^|[^\p{L}])[xX]([^\p{L}]|$)/u.test(t));

// Typed ÷ signs that would show as text in some markup. Labels for screen readers and the
// hidden copy beside a drawn sign don't count. Tests use it: every ÷ on screen is drawn.
export const typedSigns = (html) => String(html).replace(/<span class="sr(-only)?[^>]*>[^<]*<\/span>/g, '').replace(/<[^>]*>/g, '\n').split('\n').filter((t) => t.includes('÷'));

// How wide an equation is, in ems, for the boxes that shrink a long one to fit: the
// numbers, the sign and the empty spot (Fredoka's digits, 0 to 9). Goes on the box that
// holds eqHTML: <div class="qplate" style="${eqFit(card)}">. Used in css/lands.css.
const DIGIT = [0.555, 0.369, 0.556, 0.555, 0.541, 0.483, 0.511, 0.512, 0.531, 0.511];
const wide = (n) => [...String(n)].reduce((w, d) => w + DIGIT[d], 0);
export function eqFit(card, { done = false } = {}) {
  const c = typeof card === 'string' ? cardFor(card) : card;
  const all = wide(c.left) + wide(c.right) + wide(c.total);
  if (c.x) { // the letter in place of its number, and "x = 7" on a line of its own
    const row = all - wide(c.answer) + (done ? wide(c.answer) : 0.92);
    return `--eq:${(row + (c.sym === '÷' ? 0.705 : 0.375)).toFixed(2)}`;
  }
  const spot = done ? 0 : Math.max(1.25, wide(c.answer) + (c.answer > 99 ? 0.3 : 0.14)) - wide(c.answer);
  return `--eq:${(all + spot + (c.sym === '÷' ? 0.705 : 0.375)).toFixed(2)}`;
}

export function eqHTML(card, { done = false } = {}) {
  const c = typeof card === 'string' ? cardFor(card) : card;
  if (c.x) {
    const ans = `<span class="ans">${c.answer}</span>`, num = (v, side) => (c.ask !== side ? `<span>${v}</span>` : done ? ans : X_SIGN);
    return `<span class="eqx${done ? ' done' : ''}"><span class="eqx-row">${num(c.left, 'a')}<span class="times${c.sym === '÷' ? ' is-div' : ''}">${signHTML(c.sym)}</span>${num(c.right, 'b')}<span class="eq">=</span><span>${c.total}</span></span>
      <span class="eqx-row eqx-is">${X_SIGN}<span class="eq">=</span>${done ? ans : '<span class="answer-val empty" data-ph="?"></span>'}</span></span>`;
  }
  const slot = done ? `<span class="ans">${c.answer}</span>` : '<span class="answer-val empty" data-ph="?"></span>';
  const num = (v, side) => (c.ask === side ? slot : `<span>${v}</span>`);
  // Only 100 ÷ 10 and 10 × ? = 100 are this wide (css/lands.css).
  const long = `${c.left}${c.right}${c.ask ? c.total : ''}`.length > 4 ? ' long' : '';
  return `${num(c.left, 'a')}<span class="times${long}${c.sym === '÷' ? ' is-div' : ''}">${signHTML(c.sym)}</span>${num(c.right, 'b')}<span class="eq">=</span>${c.ask ? `<span>${c.total}</span>` : slot}`;
}
