// QA round 3: the ferry's fare is not a first lesson, Papa's second gym is pointed to, the
// parent PIN takes a second try, the test copy shows the real Family Save panel and sends
// nothing, and the small prompts wait their turn. Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
globalThis.location = { hostname: 'localhost', host: 'localhost', origin: 'http://localhost', pathname: '/', href: 'http://localhost/', search: '', hash: '' };
const calls = [];
globalThis.fetch = async (url) => { calls.push(String(url)); throw new Error('no network in tests'); };
globalThis.addEventListener ??= () => {}; globalThis.dispatchEvent ??= () => true; globalThis.window ??= globalThis;
globalThis.innerWidth ??= 390; globalThis.innerHeight ??= 844;
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
globalThis.document ??= { addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, createElement: () => ({ classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, offsetWidth: 0, style: {}, setAttribute() {}, append() {} }), body: { dataset: {}, appendChild() {} }, documentElement: { classList: { add() {}, remove() {}, toggle() {}, contains: () => false } } };
const St = await import('../js/core/store.js');
const A = await import('../js/core/actions.js');
const N = await import('../js/core/nextup.js');
const L = await import('../js/core/legends.js');
const { startedLand, regionsOf } = await import('../js/core/lands.js');
const M = await import('../js/ui/map.js');
const T = await import('../js/core/testTrainers.js');
const F = await import('../js/ui/feedback.js');
const SP = await import('../js/ui/savePanel.js');
const SK = await import('../js/ui/sendKaimon.js');
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('a paid, a wrong and a skipped fare all lead to the same first lesson and the ÷1s', () => {
  const seen = [];
  for (const fare of ['paid', 'wrong', 'skipped', 'three days of fares']) {
    const p = T.addTestTrainer('mul') || St.active();
    St.setLand(p, 'div');
    if (fare !== 'skipped') {
      const days = fare === 'three days of fares' ? [2, 1, 0] : [0], real = Date.now;
      for (const d of days) { Date.now = () => real() - d * 86400000; const card = M.fareFor(p, 'div'); A.answer(p, card.ask, fare !== 'wrong', 2500, 'pad', null, { xp: 20 }); }
      Date.now = real;
    }
    const before = JSON.stringify([p.facts, p.play, p.tips]);
    const nu = N.nextUp(p);
    seen.push([L.needsDivLesson(p), nu.kind, nu.table, !!nu.first]);
    assert.equal(JSON.stringify([p.facts, p.play, p.tips]), before, 'reading changes nothing');
  }
  assert.deepEqual(seen, Array(4).fill([true, 'region', 'd1', true]));
});

test('a real round, or play from before days were kept, is a start', () => {
  const p = St.newProfile('Ada', 0, 'p-start');
  assert.equal(startedLand(p, 'div'), false);
  for (const f of ['4/2', '6/2', '8/2']) A.answer(p, f, true, 2000, 'pad');
  assert.equal(startedLand(p, 'div'), true); assert.equal(startedLand(p, 'mul'), false); assert.equal(L.needsDivLesson(p), false);
  const old = St.newProfile('Bo', 0, 'p-old'); old.facts['7x8'] = { a: 1, c: 1, ms: 900, days: [], fastDays: [] };
  assert.equal(startedLand(old, 'mul'), true);
});

test('Home points to Papa’s second gym once every Dividia badge is in, until it is won', () => {
  const p = St.newProfile('Ada', 0, 'p-papa2'); p.land = 'div';
  for (const f of ['4/2', '6/2', '8/2']) A.answer(p, f, true, 2000, 'pad');
  const has = () => N.suggestions(p).some((s) => s.kind === 'boss');
  regionsOf('div').slice(0, 9).forEach((r) => { p.battles.champs[r.table] = 1; });
  assert.equal(has(), false);
  p.battles.champs.d10 = 1;
  const top = N.suggestions(p)[0];
  assert.deepEqual([top.kind, top.second, top.score], ['boss', true, 95]);
  p.battles.champs.dpapa = 1; assert.equal(has(), false);
  // Multara's own Papa is the same as ever.
  const q = St.newProfile('Bo', 0, 'p-papa'); for (let n = 1; n <= 10; n++) q.battles.champs[n] = 1;
  assert.deepEqual([N.suggestions(q)[0].kind, N.suggestions(q)[0].second], ['boss', undefined]);
});

