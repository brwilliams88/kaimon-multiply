// The music: every tune adds up and sounds right by the numbers, and each screen gets
// the tune of the land the trainer is in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.document ??= { addEventListener() {}, removeEventListener() {}, querySelector: () => null, visibilityState: 'visible' };
const { TRACKS } = await import('../js/core/scores.js');
const { checkAll, checkTrack, midi, KEYS } = await import('../tools/check-music.mjs');
const M = await import('../js/core/music.js');
const wanted = () => M.musicStatus().wanted;

test('every tune: bars add up, notes in the scale, no clashes on strong beats, the loop leads home', () => {
  assert.deepEqual(checkAll(), []);
  assert.deepEqual(M.MUSIC_TRACKS, ['menu', 'party', 'duet', 'battle', 'boss', 'harbor', 'boss2', 'mystery']);
});

test('the checker hears a wrong note, a clash, a short bar and a bad loop', () => {
  const T = TRACKS.harbor, swap = (i, n) => ({ ...T, lead: T.lead.map((x, k) => (k === i ? n : x)) });
  const finds = (t, re) => assert.match(checkTrack('harbor', t).join('\n'), re);
  finds(swap(0, 'G#4'), /outside the scale/);
  finds(swap(0, 'A#4'), /rubs against the chord/);
  finds({ ...T, stabs: T.stabs.map((c) => ['E3', ...c]), roots: T.roots.map(() => 'E2') }, /clashes with the root/);
  finds({ ...T, lead: T.lead.slice(1) }, /not 32 bars of 16/);
  finds({ ...T, roots: [...T.roots.slice(0, -1), 'E2'] }, /does not lead to the first/);
  assert.ok(checkTrack('new', T, null).length);
  for (const k of Object.values(KEYS)) for (const why of Object.values(k.extra || {})) assert.ok(why.length > 5);
});

test('Dividia plays the Kaimon theme in a new place', () => {
  const bar = (t, b) => TRACKS[t].lead.slice((b - 1) * 16, b * 16).filter((n) => n !== '.' && n !== '-');
  assert.deepEqual(bar('harbor', 1).map(midi), bar('menu', 1).map((n) => midi(n) - 7)); // the same opening, in F
  assert.deepEqual(bar('harbor', 12), bar('menu', 1)); // and once at the menu's own pitch
  assert.equal(TRACKS.harbor.bpm, TRACKS.menu.bpm); // one pulse, so they blend on the beat
  assert.ok(TRACKS.harbor.roots.length >= 16);
  // Papa's second gym: the boss tune's opening notes, each one twice as long.
  const long = (L) => { const out = []; L.forEach((n, i) => { if (n !== '.' && n !== '-') { let k = 1; while (L[i + k] === '.') k++; out.push([n, k]); } }); return out; };
  assert.deepEqual(long(TRACKS.boss2.lead.slice(0, 32)), long(TRACKS.boss.lead.slice(0, 16)).map(([n, k]) => [n, k * 2]));
  // The secret island: the theme without its last note, until bar 10 brings it.
  assert.deepEqual(bar('mystery', 1), bar('menu', 1).slice(0, 5));
  assert.deepEqual(bar('mystery', 10), bar('menu', 1).slice(5));
});

test('each screen gets the tune of the land the trainer is in', () => {
  for (const s of ['home', 'kaidex', 'trainer', 'coop']) {
    M.musicFor(s, true, { land: 'mul' }); assert.equal(wanted(), 'menu', s);
    M.musicFor(s, true, { land: 'div' }); assert.equal(wanted(), 'harbor', s);
  }
  for (const s of ['welcome', 'newTrainer', 'meetPartner']) { M.musicFor(s, true, { land: 'div' }); assert.equal(wanted(), 'menu', s); }
  M.musicFor('home'); assert.equal(wanted(), 'menu');
  M.musicFor('coopCatch', true, { land: 'div' }); assert.equal(wanted(), 'party');
});

test('moving to another land changes the tune, but only on screens that play it', () => {
  M.musicFor('home', true, { land: 'mul' });
  M.landMusic('div'); assert.equal(wanted(), 'harbor');
  M.landMusic('mul', { ferry: true }); assert.equal(wanted(), 'menu');
  for (const s of ['play', 'grownups', 'battle', 'lightning']) { M.musicFor(s, true, { land: 'mul' }); M.landMusic('div'); assert.equal(wanted(), null, s); }
  M.musicFor('welcome', true, { land: 'mul' }); M.landMusic('div'); assert.equal(wanted(), 'menu');
  M.musicFor('home', false, { land: 'mul' }); M.landMusic('div'); assert.equal(wanted(), null); // Music is off in Grown-ups
});

test('the mystery tune plays on the Isle of X, and its cards stay quiet', () => {
  for (const land of ['mul', 'div']) { M.musicFor('isle', true, { land }); M.landMusic('div'); assert.equal(wanted(), 'mystery'); }
  M.musicFor('isleRun'); assert.equal(wanted(), null);
  M.musicFor('isle'); M.musicFor('isle', false); assert.equal(wanted(), null);
});
