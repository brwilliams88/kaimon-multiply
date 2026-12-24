// The gate for two-device play. Everything the other device sends goes through here before
// the game sees any of it (duo.js), in both directions. The other device could be anyone's
// and could say anything, so nothing is passed on as it came: each message is built again
// from known fields only, every one checked for its kind, its range and that it names
// something real. What a field is allowed to be is written once, here. Words the game
// already knows (a Gym Leader's name, the goals) are never taken from a message.
//
//   readMsg(m, from, S)   a clean message, or null. from: 'host' or 'friend'.
//   readState(x)          a clean game (catchGame.js, rushGame.js), or null.
import { SPECIES, byId } from '../data/creatures.js';
import { regionByKey, regionsOf } from './lands.js';
import { cardFor, factsForTables } from './facts.js';
import { canShare } from './fairshare.js';
import { BALLS } from './game.js';
import { CATCH_LENGTHS, RUSH_LENGTHS, TURN_CARDS, totalCards, powerFull, catchStars, rushOrder, rushGame as gameName, isPapaGym } from './coop.js';

export const MAX_FRAME = 16000; // letters in one message (link.js). The biggest real one is about 2,000.
export const NAME_LEN = 16;     // a trainer name (renameProfile in store.js)
export const RATE = { burst: 90, perSec: 30 }; // messages from one room. A device sends at most 16 a second.
const MAX_MS = 600000, MAX_CARDS = 5000, MAX_LV = 100, MAX_PTS = 999999;

class Bad extends Error {}
const bad = () => { throw new Bad('not a real message'); };
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : bad());
const get = (o, k) => (has(o, k) ? o[k] : undefined);
const int = (x, lo, hi) => (Number.isInteger(x) && x >= lo && x <= hi ? x : bad());
const num = (x, lo, hi) => (typeof x === 'number' && x >= lo && x <= hi ? x : bad());
const bool = (x) => (typeof x === 'boolean' ? x : bad());
const flag = (x) => x === true;                // a yes that is not always sent
const one = (x, list) => (list.includes(x) ? x : bad());
const key = (x, o) => (typeof x === 'string' && has(o, x) ? x : bad());
const like = (x, re) => (typeof x === 'string' && re.test(x) && !(x in {}) ? x : bad());
const list = (x, lo, hi, fn) => (Array.isArray(x) && x.length >= lo && x.length <= hi ? Array.from(x, fn) : bad());
const orNull = (x, fn) => (x == null ? null : fn(x));

// ---------- things that must be real ----------
const facts = new Map(), wild = new Map();
const factSet = (land) => { if (!facts.has(land)) facts.set(land, new Set(factsForTables(regionsOf(land).map((r) => r.table)))); return facts.get(land); };
export const realFact = (land, f) => typeof f === 'string' && factSet(land).has(f);
// Kaimon that can be met in the wild in a land: in one of its ten regions, never a
// legendary, mythic, starter, gift or story one.
const wildSet = (land) => { if (!wild.has(land)) { const at = new Set(regionsOf(land).map((r) => r.table)); wild.set(land, new Set(SPECIES.filter((s) => at.has(s.region) && ['common', 'uncommon', 'rare'].includes(s.rarity)).map((s) => s.id))); } return wild.get(land); };
export const realWild = (land, id) => typeof id === 'string' && wildSet(land).has(id);
const fact = (land, x) => (realFact(land, x) ? x : bad());
const wildOne = (land, x) => (realWild(land, x) ? x : bad());
// A Kaimon on a team: its id, '*' for its Mega form.
export function unpackSpecies(t) {
  if (typeof t !== 'string') return null;
  const s = SPECIES.find((x) => x.id === t.replace(/\*$/, ''));
  return s && t.endsWith('*') ? (s.mega ? { ...s, name: s.mega.name, megaForm: true } : null) : s || null;
}
const mon = (x) => { obj(x); const max = int(x.max, 1, 5000); return { species: unpackSpecies(x.species) || bad(), lv: int(x.lv, 1, 130), hp: int(x.hp, -9999, max), max }; };

