// Music: original looping themes played by the browser's synth. No audio files,
// so it works offline and costs nothing. Kaimon core: any game can use it.
//   menu   - the Kaimon theme: a light, bouncy loop for the title and Multara (C major)
//   harbor - Dividia: the same theme on an island trip, steel pan and shaker (F major)
//   trail  - practice cards in Multara: a calm walk, kalimba and broken chords (C major)
//   lagoon - practice cards in Dividia: a slow 6/8 sway, ocarina and harp (G major)
//   battle - the fast, heroic battle theme of Multara's gyms (A minor, the same key family)
//   battle2 - the gyms of Dividia: a tune of its own, just as brave (E minor into G major)
//   boss   - Papa's Gym: a big, stompy villain march for Boss Papa (A minor)
//   boss2  - his second gym, in Dividia: the same march in half time (A minor)
//   mystery - a quiet, curious loop for the Isle of X and its cave
// Home, the Kaidex and the trainer screen play the tune of the land the trainer is in
// (landMusic below). Under practice cards the music is low and leaves room to think, and each
// place plays its land's tune with a flavor of its own (flavors.js: key, sounds, drums, pace).
// Gyms get a lighter touch of the same flavor. Screens crossfade into each other. The music
// follows the in-app Sound and Music switches, ducks while the mic listens, pauses in the
// background, and never starts without a tap (iPhone rule). With Mic mode on, the music under
// cards goes silent, so spoken answers are heard as well as they always were.
import { audioCtx, unlock, soundOn, onSoundChange, micBusy, hz } from './sound.js';
import { TRACKS } from './scores.js';
import { tuneFor, flavorOf, isPlaced } from './flavors.js';

export const MUSIC_TRACKS = Object.keys(TRACKS);

// The tunes for walking around. They keep one tempo, so one can melt into the other
// on the beat, without the short hush that sits between two other tracks.
const LAND_TUNES = { mul: 'menu', div: 'harbor' };
const isHomeTune = (track) => track === 'menu' || track === 'harbor';
const landTune = (land) => LAND_TUNES[land] || 'menu';
const CARD_TUNES = { mul: 'trail', div: 'lagoon' };
const cardTune = (land) => CARD_TUNES[land] || 'trail';
const isBattleTune = (track) => ['battle', 'battle2', 'boss', 'boss2'].includes(track);

// Every fade. Smooth: both tunes stay warm in the middle (0.7 each, equal power).
// Otherwise one dips out before the next swells in.
function ramp(gain, from, to, at, secs, smooth) {
  gain.setValueAtTime(Math.max(from, 0.0001), at);
  if (!smooth) { gain.exponentialRampToValueAtTime(Math.max(to, 0.0001), at + secs); return; }
  gain.linearRampToValueAtTime(Math.max(from, to) * 0.707, at + secs / 2);
  gain.linearRampToValueAtTime(Math.max(to, 0.0001), at + secs);
}

// ---------- the sound of it ----------
// Shared nodes per audio engine: everything goes through a duck (for the mic) and
// a gentle compressor that glues the parts together.
function makeGraph(ctx) {
  const duck = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.2;
  const meter = ctx.createAnalyser();
  meter.fftSize = 512;
  duck.connect(comp).connect(ctx.destination);
  comp.connect(meter);
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0);
  let s = 7;
  for (let i = 0; i < d.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = s / 2147483648 - 1; }
  return { ctx, duck, comp, meter, noise, duckTo: 1 };
}

// One playing track: its own fade (for crossfades) and an echo for the lead.
// type: the flavor of a place. level: a quieter copy of the same tune (the Isle's cards).
function makePlayer(g, track, at, fadeIn, smooth = false, { type = null, level = 1, hot = false } = {}) {
  const { ctx } = g;
  const { T, F, type: flavor } = tuneFor(track, type);
  const out = ctx.createGain();
  out.gain.value = 0.0001; // silent until its fade begins, even if that is a moment away
  ramp(out.gain, 0, T.vol * level, at, Math.max(0.05, fadeIn), smooth);
  out.connect(g.duck);
  const send = ctx.createGain(); send.gain.value = 0.22;
  const delay = ctx.createDelay(1); delay.delayTime.value = (60 / T.bpm) * 0.75; // a dotted 8th
  const fb = ctx.createGain(); fb.gain.value = 0.28;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
  send.connect(delay).connect(lp).connect(fb).connect(delay);
  lp.connect(out);
  const pan = (v) => { if (!ctx.createStereoPanner) return out; const pn = ctx.createStereoPanner(); pn.pan.value = v; pn.connect(out); return pn; };
  const sides = T.leadB || track === 'party' ? { l: pan(-0.6), r: pan(0.6) } : null;
  const nodes = [out, send, delay, fb, lp, ...(sides ? [sides.l, sides.r] : [])];
  return { g, ctx, track, T, F, type: flavor, level, hot, out, send, sides, nodes, step: 0, next: at, until: Infinity, pinch: false, lift: false };
}

