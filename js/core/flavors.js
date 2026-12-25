// A flavor for each kind of place, so a new place sounds new. The tunes themselves are in
// scores.js: trail and lagoon under practice cards, battle and battle2 in the gyms. A flavor
// moves a tune to another key and mode, and says which sounds play it (js/core/music.js).
//
// One rule holds it together: every practice key has the notes C, D, E, G and A in it. Those
// are the notes of the number keys and of the "correct" and "caught" sounds (sound.js), so
// what a kid plays always fits the music underneath.
// tests/music.test.mjs and tools/check-music.mjs check every place's tune, note by note.
import { TRACKS } from './scores.js';

const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const num = (n) => { const m = /^([A-G]#?)(\d)$/.exec(n); return NOTES.indexOf(m[1]) + (+m[2] + 1) * 12; };
const name = (k) => NOTES[k % 12] + (Math.floor(k / 12) - 1);
const isNote = (x) => x !== '.' && x !== '-';
// Up into the 12 notes from low on: keeps the bass and the chords in one register.
const fold = (k, low) => low + ((((k - low) % 12) + 12) % 12);
const BASS = 40, CHORD = 55; // E2 and G3

export const MODES = {
  major: [0, 2, 4, 5, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10], minor: [0, 2, 3, 5, 7, 8, 10],
};

// ---------- the flavors ----------
// key:   where the practice tune goes, [first note, mode], for trail and for lagoon
// bpm:   a small tempo change. vol: evens out the loudness (tools/render-music.py measures it)
// lead, arp: the sounds of the tune and of the broken chords (LEADS and ARPS in music.js)
// run:   the broken chord, 4 steps or more: 0 1 2 the chord, 3 4 5 the same an octave up,
//        9 the ninth. bass: R the root, 5 the fifth, 8 the octave. beat: how loud each drum
//        is on each step (0 to 9). Each has one line for 4 beats (trail) and one for the
//        two waves of lagoon. Shorter lines repeat.
// pad:   how loud the held chord is. sway: the off beats come late, like a skip.
// fight: what changes in a gym battle, gently: by (half steps for battle and battle2), the
//        lead's wave, and its own drums on top.
// The touch of a place (TOUCHES in music.js) is the same in its practice tune and its gym.
export const PLAIN = {
  trail: { lead: 'kalimba', arp: 'pluck', run: '0.1.2.1.3.2.1.2.', bass: 'R.........5.8...', beat: { kick: '3...............', shaker: '4.2.6.2.' }, pad: 1 },
  lagoon: { lead: 'ocarina', arp: 'harp', run: '0.1.2.3.2.1.', bass: 'R.....5.....', beat: { shaker: '5...2.4...3.', conga: '..........3.' }, pad: 1 },
};
export const FLAVORS = {
  // A green meadow: wooden plucks, a skip in the step, a bird now and then.
  leaf: { key: { trail: ['F3', 'major'], lagoon: ['D4', 'mixolydian'] }, bpm: 1.04, vol: [1.38, 1.7], lead: 'wood', arp: 'gut', run: ['0.2.1.2.0.2.3.2.', '0.2.1.0.2.3.'], bass: ['R.....5.R...5...', 'R...5.R...5.'],
    beat: [{ wood: '3.....2...3.....', shaker: '3.2.4.2.' }, { wood: '3...2.....2.', shaker: '3.2.2.' }], pad: 0.5, sway: 0.5, fight: { by: [0, 0], wave: 'triangle', bpm: 1, beat: { wood: '6..6..6...6.6...' } } },
  // Tide pools and harbors: a steel pan, chords that ripple, a slow swell.
  water: { key: { trail: ['G3', 'mixolydian'], lagoon: ['C4', 'major'] }, bpm: 0.94, vol: [0.98, 1.23], lead: 'pan', arp: 'drop', run: ['0.1.2.3.4.3.2.1.', '0.2.3.4.3.2.'], bass: ['R.......5.......', 'R...........'],
    beat: [{ shaker: '2...5...', conga: '......3.......2.' }, { shaker: '2...4.', conga: '....3.......' }], pad: 1.1, fight: { by: [-5, -7], wave: 'square', bpm: 0.98, beat: { conga: '..7..7....7..7..' } } },
  // Canyon and volcano: a reed with a quick flick up to each note, hand drums.
  fire: { key: { trail: ['A3', 'dorian'], lagoon: ['E4', 'minor'] }, bpm: 1.1, vol: [0.99, 1.19], lead: 'reed', arp: 'gut', run: ['0..2..1.0..2..3.', '0..2..1..3..'], bass: ['R..R..5.R..R..8.', 'R..R..5..8..'],
    beat: [{ conga: '6..4..5.6..4..5.', kick: '3.......3.......' }, { conga: '6..3..5..4.4', kick: '3.....3.....' }], pad: 0.6, fight: { by: [0, 0], wave: 'sawtooth', bpm: 1.03, beat: { tom: '7..7..7.7..7..7.' } } },
  // High cliffs and clouds: a whistle, wide open chords, air instead of drums.
  wind: { key: { trail: ['C4', 'lydian'], lagoon: ['F4', 'lydian'] }, bpm: 1.02, vol: [0.79, 1.03], lead: 'whistle', arp: 'harp', run: ['0.1.2.3.4.5.4.3.', '0.2.3.5.4.3.'], bass: ['R...............', 'R...........'],
    beat: [{ shaker: '2.1.3.1.' }, { shaker: '3.1.2.' }], pad: 1.3, fight: { by: [-5, -2], wave: 'triangle', bpm: 1.02, beat: { shaker: '5.7.' } } },
  // Thunder and bees: short bright blips, a bass that hops.
  spark: { key: { trail: ['D4', 'mixolydian'], lagoon: ['A4', 'dorian'] }, bpm: 1.14, vol: [1.17, 1.57], lead: 'chip', arp: 'blip', run: ['0.23..1.0.32..2.', '0.23.10.32.1'], bass: ['R.R.8.R.R.5.8.R.', 'R.R.8.R.5.8.'],
    beat: [{ hat: '3.6.', kick: '4.......4.4.....' }, { hat: '3.6.4.', kick: '4.....4.....' }], pad: 0.4, fight: { by: [0, 0], wave: 'square', bpm: 1.05, beat: { hat: '.8.8.8.8' } } },
  // Caves and quarries: big low wooden bars, slow and steady.
  stone: { key: { trail: ['D3', 'dorian'], lagoon: ['G3', 'dorian'] }, bpm: 0.92, vol: [1.01, 1.2], lead: 'bars', arp: 'mallet', run: ['0...2...1...2...', '0...2.1...2.'], bass: ['R.......R...5...', 'R.....R...5.'],
    beat: [{ tom: '7.......4..3....', wood: '....2.......2...' }, { tom: '7.....4.....', wood: '....2.....2.' }], pad: 0.7, fight: { by: [-7, -2], wave: 'square', bpm: 0.97, beat: { tom: '8.....8...8.6.6.' } } },
  // Frostpeak and Rainbow Falls: glass, high ice, long chords and a lot of air.
  frost: { key: { trail: ['E4', 'minor'], lagoon: ['A#4', 'lydian'] }, bpm: 0.94, vol: [0.88, 1.06], lead: 'glass', arp: 'ice', run: ['....2.0.....1.2.', '..0.1.2.1.0.'], bass: ['R...............', 'R...........'],
    beat: [{ shaker: '1...2...' }, { shaker: '1.....2.....' }], pad: 1.5, fight: { by: [-5, 0], wave: 'square', cut: 5200, bpm: 1, beat: { shaker: '4.6.' } } },
  // Gears and docks: a wind-up machine that never misses a tick.
  metal: { key: { trail: ['G3', 'major'], lagoon: ['D4', 'minor'] }, bpm: 1.08, vol: [1.41, 1.72], lead: 'tine', arp: 'tick', run: ['0.1.0.2.0.1.0.2.', '0.1.2.0.1.2.'], bass: ['R...5...R...5...', 'R.....5.....'],
    beat: [{ tick: '6.3.5.3.', clank: '....3.......3...' }, { tick: '6.3.3.5.3.3.', clank: '......3.....' }], pad: 0.4, fight: { by: [0, -7], wave: 'sawtooth', bpm: 1.02, beat: { clank: '....8.......8.8.' } } },
  // Moonlit woods and the castle: a low clarinet, tiptoe bass, a clock in the dark.
  shadow: { key: { trail: ['A3', 'minor'], lagoon: ['D4', 'dorian'] }, bpm: 0.9, vol: [0.9, 1.07], lead: 'clarinet', arp: 'pluck', run: ['0.....2...1.....', '0.....2.1...'], bass: ['R.....5...8...5.', 'R...5...8...'],
    beat: [{ wood: '4.......2.......', shaker: '....2.......3...' }, { wood: '4.....2.....', shaker: '....3.....2.' }], pad: 0.9, fight: { by: [-7, -2], wave: 'square', cut: 2000, bpm: 0.98, beat: { wood: '7...4...7...4...' } } },
  // The night sky: slow twin tones, stars that climb, almost no beat at all.
  cosmic: { key: { trail: ['A#3', 'lydian'], lagoon: ['C4', 'lydian'] }, bpm: 0.88, vol: [0.93, 1.16], lead: 'star', arp: 'ice', run: ['0.2.9.2.3.2.9.1.', '0.2.9.3.2.1.'], bass: ['R...............', 'R...........'],
    beat: [{ shaker: '1.......2.......' }, { shaker: '2...........' }], pad: 1.7, fight: { by: [-5, -7], wave: 'square', cut: 3000, bpm: 1, beat: {} } },
};
// Not places. rush: the Lightning Round, the land's own tune at a run.
const EXTRA = { rush: { bpm: 1.18, vol: 1, hot: true } };
const ALIAS = { legend: 'cosmic' }; // the Hundred Tower
export const flavorOf = (type) => { const k = ALIAS[type] || type; return FLAVORS[k] || EXTRA[k] ? k : null; };

// ---------- moving a tune ----------
// By steps of the scale, so a tune keeps its shape in any mode. A chord that would come out
// diminished in the new mode takes the chord two steps below, which has two of its notes.
export function moveTune(T, [to, mode] = T.key) {
  const from = num(T.key[0]), A = MODES[T.key[1]], B = MODES[mode], tonic = num(to);
  const step = (k) => { const d = (((k - from) % 12) + 12) % 12, i = A.indexOf(d); if (i < 0) throw new Error(`${name(k)} is not in the scale`); return i + 7 * Math.floor((k - from) / 12); };
  const note = (i) => tonic + B[((i % 7) + 7) % 7] + 12 * Math.floor(i / 7);
  const line = (L) => L.map((x) => (isNote(x) ? name(note(step(num(x)))) : x));
  const roots = T.roots.map((x) => { const r = ((step(num(x)) % 7) + 7) % 7; return note(r + 4) - note(r) === 6 ? r + 5 : r; });
  return {
    ...T, key: [to, mode], lead: line(T.lead), inner: T.inner && line(T.inner),
    roots: roots.map((r) => name(fold(note(r), BASS))),
    stabs: roots.map((r) => [0, 2, 4].map((k) => fold(note(r + k), CHORD)).sort((a, b) => a - b).map(name)),
    // The ninth, for a little color: only on a chord where it is sweet (a whole step up, over a major third).
    ninths: roots.map((r) => (note(r + 1) - note(r) === 2 && note(r + 2) - note(r) === 4 ? name(fold(note(r + 1), CHORD + 5)) : null)),
  };
}
// A battle theme only moves up or down, note for note.
export function shiftTune(T, by) {
  const up = (x) => (isNote(x) ? name(num(x) + by) : x);
  return { ...T, lead: T.lead.map(up), roots: T.roots.map((x) => name(fold(num(x) + by, BASS))), stabs: T.stabs.map((c) => c.map((x) => fold(num(x) + by, CHORD - 2)).sort((a, b) => a - b).map(name)) };
}

// What to play for a track in a place: { T: the notes, F: how }. The same object every time.
export const isPlaced = (track) => track === 'trail' || track === 'lagoon' || track === 'battle' || track === 'battle2';
const made = new Map();
export function tuneFor(track, type = null) {
  const T = TRACKS[track], id = `${track}:${isPlaced(track) ? flavorOf(type) || '' : ''}`;
  if (made.has(id)) return made.get(id);
  const k = id.split(':')[1], X = FLAVORS[k] || EXTRA[k], cards = !!PLAIN[track], second = track === 'lagoon' || track === 'battle2' ? 1 : 0;
  const pick = (v) => (Array.isArray(v) ? v[second] : v);
  let out;
  if (cards) {
    const F = { ...PLAIN[track], ...X };
    out = { T: { ...moveTune(T, X?.key?.[track]), bpm: T.bpm * (X?.bpm || 1), vol: T.vol * pick(X?.vol ?? 1) }, F: { ...F, run: pick(F.run), bass: pick(F.bass), beat: pick(F.beat) } };
  } else if (X?.fight && isPlaced(track)) {
    const G = X.fight, by = pick(G.by);
    out = { T: { ...(by ? shiftTune(T, by) : T), bpm: T.bpm * G.bpm, pinchBpm: T.pinchBpm * G.bpm }, F: G };
  } else out = { T, F: null };
  made.set(id, { ...out, type: X ? k : null });
  return made.get(id);
}
