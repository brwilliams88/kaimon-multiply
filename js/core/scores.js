// The scores: every tune in the game as plain notes. All original. js/core/music.js
// plays them, and tests/music.test.mjs checks them. No audio files.
// One token per 16th note, 16 to a bar unless the tune says steps. '.' holds the note before it; '-' is silence.
const seq = (str) => str.trim().split(/\s+/);
const chords = (str) => str.trim().split(/\s*\|\s*/).map((c) => c.split(/\s+/));

export const TRACKS = {
  menu: {
    bpm: 112, vol: 0.46,
    // C Am F G C Am Dm G | F G Em Am F G C C
    lead: seq(`
      E5 . . . G5 . E5 . C5 . D5 . E5 . - -
      C5 . . . A4 . C5 . E5 . D5 . C5 . - -
      A4 . C5 . F5 . . . E5 . D5 . C5 . A4 .
      B4 . D5 . G5 . . . A5 . G5 . D5 . - -
      E5 . . . G5 . E5 . C6 . . . B5 . A5 .
      G5 . . . E5 . . . A5 . G5 . E5 . - -
      D5 . F5 . A5 . . . G5 . F5 . E5 . D5 .
      B4 . . . D5 . . . G5 . . . - - - -
      A5 . . . G5 . F5 . E5 . . . C5 . . .
      D5 . . . E5 . G5 . B5 . . . A5 . G5 .
      E5 . . . G5 . . . B5 . A5 . G5 . E5 .
      A5 . . . . . G5 . E5 . . . C5 . - -
      F5 . . . A5 . . . C6 . A5 . F5 . . .
      G5 . . . B5 . . . D6 . B5 . G5 . . .
      C6 . . . G5 . E5 . G5 . . . E5 . D5 .
      C5 . . . E5 . G5 . C6 . . . - - - -`),
    roots: ['C3', 'A2', 'F2', 'G2', 'C3', 'A2', 'D3', 'G2', 'F2', 'G2', 'E2', 'A2', 'F2', 'G2', 'C3', 'C3'],
    stabs: chords('C4 E4 G4 | A3 C4 E4 | F3 A3 C4 | G3 B3 D4 | C4 E4 G4 | A3 C4 E4 | A3 D4 F4 | G3 B3 D4 | F3 A3 C4 | G3 B3 D4 | G3 B3 E4 | A3 C4 E4 | F3 A3 C4 | G3 B3 D4 | C4 E4 G4 | C4 E4 G4'),
  },
  // Catch Party: the music under the cards. Its own tune, calmer than the menus:
  // rolling marimba chords that bounce between the left and right speakers (one
  // player, then the other), a few bells, a soft beat. Leaves room to think.
  party: {
    bpm: 104, vol: 0.3,
    // F C Dm Bb | F C Bb C
    lead: seq(`
      - - - - - - - - C6 . . . A5 . . .
      - - - - - - - - - - - - - - - -
      - - - - - - - - D6 . . . A5 . . .
      - - - - - - - - - - - - - - - -
      - - - - - - - - C6 . . . F6 . . .
      E6 . . . . . . . - - - - - - - -
      - - - - - - - - D6 . C6 . A5 . . .
      G5 . . . . . . . - - - - - - - -`),
    roots: ['F2', 'C3', 'D3', 'A#2', 'F2', 'C3', 'A#2', 'C3'],
    stabs: chords('F4 A4 C5 | E4 G4 C5 | D4 F4 A4 | D4 F4 A#4 | F4 A4 C5 | E4 G4 C5 | D4 F4 A#4 | E4 G4 C5'),
  },
  // Times Two: a call and answer. One voice plays from the left speaker, the other
  // answers from the right (two players, two voices), then they play together.
  duet: {
    bpm: 120, vol: 0.44,
    // C G Am F C G F G | Am F C G F G C C
    lead: seq(`
      C5 . E5 . G5 . . . E5 . G5 . C6 . . .
      B4 . D5 . G5 . . . F5 . E5 . D5 . . .
      - - - - - - - - - - - - - - - -
      - - - - - - - - - - - - - - - -
      E5 . G5 . C6 . G5 . E5 . . . C5 . . .
      D5 . G5 . B5 . . . A5 . G5 . D5 . . .
      - - - - - - - - - - - - - - - -
      - - - - - - - - - - - - - - - -
      A4 . C5 . E5 . A5 . . . . . - - - -
      - - - - - - - - - - - - - - - -
      E5 . G5 . C6 . G5 . . . . . - - - -
      - - - - - - - - - - - - - - - -
      A5 . . . C6 . A5 . F5 . . . A5 . . .
      B5 . . . D6 . B5 . G5 . . . B5 . . .
      C6 . . . G5 . E5 . G5 . . . E5 . D5 .
      C5 . . . E5 . G5 . C6 . . . - - - -`),
    leadB: seq(`
      - - - - - - - - - - - - - - - -
      - - - - - - - - - - - - - - - -
      A5 . . . G5 . E5 . C6 . . . A5 . . .
      F5 . A5 . C6 . . . A5 . G5 . F5 . . .
      - - - - - - - - - - - - - - - -
      - - - - - - - - - - - - - - - -
      C6 . A5 . F5 . A5 . C6 . . . . . . .
      B5 . . . A5 . G5 . D6 . . . . . - -
      - - - - - - - - - - - - - - - -
      F5 . A5 . C6 . A5 . . . . . - - - -
      - - - - - - - - - - - - - - - -
      D6 . B5 . G5 . B5 . D6 . . . . . . .
      F5 . . . A5 . F5 . C5 . . . F5 . . .
      G5 . . . B5 . G5 . D5 . . . G5 . . .
      E5 . . . E5 . C5 . E5 . . . C5 . B4 .
      E4 . . . G4 . C5 . E5 . . . - - - -`),
    roots: ['C3', 'G2', 'A2', 'F2', 'C3', 'G2', 'F2', 'G2', 'A2', 'F2', 'C3', 'G2', 'F2', 'G2', 'C3', 'C3'],
    stabs: chords('C4 E4 G4 | G3 B3 D4 | A3 C4 E4 | F3 A3 C4 | C4 E4 G4 | G3 B3 D4 | F3 A3 C4 | G3 B3 D4 | A3 C4 E4 | F3 A3 C4 | C4 E4 G4 | G3 B3 D4 | F3 A3 C4 | G3 B3 D4 | C4 E4 G4 | C4 E4 G4'),
  },
  battle: {
    bpm: 156, pinchBpm: 172, vol: 0.42,
    // Am F G E Am F D E | F G Em Am F G E E
    lead: seq(`
      A4 . C5 . E5 . D5 C5 B4 . A4 . - - E4 .
      F4 . A4 . C5 . D5 C5 A4 . - - F4 . G4 A4
      B4 . D5 . G5 . F5 E5 D5 . B4 . - - G4 .
      G#4 . B4 . E5 . D5 . C5 . B4 . G#4 . E4 .
      A4 C5 E5 A5 . . G5 E5 C5 . E5 . A5 . . .
      F5 . E5 . D5 . C5 . A4 . C5 . F5 . . .
      F#5 . E5 . D5 . A4 . D5 . F#5 . A5 . . .
      G#5 . . . B5 . . . E5 . D5 . B4 . G#4 .
      C5 . F5 . A5 . . . G5 . F5 . E5 . C5 .
      D5 . G5 . B5 . . . A5 . G5 . F5 . D5 .
      E5 . G5 . B5 . . . C6 . B5 . G5 . E5 .
      A5 . . . E5 . A5 . C6 . . . B5 . A5 .
      A5 . . . C6 . A5 . F5 . A5 . C6 . F5 .
      D6 . . . B5 . G5 . D5 . G5 . B5 . D6 .
      E6 . . . D6 . C6 . B5 . . . G#5 . . .
      E5 . G#5 . B5 . E6 . - - - - G#5 . B5 .`),
    roots: ['A2', 'F2', 'G2', 'E2', 'A2', 'F2', 'D2', 'E2', 'F2', 'G2', 'E2', 'A2', 'F2', 'G2', 'E2', 'E2'],
    stabs: chords('A3 C4 E4 | F3 A3 C4 | G3 B3 D4 | G#3 B3 E4 | A3 C4 E4 | F3 A3 C4 | F#3 A3 D4 | G#3 B3 E4 | F3 A3 C4 | G3 B3 D4 | G3 B3 E4 | A3 C4 E4 | F3 A3 C4 | G3 B3 D4 | G#3 B3 E4 | G#3 B3 E4'),
  },
  boss: {
    bpm: 150, pinchBpm: 166, vol: 0.42,
    // Am Am F E Am F Dm E | C G Am F Dm Am E E
    lead: seq(`
      A4 . - A4 . - C5 . E5 . . . D5 . C5 .
      A4 . - A4 . - C5 . E5 . G5 . A5 . . .
      F5 . - F5 . - E5 . C5 . . . A4 . C5 .
      B4 . . . G#4 . . . E4 . . . - - - -
      A5 . - A5 . - G5 . E5 . . . C5 . E5 .
      F5 . - F5 . - E5 . D5 . . . C5 . D5 .
      D5 . F5 . A5 . . . G5 . F5 . E5 . D5 .
      E5 . . . G#5 . . . B5 . . . E6 . . .
      E5 . . . G5 . . . C6 . . . B5 . G5 .
      D5 . . . G5 . . . B5 . . . A5 . G5 .
      C6 . . . B5 . A5 . E5 . . . A5 . C6 .
      A5 . . . . . G5 . F5 . . . E5 . F5 .
      F5 . . . A5 . . . D6 . . . C6 . A5 .
      E5 . . . A5 . . . C6 . . . B5 . A5 .
      G#5 . . . B5 . . . E6 . . . D6 . B5 .
      E6 . . . . . . . B5 . G#5 . E5 . - -`),
    roots: ['A2', 'A2', 'F2', 'E2', 'A2', 'F2', 'D2', 'E2', 'C3', 'G2', 'A2', 'F2', 'D2', 'A2', 'E2', 'E2'],
    stabs: chords('A3 E4 A4 | A3 E4 A4 | F3 C4 F4 | E3 B3 E4 | A3 E4 A4 | F3 C4 F4 | D3 A3 D4 | E3 B3 E4 | C4 G4 C5 | G3 D4 G4 | A3 E4 A4 | F3 C4 F4 | D3 A3 D4 | A3 E4 A4 | E3 B3 E4 | E3 B3 E4'),
  },
  // ---------- 2.0: the second land ----------
  // harbor: Dividia, the land of dividing. The Kaimon theme (menu) goes on an island
  // trip: the same tune and tempo in F, with a Caribbean 3-3-2 lilt, steel pan, marimba,
  // a shaker and a walking bass. Bar 12 plays the menu's opening notes exactly.
  // A (1 to 8), A again with an answer (9 to 16), B (17 to 24), A home (25 to 32).
  harbor: {
    bpm: 112, vol: 0.46, swing: 0.2,
    // F Dm Bb C F Dm Gm C | F Dm Bb C Gm C F F | Bb C Am Dm Bb C F C | F Dm Bb C Bb C F C
    lead: seq(`
      A4 . . C5 . . A4 . F4 . G4 . A4 . - -
      F4 . . D4 . . F4 . A4 . G4 . F4 . - -
      D4 . . F4 . . A#4 . . . A4 . G4 . F4 .
      E4 . . G4 . . C5 . . . D5 . C5 . G4 .
      A4 . . C5 . . A4 . F5 . . . E5 . D5 .
      C5 . . A4 . . D5 . . . C5 . A4 . - -
      G4 . . A#4 . . D5 . . . C5 . A#4 . G4 .
      E4 . . G4 . . C5 . . . . . - - - -
      A4 . . C5 . . A4 . F4 . G4 . A4 . C5 .
      D5 . . C5 . . A4 . . . F4 . A4 . - -
      D5 . . F5 . . D5 . A#4 . C5 . D5 . - -
      E5 . . G5 . . E5 . C5 . D5 . E5 . - -
      F5 . . D5 . . A#4 . D5 . . . F5 . E5 .
      E5 . . D5 . . C5 . G4 . . A4 . . A#4 .
      A4 . . C5 . . F5 . . . . . C5 . A4 .
      F4 . . . . . - - - - - - C5 . D5 .
      A#5 . . A5 . . G5 . F5 . . . D5 . . .
      E5 . . F5 . . G5 . . . . . E5 . C5 .
      E5 . . G5 . . E5 . A5 . . . G5 . E5 .
      F5 . . . . . A5 . . . G5 . F5 . D5 .
      D5 . . F5 . . A#5 . . . A5 . G5 . F5 .
      G5 . . E5 . . G5 . C6 . . . . . A#5 .
      A5 . . C6 . . A5 . F5 . G5 . A5 . - -
      G5 . . E5 . . C5 . . . . . - - - -
      A4 . . C5 . . A4 . F4 . G4 . A4 . - -
      F4 . . A4 . . D5 . . . C5 . A4 . - -
      A#4 . . D5 . . F5 . . . D5 . A#4 . - -
      C5 . . E5 . . G5 . . . E5 . C5 . - -
      D5 . . A#4 . . D5 . F5 . . . D5 . C5 .
      E5 . . C5 . . E5 . G5 . . . F5 . E5 .
      F5 . . C5 . . A4 . F4 . . . . . . .
      - - - - G4 . . A4 . . A#4 . . . G4 .`),
    roots: ['F2', 'D3', 'A#2', 'C3', 'F2', 'D3', 'G2', 'C3', 'F2', 'D3', 'A#2', 'C3', 'G2', 'C3', 'F2', 'F2', 'A#2', 'C3', 'A2', 'D3', 'A#2', 'C3', 'F2', 'C3', 'F2', 'D3', 'A#2', 'C3', 'A#2', 'C3', 'F2', 'C3'],
    // The walk: one note a beat, and the last one steps into the next chord.
    walk: chords(`F2 A2 C3 E3 | D3 A2 F2 A2 | A#2 D3 F3 D3 | C3 A#2 G2 E2 | F2 A2 C3 E3 | D3 C3 A#2 A2 | G2 A2 A#2 D3 | C3 E3 G2 E2
      | F2 A2 C3 E3 | D3 F3 A2 C3 | A#2 D3 F3 D3 | C3 E3 C3 A2 | G2 D3 F3 D3 | C3 A#2 G2 E2 | F2 A2 C3 A2 | F2 C3 F2 A2
      | A#2 D3 F3 D3 | C3 E3 C3 A#2 | A2 C3 E3 C3 | D3 A2 D3 C3 | A#2 D3 F3 D3 | C3 G2 C3 E2 | F2 C3 A2 A#2 | C3 A#2 G2 E2
      | F2 A2 C3 E3 | D3 A2 F2 A2 | A#2 D3 F3 D3 | C3 E3 D3 C3 | A#2 D3 F3 D3 | C3 E3 C3 E2 | F2 C3 A2 A#2 | C3 A#2 G2 E2`),
    stabs: chords(`F3 A3 C4 | F3 A3 D4 | F3 A#3 D4 | E3 G3 C4 | F3 A3 C4 | F3 A3 D4 | G3 A#3 D4 | E3 G3 C4
      | F3 A3 C4 | F3 A3 D4 | F3 A#3 D4 | G3 C4 E4 | G3 A#3 D4 | E3 G3 C4 | F3 A3 C4 | F3 A3 C4
      | F3 A#3 D4 | G3 C4 E4 | A3 C4 E4 | A3 D4 F4 | A#3 D4 F4 | G3 C4 E4 | A3 C4 F4 | G3 C4 E4
      | F3 A3 C4 | F3 A3 D4 | F3 A#3 D4 | G3 C4 E4 | F3 A#3 D4 | G3 C4 E4 | F3 A3 C4 | E3 G3 C4`),
  },
  // boss2: Papa's second gym, in Dividia. The boss march cut in half, like Halfzilla:
  // the same beat, but every note of the tune lasts twice as long and the drums stomp
  // half as often, with a cheeky steel pan plinking on the off beats.
  boss2: {
    bpm: 150, pinchBpm: 166, vol: 0.62,
    // Am Am Am Am F F E E | C G Am F Dm Am E E
    lead: seq(`
      A4 . . . - - A4 . . . - - C5 . . .
      E5 . . . . . . . D5 . . . C5 . . .
      A4 . . . - - A4 . . . - - C5 . . .
      E5 . . . G5 . . . A5 . . . . . - -
      F5 . . . - - F5 . . . - - E5 . . .
      C5 . . . . . . . A4 . . . C5 . . .
      B4 . . . . . . . G#4 . . . . . . .
      E4 . . . . . . . - - - - - - - -
      E5 . . . G5 . . . C6 . . . . . B5 .
      B5 . . . G5 . . . D5 . . . . . - -
      C5 . . . E5 . . . A5 . . . . . G5 .
      A5 . . . F5 . . . C5 . . . . . - -
      D5 . . F5 . . A5 . . . . . G5 . F5 .
      E5 . . C5 . . A4 . . . . . B4 . C5 .
      B4 . . . . . . . G#4 . . . . . . .
      E4 . . . - - - - E5 . D5 . B4 . G#4 .`),
    roots: ['A2', 'A2', 'A2', 'A2', 'F2', 'F2', 'E2', 'E2', 'C3', 'G2', 'A2', 'F2', 'D2', 'A2', 'E2', 'E2'],
    stabs: chords('A3 C4 E4 | A3 C4 E4 | A3 C4 E4 | A3 C4 E4 | F3 A3 C4 | F3 A3 C4 | G#3 B3 E4 | G#3 B3 E4 | C4 E4 G4 | G3 B3 D4 | A3 C4 E4 | F3 A3 C4 | F3 A3 D4 | A3 C4 E4 | G#3 B3 E4 | G#3 B3 E4'),
  },
  // mystery: the Isle of X. Slow glass bells
  // over F and E minor. The Kaimon theme starts, but its sixth note is missing, like an
  // unknown in a problem. Bar 10 finds it.
  mystery: {
    bpm: 92, vol: 0.46,
    // Fmaj7 Em7 Fmaj7 Em7 Dm Am Fmaj7 G | Fmaj7 Em7 Fmaj7 Em7 Dm G C C
    lead: seq(`
      E5 . . . . . G5 . E5 . . . C5 . D5 .
      - - - - - - - - B4 . . . . . - -
      E5 . . . . . G5 . E5 . . . C5 . D5 .
      - - - - G5 . . . B5 . . . . . - -
      A5 . . . . . F5 . D5 . . . F5 . . .
      E5 . . . . . C5 . A4 . . . . . - -
      C5 . . . . . A4 . C5 . . . E5 . . .
      D5 . . . . . . . - - - - B4 . D5 .
      E5 . . . . . G5 . E5 . . . C5 . D5 .
      E5 . . . . . . . - - - - - - - -
      A5 . . . . . C6 . A5 . . . E5 . G5 .
      G5 . . . . . E5 . B4 . . . . . - -
      F5 . . . . . A5 . F5 . . . D5 . E5 .
      D5 . . . . . G5 . B5 . . . A5 . G5 .
      E5 . . . . . G5 . E5 . . . C5 . D5 .
      E5 . . . . . . . - - - - - - - -`),
    roots: ['F2', 'E2', 'F2', 'E2', 'D3', 'A2', 'F2', 'G2', 'F2', 'E2', 'F2', 'E2', 'D3', 'G2', 'C3', 'C3'],
    stabs: chords('F4 A4 C5 E5 | E4 G4 B4 D5 | F4 A4 C5 E5 | E4 G4 B4 D5 | D4 F4 A4 D5 | E4 A4 C5 E5 | F4 A4 C5 E5 | D4 G4 B4 D5 | F4 A4 C5 E5 | E4 G4 B4 D5 | F4 A4 C5 E5 | E4 G4 B4 D5 | D4 F4 A4 D5 | D4 G4 B4 D5 | E4 G4 C5 D5 | E4 G4 C5 E5'),
  },
  // ---------- 2.1: music under the cards, and a second gym theme ----------
  // trail: practice in Multara. A walk down a sunny path: a kalimba asks, then rests while
  // the broken chords go on, so there is room to think. key: what flavors.js moves it from.
  // inner: a second, lower voice. It joins the second time the tune comes round.
  // A (1 to 8), A with an answer (9 to 16), B (17 to 24), A home (25 to 32).
  trail: {
    bpm: 90, vol: 0.29, key: ['C4', 'major'],
    // C Am F G C Em F G | C Am F Dm Em F G C | F G Em Am Dm Em F G | C Am F G Am F G C
    lead: seq(`
      D5 . . E5 . . G5 . . . . . - - - -
      - - - - E5 . D5 . C5 . . . . . - -
      A4 . . C5 . . E5 . . . . . - - - -
      - - - - D5 . . . B4 . . . . . - -
      D5 . . E5 . . G5 . . . . . C6 . . .
      B5 . . . . . G5 . . . . . - - - -
      A5 . . G5 . . E5 . . . C5 . . . - -
      D5 . . . . . . . - - - - - - - -
      D5 . . E5 . . G5 . . . . . - - - -
      - - - - C6 . . . A5 . . . G5 . . .
      A5 . . . . . E5 . . . C5 . . . - -
      - - - - F5 . . . D5 . . . . . - -
      E5 . . G5 . . B5 . . . . . - - - -
      C6 . . . . . A5 . . . F5 . . . - -
      G5 . . . E5 . . . D5 . . . . . - -
      C5 . . . . . . . - - - - - - - -
      C5 . . . . . . . F5 . . . A5 . . .
      B5 . . . . . A5 . G5 . . . . . . .
      - - - - G5 . . . B5 . . . G5 . . .
      A5 . . . . . . . . . . . - - - -
      F5 . . . . . . . A5 . . . F5 . . .
      G5 . . . . . . . E5 . D5 . B4 . . .
      - - - - C5 . . . E5 . . . A5 . . .
      G5 . . . . . . . D5 . . . . . - -
      D5 . . E5 . . G5 . . . . . - - - -
      - - - - E5 . D5 . C5 . . . . . - -
      A4 . . C5 . . E5 . . . . . - - - -
      - - - - D5 . . . G5 . . . . . - -
      A5 . . . . . G5 . E5 . . . C5 . . .
      A4 . . . . . . . C5 . . . F5 . . .
      B4 . . . D5 . . . . . . . - - - -
      C5 . . . . . . . - - - - - - - -`),
    inner: seq(`
      E4 . . . G4 . . . C5 . . . . . . .
      A4 . . . . . . . E4 . . . . . . .
      F4 . . . A4 . . . C5 . . . . . . .
      B4 . . . . . . . D5 . . . . . . .
      G4 . . . . . . . E4 . . . . . . .
      G4 . . . . . . . B4 . . . . . . .
      C5 . . . . . . . A4 . . . . . . .
      G4 . . . . . . . D5 . . . . . . .
      G4 . . . . . . . E4 . . . . . . .
      A4 . . . . . . . E4 . . . . . . .
      A4 . . . . . . . . . . . . . . .
      A4 . . . . . . . F4 . . . . . . .
      G4 . . . . . . . B4 . . . . . . .
      A4 . . . . . . . C5 . . . . . . .
      B4 . . . . . . . G4 . . . . . . .
      G4 . . . . . . . E4 . . . . . . .
      A4 . . . . . . . . . . . . . . .
      D5 . . . . . . . B4 . . . . . . .
      B4 . . . . . . . E5 . . . . . . .
      C5 . . . D5 . . . E5 . . . . . . .
      D5 . . . . . . . C5 . . . . . . .
      B4 . . . . . . . G4 . . . . . . .
      A4 . . . . . . . C5 . . . . . . .
      B4 . . . . . . . G4 . . . . . . .
      G4 . . . . . . . E4 . . . . . . .
      A4 . . . . . . . E4 . . . . . . .
      A4 . . . . . . . . . . . . . . .
      B4 . . . . . . . . . . . . . . .
      C5 . . . . . . . A4 . . . . . . .
      F4 . . . . . . . A4 . . . . . . .
      G4 . . . . . . . B4 . . . . . . .
      E4 . . . G4 . . . C5 . . . E5 . . .`),
    roots: 'C3 A2 F2 G2 C3 E2 F2 G2 C3 A2 F2 D3 E2 F2 G2 C3 F2 G2 E2 A2 D3 E2 F2 G2 C3 A2 F2 G2 A2 F2 G2 C3'.split(' '),
    stabs: chords(`G3 C4 E4 | A3 C4 E4 | A3 C4 F4 | G3 B3 D4 | G3 C4 E4 | G3 B3 E4 | A3 C4 F4 | G3 B3 D4
      | G3 C4 E4 | A3 C4 E4 | A3 C4 F4 | A3 D4 F4 | G3 B3 E4 | A3 C4 F4 | G3 B3 D4 | G3 C4 E4
      | A3 C4 F4 | G3 B3 D4 | G3 B3 E4 | A3 C4 E4 | A3 D4 F4 | G3 B3 E4 | A3 C4 F4 | G3 B3 D4
      | G3 C4 E4 | A3 C4 E4 | A3 C4 F4 | G3 B3 D4 | A3 C4 E4 | A3 C4 F4 | G3 B3 D4 | G3 C4 E4`),
  },
  // lagoon: practice in Dividia. Nothing like trail: two slow waves to a bar (6/8, so 12
  // steps), a rocking harp and a soft ocarina that comes in just after the wave.
  // The same four parts of 8 bars.
  lagoon: {
    bpm: 80, vol: 0.23, steps: 12, key: ['G4', 'major'],
    // G D Em C G Bm C D | G D Em C Am D G G | C D Bm Em C D Am D | G D Em C Am C G D
    lead: seq(`
      - - D5 . B4 . D5 . . . . .
      - - E5 . D5 . A4 . . . . .
      - - B4 . D5 . E5 . . . G5 .
      E5 . . . . . . . . . - -
      - - D5 . B4 . D5 . . . G5 .
      F#5 . . . D5 . . . B4 . . .
      - - C5 . E5 . G5 . . . . .
      F#5 . . . . . D5 . . . - -
      - - D5 . B4 . D5 . . . . .
      - - E5 . F#5 . A5 . . . . .
      G5 . . . E5 . . . B4 . . .
      - - - - - - C5 . . . E5 .
      - - E5 . G5 . A5 . . . G5 .
      F#5 . . . . . A5 . . . . .
      - - B5 . A5 . G5 . . . D5 .
      D5 . E5 . D5 . . . - - - -
      G5 . . . . . E5 . . . . .
      A5 . . . . . F#5 . . . . .
      - - F#5 . A5 . B5 . . . . .
      G5 . . . . . . . . . - -
      E5 . . . . . G5 . . . . .
      F#5 . . . D5 . . . A4 . . .
      - - C5 . D5 . E5 . . . . .
      D5 . . . . . . . - - - -
      - - D5 . B4 . D5 . . . . .
      - - E5 . D5 . A4 . . . . .
      - - B4 . D5 . E5 . . . G5 .
      E5 . . . . . - - - - - -
      - - C5 . E5 . A5 . . . G5 .
      E5 . . . . . G5 . . . E5 .
      D5 . . . . . B4 . . . . .
      A4 . . . . . . . - - - -`),
    inner: seq(`
      B4 . . . . . D5 . . . . .
      A4 . . . . . F#4 . . . . .
      G4 . . . . . B4 . . . . .
      C5 . . . . . G4 . . . . .
      B4 . . . . . G4 . . . . .
      F#4 . . . . . B4 . . . . .
      G4 . . . . . E4 . . . . .
      A4 . . . . . D5 . . . . .
      G4 . . . . . B4 . . . . .
      A4 . . . . . . . . . . .
      G4 . . . . . E4 . . . . .
      G4 . . . A4 . G4 . . . . .
      C5 . . . . . . . . . . .
      D5 . . . . . . . . . . .
      D5 . . . . . B4 . . . . .
      G4 . . . A4 . B4 . . . . .
      C5 . . . . . G4 . . . . .
      D5 . . . . . A4 . . . . .
      D5 . . . . . F#5 . . . . .
      B4 . . E5 . . D5 . . B4 . .
      G4 . . . . . C5 . . . . .
      A4 . . . . . F#4 . . . . .
      A4 . . . . . C5 . . . . .
      A4 . . . . . F#4 . . . A4 .
      G4 . . . . . B4 . . . . .
      A4 . . . . . F#4 . . . . .
      G4 . . . . . B4 . . . . .
      G4 . . . . . C5 . . . D5 .
      A4 . . . . . C5 . . . . .
      G4 . . . . . C5 . . . . .
      B4 . . . . . G4 . . . . .
      F#4 . . . . . A4 . . . C5 .`),
    roots: 'G2 D3 E2 C3 G2 B2 C3 D3 G2 D3 E2 C3 A2 D3 G2 G2 C3 D3 B2 E2 C3 D3 A2 D3 G2 D3 E2 C3 A2 C3 G2 D3'.split(' '),
    stabs: chords(`G3 B3 D4 | A3 D4 F#4 | G3 B3 E4 | G3 C4 E4 | G3 B3 D4 | B3 D4 F#4 | G3 C4 E4 | A3 D4 F#4
      | G3 B3 D4 | A3 D4 F#4 | G3 B3 E4 | G3 C4 E4 | A3 C4 E4 | A3 D4 F#4 | G3 B3 D4 | G3 B3 D4
      | G3 C4 E4 | A3 D4 F#4 | B3 D4 F#4 | G3 B3 E4 | G3 C4 E4 | A3 D4 F#4 | A3 C4 E4 | A3 D4 F#4
      | G3 B3 D4 | A3 D4 F#4 | G3 B3 E4 | G3 C4 E4 | A3 C4 E4 | G3 C4 E4 | G3 B3 D4 | A3 D4 F#4`),
  },
  // battle2: the gyms of Dividia. As brave as battle, but its own tune: it starts in E minor,
  // breaks out into G major in the middle (9 to 16), and its bass skips 3-3-2 like the harbor.
  battle2: {
    bpm: 148, pinchBpm: 164, vol: 0.47,
    // Em C D Em Em C Am B | G D Em C G D Am B | C D Em Em C D B B
    lead: seq(`
      G5 . . F#5 . . B4 . G5 . . A5 . . F#5 .
      E5 . . . . . G4 . C5 . . . - - D5 .
      F#5 . . E5 . . A4 . F#5 . . G5 . . E5 .
      E5 . . . . . B4 . . . . . - - - -
      G5 . . F#5 . . B4 . G5 . . A5 . . B5 .
      C6 . . B5 . . G5 . E5 . . . . . - -
      A5 . . G5 . . E5 . C5 . . E5 . . A5 .
      F#5 . . . D#5 . . . B4 . . . - - - -
      B5 . . . . . A5 . G5 . . D5 . . . .
      A5 . . . . . F#5 . D5 . . . E5 . F#5 .
      G5 . . . . . F#5 . E5 . . B4 . . . .
      C5 . . . E5 . . . G5 . . . A5 . B5 .
      D6 . . . . . B5 . G5 . . . A5 . B5 .
      A5 . . . F#5 . . . D5 . . . F#5 . A5 .
      C6 . . . . . A5 . E5 . . . A5 . C6 .
      B5 . . . . . . . D#5 . . . F#5 . . .
      - - E5 . G5 . E5 . C5 . . . E5 . G5 .
      - - F#5 . A5 . F#5 . D5 . . . F#5 . A5 .
      - - G5 . B5 . G5 . E5 . . . G5 . B5 .
      E6 . . . . . D6 . B5 . . . G5 . . .
      C6 . . B5 . . G5 . E5 . . G5 . . C6 .
      D6 . . C6 . . A5 . F#5 . . A5 . . D6 .
      B5 . . . F#5 . . . D#5 . . . F#5 . . .
      B5 . . . . . . . - - - - B4 . D#5 .`),
    roots: 'E2 C3 D3 E2 E2 C3 A2 B2 G2 D3 E2 C3 G2 D3 A2 B2 C3 D3 E2 E2 C3 D3 B2 B2'.split(' '),
    stabs: chords(`G3 B3 E4 | G3 C4 E4 | F#3 A3 D4 | G3 B3 E4 | G3 B3 E4 | G3 C4 E4 | A3 C4 E4 | F#3 B3 D#4
      | G3 B3 D4 | F#3 A3 D4 | G3 B3 E4 | G3 C4 E4 | G3 B3 D4 | F#3 A3 D4 | A3 C4 E4 | F#3 B3 D#4
      | G3 C4 E4 | F#3 A3 D4 | G3 B3 E4 | G3 B3 E4 | G3 C4 E4 | F#3 A3 D4 | F#3 B3 D#4 | F#3 B3 D#4`),
  },
};
