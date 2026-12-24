// Two-device play: codes, rooms and who may join, and what the two devices say to each
// other. link.js carries it, duoPlay.js plays the game over it, ui/duo.js shows it.
//
// The host makes a code and opens the room. The friend types it. The room name is the
// code, so nobody can come in without one. Nothing is stored anywhere: every message
// passes through and is gone.
//
// Every message is a small object: t (what it is), f (which device it is from), and:
//   friend to host   hi (version, name, look, team), in (a tap: an answer, ready, go), sync
//   host to friend   ok (come in), no (why not), st (a step: what changed), full (everything), got
//   both ways        cheer (one of four pictures), ping, away, bye
// There is no text to type in any of them. Names are the trainer names of the game.
//
// Nothing from the other device is trusted. Every message passes duoGate.js first, and what
// a trainer earns is decided on their own device (duoPlay.js).
import { IS_PREVIEW } from './env.js';
import { openLink } from './link.js';
import { VERSION } from '../data/changelog.js';
import { APP_URL } from './urls.js';
import { readMsg, readState, stepFits, cleanFriend, bucket } from './duoGate.js';

export const PROTO = 1; // goes up when a message changes, together with the game's version
export const CODE_MS = 10 * 60 * 1000;
export const PING_MS = 10000, LOST_MS = 25000; // a quiet device says ping; silence means it is gone for now
export const AGAIN_MS = 2500;  // an answer nobody heard goes again
export const FIND_MS = 8000;   // no host in the room by then: the code is wrong or old
export const ALONE_MS = 20000; // after this the host may go on alone
export const ENDED_MS = 60000; // and after this the friend is told the game looks over

// ---------- codes ----------
export const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0 O 1 I L
export const CODE_LEN = 6;
export function makeCode(rnd = null) {
  const pick = rnd || (() => { const b = new Uint32Array(1); crypto.getRandomValues(b); return b[0] / 4294967296; });
  return Array.from({ length: CODE_LEN }, () => ABC[Math.floor(pick() * ABC.length)]).join('');
}
// What a kid typed or pasted: any case, spaces or dashes, only the letters a code can have.
export const cleanCode = (s) => [...String(s || '').toUpperCase()].filter((c) => ABC.includes(c)).join('').slice(0, CODE_LEN);
export const sayCode = (c) => (c.length > 3 ? `${c.slice(0, 3)} ${c.slice(3)}` : c);
export const roomFor = (code, preview = IS_PREVIEW) => (preview ? 'test:tt:' : 'tt:') + code;
// The link in the share message and the QR. A test copy links to itself, so both devices
// try the same copy.
export const joinLink = (code) => `${IS_PREVIEW && globalThis.location?.origin ? location.origin + location.pathname : APP_URL}?join=${code}`;
// A code somewhere in a pasted message: the link, "KX7 M2P", or just the letters.
export function findCode(text) {
  const t = String(text || '');
  const a = /[?&]join=([a-z0-9]{6})/i.exec(t) || new RegExp(`(?:^|[^A-Za-z0-9])([${ABC}]{3}[ -]?[${ABC}]{3})(?![A-Za-z0-9])`).exec(t);
  const c = cleanCode(a ? a[1] : t.length <= 12 ? t : '');
  return c.length === CODE_LEN ? c : null;
}

// ?join=KX7M2P: the code, and the address without it.
export function takeJoin(search) {
  let code = null;
  const keep = String(search || '').replace(/^\?/, '').split('&').filter((pair) => {
    if (!pair) return false;
    const [k, v = ''] = pair.split('=');
    if (k !== 'join') return true;
    let t = v; try { t = decodeURIComponent(v.replace(/\+/g, ' ')); } catch { /* as typed */ }
    const c = cleanCode(t);
    if (c.length === CODE_LEN) code = c;
    return false;
  });
  return { code, rest: keep.length ? '?' + keep.join('&') : '' };
}

// ---------- on or off (Grown-ups) ----------
const OFF = 'kaimon.duo.off';
export const duoOn = () => { try { return !localStorage.getItem(OFF); } catch { return true; } };
export function setDuoOn(on) { try { if (on) localStorage.removeItem(OFF); else localStorage.setItem(OFF, '1'); } catch { /* private mode */ } }