// Every gain below starts closed. Left at 1, a sound could let one loud sample out in the
// instant before its fade begins, which is a click.
function tone(pl, type, f, t, dur, vol, o = {}) {
  if (pl.lift) f *= LIFT;
  const { ctx } = pl;
  const osc = ctx.createOscillator(), gn = ctx.createGain();
  osc.type = type; gn.gain.value = 0;
  osc.frequency.setValueAtTime(f, t);
  if (o.detune) osc.detune.setValueAtTime(o.detune, t);
  const a = o.a || 0.008;
  gn.gain.setValueAtTime(0.0001, t);
  gn.gain.exponentialRampToValueAtTime(vol, t + a);
  if (o.hold) gn.gain.setValueAtTime(vol, t + Math.max(a, dur - 0.06));
  gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let head = osc;
  if (o.cut) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = o.cut; lp.Q.value = o.q || 0.7; head = osc.connect(lp); }
  head.connect(gn);
  gn.connect(o.to || pl.out);
  if (o.echo) gn.connect(pl.send);
  osc.start(t); osc.stop(t + dur + 0.05);
  osc.onended = () => gn.disconnect(); // let go of it at once: old iPads play for a long time
}
// A soft mallet: a sine with a quick bright "tick" four times higher.
function mallet(pl, f, t, dur, vol, echo, to) {
  tone(pl, 'sine', f, t, dur, vol, { echo, to });
  tone(pl, 'sine', f * 4, t, Math.min(dur, 0.06), vol * 0.25, { a: 0.002, to });
}
// A steel pan: a round sine whose octave blooms a moment later, with a tiny ping on top.
function pan(pl, f, t, dur, vol, to) {
  tone(pl, 'sine', f, t, dur, vol, { a: 0.006, echo: true, to });
  tone(pl, 'sine', f * 2, t, dur * 0.8, vol * 0.34, { a: 0.03, detune: 4, to });
  tone(pl, 'sine', f * 3, t, Math.min(dur, 0.12), vol * 0.1, { a: 0.004, to });
}
function drum(pl, kind, t, vol = 1) {
  const { ctx, g } = pl;
  if (kind === 'conga') { tone(pl, 'sine', 232, t, 0.16, 0.09 * vol, { a: 0.003 }); tone(pl, 'sine', 345, t, 0.05, 0.03 * vol, { a: 0.002 }); return; }
  if (kind === 'shaker') { // beads in a gourd: a soft swish, no click
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), gn = ctx.createGain();
    gn.gain.value = 0; src.buffer = g.noise; f.type = 'bandpass'; f.frequency.value = 5200; f.Q.value = 0.9;
    gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(0.06 * vol, t + 0.018); gn.gain.exponentialRampToValueAtTime(0.0005, t + 0.075);
    src.connect(f).connect(gn).connect(pl.out);
    src.start(t, Math.random() * 0.5); src.stop(t + 0.09);
    src.onended = () => gn.disconnect();
    return;
  }
  if (kind === 'wood') return tone(pl, 'sine', 920, t, 0.06, 0.075 * vol, { a: 0.002 });
  if (kind === 'tick') return tone(pl, 'triangle', 2600, t, 0.03, 0.03 * vol, { a: 0.001 });
  if (kind === 'clank') { tone(pl, 'sine', 1187, t, 0.14, 0.028 * vol, { a: 0.002 }); tone(pl, 'sine', 1933, t, 0.09, 0.018 * vol, { a: 0.002 }); return; }
  if (kind === 'kick' || kind === 'tom') {
    const o = ctx.createOscillator(), gn = ctx.createGain(), tom = kind === 'tom';
    gn.gain.value = 0;
    o.frequency.setValueAtTime(tom ? 190 : 150, t); o.frequency.exponentialRampToValueAtTime(tom ? 95 : 45, t + 0.12);
    gn.gain.setValueAtTime((tom ? 0.3 : 0.55) * vol, t); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(gn).connect(pl.out); o.start(t); o.stop(t + 0.22);
    o.onended = () => gn.disconnect();
    return;
  }
  const hits = kind === 'clap' ? [0, 0.012, 0.024] : [0];
  for (const dt of hits) {
    const src = ctx.createBufferSource(); src.buffer = g.noise;
    const f = ctx.createBiquadFilter(), gn = ctx.createGain();
    gn.gain.value = 0;
    f.type = kind === 'hat' || kind === 'open' ? 'highpass' : 'bandpass';
    f.frequency.value = kind === 'hat' || kind === 'open' ? 7000 : kind === 'clap' ? 1300 : 1800;
    const dur = kind === 'hat' ? 0.04 : kind === 'open' ? 0.12 : kind === 'clap' ? 0.1 : 0.14;
    const lv = (kind === 'hat' ? 0.07 : kind === 'open' ? 0.06 : kind === 'clap' ? 0.16 : 0.22) * vol;
    gn.gain.setValueAtTime(lv, t + dt); gn.gain.exponentialRampToValueAtTime(0.001, t + dt + dur);
    src.connect(f).connect(gn).connect(pl.out);
    src.start(t + dt, Math.random() * 0.5); src.stop(t + dt + dur + 0.02);
    src.onended = () => gn.disconnect();
  }
}

