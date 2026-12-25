// When the device is full, when a save can't be read, and when storage is blocked: progress is
// never written over, never dropped, and what can't be saved is said (js/core/store.js).
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const KEY = 'kaimon.save.v1', copy = (x) => JSON.parse(JSON.stringify(x));
console.warn = () => {};
// Storage like a browser's: a limit on everything together, and it can be shut.
const err = (name, code) => Object.assign(new Error(name), { name, code });
function disk(data = {}) {
  const D = { data: { ...data }, room: Infinity, shut: null, writes: 0, refuse: null };
  const size = (o) => Object.entries(o).reduce((n, [k, v]) => n + k.length + v.length, 0);
  D.used = () => size(D.data);
  D.api = {
    getItem(k) { if (D.shut === 'all') throw err('SecurityError', 18); return D.data[k] ?? null; },
    setItem(k, v) {
      if (D.shut) throw err('SecurityError', 18);
      if (D.refuse?.(k) || size({ ...D.data, [k]: String(v) }) > D.room) throw err('QuotaExceededError', 22);
      D.data[k] = String(v); D.writes++;
    },
    removeItem(k) { if (D.shut) throw err('SecurityError', 18); delete D.data[k]; },
    get length() { return Object.keys(D.data).length; },
  };
  return D;
}
let now; // the disk in use
Object.defineProperty(globalThis, 'localStorage', { get: () => now.api, configurable: true });
globalThis.location = { hostname: 'brwilliams88.github.io', host: 'brwilliams88.github.io' };
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true, userAgent: 'test' }, configurable: true });
// The family server, in memory. Set before the game loads: nothing real is ever asked.
const db = { profiles: [], events: [], fail: null };
globalThis.fetch = async (url, { method = 'GET', body } = {}) => {
  const u = new URL(url), q = u.searchParams, reply = (x) => ({ ok: true, status: 200, text: async () => JSON.stringify(x ?? null) });
  if (db.fail?.(u, method)) return { ok: false, status: 500, text: async () => '{"message":"down"}' };
  if (method === 'POST') {
    for (const r of JSON.parse(body)) {
      if (u.pathname.endsWith('/profiles')) db.profiles = [...db.profiles.filter((x) => x.id !== r.id), r];
      else if (!db.events.some((e) => e.id === r.id)) db.events.push({ ...r, seq: db.events.length + 1 });
    }
    return reply(null);
  }
  if (u.pathname.endsWith('/profiles')) return reply(q.get('id') ? db.profiles.filter((r) => 'eq.' + r.id === q.get('id')) : db.profiles);
  let out = db.events;
  for (const c of q.getAll('seq')) { const v = +c.split('.')[1]; out = out.filter((r) => (c.startsWith('gt.') ? r.seq > v : r.seq <= v)); }
  if (q.get('k')) out = out.filter((r) => 'eq.' + r.k === q.get('k'));
  const id = q.get('profile_id'); if (id) out = out.filter((r) => id.includes(r.profile_id));
  return reply(copy(out.slice(0, 1000)));
};

const root = mkdtempSync(join(tmpdir(), 'kaimon-safe-')); let made = 0;
writeFileSync(join(root, 'package.json'), '{"type":"module"}');
test.after(() => rmSync(root, { recursive: true, force: true }));
// Opens the game on a disk: its own memory, whatever is stored.
async function open(D) {
  now = D;
  const dir = join(root, 'd' + ++made); cpSync(new URL('../js', import.meta.url), dir, { recursive: true });
  const get = (f) => import(pathToFileURL(join(dir, 'core', f)));
  const G = { D, S: await get('store.js'), Y: await get('sync.js'), A: await get('actions.js') };
  G.on = () => { now = D; return G; };
  G.saved = () => JSON.parse(D.data[KEY]);
  G.kai = () => G.S.profileById('pKai');
  G.signIn = () => G.on().S.setSyncState({ email: 'mom@example.com', access: 'AAA.secret', refresh: 'RRRsecret', exp: Date.now() + 9e9, family: 'f', lastSeq: 0, lastSync: 0 });
  G.sync = () => G.on().Y.syncNow();
  return G;
}
const trainer = (G, name, id) => { const p = G.S.newProfile(name, 0, id); p.starter = 'kaimo'; return G.S.addProfile(p); };
const play = (G, n, p = G.kai()) => { for (let i = 0; i < n; i++) G.A.emit(p, 'a', { f: `${1 + (i % 9)}x${1 + (i % 7)}`, ok: 1, ms: 1500, x: 12, b: 'kaimo' }); return G.S.save(); };
async function played(n = 40) { const G = await open(disk()); trainer(G, 'Kai', 'pKai'); trainer(G, 'Nozomi', 'pNoz'); assert.equal(play(G, n), true); return G; }

