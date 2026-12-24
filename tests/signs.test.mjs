// Every ÷ on screen is the drawn sign (js/ui/equation.js): a typed one in bold or outlined
// text reads as a plus, and telling ÷ from + is the whole game in Dividia.
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
globalThis.addEventListener ??= () => {};
globalThis.innerWidth ??= 390; globalThis.innerHeight ??= 844;
globalThis.window ??= globalThis;
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
globalThis.document ??= { addEventListener() {}, removeEventListener() {}, querySelector: () => null, body: { dataset: {} }, documentElement: { classList: { add() {}, remove() {}, contains: () => false } } };
const { newProfile } = await import('../js/core/store.js');
const { eqHTML, eqFit, withSigns, typedSigns, DIV_SIGN } = await import('../js/ui/equation.js');
const { signText, kindError, codeError, NO_NET, nameFit, nameW } = await import('../js/ui/dom.js');
const { nextCard } = await import('../js/ui/home.js');
const { questsCard } = await import('../js/ui/quests.js');
const { mapHTML, tabsHTML, LAYOUTS } = await import('../js/ui/map.js');
const { trophyCaseHTML } = await import('../js/ui/trophy.js');
const { coopTileHTML } = await import('../js/ui/coop.js');
const { questsFor } = await import('../js/core/quests.js');
const { dexCounts } = await import('../js/core/game.js');
const { weeklyReport } = await import('../js/core/report.js');
const { cardFor } = await import('../js/core/facts.js');

const trainer = () => { const p = newProfile('Ada', 0, 'p-signs'); p.land = 'div'; p.stats.answers = 200; return p; };
const clean = (html, what) => assert.deepEqual(typedSigns(html), [], `${what} shows a typed ÷`);

test('typedSigns finds a typed ÷ in text, and not in labels or beside a drawn sign', () => {
  assert.equal(typedSigns('<button>Play the ÷1s</button>').length, 1);
  assert.equal(typedSigns('<h2><b>÷3s</b> medal</h2>').length, 1);
  clean('<button aria-label="Practice the ÷3s">Go</button>', 'a label');
  clean(`<button>Play the ${DIV_SIGN}1s</button>`, 'a drawn sign');
});

test('signText is safe, draws the sign and keeps it with its number', () => {
  const t = signText('Play the ÷7s & <b>');
  clean(t, 'signText');
  assert.match(t, /^<span class="sg">Play the <span class="op-tag"><svg.*<\/span>7s<\/span> &amp; &lt;b&gt;<\/span>$/);
  assert.equal(signText('Play the 7s'), 'Play the 7s'); // Multara text is untouched
  clean(withSigns('42 ÷ 6 = 7'), 'withSigns');
});

test('headings, buttons and quest lines in Dividia never hold a typed ÷', () => {
  const p = trainer(), base = { table: 'd3', facts: [], count: 2, next: 'gold', frac: 0.2 };
  for (const nu of [{ kind: 'region', first: true }, { kind: 'region', fresh: true }, { kind: 'region' }, { kind: 'weak', why: 'slow' }, { kind: 'weak', facts: ['24/3', '27/3'] }, { kind: 'shine' }, { kind: 'tricky', facts: ['24/3', '27/3'] }, { kind: 'gym' }]) {
    const html = nextCard(p, { ...base, ...nu });
    clean(html, `Next up (${nu.kind})`);
    assert.match(html, /op-div|Battle Farmer Trey/);
  }
  let named = 0;
  for (let i = 0; i < 40; i++) {
    p.id = 'p-signs-' + i;
    if (questsFor(p).some((q) => q.kind === 'table')) named++;
    clean(questsCard(p), 'the quests card');
  }
  assert.ok(named > 5, 'the test saw quest lines with a table');
  for (const L of Object.values(LAYOUTS)) clean(mapHTML(p, L), 'the map');
  clean(tabsHTML(p), 'the land tabs');
  clean(trophyCaseHTML(p), 'the Trophy case');
  p.stats.answers = 40; clean(coopTileHTML(p), 'the Times Two tile');
});

