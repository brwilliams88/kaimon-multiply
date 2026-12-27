// The new weekly report (2.3): one set of numbers and words, shown by the app (js/core/reportPic.js)
// and by the email (tools/apps-script/Code.gs). Both must always say the same thing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { newProfile } from '../js/core/store.js';
import { answer } from '../js/core/actions.js';
import { recordGame } from '../js/core/coop.js';
import { weeklyReport, reportText } from '../js/core/report.js';
import { picWords, readWrong } from '../js/core/reportPic.js';
import { applySnapshot } from '../js/core/sync.js';

const src = readFileSync(new URL('../tools/apps-script/Code.gs', import.meta.url), 'utf8');
const blob = (b, type, name) => ({ getBytes: () => [...new Uint8Array(b)].map((x) => (x > 127 ? x - 256 : x)), setName(n) { this.name = n; return this; }, type, name });
const box = { console, Utilities: {
  newBlob: (b, t, n) => blob(Uint8Array.from(typeof b === 'string' ? Buffer.from(b) : b, (x) => x & 255), t, n),
  gzip: (b) => blob(zlib.gzipSync(Uint8Array.from(b.getBytes(), (x) => x & 255))),
  formatDate: () => 'Dec 27, 9:00 AM', getUuid: () => 'x' }, PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) } };
vm.createContext(box); vm.runInContext(src, box);
const same = (x) => JSON.parse(JSON.stringify(x));
const clean = (r) => box.cleanReport_(same(r), r.trainer, r.week);

const facts = [];
for (let a = 1; a <= 10; a++) for (let b = 1; b <= 10; b++) facts.push([`${a}x${b}`, a * b], [`${a * b}/${a}`, b]);
let seed = 11; const rnd = (n) => (seed = (seed * 16807) % 2147483647) % n;
const fake = (over = {}) => {
  const row = () => Array.from({ length: 10 }, () => rnd(11)), mul = row(), div = rnd(4) ? row() : Array(10).fill(0), sum = (a) => a.reduce((x, y) => x + y, 0);
  const [f, ans] = facts[rnd(200)]; let got = rnd(3) ? Math.max(0, ans + [1, -1, 10, -10, +f.split(/[x/]/)[0], 3][rnd(6)]) : rnd(100); if (got === ans) got = ans + 1;
  return { v: 1, land: rnd(2) ? 'mul' : 'div', rings: { mul, div }, heart: { mul: { n: sum(mul), up: rnd(3) ? rnd(8) : 0 }, div: { n: sum(div), up: sum(div) && rnd(2) ? 1 : 0 } },
    grow: rnd(3) ? Array.from({ length: 3 + rnd(4) }, (_, i) => ({ week: `2026-12-${String(6 + i * 3).padStart(2, '0')}`, n: rnd(90) })) : [],
    fresh: [[], [7], ['d8'], [6, 'd6']][rnd(4)], acc: [80 + rnd(20), rnd(3) ? 70 + rnd(30) : null], cards: 1 + rnd(200), up: rnd(4), days: 1 + rnd(7),
    mix: rnd(4) ? { f, got, n: 2 + rnd(6), wk: rnd(2) } : null, list: [{ f, n: 1 + rnd(5), got: rnd(2) ? got : null }, { f: '42/7', n: 0, got: null, twin: '6x7' }].slice(0, rnd(3)),
    team: [{ n: 'Theo', one: rnd(3), two: 1 + rnd(3) }, { n: 'Papa', one: 1, two: 0 }].slice(0, rnd(3)), ...over };
};

test('the email and the app say the same words, for 400 made-up weeks', () => {
  for (let i = 0; i < 400; i++) {
    const x = fake(), a = same(picWords(x, 'Ada')), b = same(box.picWords_(x, 'Ada'));
    assert.deepEqual(a, b);
    assert.doesNotMatch(JSON.stringify(a), /NaN|undefined|null (more|facts)|\u2014/);
  }
  for (const [f, ans] of facts) for (const got of [0, 1, ans - 1, ans + 1, ans + 7, ans + 10, 99].filter((g) => g >= 0 && g !== ans)) assert.deepEqual(same(readWrong(f, got)), same(box.readWrong_(f, got)), `${f} typed ${got}`);
});

test('a mix-up says what really happened', () => {
  const read = (f, got) => picWords(fake({ mix: { f, got, n: 3, wk: 1 } }), 'Ada').mix;
  assert.equal(read('6x7', 48).title, 'Ada mixes up 6 × 7 and 6 × 8');
  assert.match(read('6x7', 13).text, /6 \+ 7, so the times sign was read as a plus/);
  assert.match(read('3x8', 42).text, /switched around/);
  for (const [f, ans] of facts) for (let got = 0; got <= 110; got++) {
    if (got === ans) continue;
    const s = read(f, got).strip; if (!s) continue;
    assert.equal(s.steps.filter((q) => q.k === 'ok').length, 1); assert.equal(s.steps.filter((q) => q.k === 'no').length, 1);
    assert.ok(s.steps.every((q) => q.v > 0));
  }
});

const trainer = () => { const p = newProfile('Ada'); p.settings.tables = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]; return p; };
test('a wrong answer keeps what was typed, a right one or a bad value keeps nothing', () => {
  const p = trainer(); p.family = true;
  answer(p, '6x7', false, 2000, 'pad', null, { got: 48 });
  answer(p, '6x7', true, 2000, 'pad', null, { got: 42 });
  answer(p, '6x8', false, 2000, 'pad', null, { got: 1234 });
  answer(p, '6x8', false, 2000, 'pad', null, { got: '<b>' });
  answer(p, '6x8', false, 2000, 'pad');
  const day = Object.values(p.play)[0];
  assert.deepEqual(day.wa, { '6x7': { 48: 1 } });
  assert.deepEqual(p.outbox.filter((e) => e.k === 'a').map((e) => e.d.v), [48, undefined, undefined, undefined, undefined]);
});

