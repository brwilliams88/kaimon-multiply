// The music while the game is played, with a stand-in for the browser's audio engine and
// clock: one tune at a time, no needless restarts, and silence for a spoken answer.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

let now = 0, tick = null, micOn = false;
const listeners = {};
globalThis.document = { addEventListener(k, f) { (listeners[k] ||= []).push(f); }, removeEventListener() {}, visibilityState: 'visible', querySelector: (q) => (q === '[data-mic].mode-on' && micOn ? {} : null) };
await import('../tools/music-load.mjs');
let made = 0;
class Live extends globalThis.OfflineAudioContext {
  constructor() { super(1, 1, 44100); this.state = 'running'; Object.defineProperty(this, 'currentTime', { get: () => now }); }
  // Fades arrive at once here, so a level can be read back.
  param() { const p = super.param(); for (const k of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime']) p[k] = (v) => { p.value = v; return p; }; return p; }
  source(kind) { made++; return super.source(kind); }
  resume() { return Promise.resolve(); }
  close() { this.state = 'closed'; }
}
globalThis.window = { AudioContext: Live, __noSfxPrerender: true };
const setInt = globalThis.setInterval, clearInt = globalThis.clearInterval;
globalThis.setInterval = (f, ms) => { if (ms !== 25) return setInt(f, ms); tick = f; return 25; };
globalThis.clearInterval = (id) => { if (id === 25) tick = null; else clearInt(id); };
const S = await import('../js/core/sound.js');
const M = await import('../js/core/music.js');
const run = (secs) => { for (let k = 0; k < secs * 40; k++) { now += 0.025; tick?.(); } };
const st = () => M.musicStatus();
if (performance.now() < 400) await new Promise((r) => setTimeout(r, 400 - performance.now())); // sound.js counts the first moment as the mic letting go
beforeEach(() => { micOn = false; S.setSound(true); S.unlock(); M.stopMusic(0.1); run(1); });

test('practice, next round, gym, home: always one tune, and the same place never starts over', () => {
  M.musicFor('home', true, { land: 'div' }); run(2);
  M.musicFor('play', true, { land: 'div', type: 'frost' });
  assert.deepEqual([st().playing, st().types, st().fading], [['lagoon'], ['frost'], ['harbor']]);
  run(3);
  assert.deepEqual([st().playing, st().fading], [['lagoon'], []]);
  made = 0; M.musicFor('play', true, { land: 'div', type: 'frost' }); run(0.1); // Play again
  assert.deepEqual([st().playing, st().fading], [['lagoon'], []]); // nothing faded out, so nothing started over
  M.musicFor('play', true, { land: 'div', type: 'metal' }); run(2); // another place in the same land
  assert.deepEqual([st().playing, st().types, st().fading], [['lagoon'], ['metal'], []]);
  // Straight from the results to a gym: the tune goes on until Battle!
  M.musicFor('battle', true, { land: 'div', kind: 'champ' }); M.battlePlace({ land: 'div', type: 'metal' }); run(1);
  assert.deepEqual(st().playing, ['lagoon']);
  M.startMusic(); run(2);
  assert.deepEqual([st().playing, st().types, st().fading], [['battle2'], ['metal'], []]);
  M.setPinch(true); assert.equal(st().pinch, true);
  M.stopMusic(0.25); run(1); assert.deepEqual(st().playing, []);
  M.musicFor('home', true, { land: 'div' }); run(2);
  assert.deepEqual([st().playing, st().fading], [['harbor'], []]);
});

test('hurried taps never leave two tunes playing', () => {
  for (let k = 0; k < 6; k++) {
    M.musicFor('play', true, { land: 'mul', type: ['leaf', 'water', 'fire'][k % 3] }); run(0.1);
    M.musicFor('home', true, { land: 'mul' }); run(0.1);
    assert.equal(st().playing.length, 1);
  }
  run(2);
  assert.deepEqual([st().playing, st().fading], [['menu'], []]);
});

test('a wild battle keeps the practice tune, with drums, and hands it back', () => {
  M.musicFor('play', true, { land: 'mul', type: 'leaf' }); run(1);
  M.setHot(true); assert.equal(st().hot, true);
  M.setPinch(true); assert.equal(st().pinch, false, 'only a battle theme gets faster');
  M.setHot(false); run(1);
  assert.deepEqual([st().playing, st().types, st().hot, st().fading], [['trail'], ['leaf'], false, []]);
});

test('Mic mode: silent under cards, low in a battle, and back after', () => {
  M.musicFor('play', true, { land: 'mul', type: 'leaf' }); run(1);
  assert.equal(st().duck, 1);
  micOn = true; run(0.1); assert.equal(st().duck, 0);
  made = 0; run(3); assert.equal(made, 0, 'not one note is made while it is silent');
  micOn = false; run(1); assert.equal(st().duck, 1); assert.ok(made > 0);
  M.musicFor('isle'); run(1); M.musicFor('isleRun'); micOn = true; run(1); assert.equal(st().duck, 0);
  M.battlePlace({ land: 'div', type: 'water' }); M.startMusic(); run(2); assert.equal(st().duck, 0.12);
});

test('the Sound switch and the Music switch stop it, and Sound brings back the same place', async () => {
  M.musicFor('play', true, { land: 'div', type: 'frost' }); run(1);
  S.setSound(false); run(1); assert.deepEqual([st().playing, st().fading], [[], []]);
  S.setSound(true); await new Promise((r) => setTimeout(r, 5)); run(1);
  assert.deepEqual([st().playing, st().types], [['lagoon'], ['frost']]);
  M.musicFor('play', false, { land: 'div', type: 'frost' }); run(1); assert.deepEqual([st().playing, st().wanted], [[], null]);
});

test('Gym Rush: plain until a gym says where it is, then that gym\'s own battle music', () => {
  M.battlePlace({ land: 'div', type: 'fire' });
  M.musicFor('coopRush', true, { land: 'div' }); run(1); assert.deepEqual(st().playing, ['duet']);
  M.startMusic(undefined); run(2); assert.deepEqual([st().playing, st().types], [['battle'], [null]]);
  M.startMusic('duet'); run(2); M.battlePlace({ land: 'div', type: 'frost' });
  M.startMusic(undefined); run(2); assert.deepEqual([st().playing, st().types], [['battle2'], ['frost']]);
  M.startMusic('boss2'); run(2); assert.deepEqual(st().playing, ['boss2']);
});

test('the cave plays on, softer, under its cards', () => {
  M.musicFor('isle'); run(2); const loud = st().levels.mystery;
  M.musicFor('isleRun'); run(2);
  assert.deepEqual([st().playing, st().fading], [['mystery'], []]);
  assert.ok(st().levels.mystery < loud * 0.7, `${st().levels.mystery} after ${loud}`);
  M.musicFor('isle'); run(2); assert.equal(st().levels.mystery, loud);
});
