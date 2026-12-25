// The two players' colors in Times Two and Share Two. The left player is blue, the right one
// has the color of their jacket. A color comes in three parts, so words on it can be read
// with every jacket: --tc the color itself, --ts the solid one words sit on (a little
// deeper when the words are white), --to the words on it.
import { sideColor, LEFT_COLOR } from '../core/coop.js';

const INK = [20, 33, 61], WHITE = [255, 255, 255];
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const lum = (c) => { const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
const memo = {};
// Light colors (green, teal, orange, gold) carry navy words. The others go a shade deeper
// until white words read well (4.5 to 1).
export function shades(hex) {
  if (memo[hex]) return memo[hex];
  const c = rgb(hex);
  if (contrast(c, INK) >= 5.5) return (memo[hex] = { tc: hex, ts: hex, to: '#14213D' });
  let k = 0, s = c;
  while (contrast(s, WHITE) < 4.6 && k < 0.6) { k += 0.03; s = mix(c, INK, k); }
  return (memo[hex] = { tc: hex, ts: `rgb(${s.join(', ')})`, to: '#FFFFFF' });
}
export const colorOf = (pl) => (pl.side === 'r' ? sideColor(pl.look) : LEFT_COLOR);
export const colorVars = (hex) => Object.entries(shades(hex)).map(([k, v]) => `--${k}:${v}`).join(';');
export const sideVars = (pl) => colorVars(colorOf(pl));
export function paint(node, pl) { for (const [k, v] of Object.entries(shades(colorOf(pl)))) node.style.setProperty(`--${k}`, v); }
