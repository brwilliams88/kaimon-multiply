// The special effects of the Isle of X (js/ui/isleFx.js, rideFx.js): they stay out of the way.
// Nothing with reduced motion, flat pictures while a 3D strip is missing, and never one
// extra moment between two cards. How they look needs a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
let calm = true;
let made = 0;
globalThis.window ??= globalThis; globalThis.addEventListener ??= () => {}; globalThis.innerWidth ??= 390; globalThis.innerHeight ??= 844;
globalThis.matchMedia = () => ({ matches: calm, addEventListener() {} });
globalThis.document = { baseURI: 'http://localhost/', addEventListener() {}, createElement: () => { made++; return null; }, querySelector: () => null, body: { appendChild() { made++; } }, documentElement: { classList: { contains: () => false } } };
globalThis.__noSfxPrerender = true;
// The strips of the island are taken off the list, as if they had not arrived.
const { ART_FILES } = await import('../js/data/artFiles.js');
const strips = ART_FILES.spin;
ART_FILES.spin = strips.filter((f) => !/^(xybuddy|x-stone|cave-key)-/.test(f));
const Fx = await import('../js/ui/isleFx.js');
const { rideFx } = await import('../js/ui/rideFx.js');
const { canSpin } = await import('../js/ui/spin.js');
const { alSays } = await import('../js/ui/isleRun.js');
const { typedX, eqHTML } = await import('../js/ui/equation.js');
const { NEED, ROUND } = await import('../js/core/isle.js');
const { SFX_NAMES, renderSamples } = await import('../js/core/sound.js');

test('reduced motion: every effect does nothing, and what comes next still comes', async () => {
  const none = () => assert.fail('a touch on the page'), host = new Proxy({}, { get: none });
  const f = Fx.field(host);
  assert.equal(f.on, false);
  f.burst(1, 1); f.comet(0, 0, 1, 1); f.implode(1, 1); f.attach(host); f.stop();
  assert.equal(Fx.solved({ querySelector: () => ({ querySelector: () => ({}) }) }), null);
  assert.equal(Fx.places(host), null);
  let n = 0;
  Fx.lairIntro({ name: 'XYbuddy' }, () => n++); assert.equal(n, 1, 'the battle opens at once');
  Fx.fireSweep(() => n++); assert.equal(n, 2);
  const lair = Fx.lairFx(host); lair.hit(host); lair.strike(host, host);
  assert.equal(await Fx.voyage(), false);
  rideFx(host, host).end();
  Fx.turn3d({ querySelector: () => ({}) }).end();
  assert.equal(Fx.fxStats().fields, 0);
  assert.equal(made, 0, 'nothing was added to the page');
  // The door is simply open, with everything on it in place.
  const cls = new Set(), torch = new Set();
  Fx.doorMoment({ classList: { add: (...c) => c.forEach((x) => cls.add(x)) }, querySelectorAll: () => [{ classList: { add: (c) => torch.add(c) } }] }, 1);
  assert.deepEqual([...cls].sort(), ['shown', 'swing', 'unlock']); assert.ok(torch.has('lit'));
  const css = read('css/isleFx.css'), still = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
  for (const c of ['.cv-fore', '.xf *', '.ir-fire::before', '.lf-warm', '.dm-stone', '.cx-stamp']) assert.ok(still.includes(c), c);
});

test('without its 3D strips the island shows the flat pictures', () => {
  for (const [name, html, pic] of [['x-stone', Fx.xStone('a'), 'assets/items/x-stone.webp'], ['cave-key', Fx.caveKey(), 'assets/items/cave-key.webp'], ['xybuddy', Fx.birdHTML(), 'assets/kaimon/xybuddy.webp']]) {
    assert.equal(canSpin(name), false);
    assert.ok(html.includes(pic), html);
    assert.doesNotMatch(html, /sp3|assets\/spin/);
    assert.match(html, /class="[^"]*(xst|xyb)-in/, 'turn3d can still flip it');
  }
  assert.equal(strips.filter((f) => /^(xybuddy|x-stone|cave-key)-(192|384)$/.test(f)).length, 6, 'and the strips are there now');
});

