// Two-device play with someone hostile on the other device. The friend's side runs its real
// screens on the stage; the other side is a raw connection that can say anything.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeClock, setStage, seeded } from './fixtures/stage.mjs';

const clock = makeClock();
const { page } = setStage({ clock });
const D = await import('../js/core/duo.js');
const P = await import('../js/core/duoPlay.js');
const Gate = await import('../js/core/duoGate.js');
const C = await import('../js/core/coop.js');
const S = await import('../js/core/store.js');
const { cardFor } = await import('../js/core/facts.js');
const { catchGame } = await import('../js/core/catchGame.js');
const { rushGame } = await import('../js/core/rushGame.js');
const { openLink } = await import('../js/core/link.js');
const { VERSION } = await import('../js/data/changelog.js');
const { SPECIES } = await import('../js/data/creatures.js');
const { renderCoopCatch } = await import('../js/ui/coopCatch.js');
const { renderCoopRush } = await import('../js/ui/coopRush.js');
const { recordsSheet, coopTileHTML } = await import('../js/ui/coop.js');
const { trainer } = await import('./fixtures/coop-play.mjs');
const { relay } = await import('./fixtures/relay.mjs');

const PWN = '"><img src=x onerror=pwn()>', dirty = [], warned = [];
page.log = (kind, el, v) => { if (kind === 'html' && /<img src=x|<pwn/.test(v)) dirty.push(v.slice(0, 300)); };
console.warn = (...a) => warned.push(a.map((x) => x?.stack || String(x)).join(' '));
const clean = () => { assert.deepEqual(dirty.splice(0), [], 'no markup from the wire on the page'); assert.deepEqual(warned.splice(0), [], 'nothing broke'); };
const HOST = 'hAAAAAAAA', copy = (x) => JSON.parse(JSON.stringify(x));
const kinds = (p) => p.outbox.reduce((o, e) => { o[e.k] = (o[e.k] || 0) + 1; return o; }, {});

// Real games, as real hosts send them: one snapshot for every step, and every message.
let no = 0;
function realGame(g, land, seed, until = Infinity) {
  Math.random = seeded(seed);
  const a = trainer('x' + ++no, 'Ada', { land, seed }), b = trainer('y' + no, 'Max', { seed: seed + 1 });
  const A = C.playerFor(a, { k: 'host' }, 'l'), B = C.playerFor(a, { k: 'far', id: 'far1', n: 'Max' }, 'r');
  const E = g === 'rush' ? rushGame({ host: a, A, B, len: 'quick', land, team2: P.farTeam(P.sendTeam(b)), duo: true }) : catchGame({ host: a, A, B, len: 'quick', land, duo: true });
  const snaps = [['full', D.pack(E.S)]], add = (k) => { if (k) snaps.push([k, D.pack(E.S)]); };
  if (g === 'catch') add(E.act('start')); else { add(E.act('ready', {}, 0)); add(E.act('ready', {}, 1)); }
  for (let i = 0; i < 4000 && !['over', 'won', 'lost'].includes(E.S.ph) && snaps.length < until; i++) {
    const s = E.S, cur = P.curOf(s), v = (off = 0) => ({ v: String(cardFor(s.q.f).answer + off), ms: 900 });
    if (s.ph === 'card') { if (!s.a[1 - cur]) add(E.act('answer', v(), 1 - cur)); add(E.act('answer', v(i % 7 === 3 ? 1 : 0), cur)); }
    else add(E.act({ learn: 'typed', result: 'next', typed: 'next', hand: 'go', check: 'gym' }[s.ph]));
    if (s.ph === 'intro') { add(E.act('ready', {}, 0)); add(E.act('ready', {}, 1)); }
  }
  return { E, snaps };
}
const GAMES = { catch: realGame('catch', 'mul', 5), catchDiv: realGame('catch', 'div', 6), rush: realGame('rush', 'mul', 7), rushDiv: realGame('rush', 'div', 8) };