// ---------- no room ----------
// One of every kind of note the game keeps, as found in the code.
const src = ['core', 'ui'].flatMap((d) => ['analytics', 'coop', 'classBeta', 'duo', 'duoPlay', 'duoGate', 'env', 'familySave', 'glitch', 'home', 'iconNotice', 'install', 'link', 'mailer', 'mossy', 'nextup', 'offline', 'onlyHere', 'papaJoin', 'pinReset', 'savePanel', 'sendKaimon', 'feedback', 'shareTwo', 'update', 'wardrobe', 'welcome2', 'quests'].map((f) => { try { return readFileSync(new URL(`../js/${d}/${f}.js`, import.meta.url), 'utf8'); } catch { return ''; } })).join('\n');
const NOTES = [...new Set([...src.matchAll(/'(kaimon\.[\w.]+)'/g)].map((m) => m[1]))].filter((k) => k !== KEY);

test('room is made only from unsent usage counts and leftover filler, and only when a save did not fit', async () => {
  assert.ok(NOTES.length > 40 && ['kaimon.feedbackOutbox', 'kaimon.mailOutbox', 'kaimon.drawingOutbox', 'kaimon.duo.book', 'kaimon.onlyHere', 'kaimon.pinReset', 'kaimon.analyticsQueue', 'kaimon.room'].every((k) => NOTES.includes(k)));
  const G = await played();
  for (const k of [...NOTES, 'kaimon.save.k1', 'other.app']) G.D.data[k] = 'x'.repeat(k === 'kaimon.analyticsQueue' ? 4000 : k === 'kaimon.room' ? 10 : 300);
  play(G, 1); assert.equal(G.D.data['kaimon.room'].length, 10, 'a save that fits drops nothing');
  const before = copy(G.D.data);
  G.D.room = G.D.used() - 100;
  assert.equal(play(G, 5), true); assert.equal(G.S.saveTrouble(), null, 'nobody is bothered');
  assert.equal(G.saved().profiles.pKai.stats.answers, 46);
  const gone = Object.keys(before).filter((k) => !(k in G.D.data));
  assert.deepEqual(gone.sort(), ['kaimon.analyticsQueue', 'kaimon.room']);
  for (const k of Object.keys(G.D.data)) if (k !== KEY) assert.equal(G.D.data[k], before[k], k);
});

test('still full: the last good save stays whole, play goes on in memory, and it is said once until a save works', async () => {
  const G = await played(), heard = []; G.S.onSaveTrouble((t) => heard.push(t));
  G.S.onSaveTrouble(() => { throw new Error('a notice that breaks'); });
  const good = G.D.data[KEY]; G.D.room = G.D.used() - 1;
  for (let i = 0; i < 6; i++) assert.equal(play(G, 1), false);
  assert.deepEqual(heard, ['full']); assert.equal(G.S.saveTrouble(), 'full');
  assert.equal(G.D.data[KEY], good); assert.equal(G.kai().stats.answers, 46);
  G.D.room = Infinity; assert.equal(G.S.save(), true);
  assert.deepEqual(heard, ['full', null]); assert.equal(G.S.saveTrouble(), null);
  assert.equal((await open(G.D)).kai().stats.answers, 46, 'nothing is missing');
});

test('a normal save writes once and looks at nothing else', async () => {
  const G = await played(); let reads = 0; const get = G.D.api.getItem; G.D.api.getItem = (k) => { reads++; return get(k); };
  const w = G.D.writes; for (let i = 0; i < 10; i++) G.S.save();
  assert.equal(G.D.writes - w, 10); assert.equal(reads, 0);
});

