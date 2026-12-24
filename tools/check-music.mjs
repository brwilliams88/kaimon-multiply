// Checks every tune in js/core/scores.js by the numbers, for bars that don't add up,
// wrong notes, clashes on the strong beats and a loop that doesn't lead home.
//   node tools/check-music.mjs
// Clipping and loudness need real sound: tools/render-music.py checks those.
import { TRACKS } from '../js/core/scores.js';

const PC = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
export const midi = (n) => { const m = /^([A-G]#?)(\d)$/.exec(n); return m ? PC[m[1]] + (+m[2] + 1) * 12 : NaN; };
const pc = (n) => ((midi(n) % 12) + 12) % 12;
const WHITE = ['C', 'D', 'E', 'F', 'G', 'A', 'B'], F_MAJOR = ['F', 'G', 'A', 'A#', 'C', 'D', 'E'];

// Each tune's scale and the notes outside it that are there on purpose.
export const KEYS = {
  menu: { scale: WHITE }, party: { scale: F_MAJOR }, duet: { scale: WHITE },
  battle: { scale: WHITE, extra: { 'G#': 'the E major chord that pulls back to A minor', 'F#': 'the bright D major chord in bar 7' } },
  boss: { scale: WHITE, extra: { 'G#': 'the E chord that pulls back to A minor' } },
  harbor: { scale: F_MAJOR },
  boss2: { scale: WHITE, extra: { 'G#': 'the E chord that pulls back to A minor' } },
  mystery: { scale: WHITE },
};
// Leaning notes on a strong beat that are meant: 'track:bar:step' and why.
export const LEANS = {
  'battle:4:8': 'C5 leans down to B4 over the E chord',
  'battle:11:8': 'C6 leans down to B5 over the E minor chord',
};

// The note sounding at a step: a note rings through its dots.
export function soundingAt(L, i) {
  let k = i;
  while (k > 0 && L[k] === '.') k--;
  return L[k] === '.' || L[k] === '-' ? null : L[k];
}

export function checkTrack(name, T, key = KEYS[name], leans = LEANS) {
  const bad = [], at = (b, s) => `${name} bar ${b + 1}, step ${s}`;
  if (!key) return [`${name}: say which scale it is in`];
  const bars = T.roots.length, ok = new Set([...key.scale, ...Object.keys(key.extra || {})].map((n) => PC[n]));
  const inKey = (n, where) => { if (Number.isNaN(midi(n))) bad.push(`${where}: "${n}" is not a note`); else if (!ok.has(pc(n))) bad.push(`${where}: ${n} is outside the scale`); };
  // 1. The bars add up.
  if (T.stabs.length !== bars) bad.push(`${name}: ${T.stabs.length} chords for ${bars} bars`);
  if (T.walk && T.walk.length !== bars) bad.push(`${name}: ${T.walk.length} bass bars for ${bars} bars`);
  T.walk?.forEach((w, b) => { if (w.length !== 4) bad.push(`${name} bar ${b + 1}: the bass has ${w.length} beats`); w.forEach((n) => inKey(n, `${name} bar ${b + 1} bass`)); });
  T.roots.forEach((n, b) => inKey(n, `${name} bar ${b + 1} root`));
  T.stabs.forEach((c, b) => { c.forEach((n) => inKey(n, `${name} bar ${b + 1} chord`)); if (!c.some((n) => pc(n) === pc(T.roots[b]))) bad.push(`${name} bar ${b + 1}: the root is not in the chord`); });
  for (const [part, L] of [['lead', T.lead], ...(T.leadB ? [['leadB', T.leadB]] : [])]) {
    if (L.length !== bars * 16) { bad.push(`${name} ${part}: ${L.length} steps, not ${bars} bars of 16`); continue; }
    L.forEach((tok, i) => {
      const b = Math.floor(i / 16), s = i % 16;
      if (tok === '.') { if (L[(i + L.length - 1) % L.length] === '-') bad.push(`${at(b, s)}: nothing to hold`); return; }
      if (tok !== '-') { inKey(tok, `${at(b, s)} ${part}`); if (midi(tok) > midi('F6')) bad.push(`${at(b, s)}: ${tok} is shrill`); }
    });
    // 2. Strong beats: the tune against the chord's root, the bass and the other chord notes.
    for (let b = 0; b < bars; b++) for (const s of [0, 8]) {
      const n = soundingAt(L, b * 16 + s);
      if (!n || leans[`${name}:${b + 1}:${s}`]) continue;
      const chord = T.stabs[b].map(pc), low = [['root', T.roots[b]], ...(T.walk ? [['bass', T.walk[b][s / 4]]] : [])];
      for (const [who, r] of low) {
        const d = (pc(n) - pc(r) + 12) % 12;
        if (d === 1 || (d === 6 && !(who === 'bass' && chord.includes(pc(n))))) bad.push(`${at(b, s)}: ${n} clashes with the ${who} ${r}`);
      }
      const rub = chord.find((c) => (pc(n) - c + 12) % 12 === 1);
      if (rub !== undefined && !chord.includes(pc(n))) bad.push(`${at(b, s)}: ${n} rubs against the chord ${T.stabs[b].join(' ')}`);
    }
  }
  // 3. The loop: the last chord leads to the first, the bass steps in, the tune doesn't jump.
  const move = (pc(T.roots[0]) - pc(T.roots[bars - 1]) + 12) % 12;
  if (![0, 5, 7].includes(move)) bad.push(`${name}: the last chord (${T.roots[bars - 1]}) does not lead to the first (${T.roots[0]})`);
  if (T.walk) { const j = Math.abs(midi(T.walk[bars - 1][3]) - midi(T.walk[0][0])); if (j > 2) bad.push(`${name}: the bass jumps ${j} half steps at the loop`); }
  const notes = T.lead.filter((x) => x !== '.' && x !== '-');
  if (Math.abs(midi(notes[0]) - midi(notes[notes.length - 1])) > 16) bad.push(`${name}: the tune jumps more than a tenth at the loop`);
  return bad;
}
export const checkAll = () => Object.entries(TRACKS).flatMap(([n, T]) => checkTrack(n, T));

if (process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href) {
  const bad = checkAll();
  for (const [n, T] of Object.entries(TRACKS)) console.log(`${n}: ${T.roots.length} bars, ${T.bpm} bpm, ${(T.roots.length * 240 / T.bpm).toFixed(1)} s a loop`);
  console.log(bad.length ? bad.join('\n') : 'All tunes check out.');
  process.exit(bad.length ? 1 : 0);
}
