// Picture hints for a miss: a dot array that shows why Teacher K's trick works.
// Drawn as inline SVG from trickSplit, so the picture and the trick text agree.
import { trickSplit, trickFor, turnaroundHint, hintLadder, missingLine } from '../core/facts.js';
import { itemImg } from '../core/assets.js';
import { KEEPER } from '../core/isle.js';
import { esc, signText, xText } from './dom.js';

const P = 12;      // dot pitch (svg units)
const R = 4.7;     // dot radius
const GAP = 9;     // space between parts
const LABEL = 19;  // label font size
const MINLAB = 20; // min distance between label centers

// Rows to draw for each part, plus where the split lines go.
function layout(s) {
  const bands = []; // { y0, rows, cls, label }
  let y = 0;
  const add = (rows, cls, label) => { bands.push({ y0: y, rows, cls, label }); y += rows * P; };
  if (s.kind === 'minus') {
    // 10 rows kept together: the first 9 stay, the 10th is taken away.
    add(s.t, 'ta-a', s.parts[0].label);
    add(1, 'ta-x', s.parts[1].label);
  } else {
    s.parts.forEach((p, i) => {
      if (i) y += GAP;
      add(p.rows, p.op === 'ghost' ? 'ta-g' : i % 2 ? 'ta-b' : 'ta-a', p.label);
    });
  }
  return { bands, h: y };
}

function totalLine(s) {
  if (s.kind === 'split') return `${s.parts.map((p) => p.value).join(' + ')} = ${s.total}`;
  if (s.kind === 'minus') return `${s.parts[0].value} − ${-s.parts[1].value} = ${s.total}`;
  if (s.kind === 'half') return `half of ${s.n * 10} is ${s.total}`;
  return '';
}

export function trickPicture(id) {
  const s = trickSplit(id);
  if (s.kind === 'tens') return '';
  const { bands, h } = layout(s);
  const w = s.n * P;
  const lx = w + 10;
  // Label centers, pushed apart so short parts never overlap.
  const ys = bands.map((b) => b.y0 + (b.rows * P) / 2);
  if (s.kind === 'minus') ys[0] = h / 2; // the 10 × n label belongs to all 10 rows
  for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + MINLAB);
  const total = totalLine(s);
  const bottom = Math.max(h, ys[ys.length - 1] + LABEL / 2);
  const H = bottom + (total ? LABEL + 10 : 0) + 2;
  const labW = Math.max(...bands.map((b) => b.label.length * LABEL * 0.46), total.length * LABEL * 0.46 - lx); // Fredoka digits and spaces are narrow
  const W = lx + labW + 4;
  let dots = '';
  bands.forEach((b, bi) => {
    for (let r = 0; r < b.rows; r++) {
      const cy = b.y0 + r * P + P / 2;
      let row = '';
      for (let c = 0; c < s.n; c++) row += `<circle cx="${c * P + P / 2}" cy="${cy}" r="${R}"/>`;
      dots += `<g class="ta-row ${b.cls}" style="--d:${(bi * 4 + Math.min(r, 4)) * 45 + (bi ? 220 : 0)}ms">${row}</g>`;
    }
    if (b.cls === 'ta-x') {
      const cy = b.y0 + P / 2;
      dots += `<line class="ta-strike" style="--d:${bi * 220 + 420}ms" x1="1" y1="${cy}" x2="${w - 1}" y2="${cy}"/>`;
    }
  });
  const cuts = (s.kind === 'minus' ? [] : bands.slice(1)).map((b, i) => `<line class="ta-cut" style="--d:${(i + 1) * 220 + 120}ms" x1="-3" y1="${b.y0 - GAP / 2}" x2="${w + 3}" y2="${b.y0 - GAP / 2}"/>`).join('');
  const labels = bands.map((b, i) => `<text class="ta-lab ${b.cls}-lab" style="--d:${i * 220 + 260}ms" x="${lx}" y="${ys[i]}">${esc(b.label)}</text>`).join('');
  const tot = total ? `<text class="ta-tot" style="--d:${bands.length * 220 + 260}ms" x="0" y="${bottom + 8 + LABEL * 0.5}">${esc(total)}</text>` : '';
  const desc = `${s.t} rows of ${s.n} dots. ${bands.map((b) => b.label).join(', ')}.${total ? ' ' + total + '.' : ''}`;
  return `<svg class="trick-art ta-${s.kind}" viewBox="-4 -2 ${W + 6} ${H + 2}" style="--ta-w:${Math.round(W + 6)};--ta-h:${Math.round(H + 2)}" role="img" aria-label="${esc(desc)}">${dots}${cuts}${labels}${tot}</svg>`;
}

