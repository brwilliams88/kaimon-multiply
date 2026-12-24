// The line between two devices (js/core/link.js), against a socket that is not there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeClock, setStage } from './fixtures/stage.mjs';

const clock = makeClock();
setStage({ clock });
const { openLink, WIRE, relayUrl, JOIN_MS, GAP_MS } = await import('../js/core/link.js');

class Sock {
  static all = [];
  constructor(url) { this.url = url; this.sent = []; this.open = false; Sock.all.push(this); }
  send(s) { assert.ok(this.open, 'only an open socket is written to'); this.sent.push(JSON.parse(s)); }
  close() { this.open = false; this.closed = true; }
  up() { this.open = true; this.onopen(); }
  say(event, payload, more = {}) { this.onmessage({ data: JSON.stringify({ topic: 'realtime:tt:AAA', event, payload, ref: null, ...more }) }); }
  ok(f, status = 'ok') { this.say('phx_reply', { status, response: {} }, { ref: f.ref, topic: f.topic }); }
  of(event) { return this.sent.filter((f) => f.event === event); }
}
const start = (opts = {}) => {
  Sock.all = [];
  const got = [], states = [], peers = [], logs = [];
  const link = openLink({ room: 'tt:AAA', me: 'me', WS: Sock, url: 'ws://x', onMsg: (m) => got.push(m), onState: (s) => states.push(s), onPeers: (p) => peers.push(p), log: (...a) => logs.push(a), ...opts });
  return { link, got, states, peers, logs, sock: () => Sock.all.at(-1) };
};
const ready = () => { const x = start(); x.sock().up(); x.sock().ok(x.sock().sent[0]); return x; };

test('joins the room, says who is here, and sends only after the server said yes', () => {
  const x = start();
  x.link.send({ t: 'hi' });
  x.sock().up();
  const j = x.sock().sent[0];
  assert.equal(j.event, 'phx_join');
  assert.equal(j.topic, 'realtime:tt:AAA');
  assert.equal(j.ref, j.join_ref);
  assert.deepEqual(j.payload.config.broadcast, { ack: false, self: false });
  assert.equal(j.payload.config.presence.key, 'me');
  assert.equal(j.payload.config.private, false);
  assert.equal(x.sock().sent.length, 1, 'nothing else yet');
  x.sock().ok(j);
  assert.deepEqual(x.states, ['connecting', 'on']);
  assert.equal(x.sock().of('presence')[0].payload.event, 'track');
  assert.deepEqual(x.sock().of('broadcast')[0].payload, { type: 'broadcast', event: 'm', payload: { t: 'hi' } });
  assert.equal(x.sock().of('broadcast')[0].join_ref, j.ref);
  x.link.close();
});

test('messages come in; anything unexpected is only logged', () => {
  const x = ready();
  x.sock().say('broadcast', { type: 'broadcast', event: 'm', payload: { t: 'st', v: 3 } });
  x.sock().say('broadcast', { type: 'broadcast', event: 'other', payload: {} });
  x.sock().say('surprise', {});
  x.sock().say('system', { status: 'ok', message: 'Subscribed' });
  x.sock().onmessage({ data: 'not json' });
  assert.deepEqual(x.got, [{ t: 'st', v: 3 }]);
  assert.equal(x.logs.length, 3);
  assert.equal(x.link.state, 'on');
  x.link.close();
});

test('who is here: a device with two connections leaves when both are gone', () => {
  const x = ready();
  x.sock().say('presence_state', { me: { metas: [{ phx_ref: 'a' }] } });
  x.sock().say('presence_diff', { joins: { max: { metas: [{ phx_ref: 'b' }] } }, leaves: {} });
  x.sock().say('presence_diff', { joins: { max: { metas: [{ phx_ref: 'c' }] } }, leaves: {} });
  x.sock().say('presence_diff', { joins: {}, leaves: { max: { metas: [{ phx_ref: 'b' }] } } });
  x.sock().say('presence_diff', { joins: {}, leaves: { max: { metas: [{ phx_ref: 'c' }] } } });
  assert.deepEqual(x.peers, [[], ['max'], ['max'], ['max'], []]);
  x.link.close();
});