test('a browser that does not let the game save is not called full', async () => {
  const G = await played(); G.D.shut = 'write'; assert.equal(play(G, 1), false); assert.equal(G.S.saveTrouble(), 'blocked');
  G.D.shut = null; assert.equal(play(G, 1), true); assert.equal(G.S.saveTrouble(), null);
  const priv = disk(); priv.room = 0; const H = await open(priv); trainer(H, 'Kai', 'pKai'); // old private windows: no room at all, ever
  assert.equal(H.S.saveTrouble(), 'blocked'); assert.equal(play(H, 3), false); assert.equal(H.kai().stats.answers, 3);
});

// ---------- a save that can't be read ----------
const BAD = ['{"v":2,"activeId":"pKai","profiles":{"pKai":{"id":"pKai","name":"Ka', 'null', '[]', '5', '"hello"', '{"profiles":[1]}', '{"profiles":"x"}', '\u0000\u0001 not json \ud83d\ude00'];
for (const raw of BAD) test(`unreadable (${JSON.stringify(raw).slice(0, 30)}): kept word for word, and the game plays`, async () => {
  let G = await open(disk({ [KEY]: raw }));
  assert.equal(G.D.data['kaimon.save.k1'], raw); assert.equal(G.S.allProfiles().length, 0); assert.equal(G.S.saveTrouble(), null);
  G = await open(G.D); assert.equal(G.D.data['kaimon.save.k2'], undefined, 'closed before playing: kept once');
  assert.deepEqual(G.S.keptList().map((x) => [x.id, x.told]), [['k1', false]]);
  trainer(G, 'Kai', 'pKai'); assert.equal(play(G, 5), true);
  G = await open(G.D); assert.equal(G.kai().stats.answers, 5); assert.equal(G.D.data['kaimon.save.k1'], raw);
  assert.equal(G.S.keptText('k1'), raw);
  G.S.toldKept(); G = await open(G.D); assert.equal(G.S.keptList()[0].told, true);
  // It goes only when a grown-up says so.
  G.S.dropKept('k1'); assert.equal(G.D.data['kaimon.save.k1'], undefined); assert.deepEqual((await open(G.D)).S.keptList(), []);
});

test('an older kept save is never replaced, and with every place taken nothing is written over', async () => {
  const D = disk(); for (let i = 1; i <= 9; i++) { D.data[KEY] = 'bad ' + i; await open(D); }
  for (let i = 1; i <= 9; i++) assert.equal(D.data['kaimon.save.k' + i], 'bad ' + i);
  D.data[KEY] = 'bad 10'; const G = await open(D); trainer(G, 'Kai', 'pKai'); assert.equal(play(G, 3), false);
  assert.equal(D.data[KEY], 'bad 10'); assert.equal(G.S.saveTrouble(), 'full'); assert.equal(G.S.keptList().length, 9);
  G.S.dropKept('k3'); // a grown-up lets one go: the new one takes its place, and saving works
  assert.equal(D.data['kaimon.save.k3'], 'bad 10'); assert.equal(G.S.saveTrouble(), null); assert.equal(G.saved().profiles.pKai.stats.answers, 3);
  assert.equal(G.S.keptList().length, 9);
});

test('no room for a second copy: it is moved, not copied, and new play is only saved in what is left', async () => {
  const raw = '{"broken' + 'x'.repeat(5000), D = disk({ [KEY]: raw, 'kaimon.mailOutbox': 'mail' }); D.room = D.used() + 40;
  let G = await open(D); assert.equal(D.data['kaimon.save.k1'], raw); assert.equal(D.data[KEY], undefined);
  G = await open(D); assert.equal(G.S.keptList().length, 1, 'closed right away: still known');
  trainer(G, 'Kai', 'pKai'); assert.equal(G.S.saveTrouble(), 'full'); assert.equal(D.data['kaimon.save.k1'], raw); assert.equal(D.data['kaimon.mailOutbox'], 'mail');
  D.room = Infinity; assert.equal(play(G, 2), true); assert.equal(D.data['kaimon.save.k1'], raw);
});

