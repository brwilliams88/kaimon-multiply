// What a Times Two screen plays with. Three kinds, one shape, so the screens don't care:
//   localGame   one device: every tap goes straight to the rules
//   hostGame    two devices, the host's: the rules run here, and every step goes to the friend
//   friendGame  two devices, the friend's: a mirror of the host's game that sends its taps
//
//   G.S          the game to draw (catchGame.js, rushGame.js)
//   G.players    [left, right]: { k, n, look, side, prof }
//   G.mine(i)    may this device play player i's turn?
//   G.act(k, d)  a tap. G.onStep(fn): what to show next.
//   G.saw(ok)    how the last catch went for the trainer on this device ({ isNew, shiny })
//   G.fin        this device's own part of the results
//
// Each device saves only its own trainer's answers, catches and records, through the same
// actions as the rest of the game. The host never saves anything about the friend's
// answers. Everything given out has a key (the game and the step), so a line that drops
// and comes back never gives anything twice.
import { save } from './store.js';
import { byId } from '../data/creatures.js';
import { answer, seen, escaped, caught as catchIt, session } from './actions.js';
import { pickNext, onAnswer, cardFor, factsForTables } from './facts.js';
import { arrivalLevel } from './levels.js';
import { partnerOf } from './game.js';
import { maxHpFor } from './battle.js';
import { FAIR } from './fairshare.js';
import { poolFor, isStretch, coopEncounter, isPapaGym, bestRecord, recordGame, teamOf } from './coop.js';
import { finishFor } from './catchGame.js';
import { rushSession } from './rushGame.js';
import { unpackSpecies } from './duo.js';

export const curOf = (S) => (S.g === 'rush' ? S.run.cur : S.cur);

export function localGame(E) {
  let show = () => {};
  return {
    S: E.S, players: E.players, duo: null, me: 0, prof: E.players[0].prof, stop: E.stop,
    get fin() { return E.mine; },
    mine: () => true, saw: () => E.S.r,
    onStep(fn) { show = fn; },
    act(k, d) { const st = E.act(k, d); if (st) show(st); return st; },
  };
}

// ---------- the host's device ----------
export function hostGame(E, R) {
  let show = () => {}, live = true;
  const S = E.S, B = E.players[1];
  const step = (st) => { if (!st) return null; if (live) R.step(st); show(st); return st; };
  R.game?.end();
  const offInput = R.on('input', (m) => {
    if (!live) return;
    if (m.nx) B.nx = m.nx;
    const cur = curOf(S);
    if (m.i === 'ans') return step(E.act('answer', { c: m.c ?? -1, v: m.v, ms: Math.min(600000, +m.ms || 0), first: m.first ? 1 : 0 }, 1));
    if (m.i === 'typed' || m.i === 'force') return cur === 1 && m.c === S.q?.n ? step(E.act(m.i)) : null;
    if (m.i === 'go') return S.to === 1 ? step(E.act('go')) : null;
    if (m.i === 'ready') return m.c === S.run?.step ? step(E.act('ready', {}, 1)) : null;
    if (m.i === 'gym') return step(E.act('gym'));
    if (m.i === 'again') return R.tell('again');
    return null;
  });
  const G = {
    S, players: E.players, duo: R, me: 0, prof: E.players[0].prof, stop: E.stop,
    get fin() { return E.mine; },
    mine: (i) => !S.duo || i === 0, saw: () => S.r,
    onStep(fn) { show = fn; },
    act(k, d) {
      if (S.duo) {
        const cur = curOf(S);
        if ((k === 'typed' || k === 'force') && cur !== 0) return null;
        if (k === 'go' && S.to !== 0) return null;
      }
      return step(E.act(k, d, k === 'answer' || k === 'ready' ? (S.duo ? 0 : curOf(S)) : undefined));
    },
    end() { live = false; offInput(); },
    // The friend is gone for good: this trainer plays both turns from here, on one device.
    alone() { G.end(); G.duo = null; R.close(); return step(E.act('solo')); },
  };
  R.game = G;
  R.play(S);
  return G;
}

