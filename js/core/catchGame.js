// Catch Party's rules as it runs: whose turn, which card, what a right or wrong answer
// does, catches, points, the end. No screen and no timers here. The screen
// (ui/coopCatch.js) draws from S, sends every tap to act(), and plays the step it gets back.
//
// The same rules run one-device games and two-device games. With two devices they run on
// the host's device only (duoPlay.js): S goes to the friend's device after every step.
//
// act(kind, d, side) -> the step to show, or null when nothing happened:
//   start  -> card          the opening scene is over
//   answer -> right | miss | wait | meter    d: { v, ms }. wait: a double hit needs both.
//   typed  -> typed         a missed answer was typed again
//   next   -> card | hand | over             the last step has been shown
//   go     -> card          the next player is ready
//   force  -> right         a double hit without the partner
//   solo   -> solo          the friend left: the host plays both turns from here
import { save } from './store.js';
import { byId } from '../data/creatures.js';
import { pickNext, onAnswer, cardFor, levelRank, factsForTables } from './facts.js';
import { regionsOf } from './lands.js';
import { answer, seen, caught as catchIt, escaped, ball as giveBall, item as giveItem, session, emit } from './actions.js';
import { ballForStreak, rollCatch, partnerOf } from './game.js';
import { powerFor } from './battle.js';
import { arrivalLevel } from './levels.js';
import { FAIR, wantsPack } from './fairshare.js';
import { poolFor, isStretch, coopEncounter, CATCH_LENGTHS, powerFull, catchPoints, catchStars, recordGame, bestRecord, crateDue } from './coop.js';

export const BACKUP_POWER = 0.25; // what a partner's right backup answer adds to Team Power
// Does this player have a trainer on this device (so what they do is saved to it)?
export const isHere = (pl) => pl.k !== 'pal' && pl.k !== 'far';
// A card the friend's device asked for: only ever a fact from this land.
const landFacts = new Map();
export const factOf = (land, f) => { if (!landFacts.has(land)) landFacts.set(land, new Set(factsForTables(regionsOf(land).map((r) => r.table)))); return typeof f === 'string' && landFacts.get(land).has(f) ? f : null; };
const wildFrom = (id, at) => { const s = byId(id); return s && s.region === at && !['legendary', 'mythic'].includes(s.rarity) ? s : null; };

// The team's finish, the same on every device that plays it: the record and maybe a crate.
// played: false when this trainer did not play enough of it for a crate.
export function finishFor(prof, partner, rec, played = true) {
  recordGame(prof, partner, rec);
  let crate = null;
  if (played && crateDue(prof)) { crate = Math.random() < 0.5 ? 'super' : 'snack'; if (crate === 'super') giveBall(prof, 'super', 1); else giveItem(prof, 'snack', 1); }
  return crate;
}