test('it cannot be kept at all: it stays where it is and is never written over', async () => {
  const D = disk({ [KEY]: 'broken' }); D.refuse = (k) => k.startsWith('kaimon.save.k');
  const G = await open(D); trainer(G, 'Kai', 'pKai'); assert.equal(play(G, 4), false);
  assert.equal(D.data[KEY], 'broken'); assert.equal(G.S.saveTrouble(), 'full'); assert.equal(G.kai().stats.answers, 4);
  D.refuse = null; assert.equal(play(G, 1), true); assert.equal(D.data['kaimon.save.k1'], 'broken'); assert.equal(G.saved().profiles.pKai.stats.answers, 5);
  assert.deepEqual(G.S.keptList().map((x) => x.id), ['k1']);
});

test('storage takes the old text away and gives it no room again: it is held, and written down before anything else', async () => {
  const D = disk({ [KEY]: 'broken text' }); let shut = false;
  const { setItem, removeItem } = D.api;
  D.api.setItem = (k, v) => { if (shut || k.startsWith('kaimon.save.k')) throw err('QuotaExceededError', 22); setItem(k, v); };
  D.api.removeItem = (k) => { removeItem(k); shut = true; };
  const G = await open(D); assert.equal(D.data[KEY], undefined, 'the disk has nothing now');
  trainer(G, 'Kai', 'pKai'); assert.equal(play(G, 4), false); assert.equal(G.S.saveTrouble(), 'full'); assert.deepEqual(D.data, {}, 'no new save in its place');
  const order = []; D.api.setItem = (k, v) => { order.push(k); setItem(k, v); };
  assert.equal(play(G, 1), true); assert.deepEqual(order, ['kaimon.save.k1', KEY]);
  assert.equal(D.data['kaimon.save.k1'], 'broken text'); assert.equal(G.saved().profiles.pKai.stats.answers, 5); assert.deepEqual(G.S.keptList().map((x) => x.id), ['k1']);
});

test('the copy a grown-up takes has no sign-in and no PIN in it', async () => {
  const G = await played(3); G.signIn(); await G.S.setPin('1234');
  const good = G.D.data[KEY]; assert.match(good, /secret/);
  const odd = good.replace('"sync":', '"sy#c":').replace('AAA.secret', 'eyJhbGciOiJ9.eyJzdWIiOiJ.secretsig').replace('"access"', '"acc#ss"').replace('"pinHash"', '"pin#ash"').replace('mom@example.com', '');
  for (const raw of [good.slice(0, -1), good.slice(0, good.indexOf('RRRsecret') + 5), good.replace('"lastSeq":', '"lastSeq"'), odd.slice(0, -1)]) {
    const H = await open(disk({ [KEY]: raw })), text = H.S.keptText('k1');
    assert.equal(H.D.data['kaimon.save.k1'], raw); assert.doesNotMatch(text, /secret|RRRs|mom@|[0-9a-f]{40}/); assert.match(text, /"pKai"/);
  }
});

test('the copy still opens as a save when the sign-in holds a note of its own', async () => {
  const G = await played(3); G.signIn(); await G.S.setPin('1234'); G.S.setSyncState({ ...G.S.syncState(), catchWait: { pKai: 5, pNoz: 6 }, error: 'odd {thing' });
  const s = G.saved(); s.profiles = [s.profiles]; const raw = JSON.stringify(s); // not a save any more, but it still parses
  const H = await open(disk({ [KEY]: raw })), text = H.S.keptText('k1'), out = JSON.parse(text);
  assert.deepEqual(out.sync, {}); assert.equal(out.pinHash, ''); assert.deepEqual(out.profiles, s.profiles); assert.doesNotMatch(text, /secret|mom@/);
});

