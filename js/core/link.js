// Two-device play: the line between two devices. A small client for Supabase Realtime
// (Broadcast and Presence only, nothing is stored), which speaks Phoenix channels over a
// WebSocket. No library. js/core/duo.js decides what is said; this only carries it.
//
//   const link = openLink({ room: 'tt:KX7M2P', me: 'abc', onMsg, onState, onPeers });
//   link.send({ t: 'hi' }); link.close();
//
// onState: 'connecting' | 'on' | 'retry' | 'closed'. A dropped line comes back by itself,
// waiting a little longer each time. Messages sent while it is down wait and go out after.
import { IS_PREVIEW } from './env.js';
import { MAX_FRAME } from './duoGate.js';

// The same project and public key as sync.js (it keeps them private to itself).
const SERVER = 'wss://qabevoqmalqjvesqzuse.supabase.co';
const KEY = 'sb_publishable_6VwJkmR4SMSCs7WXQKjbnA_R0hK8OUW';

// ---------------------------------------------------------------- the protocol, all of it
// Every detail of the wire format is in this one block, so a change is a change here.
// Each frame is JSON: { topic, event, payload, ref, join_ref }.
export const WIRE = {
  url: () => `${SERVER}/realtime/v1/websocket?apikey=${encodeURIComponent(KEY)}&vsn=1.0.0`,
  topic: (room) => 'realtime:' + room,
  // private: false is a public channel: the room name is the only secret.
  // self: false: our own messages never come back. ack: false: no reply to each one.
  join: (me) => ({ config: { broadcast: { ack: false, self: false }, presence: { key: me, enabled: true }, postgres_changes: [], private: false } }),
  track: (me) => ({ type: 'presence', event: 'track', payload: { id: me } }),
  cast: (payload) => ({ type: 'broadcast', event: 'm', payload }),
  beatTopic: 'phoenix', beatMs: 25000,
  // Reads one incoming frame: { k: 'reply' | 'msg' | 'state' | 'diff' | 'down' | 'other', ... }
  read(f) {
    const p = f.payload || {};
    switch (f.event) {
      case 'phx_reply': return { k: 'reply', ref: f.ref, ok: p.status === 'ok', why: p.response };
      case 'broadcast': return p.event === 'm' ? { k: 'msg', msg: p.payload } : { k: 'other' };
      case 'presence_state': return { k: 'state', all: p };
      case 'presence_diff': return { k: 'diff', joins: p.joins || {}, leaves: p.leaves || {} };
      case 'phx_error': case 'phx_close': return { k: 'down', why: f.event };
      // The server says 'system' for "subscribed" (ok) and for limits, like too many messages (error).
      case 'system': return p.status === 'error' ? { k: 'down', why: p.message } : { k: 'other', fine: true };
      default: return { k: 'other' };
    }
  },
};
// ----------------------------------------------------------------------------------------

export const JOIN_MS = 10000;           // no answer to a join by then: try again
export const WAITS = [500, 1000, 2000, 4000, 8000]; // between tries
export const GAP_MS = 60;               // at most about 16 messages a second from one device
const KEEP = 24;                        // messages that wait while the line is down

// Trying it out without the real server, on a test copy only: a relay on this computer
// (tools/duo-relay.mjs). In the console: localStorage['kaimon.duo.relay'] = 'ws://localhost:8913'
export function relayUrl() {
  if (IS_PREVIEW) try {
    const u = localStorage.getItem('kaimon.duo.relay');
    if (u && /^ws:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(u)) return u;
  } catch { /* no storage */ }
  return WIRE.url();
}
// localStorage['kaimon.duo.debug'] = '1' writes every frame this file did not expect.
const debugging = () => { try { return !!localStorage.getItem('kaimon.duo.debug'); } catch { return false; } };

