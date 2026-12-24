// Two-device play (js/core/duo.js, duoPlay.js): codes, who may join, and whole games with
// the host's rules on one side and the friend's mirror on the other, joined by a pipe in
// memory. Each side saves only its own trainer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeClock, setStage, seeded } from './fixtures/stage.mjs';

const clock = makeClock();
setStage({ clock });
const D = await import('../js/core/duo.js');
const P = await import('../js/core/duoPlay.js');
const Gate = await import('../js/core/duoGate.js');
const C = await import('../js/core/coop.js');
const S = await import('../js/core/store.js');
const { catchGame, BACKUP_POWER } = await import('../js/core/catchGame.js');
const { rushGame, strikePower } = await import('../js/core/rushGame.js');
const { cardFor } = await import('../js/core/facts.js');
const { VERSION } = await import('../js/data/changelog.js');
const { trainer } = await import('./fixtures/coop-play.mjs');
const { relay } = await import('./fixtures/relay.mjs');

let no = 0;
function pair({ g = 'catch', land = 'mul', len = 'quick', seed = 3, reach = 0.5 } = {}) {
  no++; Math.random = seeded(seed);
  localStorage.removeItem('kaimon.duo.back');
  const a = trainer('a' + no, 'Ada', { land, seed, reach }), b = trainer('b' + no, 'Max', { land: 'mul', seed: seed + 1, reach });
  a.outbox.length = b.outbox.length = 0;
  S.putProfile(a); S.putProfile(b);
  const net = relay();
  const H = D.hostRoom({ name: a.name, look: null, who: D.farId(a.id), pick: { g, len, land }, open: net.open });
  const join = (code = H.code, more = {}) => D.joinRoom({ code, name: b.name, look: { char: 'p05', color: 'gold' }, who: D.farId(b.id), team: P.sendTeam(b), open: net.open, ...more });
  return { a, b, net, H, join, land, len, g };
}
// Plays one side by itself: answers its own cards, backs up the other's, misses now and then.
function bot(G, prof, { miss = () => false, back = () => true, half = () => true, steps = [] } = {}) {
  const host = G.duo.role === 'host', log = { steps, answers: [], backs: 0 };
  const later = (ms, fn) => setTimeout(fn, ms);
  const go = (k) => {
    log.steps.push(k);
    const s = G.S, cur = P.curOf(s), c = s.q?.n;
    const right = () => cardFor(s.q.f).answer;
    const reply = (v, ms) => { log.answers.push([s.q.f, v === right()]); G.act('answer', { v: String(v), ms }); };
    if (s.ph === 'intro') { if (s.g === 'rush') later(900, () => G.S.ph === 'intro' && G.act('ready')); else if (host) later(900, () => G.act('start')); return; }
    if (s.ph === 'card') G.shown(); // the screen does this as it draws the card
    if (s.ph === 'card' && !s.a[G.me] && log.at !== c) {
      log.at = c;
      const wrong = G.mine(cur) ? miss(c) : s.q.dbl ? !half(c) : false;
      if (G.mine(cur)) later(1500, () => reply(right() + (wrong ? 1 : 0), 1500));
      else if (s.q.dbl || back(c)) later(1000, () => { if (G.S.q.n === c && G.S.ph === 'card') { log.backs++; reply(right() + (wrong ? 1 : 0), 1000); } });
    }
    if (s.ph === 'learn' && G.mine(cur) && log.learn !== c) { log.learn = c; later(1200, () => G.act('typed')); }
    if (host && (k === 'right' || k === 'typed')) later(900, () => G.act('next'));
    if (s.ph === 'hand' && G.mine(s.to)) later(1200, () => G.act('go'));
    if (s.ph === 'check' && host) later(1000, () => (log.gyms = (log.gyms || 0) + 1) < (log.max || 2) && G.act('gym'));
  };
  G.onStep(go);
  later(0, () => go('full'));
  log.go = go;
  return log;
}
async function begin(x, botsA = {}, botsB = {}) {
  await clock.run(500);
  const F = x.F = x.join();
  await clock.run(500);
  assert.equal(x.H.status, 'in'); assert.equal(F.status, 'in');
  F.on('begin', () => { x.GF = P.friendGame(F, x.b); x.B = bot(x.GF, x.b, botsB); });
  const far = { k: 'far', id: x.H.friend.who, n: x.H.friend.n, look: x.H.friend.look };
  const A = C.playerFor(x.a, { k: 'host' }, 'l'), B = C.playerFor(x.a, far, 'r');
  x.E = x.g === 'rush' ? rushGame({ host: x.a, A, B, len: x.len, land: x.land, team2: P.farTeam(x.H.friend.team), duo: true }) : catchGame({ host: x.a, A, B, len: x.len, land: x.land, duo: true });
  x.GH = P.hostGame(x.E, x.H);
  x.A = bot(x.GH, x.a, botsA);
  return x;
}
async function until(fn, ms = 600000) { for (let t = 0; t < ms; t += 250) { if (fn()) return; await clock.run(250); } assert.fail('never got there'); }
const kinds = (p) => p.outbox.reduce((o, e) => { o[e.k] = (o[e.k] || 0) + 1; return o; }, {});
// The friend's copy is built from checked fields, so it is compared as the gate reads it.
const mirror = (x) => assert.deepEqual(D.pack(x.F.S), D.pack(Gate.readState(D.pack(x.H.S))), 'the friend sees the host’s game');
const done = (x) => { x.H.close(); x.F.close(); };