// ---------- one trainer that can't be read ----------
const BROKEN = { nothing: null, 'a number': 7, 'no facts': { id: 'pBad', name: 'Max', dex: {} }, 'odd dex': { id: 'pBad', name: 'Max', facts: {}, dex: [1] }, 'breaks migrate': { id: 'pBad', name: 'Max', starter: 'kaizo', facts: {}, dex: { kaimo: 5, kaizo: { seen: 1 } }, stats: { answers: 9 } } };
for (const [what, bad] of Object.entries(BROKEN)) test(`one broken trainer (${what}): the others load as always, and it is set aside as it was`, async () => {
  const A = await played(), want = copy((await open(disk(A.D.data))).S.allProfiles());
  const s = A.saved(); s.profiles.pBad = bad; s.activeId = 'pBad';
  let G = await open(disk({ [KEY]: JSON.stringify(s) }));
  assert.deepEqual(copy(G.S.allProfiles()), want); assert.equal(G.S.active(), null);
  G.S.switchProfile('pKai'); assert.equal(play(G, 2), true);
  for (let i = 0; i < 3; i++) { G = await open(G.D); assert.equal(play(G, 1), true); }
  assert.deepEqual(G.saved().aside.pBad.p, bad); assert.equal(G.kai().stats.answers, 45);
  assert.deepEqual(G.S.keptList().map((x) => [x.id, x.name]), [['pBad', bad?.name || 'A trainer']]);
  assert.deepEqual(JSON.parse(G.S.keptText('pBad')), bad);
  assert.ok(!Object.keys(G.D.data).some((k) => k.startsWith('kaimon.save.k')), 'the save itself was fine');
  // The same trainer, broken again later: both are kept.
  const again = G.saved(); again.profiles.pBad = { id: 'pBad', name: 'Later' }; G = await open(disk({ [KEY]: JSON.stringify(again) }));
  assert.deepEqual(G.S.keptList().map((x) => x.id), ['pBad', 'pBad~2']);
  G.S.dropKept('pBad'); assert.deepEqual((await open(G.D)).S.keptList().map((x) => x.name), ['Later']);
});

test('a family trainer that broke comes back whole from Family Save, with what was still waiting to go up', async () => {
  db.profiles = []; db.events = [];
  const A = await played(); A.signIn(); A.Y.joinFamily(A.kai()); assert.equal(await A.sync(), true); play(A, 10); await A.sync();
  db.fail = () => true; play(A, 7); await A.sync(); db.fail = null; // 7 answers never went up
  const s = A.saved(); assert.equal(s.profiles.pKai.outbox.length, 7); s.profiles.pKai.dex = null;
  let G = await open(disk({ [KEY]: JSON.stringify(s) })); assert.equal(G.kai(), null); assert.equal(G.S.keptList()[0].family, true);
  assert.equal(await G.sync(), true);
  assert.equal(G.kai().stats.answers, 57); assert.equal(G.kai().facts['1x1'].a, A.kai().facts['1x1'].a);
  await G.sync(); assert.equal(G.kai().stats.answers, 57); G = await open(G.D); await G.sync(); assert.equal(G.kai().stats.answers, 57);
  const B = await open(disk()); B.signIn(); await B.sync(); assert.equal(B.kai().stats.answers, 57);
  assert.equal(G.on().S.keptList().length, 1, 'still kept, until a grown-up lets it go');
});

test('a trainer whose first snapshot never went up comes back whole from the copy set aside', async () => {
  db.profiles = []; db.events = [];
  const A = await played(20); A.signIn(); A.Y.joinFamily(A.kai());
  db.fail = (u, m) => m === 'POST' && u.pathname.endsWith('/events'); await A.sync(); db.fail = null; // its row went up, its log did not
  assert.equal(db.profiles.length, 1); assert.equal(db.events.length, 0);
  const s = A.saved(); assert.ok(s.profiles.pKai.outbox.some((e) => e.k === 'snap')); s.profiles.pKai.dex = null;
  const G = await open(disk({ [KEY]: JSON.stringify(s) })); assert.equal(await G.sync(), true); assert.equal(G.kai().stats.answers, 20);
  await G.sync(); assert.equal(G.kai().stats.answers, 20); assert.equal(db.events.filter((e) => e.k === 'snap').length, 1);
  const B = await open(disk()); B.signIn(); await B.sync(); assert.equal(B.kai().stats.answers, 20); assert.equal(B.kai().facts['1x1'].a, A.kai().facts['1x1'].a);
});

// ---------- storage that will not open ----------
test('storage that will not open: the game plays, says so, and never writes over what may be there', async () => {
  const A = await played(), good = A.D.data[KEY]; A.D.shut = 'all';
  const G = await open(A.D); assert.equal(G.S.saveTrouble(), 'blocked'); trainer(G, 'New', 'pNew'); play(G, 3, G.S.profileById('pNew'));
  A.D.shut = null; // it opens after all, and there is a save
  assert.equal(G.S.save(), false); assert.equal(G.S.saveTrouble(), 'reopen'); assert.equal(A.D.data[KEY], good);
  assert.equal((await open(A.D)).kai().stats.answers, 40);
  // And when there is nothing there, saving just starts.
  const E = disk(); E.shut = 'all'; const H = await open(E); trainer(H, 'Kai', 'pKai'); play(H, 2); E.shut = null;
  assert.equal(H.S.save(), true); assert.equal(H.S.saveTrouble(), null); assert.equal((await open(E)).kai().stats.answers, 2);
});

