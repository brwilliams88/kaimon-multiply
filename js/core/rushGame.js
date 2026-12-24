// Gym Rush's rules as it runs: the gyms, the hits, Support turns, tags and checkpoints. No
// screen and no timers here. The screen (ui/coopRush.js) draws from S, sends every tap to
// act(), and plays the step it gets back. The same rules run one-device and two-device
// games (see catchGame.js); with two devices they run on the host's device only.
//
// act(kind, d, side) -> the step to show, or null when nothing happened:
//   ready  -> card | rdy    the arrival scene is over (two devices: both have to be ready)
//   answer -> right | miss | wait | meter    d: { v, ms }
//   typed  -> typed         a missed answer was typed again
//   next   -> card | hand | check | won | lost
//   go     -> card          the tagged player is ready
//   gym    -> gym           on to the next gym from a checkpoint
//   force, solo             as in Catch Party
import { save } from './store.js';
import { pickNext, onAnswer, cardFor, factsForTables } from './facts.js';
import { answer, session, emit, ball as giveBall, item as giveItem } from './actions.js';
import { attack, powerFor } from './battle.js';
import {
  poolFor, packTeam, teamOf, avgLevel, rushFoe, hitBack, allOut, snackBreak, supportRight,
  rushOrder, rushGame as gameName, isPapaGym, RUSH_LENGTHS, TURN_CARDS, TAG_STRIKE, saveRun, clearRun, unpackRun, recordGame, crateDue,
} from './coop.js';
import { factOf } from './catchGame.js';

// Two devices: right backup answers charge the next Tag Strike, a little each.
export const CHARGE = { max: 5, each: 0.1 };
export const strikePower = (charge) => TAG_STRIKE + CHARGE.each * Math.min(CHARGE.max, charge || 0);

// Extra time or a crate after a stretch of Gym Rush, the same on every device that plays it.
// won: a gym was beaten or a run ended in this sitting, so a crate can be due.
export function rushSession(prof, ms, best, answered, won) {
  if (answered) session(prof, ms, best);
  if (won && crateDue(prof)) { if (Math.random() < 0.5) giveBall(prof, 'super', 1); else giveItem(prof, 'snack', 1); }
}

