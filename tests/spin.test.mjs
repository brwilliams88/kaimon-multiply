// Unit tests for the 3D spins' rules (js/ui/spin.js). The moving parts need a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { ART_FILES } from '../js/data/artFiles.js';
import { spinSizes, spinSrc } from '../js/core/assets.js';
import { FRAMES, REACH, swingAt, bindSpin, canSpin, dragTo, frameAt, kindOf, pickSize, restAt, spinHTML } from '../js/ui/spin.js';

const NAMES = ['capture', 'super', 'mega', 'legend', 'split', 'crystal-evolve', 'crystal-mega', 'xybuddy', 'x-stone', 'cave-key', 'mossyshark', 'glitcher', 'harbor-bell', ...Array.from({ length: 10 }, (_, i) => [`badge-${i + 1}`, `badge-d${i + 1}`]).flat()];

test('any position is one of the 24 frames', () => {
  assert.deepEqual([0, 23, 24, -1, 48.4, -24, 11.6].map(frameAt), [0, 23, 0, 23, 0, 0, 12]);
});

test('dragging a ball goes round and round, the way the finger goes', () => {
  assert.equal(dragTo('turn', 0, 0, 42), 0);
  assert.equal(dragTo('turn', 0, 150, 42), 24); // small pictures still need a real drag
  assert.equal(dragTo('turn', 0, 200, 200), 12);
  assert.ok(dragTo('turn', 0, -30, 100) < 0);
  assert.equal(dragTo('turn', 6, 0, 100), 6);
});

test('a badge leans with the finger and stops at the widest lean', () => {
  assert.equal(dragTo('rock', 0, 0, 100), 0);
  assert.equal(dragTo('rock', 0, 9999, 100), 6);
  assert.equal(frameAt(dragTo('rock', 0, -9999, 100)), 18);
  let last = -7;
  for (let dx = -100; dx <= 100; dx += 5) { const f = dragTo('rock', 0, dx, 100); assert.ok(f >= last && Math.abs(f) <= 6); last = f; }
  assert.ok(Math.abs(dragTo('rock', 15, 0, 100) + 3) < 1e-9); // caught mid rock: same lean, near the front
});

test('letting go always ends at the front, with one extra turn at most', () => {
  assert.equal(restAt('rock', 5, 1), 0);
  assert.equal(restAt('turn', 5), 0);
  assert.equal(restAt('turn', 14), 24);
  assert.equal(restAt('turn', 5, 0.1), 24);
  for (const v of [-9, -0.1, 0, 0.05, 9]) for (const at of [-30, -3, 0, 8, 100]) {
    const to = restAt('turn', at, v);
    assert.equal(frameAt(to), 0);
    assert.ok(Math.abs(to - at) <= FRAMES * 1.5);
  }
});

test('the small strip until it would look soft', () => {
  assert.equal(pickSize([192, 384], 42, 3), 192);
  assert.equal(pickSize([192, 384], 112, 2), 192);
  assert.equal(pickSize([192, 384], 112, 3), 384);
  assert.equal(pickSize([384, 192], 300, 3), 384);
  assert.equal(pickSize([192], 200, 3), 192);
  assert.equal(pickSize([], 200, 3), 0);
});

test('every strip on the list is there and is 24 square frames', () => {
  assert.deepEqual(ART_FILES.spin.map((f) => f.replace(/-\d+$/, '')).filter((n) => !NAMES.includes(n)), []);
  let bytes = 0;
  for (const n of NAMES) {
    assert.ok(canSpin(n), n);
    for (const size of spinSizes(n)) {
      const url = new URL('../' + spinSrc(n, size), import.meta.url), d = readFileSync(url);
      assert.equal(d.toString('latin1', 12, 16), 'VP8X', n);
      assert.equal(d.readUIntLE(24, 3) + 1, size * FRAMES, n);
      assert.equal(d.readUIntLE(27, 3) + 1, size, n);
    }
  }
  for (const f of ART_FILES.spin) bytes += statSync(new URL(`../assets/spin/${f}.webp`, import.meta.url)).size;
  assert.ok(bytes < 7.7e6, `spins are ${bytes} bytes`);
});