// ---------- Family Save on a full device ----------
async function family() { db.profiles = []; db.events = []; db.fail = null; const G = await played(); G.signIn(); G.Y.joinFamily(G.kai()); assert.equal(await G.sync(), true); play(G, 5); await G.sync(); return G; }
const total = (G) => [G.kai().stats.answers, Object.values(G.kai().facts).reduce((n, r) => n + r.a, 0), G.kai().xp];
const answersInLog = () => db.events.filter((e) => e.k === 'a').length;

test('a full device still sends its play, and gets it back from the log if the game closes', async () => {
  let G = await family(); G.D.room = G.D.used() - 1; // full from here on
  for (let i = 0; i < 3; i++) { assert.equal(play(G, 4), false); assert.equal(await G.sync(), true); }
  assert.equal(answersInLog(), 17); const want = total(G); assert.equal(want[0], 57);
  const B = await open(disk()); B.signIn(); await B.sync(); assert.deepEqual(total(B), want, 'another device has it');
  G = await open(G.D); assert.ok(G.kai().stats.answers < 57, 'the last good save'); // closed and opened again, still full
  await G.sync(); assert.deepEqual(total(G), want); await G.sync(); assert.deepEqual(total(G), want);
  G.D.room = Infinity; play(G, 1); await G.sync(); G = await open(G.D); await G.sync(); assert.equal(G.kai().stats.answers, 58);
  await B.sync(); assert.deepEqual(total(B), total(G)); assert.equal(answersInLog(), 18);
});

test('play that was saved here before it filled up is not taken twice', async () => {
  let G = await family(); db.fail = () => true; play(G, 6); await G.sync(); db.fail = null; // saved here, waiting to go
  G.D.room = G.D.used() - 1; play(G, 2); assert.equal(G.S.saveTrouble(), 'full'); await G.sync(); const want = total(G); assert.equal(want[0], 53);
  G = await open(G.D); await G.sync(); assert.deepEqual(total(G), want); await G.sync(); assert.deepEqual(total(G), want);
});

test('another device\u2019s play from a backup code keeps that device\u2019s name, even with no room here', async () => {
  const A = await family(); const a = A.S.deviceId(); db.fail = () => true; play(A, 10); await A.sync(); db.fail = null;
  A.on().S.switchProfile('pKai'); const code = A.S.exportBackup();
  const B = await open(disk()); B.signIn(); await B.sync(); B.D.room = B.D.used() - 1; await B.on().Y.restoreBackup(code); play(B, 3); assert.equal(B.S.saveTrouble(), 'full');
  await B.sync();
  const names = db.events.filter((e) => e.k === 'a').map((e) => e.device); const me = B.S.deviceId();
  assert.ok(!names.includes('x' + a.slice(1)), 'never renamed'); assert.equal(names.filter((d) => d === 'x' + me.slice(1)).length, 3, 'this device\u2019s own play is');
  assert.equal(names.filter((d) => d === a).length, 15); assert.equal(B.kai().stats.answers, 58);
});

test('room runs out while a send is on its way: what was played then is not lost when the game closes', async () => {
  let G = await family(); play(G, 4);
  const was = globalThis.fetch; let once = false;
  globalThis.fetch = async (...x) => { const r = await was(...x); if (!once && x[1]?.method === 'POST' && x[0].includes('/events')) { once = true; G.D.room = 10; play(G, 5); } return r; };
  await G.sync(); globalThis.fetch = was; await G.sync(); const want = total(G); assert.equal(want[0], 54);
  G.D.room = Infinity; G = await open(G.D); await G.sync(); assert.deepEqual(total(G), want); await G.sync(); assert.deepEqual(total(G), want);
});