// The friend's device with its real screens, and a raw host.
async function victim({ ok = {}, name = 'Max' } = {}) {
  localStorage.removeItem('kaimon.duo.back');
  document.querySelectorAll('.dz-away, .sheet-wrap').forEach((x) => x.remove());
  const net = relay(), code = D.makeCode(), p = trainer('v' + ++no, name, { seed: 40 + no });
  p.outbox.length = 0;
  S.putProfile(p); S.switchProfile(p.id);
  const heard = [];
  let v = 0;
  const raw = net.open({ room: D.roomFor(code), me: HOST, onState() {}, onPeers() {}, onMsg: (m) => { heard.push(m); if (m.t === 'hi') say({ t: 'ok', n: 'Ada', look: null, who: 'far1', pick: { g: 'catch', len: 'quick', land: 'mul' }, ...ok }); } });
  const say = (m) => raw.send({ f: HOST, ...m });
  await clock.run(100);
  const R = D.joinRoom({ code, name: p.name, look: null, who: D.farId(p.id), team: P.sendTeam(p), open: net.open });
  R.on('begin', () => { const root = page.newApp(); root.dataset.screen = R.S.g === 'rush' ? 'coopRush' : 'coopCatch'; (R.S.g === 'rush' ? renderCoopRush : renderCoopCatch)(root, () => {}, { room: R }); });
  await clock.run(300);
  return {
    p, R, say, heard, net,
    full: async (s) => { say({ t: 'full', v: ++v, S: s }); await clock.run(120); },
    step: async (k, was, now) => { say({ t: 'st', v: ++v, k, d: D.diff(was, now) }); await clock.run(120); },
    async type(n) { for (const d of String(n)) document.querySelector(`[data-k="${d}"]`)?.fire('pointerdown'); document.querySelector('[data-k="go"]')?.fire('pointerdown'); await clock.run(120); },
    end() { R.game?.end(); R.close(); raw.close(); S.deleteProfile(p.id); },
  };
}
const leaves = (x, at = []) => (x && typeof x === 'object' ? Object.keys(x).flatMap((k) => leaves(x[k], [...at, k])) : [at]);
const put = (x, at, v) => { const y = copy(x); let o = y; for (const k of at.slice(0, -1)) o = o[k]; o[at.at(-1)] = v; return y; };
const fresh = (s) => ({ ...copy(s), play: 'p' + (++no).toString(36).padStart(8, 'a') });

test('every real snapshot passes the gate and comes out the same where it matters', () => {
  for (const { snaps } of Object.values(GAMES)) for (const [k, s] of snaps) {
    const r = Gate.readState(s);
    assert.ok(r, `${k} ${JSON.stringify(s).slice(0, 400)}`);
    if (k !== 'full') assert.ok(Gate.stepFits(k, r), k);
    for (const f of ['ph', 'q', 'cur', 'pts', 'power', 'streak', 'gifts', 'catches', 'a']) if (f in s) assert.deepEqual(D.pack(r)[f], s[f], f);
    if (r.fin) assert.equal(r.fin.rec.pts, s.fin.rec.pts);
  }
  const all = Object.values(GAMES).flatMap((g) => g.snaps.map(([, s]) => s.ph));
  for (const ph of ['card', 'result', 'learn', 'typed', 'hand', 'over', 'check']) assert.ok(all.includes(ph), ph);
});