// ---------- the friend's way back in ----------
// Kept on this device so a closed app can come back to the same game. A code's id is made
// for that room only, so no id follows a kid from game to game.
const BACK = 'kaimon.duo.back';
const BACK_MS = 60 * 60 * 1000;
export function wayBack() { try { const x = JSON.parse(localStorage.getItem(BACK) || 'null'); return x && Date.now() - x.at < BACK_MS && cleanCode(x.code) === x.code ? { ...x, n: cleanFriend(x.n) } : null; } catch { return null; } }
const keepBack = (x) => { try { if (x) localStorage.setItem(BACK, JSON.stringify(x)); else localStorage.removeItem(BACK); } catch { /* private mode */ } };
const newId = (p) => p + makeCode() + makeCode().slice(0, 2);
// A trainer in the other kid's Team Records: always the same for the same trainer, and
// not the id their progress is saved under.
export function farId(id) { let h = 0x811c9dc5; for (const c of 'kaimon:' + id) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0; return 'far' + h.toString(36); }

// ---------- a game as it travels ----------
// S from catchGame.js or rushGame.js as plain data (a Kaimon by its id, '*' for its Mega form).
export const pack = (S) => JSON.parse(JSON.stringify(S, (k, v) => (k === 'species' ? v && v.id + (v.megaForm ? '*' : '') : k === 'key' ? undefined : v)));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// Only what changed. A Gym Rush run is big and changes a little at a time, so it is looked into.
export function diff(a, b) {
  const d = {};
  for (const k of Object.keys(b)) {
    if (same(a[k], b[k])) continue;
    d[k] = k === 'run' && a.run ? Object.fromEntries(Object.entries(b.run).filter(([i, v]) => !same(a.run[i], v))) : b[k];
  }
  return d;
}
// The same changes put into the last game, as plain data. Only fields a game already has
// can change, and the whole of it is checked again after (duoGate.js readState).
export function patch(S, d) {
  const out = { ...S };
  for (const k of Object.keys(S)) {
    if (!Object.hasOwn(d, k)) continue;
    if (k === 'run' && S.run && d.run && typeof d.run === 'object') { out.run = { ...S.run }; for (const i of Object.keys(S.run)) if (Object.hasOwn(d.run, i)) out.run[i] = d.run[i]; } else out[k] = d[k];
  }
  return out;
}

// ---------- cheers ----------
export const CHEERS = [
  { id: 'clap', icon: 'icons/clap', text: 'Clap, clap!' },
  { id: 'star', icon: 'icons/star-burst', text: 'Superstar!' },
  { id: 'got', icon: 'icons/thumbs-up', text: 'You got it!' },
];
export const CHEER_MS = 2500; // one at a time

// ---------- a room ----------
function room({ code, me, role, open }) {
  const fns = {};
  const R = {
    role, me: role === 'host' ? 0 : 1, code, id: me, line: 'connecting', peer: 'none', peerAt: 0, over: false,
    on(ev, fn) { (fns[ev] || (fns[ev] = new Set())).add(fn); return () => fns[ev].delete(fn); },
    off() { for (const k of Object.keys(fns)) fns[k].clear(); },
    tell(ev, ...a) { for (const fn of [...(fns[ev] || [])]) fn(...a); },
  };
  let mayTake = bucket();
  let link = null, sentAt = 0, heardAt = 0, cheerAt = -Infinity, cheeredAt = -Infinity, hidden = false;
  R.heard = () => { heardAt = Date.now(); R.setPeer('on'); };
  R.setPeer = (s) => { if (R.peer === s || (R.peer === 'gone' && s === 'away')) return; R.peer = s; R.peerAt = Date.now(); R.tell('peer', s); };
  R.send = (t, d = {}) => { sentAt = Date.now(); link?.send({ t, f: me, ...d }); };
  R.connect = (c = R.code) => {
    link?.close();
    mayTake = bucket();
    R.code = c;
    link = open({
      room: roomFor(c), me,
      onMsg: (raw) => {
        if (R.over || !mayTake()) return;
        const m = readMsg(raw, role === 'host' ? 'friend' : 'host');
        if (m) { if (m.f !== me && (!m.to || m.to === me)) R.take(m); } else R.odd?.(raw);
      },
      onState: (s) => { if (R.over) return; const was = R.line; R.line = s; if (s === 'on') R.online?.(was); R.tell('line', s); },
      onPeers: (ids) => { if (!R.over) R.here?.(ids); },
    });
  };
  // While the friend is known: say ping when quiet, and notice when the other side is.
  const timer = setInterval(() => {
    const t = Date.now();
    if (R.peer === 'none' || R.peer === 'gone' || hidden) return;
    if (R.peer === 'on' && R.line === 'on' && t - heardAt > LOST_MS) R.setPeer('away');
    if (t - sentAt >= PING_MS) R.send('ping', R.beat?.() || {});
    R.tick?.(t);
  }, 1000);
  R.cheer = (id) => {
    if (Date.now() - cheerAt < CHEER_MS || !CHEERS.some((c) => c.id === id)) return false;
    cheerAt = Date.now(); R.send('cheer', { id }); return true;
  };
  R.common = (m) => {
    if (m.t === 'away') { R.setPeer('away'); return true; }
    if (m.t === 'bye') { R.setPeer('gone'); return true; }
    R.heard();
    if (m.t !== 'cheer') return m.t === 'ping' && !R.pinged?.(m);
    if (Date.now() - cheeredAt > CHEER_MS / 2) { cheeredAt = Date.now(); R.tell('cheer', m.id); }
    return true;
  };
  // The app went to the back (hidden) or came forward again.
  R.show = (on) => { hidden = !on; if (on) { heardAt = Date.now(); link?.kick(); if (R.line === 'on') R.online?.('on'); } else if (R.peer !== 'none') R.send('away'); };
  R.kick = () => link?.kick();
  R.close = (say = true) => {
    if (R.over) return;
    if (say && R.peer !== 'none') R.send('bye');
    R.over = true; clearInterval(timer); link?.close(); R.line = 'closed'; R.off();
  };
  return R;
}

