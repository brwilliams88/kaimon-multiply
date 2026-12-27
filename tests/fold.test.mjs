// Folding phones: an open iPhone Duo is a small, short tablet, and a fold only changes the
// size of the page. Sizes are what Safari gives a page. Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
const HOST = 'brwilliams88.github.io';
globalThis.location = { hostname: HOST, host: HOST, origin: 'https://' + HOST, pathname: '/kaimon-multiply/', href: `https://${HOST}/kaimon-multiply/`, search: '', hash: '' };
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true, userAgent: 'test' }, configurable: true });
globalThis.addEventListener ??= () => {};
globalThis.window ??= globalThis;
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
globalThis.document ??= { addEventListener() {}, removeEventListener() {}, querySelector: () => null, body: { dataset: {} }, documentElement: { classList: { add() {}, remove() {}, contains: () => false } } };
globalThis.fetch = async () => { throw new Error('no network in tests'); };
const { binderLayout } = await import('../js/ui/kaidex.js');

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
// Does a media query with only sizes and orientation match a page this big?
const matches = (q, w, h) => q.split(',').some((part) => [...part.matchAll(/\(([\w-]+): *([\w.]+)\)/g)].every(([, k, v]) => {
  const n = parseFloat(v);
  return { 'min-width': w >= n, 'max-width': w <= n, 'min-height': h >= n, 'max-height': h <= n, orientation: v === (w > h ? 'landscape' : 'portrait') }[k];
}));

test('the Kaidex opens to two pages when the phone is unfolded sideways', () => {
  assert.deepEqual(binderLayout(951, 585), { cols: 3, rows: 2, pages: 2 });
  assert.equal(binderLayout(951, 669).pages, 2);
  assert.equal(binderLayout(669, 867).pages, 1);
  for (const [w, h] of [[382, 580], [594, 368], [385, 571]]) assert.equal(binderLayout(w, h).pages, 1);
  // Everything else is as it was: phones, a big phone sideways, iPads.
  assert.deepEqual(binderLayout(390, 844), { cols: 3, rows: 3, pages: 1 });
  assert.deepEqual(binderLayout(932, 430), { cols: 3, rows: 2, pages: 2 });
  // Sideways with Display Zoom on, and an iPad mini or a Duo in any browser: still two pages.
  for (const [w, h] of [[819, 576], [819, 504], [844, 390], [1024, 768], [1133, 744], [951, 470], [800, 700]]) assert.equal(binderLayout(w, h).pages, 2, `${w}x${h}`);
  for (const [w, h] of [[744, 1133], [669, 951], [576, 819]]) assert.equal(binderLayout(w, h).pages, 1, `${w}x${h}`);
  assert.deepEqual(binderLayout(820, 1180), { cols: 4, rows: 4, pages: 1 });
  assert.deepEqual(binderLayout(1180, 820), { cols: 3, rows: 3, pages: 2 });
});

test('a fold never turns a Kaidex page: only the trainer moves the spot', () => {
  const src = read('js/ui/kaidex.js');
  const resize = src.slice(src.indexOf('const onResize'), src.indexOf("addEventListener('resize', onResize)"));
  assert.ok(resize.length > 100);
  assert.doesNotMatch(resize, /mark\(\)|spot =/, 'a new size reads the spot and never writes it');
  assert.match(src, /if \(view\.clientWidth !== drawnW\) return;/, 'a scroll made by the resize is not a page turn');
});

test('Home is one column or two at every size, never half of each', () => {
  const two = read('css/app.css').match(/@media ([^{]+)\{\s*\.home2 \.home-main \{ grid-template-columns/)[1];
  const one = read('css/map.css').match(/@media ([^{]+)\{\s*\.home2 \.home-main \{ display: flex/)[1];
  for (let w = 300; w <= 1400; w += 7) for (let h = 300; h <= 1400; h += 7) assert.notEqual(matches(two, w, h), matches(one, w, h), `${w}x${h}`);
  for (const [w, h] of [[899, 585], [900, 499], [900, 500], [951, 585], [999, 499], [999, 500], [1000, 400]]) assert.notEqual(matches(two, w, h), matches(one, w, h), `${w}x${h}`);
  assert.ok(matches(two, 951, 585), 'open sideways: Play sits beside the map');
});

test('the folding phone rules leave iPads and phones alone, and load last', () => {
  const css = read('css/fold.css');
  const sizes = [...css.matchAll(/@media ([^{]+)\{/g)].map((m) => m[1]).filter((q) => q.includes('width'));
  assert.equal(sizes.length, 4);
  for (const [w, h] of [[390, 844], [375, 553], [320, 568], [744, 1050], [768, 954], [820, 1180], [1180, 820], [1366, 650]]) for (const q of sizes) assert.ok(!matches(q, w, h), `${w}x${h} matches ${q}`);
  assert.ok(sizes.some((q) => matches(q, 669, 867)) && sizes.some((q) => matches(q, 951, 585)));
  const links = [...read('index.html').matchAll(/href="(css\/[\w]+\.css)"/g)].map((m) => m[1]);
  assert.equal(links.at(-1), 'css/fold.css');
});