// ---------- codes ----------
test('codes: six letters with no look-alikes, typed any way a kid types them', () => {
  assert.doesNotMatch(D.ABC, /[0O1IL]/);
  const seen = new Set(Array.from({ length: 300 }, () => D.makeCode()));
  assert.ok(seen.size > 298);
  for (const c of seen) assert.match(c, /^[A-HJKMNP-Z2-9]{6}$/);
  assert.equal(D.sayCode('KX7M2P'), 'KX7 M2P');
  for (const t of ['kx7m2p', ' KX7 M2P ', 'kx7-m2p', 'KX7M2PQQ']) assert.equal(D.cleanCode(t), 'KX7M2P');
  assert.equal(D.findCode('Play Kaimon with me! Open Kaimon, tap Times Two, then Join a friend, and type KX7 M2P. https://x.y/?join=KX7M2P'), 'KX7M2P');
  assert.equal(D.findCode('Play Kaimon with me! Type KX7 M2P.'), 'KX7M2P');
  assert.equal(D.findCode('kx7 m2p'), 'KX7M2P');
  assert.equal(D.findCode('See you at school on Monday'), null);
  assert.deepEqual(D.takeJoin('?join=kx7m2p&a=1'), { code: 'KX7M2P', rest: '?a=1' });
  assert.deepEqual(D.takeJoin('?a=1&join=nope'), { code: null, rest: '?a=1' });
  assert.deepEqual(D.takeJoin(''), { code: null, rest: '' });
  assert.equal(D.roomFor('KX7M2P', true), 'test:tt:KX7M2P');
  assert.equal(D.roomFor('KX7M2P', false), 'tt:KX7M2P');
});

test('a name or a look from another device is made safe to show', () => {
  assert.equal(Gate.cleanFriend('  Max\u202e<b>  '), 'Maxb');
  assert.equal(Gate.cleanFriend('x'.repeat(99)).length, 16);
  assert.equal(Gate.cleanFriend(null), 'Friend');
  assert.equal(P.farTeam([{ s: 'nobody', lv: 5 }]), null);
  assert.notEqual(D.farId('p123'), 'p123');
});