test('typed answers add up between devices, and a second snapshot never counts them twice', () => {
  const p = trainer(), q = trainer(), day = '2026-12-20', D = { open: 0, ms: 0, a: 2, c: 0, n: 0, h: {}, bonus: 0 };
  p.play[day] = { ...D, wa: { '6x7': { 48: 1 } } }; q.play[day] = { ...D, wa: { '6x7': { 48: 2, 36: 1 }, '6x8': { 54: 1 } } };
  applySnapshot(p, same(q));
  assert.deepEqual(p.play[day].wa, { '6x7': { 48: 3, 36: 1 }, '6x8': { 54: 1 } });
  applySnapshot(p, { play: { [day]: { a: 1 } } }); // an older version's save has none
  assert.deepEqual(p.play[day].wa['6x8'], { 54: 1 });
  assert.match(readFileSync(new URL('../js/core/sync.js', import.meta.url), 'utf8'), /'kn\.\*', 'wa\.\*\.\*'\]/);
});

test('two games on two devices are told from one shared device', () => {
  const p = trainer(); answer(p, '6x7', true, 2000, 'pad');
  recordGame(p, { k: 'far', id: 'a', n: 'Theo', look: null }, { r: 'g1', end: 1, pts: 5 });
  recordGame(p, { k: 'pal', id: 'b', n: 'Papa', look: null }, { r: 'g2', end: 1, pts: 5 });
  const r = weeklyReport(p);
  assert.deepEqual(r.pic.team, [{ n: 'Papa', one: 1, two: 0 }, { n: 'Theo', one: 0, two: 1 }].sort((a, b) => r.pic.team.findIndex((q) => q.n === a.n) - r.pic.team.findIndex((q) => q.n === b.n)));
  assert.match(reportText(r), /Theo: 1 game, on two devices/);
  assert.match(reportText(r), /Papa: 1 game, sharing one device/);
});

test('the script takes a real report, and throws out a made-up one', () => {
  const p = trainer(); for (let i = 0; i < 6; i++) answer(p, '6x7', i > 2, 2000, 'pad', null, { got: i > 2 ? 42 : 48 });
  const r = weeklyReport(p), d = clean(r);
  assert.deepEqual(same(box.picWords_(d.pic, d.trainer)), same(picWords(r.pic, 'Ada')));
  const bad = clean({ ...r, pic: { v: 1, land: '<x>', rings: { mul: ['<b>', 99, -4], div: 'no' }, heart: 7, grow: [{ week: '<i>', n: 5 }], fresh: ['<u>', 7], acc: ['x', 900], up: 1e9,
    mix: { f: '6x7<script>', got: 48, n: 3 }, list: [{ f: '../../x', n: 3 }, null, { f: '6x7', n: 2, got: '<img>' }], team: [{ n: '<img src=x>', one: 1 }, 5] } });
  assert.equal(bad.pic.land, 'mul'); assert.equal(bad.pic.mix, null); assert.deepEqual(same(bad.pic.fresh), [7]); assert.deepEqual(same(bad.pic.grow), []);
  assert.deepEqual(same(bad.pic.list), [{ f: '6x7', n: 2, got: null, twin: null }]);
  assert.doesNotMatch(box.renderPic_(bad, { grow: 'cid:growth' }), /<img src=x|<script|<b>99/);
  assert.equal(clean({ ...r, pic: undefined }).pic ?? null, null);
  assert.match(box.renderReportEmail_(clean({ ...r, pic: undefined }), {}), /Ada/, 'a game that has not updated still gets its report');
});

test('the email: every picture is there, all white, no red, no em dashes, and a real chart', () => {
  for (let i = 0; i < 30; i++) {
    const p = trainer(); answer(p, '6x7', false, 2000, 'pad', null, { got: 48 });
    const real = clean(weeklyReport(p)); real.pic = fake();
    const html = box.renderPic_(real, { grow: 'cid:growth', stopUrl: 'https://x.test/stop' });
    for (const [, name] of html.matchAll(/assets\/email\/week\/([^"?]+)/g)) assert.ok(existsSync(new URL(`../assets/email/week/${name}`, import.meta.url)), name);
    assert.equal(html.match(/.{0,80}(?:\u2014|undefined|NaN|playkaimon).{0,40}/)?.[0], undefined);
    // Nothing red or pink anywhere (Blair, Dec 27: "harsh").
    for (const [, c] of html.matchAll(/#([0-9A-F]{6})\b/gi)) { const [R, G, B] = [0, 2, 4].map((k) => parseInt(c.slice(k, k + 2), 16)); assert.ok(!(R > G + 60 && R > B + 60 && G < 170), `#${c}`); }
  }
  const png = Buffer.from(box.growBlob_(fake({ grow: [27, 38, 55].map((n, i) => ({ week: `2026-12-${6 + i * 7 < 10 ? '0' : ''}${6 + i * 7}`, n })) })).getBytes().map((x) => x & 255));
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  const w = png.readUInt32BE(16), h = png.readUInt32BE(20); let at = 8, idat = [];
  while (at < png.length) { const n = png.readUInt32BE(at), t = png.subarray(at + 4, at + 8).toString(); assert.equal(zlib.crc32 ? zlib.crc32(png.subarray(at + 4, at + 8 + n)) : 0, zlib.crc32 ? png.readUInt32BE(at + 8 + n) : 0); if (t === 'IDAT') idat.push(png.subarray(at + 8, at + 8 + n)); at += 12 + n; }
  assert.ok(zlib.inflateSync(Buffer.concat(idat)).length >= w * h && w > 500);
});