test('markup in any field, or the wrong kind of value, never gets through the gate', () => {
  const junk = [PWN, 1e9, -1, 1.5, NaN, null, true, {}, [], { toString: 1 }, ['<pwn>'], '__proto__', 'constructor', '9'.repeat(500)];
  for (const { snaps } of Object.values(GAMES)) {
    const picked = [...new Map(snaps.map(([, s]) => [s.ph + !!s.a?.[0] + !!s.bk, s])).values()];
    for (const s of picked) for (const at of leaves(s)) for (const j of junk) {
      const r = Gate.readState(put(s, at, j));
      assert.ok(!/<|constructor|__proto__|99999/.test(JSON.stringify(r && D.pack(r))), at.join('.') + ' ' + JSON.stringify(j));
    }
  }
  for (const id of ['papazilla', 'halfzilla', 'xybuddy', 'bridgeon', 'mythic', 'kairos', 'multiplix', 'aurorix', 'hundragon', 'dividix', 'kaimo', 'splitten']) for (const land of ['mul', 'div']) { assert.ok(SPECIES.some((s) => s.id === id), id); assert.equal(Gate.realWild(land, id), false, id); }
  assert.equal(Gate.realWild('mul', 'palmit'), false, 'from the other land'); assert.equal(Gate.realWild('div', 'palmit'), true);
  for (const f of ['11x4', '0x3', '7x11', '42/6', 'x', '6x7<b>', '__proto__', 'constructor', '', null, ['6x7'], '06x7', '6x7 ']) assert.equal(Gate.realFact('mul', f), false, String(f));
});

test('the reviewer’s page: markup in the level, the points, the gym and the names draws nothing and stops the game', async () => {
  const card = GAMES.catch.snaps.find(([k]) => k === 'card')[1], over = GAMES.catch.snaps.at(-1)[1], gym = GAMES.rush.snaps.find(([k]) => k === 'card')[1];
  for (const bad of [put(card, ['q', 'lv'], PWN), put(card, ['pts'], PWN), put(over, ['pts'], PWN), put(over, ['fin', 'rec', 'pts'], PWN), put(over, ['fin', 'goals', '0', 'text'], PWN), put(over, ['fin', 'stars'], 1e9), put(gym, ['run', 'step'], PWN), put(gym, ['who'], PWN), put(gym, ['foe', '0', 'species'], PWN), put(gym, ['charge'], PWN)]) {
    const x = await victim({ ok: { n: PWN, look: { char: PWN, color: PWN, evil: PWN } } });
    await x.full(fresh(bad));
    assert.deepEqual(kinds(x.p).team, undefined);
    assert.ok(!/[<>]/.test(x.R.host.n));
    clean(); x.end();
  }
  // In the middle of a game: the kid is told, and can leave.
  const x = await victim();
  const s = fresh(card);
  await x.full(s);
  assert.ok(document.querySelector('.coop-play'));
  await x.step('meter', s, put(put(s, ['bk'], { n: s.q.n, by: 0 }), ['pts'], PWN));
  assert.equal(x.R.why, 'bad');
  const say = document.querySelector('.dz-away')?.textContent || '';
  assert.match(say, /Something went wrong/); assert.match(say, /Ask your friend to make a new code/);
  clean(); x.end();
});

test('a poisoned Team Record from before, or from anywhere, can’t run anything or stop the list opening', () => {
  const p = trainer('rec', 'Max');
  const w = [{ k: 'pro', id: 'far1', n: PWN, look: { char: PWN, color: PWN } }], t = Date.now();
  p.teams = [
    { r: 'a', g: 'catch', t, end: 1, pts: PWN, st: PWN, c: PWN, w }, { r: 'b', g: 'catch', t, end: 1, pts: 5, st: 1e9, w }, { r: 'c', g: 'catch', t, end: 1, pts: {}, st: -4, w: 'x' }, { r: 'c2', g: 'catch', t, end: 1, pts: 1, w: [null] },
    { r: 'd', g: 'rush', t, end: 1, gy: PWN, pts: [PWN], w }, { r: 'e', g: 'rush', t: PWN, end: 1, gy: 2, w }, { r: 'f', g: 'rush', t: 1e300, end: 1, gy: 1e9, w }, null, 7, { g: PWN, end: 1, t }, { r: 'ok', g: 'catch', t, end: 1, pts: 900, st: 3, w: [{ k: 'pro', id: 'far2', n: 'Ada', look: null }] },
  ];
  for (const g of ['catch', 'rush', 'rushd']) { const at = Date.now(); recordsSheet(p, g); assert.ok(Date.now() - at < 500); }
  coopTileHTML(p); C.gamesWith(p, 'far1'); C.crateDue(p); C.bestRecord(p, 'catch');
  assert.equal(C.records(p, 'catch')[0].pts, 900);
  assert.ok(C.records(p, 'catch').every((r) => Number.isInteger(r.pts) && r.st >= 0 && r.st <= 3));
  p.teams = 'nonsense';
  assert.deepEqual(C.records(p, 'catch'), []);
  document.querySelectorAll('.sheet-wrap').forEach((n) => n.remove());
  clean();
});

