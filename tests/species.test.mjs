// Unit tests for species data and picture lookups (js/data/creatures.js, js/core/art.js).
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, existsSync } from 'node:fs';

const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };

const root = new URL('..', import.meta.url).pathname;
const { SPECIES, byId, TYPES } = await import('../js/data/creatures.js');
const A = await import('../js/core/art.js');
const S = await import('../js/core/assets.js');
const G = await import('../js/core/game.js');
const { ART_FILES } = await import('../js/data/artFiles.js');
const { newProfile } = await import('../js/core/store.js');
const { opponent } = await import('../js/core/battle.js');
const { coopEncounter } = await import('../js/core/coop.js');
const { xpFor, arrivalLevel } = await import('../js/core/levels.js');
const { regionsOf } = await import('../js/core/lands.js');
const { forEmail } = await import('../js/core/mailer.js');

// The first 58, exactly as they were in v1.2.2. These ids are in every save.
const FIRST = 'kaimo kaizen kaizenith kaiko kaiflare kaiblaze kipbun kiplume kipstar mossfawn fernbuck elderoak unibud puddlepup wavehound tsunamastiff twinfin duoshark kindlekid cinderam triblaze coalbit magmaw zippit gustwing quadrastorm nimbaa voltfoal thundermare stormstallion fivolt pentavolt gemmo quartzadillo hexaguard glimmole flurrypup rimewolf blizzardfang snoozle yetitan bolty gearpus octomech arachnut kittnyx duskprowl ninefang lumoth moonmonarch twinklesaur meteorex supernovasaur saturnail multiplix aurorix hundragon papazilla'.split(' ');

test('#001 to #058 keep their ids, numbers and pictures, and so do Kairo and Kairos', () => {
  assert.equal(FIRST.length, 58);
  FIRST.forEach((id, i) => {
    const s = SPECIES[i], n = String(i + 1).padStart(3, '0');
    assert.equal(s.id, id);
    assert.equal(s.num, i + 1);
    assert.equal(A.kaimonSrc(s), `assets/kaimon/${n}.webp`);
    assert.equal(A.kaimonSrc(s, { shiny: true }), `assets/kaimon/shiny/${n}.webp`);
    assert.equal(A.kaimonSrc(i + 1), `assets/kaimon/${n}.webp`, 'by number, for older screens');
    assert.equal(s.land, 'mul');
    assert.deepEqual(s.types, [s.type]);
  });
  assert.deepEqual(SPECIES.slice(108, 110).map((s) => s.id), ['mythic', 'kairos']);
  assert.deepEqual(SPECIES.slice(108, 110).map((s) => A.kaimonSrc(s)), ['assets/kaimon/059.webp', 'assets/kaimon/060.webp']);
  assert.equal(new Set(SPECIES.map((s) => s.id)).size, SPECIES.length);
  assert.equal(new Set(SPECIES.map((s) => s.art)).size, SPECIES.length);
  assert.deepEqual(SPECIES.map((s) => s.num), SPECIES.map((_, i) => i + 1));
});

test('the new Kaimon', () => {
  const pick = (id) => { const { types, region, land, rarity, stages, mega } = byId(id); return [types, region, land, rarity, stages, mega?.name || null]; };
  assert.deepEqual(pick('slipocroc'), [['leaf', 'dragon'], 1, 'mul', 'rare', 2, null]);
  assert.deepEqual(pick('octobuddy'), [['metal'], 8, 'mul', 'uncommon', 1, 'Mega Octobuddy']);
  assert.deepEqual(pick('xybuddy'), [['fire', 'wind'], 'legend', 'div', 'legendary', 1, null]);
  assert.deepEqual(pick('dividix'), [['legend'], 'legend', 'div', 'legendary', 1, null]);
  assert.equal(byId('xybuddy').minBuddy, undefined); // caught in the Cave of X (isle.js)
  assert.equal(byId('xybuddy').name, 'XYbuddy');
  assert.deepEqual(SPECIES.filter((s) => s.drawnBy).map((s) => [s.id, s.drawnBy]), [['slipocroc', 'Maxwell'], ['octobuddy', 'Sebby'], ['xybuddy', 'Maxwell'], ['mossyshark', 'Kai'], ['glitcher', 'Kai'], ['mythic', 'Kai'], ['kairos', 'Kai'], ['fry', 'Kai'], ['rockodile', 'Maxwell']]);
  assert.deepEqual(SPECIES.filter((s) => s.sketch).map((s) => s.id), ['slipocroc', 'octobuddy', 'xybuddy', 'mossyshark', 'glitcher', 'mythic', 'kairos', 'fry', 'rockodile'], 'every drawing has its kid');
  for (const s of SPECIES) {
    assert.ok(!s.desc.includes('\u2014') && s.desc.length < 160, s.name);
    for (const t of s.types) assert.ok(TYPES[t], s.name);
  }
});