// ---------- under the cards, and the touch of a place ----------
// The sounds that can play the tune (LEADS) and the broken chords (ARPS). One or two voices
// each, so a practice round is lighter work than a battle.
const LEADS = {
  kalimba: (pl, f, t, d, v) => mallet(pl, f, t, Math.min(d * 1.5, 1.3), v, true),
  ocarina: (pl, f, t, d, v) => { tone(pl, 'sine', f, t, d * 1.1, v * 0.52, { a: 0.05, hold: d > 0.4, echo: true }); tone(pl, 'triangle', f, t, d * 0.8, v * 0.12, { a: 0.07 }); },
  wood: (pl, f, t, d, v) => { tone(pl, 'triangle', f, t, Math.min(d * 1.2, 0.5), v, { a: 0.004, cut: 2600, echo: true }); tone(pl, 'sine', f * 2, t, 0.09, v * 0.3, { a: 0.002 }); },
  pan: (pl, f, t, d, v) => pan(pl, f, t, Math.min(d * 1.5, 1.2), v),
  reed: (pl, f, t, d, v) => { tone(pl, 'triangle', f * 0.8909, t, 0.07, v * 0.5, { a: 0.006 }); tone(pl, 'sawtooth', f, t + 0.05, d * 0.95, v * 0.5, { a: 0.03, cut: 1500, hold: d > 0.3, echo: true }); },
  whistle: (pl, f, t, d, v) => { tone(pl, 'sine', f, t, d * 1.15, v * 0.5, { a: 0.08, hold: d > 0.4, echo: true }); tone(pl, 'sine', f * 2, t, d, v * 0.07, { a: 0.12, detune: 6 }); },
  chip: (pl, f, t, d, v) => { tone(pl, 'square', f, t, Math.min(d * 0.7, 0.3), v * 0.42, { a: 0.004, cut: 2400, echo: true }); tone(pl, 'sine', f * 2, t, 0.08, v * 0.3, { a: 0.002 }); },
  bars: (pl, f, t, d, v) => { tone(pl, 'sine', f, t, Math.min(d * 1.3, 0.9), v, { a: 0.004, echo: true }); tone(pl, 'triangle', f / 2, t, Math.min(d, 0.5), v * 0.5, { a: 0.004 }); tone(pl, 'sine', f * 4, t, 0.05, v * 0.3, { a: 0.002 }); },
  glass: (pl, f, t, d, v) => { tone(pl, 'sine', f, t, Math.min(d * 2, 1.9), v, { a: 0.004, echo: true }); tone(pl, 'sine', f * 2.76, t, 0.35, v * 0.2, { a: 0.002, echo: true }); },
  tine: (pl, f, t, d, v) => { tone(pl, 'triangle', f, t, Math.min(d, 0.5), v, { a: 0.003, echo: true }); tone(pl, 'sine', f * 3, t, 0.16, v * 0.32, { a: 0.002 }); },
  clarinet: (pl, f, t, d, v) => tone(pl, 'square', f, t, d * 1.02, v * 0.36, { a: 0.045, cut: 950, hold: d > 0.3, echo: true }),
  star: (pl, f, t, d, v) => { tone(pl, 'sine', f, t, Math.min(d * 1.8, 2), v * 0.62, { a: 0.07, detune: -6, echo: true }); tone(pl, 'sine', f, t, Math.min(d * 1.8, 2), v * 0.62, { a: 0.1, detune: 7 }); },
};
const ARPS = {
  pluck: (pl, f, t, sl, v) => tone(pl, 'triangle', f, t, sl * 2.6, v, { a: 0.004 }),
  harp: (pl, f, t, sl, v) => tone(pl, 'triangle', f, t, sl * 4.5, v * 0.9, { a: 0.005 }),
  gut: (pl, f, t, sl, v) => tone(pl, 'triangle', f, t, sl * 1.7, v * 1.15, { a: 0.003, cut: 1500 }),
  drop: (pl, f, t, sl, v) => tone(pl, 'sine', f, t, sl * 2.4, v * 1.1, { a: 0.004, echo: true }),
  blip: (pl, f, t, sl, v) => tone(pl, 'square', f, t, sl * 0.7, v * 0.4, { a: 0.003, cut: 1900 }),
  mallet: (pl, f, t, sl, v) => mallet(pl, f, t, sl * 3, v * 1.2),
  ice: (pl, f, t, sl, v) => tone(pl, 'sine', f * 2, t, sl * 3.5, v * 0.75, { a: 0.006, echo: true }),
  tick: (pl, f, t, sl, v) => tone(pl, 'triangle', f, t, sl * 0.9, v * 1.1, { a: 0.002 }),
};
// One small thing that belongs to a kind of place. c: the chord. half: the middle of the bar.
// The same touch is in the place's practice tune and, a little louder, in its gym.
const TOUCHES = {
  leaf: (pl, { s, bar, N, t, c }, k) => { if (bar % 4 === 3 && (s === N - 5 || s === N - 4 || s === N - 2)) tone(pl, 'sine', c[s === N - 4 ? 0 : 2] * (s === N - 4 ? 8 : 4), t, 0.09, 0.016 * k, { a: 0.01, echo: true }); }, // a bird
  water: (pl, { s, bar, N, t, c }, k) => { const j = [N - 6, N - 4, N - 2].indexOf(s); if (bar % 2 && j >= 0) tone(pl, 'sine', c[j] * 4, t, 0.16, 0.014 * k, { a: 0.003, echo: true }); }, // drips
  fire: (pl, { s, bar, N, t }, k) => { if (s === N - 2 || (bar % 2 && s === N - 3)) drum(pl, 'tom', t, 0.28 * k); }, // a drum far off
  wind: (pl, { s, bar, t, sl }, k) => { if (s === 0 && bar % 4 === 0) gust(pl, t, sl * 20, 0.016 * k); },
  spark: (pl, { s, bar, N, t, c }, k) => { if (bar % 4 === 2 && s >= N - 4) tone(pl, 'square', c[s % 3] * 4, t, 0.04, 0.006 * k, { a: 0.002, echo: true }); }, // a crackle
  stone: (pl, { s, bar, half, t, c }, k) => { if (bar % 2 && s === half) { tone(pl, 'sine', c[0], t, 0.35, 0.03 * k, { a: 0.003, echo: true }); drum(pl, 'wood', t, 0.35 * k); } }, // a pebble in a cave
  frost: (pl, { s, bar, t, c }, k) => { if (bar % 2 && (s === 2 || s === 4 || s === 6)) tone(pl, 'sine', c[2 - (s - 2) / 2] * 4, t, 0.6, 0.011 * k, { a: 0.004, echo: true }); }, // light on ice
  metal: (pl, { s, bar, half, t }, k) => { if (bar % 4 === 3 && (s === half || s === half + 2)) drum(pl, 'clank', t, 0.35 * k); },
  shadow: (pl, { s, bar, half, t, c, sl }, k) => { if (bar % 4 === 1 && s === half) tone(pl, 'sine', c[1] * 2, t, sl * 7, 0.016 * k, { a: 0.2, echo: true }); }, // an owl
  cosmic: (pl, { s, bar, N, t, c }, k) => { const j = [N - 8, N - 6, N - 4, N - 2].indexOf(s); if (bar % 4 === 3 && j >= 0) tone(pl, 'sine', c[j % 3] * (j === 3 ? 8 : 4), t, 0.5, 0.01 * k, { a: 0.004, echo: true }); }, // a shooting star
};
// A soft chord that lasts the bar: its notes share one fade, which saves nodes.
function held(pl, notes, t, dur, vol) {
  const { ctx } = pl, gn = ctx.createGain();
  gn.gain.value = 0;
  gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(vol, t + 0.3);
  gn.gain.setValueAtTime(vol, t + dur * 0.8); gn.gain.linearRampToValueAtTime(0.0001, t + dur + 0.1);
  gn.connect(pl.out);
  notes.forEach((f, k) => {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(f, t);
    o.connect(gn); o.start(t); o.stop(t + dur + 0.12);
    if (!k) o.onended = () => gn.disconnect();
  });
}
function gust(pl, t, dur, vol) {
  const { ctx, g } = pl, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), gn = ctx.createGain();
  gn.gain.value = 0; src.buffer = g.noise; src.loop = true; f.type = 'bandpass'; f.Q.value = 1.6;
  f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(1300, t + dur * 0.5); f.frequency.linearRampToValueAtTime(600, t + dur);
  gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(vol, t + dur * 0.5); gn.gain.linearRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(gn).connect(pl.out);
  src.start(t); src.stop(t + dur + 0.05);
  src.onended = () => gn.disconnect();
}
// A drum line: one digit a step, 0 to 9, and shorter lines repeat.
function beats(pl, lines, s, t, k = 1) {
  for (const kind in lines) { const v = +lines[kind][s % lines[kind].length]; if (v) drum(pl, kind, t, (v / 9) * k); }
}
// How long a bass note holds: until the next mark in its line (half a bar at most).
const restOf = (line, s) => { let n = 1; while (n < 8 && line[(s + n) % line.length] === '.') n++; return n; };