// The host. pick: { g: 'catch' | 'rush', len, land, run } (run: going on with a saved Gym Rush).
export function hostRoom({ name, look, who = 'far0', pick, open = openLink, cleanLook = (x) => x, code = makeCode() }) {
  const R = room({ code, me: newId('h'), role: 'host', open });
  let last = null, v = 0;
  const done = new Set(); // inputs already played, so one that comes twice counts once
  Object.assign(R, { pick, status: 'open', until: Date.now() + CODE_MS, friend: null, S: null });
  const meet = () => ({ to: R.friend.id, n: name, look, who, pick: R.pick });
  R.renew = () => { if (R.friend) return; R.status = 'open'; R.until = Date.now() + CODE_MS; R.connect(makeCode()); R.tell('change'); };
  const expiry = setInterval(() => { if (R.over) return clearInterval(expiry); if (R.status === 'open' && Date.now() >= R.until) { R.status = 'old'; R.tell('change'); } }, 1000);
  R.take = (m) => {
    if (m.t === 'hi') return hi(m);
    if (!R.friend || m.f !== R.friend.id) return;
    if (R.common(m)) return;
    if (m.t === 'sync') full();
    else if (m.t === 'in') {
      if (done.has(m.x)) return R.send('got', { to: R.friend.id, x: m.x });
      if (done.size > 5000) done.clear();
      done.add(m.x);
      R.x = m.x;
      const before = v;
      R.tell('input', m);
      if (v === before) R.send('got', { to: R.friend.id, x: m.x }); // nothing to show, but it was heard
    }
  };
  function hi(m) {
    const no = (why) => R.send('no', { to: m.f, why });
    if (m.p !== PROTO || m.ver !== VERSION) { R.tell('update'); return no('ver'); }
    if (R.friend && R.friend.id !== m.f) return no('full');
    if (!R.friend) {
      if (R.status !== 'open') return no('old');
      R.friend = { id: m.f, n: m.n, look: cleanLook(m.look), who: m.who, team: m.team };
      R.status = 'in';
    } else if (m.team) R.friend.team = m.team;
    R.heard();
    R.send('ok', meet());
    if (R.S) full();
    R.tell('change');
  }
  function full() { last = pack(R.S); R.send('full', { to: R.friend.id, v, S: last, x: R.x }); }
  // The game begins (or a new one, in the same room).
  R.play = (S) => { R.S = S; R.status = 'play'; v++; full(); };
  R.step = (k) => { const now = pack(R.S); v++; R.send('st', { to: R.friend.id, v, k, d: diff(last, now), x: R.x }); last = now; };
  R.beat = () => (R.S ? { v } : {});
  R.here = (ids) => { if (R.friend && !ids.includes(R.friend.id) && R.peer === 'on') R.setPeer('away'); };
  R.online = () => { if (R.friend) { R.send('ok', meet()); if (R.S) full(); } };
  R.connect();
  return R;
}