test('the Dividia roster: every region has its own, forms name a real Kaimon, and all of them count', () => {
  assert.equal(SPECIES.filter((s) => s.land === 'div').length, 49);
  for (const r of regionsOf('div')) {
    const own = G.regionSpecies(r.table);
    assert.ok(own.length >= 3 && own.some((s) => s.stage === 1), r.key);
    assert.ok(own.every((s) => s.land === 'div' && s.types[0] === r.type), r.key);
    assert.equal(own.filter((s) => s.variantOf).length, ['d6', 'd8'].includes(r.key) ? 0 : 1, r.key); // those two made room for Kai's Mossyshark and Glitcher
  }
  for (const s of SPECIES) { if (s.variantOf) assert.equal(byId(s.variantOf).land, 'mul'); if (s.stage < s.stages && s.region !== 'mythic') assert.ok(s.evolveAt > 0, s.id); }
  const p = newProfile('Kai', 0); p.starter = 'kaimo';
  assert.equal(G.dexCounts(p).total, SPECIES.length, 'Papazilla and Halfzilla too');
  for (const s of SPECIES) if (!A.REAL_ART.has(s.art)) assert.match(A.kaimonSrc(s), /^data:/, 'a stand-in, never another picture');
});

test('Kairo is #109 and Kairos is #110, and everyone counts in both lands', () => {
  assert.deepEqual(['scarasix', 'cometen', 'sevenguin', 'anchorgi', 'mythic', 'kairos'].map((id) => byId(id).num), [105, 106, 107, 108, 109, 110]);
  for (const land of ['mul', 'div']) { const p = newProfile('Kai', 0); p.starter = 'kaimo'; p.land = land; assert.equal(G.dexCounts(p).total, SPECIES.length); }
  const p = newProfile('Kai', 0); p.starter = 'kaimo';
  const n = G.dexCounts(p).caught;
  for (const id of ['scarasix', 'cometen', 'sevenguin', 'anchorgi']) p.dex[id] = { seen: 1, caught: 1, shiny: 0 };
  p.dex.papazilla = { seen: 3, caught: 0, shiny: 0 };
  assert.deepEqual([G.dexCounts(p).caught, G.dexCounts(p).seen], [n + 4, n + 5]);
});

test('the last four Kaimon turn up for a brand new trainer, alone and with a friend', () => {
  const p = newProfile('Kai', 0); p.starter = 'kaimo';
  const pal = { pal: true, facts: {}, dex: {} };
  for (const [id, table] of [['scarasix', 6], ['cometen', 10], ['sevenguin', 'd7'], ['anchorgi', 'd8']]) {
    const s = byId(id);
    assert.deepEqual([s.region, s.stages, s.rarity, s.minBuddy, s.art], [table, 1, 'uncommon', undefined, id]);
    const meets = (f) => { for (let i = 0; i < 1500; i++) if (f().id === id) return true; return false; };
    assert.ok(meets(() => G.pickEncounter(p, table)), id);
    assert.ok(meets(() => coopEncounter(pal, table)), id + ' with a friend');
    const lv = arrivalLevel(p, s);
    assert.ok(lv >= 1 && lv < 20, id);
    assert.ok(G.catchChance(s, 'capture', 0.15) > 0.4, id);
    if (typeof table === 'number') for (let i = 0; i < 60; i++) for (const kind of ['grunt', 'champ']) assert.ok(!opponent({ ...p, settings: { ...p.settings, tables: [table] } }, kind, kind === 'champ' ? table : null, 1).team.some((m) => m.species.id === id), 'Multara teams stay as they were');
  }
});