// Practice cards: trail (16 steps to a bar) and lagoon (12), in the flavor of the place.
// Four parts of 8 bars: the tune; again with a second voice; a part with longer notes and
// fuller chords, the broken chord running backwards and the drums stepping back; and home.
// Every other time round, the first part leaves the tune out and the second voice has it, and
// the longer notes get the second voice too.
function cards(pl, i, t0) {
  const { T, F } = pl, N = T.steps || 16, bars = T.roots.length;
  const bar = Math.floor(i / N) % bars, s = i % N, sl = stepLen(pl), part = Math.floor(bar / 8), again = Math.floor(i / (N * bars)) % 2 === 1;
  const t = t0 + (F.sway && N === 16 ? [0, 0, F.sway, F.sway / 2][s % 4] * sl : 0);
  const root = hz(T.roots[bar]), c = T.stabs[bar].map(hz), rest = again && part === 0, mid = part === 2;
  const n = rest ? null : leadNote(pl, i, T.lead, 14);
  if (n) LEADS[F.lead](pl, n.f, t, sl * n.len, 0.1);
  if (rest || part % 2 || (mid && again)) { const m = leadNote(pl, i, T.inner, 14); if (m) tone(pl, 'sine', m.f, t, sl * m.len, rest ? 0.055 : 0.034, { a: 0.06, echo: rest }); }
  const run = F.run[mid ? (F.run.length - s % F.run.length) % F.run.length : s % F.run.length];
  if (run !== '.') {
    const f = run === '9' ? (T.ninths[bar] ? hz(T.ninths[bar]) : c[1] * 2) : c[run % 3] * (run > 2 ? 2 : 1);
    ARPS[F.arp](pl, f, t, sl, s === 0 ? 0.036 : 0.028);
  }
  const b = F.bass[s % F.bass.length];
  if (b !== '.') {
    const f = root * { R: 1, 5: 1.5, 8: 2 }[b], d = sl * restOf(F.bass, s) * 0.95;
    tone(pl, 'triangle', f, t, d, 0.1, { a: 0.015 }); tone(pl, 'sine', f * 2, t, d * 0.8, 0.026, { a: 0.02 }); // the octave is for phone speakers
  }
  if (s === 0) held(pl, c, t, sl * N, 0.013 * F.pad * (mid ? 1.5 : 1));
  beats(pl, F.beat, s, t, mid ? 0.55 : 0.8);
  TOUCHES[pl.type]?.(pl, { s, bar, N, half: N / 2, t, sl, c }, 1);
  if (pl.hot) { // a wild battle, or the Lightning Round: the same tune on its toes
    if (s % (N / 2) === 0) drum(pl, 'kick', t, 0.32);
    if (s % 4 === 2) drum(pl, 'hat', t, 0.4);
    if (s % 2 === 0) tone(pl, 'triangle', root * (s % 4 === 2 ? 2 : 1), t, sl * 1.3, 0.05);
  }
}

const stepLen = (pl) => 60 / (pl.pinch && pl.T.pinchBpm ? pl.T.pinchBpm : pl.T.bpm) / 4;
function leadNote(pl, i, L = pl.T.lead, most = 8) {
  const tok = L[i % L.length];
  if (tok === '.' || tok === '-') return null;
  let len = 1;
  while (L[(i + len) % L.length] === '.' && len < most) len++;
  return { f: hz(tok), len };
}

// Dividia. The off 16ths come a touch late, which is what makes it sway.
function harbor(pl, i, t0) {
  const T = pl.T, bar = Math.floor(i / 16) % T.roots.length, s = i % 16, sl = stepLen(pl);
  const t = t0 + (s % 2 ? sl * T.swing : 0), part = Math.floor(bar / 8);
  const stab = T.stabs[bar].map(hz), n = leadNote(pl, i);
  if (n) {
    pan(pl, n.f, t, Math.min(sl * n.len * 1.7, 0.95), 0.1);
    // From the second time round, a marimba joins on the chord note under the tune.
    if (part === 1 || part === 3) {
      const under = stab.flatMap((f) => [f, f * 2]).filter((f) => f < n.f / 1.17).sort((a, b) => b - a)[0];
      if (under) mallet(pl, under, t, sl * 2.2, 0.04);
    }
  }
  // The B part: long notes shimmer, the way a pan player rolls them.
  if (part === 2) {
    const L = T.lead, at = i % L.length;
    let back = 0;
    while (L[at - back] === '.' && back < 7) back++;
    if (back >= 2 && L[at - back] !== '.' && L[at - back] !== '-') tone(pl, 'sine', hz(L[at - back]), t, sl * 1.3, 0.022, { echo: true });
  }
  // The walking bass, with a quiet octave so phone speakers hear it.
  if (s % 4 === 0) {
    const b = hz(T.walk[bar][s / 4]);
    tone(pl, 'triangle', b, t, sl * 3.4, s === 0 ? 0.17 : 0.14); tone(pl, 'sine', b * 2, t, sl * 2.6, 0.045);
  }
  // Marimba chords on the skipping beats between.
  if ([3, 6, 11, 14].includes(s)) stab.forEach((f, k) => mallet(pl, f, t + k * 0.008, sl * 1.8, s === 6 || s === 14 ? 0.036 : 0.027));
  drum(pl, 'shaker', t, [0.6, 0.35, 1, 0.45][s % 4]);
  if (s === 0 || s === 8) drum(pl, 'kick', t, 0.34);
  if (s === 6 || s === 14 || (s === 15 && bar % 4 === 3)) drum(pl, 'conga', t, s === 15 ? 0.7 : 1);
}
// The secret island: glass bells, slow broken chords like far lights, a deep soft floor.
function mystery(pl, i, t) {
  const T = pl.T, bar = Math.floor(i / 16) % T.roots.length, s = i % 16, sl = stepLen(pl);
  const root = hz(T.roots[bar]), stab = T.stabs[bar].map(hz), n = leadNote(pl, i);
  if (n) {
    const d = Math.min(sl * n.len * 2, 1.8);
    tone(pl, 'sine', n.f, t, d, 0.085, { a: 0.012, echo: true });
    tone(pl, 'sine', n.f * 2, t, d * 0.6, 0.02, { a: 0.02, detune: 5, echo: true });
  }
  if (s % 2 === 0) tone(pl, 'sine', stab[[0, 2, 1, 3, 2, 1, 3, 2][s / 2]], t, sl * 3, s % 8 === 0 ? 0.04 : 0.028, { a: 0.01, echo: true });
  if (s === 0) {
    tone(pl, 'triangle', root, t, sl * 15, 0.12, { a: 0.12 }); tone(pl, 'sine', root * 2, t, sl * 14, 0.05, { a: 0.2 });
    stab.slice(0, 3).forEach((f) => tone(pl, 'sine', f / 2, t, sl * 15.5, 0.02, { a: 0.5 }));
  }
  if (s === 12 && bar % 2 === 1) tone(pl, 'sine', stab[2] * 4, t, 0.7, 0.007, { echo: true });
}