// A friend's Gym Rush team as it came over: real Kaimon, real levels, and HP worked out here.
export function farTeam(list) {
  const all = (Array.isArray(list) ? list : []).slice(0, 3), out = all.map((x) => ({ species: unpackSpecies(x?.s), lv: Math.max(1, Math.min(100, x?.lv | 0)) })).filter((m) => m.species);
  return out.length && out.length === all.length ? out.map((m) => { const max = maxHpFor(m.species, m.lv); return { species: m.species, lv: m.lv, key: null, hp: max, max }; }) : null;
}
export const sendTeam = (prof) => teamOf(prof).map((m) => ({ s: m.species.id + (m.species.megaForm ? '*' : ''), lv: m.lv }));

// ---------- given once ----------
const GOT = 'kaimon.duo.got';
export function claim(game, key) {
  let all = {};
  try { all = JSON.parse(localStorage.getItem(GOT) || '{}') || {}; } catch { /* start over */ }
  const mine = all[game] || [];
  if (mine.includes(key)) return false;
  all[game] = [...mine, key];
  const names = Object.keys(all);
  for (const old of names.slice(0, Math.max(0, names.length - 6))) if (old !== game) delete all[old];
  try { localStorage.setItem(GOT, JSON.stringify(all)); } catch { /* private mode: this visit only */ }
  return true;
}

// ---------- the friend's device ----------
// Which card this trainer should get next. The friend's own device picks it, from their own
// levels, and sends it along with the tap that leads to it, so levels never leave the device.
export function cardPicker(prof) {
  let sc = { recent: [], requeue: [], n: 0 }, gym = null;
  const pick = (S) => {
    const papa = S.g === 'rush' && isPapaGym(S.gym);
    const pool = S.g === 'rush' && !papa ? factsForTables([S.gym]) : poolFor({ k: 'pro', prof }, 0, S.land);
    for (let i = sc.requeue.length - 1; i >= 0; i--) if (!pool.includes(sc.requeue[i].id)) sc.requeue.splice(i, 1);
    const f = pickNext(prof, pool, sc.recent, sc.requeue, sc.n);
    sc.recent.push(f); if (sc.recent.length > 3) sc.recent.shift();
    if (S.g === 'rush') return { f };
    const at = cardFor(f).table, t = isStretch(prof, f);
    const s = coopEncounter(prof, at, { stretch: t }), r = coopEncounter(prof, at, { stretch: t, rare: true });
    return { f, t: t ? 1 : 0, s: s.id, lv: arrivalLevel(prof, s), r: r.id, lr: arrivalLevel(prof, r) };
  };
  return {
    next(S) { if (S.g === 'rush' && S.gym !== gym) { gym = S.gym; sc = { recent: [], requeue: [], n: 0 }; } return pick(S); },
    answered(f, ok) { onAnswer(sc, f, ok); sc.n++; },
  };
}

