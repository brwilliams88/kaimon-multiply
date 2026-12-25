// Whose turn it is in Times Two and Share Two can be read with every jacket color, and the
// number keys always look like real keys.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TEAM_COLORS, LEFT_COLOR, sideColor } from '../js/core/coop.js';
import { shades, contrast } from '../js/ui/sides.js';

const css = (f) => readFileSync(new URL(`../css/${f}.css`, import.meta.url), 'utf8');
const parts = (c) => (c[0] === '#' ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : c.match(/\d+/g).map(Number));
const tint = (c, k) => parts(c).map((v) => Math.round(255 + (v - 255) * k));
const INK = parts('#14213D');

test('words on a player’s color read well, for every jacket', () => {
  for (const c of [LEFT_COLOR, sideColor(null), ...Object.keys(TEAM_COLORS).map((color) => sideColor({ char: 'p01', color }))]) {
    const s = shades(c);
    assert.ok(contrast(parts(s.ts), parts(s.to)) >= 4.5, `${c}: ${s.to} on ${s.ts}`);
    assert.ok(contrast(tint(s.tc, 0.2), INK) >= 7, `${c}: navy on the light bar`);
    assert.ok(contrast(tint(s.tc, 0.42), INK) >= 4.5, `${c}: navy on the tray`);
  }
});

test('no dashed keys: whose turn it is never makes the number pad look switched off', () => {
  for (const f of ['coop', 'duo', 'turn']) {
    for (const line of css(f).split('\n')) if (/dashed/.test(line)) assert.match(line, /tt-face-q|tt-look-make/, `${f}.css: ${line.slice(0, 90)}`);
  }
});