function schedule(pl, i, t) {
  if (pl.track === 'harbor') return harbor(pl, i, t);
  if (pl.track === 'mystery') return mystery(pl, i, t);
  if (pl.T.inner) return cards(pl, i, t);
  const T = pl.T, bars = T.roots.length;
  const bar = Math.floor(i / 16) % bars, s = i % 16, sl = stepLen(pl);
  const root = hz(T.roots[bar]), stab = T.stabs[bar].map(hz);
  const n = leadNote(pl, i);
  if (pl.track === 'party') {
    // Rolling chord notes, alternating speakers every beat.
    const side = Math.floor(s / 4) % 2 ? pl.sides?.r : pl.sides?.l;
    const arp = [0, 1, 2, 1][s % 4];
    if (s % 2 === 0) mallet(pl, stab[arp] * (s % 8 === 6 ? 2 : 1), t, sl * 2.4, 0.07, false, side);
    if (n) tone(pl, 'sine', n.f, t, Math.min(sl * n.len * 1.4, 1.1), 0.05, { echo: true });
    if (s === 0 || s === 10) { tone(pl, 'triangle', root, t, sl * 3, 0.12); tone(pl, 'sine', root * 2, t, sl * 2, 0.03); }
    if (s === 0) drum(pl, 'kick', t, 0.3);
    if (s === 8) drum(pl, 'clap', t, 0.16);
    if (s % 4 === 2) drum(pl, 'hat', t, 0.3);
    return;
  }
  if (T.leadB) {
    // Left voice: a soft mallet. Right voice: a bright pluck an octave of sparkle up.
    if (n) mallet(pl, n.f, t, Math.min(sl * n.len * 1.6, 0.9), 0.12, true, pl.sides.l);
    const m = leadNote(pl, i, T.leadB);
    if (m) { tone(pl, 'triangle', m.f, t, Math.min(sl * m.len * 1.3, 0.8), 0.07, { echo: true, to: pl.sides.r }); tone(pl, 'sine', m.f * 2, t, Math.min(sl * m.len, 0.4), 0.02, { to: pl.sides.r }); }
    // Bouncy bass on a skip beat, off-beat chords in the middle.
    const bass = { 0: 1, 6: 1, 8: 1.5, 14: 2 }[s];
    if (bass) { tone(pl, 'triangle', root * bass, t, sl * 1.8, T.soft ? 0.11 : 0.15); tone(pl, 'sine', root * bass * 2, t, sl * 1.5, 0.035); }
    if (s % 4 === 2) stab.forEach((f) => tone(pl, 'triangle', f, t, sl * 0.9, T.soft ? 0.014 : 0.022));
    if (T.soft) { if (s % 4 === 2) drum(pl, 'hat', t, 0.35); if (s === 0) drum(pl, 'kick', t, 0.3); return; }
    if (s === 0 || s === 8 || s === 10) drum(pl, 'kick', t, 0.45);
    if (s === 4 || s === 12) drum(pl, 'clap', t, 0.35);
    if (s % 2 === 0) drum(pl, 'hat', t, s % 4 === 2 ? 0.5 : 0.3);
    return;
  }
  if (pl.track === 'menu') {
    if (n) mallet(pl, n.f, t, Math.min(sl * n.len * 1.6, 0.9), 0.12, true);
    // Oom-pah bass with a little pickup, plus a quiet octave so phone speakers hear it.
    const bass = { 0: 1, 4: 1.5, 8: 1, 12: 1.5, 14: 2 }[s];
    if (bass && !(s === 14 && bar % 2 === 0)) { tone(pl, 'triangle', root * bass, t, sl * 1.8, 0.16); tone(pl, 'sine', root * bass * 2, t, sl * 1.5, 0.04); }
    // Bright off-beat chords, like a ukulele.
    if (s % 4 === 2) stab.forEach((f) => tone(pl, 'triangle', f, t, sl * 0.9, 0.024));
    // A twinkle at the top of every other bar.
    if (s === 0 && bar % 2 === 1) tone(pl, 'sine', stab[2] * 4, t, 0.5, 0.012, { echo: true });
    if (s === 0 || s === 8) drum(pl, 'kick', t, 0.45);
    if (s === 4 || s === 12) drum(pl, 'clap', t, 0.35);
    if (s % 2 === 0) drum(pl, 'hat', t, s % 4 === 2 ? 0.5 : 0.3);
    return;
  }
  // The place a gym is in: its own drums and its touch, over the battle theme (flavors.js).
  const F = pl.F;
  if (F) { beats(pl, F.beat, s, t, 0.8); TOUCHES[pl.type]?.(pl, { s, bar, N: 16, half: 8, t, sl, c: stab }, 2); }
  if (pl.track === 'battle') {
    const up = pl.pinch ? 2 : 1, saw = F?.wave === 'sawtooth';
    if (n) {
      tone(pl, F?.wave || 'square', n.f * up, t, sl * n.len * 0.95, F?.wave === 'triangle' ? 0.085 : saw ? 0.05 : 0.045, { cut: F?.cut || (saw ? 3000 : 3600), echo: true });
      tone(pl, 'triangle', n.f * up * 2, t, sl * n.len * 0.6, 0.014);
    }
    if ([1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1][s]) tone(pl, 'sawtooth', root * (s % 4 === 2 ? 2 : 1), t, sl * 0.9, 0.07, { cut: 900 });
    if (s % 4 === 2) stab.forEach((f) => tone(pl, 'triangle', f, t, sl * 0.8, 0.018));
    if ([0, 6, 8, 11].includes(s)) drum(pl, 'kick', t);
    if (s === 4 || s === 12) drum(pl, 'snare', t);
    if (s % 2 === 0 || pl.pinch) drum(pl, 'hat', t);
    if (s === 0 && bar % 4 === 0) drum(pl, 'open', t, 1.4);
    return;
  }
  if (pl.track === 'battle2') {
    // Dividia's gyms: a brassy tune over a bass and drums that skip 3-3-2, with a marimba
    // answering in between. The middle part (G major) opens up: the tune gets a voice below.
    const wide = bar >= 8 && bar < 16;
    if (n) {
      const d = sl * n.len * 0.95, wave = F?.wave || 'sawtooth';
      tone(pl, wave, n.f, t, d, { triangle: 0.095, square: 0.045 }[wave] || 0.05, { cut: F?.cut || 3000, echo: true });
      tone(pl, 'triangle', n.f * 2, t, d * 0.7, pl.pinch ? 0.026 : 0.014);
      if (wide) { const under = stab.flatMap((f) => [f, f * 2]).filter((f) => f < n.f / 1.17).sort((x, y) => y - x)[0]; if (under) tone(pl, 'triangle', under, t, d, 0.04); }
    }
    if ([0, 3, 6, 8, 11, 14].includes(s)) { tone(pl, 'sawtooth', root * (s === 6 || s === 14 ? 2 : 1), t, sl * (s % 8 === 6 ? 1.6 : 2.4), 0.075, { cut: 850 }); if (s % 8 === 0) tone(pl, 'sine', root, t, sl * 2.4, 0.05); }
    if ([2, 5, 10, 13].includes(s)) stab.forEach((f) => tone(pl, 'triangle', f * 2, t, sl * 1.2, 0.015));
    if ([0, 3, 8, 11].includes(s)) drum(pl, 'kick', t, s % 8 ? 0.7 : 1);
    if (s === 4 || s === 12) drum(pl, 'snare', t);
    if (s === 6 || s === 14 || (s === 15 && bar % 4 === 3)) drum(pl, 'conga', t, 1.5);
    if (s % 2 === 0 || pl.pinch) drum(pl, 'hat', t, s % 4 === 2 ? 1.1 : 0.7);
    if (s === 0 && bar % 8 === 0) drum(pl, 'open', t, 1.5);
    return;
  }
  if (pl.track === 'boss2') {
    // Papa's second gym: the same brass, but stomping at half the speed.
    if (n) {
      const d = sl * n.len * 0.94;
      tone(pl, 'sawtooth', n.f, t, d, 0.03, { cut: 2100, echo: true, hold: true });
      tone(pl, 'sawtooth', n.f, t, d, 0.02, { cut: 2100, detune: 9, hold: true });
      tone(pl, 'square', n.f / 2, t, d, 0.014, { cut: 1100, hold: true });
    }
    // A tuba: down, up a fifth, and a quick step back in.
    const bass = { 0: [1, 5], 8: [1.5, 3], 14: [2, 1.6] }[s];
    if (bass) { tone(pl, 'sawtooth', root * bass[0], t, sl * bass[1], 0.08, { cut: 700 }); tone(pl, 'sine', root * bass[0], t, sl * bass[1], 0.08); }
    // The island answers: a cheeky pan on the off beats.
    if (s === 4 || s === 12) stab.forEach((f) => pan(pl, f * 2, t, sl * 1.7, 0.02));
    if (s === 6 && bar % 2) pan(pl, stab[2] * 2, t, sl * 2, 0.026);
    if (s === 0 || s === 3) drum(pl, 'kick', t, s ? 0.45 : 0.75);
    if (s === 8) { drum(pl, 'clap', t, 0.9); drum(pl, 'snare', t, 0.6); }
    if (s === 12) drum(pl, 'open', t);
    if (s % 4 === 0 || pl.pinch) drum(pl, 'hat', t, 0.6);
    if (pl.lift) { // the second half
      if (n) tone(pl, 'square', n.f * 2, t, sl * n.len * 0.9, 0.013, { cut: 3200, echo: true });
      if (s % 4 === 2) tone(pl, 'sawtooth', root * 2, t, sl * 1.4, 0.04, { cut: 800 });
      if (s === 8 || s === 11) drum(pl, 'kick', t, 0.6);
      if (s === 4) drum(pl, 'snare', t, 0.45);
      if (s === 0 && bar % 4 === 0) drum(pl, 'open', t, 1.3);
    }
    return;
  }
  // Boss: Papa's Gym. Brassy lead, stomping four-on-the-floor, power-chord hits.
  if (n) {
    tone(pl, 'sawtooth', n.f, t, sl * n.len * 0.92, 0.03, { cut: 2400, echo: true, hold: true });
    tone(pl, 'sawtooth', n.f, t, sl * n.len * 0.92, 0.02, { cut: 2400, detune: 9, hold: true });
    tone(pl, 'square', n.f / 2, t, sl * n.len * 0.9, 0.012, { cut: 1200 });
  }
  if (s % 2 === 0) { tone(pl, 'sawtooth', root * (s % 4 === 2 ? 2 : 1), t, sl * 1.6, 0.07, { cut: 750 }); tone(pl, 'sine', root, t, sl * 1.6, 0.05); }
  if ([0, 3, 6, 10].includes(s)) stab.forEach((f) => tone(pl, 'sawtooth', f, t, sl * (s === 10 ? 2.5 : 1.4), 0.014, { cut: 1600 }));
  if (s % 4 === 0) drum(pl, 'kick', t);
  if (s === 4 || s === 12) { drum(pl, 'clap', t, 1.1); drum(pl, 'snare', t, 0.6); }
  if (s % 4 === 2) drum(pl, 'open', t);
  else if (s % 2 === 1 || pl.pinch) drum(pl, 'hat', t, 0.6);
}

