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
// answers.
//
// The friend's device never takes the host's word for what its trainer earned. It keeps its
// own book of the cards it showed and the answers it saved (ledger), and a catch, a bonus,
// a record or a crate counts only when the book agrees: a real wild Kaimon that was on a
// card this trainer got right, once per card, no more than the rules allow. The book is
// kept on the device, so a closed app never answers or earns the same card twice.
import { save } from './store.js';
import { byId } from '../data/creatures.js';
import { answer, seen, escaped, caught as catchIt, session } from './actions.js';
import { pickNext, onAnswer, cardFor, factsForTables } from './facts.js';
import { arrivalLevel } from './levels.js';
import { partnerOf, canCatch } from './game.js';
import { maxHpFor } from './battle.js';
import { FAIR, canShare } from './fairshare.js';
import { poolFor, isStretch, coopEncounter, isPapaGym, bestRecord, recordGame, teamOf, CATCH_LENGTHS, totalCards, powerFull } from './coop.js';
import { finishFor } from './catchGame.js';
import { rushSession } from './rushGame.js';
import { unpackSpecies, realFact, realWild } from './duoGate.js';

export const curOf = (S) => (S.g === 'rush' ? S.run.cur : S.cur);

export function localGame(E) {
  let show = () => {};
  return {
    S: E.S, players: E.players, duo: null, me: 0, prof: E.players[0].prof, stop: E.stop,
    get fin() { return E.mine; },
    mine: () => true, shown() {}, saw: () => E.S.r,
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
    mine: (i) => !S.duo || i === 0, shown() {}, saw: () => S.r,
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

// ---------- the friend's own book ----------
// For each game (S.play): cards { n: what was on it and what this trainer answered } and got
// [what was given]. Only this device writes it and only this device reads it. The last few
// games are kept, for coming back after the app was closed.
const BOOK = 'kaimon.duo.book', GAMES_KEPT = 3;
export function ledger(play) {
  let all = {};
  try { const x = JSON.parse(localStorage.getItem(BOOK) || '{}'); if (x && typeof x === 'object' && !Array.isArray(x)) all = x; } catch { /* start over */ }
  const old = Object.hasOwn(all, play) ? all[play] : null;
  const L = { cards: old?.cards && typeof old.cards === 'object' ? old.cards : {}, got: Array.isArray(old?.got) ? old.got : [] };
  delete all[play]; all[play] = L; // newest last
  for (const k of Object.keys(all).slice(0, -GAMES_KEPT)) delete all[k];
  const keep = () => { try { localStorage.setItem(BOOK, JSON.stringify(all)); } catch { /* private mode: this visit only */ } };
  const count = (fn) => Object.values(L.cards).filter(fn).length;
  return {
    card: (n) => (Object.hasOwn(L.cards, n) ? L.cards[n] : null),
    put(n, c) { L.cards[n] = c; keep(); },
    claim(key) { if (L.got.includes(key)) return false; L.got.push(key); keep(); return true; }, // true once
    given: (start) => L.got.filter((k) => k.startsWith(start)).length,
    count,
    right: () => count((c) => c.ok), answered: () => count((c) => c.v != null), turns: () => count((c) => c.turn && c.v != null),
  };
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
  const H = { k: 'far', id: R.host.who || 'far0', n: R.host.n, look: R.host.look, prof: null, side: 'l' };
  const M = { k: 'host', id: prof.id, n: prof.name, look: prof.look || null, prof, side: 'r' };
  const cards = cardPicker(prof), book = ledger(R.S.play), startedAt = Date.now();
  let show = () => {}, xp = 0, answered = 0, ended = false, noted = false, own = { n: -1 }, sent = -1;
  const before = R.S.g === 'catch' ? bestRecord(prof, 'catch') : null, lvWas = partnerOf(prof).level;

  // The card on this screen goes into the book, once, as it was shown.
  function shown() {
    const S = R.S, q = S.q;
    if (S.ph !== 'card' || !q || book.card(q.n)) return;
    const turn = curOf(S) === 1;
    book.put(q.n, { f: q.f, turn, ...(S.g === 'catch' ? { sp: q.sp, lv: q.lv, team: q.team, pack: q.pack, still: q.still } : {}) });
    if (S.g === 'catch' && turn && !q.still) seen(prof, q.sp);
  }
  // Fair Share's bonus: a real pack on this trainer's own card, twice a game at most.
  const bonus = (c) => (c.turn && c.pack && canShare(c.f) && book.count((x) => x.bonus) < FAIR.perRound);
  function mineIs(d) {
    const S = R.S, n = S.q?.n, c = S.ph === 'card' ? book.card(n) : null;
    // Only a card this device showed, with a fact that is real here, and only once.
    if (!c || c.v != null || sent === n || !realFact(S.land, c.f) || !/^\d{1,3}$/.test(String(d.v))) return null;
    sent = n;
    const ms = Math.max(0, Math.min(600000, Math.round(+d.ms || 0))), ok = parseInt(d.v, 10) === cardFor(c.f).answer;
    const first = ok && !prof.facts[c.f]?.c, xp0 = prof.xp || 0, extra = ok && bonus(c);
    // In the book first, then saved, right now, whatever happens to the line.
    book.put(n, { ...c, v: String(d.v), ms, ok, ...(first ? { first: 1 } : {}), ...(extra ? { bonus: 1 } : {}) });
    if (S.g === 'rush') answer(prof, c.f, ok, ms, 'rush', teamOf(prof).map((m) => m.key).filter(Boolean).slice(1));
    else answer(prof, c.f, ok, ms, 'coop', null, { xp: extra ? FAIR.xp : 0 });
    xp += (prof.xp || 0) - xp0; answered++;
    save();
    if (c.turn) cards.answered(c.f, ok);
    say(n);
    return 'sent';
  }
  const say = (n) => { const c = book.card(n); R.input('ans', { c: n, v: c.v, ms: c.ms, ...(c.first ? { first: 1 } : {}), ...(c.turn && c.ok ? { nx: cards.next(R.S) } : {}) }); };

  const G = {
    get S() { return R.S; },
    players: [H, M], duo: R, me: 1, prof, fin: null, shown,
    mine: (i) => i === 1,
    saw: () => (R.S.q && own.n === R.S.q.n ? own : R.S.r?.caught ? R.S.r : { isNew: false, shiny: false }),
    onStep(fn) { show = fn; },
    act(k, d = {}) {
      const S = R.S, cur = curOf(S), c = S.q?.n;
      if (k === 'answer') return mineIs(d);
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
      if (ended) return;
      ended = true;
      const S = R.S, ms = Date.now() - startedAt;
      if (S.g === 'rush') rushSession(prof, ms, bestRun(), answered, noted && book.right() > 0); else if (answered) session(prof, ms, bestRun());
      save();
    },
  };
  // The team's best streak can't be longer than the cards this trainer was here for.
  const bestRun = () => Math.min(R.S.g === 'rush' ? R.S.run.best : R.S.best, 2 * book.answered());

  // May this trainer have this Kaimon? The host only says that the ball held. Everything
  // else comes from this device's own book.
  function earned(g) {
    const S = R.S, c = book.card(g.c), sp = byId(g.n);
    if (!c?.ok || c.sp !== g.n || !sp || !realWild(S.land, g.n)) return null; // on the card, and answered right here
    if (!c.turn && !c.team) return null;                                       // the partner's own catch is the partner's
    if (c.turn && !c.team && !canCatch(prof, sp)) return null;                 // shy ones wait for a strong Buddy
    if (c.still) { const was = book.card(g.c - 1); if (!was || was.sp !== c.sp || !was.ok || book.given('c' + (g.c - 1) + ' ')) return null; } // it stayed from the card before
    const L = CATCH_LENGTHS[S.len], throws = Math.ceil((totalCards(S.len) * 1.25) / powerFull(S.len));
    if (c.team ? book.given('ct') >= throws : book.given('co') >= L.cards * L.turns) return null;
    return { sp, lv: c.lv, team: c.team };
  }
  // What a step means for the trainer on this device.
  function take(k) {
    const S = R.S, q = S.q;
    if (S.g === 'catch') {
      for (const g of S.gifts) {
        if (book.given('c' + g.c + ' ')) continue;
        const e = earned(g);
        if (!e || !book.claim('c' + g.c + ' ')) continue;
        book.claim((e.team ? 'ct' : 'co') + g.c);
        const res = catchIt(prof, e.sp.id, e.sp, { lv: e.lv });
        own = { n: g.c, isNew: res.isNew, shiny: res.shiny };
        save();
      }
      // It got away: only from this trainer's own card, once.
      if (q && S.cur === 1 && ((k === 'right' && !S.r.caught) || k === 'miss') && book.card(q.n)?.v != null && book.claim('e' + q.n)) { escaped(prof, book.card(q.n).sp); save(); }
      if (S.ph === 'over' && !G.fin) {
        // The record is for a game this trainer really played, and a crate for one played to the end.
        const mine = book.turns() > 0 && book.claim('over'), L = CATCH_LENGTHS[S.len];
        if (mine) { ended = true; session(prof, Date.now() - startedAt, bestRun()); }
        const crate = mine ? finishFor(prof, H, S.fin.rec, book.right() > 0 && book.turns() >= (L.cards * L.turns) / 2) : null;
        G.fin = { crate, was: before?.pts || 0, record: !before || S.pts > (before.pts || 0), xp, lvWas };
        save();
        R.forget();
      }
    } else if (S.fin) {
      if (book.right() > 0 && book.claim(`g${S.fin.rec.gy}${S.ph}`)) { recordGame(prof, H, S.fin.rec); noted = true; save(); }
      if (S.ph !== 'check') { G.stop(); R.forget(); }
    }
    // A card that was answered before the app closed: say the same answer again.
    if (S.ph === 'card' && q && !S.a[1] && sent !== q.n && book.card(q.n)?.v != null) { sent = q.n; say(q.n); }
  }
  R.game?.end();
  const offStep = R.on('step', (k) => { take(k); show(k); });
  G.end = offStep;
  R.game = G;
  take('full');
  return G;
}