// ---------- joining ----------
test('meeting: the friend says hello, both see each other, and the code is used up', async () => {
  const x = pair();
  await clock.run(200);
  const F = x.join();
  await clock.run(500);
  assert.equal(F.host.n, 'Ada'); assert.equal(x.H.friend.n, 'Max'); assert.deepEqual(x.H.friend.look, { char: 'p05', color: 'gold' });
  assert.equal(F.pick.g, 'catch');
  localStorage.removeItem('kaimon.duo.back');
  const third = x.join();
  await clock.run(500);
  assert.equal(third.status, 'no'); assert.equal(third.why, 'full');
  assert.equal(x.H.friend.id, F.id, 'the first friend stays');
  assert.equal(F.status, 'in');
  assert.ok(x.net.sent.every(([room]) => room === 'test:tt:' + x.H.code), 'a test copy only ever talks in test rooms');
  third.close(); F.close(); x.H.close();
});

test('a wrong code, an old code and another version each say so', async () => {
  const x = pair();
  const lost = x.join('ZZZZZZ');
  await clock.run(D.FIND_MS + 500);
  assert.equal(lost.why, 'none');
  const other = x.join();
  x.net.lose = () => true; // nobody gets through
  await clock.run(D.CODE_MS);
  other.close();
  x.net.lose = () => false;
  assert.equal(x.H.status, 'old');
  const late = x.join();
  await clock.run(500);
  assert.equal(late.why, 'old');
  x.H.renew();
  assert.equal(x.H.status, 'open');
  let told = 0; x.H.on('update', () => told++);
  const { onMsg } = x.net.end(x.H.id);
  await clock.run(100);
  onMsg({ t: 'hi', f: 'fABCDEFGH', p: D.PROTO, ver: '0.0.1', n: 'Old' });
  assert.equal(told, 1);
  assert.equal(x.H.friend, null);
  assert.deepEqual(x.net.sent.at(-1).slice(1, 2), ['no']);
  assert.equal(x.net.sent.at(-1)[3].why, 'ver');
  assert.notEqual(VERSION, '0.0.1');
  late.close(); lost.close(); x.H.close();
});

// ---------- whole games ----------
for (const land of ['mul', 'div']) test(`a whole Catch Party on two devices (${land})`, async () => {
  const x = await begin(pair({ land, len: 'normal', seed: land === 'div' ? 12 : 11 }), { miss: (c) => c % 9 === 4 }, { miss: (c) => c % 11 === 6 });
  await until(() => x.E.S.ph === 'over');
  await clock.run(500);
  mirror(x);
  const cards = 32;
  const ka = kinds(x.a), kb = kinds(x.b);
  assert.ok(!ka.pa && !ka.pc && !ka.pal, 'nothing about the friend is saved on the host');
  // Each device saved exactly the answers its own trainer gave, turns and backups.
  for (const [p, b] of [[x.a, x.A], [x.b, x.B]]) {
    const mine = p.outbox.filter((e) => e.k === 'a');
    assert.deepEqual(mine.map((e) => [e.d.f, !!e.d.ok]), b.answers.map(([f, ok]) => [f, ok]));
    assert.ok(b.backs > 8, 'backup answers are real practice');
    assert.equal(p.outbox.filter((e) => e.k === 'sess').length, 1);
    assert.equal(p.outbox.filter((e) => e.k === 'team').length, 1);
  }
  assert.equal(x.a.outbox.find((e) => e.k === 'team').d.w[0].n, 'Max');
  assert.equal(x.b.outbox.find((e) => e.k === 'team').d.w[0].n, 'Ada');
  // Every catch went to the right trainer once, and Team Throws to both.
  const by = (side) => x.E.S.catches.filter((c) => c.by === side || c.team).map((c) => c.id).sort();
  for (const [p, side] of [[x.a, 'l'], [x.b, 'r']]) assert.deepEqual(p.outbox.filter((e) => e.k === 'catch').map((e) => e.d.n).sort(), by(side));
  assert.ok(x.E.S.throws >= 1, 'a double hit landed');
  // The friend's own cards came from the friend's device.
  const n = x.net.sent.filter(([, t]) => t !== 'ping').length, bytes = x.net.sent.reduce((s, m) => s + m[2], 0);
  assert.ok(n / cards < 7, `a handful of messages per card (${(n / cards).toFixed(1)}, ${Math.round(bytes / n)} bytes each)`);
  assert.ok(!x.net.sent.some(([, , , m]) => /"(facts|dex|days|outbox)"/.test(JSON.stringify(m))), 'no progress travels');
  assert.ok(x.GF.fin && x.GH.fin);
  // Given once: the same last snapshot again changes nothing.
  const was = x.b.outbox.length;
  x.net.end(x.H.id).go(false); x.net.end(x.H.id).go(true);
  await clock.run(1000);
  assert.equal(x.b.outbox.length, was);
  done(x);
});