// ---------- who they are ----------
export const cleanFriend = (s) => (typeof s === 'string' ? s.slice(0, 200) : '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_LEN) || 'Friend';
export const cleanWho = (x) => (typeof x === 'string' && /^far[0-9a-z]{1,12}$/.test(x) ? x : 'far0');
const LOOK_KEYS = ['char', 'color', 'head', 'outfit', 'hair', 'skin', 'hat', 'card'];
export function cleanLook(x) {
  if (!x || typeof x !== 'object') return null;
  const out = {};
  for (const k of LOOK_KEYS) {
    const v = get(x, k);
    if (typeof v === 'string' ? /^[a-z0-9-]{1,16}$/i.test(v) && !(v in {}) : Number.isInteger(v) && v >= 0 && v < 100) out[k] = v;
  }
  return typeof out.char === 'string' ? out : null;
}
const pickOf = (x) => { obj(x); const g = one(x.g, ['catch', 'rush']); return { g, len: key(x.len, g === 'rush' ? RUSH_LENGTHS : CATCH_LENGTHS), land: one(x.land, ['mul', 'div']) }; };
const teamOf = (x) => list(x, 1, 3, (m) => ({ s: unpackSpecies(obj(m).s) ? m.s : bad(), lv: int(m.lv, 1, MAX_LV) }));
// No team, or one that is not real: the game lends a ready-made one.
const tryTeam = (x) => { try { return teamOf(x); } catch { return null; } };
const ID = /^[hf][A-Z0-9]{8}$/, TAP = /^[0-9a-z]{2,24}$/, GAME = /^[cr][0-9a-z]{6,12}$/, PLAY = /^p[0-9a-z]{6,12}$/;

// ---------- a game ----------
const PHASES = { catch: ['intro', 'card', 'result', 'learn', 'typed', 'hand', 'over'], rush: ['intro', 'card', 'result', 'learn', 'typed', 'hand', 'check', 'won', 'lost'] };
// The step a message may show, and what the game must be doing then.
const STEPS = { card: 'card', right: 'result', miss: 'learn', typed: 'typed', hand: 'hand', over: 'over', gym: 'intro', rdy: 'intro', check: 'check', won: 'won', lost: 'lost', wait: 'card', meter: 'card' };
const side = (x) => int(x, 0, 1);
const halves = (x, pw) => list(x, 2, 2, (h) => orNull(h, (y) => ({ ok: bool(obj(y).ok), ms: int(y.ms, 0, MAX_MS), ...(pw ? { pw: num(y.pw, 0, 1) } : {}) })));
const spark = (x) => orNull(x, (y) => ({ n: int(obj(y).n, 1, MAX_CARDS), by: side(y.by) }));

function catchState(x, S) {
  const { land } = S, len = key(x.len, CATCH_LENGTHS), L = CATCH_LENGTHS[len], total = totalCards(len);
  const full = powerFull(len), most = total * 400; // the most points a card can give, and then some
  Object.assign(S, {
    len, full, cur: side(x.cur), turn: int(x.turn, 0, L.turns - 1), card: int(x.card, 0, L.cards), streak: int(x.streak, 0, total), best: int(x.best, 0, total),
    power: num(x.power, 0, full), throws: int(x.throws, 0, total), pts: int(x.pts, 0, most), to: side(x.to), last: bool(x.last), a: halves(x.a), bk: spark(x.bk),
    catches: list(x.catches, 0, total, (c) => ({ id: wildOne(land, obj(c).id), by: one(c.by, ['l', 'r']), team: bool(c.team), isNew: bool(c.isNew), shiny: bool(c.shiny) })),
    gifts: list(x.gifts, 0, total, (g) => ({ c: int(obj(g).c, 1, total), n: wildOne(land, g.n), lv: int(g.lv, 1, MAX_LV) })),
  });
  S.q = orNull(x.q, (q) => {
    const f = fact(land, obj(q).f), sp = wildOne(land, q.sp), team = bool(q.team), pack = bool(q.pack), still = bool(q.still), dbl = bool(q.dbl);
    if (!still && byId(sp).region !== cardFor(f).table) bad();             // the wild one lives where the card is from
    if (still && (team || pack)) bad();
    if (pack && (land !== 'div' || team || !canShare(f))) bad();
    if (dbl !== team) bad();                                                // a Team Throw is a double hit, and nothing else is
    return { n: int(q.n, 1, total), f, sp, lv: int(q.lv, 1, MAX_LV), team, stretch: bool(q.stretch), pack, still, dbl };
  });
  S.r = orNull(x.r, (r) => {
    if (!bool(obj(r).ok)) return { ok: false };
    const base = { ok: true, caught: bool(r.caught), fast: bool(r.fast), gained: int(r.gained, 0, 1000), isNew: bool(r.isNew), shiny: bool(r.shiny) };
    if (flag(r.pack)) return { ...base, pack: true, caught: true };
    return { ...base, shakes: int(r.shakes, 0, 3), ball: key(r.ball, BALLS), pw: num(r.pw, 0, 1), team: bool(r.team) };
  });
  if (S.q && S.r && S.ph === 'result' && !!S.r.pack !== S.q.pack) bad();
  if (S.ph === 'over') {
    const fin = obj(x.fin), won = list(fin.goals, 3, 3, (g) => bool(obj(g).ok));
    const goals = catchStars(len, { catches: 0 }, []).goals.map((g, i) => ({ ...g, ok: won[i] }));
    S.fin = {
      goals, stars: goals.filter((g) => g.ok).length,
      pl: list(fin.pl, 2, 2, (p) => { const answered = int(obj(p).answered, 0, total); return { answered, right: int(p.right, 0, answered), best: int(p.best, 0, total), caught: int(p.caught, 0, total), first: orNull(p.first, (f) => fact(land, f)), rare: orNull(p.rare, (s) => wildOne(land, s)), backs: int(p.backs, 0, total) }; }),
      rec: { r: 'f' + S.id, g: 'catch', len, pts: S.pts, st: goals.filter((g) => g.ok).length, c: S.catches.length, end: 1 },
    };
  } else S.fin = null;
}

function rushState(x, S) {
  const { land } = S, order = rushOrder(land), u = obj(x.run);
  const over = ['check', 'won', 'lost'].includes(S.ph);
  const teams = list(u.teams, 2, 2, (t) => list(t, 1, 3, mon));
  const step = int(u.step, 0, S.ph === 'won' ? order.length : order.length - 1);
  S.run = {
    id: S.id, len: key(u.len, RUSH_LENGTHS), lv: int(u.lv, 1, MAX_LV), step, sit: int(u.sit, 0, order.length), cur: side(u.cur), teams,
    act: list(u.act, 2, 2, (i, k) => int(i, 0, teams[k].length - 1)), sup: list(u.sup, 2, 2, (n) => int(n, 0, MAX_CARDS)), pts: int(u.pts ?? 0, 0, MAX_PTS), best: int(u.best ?? 0, 0, MAX_CARDS),
  };
  // The gym is worked out from how far the run is. After a win the run is one further.
  const at = S.ph === 'check' || S.ph === 'won' ? step - 1 : step;
  S.gym = order[int(at, 0, order.length - 1)];
  if ((S.ph === 'won') !== (over && isPapaGym(S.gym) && S.ph !== 'lost')) bad();
  S.beat = S.ph === 'check' || S.ph === 'won' ? S.gym : null;
  S.who = isPapaGym(S.gym) ? 'Boss Papa' : regionByKey(S.gym).champion;
  S.foe = list(x.foe, 1, 2, mon);
  Object.assign(S, {
    fi: int(x.fi, 0, S.foe.length - 1), streak: int(x.streak, 0, MAX_CARDS), cards: int(x.cards, 0, TURN_CARDS), strike: bool(x.strike), charge: int(x.charge, 0, 5),
    to: side(x.to), sup: bool(x.sup), a: halves(x.a, true), bk: spark(x.bk), rdy: list(x.rdy, 2, 2, bool),
  });
  S.q = orNull(x.q, (q) => { const f = fact(land, obj(q).f); if (!isPapaGym(S.gym) && cardFor(f).table !== S.gym) bad(); return { n: int(q.n, 1, MAX_CARDS), f, dbl: bool(q.dbl) }; });
  S.r = orNull(x.r, (r) => {
    const mine = teams[S.run.cur].length - 1, pw = r.pw == null ? null : num(r.pw, 0, 1);
    if (!bool(obj(r).ok)) return { ok: false, pw: pw ?? bad(), support: bool(r.support), ...(r.support ? {} : { hurt: int(r.hurt, 0, 200), act: int(r.act, 0, over ? 2 : mine), out: flag(r.out) }) };
    if (flag(r.support)) return { ok: true, support: true, back: int(r.back, -1, over ? 2 : mine) };
    return { ok: true, pw: pw ?? bad(), strike: bool(r.strike), dmg: int(r.dmg, 0, 9999), crit: bool(r.crit), special: bool(r.special), eff: orNull(r.eff, (e) => one(e, ['strong', 'weak'])), fi: int(r.fi, 0, S.foe.length - 1), out: bool(r.out), won: bool(r.won) };
  });
  if (over) {
    const fin = obj(x.fin);
    S.fin = {
      best: S.run.best,
      pl: list(fin.pl, 2, 2, (p) => { const answered = int(obj(p).answered, 0, MAX_CARDS); return { answered, right: int(p.right, 0, answered), backs: int(p.backs, 0, MAX_CARDS) }; }),
      rec: { r: 'f' + S.id, g: gameName(land), gy: step, pts: S.run.pts, end: 1, ...(S.ph === 'won' ? { won: 1 } : {}) },
    };
  } else S.fin = null;
}

export function readState(x) {
  try {
    obj(x);
    const g = one(x.g, ['catch', 'rush']);
    const S = { g, id: like(x.id, GAME), play: like(x.play, PLAY), land: one(x.land, ['mul', 'div']), duo: true, ph: one(x.ph, PHASES[g]) };
    if (g === 'catch') catchState(x, S); else rushState(x, S);
    // Whatever the screen is about to draw has to be there.
    if (['card', 'result', 'learn', 'typed'].includes(S.ph) && !S.q) bad();
    if (S.ph === 'result' && !S.r?.ok) bad();
    if (S.ph === 'learn' && S.r?.ok !== false) bad();
    return S;
  } catch (e) { if (e instanceof Bad) return null; throw e; }
}
// A step fits a game only when the game is doing that.
export const stepFits = (k, S) => typeof k === 'string' && has(STEPS, k) && STEPS[k] === S.ph && (k !== 'meter' || !!S.bk);

// The game has already moved on from this step (steps can come faster than they are shown).
export const stepGone = (k, S) => has(STEPS, k) && STEPS[k] !== S.ph;

// ---------- one message ----------
// Fields that change a game come out as they came in (d, S): duo.js puts them together and
// asks readState for the whole game, so nothing in them is used before it is checked.
const FROM = {
  host: {
    ok: (m) => ({ n: cleanFriend(m.n), look: cleanLook(m.look), who: cleanWho(m.who), pick: pickOf(m.pick) }),
    no: (m) => ({ why: ['ver', 'full', 'old'].includes(m.why) ? m.why : 'none' }),
    full: (m) => ({ v: int(m.v, 0, 1e6), S: obj(m.S), x: orNull(m.x, (x) => like(x, TAP)) }),
    st: (m) => ({ v: int(m.v, 0, 1e6), k: key(m.k, STEPS), d: obj(m.d), x: orNull(m.x, (x) => like(x, TAP)) }),
    got: (m) => ({ x: like(m.x, TAP) }),
    ping: (m) => ({ v: orNull(m.v, (v) => int(v, 0, 1e6)) }),
  },
  friend: {
    hi: (m) => ({ p: Number.isInteger(m.p) ? m.p : -1, ver: typeof m.ver === 'string' ? m.ver.slice(0, 20) : '', n: cleanFriend(m.n), look: cleanLook(m.look), who: cleanWho(m.who), team: tryTeam(m.team) }),
    in: (m) => {
      const i = one(m.i, ['ans', 'typed', 'go', 'ready', 'gym', 'force', 'again']);
      return {
        i, x: like(m.x, TAP), c: orNull(m.c, (c) => int(c, 0, MAX_CARDS)),
        ...(i === 'ans' ? { v: like(m.v, /^\d{1,3}$/), ms: int(m.ms, 0, MAX_MS), first: m.first === 1 } : {}),
        // The card this trainer would like next. The rules check it again for the land and the gym.
        nx: orNull(m.nx, (n) => ({ f: like(obj(n).f, /^\d{1,3}[x/]\d{1,2}$/), t: n.t === 1, s: n.s == null ? null : like(n.s, /^[a-z-]{2,24}$/), r: n.r == null ? null : like(n.r, /^[a-z-]{2,24}$/), lv: n.lv == null ? 1 : int(n.lv, 1, MAX_LV), lr: n.lr == null ? 1 : int(n.lr, 1, MAX_LV) })),
      };
    },
    sync: () => ({}),
    ping: () => ({}),
  },
};
const BOTH = { cheer: (m) => ({ id: one(m.id, ['clap', 'star', 'got']) }), away: () => ({}), bye: () => ({}) };
export function readMsg(m, from) {
  try {
    obj(m);
    const t = get(m, 't'), rules = typeof t === 'string' && ((has(FROM[from], t) && FROM[from][t]) || (has(BOTH, t) && BOTH[t]));
    if (!rules) return null;
    return { t, f: like(m.f, ID), to: orNull(m.to, (x) => like(x, ID)), ...rules(m) };
  } catch (e) { if (e instanceof Bad) return null; throw e; }
}
// Messages from a room come through a bucket: a short burst is fine, a flood is not.
export function bucket({ burst, perSec } = RATE) {
  let left = burst, at = Date.now();
  return () => { const t = Date.now(); left = Math.min(burst, left + ((t - at) / 1000) * perSec); at = t; if (left < 1) return false; left--; return true; };
}