export function rushGame({ host, A, B, len, land, saved = null, team2 = null, duo = false }) {
  const ORDER = rushOrder(land);
  const players = [A, B];
  for (const pl of players) Object.assign(pl, { sc: { recent: [], requeue: [], n: 0 }, right: 0, answered: 0, best: 0, run: 0, xp: 0, backs: 0 });
  const startedAt = Date.now();
  let run;
  if (saved) {
    run = unpackRun(saved);
    run.sit = 0;
    if (!RUSH_LENGTHS[run.len]) run.len = len;
  } else {
    const ta = teamOf(host);
    const lv = avgLevel(ta);
    const tb = team2 || (B.k === 'pro' ? teamOf(B.prof) : packTeam(B.pal?.pk || 'splash', lv));
    run = { id: 'r' + Date.now().toString(36), ...(land === 'div' ? { land } : {}), with: { k: B.k, id: B.id, n: B.n, look: B.look || null }, len, lv: avgLevel([...ta, ...tb]), step: 0, sit: 0, cur: 0, teams: [ta, tb], act: [0, 0], sup: [0, 0], pts: 0, best: 0 };
    saveRun(host, run);
    save();
  }
  const S = { g: 'rush', id: run.id, play: 'p' + Date.now().toString(36), land, duo, ph: 'intro', run, foe: [], fi: 0, gym: null, who: '', streak: 0, cards: 0, strike: false, charge: 0, q: null, r: null, a: [null, null], bk: null, rdy: [false, false], to: 0, sup: false, beat: null, fin: null };
  let n = 0;

  const cur = () => players[run.cur];
  const team = (i = run.cur) => run.teams[i];
  const mon = (i = run.cur) => team(i)[run.act[i]];
  const support = () => allOut(team());

  function gym() {
    // A fresh card picker for each gym, so a missed card from the last gym never
    // comes back here (each gym only asks its own times table).
    for (const pl of players) pl.sc = { recent: [], requeue: [], n: 0 };
    const opp = rushFoe(host, run.step, run.lv, land);
    Object.assign(S, { ph: 'intro', foe: opp.team.map((m) => ({ ...m })), fi: 0, gym: opp.g, who: opp.name, streak: 0, cards: 0, strike: false, q: null, r: null, a: [null, null], bk: null, rdy: [false, false], beat: null });
    return 'gym';
  }
  function deal() {
    const pl = cur();
    const pool = isPapaGym(S.gym) ? poolFor(pl, 0, land) : factsForTables([S.gym]);
    const nx = pl.k === 'far' ? factOf(land, pl.nx?.f) : null;
    pl.nx = null;
    let id = nx && (isPapaGym(S.gym) || pool.includes(nx)) ? nx : null;
    if (!id) {
      for (let i = pl.sc.requeue.length - 1; i >= 0; i--) if (!pool.includes(pl.sc.requeue[i].id)) pl.sc.requeue.splice(i, 1);
      id = pickNext(pl.prof, pool, pl.sc.recent, pl.sc.requeue, pl.sc.n);
      pl.sc.recent.push(id); if (pl.sc.recent.length > 3) pl.sc.recent.shift();
    }
    S.q = { n: ++n, f: id, dbl: S.duo && S.strike && !support() };
    S.a = [null, null]; S.r = null; S.bk = null;
    S.ph = 'card';
    return 'card';
  }

  function record(pl, ok, ms) {
    if (pl.k === 'far') return; // saved on their own device
    if (pl.k === 'pal') { emit(host, 'pa', { id: pl.id, f: S.q.f, ok: ok ? 1 : 0, ms: Math.round(ms) }); return; }
    const keys = team(pl.k === 'solo' ? 0 : players.indexOf(pl)).map((m) => m.key).filter(Boolean);
    const xp0 = pl.prof.xp || 0;
    answer(pl.prof, S.q.f, ok, ms, 'rush', keys.slice(1));
    pl.xp += (pl.prof.xp || 0) - xp0;
  }
  function onAns(d, side) {
    if (S.ph !== 'card' || (d.c != null && d.c !== S.q.n) || S.a[side]) return null;
    const turn = side === run.cur;
    if (!turn && !S.duo) return null;
    const pl = players[side], ms = Math.min(600000, Math.max(0, +d.ms || 0)), ok = parseInt(d.v, 10) === cardFor(S.q.f).answer;
    if (turn) pl.answered++;
    record(pl, ok, ms);
    if (turn && pl.k !== 'far') onAnswer(pl.sc, S.q.f, ok);
    save();
    S.a = S.a.map((x, i) => (i === side ? { ok, ms: Math.round(ms), pw: powerFor(ms) } : x));
    if (!turn) {
      if (ok) pl.backs++;
      if (S.q.dbl) return S.a[run.cur] ? right() : 'wait';
      if (!ok) return null; // costs nothing, and nobody is told
      S.charge = Math.min(CHARGE.max, S.charge + 1);
      S.bk = { n: S.q.n, by: side };
      return 'meter';
    }
    if (!ok) return miss();
    return S.q.dbl && !S.a[1 - side] ? 'wait' : right();
  }
  function right() {
    const pl = cur(), pw = S.a[run.cur].pw;
    pl.right++; pl.run++; pl.best = Math.max(pl.best, pl.run);
    S.streak++; run.best = Math.max(run.best || 0, S.streak);
    S.ph = 'result';
    if (support()) {
      const r = supportRight(team(), mon(1 - run.cur), run.sup[run.cur]);
      run.sup[run.cur] = r.count;
      const back = r.revived ? team().indexOf(r.revived) : -1;
      if (r.revived) run.act[run.cur] = back;
      S.r = { ok: true, support: true, back };
      return 'right';
    }
    const f = S.foe[S.fi], hit = attack(mon(), pw, S.streak, f);
    // Tag Strike: the first right answer after a tag hits extra hard. With two devices it
    // is a double hit: it lands when both were right.
    const strike = S.strike && (!S.q.dbl || !!S.a[1 - run.cur]?.ok);
    if (S.strike) S.strike = false;
    if (strike) { hit.dmg = Math.round(hit.dmg * strikePower(S.charge)); hit.crit = true; S.charge = 0; }
    f.hp -= hit.dmg;
    run.pts = (run.pts || 0) + hit.dmg;
    const out = f.hp <= 0, won = out && S.fi + 1 >= S.foe.length;
    S.r = { ok: true, pw, strike, dmg: hit.dmg, crit: hit.crit, special: hit.special, eff: hit.eff || null, fi: S.fi, out, won };
    if (out && !won) S.fi++;
    return 'right';
  }
  // A wrong answer: the gym's Kaimon hits back (not on a Support turn).
  function miss() {
    cur().run = 0;
    S.streak = 0;
    S.ph = 'learn';
    S.r = { ok: false, pw: S.a[run.cur].pw, support: support() };
    if (!S.r.support) {
      const m = mon(), hurt = hitBack(run.step);
      Object.assign(S.r, { hurt, act: run.act[run.cur] });
      m.hp -= hurt;
      if (m.hp <= 0) {
        S.r.out = true;
        const up = team().findIndex((x) => x.hp > 0);
        if (up >= 0) run.act[run.cur] = up;
      }
    }
    return 'miss';
  }
  function next() {
    if (S.r?.won) return gymWon();
    cur().sc.n++;
    S.cards++;
    // Everyone is out: the run ends here.
    if (allOut(run.teams[0]) && allOut(run.teams[1])) return lost();
    if (S.cards >= TURN_CARDS) { S.to = 1 - run.cur; S.sup = allOut(team(S.to)); S.ph = 'hand'; return 'hand'; }
    return deal();
  }
  function go() {
    S.strike = !S.sup;
    run.cur = S.to;
    S.cards = 0;
    return deal();
  }

  // ---------- a gym beaten, checkpoints, the end ----------
  const note = (won) => { S.fin = { rec: { r: run.id, g: gameName(land), gy: run.step, pts: run.pts || 0, end: 1, ...(won ? { won: 1 } : {}) }, pl: players.map((pl) => ({ right: pl.right, answered: pl.answered, backs: pl.backs })), best: run.best || 0 }; };
  function gymWon() {
    S.beat = S.gym;
    run.step++;
    run.sit = (run.sit || 0) + 1;
    snackBreak(run.teams[0]); snackBreak(run.teams[1]);
    for (const i of [0, 1]) { const ix = run.teams[i].findIndex((m) => m.hp > 0); run.act[i] = ix >= 0 ? ix : 0; }
    // The other player starts the next gym.
    run.cur = 1 - run.cur;
    const won = isPapaGym(S.gym);
    note(won);
    recordGame(host, B, S.fin.rec);
    if (won) { clearRun(host, run.id, land); save(); stop(); S.ph = 'won'; return 'won'; }
    saveRun(host, run);
    save();
    S.ph = 'check';
    return 'check';
  }
  function lost() {
    note(false);
    recordGame(host, B, S.fin.rec);
    clearRun(host, run.id, land);
    stop();
    S.ph = 'lost';
    return 'lost';
  }
  // The end of a sitting: the time played, and maybe a crate.
  function stop() {
    const ms = Date.now() - startedAt, any = A.answered + B.answered + A.backs + B.backs;
    if (any) { session(host, ms, run.best || 0); if (B.k === 'pro') session(B.prof, ms, run.best || 0); }
    rushSession(host, ms, run.best || 0, 0, !!any && !!S.fin);
    save();
  }
  function solo() {
    if (!S.duo) return null;
    S.duo = false;
    B.k = 'solo'; B.prof = host; B.sc = { recent: [], requeue: [], n: B.sc.n };
    if (S.q) S.q = { ...S.q, dbl: false };
    if (S.ph === 'card' && S.a[run.cur]) return right();
    return 'solo';
  }

  const E = {
    S, players, mine: null, stop,
    act(kind, d = {}, side = run.cur) {
      switch (kind) {
        case 'ready':
          if (S.ph !== 'intro') return null;
          if (S.duo) { S.rdy = S.rdy.map((x, i) => x || i === side); if (!S.rdy.every(Boolean)) return 'rdy'; }
          return deal();
        case 'answer': return onAns(d, side);
        case 'typed': if (S.ph !== 'learn') return null; S.ph = 'typed'; return 'typed';
        case 'next': return S.ph === 'result' || S.ph === 'typed' ? next() : null;
        case 'go': return S.ph === 'hand' ? go() : null;
        case 'gym': return S.ph === 'check' ? gym() : null;
        case 'force': return S.ph === 'card' && S.q.dbl && S.a[run.cur]?.ok ? right() : null;
        case 'solo': return solo();
        default: return null;
      }
    },
  };
  gym();
  return E;
}