for (const land of ['mul', 'div']) test(`Gym Rush on two devices (${land}): both ready, tags, double hits, checkpoints on both`, async () => {
  const x = await begin(pair({ g: 'rush', land, seed: 21 }), { miss: (c) => c % 8 === 3 }, { miss: (c) => c % 9 === 5 });
  await until(() => x.A.gyms === 2);
  await clock.run(500);
  mirror(x);
  assert.equal(x.F.S.run.step, 2);
  const run = C.savedRun(x.a, land);
  assert.equal(run.with.k, 'far'); assert.equal(run.step, 2);
  assert.equal(C.savedRun(x.b, land), null, 'the run is saved on the host only');
  for (const [p, b] of [[x.a, x.A], [x.b, x.B]]) {
    assert.deepEqual(p.outbox.filter((e) => e.k === 'a').map((e) => [e.d.f, !!e.d.ok]), b.answers);
    assert.equal(p.outbox.filter((e) => e.k === 'team').length, 2, 'one record, updated at each checkpoint');
    assert.equal(C.records(p, C.rushGame(land))[0].gy, 2);
  }
  assert.ok(!kinds(x.a).pa);
  // The friend brought their own Kaimon, at their own level.
  assert.deepEqual(x.E.S.run.teams[1].map((m) => m.species.id), C.teamOf(x.b).map((m) => m.species.id));
  x.GF.stop(); x.GF.stop(); x.GH.stop();
  assert.equal(kinds(x.b).sess, 1);
  done(x);
});

// ---------- the turn rules ----------
test('the partner can never answer for the turn taker, take the turn or finish it', async () => {
  const x = await begin(pair({ seed: 31 }), { miss: () => false }, { back: () => false });
  await until(() => x.E.S.ph === 'card');
  const s = x.E.S, c = s.q.n, right = String(cardFor(s.q.f).answer);
  assert.equal(s.cur, 0);
  for (const [i, d] of [['typed', { c }], ['go', {}], ['force', { c }], ['next', {}], ['start', {}], ['ready', {}]]) x.F.input(i, d);
  await clock.run(200);
  assert.equal(s.ph, 'card'); assert.equal(s.cur, 0); assert.equal(s.q.n, c);
  const pts = s.pts, power = s.power;
  x.F.input('ans', { c, v: right, ms: 900 });
  await clock.run(200);
  assert.equal(s.ph, 'card', 'still the same card'); assert.equal(s.cur, 0); assert.equal(s.pts, pts); assert.equal(s.catches.length, 0);
  assert.equal(s.power, power + BACKUP_POWER, 'only a little on the meter');
  x.F.input('ans', { c, v: right, ms: 900 });
  await clock.run(200);
  assert.equal(s.power, power + BACKUP_POWER, 'once per card');
  done(x);
});