test('43 free catches: a catch counts only for a wild Kaimon on a card this trainer got right', async () => {
  const x = await victim();
  const base = GAMES.catch.snaps.find(([k, s]) => k === 'card' && s.cur === 1)[1];
  let s = fresh({ ...base, gifts: [] });
  await x.full(s);
  const n = s.q.n, right = cardFor(s.q.f).answer, other = s.q.sp === 'mossfawn' ? 'unibud' : 'mossfawn';
  const catches = () => x.p.outbox.filter((e) => e.k === 'catch').map((e) => e.d.n);
  // Before answering: nothing, for this card or any other.
  let next = { ...s, a: [{ ok: true, ms: 1 }, null], gifts: Array.from({ length: 24 }, (_, i) => ({ c: i + 1, n: s.q.sp, lv: 90 })) };
  await x.step('wait', s, next);
  assert.deepEqual(catches(), []);
  // Answered right here: that one, once, at the level that was shown.
  await x.type(right);
  assert.equal(kinds(x.p).a, 1);
  let was = next; next = { ...next, a: [null, { ok: true, ms: 900 }], gifts: [{ c: n, n: other, lv: 90 }] };
  await x.step('wait', was, next);
  assert.deepEqual(catches(), [], 'not the one on the card');
  was = next; next = { ...next, gifts: Array.from({ length: 20 }, () => ({ c: n, n: s.q.sp, lv: 90 })) };
  await x.step('wait', was, next);
  assert.deepEqual(catches(), [s.q.sp]);
  assert.equal(x.p.outbox.find((e) => e.k === 'catch').d.lv, s.q.lv);
  await x.full({ ...next });
  assert.deepEqual(catches(), [s.q.sp], 'once');
  // Story Kaimon end the game.
  for (const id of ['papazilla', 'halfzilla', 'xybuddy', 'mythic']) {
    const y = await victim();
    const t = fresh({ ...base, gifts: [{ c: n, n: id, lv: 5 }] });
    await y.full(t);
    assert.equal(y.R.status, 'no'); assert.equal(kinds(y.p).catch, undefined);
    y.end();
  }
  clean(); x.end();
});

test('a wrong answer, a partner’s catch and a finished game nobody played earn nothing', async () => {
  const base = GAMES.catch.snaps.find(([k, s]) => k === 'card' && s.cur === 1)[1], theirs = GAMES.catch.snaps.find(([k, s]) => k === 'card' && s.cur === 0 && !s.q.team)[1];
  for (const [from, off] of [[base, 1], [theirs, 0]]) {
    const x = await victim(), s = fresh({ ...from, gifts: [], a: [null, null], bk: null });
    await x.full(s);
    await x.type(cardFor(s.q.f).answer + off);
    assert.equal(kinds(x.p).a, 1);
    await x.step('wait', s, { ...s, gifts: [{ c: s.q.n, n: s.q.sp, lv: s.q.lv }] });
    assert.equal(kinds(x.p).catch, undefined);
    x.end();
  }
  for (const g of ['catch', 'rush']) {
    const x = await victim(), end = GAMES[g].snaps.at(-1)[1];
    for (let i = 0; i < 2; i++) C.recordGame(x.p, { k: 'far', id: 'f' }, { r: 'old' + i, g: 'catch', end: 1 }); // a crate would be next
    x.p.outbox.length = 0;
    await x.full(fresh(end));
    for (const k of ['team', 'ball', 'item', 'catch', 'a']) assert.equal(kinds(x.p)[k], undefined, k);
    x.end();
  }
  clean();
});