// ---------- playing it live ----------
let graph = null;
const players = []; // live ones have until === Infinity; the rest are fading out
let wanted = null; // the track this screen wants (it waits for a tap if needed)
let timer = 0;
const DUCK = 0.12; // music level while the mic listens
const FADE = 0.9; // crossfade between screens (s)
const live = () => players.filter((p) => p.until === Infinity);
const micModeOn = () => live().some((p) => !isHomeTune(p.track)) && !!document.querySelector('[data-mic].mode-on');
// How loud the music may be right now. With Mic mode on, a battle's music stays low for the
// whole battle instead of dipping and swelling between answers. Music under cards goes
// silent: it was silent there before 2.1, and being heard right matters more than a tune.
const duckLevel = () => { const mode = micModeOn(); return mode && live().some((p) => p.cards) ? 0 : mode || micBusy() ? DUCK : 1; };

function ensureTimer() {
  if (!timer && players.length && document.visibilityState !== 'hidden') timer = setInterval(tick, 25);
}
function fadeOut(pl, secs, smooth = false) {
  if (pl.until !== Infinity) return;
  const now = pl.ctx.currentTime;
  pl.until = now + secs;
  try {
    const v = pl.out.gain.value;
    pl.out.gain.cancelScheduledValues(now);
    ramp(pl.out.gain, v, 0, now, secs, smooth);
  } catch {}
}
function drop(pl) {
  const i = players.indexOf(pl);
  if (i >= 0) players.splice(i, 1);
  letGo(pl);
}
// Everything, the echo's loop too, so nothing is left running.
const letGo = (pl) => pl.nodes.forEach((n) => { try { n.disconnect(); } catch {} });