test('a wrong backup answer costs nothing; a double hit needs both, and half of one is a normal throw', async () => {
  const mk = (half) => {
    const a = trainer('h' + ++no, 'Ada'), A = C.playerFor(a, { k: 'host' }, 'l'), B = C.playerFor(a, { k: 'far', id: 'far1', n: 'Max' }, 'r');
    const E = catchGame({ host: a, A, B, len: 'quick', land: 'mul', duo: true });
    E.act('start');
    const ans = () => cardFor(E.S.q.f).answer;
    assert.equal(E.act('answer', { v: String(ans() + 1), ms: 800 }, 1), null);
    assert.equal(E.S.power, 0); assert.equal(E.S.streak, 0);
    E.S.power = E.S.full; E.act('answer', { v: String(ans()), ms: 800 }, 0); E.act('next');
    assert.ok(E.S.q.team && E.S.q.dbl);
    assert.equal(E.act('answer', { v: String(ans()), ms: 800 }, 0), 'wait');
    assert.equal(E.act('next'), null, 'nothing moves until the other half is in');
    assert.equal(half == null ? E.act('force') : E.act('answer', { v: String(ans() + (half ? 0 : 1)), ms: 800 }, 1), 'right');
    return E;
  };
  const both = mk(true);
  assert.equal(both.S.throws, 1); assert.equal(both.S.power, 0); assert.equal(both.S.r.team, true);
  for (const e of [mk(false), mk(null)]) { assert.equal(e.S.throws, 0); assert.equal(e.S.r.team, false); assert.equal(e.S.power, e.S.full - 2, 'the bar is nearly full again'); }
  assert.equal(strikePower(0), C.TAG_STRIKE); assert.ok(strikePower(99) === strikePower(5) && strikePower(5) <= 2);
});

// ---------- when things go wrong ----------
test('the friend drops out in the middle of an answer: the game waits, nothing is lost or given twice', async () => {
  const x = await begin(pair({ seed: 41, len: 'quick' }));
  await until(() => x.E.S.cur === 1 && x.E.S.ph === 'card' && x.E.S.card === 2);
  const end = x.net.end(x.F.id), c = x.E.S.q.n;
  end.go(false);
  await clock.run(1700); // the friend answers with no line
  assert.equal(x.H.peer, 'away');
  assert.equal(x.E.S.q.n, c); assert.equal(x.E.S.ph, 'card');
  assert.equal(x.B.answers.length, x.b.outbox.filter((e) => e.k === 'a').length, 'saved on their device already');
  assert.equal(x.F.waiting.size, 1);
  await clock.run(8000);
  end.go(true);
  await clock.run(600);
  assert.equal(x.H.peer, 'on');
  assert.notEqual(x.E.S.ph, 'card', 'the answer arrived');
  assert.equal(x.F.waiting.size, 0);
  await until(() => x.E.S.ph === 'over');
  await clock.run(500);
  mirror(x);
  assert.deepEqual(x.b.outbox.filter((e) => e.k === 'catch').map((e) => e.d.n).sort(), x.E.S.catches.filter((k) => k.by === 'r' || k.team).map((k) => k.id).sort());
  done(x);
});

test('messages that get lost are said again, and a missed step is caught up', async () => {
  let n = 0;
  const x = pair({ seed: 51 });
  x.net.lose = (m) => ['in', 'st', 'got'].includes(m.t) && ++n % 5 === 0;
  await begin(x);
  await until(() => x.E.S.ph === 'over', 1200000);
  await clock.run(12000);
  mirror(x);
  assert.deepEqual(x.b.outbox.filter((e) => e.k === 'a').length, x.B.answers.length);
  assert.deepEqual(x.b.outbox.filter((e) => e.k === 'catch').map((e) => e.d.n).sort(), x.E.S.catches.filter((k) => k.by === 'r' || k.team).map((k) => k.id).sort());
  done(x);
});

test('the friend’s app closes and opens again: the same code brings them back to the same card', async () => {
  const x = await begin(pair({ seed: 61, g: 'rush' }));
  await until(() => x.E.S.ph === 'card' && x.E.S.q.n > 6 && x.E.S.run.cur === 0);
  x.GF.end();
  x.net.end(x.F.id).link.close(); // gone without a goodbye
  await clock.run(200);
  assert.equal(x.H.peer, 'away');
  x.F.over = true;
  assert.equal(D.wayBack().code, x.H.code);
  const team = x.b.outbox.length;
  x.F = x.join(D.wayBack().code);
  let began = 0; x.F.on('begin', () => { began++; });
  await clock.run(500);
  assert.equal(began, 1); assert.equal(x.H.peer, 'on');
  mirror(x);
  assert.equal(x.b.outbox.length, team);
  done(x);
});

