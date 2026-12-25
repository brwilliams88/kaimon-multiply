// Music: original looping themes played by the browser's synth. No audio files,
// so it works offline and costs nothing. Kaimon core: any game can use it.
//   menu   - the Kaimon theme: a light, bouncy loop for the title and Multara (C major)
//   harbor - Dividia: the same theme on an island trip, steel pan and shaker (F major)
//   battle - the fast, heroic battle theme (A minor, the same key family)
//   boss   - Papa's Gym: a big, stompy villain march for Boss Papa (A minor)
//   boss2  - his second gym, in Dividia: the same march in half time (A minor)
//   mystery - a quiet, curious loop for the Isle of X and its cave
// Home, the Kaidex and the trainer screen play the tune of the land the trainer is in
// (landMusic below). Practice cards stay quiet so the player can think. Screens crossfade into each
// other. The music follows the in-app Sound switch, ducks while the mic listens,
// pauses in the background, and never starts without a tap (iPhone rule).
import { audioCtx, unlock, soundOn, onSoundChange, micBusy, hz } from './sound.js';
import { TRACKS } from './scores.js';

export const MUSIC_TRACKS = Object.keys(TRACKS);

// The tunes for walking around. They keep one tempo, so one can melt into the other
// on the beat, without the short hush that sits between two other tracks.
const LAND_TUNES = { mul: 'menu', div: 'harbor' };
const isHomeTune = (track) => track === 'menu' || track === 'harbor';
const landTune = (land) => LAND_TUNES[land] || 'menu';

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
function makePlayer(g, track, at, fadeIn, smooth = false) {
  const { ctx } = g;
  const T = TRACKS[track];
  const out = ctx.createGain();
  out.gain.value = 0.0001; // silent until its fade begins, even if that is a moment away
  ramp(out.gain, 0, T.vol, at, Math.max(0.05, fadeIn), smooth);
  out.connect(g.duck);
  const send = ctx.createGain(); send.gain.value = 0.22;
  const delay = ctx.createDelay(1); delay.delayTime.value = (60 / T.bpm) * 0.75; // a dotted 8th
  const fb = ctx.createGain(); fb.gain.value = 0.28;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
  send.connect(delay).connect(lp).connect(fb).connect(delay);
  lp.connect(out);
  const pan = (v) => { if (!ctx.createStereoPanner) return out; const pn = ctx.createStereoPanner(); pn.pan.value = v; pn.connect(out); return pn; };
  const sides = T.leadB || track === 'party' ? { l: pan(-0.6), r: pan(0.6) } : null;
  return { g, ctx, track, T, out, send, sides, step: 0, next: at, until: Infinity, pinch: false, lift: false };
}

function tone(pl, type, f, t, dur, vol, o = {}) {
  if (pl.lift) f *= LIFT;
  const { ctx } = pl;
  const osc = ctx.createOscillator(), gn = ctx.createGain();
  osc.type = type;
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
    src.buffer = g.noise; f.type = 'bandpass'; f.frequency.value = 5200; f.Q.value = 0.9;
    gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(0.06 * vol, t + 0.018); gn.gain.exponentialRampToValueAtTime(0.0005, t + 0.075);
    src.connect(f).connect(gn).connect(pl.out);
    src.start(t, Math.random() * 0.5); src.stop(t + 0.09);
    return;
  }
  if (kind === 'kick') {
    const o = ctx.createOscillator(), gn = ctx.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    gn.gain.setValueAtTime(0.55 * vol, t); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(gn).connect(pl.out); o.start(t); o.stop(t + 0.22);
    return;
  }
  const hits = kind === 'clap' ? [0, 0.012, 0.024] : [0];
  for (const dt of hits) {
    const src = ctx.createBufferSource(); src.buffer = g.noise;
    const f = ctx.createBiquadFilter(), gn = ctx.createGain();
    f.type = kind === 'hat' || kind === 'open' ? 'highpass' : 'bandpass';
    f.frequency.value = kind === 'hat' || kind === 'open' ? 7000 : kind === 'clap' ? 1300 : 1800;
    const dur = kind === 'hat' ? 0.04 : kind === 'open' ? 0.12 : kind === 'clap' ? 0.1 : 0.14;
    const lv = (kind === 'hat' ? 0.07 : kind === 'open' ? 0.06 : kind === 'clap' ? 0.16 : 0.22) * vol;
    gn.gain.setValueAtTime(lv, t + dt); gn.gain.exponentialRampToValueAtTime(0.001, t + dt + dur);
    src.connect(f).connect(gn).connect(pl.out);
    src.start(t + dt, Math.random() * 0.5); src.stop(t + dt + dur + 0.02);
  }
}

