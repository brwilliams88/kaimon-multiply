// The music: every tune adds up and sounds right by the numbers, and each screen gets
// the tune of the land the trainer is in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.document ??= { addEventListener() {}, removeEventListener() {}, querySelector: () => null, visibilityState: 'visible' };
const { TRACKS } = await import('../js/core/scores.js');
const { checkAll, checkTrack, midi, KEYS, SFX_NOTES, flavorKey } = await import('../tools/check-music.mjs');
const { FLAVORS, PLAIN, tuneFor, flavorOf } = await import('../js/core/flavors.js');
const { musicLoad } = await import('../tools/music-load.mjs');
const { REGIONS } = await import('../js/data/creatures.js');
const { regionsOf } = await import('../js/core/lands.js');
const M = await import('../js/core/music.js');
const wanted = () => M.musicStatus().wanted, wantedIn = () => [M.musicStatus().wanted, M.musicStatus().wantedType];

test('every tune: bars add up, notes in the scale, no clashes on strong beats, the loop leads home', () => {
  assert.deepEqual(checkAll(), []);
  assert.deepEqual(M.MUSIC_TRACKS, ['menu', 'party', 'duet', 'battle', 'boss', 'harbor', 'boss2', 'mystery', 'trail', 'lagoon', 'battle2']);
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
  for (const s of ['grownups', 'battle', 'tower', 'mossy']) { M.musicFor(s, true, { land: 'mul' }); M.landMusic('div'); assert.equal(wanted(), null, s); }
  M.musicFor('welcome', true, { land: 'mul' }); M.landMusic('div'); assert.equal(wanted(), 'menu');
  M.musicFor('home', false, { land: 'mul' }); M.landMusic('div'); assert.equal(wanted(), null); // Music is off in Grown-ups
});

test('practice cards play their land\'s practice tune, in the flavor of the place', () => {
  for (const land of ['mul', 'div']) for (const r of regionsOf(land)) {
    M.musicFor('play', true, { land, type: r.type });
    assert.deepEqual(wantedIn(), [land === 'div' ? 'lagoon' : 'trail', r.type], r.name);
    M.landMusic(land === 'div' ? 'mul' : 'div'); assert.deepEqual(wantedIn()[1], r.type, 'a round in a place stays there');
  }
  // A mixed round has no one place: the land's plain tune. Walking the bridge changes the land.
  M.musicFor('play', true, { land: 'mul' }); assert.deepEqual(wantedIn(), ['trail', null]);
  M.landMusic('div'); assert.deepEqual(wantedIn(), ['lagoon', null]);
  M.musicFor('play', true, { land: 'mul', type: 'nowhere' }); assert.deepEqual(wantedIn(), ['trail', null]);
  M.musicFor('lightning', true, { land: 'div' }); assert.deepEqual(wantedIn(), ['lagoon', 'rush']);
  M.musicFor('nozomiSwim', true, { land: 'div' }); assert.deepEqual(wantedIn(), ['lagoon', 'water']); // Halfmoon Harbor
  assert.equal(regionsOf('div')[1].type, 'water');
  for (const s of ['play', 'lightning', 'nozomiSwim', 'isleRun']) { M.musicFor(s, false, { land: 'mul', type: 'leaf' }); assert.equal(wanted(), null, `${s}: Music is off`); }
});

test('every one of the 20 places sounds different, and every place has a flavor', () => {
  const places = [...REGIONS.map((r) => ['trail', r]), ...regionsOf('div').map((r) => ['lagoon', r])];
  assert.equal(places.length, 20);
  for (const [, r] of places) assert.equal(flavorOf(r.type), r.type, r.name);
  for (const what of [(t) => t.T.lead.join(' '), (t) => t.F.run + t.F.bass + JSON.stringify(t.F.beat)]) assert.equal(new Set(places.map(([track, r]) => what(tuneFor(track, r.type)))).size, 20);
  for (const track of ['trail', 'lagoon']) {
    assert.equal(new Set(Object.keys(FLAVORS).map((t) => tuneFor(track, t).F.lead)).size, 10, 'ten sounds for the tune');
    // The place next door is never in the same key, and the pace only moves a little.
    const row = places.filter(([t]) => t === track).map(([t, r]) => tuneFor(t, r.type).T);
    row.slice(1).forEach((T, i) => assert.notDeepEqual(T.key, row[i].key));
    for (const T of row) assert.ok(Math.abs(T.bpm / TRACKS[track].bpm - 1) <= 0.15);
  }
  // Two really different tunes: another meter, and no shared opening.
  assert.equal(TRACKS.lagoon.steps, 12); assert.equal(TRACKS.trail.steps, undefined);
  const steps = (t) => TRACKS[t].lead.filter((n) => n !== '.' && n !== '-').slice(0, 9).map(midi).map((n, i, a) => n - a[0]).join();
  assert.equal(new Set(['trail', 'lagoon', 'menu', 'battle', 'battle2', 'boss', 'duet', 'mystery'].map(steps)).size, 8);
  // Unknown places and the tunes that have no flavors play as written.
  assert.equal(tuneFor('battle', null).T, TRACKS.battle); assert.equal(tuneFor('menu', 'fire').T, TRACKS.menu); assert.equal(tuneFor('battle', 'nope').F, null);
});

test('the number keys and the correct sound fit every practice tune', () => {
  for (const track of ['trail', 'lagoon']) for (const t of [null, ...Object.keys(FLAVORS)]) {
    const { scale } = flavorKey(track, t);
    for (const n of SFX_NOTES) assert.ok(scale.includes(n), `${track} ${t}: ${n}`);
  }
});

test('practice music is light work: fewer new nodes than a battle, and no busier than Home', async () => {
  const battle = await musicLoad('battle'), harbor = await musicLoad('harbor');
  for (const track of Object.keys(PLAIN)) for (const type of [null, ...Object.keys(FLAVORS)]) {
    const l = await musicLoad(track, { type });
    assert.ok(l.made < battle.made * 0.6, `${track} ${type}: ${l.made} made a second, battle ${battle.made}`);
    assert.ok(l.nodes <= harbor.nodes, `${track} ${type}: ${l.nodes} alive, harbor ${harbor.nodes}`);
    assert.ok(l.peak <= harbor.peak, `${track} ${type}: ${l.peak} at most, harbor ${harbor.peak}`);
  }
});

test('the mystery tune plays on the Isle of X, and goes on, softer, under its cards', () => {
  for (const land of ['mul', 'div']) { M.musicFor('isle', true, { land }); M.landMusic('div'); assert.equal(wanted(), 'mystery'); }
  M.musicFor('isleRun'); assert.equal(wanted(), 'mystery');
  M.musicFor('isle'); M.musicFor('isle', false); assert.equal(wanted(), null);
});

test('every way into practice and battle says where it is', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8'), battle = readFileSync(new URL('../js/ui/battle.js', import.meta.url), 'utf8'), play = readFileSync(new URL('../js/ui/play.js', import.meta.url), 'utf8');
  assert.match(app, /const place = name === 'play' && params\.table && !params\.guide \? regionByKey\(params\.table\) : null;/);
  assert.match(app, /musicFor\(name, p\?\.settings\.music !== false, \{[^}]*type: place\?\.type \}\)/);
  assert.match(battle, /if \(!isWild \|\| big\?\.alone\) battlePlace\(/);
  assert.match(play, /setHot\(true\);[^]*renderBattle\(host[^]*setHot\(false\);/);
});