export function catchGame({ host, A, B, len, land, duo = false }) {
  const L = CATCH_LENGTHS[len], FULL = powerFull(len);
  const players = [A, B];
  for (const pl of players) Object.assign(pl, { sc: { recent: [], requeue: [], n: 0 }, extra: 0, run: 0, right: 0, answered: 0, catches: [], firsts: [], rares: [], best: 0, misses: [], xp: 0, stretch: 0, packs: 0, backs: 0 });
  const S = {
    g: 'catch', id: 'c' + Date.now().toString(36), play: 'p' + Date.now().toString(36), land, len, duo, full: FULL, ph: 'intro', cur: 0, turn: 0, card: 0,
    streak: 0, best: 0, power: 0, throws: 0, pts: 0, catches: [], q: null, r: null, a: [null, null], bk: null, to: 0, last: false, gifts: [], fin: null,
  };
  const startedAt = Date.now();
  const before = bestRecord(host, 'catch'), buddyBefore = partnerOf(host);
  let linger = null, n = 0;
  const me = () => players[S.cur], other = () => players[1 - S.cur];

  function deal() {
    if (S.card >= L.cards) return endTurn();
    const pl = me();
    const nx = pl.k === 'far' ? pl.nx : null;
    pl.nx = null;
    let fid = nx && factOf(land, nx.f);
    const asked = !!fid;
    if (!fid) {
      const pool = poolFor(pl, pl.extra, land);
      fid = pickNext(pl.prof, pool, pl.sc.recent, pl.sc.requeue, pl.sc.n);
      pl.sc.recent.push(fid); if (pl.sc.recent.length > 3) pl.sc.recent.shift();
    }
    const at = cardFor(fid).table;
    const team = S.power >= FULL;
    const stretch = asked ? !!nx.t : isStretch(pl.prof, fid);
    const still = !team && linger && linger.cur === S.cur ? linger : null;
    linger = null;
    const species = still ? still.species : (asked && wildFrom(team ? nx.r : nx.s, at)) || coopEncounter(pl.prof, at, { stretch, rare: team });
    // Fair Share packs, like solo play in Dividia: at most FAIR.perRound for each player.
    const pack = land === 'div' && !team && !still && wantsPack({ fact: fid, species, n: pl.sc.n, had: pl.packs });
    if (pack) pl.packs++;
    const lv = still ? still.lv : asked ? Math.max(1, Math.min(100, (team ? nx.lr : nx.lv) | 0)) : arrivalLevel(isHere(pl) ? pl.prof : host, species);
    if (isHere(pl) && !still) seen(pl.prof, species.id);
    S.q = { n: ++n, f: fid, sp: species.id, lv, team, stretch, pack, still: !!still, dbl: S.duo && team };
    S.a = [null, null]; S.r = null; S.bk = null;
    S.ph = 'card';
    return 'card';
  }

  // One answer, saved with the trainer who gave it. A friend's answer goes to their own
  // record; a friend on another device saves their own there.
  function record(pl, ok, ms, d) {
    const f = S.q.f;
    if (pl.k === 'far') { if (ok && d.first) pl.firsts.push(f); return; }
    if (pl.k === 'pal') {
      const had = pl.pal.facts[f]?.c || 0;
      emit(host, 'pa', { id: pl.id, f, ok: ok ? 1 : 0, ms: Math.round(ms) });
      if (ok && !had) pl.firsts.push(f);
      return;
    }
    const had = pl.prof.facts[f]?.c || 0, xp0 = pl.prof.xp || 0;
    const r = answer(pl.prof, f, ok, ms, 'coop', null, { xp: S.q.pack && pl === me() ? FAIR.xp : 0 });
    pl.xp += (pl.prof.xp || 0) - xp0;
    if (ok && !had) pl.firsts.push(f);
    if (r.after && levelRank(r.after) > levelRank(r.before) && levelRank(r.after) >= 2) pl.ups = [...(pl.ups || []), { id: f, level: r.after }];
  }
  function giveCatch(pl, sp) {
    if (pl.k === 'far') { S.gifts = [...S.gifts, { c: S.q.n, n: sp.id, lv: S.q.lv }]; return { isNew: false, shiny: false }; }
    if (pl.k === 'pal') { emit(host, 'pc', { id: pl.id, n: sp.id }); return { isNew: !(pl.pal.dex[sp.id]?.caught > 1), shiny: false }; }
    return catchIt(pl.prof, sp.id, sp, { lv: S.q.lv });
  }

  function onAns(d, side) {
    if (S.ph !== 'card' || (d.c != null && d.c !== S.q.n) || S.a[side]) return null;
    const pl = players[side], ms = Math.min(600000, Math.max(0, +d.ms || 0)), ok = parseInt(d.v, 10) === cardFor(S.q.f).answer;
    const turn = side === S.cur;
    if (!turn && !S.duo) return null;
    if (turn) pl.answered++;
    record(pl, ok, ms, d);
    if (turn && pl.k !== 'far') onAnswer(pl.sc, S.q.f, ok);
    save();
    S.a = S.a.map((x, i) => (i === side ? { ok, ms: Math.round(ms) } : x));
    if (!turn) {
      if (ok) pl.backs++;
      if (S.q.dbl) return S.a[S.cur] ? right() : 'wait';
      if (!ok) return null; // costs nothing, and nobody is told
      S.power = Math.min(FULL, S.power + BACKUP_POWER);
      S.bk = { n: S.q.n, by: side };
      return 'meter';
    }
    if (!ok) return miss();
    return S.q.dbl && !S.a[1 - side] ? 'wait' : right();
  }
  function right() {
    const pl = me(), q = S.q, sp = byId(q.sp), ms = S.a[S.cur].ms;
    pl.right++; pl.run++; pl.best = Math.max(pl.best, pl.run);
    if (q.stretch) pl.stretch++;
    // A friend on a roll gets a harder table for the rest of the game.
    if (pl.k === 'pal' && pl.run > 0 && pl.run % 3 === 0 && pl.extra < 6) pl.extra++;
    S.streak++; S.best = Math.max(S.best, S.streak);
    const team = q.team && (!q.dbl || !!S.a[1 - S.cur]?.ok);
    if (!q.team) S.power = Math.min(FULL, S.power + 1);
    const fast = ms <= (pl.prof.settings.fastMs || 5000);
    S.ph = 'result';
    if (q.pack) {
      // Fair Share: the right answer deals the berries out, and the pack always joins.
      const res = giveCatch(pl, sp);
      pl.catches.push(sp.id);
      S.catches.push({ id: sp.id, by: pl.side, team: false, isNew: !!res?.isNew, shiny: !!res?.shiny });
      const gained = catchPoints({ caught: true, rarity: sp.rarity, fast, streak: S.streak, team: false });
      S.pts += gained;
      S.r = { ok: true, pack: true, caught: true, fast, gained, isNew: !!res?.isNew, shiny: !!res?.shiny };
      save();
      return 'right';
    }
    const ball = team ? 'mega' : ballForStreak(host, S.streak);
    const pw = powerFor(ms);
    const roll = rollCatch(sp, ball, team ? Math.max(pw, 0.8) : pw);
    let res = null;
    if (roll.caught) {
      res = giveCatch(pl, sp);
      pl.catches.push(sp.id);
      S.catches.push({ id: sp.id, by: pl.side, team, isNew: !!res?.isNew, shiny: !!res?.shiny });
      if (sp.rarity === 'rare') pl.rares.push(sp.id);
      if (team && other().prof !== pl.prof) giveCatch(other(), sp); // a Team Throw catch goes to both trainers
    } else {
      if (isHere(pl)) escaped(pl.prof, sp.id);
      if (!q.team && Math.random() < 0.5) linger = { species: sp, lv: q.lv, cur: S.cur };
    }
    if (team) { S.throws++; S.power = 0; } else if (q.team) S.power = Math.max(0, FULL - 2); // half a double hit: the bar is nearly full again
    const gained = catchPoints({ caught: roll.caught, rarity: sp.rarity, fast, streak: S.streak, team });
    S.pts += gained;
    S.r = { ok: true, caught: roll.caught, shakes: roll.shakes, ball, pw, fast, gained, team, isNew: !!res?.isNew, shiny: !!res?.shiny };
    save();
    return 'right';
  }
  function miss() {
    const pl = me();
    pl.run = 0;
    S.streak = 0;
    pl.misses.push(S.q.f);
    if (isHere(pl)) escaped(pl.prof, S.q.sp);
    S.r = { ok: false };
    S.ph = 'learn';
    return 'miss';
  }
  function next() {
    me().sc.n++;
    S.card++;
    return deal();
  }

  // ---------- turns ----------
  function endTurn() {
    if (S.turn === L.turns - 1 && S.cur === 1) return finish();
    S.to = 1 - S.cur;
    S.last = (S.cur === 1 ? S.turn + 1 : S.turn) === L.turns - 1 && S.to === 1;
    S.ph = 'hand';
    return 'hand';
  }
  function go() {
    if (S.cur === 1) S.turn++;
    S.cur = S.to; S.card = 0;
    linger = null;
    return deal();
  }

  // ---------- the end ----------
  function finish() {
    S.ph = 'over';
    const ms = Date.now() - startedAt;
    session(host, ms, S.best);
    if (B.k === 'pro') session(B.prof, ms, S.best);
    const { goals, stars } = catchStars(len, { catches: S.catches.length, stretchBy: { [A.id]: A.stretch, [B.id]: B.stretch }, throws: S.throws }, [A.id, B.id]);
    const rec = { r: S.id, g: 'catch', len, pts: S.pts, st: stars, c: S.catches.length, end: 1 };
    S.fin = {
      goals, stars, rec, ms,
      pl: players.map((pl) => ({ right: pl.right, answered: pl.answered, best: pl.best, caught: pl.catches.length, first: pl.firsts[0] || null, rare: pl.rares[0] || null, backs: pl.backs })),
    };
    E.mine = { crate: finishFor(host, B, rec), was: before?.pts || 0, record: !before || S.pts > (before.pts || 0), xp: A.xp + (B.k === 'solo' ? B.xp : 0), lvWas: buddyBefore.level };
    save();
    return 'over';
  }
  // Stopped before the end: the time still counts.
  function stop() {
    const ms = Date.now() - startedAt;
    if (A.answered + B.answered + A.backs + B.backs) { session(host, ms, S.best); if (B.k === 'pro') session(B.prof, ms, S.best); }
    save();
  }
  // The friend's device is gone for good. The host's trainer plays both turns now, and
  // every answer from here is theirs.
  function solo() {
    if (!S.duo) return null;
    S.duo = false;
    B.k = 'solo'; B.prof = host; B.sc = { recent: [], requeue: [], n: B.sc.n };
    if (S.q) S.q = { ...S.q, dbl: false };
    if (S.ph === 'card' && S.a[S.cur]) return right();
    return 'solo';
  }

  const E = {
    S, players, mine: null, stop,
    act(kind, d = {}, side = S.cur) {
      switch (kind) {
        case 'start': return S.ph === 'intro' ? deal() : null;
        case 'answer': return onAns(d, side);
        case 'typed': if (S.ph !== 'learn') return null; S.ph = 'typed'; return 'typed';
        case 'next': return S.ph === 'result' || S.ph === 'typed' ? next() : null;
        case 'go': return S.ph === 'hand' ? go() : null;
        case 'force': return S.ph === 'card' && S.q.dbl && S.a[S.cur]?.ok ? right() : null;
        case 'solo': return solo();
        default: return null;
      }
    },
  };
  return E;
}
