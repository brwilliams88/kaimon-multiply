// The real game has no test trainers and no test day, even with the key saved.
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const mem = { 'kaimon.test.dayOffset': '3' };
const read = [];
globalThis.localStorage = { getItem: (k) => { read.push(k); return mem[k] ?? null; }, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
globalThis.location = { hostname: 'brwilliams88.github.io', search: '', hash: '' };
const listeners = [];
globalThis.document = { addEventListener: (type) => listeners.push(type) };
globalThis.addEventListener = () => {};
globalThis.window = globalThis;
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });

const E = await import('../js/core/env.js');
const fromEnv = listeners.length; // before anything else adds its own
const St = await import('../js/core/store.js');
const T = await import('../js/core/testTrainers.js');
const { testPanel } = await import('../js/ui/testPanel.js');

test('the saved test day is never read', () => {
  const d = new Date(2026, 11, 24, 12);
  assert.equal(E.IS_PREVIEW, false);
  assert.equal(E.dayOffset(), 0);
  assert.equal(St.today(d.getTime()), '2026-12-24');
  assert.equal(E.previewBanner(), '');
  assert.ok(!read.includes(E.DAY_KEY));
  E.setDayOffset(0);
  assert.equal(mem[E.DAY_KEY], '3', 'nor written');
  assert.equal(fromEnv, 0, 'no click listener for Back to today');
});

test('no test trainer can be made, and the panel draws nothing', () => {
  for (const { key } of T.TEST_TRAINERS) assert.throws(() => T.addTestTrainer(key), /test copy/);
  assert.equal(St.allProfiles().length, 0);
  const box = { innerHTML: '', addEventListener() { throw new Error('must not bind'); } };
  testPanel(box);
  assert.equal(box.innerHTML, '');
});

test('only the preview panel loads the test files, and only a test copy opens that panel', () => {
  const src = (f) => readFileSync(new URL('../js/' + f, import.meta.url), 'utf8');
  const files = ['core', 'ui', 'data'].flatMap((d) => readdirSync(new URL(`../js/${d}/`, import.meta.url)).map((f) => `${d}/${f}`)).concat('app.js');
  const using = (name) => files.filter((f) => new RegExp(`(from|import\\()\\s*'[./]*(\\w+/)?${name}\\.js'`).test(src(f)));
  assert.deepEqual(using('testPanel'), ['ui/previewPanel.js']);
  assert.deepEqual(using('testTrainers'), ['ui/testPanel.js']);
  assert.match(src('ui/previewPanel.js'), /import\('\.\/testPanel\.js'\)/);
  assert.equal(src('ui/grownups.js').match(/previewPanel\(tools/g).length, 1);
  assert.match(src('ui/grownups.js'), /if \(IS_PREVIEW\) \{ showSavePanel\(savePanel\); previewPanel\(tools/);
});
