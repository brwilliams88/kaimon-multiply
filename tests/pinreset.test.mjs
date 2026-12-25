// A forgotten parent PIN: wait a day in plain sight, or start Family Save with an email.
// Neither erases anything, and the wait never leaves this device. Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const HOST = process.env.KAIMON_TEST_HOST || 'brwilliams88.github.io', PREVIEW = HOST === 'localhost';
const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
globalThis.location = { hostname: HOST, host: HOST, origin: 'https://' + HOST, pathname: '/kaimon-multiply/', href: `https://${HOST}/kaimon-multiply/`, search: '', hash: '' };
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true, userAgent: 'test' }, configurable: true });
globalThis.addEventListener ??= () => {}; globalThis.dispatchEvent ??= () => true; globalThis.window ??= globalThis;
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
const node = () => ({ classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, style: {}, dataset: {}, offsetWidth: 0, setAttribute() {}, append() {}, appendChild() {}, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] });
globalThis.document ??= { ...node(), getElementById: () => null, createElement: node, body: node(), documentElement: node() };
const calls = [];
let known = null; // the family this email already has
globalThis.fetch = async (url, { method = 'GET', body } = {}) => {
  const path = new URL(url).pathname; calls.push({ path, method, body: body && JSON.parse(body) });
  const out = path.endsWith('/verify') ? { access_token: 'tok', refresh_token: 'ref', expires_in: 3600 } : path.endsWith('/my_family') ? known : path.endsWith('/ensure_family') ? known || 'fam-new' : path.endsWith('_updates') ? true : [];
  return { ok: true, status: 200, text: async () => JSON.stringify(out), json: async () => out };
};
const St = await import('../js/core/store.js');
const R = await import('../js/core/pinReset.js');
const UI = await import('../js/ui/pinReset.js');
const SP = await import('../js/ui/savePanel.js');
const Sync = await import('../js/core/sync.js');
const E = await import('../js/core/env.js');
const DAY = 86400000, T0 = new Date(2026, 11, 24, 15, 5).getTime(), KEY = 'kaimon.pinReset';
const fresh = async () => { delete mem[KEY]; calls.length = 0; await St.setPin('1234'); };

// Drives the Family Save panel: a tiny stand-in for its element.
function panelFor(opts) {
  const heard = {}, parts = {}, el = (value = '') => ({ value, disabled: false, matches: () => false, dataset: {}, setAttribute() {}, removeAttribute() {}, focus() {}, textContent: '', innerHTML: '', classList: { add() {}, remove() {} } });
  const panel = { isConnected: true, html: '', addEventListener: (t, fn) => { (heard[t] ||= []).push(fn); }, contains: (x) => !!x && x !== document.activeElement, getBoundingClientRect: () => ({ top: 50 }), scrollIntoView() {},
    set innerHTML(v) { this.html = v; }, get innerHTML() { return this.html; },
    querySelector: (s) => (s === '.sv-go' ? { ...el(), matches: (q) => panel.html.includes(q.slice(1, -1)) } : s === '[data-email]' ? (panel.html.includes('data-email') ? parts.email : null) : s === '[data-code]' ? (panel.html.includes('data-code') ? parts.code : null) : null) };
  parts.email = el(); parts.code = el();
  SP.bindSavePanel(panel, opts);
  const submit = async () => { const form = {}; for (const fn of heard.submit) fn({ preventDefault() {}, target: { closest: (q) => (q === '[data-sv-form]' ? form : null) } }); await new Promise((r) => setTimeout(r, 60)); };
  const untick = (key) => { const x = { dataset: { svWant: key }, checked: false }; for (const fn of heard.change) fn({ target: { closest: (q) => (q === '[data-sv-want]' ? x : null) } }); };
  return { panel, parts, submit, untick };
}

