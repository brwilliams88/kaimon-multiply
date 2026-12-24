// Family Save: who counts as not saved, when the game may say so, the weekly report that
// comes with saving, and the name in one place. Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, readdirSync } from 'node:fs';

const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
globalThis.location = { hostname: 'brwilliams88.github.io', host: 'brwilliams88.github.io', origin: 'https://brwilliams88.github.io', pathname: '/kaimon-multiply/', href: 'https://brwilliams88.github.io/kaimon-multiply/', search: '', hash: '' };
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true, userAgent: 'test' }, configurable: true });
globalThis.addEventListener ??= () => {};
globalThis.window ??= globalThis;
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
globalThis.document ??= { addEventListener() {}, removeEventListener() {}, querySelector: () => null, body: { dataset: {} }, documentElement: { classList: { add() {}, remove() {}, contains: () => false } } };
console.warn = () => {};

// A small stand-in for Supabase and the report mailer. Nothing leaves this file.
const db = { profiles: [], events: [], down: false }, mail = [];
let newMailer = true;
globalThis.fetch = async (url, { method = 'GET', body } = {}) => {
  const u = new URL(url), b = body ? JSON.parse(body) : null;
  const ok = (d, status = 200) => ({ ok: status < 400, status, text: async () => JSON.stringify(d), json: async () => d });
  if (u.hostname === 'script.google.com') {
    mail.push(b);
    if (b.type === 'owner') return ok(newMailer ? { ok: true, state: 'confirmed' } : { ok: false, error: 'bad-request' });
    return ok(b.type === 'invite' ? { ok: true, state: 'invited', sent: true } : { ok: true, sent: 1 });
  }
  if (db.down) return ok({ message: 'down' }, 500);
  if (u.pathname.endsWith('/profiles')) {
    if (method === 'GET') return ok(JSON.parse(JSON.stringify(db.profiles)));
    for (const r of b) { db.profiles = db.profiles.filter((x) => x.id !== r.id); db.profiles.push(r); }
    return ok(null);
  }
  if (method === 'POST') { for (const e of b) db.events.push({ ...e, seq: db.events.length + 1 }); return ok(null); }
  const from = Math.max(0, ...u.searchParams.getAll('seq').filter((x) => x.startsWith('gt.')).map((x) => +x.slice(3)));
  return ok(u.searchParams.get('k') ? [] : db.events.filter((e) => e.seq > from));
};

const St = await import('../js/core/store.js');
const F = await import('../js/core/familySave.js');
const { backupSig } = await import('../js/core/welcome2.js');
const { thisWeek } = await import('../js/core/report.js');
const N = await import('../js/core/names.js');
const { saveAskHTML, saveChipHTML } = await import('../js/ui/saveNudge.js');

const DAY = 86400000, NOW = Date.now();
let n = 0;
// A trainer with 40 catches, unless the test says otherwise.
const make = (over = {}) => { const p = St.addProfile(St.newProfile('Ada', 0, 'pSave' + n++)); p.starter = 'kaimo'; p.stats.answers = 200; p.stats.catches = 40; return Object.assign(p, over); };
const signIn = (email = 'papa@example.com') => St.setSyncState({ email, access: 'aaa.bbb.ccc', refresh: 'r', exp: Date.now() + 9e8, family: 'f', lastSeq: 0, lastSync: 0, supScan: 1 });
const fresh = () => { for (const p of St.allProfiles()) St.deleteProfile(p.id); for (const k of Object.keys(mem)) if (k !== 'kaimon.save.v1') delete mem[k]; db.profiles = []; db.events = []; db.down = false; mail.length = 0; newMailer = true; St.setSyncState(null); };
const reportOf = (p) => ['reportOn', 'reportTo', 'reportFrom'].map((k) => p.settings[k]);