test('Fair Share’s bonus is for real packs, on this trainer’s own cards, twice a game at most', async () => {
  const from = GAMES.catchDiv.snaps.find(([k, s]) => k === 'card' && s.cur === 1 && !s.q.team)[1], x = await victim();
  let s = fresh({ ...from, gifts: [], a: [null, null], bk: null, q: { ...from.q, n: 1, f: '24/6', sp: 'buzzlet', team: false, dbl: false, still: false, pack: true } });
  await x.full(s);
  const xps = [];
  for (let n = 1; n <= 5; n++) {
    if (n > 1) { const t = { ...s, q: { ...s.q, n, f: ['24/6', '30/6', '18/6', '42/6', '12/6'][n - 1] } }; await x.step('card', s, t); s = t; }
    await x.type(cardFor(s.q.f).answer);
    xps.push(x.p.outbox.filter((e) => e.k === 'a').at(-1).d.x);
  }
  assert.equal(xps.length, 5); assert.equal(kinds(x.p).a, 5);
  const plain = Math.max(...xps.slice(2));
  assert.ok(xps[0] > plain && xps[1] > plain - 1); assert.ok(xps.slice(2).every((v) => v <= 60), String(xps));
  clean(); x.end();
});

test('only facts that are real here, on a card this device showed, are ever saved', async () => {
  const base = GAMES.catch.snaps.find(([k, s]) => k === 'card' && s.cur === 1)[1];
  for (const f of ['99x7', '__proto__', '<pwn>', '42/6', 'zzz', '6x7x8', '1e1x1']) {
    const x = await victim();
    await x.full(fresh(put(base, ['q', 'f'], f)));
    assert.equal(x.R.status, 'no', f);
    await x.type(7);
    assert.equal(kinds(x.p).a, undefined); assert.deepEqual(Object.keys(x.p.facts).filter((k) => !/^\d+[x/]\d+$/.test(k)), []);
    x.end();
  }
  // The card is changed under the kid's fingers: the game ends, and nothing is saved.
  const x = await victim(), s = fresh({ ...base, a: [null, null] });
  await x.full(s);
  await x.step('meter', s, { ...s, bk: { n: s.q.n, by: 0 }, q: { ...s.q, f: s.q.f === '1x1' ? '1x2' : '1x1', still: true } });
  assert.equal(x.R.why, 'bad');
  // Not drawn yet, not answered.
  const y = await victim();
  y.R.off(); await y.full(fresh(base));
  const G = P.friendGame(y.R, y.p);
  assert.equal(G.act('answer', { v: '4', ms: 5 }), null);
  assert.equal(kinds(y.p).a, undefined);
  clean(); x.end(); y.end();
});

test('closed before the answer went out: the card comes back, the answer is sent again and counts once', async () => {
  const base = GAMES.catch.snaps.find(([k, s]) => k === 'card' && s.cur === 1)[1];
  const x = await victim(), s = fresh({ ...base, a: [null, null], gifts: [] });
  await x.full(s);
  x.net.lose = (m) => m.t === 'in';
  await x.type(cardFor(s.q.f).answer);
  assert.equal(kinds(x.p).a, 1);
  x.R.game.end(); x.net.ends.at(-1).link.close(); x.R.over = true;
  x.net.lose = () => false; x.heard.length = 0;
  const back = D.joinRoom({ code: x.R.code, name: 'Max', look: null, who: 'far2', open: x.net.open });
  back.on('begin', () => renderCoopCatch(page.newApp(), () => {}, { room: back }));
  await clock.run(300);
  await x.full(s);
  await x.type(cardFor(s.q.f).answer);
  assert.equal(kinds(x.p).a, 1, 'saved once');
  const got = x.heard.filter((m) => m.i === 'ans');
  assert.equal(got.length, 1); assert.equal(got[0].v, String(cardFor(s.q.f).answer)); assert.equal(got[0].c, s.q.n);
  // And the host counts a card once, whatever comes.
  clean(); back.game.end(); back.close(); x.end();
});