if (PREVIEW) { // run by the last test, as a private test copy
  await fresh();
  assert.ok(R.startReset(T0)); assert.equal(R.resetWaiting(T0).ready, false);
  E.setDayOffset(1); assert.equal(R.resetWaiting(T0).ready, true, 'Pretend it is tomorrow');
  E.setDayOffset(0); assert.equal(R.resetWaiting(T0).ready, false, 'and back');
  E.setDayOffset(3); R.cancelReset(); R.startReset(T0); assert.equal(R.resetWaiting(T0).ready, false, 'asked on a later test day');
  E.setDayOffset(4); assert.equal(R.resetWaiting(T0).ready, true);
  const src = readFileSync(new URL('../js/ui/pinReset.js', import.meta.url), 'utf8');
  assert.ok(src.indexOf('if (known && !IS_PREVIEW)') > 0 && src.indexOf('if (IS_PREVIEW) return showSavePanel(panel);') < src.indexOf('bindSavePanel(panel, {'));
  assert.deepEqual(calls, []);
  console.log('preview ok'); process.exit(0);
}

test('the wait is 24 hours, only one can wait, and asking again keeps the clock', async () => {
  await fresh();
  assert.equal(R.resetWaiting(T0), null); assert.equal(R.startReset(T0), true);
  assert.deepEqual(R.resetWaiting(T0 + DAY - 1), { at: T0, readyAt: T0 + DAY, ready: false });
  R.startReset(T0 + 5 * 3600000); assert.equal(R.resetWaiting(T0).at, T0);
  assert.equal(R.resetWaiting(T0 + DAY).ready, true);
  assert.equal(R.readyWords(T0 + DAY, T0).replace(/\s/g, ' '), 'tomorrow at 3:05 PM');
  assert.equal(R.readyWords(T0 + DAY, T0 + DAY - 60000).replace(/\s/g, ' '), 'today at 3:05 PM');
});
test('a clock set back never ends the wait early', async () => {
  await fresh(); R.startReset(T0);
  assert.equal(R.resetWaiting(T0 - 30 * DAY).ready, false);
  // Set back two days, asked, then put right again: play on this device knows better.
  await fresh(); const p = St.newProfile('Kai', 0, 'p-pin'); St.addProfile(p); p.updatedAt = T0;
  R.startReset(T0 - 2 * DAY);
  assert.equal(R.resetWaiting(T0 + DAY - 1).ready, false); assert.equal(R.resetWaiting(T0 + DAY).ready, true);
});
test('cancel, and the old PIN until the new one is chosen', async () => {
  await fresh(); R.startReset(T0); R.cancelReset();
  assert.equal(R.resetWaiting(T0), null); assert.equal(mem[KEY], undefined); assert.equal(await St.checkPin('1234'), true);
  R.startReset(T0); assert.equal(await St.checkPin('9999'), false); assert.ok(R.resetWaiting(T0), 'a wrong PIN changes nothing');
  assert.equal(await St.checkPin('1234'), true, 'even when it is ready');
  const src = readFileSync(new URL('../js/ui/grownups.js', import.meta.url), 'utf8');
  assert.match(src, /if \(await checkPin\(v\)\) \{ if \(resetWaiting\(\)\) \{ cancelReset\(\);/, 'the right PIN cancels');
  assert.match(src, /if \(!hasPin\(\) \|\| reset\?\.ready\)/); assert.match(src, /await setPin\(v\); finishReset\(!!reset\?\.ready\);/);
  assert.doesNotMatch(src, /erases progress/);
});
test('Home says it the whole time, cancels with a tap, and says once that it was done', async () => {
  await fresh(); assert.equal(UI.pinResetNotice(), null);
  R.startReset(Date.now());
  for (let i = 0; i < 3; i++) assert.match(UI.pinResetNotice().html, /A parent PIN reset was asked for\. <b>Tap to cancel\./);
  // One tap only asks. Keep waiting keeps the same clock, and asking for a reset again does too.
  let tap, ask = 0, gone = 0; const was = mem[KEY];
  UI.pinResetNotice().wire({ querySelector: () => ({ addEventListener: (t, fn) => { tap = fn; }, remove: () => gone++ }) }, (onGone) => { ask++; onGone(); });
  tap(); assert.deepEqual([ask, gone], [1, 1]); assert.equal(mem[KEY], was, 'the notice itself cancels nothing');
  R.startReset(Date.now() + 3600000); assert.equal(mem[KEY], was);
  assert.match(UI.cancelHTML(false), /Cancel the PIN reset\?[^]*btn-primary" data-close>Keep waiting<[^]*data-pin-gone>Cancel the reset</);
  mem[KEY] = JSON.stringify({ at: Date.now() - DAY - 1 }); 
  assert.match(UI.pinResetNotice().html, /The parent PIN reset is ready\. <b>Open Grown-ups to choose a new PIN\.<\/b>[^]*data-pin-cancel>Cancel</); assert.doesNotMatch(UI.pinResetNotice().html, /Tap to cancel/);
  await St.setPin('5678'); R.finishReset(true);
  const n = UI.pinResetNotice(); assert.match(n.html, /The parent PIN was reset on \w+day, \w{3} \d+\./);
  n.wire(); assert.equal(UI.pinResetNotice(), null);
  R.finishReset(false); assert.equal(UI.pinResetNotice(), null, 'a first PIN says nothing');
});
test('nothing about the wait is saved with a trainer, logged or sent', async () => {
  await fresh(); const before = JSON.stringify(St.allProfiles());
  R.startReset(T0); UI.pinResetNotice(); R.finishReset(true); R.doneTold(); R.startReset(T0); R.cancelReset();
  assert.equal(JSON.stringify(St.allProfiles()), before); assert.deepEqual(calls, []);
});
test('an email starts Family Save with the calls Grown-ups makes, and the boxes come first', async () => {
  for (const news of [true, false]) {
    await fresh(); known = null; let done = 0;
    const x = panelFor({ brief: true, redraw: () => { done++; } });
    for (const key of ['report', 'news']) assert.match(x.panel.html, new RegExp(`data-sv-want="${key}" checked`));
    assert.deepEqual(calls, []);
    if (!news) x.untick('news');
    x.parts.email.value = 'Papa@Example.com'; await x.submit();
    assert.deepEqual(calls.map((c) => c.path), ['/auth/v1/otp']); assert.equal(done, 0); assert.equal(St.hasPin(), true, 'the PIN stays until the code is right');
    x.parts.code.value = '123456'; await x.submit();
    const paths = calls.map((c) => c.path.replace('/rest/v1/rpc/', ''));
    assert.deepEqual(paths.slice(1, 4), ['/auth/v1/verify', 'ensure_family', news ? 'ensure_updates' : 'set_updates']);
    if (!news) assert.deepEqual(calls[3].body, { want: false });
    assert.equal(done, 1); Sync.signOut();
  }
});
test('the PIN sheet: email, the same two boxes and the button first, the rest behind one tap', async () => {
  await fresh(); const short = panelFor({ brief: true, redraw() {} }).panel.html, full = panelFor({ redraw() {} }).panel.html;
  const boxes = (h) => h.match(/<label class="sv-box">[^]*?<\/label>/g);
  assert.equal(boxes(short).length, 2); assert.deepEqual(boxes(short), boxes(full), 'word for word');
  const at = ['data-email', 'data-sv-want="report"', 'data-sv-want="news"', 'data-send', 'What is Family Save?', 'Never lost', 'Sample report'].map((x) => short.indexOf(x));
  assert.ok(at.every((n, i) => n >= 0 && (!i || n > at[i - 1])), String(at));
  for (const words of full.replace(/<[^>]+>/g, '\n').split('\n').map((x) => x.trim()).filter((x) => x.length > 25)) assert.ok(short.includes(words), words);
});
test('a device whose trainers are in Family Save only takes an email with a backup', async () => {
  known = null; await assert.rejects(Sync.verifyCode('kid@example.com', '1', { existingOnly: true }), /Nothing is backed up/);
  const src = readFileSync(new URL('../js/ui/pinReset.js', import.meta.url), 'utf8');
  assert.match(src, /known = st\.signedIn \|\| allProfiles\(\)\.some\(\(p\) => p\.family\)/);
});
test('a test copy: tomorrow moves the wait, and the email way is only to look at', () => {
  const out = execFileSync(process.execPath, [new URL(import.meta.url).pathname], { env: { ...process.env, KAIMON_TEST_HOST: 'localhost', NODE_TEST_CONTEXT: '' }, encoding: 'utf8' });
  assert.match(out, /preview ok/);
});

test('an answer saved under a far-future clock cannot make the wait endless', async () => {
  const src = await import('node:fs').then((fs) => fs.readFileSync(new URL('../js/core/pinReset.js', import.meta.url), 'utf8'));
  assert.match(src, /Math\.min\(Math\.max\(clock\(now\), \.\.\.known\), clock\(now\) \+ 7 \* DAY\)/);
});
