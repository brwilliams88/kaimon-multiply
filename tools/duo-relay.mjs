// A stand-in for Supabase Realtime on this computer, to try two-device play without the
// real server. Never part of the app: tools/ is not in the service worker's list.
//
//   node tools/duo-relay.mjs [port]        (8913)
// then, on a test copy (localhost), in the browser console of BOTH windows:
//   localStorage['kaimon.duo.relay'] = 'ws://localhost:8913'
//
// It speaks only what js/core/link.js says: phx_join, phx_leave, heartbeat, broadcast and
// presence, as Phoenix channel JSON over a small RFC 6455 WebSocket server (text frames).
// GET /stats gives the messages counted so far; GET /cut?n=1 drops the newest connection.
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';

const port = +process.argv[2] || 8913;
const rooms = new Map(); // topic -> Map(connection -> { key, ref })
const conns = [];
const stats = { broadcasts: 0, bytes: 0, by: {}, biggest: 0 };
let refs = 0;

function frame(text) {
  const b = Buffer.from(text), n = b.length;
  const h = n < 126 ? Buffer.from([0x81, n]) : n < 65536 ? Buffer.from([0x81, 126, n >> 8, n & 255]) : (() => { const x = Buffer.alloc(10); x[0] = 0x81; x[1] = 127; x.writeBigUInt64BE(BigInt(n), 2); return x; })();
  return Buffer.concat([h, b]);
}
const say = (c, topic, event, payload, ref = null) => { if (!c.dead) c.sock.write(frame(JSON.stringify({ topic, event, payload, ref }))); };
const others = (topic, c) => [...(rooms.get(topic)?.keys() || [])].filter((x) => x !== c);

function take(c, f) {
  const { topic, event, payload = {}, ref } = f;
  const ok = (response = {}) => say(c, topic, 'phx_reply', { status: 'ok', response }, ref);
  if (event === 'heartbeat') return ok();
  if (event === 'phx_join') {
    if (!payload.config?.presence?.key || payload.config.private !== false) return say(c, topic, 'phx_reply', { status: 'error', response: { reason: 'bad config' } }, ref);
    if (!rooms.has(topic)) rooms.set(topic, new Map());
    rooms.get(topic).set(c, { key: payload.config.presence.key, ref: null });
    ok({ postgres_changes: [] });
    say(c, topic, 'presence_state', Object.fromEntries([...rooms.get(topic).values()].filter((x) => x.ref).map((x) => [x.key, { metas: [{ phx_ref: x.ref }] }])));
    return say(c, topic, 'system', { status: 'ok', message: 'Subscribed to PostgreSQL', extension: 'postgres_changes', channel: topic.slice(9) });
  }
  const me = rooms.get(topic)?.get(c);
  if (!me) return say(c, topic, 'phx_reply', { status: 'error', response: { reason: 'unmatched topic' } }, ref);
  if (event === 'presence') { me.ref = 'F' + (++refs); ok(); const d = { joins: { [me.key]: { metas: [{ phx_ref: me.ref }] } }, leaves: {} }; [c, ...others(topic, c)].forEach((x) => say(x, topic, 'presence_diff', d)); return; }
  if (event === 'broadcast') {
    const t = payload.payload?.t, n = JSON.stringify(payload).length;
    stats.broadcasts++; stats.bytes += n; stats.biggest = Math.max(stats.biggest, n); stats.by[t] = (stats.by[t] || 0) + 1;
    others(topic, c).forEach((x) => say(x, topic, 'broadcast', payload));
    return;
  }
  if (event === 'phx_leave') { ok(); gone(c, topic); }
}
function gone(c, only) {
  for (const [topic, m] of rooms) {
    if (only && topic !== only) continue;
    const me = m.get(c);
    if (!me) continue;
    m.delete(c);
    if (me.ref) others(topic, c).forEach((x) => say(x, topic, 'presence_diff', { joins: {}, leaves: { [me.key]: { metas: [{ phx_ref: me.ref }] } } }));
    if (!m.size) rooms.delete(topic);
  }
}

const server = createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/cut') { const c = conns.filter((x) => !x.dead).at(-(+u.searchParams.get('n') || 1)); c?.sock.destroy(); }
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.end(JSON.stringify({ ...stats, rooms: [...rooms.keys()], open: conns.filter((x) => !x.dead).length }));
});
server.on('upgrade', (req, sock) => {
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '
    + createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n');
  const c = { sock, dead: false };
  conns.push(c);
  let buf = Buffer.alloc(0), part = '';
  const bye = () => { if (c.dead) return; c.dead = true; gone(c); sock.destroy(); };
  sock.on('close', bye); sock.on('error', bye);
  sock.on('data', (d) => {
    buf = Buffer.concat([buf, d]);
    while (buf.length >= 2) {
      const op = buf[0] & 15, fin = buf[0] & 128, small = buf[1] & 127;
      let at = 2, n = small;
      if (small === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); at = 4; } else if (small === 127) { if (buf.length < 10) return; n = Number(buf.readBigUInt64BE(2)); at = 10; }
      if (buf.length < at + 4 + n) return;
      const mask = buf.subarray(at, at + 4), body = Buffer.from(buf.subarray(at + 4, at + 4 + n));
      for (let i = 0; i < n; i++) body[i] ^= mask[i & 3];
      buf = buf.subarray(at + 4 + n);
      if (op === 8) return bye();
      if (op === 9) { sock.write(Buffer.concat([Buffer.from([0x8a, n]), body])); continue; }
      if (op > 1) continue;
      part += body.toString();
      if (!fin) continue;
      const text = part; part = '';
      try { take(c, JSON.parse(text)); } catch (e) { console.error('bad frame', e.message); }
    }
  });
});
server.listen(port, '127.0.0.1', () => console.log(`relay on ws://localhost:${port}`));