test('every picture asked for exists, or is a drawn stand-in', () => {
  const ok = (src) => src.startsWith('data:image/svg+xml,') || existsSync(root + src);
  for (const s of SPECIES) for (const o of [{}, { shiny: true }, { mega: true }]) assert.ok(ok(A.kaimonSrc(s, o)), s.id);
  assert.match(A.creatureArt({ ...byId('octobuddy'), megaForm: true }), /<img src="(assets|data:)/);
  assert.match(A.kaimonSrc('nobody'), /^data:/);
  for (const r of [...regionsOf('mul'), ...regionsOf('div')]) {
    for (const f of [S.sceneSrc, S.gymSrc]) for (const thumb of [false, true]) assert.ok(ok(f(S.sceneKey({ table: r.table }), thumb)), r.key);
    assert.ok(ok(S.gymInsideSrc(r.table)), r.key);
    assert.ok(ok(/src="([^"]+)"/.exec(S.badgeImg(r.table))[1]), r.key);
    for (const pose of ['base', 'talking', 'won', 'lost']) assert.ok(ok(S.trainerSrc(S.trainerKey({ kind: 'champ', table: r.table }), pose)), r.key);
    assert.ok(ok(/src="([^"]+)"/.exec(S.trainerFace(S.trainerKey({ kind: 'champ', table: r.table })))[1]), r.key);
  }
  assert.equal(S.badgeImg(7), '<img class="badge-img " src="assets/badges/7.webp" alt="" draggable="false" decoding="async">');
});

test('artFiles.js matches the folders (if not: node tools/gen-sw.mjs)', () => {
  for (const [dir, names] of Object.entries(ART_FILES)) {
    if (dir === 'trainers' || !existsSync(`${root}assets/${dir}`)) continue;
    assert.deepEqual(names, readdirSync(`${root}assets/${dir}`).filter((f) => f.endsWith('.webp')).map((f) => f.slice(0, -5)).sort(), dir);
  }
});

test('Slip-o-croc: slips past before Lv 30, can be caught after, never on another team', () => {
  const p = newProfile('Kai', 0); p.starter = 'kaimo';
  const croc = byId('slipocroc'), real = Math.random;
  const meets = () => { for (let i = 0; i < 800; i++) if (G.pickEncounter(p, 1).id === 'slipocroc') return true; return false; };
  assert.equal(meets(), false);
  Math.random = () => 0;
  try {
    assert.equal(G.shyPeek(p, 1).id, 'slipocroc');
    assert.equal(G.shyPeek(p, 2), null);
    assert.equal(G.shyPeek(p, 'd3'), null, 'it lives in Mossy Meadow only');
    assert.notEqual(coopEncounter(p, 1, { rare: true }).id, 'slipocroc');
  } finally { Math.random = real; }
  p.mons = { kaimo: { 0: { a: xpFor(30), e: 0, c: 1 } } };
  assert.equal(meets(), true);
  assert.equal(G.shyPeek(p, 1), null);
  assert.ok(arrivalLevel(p, croc) >= 28);
  for (let i = 0; i < 60; i++) for (const t of [1, 8]) for (const m of opponent({ ...p, settings: { ...p.settings, tables: [t] } }, 'grunt', null, 1).team) assert.ok(!m.species.wildOnly);
});

test('report emails only name pictures the email script can draw', () => {
  const r = forEmail({ caughtList: [{ id: 'mythic', num: 63, art: '059' }, { id: 'octobuddy', num: 60, art: 'octobuddy' }], newEntries: [], cards: 5 });
  assert.deepEqual(r.caughtList, [{ id: 'mythic', num: 59, art: '059' }]);
  assert.equal(r.cards, 5);
});