export function openLink({ room, me, onMsg = () => {}, onState = () => {}, onPeers = () => {}, WS = globalThis.WebSocket, url = relayUrl(), log = debugging() ? (...a) => console.info('[duo]', ...a) : () => {} }) {
  const topic = WIRE.topic(room);
  let ws = null, ref = 0, joinRef = null, beatRef = null, state = '', tries = 0, dead = false;
  let beat = 0, again = 0, joinT = 0, pump = 0, lastSent = -Infinity;
  const queue = [];
  const here = new Map(); // presence: who -> the set of their connections

  const set = (s) => { if (s !== state) { state = s; onState(s); } };
  const put = (event, payload, tp = topic) => {
    const r = String(++ref);
    ws.send(JSON.stringify({ topic: tp, event, payload, ref: r, join_ref: tp === topic ? joinRef || r : null }));
    return r;
  };
  const peers = () => onPeers([...here.keys()].filter((k) => k !== me));

  function connect() {
    if (dead) return;
    clearTimeout(again); again = 0;
    set(tries ? 'retry' : 'connecting');
    let sock;
    try { sock = new WS(url); } catch (e) { log('no socket', e); return retry(); }
    ws = sock;
    const mine = (fn) => (e) => { if (ws === sock && !dead) fn(e); }; // an old socket has no say
    sock.onopen = mine(() => { joinRef = null; joinRef = put('phx_join', WIRE.join(me)); });
    sock.onmessage = mine((e) => { if (typeof e.data !== 'string' || e.data.length > MAX_FRAME) return log('too big', e.data?.length); let f; try { f = JSON.parse(e.data); } catch { return log('not JSON', e.data); } take(f); });
    sock.onclose = mine((e) => { log('closed', e?.code); retry(); });
    sock.onerror = mine(() => log('socket error'));
    clearTimeout(joinT);
    joinT = setTimeout(mine(() => { log('no answer to the join'); retry(); }), JOIN_MS);
  }
  function joined() {
    clearTimeout(joinT);
    tries = 0;
    put('presence', WIRE.track(me));
    clearInterval(beat); beatRef = null;
    beat = setInterval(() => {
      if (beatRef) { log('no heartbeat'); return retry(); } // the last one was never answered
      beatRef = put('heartbeat', {}, WIRE.beatTopic);
    }, WIRE.beatMs);
    set('on');
    flush();
  }
  function retry() {
    if (dead) return;
    drop();
    here.clear();
    set('retry');
    if (!again) again = setTimeout(connect, WAITS[Math.min(tries++, WAITS.length - 1)] * (0.8 + Math.random() * 0.4));
  }
  function drop() {
    clearInterval(beat); clearTimeout(joinT); clearTimeout(pump); pump = 0; beatRef = null;
    const old = ws; ws = null; joinRef = null;
    try { old?.close(); } catch { /* already closed */ }
  }
  function take(f) {
    if (f.topic === WIRE.beatTopic) { if (f.ref === beatRef) beatRef = null; return; }
    if (f.topic !== topic) return log('another topic', f);
    const x = WIRE.read(f);
    if (x.k === 'reply') {
      if (x.ref === joinRef && state !== 'on') { if (x.ok) joined(); else { log('join refused', x.why); retry(); } }
      else if (!x.ok) log('refused', f);
    } else if (x.k === 'msg') { if (x.msg && typeof x.msg === 'object') onMsg(x.msg); }
    else if (x.k === 'state') { here.clear(); for (const [k, v] of Object.entries(x.all)) come(k, v); peers(); }
    else if (x.k === 'diff') { for (const [k, v] of Object.entries(x.joins)) come(k, v); for (const [k, v] of Object.entries(x.leaves)) leave(k, v); peers(); }
    else if (x.k === 'down') { log('the room went down', x.why); retry(); }
    else if (!x.fine) log('unexpected', f);
  }
  const refsOf = (v) => (v?.metas || [{}]).map((m) => m.phx_ref || '?');
  const come = (k, v) => { const s = here.get(k) || new Set(); refsOf(v).forEach((r) => s.add(r)); here.set(k, s); };
  const leave = (k, v) => { const s = here.get(k); if (!s) return; refsOf(v).forEach((r) => s.delete(r)); if (!s.size) here.delete(k); };

  function flush() {
    if (pump || state !== 'on') return;
    const wait = lastSent + GAP_MS - performance.now();
    if (wait > 0) { pump = setTimeout(() => { pump = 0; flush(); }, wait); return; }
    const m = queue.shift();
    if (!m) return;
    lastSent = performance.now();
    put('broadcast', WIRE.cast(m));
    if (queue.length) flush();
  }
  connect();
  return {
    get state() { return state; },
    send(msg) { if (dead) return; queue.push(msg); if (queue.length > KEEP) queue.shift(); flush(); },
    // Back from sleep or back online: try right now instead of waiting.
    kick() { if (!dead && state !== 'on') { tries = 0; drop(); connect(); } },
    close() {
      if (dead) return;
      if (ws && state === 'on') try { while (queue.length) put('broadcast', WIRE.cast(queue.shift())); put('phx_leave', {}); } catch { /* already closed */ }
      dead = true; clearTimeout(again); drop(); set('closed');
    },
  };
}