test('room comes back while playing: everything is saved, and nothing counts twice', async () => {
  let G = await family(); G.D.room = G.D.used() - 1; play(G, 6);
  db.fail = (u, m) => m === 'GET' && u.pathname.endsWith('/events'); assert.equal(await G.sync(), false); db.fail = null; // sent, not read back
  G.D.room = Infinity; play(G, 1); const want = total(G);
  G = await open(G.D); await G.sync(); assert.deepEqual(total(G), want); await G.sync(); assert.deepEqual(total(G), want); assert.equal(want[0], 52);
});

test('switched on while full: the whole trainer goes up, and another device gets it', async () => {
  db.profiles = []; db.events = []; db.fail = null; const G = await played(); G.D.room = G.D.used() - 1;
  G.signIn(); play(G, 3); G.Y.joinFamily(G.kai()); assert.equal(await G.sync(), true); play(G, 2); await G.sync();
  const B = await open(disk()); B.signIn(); await B.sync(); assert.deepEqual(total(B), total(G)); assert.equal(total(B)[0], 45);
  assert.equal((await open(G.D)).kai().stats.answers, 40, 'on this device, the last good save is untouched');
});

// ---------- what is on screen ----------
test('the notice: no taps and no words over cards, plain words elsewhere, and Grown-ups shows what was kept', () => {
  const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  const css = read('css/save.css'), notice = read('js/ui/saveNotice.js'), panel = read('js/ui/keptPanel.js'), app = read('js/app.js'), gu = read('js/ui/grownups.js');
  assert.match(css, /\.save-note\.mark \{[^}]*pointer-events: none; \}/); assert.match(css, /\.save-note\.mark > :not\(img\) \{ display: none; \}/);
  const quiet = notice.match(/QUIET = new Set\(\[([^\]]*)\]/)[1].match(/\w+/g), busy = app.match(/isBusy: \(\) => inRoom\(\) \|\| \[([^\]]*)\]/)[1].match(/\w+/g);
  assert.ok(busy.length > 5 && !busy.some((s) => quiet.includes(s)));
  for (const t of [notice, panel]) { assert.doesNotMatch(t, /\u2014|Pok[e\u00e9]mon|not saved/i); assert.doesNotMatch(t, /\bfetch\(|sendMail|supabase/i); }
  assert.match(app, /\n {2}drawSaveNotice\(\);\n/); assert.ok(app.indexOf('startSaveNotice(go);') < app.indexOf('const firstUp'));
  assert.match(gu, /\$\{keptPanelHTML\(\)\}/); assert.match(gu, /bindKeptPanel\(/);
  assert.match(read('js/core/update.js'), /try \{ prev = localStorage\.getItem\(KEY\)/, 'a full or shut storage never stops the game from starting');
});

test('a new version never reloads the page while play is only in memory, and comes as soon as a save works', async () => {
  const G = await played(), calls = []; let changed;
  const wait = { postMessage: (m) => calls.push(m) }, reg = { waiting: wait, addEventListener() {}, update: async () => {} };
  Object.defineProperty(navigator, 'serviceWorker', { value: { controller: {}, register: async () => reg, addEventListener: (k, fn) => { changed = fn; } }, configurable: true });
  Object.assign(globalThis.location, { protocol: 'https:', reload: () => calls.push('reload') });
  globalThis.document = { addEventListener() {}, visibilityState: 'visible' }; globalThis.window = { addEventListener() {} };
  const timer = globalThis.setInterval; globalThis.setInterval = () => 0;
  try {
    const U = await import(pathToFileURL(join(root, 'd' + made, 'core/update.js')));
    G.D.room = G.D.used() - 1; play(G, 3); assert.equal(G.S.saveTrouble(), 'full');
    U.startUpdates({ isBusy: () => false, showBar() {} }); await new Promise((r) => setTimeout(r, 5));
    assert.deepEqual(calls, []); changed(); assert.deepEqual(calls, []); assert.equal(U.unsaved(), true);
    G.D.room = Infinity; play(G, 1);
    assert.deepEqual(calls.sort(), ['reload', 'skipWaiting']); assert.equal(G.saved().profiles.pKai.stats.answers, 44); assert.equal(U.unsaved(), false);
  } finally { globalThis.setInterval = timer; delete globalThis.document; delete globalThis.window; delete navigator.serviceWorker; }
});