test('silence means the friend is gone for now; the host can go on alone and answers count for the host', async () => {
  const x = await begin(pair({ seed: 71 }));
  await until(() => x.E.S.cur === 1 && x.E.S.ph === 'card');
  x.net.lose = (m) => m.f === x.F.id;
  x.F.input('cheer');
  x.B.at = 1e9; x.GF.end();
  await clock.run(D.LOST_MS + D.PING_MS);
  assert.equal(x.H.peer, 'away');
  const before = x.a.outbox.filter((e) => e.k === 'a').length, left = [];
  x.F.on('peer', (s) => left.push(s));
  x.GH.alone();
  await clock.run(200);
  assert.equal(left.at(-1), 'gone');
  assert.equal(x.GH.duo, null); assert.ok(x.GH.mine(0) && x.GH.mine(1)); assert.equal(x.E.S.q.dbl, false);
  const f = x.E.S.q.f;
  x.GH.act('answer', { v: String(cardFor(f).answer), ms: 900 });
  const mine = x.a.outbox.filter((e) => e.k === 'a');
  assert.equal(mine.length, before + 1); assert.equal(mine.at(-1).d.f, f);
  assert.equal(x.H.over, true);
  x.F.close();
});

test('stopping says goodbye to the other device; cheers are few and only the three we know', async () => {
  const x = await begin(pair({ seed: 81 }));
  const got = [];
  x.F.on('cheer', (id) => got.push(id));
  assert.equal(x.H.cheer('clap'), true);
  assert.equal(x.H.cheer('star'), false, 'one at a time');
  assert.equal(x.H.cheer('hello there'), false);
  await clock.run(D.CHEER_MS + 100);
  assert.equal(x.H.cheer('star'), true);
  x.H.send('cheer', { id: '<b>hi</b>' });
  await clock.run(200);
  assert.deepEqual(got, ['clap', 'star']);
  x.F.close();
  await clock.run(200);
  assert.equal(x.H.peer, 'gone');
  x.H.close();
});

test('the share message: one link, the code, both names of the game, no em dash', async () => {
  const { shareText } = await import('../js/ui/duo.js');
  const link = 'https://example.test/?join=ZA5MVM';
  const sheet = shareText('ZA5MVM'), pasted = shareText('ZA5MVM', link);
  assert.ok(!sheet.includes('http'), 'the share sheet adds the link itself');
  assert.equal(pasted.split(link).length, 2, 'the copied message has the link once');
  for (const t of [sheet, pasted]) {
    for (const w of ['Kaimon Math', 'Times Two', 'Share Two', 'Join a friend', 'ZA5 MVM', '10 minutes']) assert.ok(t.includes(w), w);
    assert.ok(!/[\u2013\u2014]|playkaimon/.test(t));
  }
});

test('the way back is offered while the game may still be there, and not after the host says goodbye', async () => {
  const x = await begin(pair({ seed: 83 }));
  assert.equal(D.wayBack()?.code, x.H.code);
  x.net.end(x.H.id).link.close(); // the host's line drops without a goodbye
  await clock.run(200);
  assert.ok(D.wayBack(), 'still worth a try');
  x.F.close(); x.H.close();

  const y = await begin(pair({ seed: 85 }));
  assert.ok(D.wayBack());
  y.H.close();
  await clock.run(200);
  assert.equal(y.F.peer, 'gone');
  assert.equal(D.wayBack(), null);
  y.F.close();
});

test('the Grown-ups switch is on until someone turns it off', () => {
  assert.equal(D.duoOn(), true);
  D.setDuoOn(false); assert.equal(D.duoOn(), false);
  D.setDuoOn(true); assert.equal(D.duoOn(), true);
});