// ---------- not saved, real progress ----------
test('not saved: not in Family Save, and no code that holds everything', () => {
  fresh();
  const p = make();
  assert.equal(F.notSaved(p), true);
  assert.equal(F.notSaved({ ...p, family: true }), false);
  F.noteCopied(p);
  assert.equal(F.notSaved(p), false);
  p.stats.answers++; // played on: the code is out of date
  assert.equal(F.notSaved(p), true);
  mem['kaimon.backupSaved'] = JSON.stringify({ [p.id]: backupSig(p) }); // the icon help's list counts too
  assert.equal(F.notSaved(p), false);
});
test('copying a code never tells the icon help that it was kept', () => {
  fresh(); F.noteCopied(make());
  assert.equal(mem['kaimon.backupSaved'], undefined);
});
test('real progress is a badge in either land, 3 days of play or 20 catches', () => {
  const p = (over) => ({ battles: { champs: {} }, stats: { catches: 0 }, play: {}, ...over });
  const days = (k) => Object.fromEntries(Array.from({ length: k }, (_, i) => ['2026-12-0' + (i + 1), { a: 5 }]));
  for (const [over, yes] of [[{}, false], [{ battles: { champs: { 1: 1 } } }, true], [{ battles: { champs: { d3: 1 } } }, true], [{ battles: { champs: { 1: 0 } } }, false],
    [{ stats: { catches: 19 } }, false], [{ stats: { catches: 20 } }, true], [{ play: days(2) }, false], [{ play: days(3) }, true],
    [{ play: { a: { open: 9 }, b: { open: 9 }, c: { open: 9 } } }, false]]) assert.equal(F.realProgress(p(over)), yes, JSON.stringify(over));
});