// The screens that can't be built here: read the code. A region's tag ("÷7s"), a fact
// ("42 ÷ 7") or a gym's name put into markup has to go through signText or withSigns.
test('no screen puts a region tag or a fact into markup without drawing its sign', () => {
  const dir = new URL('../js/ui/', import.meta.url), bad = [];
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.js') && x !== 'equation.js')) {
    readFileSync(new URL(f, dir), 'utf8').split('\n').forEach((line, i) => {
      if (!/[<>]/.test(line.replace(/=>/g, ''))) return;
      for (const m of line.matchAll(/\$\{(?:esc\()?(?:regionTag|factText|factTextFull|gymLabel|tipText|foundIn)\(/g)) {
        const before = line.slice(0, m.index);
        if (/(?:aria-label|title|alt)="[^"]*$/.test(before)) continue; // read out, not shown
        if (/\{opName\([^<]*$/.test(before)) continue; // battle.js: the same, for a longer choice of names
        if (/(?:signText|withSigns|toast|say)\((?:[^()]|\([^()]*\))*$/.test(before)) continue; // drawn around it
        bad.push(`${f}:${i + 1} ${m[0]}`);
      }
      for (const m of line.matchAll(/>[^<>`'$]*÷/g)) bad.push(`${f}:${i + 1} ${m[0]}`);
    });
  }
  // Grown-ups' line on how to read the division grid goes through withSigns as a whole.
  assert.deepEqual(bad.filter((b) => !/^grownups\.js:\d+ >/.test(b)), []);
});

test('an equation says how wide it is, so its box can shrink it to fit', () => {
  const w = (c, o) => +eqFit(c, o).slice(5);
  assert.ok(w('30/3', { done: true }) > w('24/4', { done: true }));
  assert.ok(w('10x10', { done: true }) > w('10x9', { done: true }));
  assert.ok(w(cardFor('10x10', 'b')) > w(cardFor('3x4', 'b')));
  for (const f of ['play.js', 'coopCatch.js']) {
    const src = readFileSync(new URL('../js/ui/' + f, import.meta.url), 'utf8');
    for (const m of src.matchAll(/<div class="(?:qplate|card-q)[^>]*>/g)) assert.match(m[0], /eqFit\(/, `${f}: ${m[0]}`);
  }
  assert.match(eqHTML('30/3'), /is-div/);
});

test('raw browser errors never reach the screen', () => {
  for (const m of ['Failed to fetch', 'Load failed', 'NetworkError when attempting to fetch resource.', 'The Internet connection appears to be offline.']) assert.equal(kindError(new TypeError(m)), NO_NET);
  assert.match(kindError(new TypeError('x is not a function')), /Try again in a minute/);
  assert.match(kindError(new Error('Error 502')), /Try again in a minute/);
  assert.equal(kindError(new Error('That trainer was deleted from the family.')), 'That trainer was deleted from the family.');
  assert.match(codeError(new URIError('URI malformed')), /doesn’t look right/);
  assert.match(codeError(new SyntaxError('Unexpected token')), /doesn’t look right/);
  assert.equal(codeError(new Error('That backup code is not valid.')), 'That backup code is not valid.');
});

test('every count of Kaimon comes from dexCounts', () => {
  const p = trainer();
  p.dex.puddlepup = { seen: 1, caught: 1, shiny: 0 };
  p.dex.papazilla = { seen: 1, caught: 0, shiny: 0 };
  const n = dexCounts(p), r = weeklyReport(p, { now: Date.now() });
  assert.deepEqual(r.dex, { caught: n.caught, total: n.total });
  for (const f of readdirSync(new URL('../js/ui/', import.meta.url))) assert.doesNotMatch(readFileSync(new URL('../js/ui/' + f, import.meta.url), 'utf8'), /SPECIES\.length/, f);
});

test('Papa’s Gym 2 has a badge in the case, only for trainers who have been to Dividia', () => {
  const p = newProfile('Ada', 0, 'p-papa2');
  assert.doesNotMatch(trophyCaseHTML(p), /papa2/);
  assert.match(trophyCaseHTML(p), /0 of 11 badges/);
  p.land = 'div';
  assert.match(trophyCaseHTML(p), /0 of 22 badges/);
  p.battles.champs.dpapa = 1;
  assert.match(trophyCaseHTML(p), /1 of 22 badges/);
  assert.match(trophyCaseHTML(p), /Papa 2 badge, earned/);
});

test('long names are never cut: two words take two lines, one long word gets smaller', () => {
  assert.equal(nameFit('Clover Unibud'), ' two');
  assert.equal(nameFit('Supernovasaur'), ' long');
  assert.equal(nameFit('Puddlepup'), '');
});

test('a name says how wide it really is, so its box can fit it', () => {
  const w = (n) => +nameW(n).slice(5);
  assert.ok(w('Moonmonarch') > w('Twinklesaur'), 'the same number of letters, but wider');
  assert.equal(w('Clover Unibud'), w('Unibud') > w('Clover') ? w('Unibud') : w('Clover'));
  assert.ok(Math.abs(w('Moonmonarch') - 6.41) < 0.1, 'as measured in the game font');
});

test('the version history says the same in the app and in CHANGELOG.md', async () => {
  const { CHANGELOG, VERSION } = await import('../js/data/changelog.js');
  const md = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8');
  const now = CHANGELOG[0], part = md.split(/\n## /).find((s) => s.startsWith(`v${VERSION} `));
  assert.equal(now.version, VERSION);
  assert.equal(part.split('\n')[0], `v${now.version} (${now.date}) ${now.title}`);
  assert.deepEqual(part.split('\n').filter((l) => l.startsWith('- ')).map((l) => l.slice(2)), now.items);
  assert.doesNotMatch(now.items.join(' '), /\u2014|pok[eé]mon/i);
});