// The friend. who: farId of the trainer here. team: their Gym Rush team (duoPlay.js sendTeam).
export function joinRoom({ code, name, look, who, team = null, open = openLink, cleanLook = (x) => x }) {
  const back = wayBack();
  const R = room({ code, me: back?.code === code ? back.id : newId('f'), role: 'friend', open });
  let v = -1, x = 0, asked = 0, hostId = null, wire = null, last = null, beganAt = -Infinity;
  const x0 = Date.now().toString(36);
  const waiting = new Map(); // taps the host has not heard yet
  Object.assign(R, { status: 'look', why: null, host: null, pick: null, S: null });
  const hi = () => R.send('hi', { p: PROTO, ver: VERSION, n: name, look, who, team });
  const stop = (why) => { if (R.status === 'no') return; R.status = 'no'; R.why = why; clearTimeout(find); if (why !== 'net') keepBack(null); R.tell('change'); };
  const find = setTimeout(() => { if (R.status === 'look') stop(R.line === 'on' ? 'none' : 'net'); }, FIND_MS + 4000);
  let findOn = 0;
  R.online = () => { hi(); if (!findOn && R.status === 'look') findOn = setTimeout(() => { if (R.status === 'look') stop('none'); }, FIND_MS); };
  const heard = (id) => { for (const k of [...waiting.keys()]) if (k === id) waiting.delete(k); };
  // The host sent something no real game sends. Stop here, and say so.
  const broken = () => { stop('bad'); R.setPeer('gone'); };
  // Not a real message at all: only the host's own ones end the game, anything else is ignored.
  R.odd = (raw) => { if (hostId && raw?.f === hostId && ['full', 'st'].includes(raw.t)) broken(); };
  // The game as the host says it is now: put together, checked whole, and only then used.
  function accept(next) {
    const S = readState(next);
    if (!S) { broken(); return false; }
    // Within one game cards only go forward, and a card never changes once it is dealt.
    if (R.S && S.play === R.S.play) {
      const q = S.q, was = last;
      if (S.id !== R.S.id || S.g !== R.S.g || S.land !== R.S.land || S.len !== R.S.len) { broken(); return false; }
      if (q && was && (q.n < was.n || (q.n === was.n && JSON.stringify(q) !== was.j))) { broken(); return false; }
    }
    if (S.q) last = { n: S.q.n, j: JSON.stringify(S.q) };
    wire = next;
    // The screens hold on to R.S, so it changes in place.
    if (R.S && S.play === R.S.play) { const run = R.S.run; for (const k of Object.keys(S)) if (k !== 'run') R.S[k] = S[k]; if (run) Object.assign(run, S.run); } else R.S = S;
    return true;
  }
  R.take = (m) => {
    if (R.status === 'no') return;
    if (m.t === 'no') return R.status === 'look' ? stop(m.why) : undefined;
    if (m.t === 'ok') {
      if (hostId && m.f !== hostId) return;
      if (!hostId) {
        hostId = m.f; clearTimeout(find); clearTimeout(findOn);
        R.host = { n: m.n, look: cleanLook(m.look), who: m.who };
        keepBack({ code: R.code, id: R.id, at: Date.now(), n: R.host.n });
      }
      R.pick = m.pick;
      if (R.status === 'look') R.status = 'in';
      R.heard(); R.tell('change');
      return;
    }
    if (hostId && m.f === hostId && m.t === 'bye') keepBack(null); // that game is over: no way back to offer
    if (!hostId || m.f !== hostId || R.common(m)) return;
    if (m.t === 'got') return heard(m.x);
    if (m.t === 'full') {
      heard(m.x);
      const fresh = !R.S || R.S.play !== m.S.play, moved = fresh || m.v !== v;
      // A new game only starts when there is none, or when the last one is over.
      if (fresh && R.S && (!['over', 'won', 'lost'].includes(R.S.ph) || Date.now() - beganAt < 2000)) return;
      if (fresh) last = null;
      if (!accept(m.S)) return;
      v = m.v;
      R.status = 'play';
      if (fresh) { beganAt = Date.now(); R.tell('begin'); } else if (moved) R.tell('step', 'full');
    } else if (m.t === 'st') {
      if (m.v <= v) return heard(m.x);
      if (!R.S || m.v !== v + 1) return sync();
      heard(m.x);
      const next = patch(wire, m.d);
      if (next.play !== wire.play || !accept(next)) return;
      if (!stepFits(m.k, R.S)) return broken();
      v = m.v;
      R.tell('step', m.k);
    }
  };
  function sync() { if (Date.now() - asked < 1000) return; asked = Date.now(); R.send('sync'); }
  R.pinged = (m) => { if (R.S && m.v > v) sync(); return false; };
  R.here = (ids) => { if (hostId && !ids.includes(hostId) && R.peer === 'on') R.setPeer('away'); };
  // One tap. It is kept, and goes again until the host says it was heard.
  R.input = (i, d = {}) => { const m = { i, x: x0 + (++x).toString(36), ...d }; waiting.set(m.x, { m, at: Date.now() }); R.send('in', m); };
  R.tick = (t) => { if (R.line === 'on' && R.peer === 'on') for (const w of waiting.values()) if (t - w.at >= AGAIN_MS) { w.at = t; R.send('in', w.m); } };
  R.forget = () => keepBack(null);
  R.waiting = waiting;
  R.connect();
  return R;
}