test('coming back to a Gym Rush and leaving again never gives a crate without playing', async () => {
  const card = GAMES.rush.snaps.find(([k]) => k === 'card')[1];
  const x = await victim();
  for (let i = 0; i < 3; i++) C.recordGame(x.p, { k: 'far', id: 'f' }, { r: 'old' + i, g: 'catch', end: 1 });
  x.p.outbox.length = 0;
  await x.full(fresh(card)); x.R.game.stop();
  assert.deepEqual([kinds(x.p).ball, kinds(x.p).item], [undefined, undefined]);
  // The same for a host, and on one device.
  const h = trainer('hh', 'Ada'); for (let i = 0; i < 3; i++) C.recordGame(h, { k: 'far', id: 'f' }, { r: 'old' + i, g: 'catch', end: 1 });
  h.outbox.length = 0;
  for (let i = 0; i < 5; i++) rushGame({ host: h, A: C.playerFor(h, { k: 'host' }, 'l'), B: C.playerFor(h, { k: 'far', id: 'f', n: 'M' }, 'r'), len: 'quick', land: 'mul' }).stop();
  assert.deepEqual([kinds(h).ball, kinds(h).item], [undefined, undefined]);
  clean(); x.end();
});

test('after "Keep playing here" a Team Throw gives the host one copy', () => {
  Math.random = seeded(3);
  let throws = 0;
  for (let i = 0; i < 24; i++) {
    const h = trainer('s' + i, 'Ada'), E = catchGame({ host: h, A: C.playerFor(h, { k: 'host' }, 'l'), B: C.playerFor(h, { k: 'far', id: 'f', n: 'M' }, 'r'), len: 'quick', land: 'mul', duo: true });
    E.act('start'); E.act('solo'); E.S.power = E.S.full;
    E.act('answer', { v: String(cardFor(E.S.q.f).answer), ms: 900 }); E.act('next');
    h.outbox.length = 0;
    E.act('answer', { v: String(cardFor(E.S.q.f).answer), ms: 900 });
    if (E.S.r.team && E.S.r.caught) { throws++; assert.equal(kinds(h).catch, 1); }
  }
  assert.ok(throws > 5);
});

test('too big, too deep, too many', async () => {
  // Too big or not text never leaves the line.
  const got = [], logs = [];
  let sock;
  class Sock { constructor() { sock = this; } send() {} close() {} }
  const link = openLink({ room: 'tt:AAA', me: 'me', WS: Sock, url: 'ws://x', onMsg: (m) => got.push(m), log: (...a) => logs.push(a) });
  const frame = (payload) => JSON.stringify({ topic: 'realtime:tt:AAA', event: 'broadcast', payload: { type: 'broadcast', event: 'm', payload } });
  sock.onmessage({ data: frame({ t: 'ping', pad: 'x'.repeat(Gate.MAX_FRAME) }) });
  sock.onmessage({ data: '['.repeat(15000) });
  sock.onmessage({ data: new ArrayBuffer(8) });
  assert.deepEqual(got, []);
  sock.onmessage({ data: frame({ t: 'ping' }) });
  assert.equal(got.length, 1);
  link.close();
  let deep = {}; for (let i = 0; i < 3000; i++) deep = { S: deep, d: [deep.S ? 1 : 0] };
  const x = await victim(), card = GAMES.catch.snaps.find(([k]) => k === 'card')[1], s = fresh(card);
  await x.full(s);
  for (const m of [{ t: 'st', v: 2, k: 'card', d: deep, pad: 1 }, { t: 'full', v: 2, S: deep }]) assert.doesNotThrow(() => Gate.readMsg({ f: HOST, ...m }, 'host') && Gate.readState(m.S || m.d));
  assert.equal(Gate.readState({ ...s, catches: Array(100000).fill(s.catches[0] || {}) }), null);
  // A flood is mostly thrown away, and the game goes on.
  let taken = 0; const take = x.R.take; x.R.take = (m) => { taken++; take(m); };
  for (let i = 0; i < 3000; i++) x.say({ t: 'cheer', id: 'clap' });
  await clock.run(1000);
  assert.ok(taken <= Gate.RATE.burst + Gate.RATE.perSec * 2, String(taken));
  assert.equal(x.R.status, 'play');
  await clock.run(3000);
  clean(); x.end();
});