// ---------- the fact family ----------
// Dividing uses a multiply fact with a number missing, so a ÷ card is taught with its
// family: 6, 7 and 42 in one triangle, the product on top. Cover the top and the
// bottom two multiply; cover a bottom number and the other two divide.
// hide: put a ? in place of the answer.
export function triangleSVG(card, { hide = false } = {}) {
  const [a, b, total] = card.family;
  const dot = (x, y, r, v, cls) => `<g class="${cls}"><circle cx="${x}" cy="${y}" r="${r}"/><text x="${x}" y="${y + 1}">${v}</text></g>`;
  // The number being looked for: the partner on a ÷ card, whichever is missing on a × one.
  const miss = card.miss || (card.op === 'div' || card.ask === 'b' ? 'b' : card.ask === 'a' ? 'a' : 'total');
  const num = (k, v) => (hide && k === miss ? '?' : v);
  const cls = (k) => (k === miss ? 'tri-new' : 'tri-n');
  return `<svg class="tri" viewBox="0 0 132 108" role="img" aria-label="Fact family: ${num('a', a)}, ${num('b', b)} and ${num('total', total)}">
    <path class="tri-bg" d="M66 18 L112 86 H20 Z"/>
    <text class="tri-op" x="66" y="70">×</text>
    ${dot(66, 24, 22, num('total', total), cls('total'))}${dot(24, 82, 20, num('a', a), cls('a'))}${dot(108, 82, 20, num('b', b), cls('b'))}
  </svg>`;
}
const usesFamily = (card) => card.op === 'div' || !!card.ask;
const teacherSays = (text) => `<p class="trick"><span class="trick-tag">${itemImg('hint-lamp')}Teacher K's trick</span> ${signText(text)}</p>`;

// How to find x: the times fact it comes from, with x in it, then with its number.
function xSteps({ op, ask, a, b, total, answer }) {
  if (op === 'mul') return ask === 'a' ? [`What times ${b} is ${total}?`, `${answer} × ${b} = ${total}, so x = ${answer}`] : [`${a} times what is ${total}?`, `${a} × ${answer} = ${total}, so x = ${answer}`];
  if (ask === 'b') return [`Turn it around: ${total} × x = ${a}`, `${total} × ${answer} = ${a}, so x = ${answer}`];
  return [`Go backwards: ${total} × ${b} = x`, `${total} × ${b} = ${answer}, so x = ${answer}`];
}

// The whole trick block for the hint scroll: turnaround line first (if the partner
// fact is known), otherwise Teacher K's trick.
export function trickHTML(profile, id) {
  // One simple hint, easy to read: the turnaround if Kai already knows the partner fact, otherwise Teacher K's trick.
  // (The dot pictures were too busy on a phone, so they are no longer shown.)
  const turn = turnaroundHint(profile, id);
  if (turn) return `<p class="trick turn"><span class="trick-tag turn-tag">Turnaround!</span> ${esc(turn.replace(/^Turnaround! /, ''))}</p>`;
  return teacherSays(trickFor(id));
}

// The lesson after a miss (practice and Catch Party): count up to it, then the trick.
// A ÷ or missing-number card shows the family triangle beside Teacher K's line.
export function lessonHTML(profile, card) {
  if (card.x) return `<div class="trick-row fam">${triangleSVG(card)}<p class="trick"><span class="trick-tag">${itemImg('hint-lamp')}${KEEPER.name}'s trick</span>${xSteps(card).map((t) => `<span class="x-step">${xText(t).replace(/\d+ × \d+ = \d+/g, '<span class="nw">$&</span>')}</span>`).join('')}</p></div>`;
  const steps = card.ask === 'a' ? Array.from({ length: card.a }, (_, i) => card.b * (i + 1)) : hintLadder(card.id);
  const ladder = `<p>Count by ${steps[0]}s</p><div class="ladder">${steps.map((v, i, arr) => `<span class="${i === arr.length - 1 ? 'last' : ''}">${v}</span>`).join('')}</div>`;
  if (!usesFamily(card)) return ladder + trickHTML(profile, card.id);
  return `${ladder}<div class="trick-row fam">${triangleSVG(card)}${teacherSays(card.op === 'div' ? trickFor(card.id) : `${steps.length} jumps of ${steps[0]} make ${card.total}, so the missing number is ${card.answer}.`)}</div>`;
}

// The same lesson in one short row, for the message under a battle card.
export function lessonInline(card) {
  if (card.x) { const [ask, so] = xSteps(card); return `<span>${xText(ask)}</span><span class="last">${xText(so)}</span>`; }
  if (card.op === 'div' && card.ask) { const [a, b, total] = card.family; return `<span>${b} × ? = ${total}</span><span class="last">${b} × ${a} = ${total}</span>`; } // 42 ÷ ? = 7
  if (usesFamily(card)) return `<span>${missingLine(card.id)}</span><span class="last">${missingLine(card.id).replace('?', card.family[1])}</span>`;
  return hintLadder(card.id).map((v, i, arr) => `<span class="${i === arr.length - 1 ? 'last' : ''}">${v}</span>`).join('');
}

// Teacher K's hint before answering: the same idea, but the kid still finds the answer.
export function hintHTML(profile, card) {
  if (usesFamily(card)) {
    const by = card.ask === 'a' ? card.b : card.family[0];
    return `<div class="trick-row fam">${triangleSVG(card, { hide: true })}${teacherSays(`Count by ${by}s until you get to ${card.total}. How many jumps?`)}</div>`;
  }
  // The trick, with its last "= answer" turned into "= ?".
  const html = trickHTML(profile, card.id);
  const h = [...html.matchAll(new RegExp(`= ${card.answer}(?!\\d)`, 'g'))].pop();
  return h ? html.slice(0, h.index) + '= ?' + html.slice(h.index + h[0].length) : html;
}