test('a heartbeat every 25 seconds; one that is never answered means the line is down', async () => {
  const x = ready(), s = x.sock();
  await clock.run(WIRE.beatMs + 10);
  const b = s.of('heartbeat');
  assert.equal(b.length, 1);
  assert.equal(b[0].topic, 'phoenix');
  s.ok(b[0]);
  await clock.run(WIRE.beatMs);
  assert.equal(s.of('heartbeat').length, 2);
  await clock.run(WIRE.beatMs);
  assert.equal(x.link.state, 'retry');
  assert.ok(s.closed);
  await clock.run(1000);
  assert.equal(Sock.all.length, 2, 'and it tries again');
  x.link.close();
});

test('a dropped line comes back, waits longer each time, and loses no message', async () => {
  const x = ready();
  x.sock().onclose({ code: 1006 });
  x.link.send({ t: 'in', n: 1 });
  x.link.send({ t: 'in', n: 2 });
  await clock.run(700);
  assert.equal(Sock.all.length, 2);
  x.sock().onclose({});
  await clock.run(700);
  assert.equal(Sock.all.length, 2, 'the second wait is longer');
  await clock.run(600);
  assert.equal(Sock.all.length, 3);
  x.sock().up(); x.sock().ok(x.sock().sent[0]);
  await clock.run(GAP_MS * 3);
  assert.deepEqual(x.sock().of('broadcast').map((f) => f.payload.payload.n), [1, 2]);
  assert.deepEqual(x.states, ['connecting', 'on', 'retry', 'on']);
  x.link.close();
});

test('a refused join, a silent server and a room that errors are all tried again', async () => {
  const x = start();
  x.sock().up(); x.sock().ok(x.sock().sent[0], 'error');
  assert.equal(x.link.state, 'retry');
  await clock.run(1000);
  assert.equal(Sock.all.length, 2);
  x.sock().up();
  await clock.run(JOIN_MS + 2000);
  assert.equal(Sock.all.length, 3, 'no answer');
  x.sock().up(); x.sock().ok(x.sock().sent[0]);
  x.sock().say('system', { status: 'error', message: 'Too many messages per second' });
  assert.equal(x.link.state, 'retry', 'slows down and comes back');
  x.link.kick();
  assert.equal(Sock.all.length, 4, 'a kick tries right now');
  x.link.close();
  await clock.run(60000);
  assert.equal(Sock.all.length, 4);
});

test('messages are spaced out, and a clean close says goodbye', async () => {
  const x = ready(), s = x.sock();
  for (let i = 0; i < 5; i++) x.link.send({ i });
  assert.equal(s.of('broadcast').length, 1);
  await clock.run(GAP_MS * 2 + 5);
  assert.equal(s.of('broadcast').length, 3);
  x.link.close();
  assert.equal(s.of('broadcast').length, 5, 'what was waiting goes first');
  assert.equal(s.sent.at(-1).event, 'phx_leave');
  assert.ok(s.closed);
  assert.equal(x.link.state, 'closed');
  assert.doesNotThrow(() => x.link.send({}));
});

test('the relay on this computer is for test copies only, and only on this computer', () => {
  assert.match(relayUrl(), /^wss:\/\/[a-z]+\.supabase\.co\/realtime\/v1\/websocket\?apikey=sb_publishable_\w+&vsn=1\.0\.0$/);
  localStorage.setItem('kaimon.duo.relay', 'ws://localhost:8813');
  assert.equal(relayUrl(), 'ws://localhost:8813');
  localStorage.setItem('kaimon.duo.relay', 'ws://evil.example');
  assert.match(relayUrl(), /supabase/);
  localStorage.removeItem('kaimon.duo.relay');
});