// ---------- anything at all ----------
const JUNK = [PWN, '<pwn>', '', 'papazilla', '6x7', '99x99', 0, -1, 7, 1e308, 0.1, null, true, false, [], {}, [[]], ['a', 1], { a: { b: [PWN] } }, '__proto__', 'constructor', 'card', 'full', 'x'.repeat(4000)];
const one = (a) => a[Math.floor(Math.random() * a.length)];
function mutate(m) {
  let y = copy(m);
  for (let i = 0, n = 1 + Math.floor(Math.random() * 3); i < n; i++) {
    const ls = leaves(y), at = one(ls);
    if (!at?.length) break;
    const cut = Math.random() < 0.3 ? at.slice(0, 1 + Math.floor(Math.random() * at.length)) : at;
    const r = Math.random();
    if (r < 0.75) y = put(y, cut, one(JUNK));
    else { let o = y; for (const k of cut.slice(0, -1)) o = o[k]; if (r < 0.9) { if (Array.isArray(o)) o.splice(+cut.at(-1), 1); else delete o[cut.at(-1)]; } else if (!Array.isArray(o)) o[one(['evil', '__proto__x', 'html', 't'])] = one(JUNK); }
  }
  return y;
}

test('fuzz: thousands of random and broken messages into the friend’s side, with its screens up', async () => {
  Math.random = seeded(77);
  let sent = 0, rooms = 0, shown = 0;
  for (; sent < 4000; rooms++) {
    const x = await victim(), { snaps } = one(Object.values(GAMES));
    let i = Math.floor(Math.random() * Math.max(1, snaps.length - 40)), v = 1, now = fresh(snaps[i][1]);
    const play = now.play;
    x.say({ t: 'full', v, S: now }); await clock.run(100);
    for (let j = 0; j < 60 && x.R.status !== 'no'; j++, sent++) {
      const [k, to] = snaps[Math.min(snaps.length - 1, i + 1)], next = { ...copy(to), play };
      let m = { t: 'st', v: v + 1, k, d: D.diff(now, next) };
      const r = Math.random();
      if (r < 0.45) { i++; v++; now = next; } // a real step, so there is a game to break
      else if (r < 0.6) m = mutate(m);
      else if (r < 0.7) m = mutate({ t: 'full', v: v + 1, S: next });
      else m = mutate(one([{ t: 'ok', n: 'Ada', look: { char: 'p01' }, who: 'far1', pick: { g: 'catch', len: 'quick', land: 'mul' } }, { t: 'cheer', id: 'clap' }, { t: 'ping', v }, { t: 'got', x: 'abc' }, { t: 'away' }, { t: 'no', why: 'full' }, { t: one(['x', 'hi', 'in', 'st']), k: PWN }]));
      x.say(m); await clock.run(60);
    }
    if (document.querySelector('.coop-play, .coop-rush, .coop-res, .tt-check')) shown++;
    const k = kinds(x.p); // nobody touched the screen, so nothing but sightings of real wild Kaimon
    assert.deepEqual(Object.keys(k).filter((y) => y !== 'seen'), [], JSON.stringify(k));
    assert.ok(x.p.outbox.every((e) => Gate.realWild('mul', e.d.n) || Gate.realWild('div', e.d.n)));
    assert.deepEqual([C.teams(x.p).length, Object.keys(x.p.pals || {}).length], [0, 0]);
    clean(); x.end();
  }
  assert.ok(rooms > 60 && shown > 40, `${rooms} ${shown}`);
});