export function friendGame(R, prof) {
  const H = { k: 'far', id: 'far-host', n: R.host.n, look: R.host.look, prof: null, side: 'l' };
  const M = { k: 'host', id: prof.id, n: prof.name, look: prof.look || null, prof, side: 'r' };
  const cards = cardPicker(prof), startedAt = Date.now();
  let show = () => {}, xp = 0, answered = 0, ended = false, saw = 0, own = { n: -1 }, given = -1;
  const before = R.S.g === 'catch' ? bestRecord(prof, 'catch') : null, lvWas = partnerOf(prof).level;
  const G = {
    get S() { return R.S; },
    players: [H, M], duo: R, me: 1, prof, fin: null,
    mine: (i) => i === 1,
    saw: () => (R.S.q && own.n === R.S.q.n ? own : R.S.r?.caught ? R.S.r : { isNew: false, shiny: false }),
    onStep(fn) { show = fn; },
    act(k, d = {}) {
      const S = R.S, cur = curOf(S), c = S.q?.n;
      if (k === 'answer') {
        if (S.ph !== 'card' || given === c) return null;
        given = c;
        const ok = parseInt(d.v, 10) === cardFor(S.q.f).answer, turn = cur === 1;
        const first = ok && !prof.facts[S.q.f]?.c, xp0 = prof.xp || 0;
        // Saved here, right now, whatever happens to the line.
        if (S.g === 'rush') answer(prof, S.q.f, ok, d.ms, 'rush', teamOf(prof).map((m) => m.key).filter(Boolean).slice(1));
        else answer(prof, S.q.f, ok, d.ms, 'coop', null, { xp: S.q.pack && turn ? FAIR.xp : 0 });
        xp += (prof.xp || 0) - xp0; answered++;
        save();
        if (turn) cards.answered(S.q.f, ok);
        R.input('ans', { c, v: String(d.v), ms: Math.round(d.ms), ...(first ? { first: 1 } : {}), ...(turn && ok ? { nx: cards.next(S) } : {}) });
        return 'sent';
      }
      if (k === 'typed') { if (cur !== 1 || S.ph !== 'learn') return null; R.input('typed', { c, nx: cards.next(S) }); return 'sent'; }
      if (k === 'go') { if (S.ph !== 'hand' || S.to !== 1) return null; R.input('go', { nx: cards.next(S) }); return 'sent'; }
      if (k === 'ready') { if (S.ph !== 'intro') return null; R.input('ready', { c: S.run?.step, nx: cards.next(S) }); return 'sent'; }
      if (k === 'force') { R.input('force', { c }); return 'sent'; }
      if (k === 'again') { R.input('again'); return 'sent'; }
      if (k === 'gym') { R.input('gym'); return 'sent'; }
      return null;
    },
    // Stopped, or the host is gone: the time still counts, once.
    stop() {
      if (ended || !claim(R.S.id, 'time' + startedAt)) return;
      ended = true;
      const S = R.S, ms = Date.now() - startedAt;
      if (S.g === 'rush') rushSession(prof, ms, S.fin?.best || 0, answered); else if (answered) session(prof, ms, S.best);
      save();
    },
  };
  // What a step means for the trainer on this device.
  function take(k) {
    const S = R.S, q = S.q;
    if (S.g === 'catch') {
      for (const g of S.gifts || []) {
        if (!claim(S.id, 'c' + g.c)) continue;
        const sp = byId(g.n);
        if (!sp || sp.rarity === 'mythic') continue;
        const res = catchIt(prof, sp.id, sp, { lv: Math.max(1, Math.min(100, g.lv | 0)) });
        own = { n: g.c, isNew: res.isNew, shiny: res.shiny };
        save();
      }
      if (q && S.cur === 1) {
        if (S.ph === 'card' && saw !== q.n) { saw = q.n; if (!q.still) seen(prof, q.sp); }
        if (((k === 'right' && !S.r?.caught) || (k === 'miss' && !q.pack))) { escaped(prof, q.sp); save(); }
      }
      if (S.ph === 'over' && !G.fin) {
        const mine = claim(S.id, 'over');
        if (mine) { ended = true; session(prof, Date.now() - startedAt, S.best); }
        const crate = mine ? finishFor(prof, H, S.fin.rec) : null;
        G.fin = { crate, was: before?.pts || 0, record: !before || S.pts > (before.pts || 0), xp, lvWas };
        save();
        R.forget();
      }
    } else if (['check', 'won', 'lost'].includes(S.ph) && S.fin) {
      if (claim(S.id, `gym${S.fin.rec.gy}${S.ph === 'check' ? '' : S.ph}`)) { recordGame(prof, H, S.fin.rec); save(); }
      if (S.ph !== 'check') { G.stop(); R.forget(); }
    }
  }
  H.id = R.host.who || 'far0';
  R.game?.end();
  const offStep = R.on('step', (k) => { take(k); show(k); });
  G.end = offStep;
  R.game = G;
  take('full');
  return G;
}
