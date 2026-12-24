// Unit tests for the holo card's rules (js/ui/holo.js). The moving parts need a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { SPECIES, byId } from '../js/data/creatures.js';
import { drawnArt, drawnName, CREDITS_ON, MAX_TILT, creditLine, foilFor, holoCardHTML, kidLine, pointOn, sketchKey, sketchSrc, tiltFor, typesOf } from '../js/ui/holo.js';

globalThis.document = { baseURI: 'http://localhost/' };

test('foil: rainbow only for shiny, Mega, legendary and mythic cards', () => {
  const kaizo = byId('kaimo');
  assert.equal(foilFor(kaizo), 'light');
  assert.equal(foilFor(kaizo, { shiny: true }), 'rainbow');
  assert.equal(foilFor(byId('kaizenith'), { mega: true }), 'rainbow');
  assert.equal(foilFor(byId('multiplix')), 'rainbow');
  assert.equal(foilFor(byId('mythic')), 'rainbow');
  assert.equal(foilFor(byId('mythic'), { mode: 'seen' }), 'light'); // a silhouette gives nothing away
});

test('tilt stays inside the limit and faces the finger', () => {
  const r = { left: 100, top: 100, width: 200, height: 280 };
  assert.deepEqual(tiltFor(pointOn(r, 200, 240)), { rx: 0, ry: 0 });
  const far = tiltFor(pointOn(r, 9999, -9999));
  assert.deepEqual(far, { rx: MAX_TILT, ry: MAX_TILT });
  assert.ok(MAX_TILT >= 10 && MAX_TILT <= 14);
});

test('two types and drawings: species fields win over the stand-ins', () => {
  assert.deepEqual(typesOf({ type: 'leaf' }), ['leaf']);
  assert.deepEqual(typesOf({ type: 'leaf', types: ['leaf', 'dragon'] }), ['leaf', 'dragon']);
  assert.equal(sketchKey(byId('kaimo')), null);
  assert.equal(sketchKey({ id: 'mythic', sketch: 'other' }), 'other');
  for (const id of ['mythic', 'kairos', 'slipocroc', 'octobuddy', 'xybuddy']) assert.ok(existsSync(new URL('../' + sketchSrc(sketchKey(byId(id))), import.meta.url)), id);
});

test('a kid\'s name shows only when credits are on', () => {
  const s = { id: 'x', drawnBy: 'Sam' };
  assert.equal(CREDITS_ON, true);
  assert.equal(creditLine(s), 'Drawn by Sam');
  assert.equal(creditLine(s, false), 'A kid drew this one');
  assert.equal(creditLine(s, true), 'Drawn by Sam');
  assert.equal(creditLine({ id: 'x' }, true), 'A kid drew this one');
});

test('the kid mark and line: only on Kaimon a kid drew, and only once caught', () => {
  assert.match(holoCardHTML(byId('octobuddy')), /holo-kid/);
  assert.doesNotMatch(holoCardHTML(byId('octobuddy'), { mode: 'seen' }), /holo-kid/);
  assert.doesNotMatch(holoCardHTML(byId('kaimo')), /holo-kid/);
  assert.equal(kidLine(byId('xybuddy')), 'A kid named Maxwell drew this Kaimon! Flip its Kaidex card to see the drawing.');
  assert.equal(kidLine(byId('kaimo')), '');
});

test('Sebby drew Mega Octobuddy: the drawing goes with that name and picture', () => {
  const s = byId('octobuddy');
  assert.equal(drawnName(s), 'Mega Octobuddy');
  assert.match(drawnArt(s), /assets\/kaimon\/mega\/octobuddy\.webp/);
  assert.match(kidLine(s), /^A kid named Sebby drew its Mega form, Mega Octobuddy!/);
  for (const x of SPECIES.filter((k) => k.sketch && k.id !== 'octobuddy')) { assert.equal(drawnName(x), x.name); assert.doesNotMatch(drawnArt(x), /mega/); }
});

test('every Kaimon makes a card, and only a card with a back can flip', () => {
  for (const s of SPECIES) assert.match(holoCardHTML(s), /holo-front/);
  assert.ok(!holoCardHTML(SPECIES[0], { mode: 'seen' }).includes('holo-back'));
  assert.ok(holoCardHTML(SPECIES[0], { back: '<p>hi</p>' }).includes('holo-back'));
});