test('the PIN pad listens on its own pad, so a second try is not counted twice', () => {
  const src = read('js/ui/grownups.js'), pad = src.slice(src.indexOf('function runPinPad'), src.indexOf('export function renderGrownups'));
  assert.doesNotMatch(pad, /on\(root,/);
  assert.equal(pad.match(/on\(box,/g).length, 2);
});

test('a test copy shows the real Family Save panel, marked, and nothing in it sends or saves', () => {
  const heard = {}, panel = { addEventListener: (t, fn) => { (heard[t] ||= []).push(fn); }, innerHTML: '' };
  const kept = JSON.stringify(mem); calls.length = 0;
  SP.showSavePanel(panel);
  for (const words of [SP.TEST_NOTE, 'Never lost', 'Email me a weekly report', 'Sample report', 'Back up with your email', '6-digit code']) assert.ok(panel.innerHTML.includes(words), words);
  assert.deepEqual(Object.keys(heard).sort(), ['click', 'submit']);
  let stopped = 0;
  heard.submit[0]({ preventDefault: () => stopped++ });
  heard.click[0]({ preventDefault: () => stopped++, target: { closest: () => ({ type: 'button' }) } });
  assert.equal(stopped, 2); assert.deepEqual(calls, []); assert.equal(JSON.stringify(mem), kept);
  assert.match(read('js/ui/grownups.js'), /if \(IS_PREVIEW\) \{ showSavePanel\(savePanel\);[^}]*\} else bindSavePanel\(savePanel/);
});

test('the number pad waits for the first card', () => {
  const src = read('js/ui/play.js');
  assert.match(src, /wirePad\(root, \(v, k, e\) => \{\s*if \(S\.n === 0 && Math\.min\(performance\.now\(\), e\?\.timeStamp \|\| Infinity\) < S\.padAt\) return;/);
  assert.ok(src.indexOf('S.padAt ??=') < src.lastIndexOf('\n  next();'), 'set before the first card is dealt');
});

test('the rating prompt waits for a finished round in this big version', () => {
  const p = St.newProfile('Ada', 0, 'p-rate'); for (let n = 1; n <= 3; n++) p.battles.champs[n] = 1;
  for (const k of ['kaimon.rateRound', 'kaimon.rateAsked', 'kaimon.rateAsks', 'kaimon.myRating', 'kaimon.rated']) delete mem[k];
  assert.equal(F.shouldAskRating(p, Date.now(), '2.0.0'), false);
  mem['kaimon.rateRound'] = '1.2.3'; assert.equal(F.shouldAskRating(p, Date.now(), '2.0.0'), false, 'a round from before does not count');
  F.noteRound(); assert.equal(F.shouldAskRating(p, Date.now(), '2.0.0'), true);
  assert.match(read('js/ui/feedback.js'), /\.story, \.w2, .*storyNext\(p/, 'never on top of a story or the welcome');
});

test('Times Two’s card names no version and waits a day after Later', () => {
  const src = read('js/ui/coop.js');
  assert.doesNotMatch(src, /New in version/);
  assert.match(src, /LATER = 86400000/); assert.match(src, /introSeen\(\) \|\| waiting\(\)/);
});

test('Share Two’s sign has no outline, so its dots always stand clear of the bar', () => {
  const css = read('css/lands.css');
  for (const at of ['.st-logo-in .op-div', '.tt-me-x .op-div']) assert.match(css, new RegExp(at.replace(/[.]/g, '\\.') + ' \\{ --op-sw: 0;'));
  assert.ok(read('index.html').indexOf('css/coop.css') < read('index.html').indexOf('css/lands.css'), 'it comes after coop.css');
});

test('a Kaimon name over 20 letters says what will be sent', () => {
  assert.equal(SK.cutLine('Bloopasaurus'), '');
  assert.match(SK.cutLine('Bloopasaurus Rexington'), /<b>Bloopasaurus Rexingt<\/b>/);
  assert.doesNotMatch(SK.cutLine('<img src=x onerror=alert(1)>'), /<img/);
});

test('test trainers: a door’s day is a day of play, and XYbuddy has been seen', async () => {
  const { weeklyReport, dayKey } = await import('../js/core/report.js');
  const p = T.addTestTrainer('cave5') || St.active();
  assert.ok(p.dex.xybuddy.seen >= 1); assert.equal(p.dex.xybuddy.caught, 0);
  for (const k of Object.keys(p.got).filter((x) => x.startsWith('x:ch:'))) assert.ok(p.play[k.slice(-10)]?.a >= 8, k);
  assert.ok(weeklyReport(p, dayKey(new Date(Date.now() - 86400000))).daysPlayed >= 1);
});