// Follow the current audio engine. If it was rebuilt (iPhone, after the mic), the
// live tracks carry on in the new one.
function follow(ctx) {
  if (graph && graph.ctx === ctx) return;
  graph = makeGraph(ctx);
  const keep = live();
  players.splice(0).forEach(letGo);
  for (const k of keep) players.push(Object.assign(makePlayer(graph, k.track, ctx.currentTime + 0.05, 0.3, false, k), { pinch: k.pinch, lift: k.lift, step: k.step, cards: k.cards }));
  graph.duckTo = duckLevel();
  graph.duck.gain.value = graph.duckTo;
}

function tick() {
  const ctx = audioCtx();
  if (!ctx) return;
  follow(ctx);
  if (ctx.state !== 'running') return;
  const now = ctx.currentTime;
  // Duck while the mic listens; back to full volume once it lets go.
  const want = duckLevel();
  if (want !== graph.duckTo) {
    graph.duckTo = want;
    graph.duck.gain.cancelScheduledValues(now);
    graph.duck.gain.setTargetAtTime(want, now, want < 1 ? 0.05 : 0.15);
  }
  for (const pl of [...players]) {
    if (pl.next < now) pl.next = now + 0.05;
    while (pl.next < now + 0.15 && pl.next < pl.until) {
      if (want) schedule(pl, pl.step, pl.next); // silent: keep the place, make no sound
      pl.step++;
      pl.next += stepLen(pl);
    }
    if (now > pl.until + 0.3) drop(pl);
  }
  if (!players.length) { clearInterval(timer); timer = 0; }
}

// The next half beat of a playing track (its 16th notes are booked ahead of time).
function onBeat(pl, from) {
  const at = pl.next + (pl.step % 2) * stepLen(pl);
  return at >= from && at < from + 0.45 ? at : from;
}

// Is this exactly what is asked for? The same tune in another place's flavor is another tune.
const plays = (p, w) => p.track === w.track && p.type === w.type;
// Start a track, crossfading from whatever is playing. Needs an engine made during
// a tap; without one the track waits for the next tap.
//   type: the place's flavor. cards: it plays under cards. level: how loud, 1 as written.
//   hot: with drums on its toes (setHot).
function play(track, fade = FADE, { type = null, cards = false, level = 1, hot = false } = {}) {
  wanted = { track, type: isPlaced(track) ? flavorOf(type) : null, cards, level, hot };
  if (!soundOn()) return;
  const ctx = audioCtx();
  if (!ctx) return;
  follow(ctx);
  const cur = live(), now = ctx.currentTime;
  if (cur.length === 1 && plays(cur[0], wanted)) {
    const pl = cur[0];
    pl.cards = cards; pl.hot = hot;
    if (pl.level !== level) { // the same tune goes on, only louder or softer
      pl.level = level;
      const v = pl.out.gain.value;
      pl.out.gain.cancelScheduledValues(now);
      ramp(pl.out.gain, v, pl.T.vol * level, now, fade);
    }
    return;
  }
  // One land's tune into the other's: a warm blend, and the new one comes in on the beat.
  const smooth = cur.length > 0 && isHomeTune(track) && cur.every((p) => isHomeTune(p.track));
  const at = smooth ? onBeat(cur[0], now + 0.03) : now + 0.03;
  cur.forEach((p) => fadeOut(p, smooth ? fade + at - now : fade, smooth));
  const pl = Object.assign(makePlayer(graph, track, at, cur.length ? fade : 0.5, smooth, wanted), { cards });
  players.push(pl);
  ensureTimer();
  tick();
}
const again = (w, fade) => play(w.track, fade, w); // what a screen asked for, once more

let battleKind = ''; // 'dboss' is Boss Papa at his second gym
let arena = { track: 'battle', type: null }; // the battle theme, and the place it is in
// A battle says where it is (js/ui/battle.js, js/ui/coopRush.js). type: the kind of place, null
// for a battle that isn't anybody's home (the rival, Team Papa, the Pop Quiz).
export function battlePlace({ land = 'mul', type = null } = {}) { arena = { track: land === 'div' ? 'battle2' : 'battle', type }; }
const battleTrack = () => (!document.querySelector('.battle-boss') ? arena.track : battleKind === 'dboss' ? 'boss2' : 'boss');

// startMusic(): the battle theme (Boss Papa's own at his gyms), from a tap.
export function startMusic(track) {
  if (!soundOn()) return;
  unlock();
  play(track || battleTrack(), FADE, track ? {} : { type: arena.type });
}

export function setPinch(on) { live().forEach((p) => { if (isBattleTune(p.track) || !on) p.pinch = on; }); }
// A wild battle in the middle of practice (js/ui/play.js): the place's own tune goes on, with
// drums and a running bass. Nothing stops or starts over for three or four cards.
export function setHot(on) { live().forEach((p) => { if (p.cards && p.T.inner) p.hot = on; }); if (wanted?.cards) wanted.hot = on; }
// The second half at Papa's second gym (finale.js): the same tune, two keys higher, with the
// drums at full speed and the lead doubled an octave up. It lasts as long as that battle's
// music does.
export const LIFT = 2 ** (2 / 12);
export function setLift(on) { live().forEach((p) => { if (p.track === 'boss2') p.lift = on; }); }

export function stopMusic(fade = 0.4) {
  // Turning Sound off keeps the screen's wish, so the music comes back with it.
  if (soundOn()) wanted = null;
  players.forEach((p) => fadeOut(p, fade));
}

