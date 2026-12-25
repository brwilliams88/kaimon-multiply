// How much work the music is for a device: counts the audio nodes that are alive while a
// tune plays, moment by moment, with a stand-in for the browser's audio engine (no sound).
//   node tools/music-load.mjs
// Practice runs for a long time on old iPads, so it must stay lighter than a battle.
globalThis.document ??= { addEventListener() {}, removeEventListener() {}, querySelector: () => null, visibilityState: 'visible' };

// A source (an oscillator or a burst of noise) lives from its start to its stop, and so do
// the nodes between it and the player: a gain, and a filter if it has one.
class FakeContext {
  constructor(ch, len, rate) { this.sampleRate = rate; this.currentTime = 0; this.destination = this.node('out'); this.sources = []; FakeContext.last = this; }
  param() { const p = { value: 0 }; for (const k of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'cancelScheduledValues']) p[k] = () => p; return p; }
  node(kind) {
    const n = { kind, to: [], connect(x) { this.to.push(x); return x; }, disconnect() {} };
    for (const k of ['gain', 'frequency', 'detune', 'delayTime', 'pan', 'Q', 'threshold', 'knee', 'ratio', 'attack', 'release']) n[k] = this.param();
    return n;
  }
  source(kind) { const n = this.node(kind); n.start = (t) => { n.t0 = t; }; n.stop = (t) => { n.t1 = t; }; this.sources.push(n); return n; }
  createGain() { return this.node('gain'); }
  createBiquadFilter() { return this.node('filter'); }
  createDelay() { return this.node('delay'); }
  createStereoPanner() { return this.node('pan'); }
  createDynamicsCompressor() { return this.node('comp'); }
  createAnalyser() { return this.node('meter'); }
  createOscillator() { return this.source('osc'); }
  createBufferSource() { return this.source('noise'); }
  createBuffer(c, n) { return { getChannelData: () => new Float32Array(n) }; }
  startRendering() { return this; }
}
globalThis.OfflineAudioContext = FakeContext;
const { renderMusic } = await import('../js/core/music.js');

// { voices, nodes, peak, made }: sources alive on average, nodes alive on average and at the
// busiest moment, and nodes made each second.
export async function musicLoad(track, opts = {}, secs = 0) {
  const { tuneFor } = await import('../js/core/flavors.js'), { T } = tuneFor(track, opts.type);
  const len = secs || (T.roots.length * (T.steps || 16) * 15) / T.bpm;
  await renderMusic(track, len, opts);
  const seen = new Set(); // notes of one chord share a gain
  const list = FakeContext.last.sources.map((s) => {
    let n = 1, x = s.to[0];
    while (x && (x.kind === 'filter' || x.kind === 'gain')) { if (!seen.has(x)) { seen.add(x); n++; } if (x.kind === 'gain') break; x = x.to[0]; }
    return { a: s.t0, b: s.t1, n };
  });
  const sum = (f) => list.reduce((x, s) => x + f(s), 0);
  let peak = 0;
  for (let t = 0; t < len; t += 0.02) peak = Math.max(peak, list.reduce((x, s) => x + (s.a <= t && t < s.b ? s.n : 0), 0));
  const r1 = (x) => Math.round(x * 10) / 10;
  return { voices: r1(sum((s) => s.b - s.a) / len), nodes: r1(sum((s) => (s.b - s.a) * s.n) / len), peak, made: r1(sum((s) => s.n) / len) };
}

if (process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href) {
  const { FLAVORS } = await import('../js/core/flavors.js'), types = [null, ...Object.keys(FLAVORS)];
  const show = async (id, track, opts) => { const l = await musicLoad(track, opts); console.log(`${id.padEnd(22)} ${String(l.voices).padStart(5)} voices  ${String(l.nodes).padStart(5)} nodes, ${String(l.peak).padStart(3)} at most  ${String(l.made).padStart(6)} made a second`); };
  for (const t of ['menu', 'harbor', 'party', 'mystery', 'boss', 'boss2']) await show(t, t, {});
  for (const track of ['battle', 'battle2', 'trail', 'lagoon']) for (const type of types) await show(type ? `${track}, ${type}` : track, track, { type });
  for (const track of ['trail', 'lagoon']) await show(`${track}, wild battle`, track, { hot: true });
  for (const track of ['trail', 'lagoon']) await show(`${track}, rush`, track, { type: 'rush' });
}