// ---------- when it may ask ----------
test('Teacher K asks once, then not for 14 days', () => {
  fresh();
  const p = make();
  assert.equal(F.askDue(p, NOW), true);
  F.noteAsked(p, NOW);
  assert.equal(F.askDue(p, NOW + 14 * DAY - 1), false);
  assert.equal(F.askDue(p, NOW + 14 * DAY), true);
  assert.equal(F.askDue(p, NOW - 400 * DAY), true); // a clock that was set back
});
test('it stops when saved, for good, and when a grown-up says so', () => {
  fresh();
  const p = make();
  assert.equal(F.askDue({ ...p, family: true }), false);
  assert.equal(F.askDue({ ...p, joined: 1 }), false); // saved before, then taken out on purpose
  F.stopAsking(p);
  assert.equal(F.askDue(p, NOW + 900 * DAY), false);
  assert.equal(F.chipDue(p), true); // the quiet chip still tells the truth
  const q = make(); F.setGuest(q, true);
  assert.equal(F.chipDue(q), false); assert.equal(F.askDue(q), false);
});
test('no real progress yet: no chip, no card', () => {
  fresh();
  const p = make(); p.stats.catches = 5;
  assert.equal(saveChipHTML(p), ''); assert.equal(saveAskHTML(p), '');
});
test('the card shows once per ask, and only the results of a finished round draw it', () => {
  fresh();
  const p = make();
  assert.match(saveAskHTML(p), /You have earned a lot!/);
  assert.equal(saveAskHTML(p), '');
  const play = readFileSync(new URL('../js/ui/play.js', import.meta.url), 'utf8');
  const calls = [...play.matchAll(/saveAskHTML\(/g)].map((m) => m.index);
  assert.equal(calls.length, 1);
  assert.ok(calls[0] > play.indexOf('function finish()') && calls[0] > play.indexOf('screen summary res'));
  for (const f of ['battle', 'lightning', 'coopCatch', 'coopRush', 'tower']) assert.doesNotMatch(readFileSync(new URL(`../js/ui/${f}.js`, import.meta.url), 'utf8'), /saveNudge/, f);
});

// ---------- the weekly report ----------
test('the report rule: only when it was never chosen and nobody is on the list', () => {
  const p = (settings) => ({ settings });
  assert.deepEqual(F.defaultReport(p({}), ' Papa@Example.com ', true, NOW), { reportOn: true, reportTo: ['papa@example.com'], reportFrom: thisWeek(NOW) });
  assert.equal(F.defaultReport(p({}), 'papa@example.com', false), null);
  assert.equal(F.defaultReport(p({ reportOn: false }), 'papa@example.com', true), null);
  assert.equal(F.defaultReport(p({ reportOn: true, reportTo: ['x@y.com'] }), 'papa@example.com', true), null);
  assert.equal(F.defaultReport(p({ reportTo: ['x@y.com'] }), 'papa@example.com', true), null);
  assert.equal(F.defaultReport(p({}), '', true), null);
});
test('saving sends everything up, then turns reports on for the ones that never chose', async () => {
  fresh(); signIn();
  const a = make(), off = make(), has = make();
  off.settings.reportOn = false; has.settings.reportOn = true; has.settings.reportTo = ['x@y.com'];
  const r = await F.saveTrainers([a.id, off.id, has.id], { report: true });
  assert.equal(r.ok, true);
  assert.deepEqual(r.reports, { [a.id]: 'confirmed' });
  assert.deepEqual(reportOf(a), [true, ['papa@example.com'], thisWeek()]);
  assert.deepEqual(reportOf(off), [false, undefined, undefined]);
  assert.deepEqual(reportOf(has), [true, ['x@y.com'], undefined]);
  assert.deepEqual(mail.map((m) => m.type), ['owner']);
  assert.equal(mem['kaimon.ownerMail'], undefined);
});
test('an unticked box changes nothing', async () => {
  fresh(); signIn();
  const p = make();
  assert.equal((await F.saveTrainers([p.id], { report: false })).ok, true);
  assert.deepEqual(reportOf(p), [undefined, undefined, undefined]);
  assert.equal(mail.length, 0);
});
test('a trainer not picked never leaves the device', async () => {
  fresh(); signIn();
  const a = make(), friend = make();
  await F.saveTrainers([a.id], { report: true });
  assert.ok(!JSON.stringify([db, mail]).includes(friend.id));
  assert.equal(friend.family, false);
});
test('a report turned off on another device stays off', async () => {
  fresh(); signIn();
  const p = make(); p.joined = 1; p.snapped = 1; p.readTo = 0;
  db.profiles = [{ id: p.id, name: p.name, avatar: 0, settings: { starter: 'kaimo', reportOn: false, setAt: { reportOn: NOW - DAY } }, created_at: 1, updated_at: 5, deleted: false }];
  await F.saveTrainers([p.id], { report: true });
  assert.equal(p.settings.reportOn, false); assert.equal(p.settings.reportTo, undefined); assert.equal(mail.length, 0);
});
test('the server is down: it does not say saved, and the report starts after it really went up', async () => {
  fresh(); signIn(); db.down = true;
  const p = make();
  assert.deepEqual(await F.saveTrainers([p.id], { report: true }), { ok: false, reports: {} });
  assert.equal(p.settings.reportOn, undefined);
  db.down = false;
  const { syncNow } = await import('../js/core/sync.js');
  assert.equal(await syncNow(), true);
  await F.settleReports(); await new Promise((r) => setTimeout(r, 20));
  assert.equal(F.wentUp(p), true); assert.equal(p.settings.reportOn, true);
});
// Saved before, then switched off here. Another device (1.2.3) may choose while it is off.
const cameBack = async () => {
  fresh(); signIn();
  const p = make();
  await F.saveTrainers([p.id], { report: false });
  const { leaveFamily, status } = await import('../js/core/sync.js');
  leaveFamily(p);
  assert.ok(status().lastSync, 'an old sync is remembered');
  return p;
};
const elsewhere = (p, settings) => { const r = db.profiles.find((x) => x.id === p.id); r.settings = { ...r.settings, ...settings, setAt: { ...r.settings.setAt, ...Object.fromEntries(Object.keys(settings).map((k) => [k, Date.now() - 5])) } }; r.updated_at = Date.now() - 5; };
const online = async (on) => { navigator.onLine = on; if (!on) return; const { syncNow } = await import('../js/core/sync.js'); await syncNow(); await F.settleReports(); };
test('saved again with no internet: an old sync does not count, and another device\u2019s choice wins', async () => {
  for (const [chose, on, to] of [[{ reportOn: false }, false, undefined], [{ reportOn: true, reportTo: ['grandma@example.com'] }, true, ['grandma@example.com']], [{ reportTo: ['grandma@example.com'] }, undefined, ['grandma@example.com']]]) {
    const p = await cameBack();
    elsewhere(p, chose);
    await online(false);
    try {
      assert.deepEqual((await F.saveTrainers([p.id], { report: true })).reports, {});
      await F.settleReports();
      assert.deepEqual(reportOf(p), [undefined, undefined, undefined], 'nothing is set while offline');
    } finally { await online(true); }
    const there = db.profiles.find((x) => x.id === p.id).settings;
    for (const s of [p.settings, there]) { assert.equal(s.reportOn, on); assert.deepEqual(s.reportTo, to); }
    assert.equal(mail.length, 0);
    assert.equal(mem['kaimon.saveReport'], undefined);
  }
});
test('saved again with no internet and nobody chose: the report starts once it is back online', async () => {
  const p = await cameBack();
  await online(false);
  await F.saveTrainers([p.id], { report: true });
  assert.equal(p.settings.reportOn, undefined);
  await online(true);
  assert.deepEqual(reportOf(p), [true, ['papa@example.com'], thisWeek()]);
  assert.deepEqual(mail.map((m) => m.type), ['owner']);
});
test('two saves with no internet: both trainers get the report later, and an unticked box takes one off', async () => {
  fresh(); signIn(); db.down = true;
  const a = make(), b = make(), c = make();
  await F.saveTrainers([a.id], { report: true });
  await F.saveTrainers([b.id], { report: true });
  await F.saveTrainers([c.id], { report: false });
  assert.deepEqual(JSON.parse(mem['kaimon.saveReport']).ids, [a.id, b.id]);
  db.down = false;
  await online(true);
  assert.deepEqual([a, b, c].map((p) => p.settings.reportOn), [true, true, undefined]);
  signIn('mama@example.com'); mem['kaimon.saveReport'] = JSON.stringify({ email: 'papa@example.com', ids: [c.id] });
  db.down = true; const d = make();
  await F.saveTrainers([d.id], { report: true });
  assert.deepEqual(JSON.parse(mem['kaimon.saveReport']), { email: 'mama@example.com', ids: [d.id] }, 'another email starts its own list');
});
test('a choice that arrives between the save and the check still wins', async () => {
  fresh(); signIn(); db.down = true;
  const p = make();
  await F.saveTrainers([p.id], { report: true });
  db.down = false;
  const { syncNow } = await import('../js/core/sync.js');
  const first = syncNow(); // its reads are done before the other device chooses
  await first; elsewhere(p, { reportOn: false });
  await F.settleReports();
  assert.equal(p.settings.reportOn, false); assert.equal(p.settings.reportTo, undefined);
});
test('a mailer from before 2.0: the usual "say yes" email goes out, with no error', async () => {
  fresh(); signIn(); newMailer = false;
  const p = make();
  assert.deepEqual((await F.saveTrainers([p.id], { report: true })).reports, { [p.id]: 'invited' });
  assert.deepEqual(mail.map((m) => m.type), ['owner', 'invite']);
  assert.ok(!('token' in mail[1]));
  assert.ok(!Object.entries(mem).some(([k, v]) => k !== 'kaimon.save.v1' && v.includes('aaa.bbb.ccc')), 'the pass is kept nowhere else');
});
test('only the signed-in email uses the pass: anyone else gets the "say yes" email', async () => {
  fresh(); signIn();
  const { invite } = await import('../js/core/mailer.js');
  await invite(make(), 'grandma@example.com', { mine: true });
  await invite(make(), 'papa@example.com'); // typed in by hand, as before
  assert.deepEqual(mail.map((m) => m.type), ['invite', 'invite']);
});

// ---------- the email script ----------
test('Code.gs: the pass has to belong to the same confirmed email, and Stop wins', () => {
  const props = {}, asked = [], logs = [];
  let user = { email: 'Papa@example.com', email_confirmed_at: '2026-01-01' }, code = 200;
  const P = { getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: (k) => { delete props[k]; }, getProperties: () => ({ ...props }) };
  const ctx = vm.createContext({ console: { error: (...a) => logs.push(a), log: (...a) => logs.push(a) },
    PropertiesService: { getScriptProperties: () => P }, LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: { formatDate: () => '20261224' }, ContentService: { MimeType: {}, createTextOutput: (t) => ({ setMimeType: () => t }) },
    UrlFetchApp: { fetch: (u, o) => { asked.push([u, o]); if (user === null) throw new Error('no net'); return { getResponseCode: () => code, getContentText: () => JSON.stringify(user) }; } } });
  vm.runInContext(readFileSync(new URL('../tools/apps-script/Code.gs', import.meta.url), 'utf8') + '\n;globalThis.__go = doPost;', ctx);
  const go = (over = {}) => JSON.parse(ctx.__go({ postData: { contents: JSON.stringify({ type: 'owner', to: 'papa@example.com', trainer: 'Ada', pid: 'pAda', device: 'd12345', token: 'aaa.bbb.ccc', ...over }) } }));
  assert.deepEqual(go(), { ok: true, state: 'confirmed' });
  assert.ok(props['c:papa@example.com|pAda']);
  assert.match(asked[0][0], /supabase\.co\/auth\/v1\/user$/); assert.equal(asked[0][1].headers.Authorization, 'Bearer aaa.bbb.ccc');
  assert.deepEqual(go({ to: 'other@example.com' }), { ok: false, error: 'not-owner' });
  const calls = asked.length;
  assert.equal(go({ token: 'nope' }).error, 'bad-request'); assert.equal(go({ token: undefined }).error, 'bad-request'); assert.equal(asked.length, calls);
  code = 401; assert.equal(go({ pid: 'pB12' }).error, 'not-owner'); code = 200;
  user = { email: 'papa@example.com' }; assert.equal(go({ pid: 'pB12' }).error, 'not-owner'); // not confirmed
  user = null; assert.equal(go({ pid: 'pB12' }).error, 'not-owner');
  user = { email: 'papa@example.com', email_confirmed_at: 'x' };
  props['x:papa@example.com|pB12'] = '1';
  assert.deepEqual(go({ pid: 'pB12' }), { ok: true, state: 'stopped' }); assert.equal(props['c:papa@example.com|pB12'], undefined);
  for (let i = 0; i < 40; i++) go();
  assert.equal(go().error, 'daily-limit');
  assert.ok(!JSON.stringify([props, logs]).includes('aaa.bbb'), 'the pass is not saved or logged');
});

// ---------- words on screen ----------
// Finds "${" inside a plain 'quoted' or "quoted" string, where it would show up as typed.
function loose(src) {
  const bad = [], stack = [];
  let i = 0, last = '';
  const template = () => { while (i < src.length) { if (src[i] === '\\') i += 2; else if (src[i] === '`') { i++; last = 'x'; return; } else if (src[i] === '$' && src[i + 1] === '{') { i += 2; stack.push('t'); last = '{'; return; } else i++; } };
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) i++;
    else if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; }
    else if (c === '/' && src[i + 1] === '*') i = src.indexOf('*/', i) + 2;
    else if (c === "'" || c === '"') { const from = ++i; while (src[i] !== c && src[i] !== '\n') i += src[i] === '\\' ? 2 : 1; if (src.slice(from, i).includes('${')) bad.push(src.slice(from, i)); i++; last = 'x'; }
    else if (c === '`') { i++; template(); }
    else if (c === '/' && (/[(,=:[!&|?{};+>]/.test(last) || !last || /\b(return|typeof|case)\s*$/.test(src.slice(Math.max(0, i - 9), i)))) { let set = false; for (i++; src[i] !== '/' || set; i++) { if (src[i] === '\\') i++; else if (src[i] === '[') set = true; else if (src[i] === ']') set = false; else if (src[i] === '\n') throw new Error('lost at ' + src.slice(i - 60, i)); } i++; last = 'x'; }
    else { if (c === '{') stack.push('b'); i++; last = c; if (c === '}' && stack.pop() === 't') template(); }
  }
  assert.equal(stack.length, 0, 'read to the end');
  return bad;
}
test('no "${" sits in a plain quoted string, where players would see it', () => {
  assert.deepEqual(loose("a ? '<b>${X}</b>' : `${b ? '${Y}' : \"z\"}`"), ['<b>${X}</b>', '${Y}']);
  assert.deepEqual(loose("x = /['`${]/g; y = `a ${`b ${c}`} 'd ${e}'`; // it's '${f}'"), []);
  for (const f of ['js/app.js', ...['js/ui/', 'js/core/'].flatMap((d) => readdirSync(new URL(d, new URL('../', import.meta.url))).filter((x) => x.endsWith('.js')).map((x) => d + x))]) assert.deepEqual(loose(readFileSync(new URL('../' + f, import.meta.url), 'utf8')), [], f);
});
test('the Save panel asks about a friend\u2019s trainer, and its heading follows the ticks', () => {
  const src = readFileSync(new URL('../js/ui/savePanel.js', import.meta.url), 'utf8');
  assert.match(src, /A friend’s trainer on this device\? Untick it\./);
  assert.equal(src.match(/saveTitle\(/g).length, 3); // email, pick, and every change of a tick
});

test('progress on this device is never called not saved', () => {
  for (const f of [...['js/ui/', 'js/core/'].flatMap((d) => readdirSync(new URL('../' + d, import.meta.url)).map((x) => d + x)), 'install.html', 'privacy.html', 'classroom.html']) {
    const words = readFileSync(new URL('../' + f, import.meta.url), 'utf8').split('\n').filter((l) => !/^\s*\/\//.test(l)).map((l) => l.replace(/\s\/\/\s.*$/, '')).join('\n');
    assert.doesNotMatch(words, /not saved yet|isn['’]t saved|Save your progress/i, f);
  }
});

// ---------- the name ----------
const root = new URL('../', import.meta.url);
const text = (f) => readFileSync(new URL(f, root), 'utf8');
test('no "Family sync" is left where a player or parent reads it', () => {
  const files = [...['js/ui/', 'js/core/', 'js/data/', 'tools/apps-script/', 'supabase/templates/'].flatMap((d) => readdirSync(new URL(d, root)).map((f) => d + f)), 'js/app.js', ...readdirSync(root).filter((f) => f.endsWith('.html'))]
    .filter((f) => /\.(js|gs|html)$/.test(f) && f !== 'js/data/changelog.js');
  assert.ok(files.length > 60);
  for (const f of files) {
    const words = text(f).replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((l) => !/^\s*\/\//.test(l)).map((l) => l.replace(/\s\/\/\s.*$/, '')).join('\n');
    assert.doesNotMatch(words, /family[ -]sync|sync with (your )?family/i, f);
  }
});
test('the name is written once: every other place reads it, or matches it', () => {
  for (const d of ['js/ui/', 'js/core/']) for (const f of readdirSync(new URL(d, root)).filter((x) => x.endsWith('.js') && x !== 'names.js')) {
    const code = text(d + f).split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).map((l) => l.replace(/\s\/\/\s.*$/, '')).join('\n');
    assert.ok(!code.includes(N.SAVE_NAME), `${d + f} spells out the name`);
  }
  for (const f of ['privacy.html', 'install.html', 'classroom.html', 'unsubscribe.html']) {
    const html = text(f), tags = [...html.matchAll(/<span data-savename>(.*?)<\/span>/g)].map((m) => m[1]);
    assert.ok(tags.length, f);
    for (const t of tags) assert.equal(t, N.SAVE_NAME, f);
    assert.ok(!html.replace(/<span data-savename>.*?<\/span>/g, '').includes(N.SAVE_NAME), f);
    assert.match(html, /cleanUrl\.js|fillNames/, f);
  }
  for (const f of ['privacy.html', 'install.html']) assert.ok(text(f).includes(`<span data-saveline>${N.SAVE_LINE}</span>`), f);
  assert.match(text('install.html'), new RegExp(`<b data-signin>${N.SIGN_IN_LINE.replace('?', '\\?')}</b>`));
  assert.ok(text('tools/apps-script/Code.gs').includes(`var SAVE_NAME = '${N.SAVE_NAME}';`));
  assert.ok(text('supabase/templates/sign-in.html').includes(N.SAVE_NAME));
});
test('the new screens have no typed division sign and no em dash', () => {
  for (const f of ['js/core/names.js', 'js/core/familySave.js', 'js/ui/savePanel.js', 'js/ui/saveNudge.js', 'js/ui/reportSample.js', 'css/save.css', 'install.html', 'privacy.html', 'tools/apps-script/README.md', 'tests/familysave.test.mjs']) assert.doesNotMatch(text(f), /\u2014|\u00f7/, f);
});