// Which music a screen gets. Called on every screen change, with the land the trainer is
// in ('mul' or 'div') and the kind of battle, when there is one.
const TITLE_SCREENS = new Set(['welcome', 'newTrainer', 'meetPartner']); // always the Kaimon theme
const LAND_SCREENS = new Set(['home', 'kaidex', 'trainer', 'coop', 'coopDuo', 'nozomi']); // coop: the same tune as Home, so going in feels seamless
const ISLE_CARDS = 0.55; // the Isle's own tune goes on under its cards, only softer
let inLand = false; // this screen follows the trainer's land
let mixed = false; // practice that isn't in one place: it follows the land too (the bridge arrives in the other one)
// type: the kind of place a practice round is in, when it is in just one (flavors.js).
export function musicFor(screen, allowed = true, { land = 'mul', kind = '', type = null } = {}) {
  battleKind = screen === 'battle' ? kind : '';
  battlePlace(); // plain, until a battle says where it is
  inLand = allowed && LAND_SCREENS.has(screen);
  mixed = allowed && screen === 'play' && !flavorOf(type);
  if (!allowed) return stopMusic(0.3);
  if (TITLE_SCREENS.has(screen)) return play('menu');
  if (inLand) return play(landTune(land));
  // Cards. The same place again is the same tune, going on: a new round never starts it over.
  if (screen === 'play') return play(cardTune(land), FADE, { type, cards: true });
  if (screen === 'lightning') return play(cardTune(land), FADE, { type: 'rush', cards: true, hot: true });
  if (screen === 'nozomiSwim') return play('lagoon', FADE, { type: 'water', cards: true }); // Halfmoon Harbor, where she swims
  if (screen === 'islet') return play('lagoon', FADE, { type: 'water', cards: true }); // the little islands
  if (screen === 'isle') return play('mystery');
  if (screen === 'isleRun') return play('mystery', FADE, { cards: true, level: ISLE_CARDS });
  // Times Two: the land's tune on its setup screens, a calmer tune under Catch Party
  // cards, and the Times Two theme under the Gym Rush scenes (battle starts at VS).
  if (screen === 'coopCatch') return play('party');
  if (screen === 'coopRush') return play('duet'); // the Times Two theme under the gym scenes; battle at VS
  // A battle keeps whatever music it came from through the intro, then crossfades on Start.
  if (screen === 'battle' && live().some((p) => !isBattleTune(p.track))) return;
  stopMusic(0.4);
}

// The trainer moved to another land without leaving the screen. A tab or a swipe is a
// quick change; on the ferry the tunes cross over during the trip. Screens that don't
// play a land's tune (Grown-ups, the welcome) take no notice.
const LAND_FADE = 0.6, FERRY_FADE = 4.2; // the ferry's trip takes 4.8 seconds (SAIL_MS in js/ui/map.js)
export function landMusic(land, { ferry = false } = {}) {
  if (inLand) play(landTune(land), ferry ? FERRY_FADE : LAND_FADE);
  if (mixed) play(cardTune(land), FADE, { cards: true }); // walked across the bridge
}

export const musicPlaying = () => live().length > 0;
export const musicStatus = () => ({
  wanted: wanted?.track ?? null,
  wantedType: wanted?.type ?? null,
  playing: live().map((p) => p.track),
  types: live().map((p) => p.type),
  fading: players.filter((p) => p.until !== Infinity).map((p) => p.track),
  pinch: live().some((p) => p.pinch),
  lift: live().some((p) => p.lift),
  hot: live().some((p) => p.hot),
  duck: graph ? +graph.duck.gain.value.toFixed(3) : null,
  levels: Object.fromEntries(players.map((p) => [p.track + (p.until === Infinity ? '' : '-out'), +p.out.gain.value.toFixed(3)])),
  engine: audioCtx()?.state || 'none',
});
// How loud the music is right now (0 to 1), for tests.
export function musicLevel() {
  if (!graph) return 0;
  const a = new Float32Array(graph.meter.fftSize);
  graph.meter.getFloatTimeDomainData(a);
  let s = 0;
  for (const v of a) s += v * v;
  return Math.sqrt(s / a.length);
}

// A waiting track starts on the next tap (after sound.js has made the engine).
['pointerup', 'touchend', 'keydown', 'click'].forEach((ev) => document.addEventListener(ev, () => {
  if (wanted && soundOn() && !live().some((p) => plays(p, wanted))) setTimeout(() => { if (wanted && soundOn()) again(wanted); }, 0);
}, { passive: true, capture: true }));

// The Sound switch: off fades the music out; on brings back this screen's music.
onSoundChange((on) => {
  if (!on) players.forEach((p) => fadeOut(p, 0.15));
  else setTimeout(() => { if (wanted && soundOn()) again(wanted, 0.5); }, 0);
});

// Pause while the app is in the background.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { clearInterval(timer); timer = 0; }
  else { players.forEach((p) => { p.next = 0; }); ensureTimer(); }
});

// ---------- offline previews ----------
// Render a track (and optionally a crossfade into another) with an OfflineAudioContext.
// fade: how long the crossfade takes. bar: start at this bar. type: the flavor of a place.
export async function renderMusic(track, seconds, { pinch = false, lift = false, then = null, at = 0, fade = FADE, bar = 0, type = null, hot = false, level = 1 } = {}) {
  const rate = 44100;
  const ctx = new OfflineAudioContext(1, Math.ceil(rate * seconds), rate);
  const g = makeGraph(ctx);
  const parts = [makePlayer(g, track, 0, 0.3, false, { type, hot: hot || type === 'rush', level })];
  parts[0].pinch = pinch; parts[0].lift = lift;
  parts[0].step = bar * (parts[0].T.steps || 16);
  if (then) {
    const smooth = isHomeTune(track) && isHomeTune(then);
    if (smooth) { const half = stepLen(parts[0]) * 2; at = Math.ceil(at / half) * half; }
    parts[0].until = at + fade;
    ramp(parts[0].out.gain, parts[0].T.vol, 0, at, fade, smooth);
    parts.push(makePlayer(g, then, at, fade, smooth));
  }
  for (const pl of parts) {
    while (pl.next < Math.min(seconds, pl.until)) { schedule(pl, pl.step, pl.next); pl.step++; pl.next += stepLen(pl); }
  }
  return ctx.startRendering();
}