const stepLen = (pl) => 60 / (pl.pinch && pl.T.pinchBpm ? pl.T.pinchBpm : pl.T.bpm) / 4;
function leadNote(pl, i, L = pl.T.lead) {
  const tok = L[i % L.length];
  if (tok === '.' || tok === '-') return null;
  let len = 1;
  while (L[(i + len) % L.length] === '.' && len < 8) len++;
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
  const up = pl.pinch && pl.track === 'battle' ? 2 : 1;
  if (pl.track === 'battle') {
    if (n) {
      tone(pl, 'square', n.f * up, t, sl * n.len * 0.95, 0.045, { cut: 3600, echo: true });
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
const micModeBattle = () => live().some((p) => !isHomeTune(p.track)) && !!document.querySelector('[data-mic].mode-on');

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
  try { pl.out.disconnect(); } catch {}
}

// Follow the current audio engine. If it was rebuilt (iPhone, after the mic), the
// live tracks carry on in the new one.
function follow(ctx) {
  if (graph && graph.ctx === ctx) return;
  graph = makeGraph(ctx);
  const keep = live().map((p) => ({ track: p.track, pinch: p.pinch, lift: p.lift, step: p.step }));
  players.splice(0).forEach((p) => { try { p.out.disconnect(); } catch {} });
  for (const k of keep) players.push(Object.assign(makePlayer(graph, k.track, ctx.currentTime + 0.05, 0.3), { pinch: k.pinch, lift: k.lift, step: k.step }));
  graph.duckTo = micBusy() || micModeBattle() ? DUCK : 1;
  graph.duck.gain.value = graph.duckTo;
}

function tick() {
  const ctx = audioCtx();
  if (!ctx) return;
  follow(ctx);
  if (ctx.state !== 'running') return;
  const now = ctx.currentTime;
  // Duck while the mic listens; back to full volume once it lets go. With Mic mode
  // on in a battle, stay low for the whole battle instead of dipping and swelling
  // between answers.
  const want = micBusy() || micModeBattle() ? DUCK : 1;
  if (want !== graph.duckTo) {
    graph.duckTo = want;
    graph.duck.gain.cancelScheduledValues(now);
    graph.duck.gain.setTargetAtTime(want, now, want < 1 ? 0.05 : 0.15);
  }
  for (const pl of [...players]) {
    if (pl.next < now) pl.next = now + 0.05;
    while (pl.next < now + 0.15 && pl.next < pl.until) {
      schedule(pl, pl.step, pl.next);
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

// Start a track, crossfading from whatever is playing. Needs an engine made during
// a tap; without one the track waits for the next tap.
function play(track, fade = FADE) {
  wanted = track;
  if (!soundOn()) return;
  const ctx = audioCtx();
  if (!ctx) return;
  follow(ctx);
  const cur = live();
  if (cur.length === 1 && cur[0].track === track) return;
  // One land's tune into the other's: a warm blend, and the new one comes in on the beat.
  const now = ctx.currentTime, smooth = cur.length > 0 && isHomeTune(track) && cur.every((p) => isHomeTune(p.track));
  const at = smooth ? onBeat(cur[0], now + 0.03) : now + 0.03;
  cur.forEach((p) => fadeOut(p, smooth ? fade + at - now : fade, smooth));
  const pl = makePlayer(graph, track, at, cur.length ? fade : 0.5, smooth);
  players.push(pl);
  ensureTimer();
  tick();
}

let battleKind = ''; // 'dboss' is Boss Papa at his second gym
const battleTrack = () => (!document.querySelector('.battle-boss') ? 'battle' : battleKind === 'dboss' ? 'boss2' : 'boss');

// startMusic(): the battle theme (Boss Papa's own at his gyms), from a tap.
export function startMusic(track) {
  if (!soundOn()) return;
  unlock();
  play(track || battleTrack());
}

export function setPinch(on) { live().forEach((p) => { if (!isHomeTune(p.track)) p.pinch = on; }); }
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
let inLand = false; // this screen follows the trainer's land
export function musicFor(screen, allowed = true, { land = 'mul', kind = '' } = {}) {
  battleKind = screen === 'battle' ? kind : '';
  inLand = allowed && LAND_SCREENS.has(screen);
  if (!allowed) return stopMusic(0.3);
  if (TITLE_SCREENS.has(screen)) return play('menu');
  if (inLand) return play(landTune(land));
  // Times Two: the land's tune on its setup screens, a calmer tune under Catch Party
  // cards, and the Times Two theme under the Gym Rush scenes (battle starts at VS).
  if (screen === 'isle') return play('mystery'); // its cards stay quiet, like practice
  if (screen === 'coopCatch') return play('party');
  if (screen === 'coopRush') return play('duet'); // the Times Two theme under the gym scenes; battle at VS
  // A battle keeps the land's music through the intro, then crossfades on Start.
  if (screen === 'battle' && live().some((p) => isHomeTune(p.track) || p.track === 'mystery')) return;
  stopMusic(screen === 'play' || screen === 'isleRun' || screen === 'nozomiSwim' ? 0.8 : 0.4);
}

// The trainer moved to another land without leaving the screen. A tab or a swipe is a
// quick change; on the ferry the tunes cross over during the trip. Screens that don't
// play a land's tune (Grown-ups, the welcome) take no notice.
const LAND_FADE = 0.6, FERRY_FADE = 4.2; // the ferry's trip takes 4.8 seconds (SAIL_MS in js/ui/map.js)
export function landMusic(land, { ferry = false } = {}) {
  if (inLand) play(landTune(land), ferry ? FERRY_FADE : LAND_FADE);
}

export const musicPlaying = () => live().length > 0;
export const musicStatus = () => ({
  wanted,
  playing: live().map((p) => p.track),
  fading: players.filter((p) => p.until !== Infinity).map((p) => p.track),
  pinch: live().some((p) => p.pinch),
  lift: live().some((p) => p.lift),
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
  if (wanted && soundOn() && !live().some((p) => p.track === wanted)) setTimeout(() => { if (wanted && soundOn()) play(wanted); }, 0);
}, { passive: true, capture: true }));

// The Sound switch: off fades the music out; on brings back this screen's music.
onSoundChange((on) => {
  if (!on) players.forEach((p) => fadeOut(p, 0.15));
  else setTimeout(() => { if (wanted && soundOn()) play(wanted, 0.5); }, 0);
});

// Pause while the app is in the background.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { clearInterval(timer); timer = 0; }
  else { players.forEach((p) => { p.next = 0; }); ensureTimer(); }
});

// ---------- offline previews ----------
// Render a track (and optionally a crossfade into another) with an OfflineAudioContext.
// fade: how long the crossfade takes. bar: start at this bar.
export async function renderMusic(track, seconds, { pinch = false, lift = false, then = null, at = 0, fade = FADE, bar = 0 } = {}) {
  const rate = 44100;
  const ctx = new OfflineAudioContext(1, Math.ceil(rate * seconds), rate);
  const g = makeGraph(ctx);
  const parts = [makePlayer(g, track, 0, 0.3)];
  parts[0].pinch = pinch; parts[0].lift = lift;
  parts[0].step = bar * 16;
  if (then) {
    const smooth = isHomeTune(track) && isHomeTune(then);
    if (smooth) { const half = stepLen(parts[0]) * 2; at = Math.ceil(at / half) * half; }
    parts[0].until = at + fade;
    ramp(parts[0].out.gain, TRACKS[track].vol, 0, at, fade, smooth);
    parts.push(makePlayer(g, then, at, fade, smooth));
  }
  for (const pl of parts) {
    while (pl.next < Math.min(seconds, pl.until)) { schedule(pl, pl.step, pl.next); pl.step++; pl.next += stepLen(pl); }
  }
  return ctx.startRendering();
}