test('markup: a button with a name, decoration without one, flat when there is no strip', () => {
  assert.equal(kindOf('badge-7'), 'rock');
  assert.equal(kindOf('mega'), 'turn');
  const b = spinHTML('badge-7', { label: 'Gear "Badge"', cls: 'x' });
  assert.match(b, /^<button type="button" class="sp3 x"/);
  assert.match(b, /aria-label="Gear &quot;Badge&quot;\. Tap to spin\."/);
  assert.ok(b.includes('assets/badges/7.webp') && !b.includes('assets/spin/')); // the strip is not asked for yet
  assert.match(spinHTML('capture'), /^<span [^>]*aria-hidden="true"/);
  // The Mega Crystal has its own gold picture. Nothing in the CSS tints it (a tint turned its ring pink).
  assert.match(spinHTML('crystal-mega'), /assets\/items\/mega-crystal\.webp/);
  assert.match(spinHTML('crystal-evolve'), /assets\/items\/evolution-crystal\.webp/);
  for (const f of ['tower', 'systems', 'spin', 'trophy']) assert.doesNotMatch(readFileSync(new URL(`../css/${f}.css`, import.meta.url), 'utf8'), /hue-rotate\(-128deg\)|item-mega/, f);
  const none = spinHTML('badge-nope', { label: 'Soon', cls: 'x', size: 40 });
  assert.match(none, /^<img class="badge-img x"[^>]*alt="Soon"[^>]*width:40px/);
  assert.ok(!none.includes('sp3'));
});

test('Dividia badges rock and the Split Ball turns, lined up like the rest', () => {
  assert.equal(kindOf('badge-d3'), 'rock');
  assert.equal(kindOf('split'), 'turn');
  assert.ok(spinHTML('badge-d3').includes('assets/badges/d3.webp'));
  assert.ok(spinHTML('split').includes('assets/balls/split-closed.webp'));
  // The x stone and the key need no nudge: their flat picture is frame 0 itself.
  for (const n of NAMES.filter((x) => !['x-stone', 'cave-key'].includes(x))) assert.doesNotMatch(spinHTML(n), /--sx:0%;--sy:0%;--sk:1"/, `${n} has no FIT`);
});

test('binding nothing is safe', async () => {
  const s = bindSpin(null);
  assert.equal(await s.play(), false);
  s.stop(); s.destroy();
});

test('Glitcher only ever leans: never past frames 21 to 3, so his arm always reads as a question mark', () => {
  assert.equal(kindOf('glitcher'), 'lean'); assert.equal(REACH.glitcher, 3);
  const good = [21, 22, 23, 0, 1, 2, 3];
  for (const from of [-3, 0, 2.5]) for (let dx = -900; dx <= 900; dx += 7) assert.ok(good.includes(frameAt(dragTo('lean', from, dx, 200, REACH.glitcher))), `${from} ${dx}`);
  for (let k = 0; k <= 1; k += 0.01) for (const times of [1, 3]) assert.ok(good.includes(frameAt(swingAt(k, 3, times))));
  for (const v of [-9, 0, 9]) for (const at of [-3, 1, 3]) assert.equal(restAt('lean', at, v), 0);
  assert.equal(swingAt(0, 3), 0); assert.ok(Math.abs(swingAt(1, 3, 3)) < 1e-9, 'it ends at the front');
  assert.ok(swingAt(1 / 12, 3, 3) > 2.6 && Math.abs(swingAt(11 / 12, 3, 3)) < 1.3, 'a bell swings less each time');
});

test('Mossyshark, Glitcher and the bell: their flat pictures stay under the strip, and shiny ones stay flat', async () => {
  globalThis.matchMedia ??= () => ({ matches: false }); globalThis.document ??= { addEventListener() {}, querySelector: () => null }; globalThis.window ??= globalThis; globalThis.addEventListener ??= () => {}; globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
  assert.match(spinHTML('mossyshark'), /class="sp3 +soft".*assets\/kaimon\/mossyshark\.webp/);
  assert.match(spinHTML('glitcher'), /assets\/kaimon\/glitcher\.webp/);
  assert.match(spinHTML('harbor-bell', { label: 'The Harbor Bell' }), /^<button.*assets\/ui\/icons\/bell\.webp/);
  for (const n of ['mossyshark', 'glitcher', 'harbor-bell']) assert.ok(!spinHTML(n).includes('assets/spin/'), 'the strip is not asked for yet');
  const K = await import('../js/ui/kaiSpin.js'), { byId } = await import('../js/data/creatures.js');
  for (const id of ['mossyshark', 'glitcher']) {
    assert.match(K.spinArt(byId(id)), new RegExp(`data-spin="${id}"`));
    assert.ok(!K.spinArt(byId(id), { shiny: true }).includes('sp3')); assert.match(K.spinArt(byId(id), { shiny: true }), /shiny/);
  }
  assert.ok(!K.spinArt(byId('kaimo')).includes('sp3'));
  K.catchTurn(null, byId('glitcher')); K.turnOnCard(null, byId('glitcher')).destroy(); // nothing there is fine
});