test('fuzz: the same into the host’s side', async () => {
  Math.random = seeded(78);
  let sent = 0;
  while (sent < 4000) {
    const net = relay(), g = one(['catch', 'rush']), a = trainer('fz' + ++no, 'Ada', { seed: no });
    a.outbox.length = 0;
    const H = D.hostRoom({ name: 'Ada', look: null, who: 'far1', pick: { g, len: 'quick', land: 'mul' }, open: net.open });
    const me = 'fBBBBBBBB', raw = net.open({ room: D.roomFor(H.code), me, onMsg() {}, onState() {}, onPeers() {} });
    const hi = { t: 'hi', p: D.PROTO, ver: VERSION, n: PWN, look: { char: PWN }, who: PWN, team: [{ s: 'kaimo', lv: 9 }] };
    await clock.run(100);
    for (let i = 0; i < 30; i++, sent++) { raw.send({ f: me, ...mutate(hi) }); await clock.run(40); }
    raw.send({ f: me, ...hi }); await clock.run(1500); raw.send({ f: me, ...hi }); await clock.run(100);
    assert.equal(H.status, 'in'); assert.ok(!/[<>]/.test(JSON.stringify([H.friend.n, H.friend.look, H.friend.who])));
    const A = C.playerFor(a, { k: 'host' }, 'l'), B = C.playerFor(a, { k: 'far', id: H.friend.who, n: H.friend.n, look: H.friend.look }, 'r');
    const E = g === 'rush' ? rushGame({ host: a, A, B, len: 'quick', land: 'mul', team2: P.farTeam(H.friend.team), duo: true }) : catchGame({ host: a, A, B, len: 'quick', land: 'mul', duo: true });
    const G = P.hostGame(E, H);
    G.onStep(() => {});
    let mine = 0;
    G.act(g === 'rush' ? 'ready' : 'start');
    for (let i = 0; i < 300; i++, sent++) {
      const s = E.S, c = s.q?.n, v = s.q ? String(cardFor(s.q.f).answer) : '1', nx = { f: one(['6x7', '1x2', '99x1']), t: 1, s: one(['papazilla', 'mossfawn', 'gemmo']), lv: 100, r: 'mythic', lr: 100 };
      const m = one([{ t: 'in', i: 'ans', x: 'k' + i, c, v, ms: 900, nx }, { t: 'in', i: 'typed', x: 'k' + i, c, nx }, { t: 'in', i: 'go', x: 'k' + i, nx }, { t: 'in', i: 'ready', x: 'k' + i, c: 0, nx }, { t: 'in', i: 'force', x: 'k' + i, c }, { t: 'sync' }, { t: 'cheer', id: 'star' }, { t: 'ping' }]);
      raw.send({ f: me, ...(Math.random() < 0.5 ? m : mutate(m)) });
      await clock.run(45);
      // The host's own trainer plays now and then.
      if (s.ph === 'card' && !s.a[0] && Math.random() < 0.3) { G.act('answer', { v, ms: 900 }); mine++; } else if (['result', 'typed'].includes(s.ph)) G.act('next'); else if (s.ph === 'hand') G.act('go'); else if (s.ph === 'learn') G.act('typed');
      if (s.q?.sp) assert.ok(Gate.realWild('mul', s.q.sp));
    }
    const k = kinds(a);
    assert.equal(k.a || 0, mine, 'only the host’s own answers are saved');
    assert.ok(!k.pa && !k.pc && !k.pal);
    assert.ok(Gate.readState(D.pack(E.S)), 'and the game is still a real one');
    assert.ok(a.outbox.every((e) => !/<|papazilla|mythic/.test(JSON.stringify(e.d)) || e.k === 'rsv'));
    clean(); G.end(); H.close(); raw.close();
  }
});
