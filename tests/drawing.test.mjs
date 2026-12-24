// Send your Kaimon: a grown-up says yes, a first name only, a picture small enough to email,
// and it still arrives with the old email script. Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const mem = {};
let room = Infinity; // how many characters the device can keep
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { if (String(v).length > room) throw new Error('QuotaExceededError'); mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
const HOST = process.env.KAIMON_TEST_HOST || 'brwilliams88.github.io'; // the last test runs this file's setup as a test copy
globalThis.location = { hostname: HOST, host: HOST, origin: 'https://' + HOST, pathname: '/kaimon-multiply/', href: `https://${HOST}/kaimon-multiply/`, search: '', hash: '' };
const net = { onLine: true, userAgent: 'test' };
Object.defineProperty(globalThis, 'navigator', { value: net, configurable: true });
globalThis.addEventListener ??= () => {};
globalThis.window ??= globalThis;
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
globalThis.document ??= { addEventListener() {}, removeEventListener() {}, querySelector: () => null, body: { dataset: {} }, documentElement: { classList: { add() {}, remove() {}, contains: () => false } } };

const calls = [];
let reply = () => ({ ok: true });
globalThis.fetch = async (url, { body } = {}) => {
  calls.push({ host: new URL(url).hostname, body: JSON.parse(body) });
  const out = reply(JSON.parse(body), body);
  if (out instanceof Error) throw out;
  return { ok: true, status: 200, text: async () => '', json: async () => out };
};
const D = await import('../js/core/drawing.js');
const S = await import('../js/ui/sendKaimon.js');
const FB = await import('../js/ui/feedback.js'), { shrinkShot } = FB;
const { waiting } = await import('../js/core/outbox.js');
const { typedSigns } = await import('../js/ui/equation.js');

const FORM = { pic: 'QUJD', name: 'Cookiepup', n: '7', op: 'div', type: 'fire', kid: 'mia', email: 'Papa@Example.com', line: 'It bakes cookies.', yes: true };
const fresh = () => { for (const k of Object.keys(mem)) delete mem[k]; calls.length = 0; room = Infinity; net.onLine = true; reply = () => ({ ok: true }); };
const NOW = Date.UTC(2026, 11, 24, 18), DAY = 86400000;

if (process.env.KAIMON_TEST_HOST) {
  // A test copy: everything looks the same, and nothing leaves.
  assert.equal(await S.submitDrawing(FORM, { now: NOW }), 'sent');
  net.onLine = false; await S.submitDrawing(FORM, { now: NOW }); net.onLine = true; await S.flushDrawings(NOW);
  assert.equal(S.queuedDrawings(), 0);
  console.log('calls:' + calls.length);
  process.exit(0);
}
test('a test copy never sends a drawing', () => {
  const out = execFileSync(process.execPath, [new URL(import.meta.url).pathname], { env: { ...process.env, KAIMON_TEST_HOST: 'localhost', NODE_TEST_CONTEXT: '' }, encoding: 'utf8' });
  assert.match(out, /calls:0/);
});

test('nothing goes out without the grown-up’s yes', async () => {
  fresh();
  for (const yes of [undefined, false, 'true', 1]) {
    assert.deepEqual(D.missing({ ...FORM, yes }).map(([f]) => f), ['yes']);
    assert.equal(D.drawingMail({ ...FORM, yes }, { device: 'd1234' }), null);
    assert.equal(await S.submitDrawing({ ...FORM, yes }, { now: NOW }), 'missing');
  }
  assert.equal(calls.length, 0); assert.equal(S.queuedDrawings(), 0); assert.equal(S.drawingsLeft(NOW), 3);
});
test('every part is asked for, in the order of the form, except the last line', () => {
  assert.deepEqual(D.missing({}).map(([f]) => f), ['pic', 'name', 'n', 'op', 'type', 'kid', 'email', 'yes']);
  assert.deepEqual(D.missing({ ...FORM, line: '' }), []);
  for (const [k, v] of [['n', '11'], ['n', '0'], ['n', '2.5'], ['op', 'add'], ['type', 'mythic'], ['type', 'constructor'], ['email', 'papa@'], ['pic', '<svg>']]) assert.deepEqual(D.missing({ ...FORM, [k]: v }).map(([f]) => f), [k], v);
});
test('first names only', () => {
  for (const [typed, want] of [['maxwell smith', 'Maxwell'], ['  Kai W.', 'Kai'], ['kai.w@example.com', 'Kai'], ['Mary-Jane Lee', 'Mary-Jane'], ['José García', 'José'], ['O’Neil', 'O’Neil'], ['かい', 'かい'], ['8 Kai', 'Kai'], ['<b>', 'B'], ['123', ''], ['', ''], [undefined, ''], ['A'.repeat(50), 'A'.repeat(20)]]) assert.equal(D.firstName(typed), want, String(typed));
  const m = D.drawingMail({ ...FORM, kid: 'maxwell smith' }, { device: 'd1234' });
  assert.equal(m.name, 'Maxwell'); assert.doesNotMatch(JSON.stringify(m), /smith/i);
});

// A stand-in for the browser's picture tools: a photo's size follows its pixels and quality.
function pictures({ w, h, per }) {
  const seen = [];
  globalThis.URL.createObjectURL = () => 'blob:x'; globalThis.URL.revokeObjectURL = () => {};
  globalThis.Image = class { set src(_) { this.naturalWidth = w; this.naturalHeight = h; queueMicrotask(() => this.onload()); } };
  globalThis.document.createElement = () => { const c = { ops: [], getContext: () => ({ fillRect: () => c.ops.push('fill'), drawImage: () => c.ops.push('draw') }), toDataURL: (t, q) => { seen.push({ w: c.width, h: c.height, t, ops: c.ops }); return 'data:image/jpeg;base64,' + 'A'.repeat(Math.round(c.width * c.height * q * per)); } }; return c; };
  return seen;
}
test('a picture is redrawn small enough to email', async () => {
  let seen = pictures({ w: 4032, h: 3024, per: 0.6 });
  const pic = await shrinkShot({}, D.PIC);
  assert.ok(pic.length > 1000 && pic.length < D.PIC.goal);
  assert.ok(seen.every((c) => c.t === 'image/jpeg' && Math.max(c.w, c.h) <= 1280 && c.ops.join() === 'fill,draw'));
  assert.ok(seen.length > 1, 'it took more than one try');
  seen = pictures({ w: 200, h: 100, per: 0.2 }); await shrinkShot({}, D.PIC);
  assert.deepEqual([seen[0].w, seen[0].h], [200, 100], 'never made bigger');
  pictures({ w: 9000, h: 9000, per: 40 });
  assert.equal(await shrinkShot({}, D.PIC), '', 'too big however small it gets');
  // The whole message, with the longest answers, fits in what the script that is live takes.
  const big = D.drawingMail({ ...FORM, pic: 'A'.repeat(D.PIC.max - 1), name: 'ñ'.repeat(99), line: '"'.repeat(999) }, { device: 'd'.repeat(40), version: '2.0.0', os: 'chromebook' });
  assert.ok(JSON.stringify(big).length < 400000);
});

test('three a day on one device', async () => {
  fresh();
  for (let i = 0; i < 3; i++) assert.equal(await S.submitDrawing(FORM, { now: NOW + i }), 'sent');
  assert.equal(await S.submitDrawing(FORM, { now: NOW + 9 }), 'limit');
  assert.equal(calls.length, 3); assert.equal(S.drawingsLeft(NOW), 0);
  assert.equal(await S.submitDrawing(FORM, { now: NOW + DAY }), 'sent');
});
test('it only goes to the mailer, and says no more than the form did', async () => {
  fresh();
  await S.submitDrawing(FORM, { now: NOW });
  assert.deepEqual(calls.map((c) => c.host), ['script.google.com']);
  assert.deepEqual(Object.keys(calls[0].body).sort(), ['device', 'drawing', 'from', 'kind', 'name', 'os', 'shot', 'stars', 'text', 'type', 'v', 'version', 'where']);
  assert.deepEqual(calls[0].body.drawing, { name: 'Cookiepup', n: 7, op: 'div', type: 'fire', line: 'It bakes cookies.', yes: true });
  assert.equal(S.queuedDrawings(), 0);
  assert.ok(!Object.values(mem).join().includes('QUJD'), 'the picture does not stay on the device');
});
test('no internet: it waits here and goes by itself later', async () => {
  fresh(); net.onLine = false;
  assert.equal(await S.submitDrawing(FORM, { now: NOW }), 'queued');
  assert.equal(calls.length, 0); assert.match(waiting().parts[0].words, /^1 drawing$/);
  net.onLine = true; reply = () => new TypeError('Failed to fetch');
  await S.flushDrawings(NOW); assert.equal(S.queuedDrawings(), 1);
  reply = () => ({ ok: true });
  assert.equal(await S.flushDrawings(NOW), 1); assert.equal(S.queuedDrawings(), 0);
});
test('a script that says "not today" gets it again tomorrow, not lost and not every minute', async () => {
  fresh(); reply = () => ({ ok: false, error: 'daily-limit' });
  assert.equal(await S.submitDrawing(FORM, { now: NOW }), 'queued');
  await S.flushDrawings(NOW + 3600000); assert.equal(calls.length, 1);
  reply = () => ({ ok: true });
  await S.flushDrawings(NOW + DAY); assert.equal(calls.length, 2); assert.equal(S.queuedDrawings(), 0);
});
test('no room on the device: it goes right away, or says so', async () => {
  fresh(); room = 100;
  assert.equal(await S.submitDrawing(FORM, { now: NOW }), 'sent');
  net.onLine = false; assert.equal(await S.submitDrawing(FORM, { now: NOW }), 'lost');
});

test('two drawings wait at most: the oldest goes, and the grown-up is told', async () => {
  fresh(); net.onLine = false;
  const send = async (name, t) => { const f = { ...FORM, name }; return [await S.submitDrawing(f, { now: NOW + t }), f.letGo]; };
  assert.deepEqual(await send('One', 0), ['queued', []]); assert.deepEqual(await send('Two', 1), ['queued', []]);
  assert.deepEqual(await send('Three', 2), ['queued', ['One']]);
  assert.equal(S.queuedDrawings(), 2);
  assert.deepEqual(JSON.parse(mem['kaimon.drawingOutbox']).map((x) => x.mail.drawing.name), ['Two', 'Three']);
  // Back online, the waiting ones go first and nothing has to leave.
  net.onLine = true;
  assert.deepEqual(await send('Four', DAY), ['sent', []]);
  assert.deepEqual(calls.map((c) => c.body.drawing.name), ['Two', 'Three', 'Four']);
});
test('a drawing never takes the last room on the device', async () => {
  fresh(); net.onLine = false; await S.submitDrawing(FORM, { now: NOW });
  const before = mem['kaimon.drawingOutbox']; room = before.length * 3; // fits, but leaves nothing for play
  assert.equal(await S.submitDrawing(FORM, { now: NOW + 1 }), 'lost');
  assert.equal(mem['kaimon.drawingOutbox'], before, 'the one that waits stays'); assert.equal(mem['kaimon.room'], undefined);
});

test('a feedback screenshot always fits the email script, and is never dropped without a word', async () => {
  const pic = 'A'.repeat(FB.SHOT.max - 4), text = '"\n'.repeat(999);
  const note = (x = {}) => ({ love: text, better: text, shot: pic, email: 'papa@example.com', name: 'Papa', place: 'home', ...x });
  assert.ok(JSON.stringify(FB.buildNote(note()).mail).length < 400000 - 50000, 'room to spare');
  pictures({ w: 4032, h: 3024, per: 0.6 });
  assert.ok((await shrinkShot({})).length < FB.SHOT.goal);
  fresh(); let n = note(); assert.equal(await FB.submitNote(n), 'sent'); assert.equal(FB.shotLost(n.id), false);
  assert.equal(calls.find((c) => c.host === 'script.google.com').body.shot.length, pic.length);
  // Too big, no room here, two waiting already, or the script said no: the words go, and it says so.
  fresh(); n = note({ shot: 'A'.repeat(FB.SHOT.max) }); await FB.submitNote(n); assert.equal(FB.shotLost(n.id), true);
  fresh(); room = 50000; net.onLine = false; n = note({ better: 'It is stuck' }); assert.equal(await FB.submitNote(n), 'queued'); assert.equal(FB.shotLost(n.id), true); assert.equal(FB.queuedFeedback().length, 1);
  fresh(); net.onLine = false;
  for (const lost of [false, false, true]) { await new Promise((r) => setTimeout(r, 2)); n = note(); await FB.submitNote(n); assert.equal(FB.shotLost(n.id), lost); }
  assert.equal(FB.queuedFeedback().length, 3);
  fresh(); reply = () => ({ ok: false, error: 'daily-limit' }); n = note(); await FB.submitNote(n); assert.equal(FB.shotLost(n.id), true);
  // A big one an older version kept: the words still go.
  fresh(); net.onLine = false; await FB.submitNote(note()); const q = JSON.parse(mem['kaimon.feedbackOutbox']); q[0].mail.shot = 'A'.repeat(800000); mem['kaimon.feedbackOutbox'] = JSON.stringify(q);
  net.onLine = true; reply = () => ({ ok: true }); await FB.flushFeedback();
  const m = calls.find((c) => c.host === 'script.google.com').body; assert.equal(m.shot, undefined); assert.ok(m.text.length > 100);
  fresh();
});

// ---------- the email script, new and old ----------
function script(src) {
  const props = { FEEDBACK_TO: 'maker@example.com' }, sent = [];
  const blob = (n) => ({ n, copyBlob: () => blob(n), setName: (x) => blob(x) });
  const ctx = vm.createContext({ console: { error() {}, log() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: (k) => { delete props[k]; }, getProperties: () => ({ ...props }) }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: { formatDate: () => '20261224', base64Decode: (x) => x, newBlob: (b, t, n) => blob(n) },
    ContentService: { MimeType: {}, createTextOutput: (t) => ({ setMimeType: () => t }) }, MailApp: { sendEmail: (m) => sent.push(m) } });
  vm.runInContext(src + '\n;globalThis.__go = doPost;', ctx);
  return { sent, go: (b) => JSON.parse(ctx.__go({ postData: { contents: JSON.stringify(b) } })) };
}
const NEW = readFileSync(new URL('../tools/apps-script/Code.gs', import.meta.url), 'utf8');
const mailOf = (over) => D.drawingMail({ ...FORM, ...over }, { device: 'd12345', version: '2.0.0', os: 'ipad' });
test('the new script shows the drawing, wants the yes and stops at three', () => {
  const s = script(NEW), m = mailOf({ line: 'Bakes <b>7</b> & more' });
  for (const bad of [{ ...m, drawing: { ...m.drawing, yes: false } }, { ...m, drawing: undefined }, { ...m, shot: '' }, { ...m, name: '' }]) assert.deepEqual(s.go(bad), { ok: false, error: 'bad-drawing' });
  assert.equal(s.sent.length, 0);
  assert.deepEqual(s.go(m), { ok: true });
  const e = s.sent[0];
  assert.equal(e.to, 'maker@example.com'); assert.equal(e.replyTo, 'papa@example.com');
  assert.match(e.subject, /own Kaimon, Cookiepup, from Mia$/);
  assert.equal(e.attachments[0].n, 'kaimon-drawing.jpg');
  for (const x of ['cid:shot', 'Cookiepup', 'Drawn by Mia', '(it divides)', '>Fire<', 'The grown-up checked', D.YES_TEXT]) assert.ok(e.htmlBody.includes(x), x);
  assert.doesNotMatch(e.htmlBody, /<b>7|screenshot|Not known/);
  s.go(m); s.go(m);
  assert.deepEqual(s.go(m), { ok: false, error: 'daily-limit' });
  assert.deepEqual(s.go({ type: 'feedback', kind: 'idea', text: 'hi', device: 'd12345' }), { ok: true }, 'feedback has its own count');
  assert.equal(+/DRAWING_DEVICE_DAILY = (\d+)/.exec(NEW)[1], D.PER_DAY);
});
test('a script from before drawings still mails the picture and every answer', async () => {
  // The old script had no 'drawing' kind: it reads any kind it doesn't know as plain feedback.
  const old = script(NEW.replace(/ drawing: 'A kid\\u2019s own Kaimon',/, ''));
  fresh(); reply = (b) => old.go(b);
  assert.equal(await S.submitDrawing(FORM, { now: NOW }), 'sent');
  const e = old.sent[0];
  assert.match(e.subject, /Feedback from Mia$/); assert.equal(e.attachments.length, 1);
  for (const x of ['Cookiepup', 'Loves the number: 7, and it divides', 'Type: Fire', 'It bakes cookies.', 'Drawn by: Mia', 'papa@example.com', D.YES_TEXT]) { assert.ok(e.body.includes(x), x); }
});

test('the words: a promise it can keep, safe text and a drawn sign', () => {
  const card = S.drawingCard({ ...FORM, name: '<img src=x>' });
  assert.doesNotMatch(card, /<img src=x/); assert.deepEqual(typedSigns(card), []);
  assert.deepEqual(typedSigns(readFileSync(new URL('../my-kaimon.html', import.meta.url), 'utf8')), []);
  for (const f of ['js/core/drawing.js', 'js/ui/sendKaimon.js', 'css/draw.css', 'my-kaimon.html', 'privacy.html']) {
    const src = readFileSync(new URL('../' + f, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /\u2014|pok[eé]mon|will (join|be in) the game/i, f);
  }
  assert.match(readFileSync(new URL('../js/ui/kaidex.js', import.meta.url), 'utf8'), /go\('grownups', \{ tab: 'help', draw: true \}\)/, 'the Kaidex button goes by the parent PIN');
});