test('no effect adds a moment between two cards', () => {
  const run = read('js/ui/isleRun.js');
  // From a right answer to the next card: the same two waits as in 2.0.0 before the effects.
  const submit = run.slice(run.indexOf('async function submit('), run.indexOf('// ---------- the end:'));
  assert.deepEqual(submit.match(/(?:await|nap\(|wait\()[^;]*;/g).map((s) => s.trim()), ['await nap(quick(p) ? 700 : 1350);', 'await wait(quick(p) ? 160 : 240);']);
  assert.doesNotMatch(run.slice(run.indexOf('function drawSolved('), run.indexOf('function next(')), /await|setTimeout|async/);
  // The letter has turned into its number well before the card leaves, in quick mode too.
  assert.ok(Fx.SOLVE_MS < 600);
  assert.match(read('css/isleFx.css'), new RegExp(`\\.xf-n \\{[^}]*xfN \\.${Fx.SOLVE_MS / 10}s both`));
  // In the battle the effects are plain calls: nothing is awaited, and no beat changed length.
  const battle = read('js/ui/battle.js');
  assert.doesNotMatch(battle, /await[^;\n]*(lair|solved\()/);
  assert.equal(battle.match(/lair\?\.\w+\(|if \(lair\) solved\(/g).length, 4);
  for (const f of ['solved', 'doorMoment', 'lairFx', 'field', 'turn3d', 'lairIntro']) assert.notEqual(Fx[f].constructor.name, 'AsyncFunction', f);
});

test('big moments can be skipped after the first second, and never sooner', () => {
  const on = {}, keys = {}, el = { addEventListener: (k, f) => { on[k] = f; }, removeEventListener: (k) => { delete on[k]; } };
  globalThis.addEventListener = (k, f) => { keys[k] = f; }; globalThis.removeEventListener = (k) => { delete keys[k]; };
  const real = performance.now; let t = 5000, n = 0;
  performance.now = () => t;
  try {
    const ev = { key: 'Enter', preventDefault() {}, stopPropagation() {} };
    Fx.skippable(el, () => n++);
    t += 900; on.click(ev); keys.keydown(ev); assert.equal(n, 0);
    t += 200; on.click(ev); assert.equal(n, 1);
    assert.deepEqual([Object.keys(on), Object.keys(keys)], [[], []], 'and then it lets go');
  } finally { performance.now = real; }
});

test('Captain Al says something true and kind for every score', () => {
  const lines = Array.from({ length: NEED }, (_, n) => alSays(n));
  lines.forEach((l, n) => { assert.equal(/so close/i.test(l), n === NEED - 1, `${n} of ${ROUND}: ${l}`); assert.doesNotMatch(l, /\u2014|wrong|bad|fail/i); });
  assert.ok(lines[3].includes('3 times'));
  assert.match(read('js/ui/isleRun.js'), /xText\(al\)/);
  assert.match(read('js/ui/isleRun.js'), /\$\{NEED - S\.right\} more right/);
});

test('the letter stays drawn while it turns, and the new sounds are short', () => {
  assert.doesNotMatch(read("js/ui/isleFx.js").replace("x<\\/span>", ""), />x</);
  assert.deepEqual(typedX(eqHTML({ x: true, ask: 'a', left: 42, right: 6, total: 7, answer: 42, sym: '÷', op: 'div' }, { done: true })), []);
  for (const n of ['door', 'stamp', 'lair', 'wing', 'voyage']) {
    assert.ok(SFX_NAMES.includes(n), n);
    const s = renderSamples(n); assert.ok(s.length > 1000 && s.every(Number.isFinite), n);
  }
});

test('no effect can make the page wider than the screen', () => {
  const css = read('css/isleFx.css') + read('css/isle.css');
  // Every rule of its own that names the selector exactly, joined.
  const rule = (sel) => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1].split(',').some((s) => s.trim() === sel)).map((m) => m[2]).join(';');
  // Each effect lives in a box that cuts off what sticks out: the light, the thrown lock, the
  // key and the stamp of a door in .isle-end; the rest in layers of their own.
  for (const box of ['.isle-end', '.lx', '.fsw', '.vy', '.rfx', '.cv', '.il-hero']) {
    const last = rule(box).match(/overflow(-x)?:\s*(\w+)/g)?.pop();
    assert.match(last || '', /^overflow: (hidden|clip)$/, `${box} must clip`);
  }
  assert.match(rule('.isle-end'), /max-width: none/, 'as wide as the window, so the light is not cut short of its edge');
  assert.match(read('css/tower.css'), /\.overlay\.tw-catch \{[^}]*overflow: hidden/, 'the catch');
  // The door's pieces are drawn inside that box, and the full-screen ones make their own.
  assert.match(read('js/ui/isleRun.js'), /isle-end[\s\S]*ie-scene[\s\S]*dm-rays[\s\S]*dm-beam[\s\S]*dm-stamp/);
  assert.match(css, /\.battle-isle \.ladder-inline > span \{ white-space: nowrap/, 'an equation in the lesson stays on one line');
});
