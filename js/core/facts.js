// Subject pack: multiply and divide facts, fact levels and the practice scheduler.
//
// Fact ids: '6x7' is 6 × 7, '42/6' is 42 ÷ 6. A multiply fact belongs to its first
// number (6x7 is a 6s fact), a divide fact to the number it divides by (42/6 is a
// ÷6s fact). Each has its own record in p.facts, so knowing 6 × 7 never fills in
// 42 ÷ 6. A `table` is a region's save key: 7 in Multara, 'd7' in Dividia (lands.js).
import { today } from './store.js';
import { landById, landOfFact, regionByKey, regionsOf, numberOf } from './lands.js';

export const LEVELS = ['new', 'learning', 'bronze', 'silver', 'gold', 'star'];
export const LEVEL_LABEL = { new: 'Not tried', learning: 'Learning', bronze: 'Bronze', silver: 'Silver', gold: 'Gold', star: 'Star' };
export const RULES = { bronzeDays: 2, silverDays: 5, goldDays: 10, starDays: 20, starCleanDays: 7 };

export const factId = (a, b) => a + 'x' + b;
export const divId = (dividend, divisor) => dividend + '/' + divisor;
// The two numbers on the card, left to right: [6, 7] or [42, 6].
export const parseFact = (id) => id.split(landOfFact(id) === 'div' ? '/' : 'x').map(Number);
export const answerOf = (id) => { const [a, b] = parseFact(id); return landOfFact(id) === 'div' ? a / b : a * b; };

// Everything about a fact. The card reads: left sym right = ?
//   '42/6' -> { id, op: 'div', a: 42, b: 6, answer: 7, left: 42, sym: '÷', right: 6,
//               region: 'd6', table: 'd6', family: [6, 7, 42] }
// family: the region's number, its partner and their product.
export function parseFactId(id) {
  const land = landById(landOfFact(id));
  const [a, b] = parseFact(id);
  const answer = answerOf(id);
  const region = regionByKey(land.id === 'div' ? 'd' + b : a);
  return { id, op: land.op, a, b, answer, left: a, sym: land.sym, right: b, region: region?.key || null, table: region?.table ?? null, family: land.id === 'div' ? [b, answer, a] : [a, b, answer] };
}
// The save key of the region a fact belongs to: 6 or 'd6'.
export const tableOfFact = (id) => parseFactId(id).table;
// "6 × 7" or "42 ÷ 6", and the same with its answer.
export const factText = (id) => { const f = parseFactId(id); return `${f.left} ${f.sym} ${f.right}`; };
export const factTextFull = (id) => `${factText(id)} = ${answerOf(id)}`;
// The multiply facts behind a divide fact: 42/6 -> ['6x7', '7x6'].
export const twinsOf = (id) => { const { b, answer } = parseFactId(id); return landOfFact(id) === 'div' ? [factId(b, answer), factId(answer, b)] : []; };

// A region's ten facts, in order. Takes a region key or a save key.
export function factsForRegion(key) {
  const r = regionByKey(key);
  if (!r) return [];
  return Array.from({ length: 10 }, (_, i) => (r.land === 'div' ? divId(r.n * (i + 1), r.n) : factId(r.n, i + 1)));
}
export const factsForTables = (tables) => tables.flatMap(factsForRegion);
// Every fact in a land, or only those in the regions given.
export const factsForLand = (landId, keys = null) => factsForTables(keys || regionsOf(landId).map((r) => r.key));

// ---------- cards ----------
// A card is one way to ask a fact. Plain: 6 × 7 = ?  Missing number: 6 × ? = 42
// (ask 'b') or ? × 7 = 42 (ask 'a'), which is how multiplying turns into dividing.
// A missing-number card is still an answer to its multiply fact: record it with
// answer(..., { ask: MISS }), and it counts for that fact and makes no divide record.
export const MISS = 'miss';
export function cardFor(id, ask = null) {
  const f = parseFactId(id);
  if (ask === MISS) ask = f.a === f.b || (f.a + f.b) % 2 ? 'b' : 'a';
  if (f.op !== 'mul' || (ask !== 'a' && ask !== 'b')) return { ...f, ask: null, total: f.answer };
  return { ...f, ask, total: f.answer, answer: f[ask] };
}
// Any fact with a number missing, × or ÷ (Glitcher's Unknown, glitcher.js). On a ÷ card the
// number we divide by is the one to find: 42 ÷ ? = 7. Record it with { ask: MISS } too.
// miss: which corner of the fact family it is, as on an x card.
export function missCard(id) {
  const f = parseFactId(id);
  return f.op === 'mul' ? cardFor(id, MISS) : { ...f, ask: 'b', total: f.answer, answer: f.b, miss: 'a' };
}
// A "solve for x" card (the Cave of X, isle.js): a letter stands for one of the two
// numbers, on a × or a ÷ fact. spot 'a' hides the first number, 'b' the second:
//   xCard('6x7', 'a')   x × 7 = 42, x = 6        xCard('42/6', 'a')   x ÷ 6 = 7, x = 42
//   xCard('6x7', 'b')   6 × x = 42, x = 7        xCard('42/6', 'b')   42 ÷ x = 7, x = 6
// It is a missing-number card with a letter in it: record it with answer(..., { ask: MISS }).
// miss: which corner of the fact family x is ('a', 'b' or 'total', see trickArt.js).
export function xCard(id, spot = 'b') {
  const f = parseFactId(id);
  const miss = f.op === 'mul' ? spot : spot === 'a' ? 'total' : 'a';
  return { ...f, ask: spot, x: true, total: f.answer, answer: f[spot], miss };
}
// The card in words, for the voice: "What is 6 times 7?" and "6 times 7 is 42".
const spoken = (c) => `${c.left} ${landById(c.op).verb} ${c.right}`;
const xSaid = (c, x) => `${c.ask === 'a' ? x : c.a} ${landById(c.op).verb} ${c.ask === 'b' ? x : c.b} is ${c.total}`;
export const askWords = (c) => c.x ? `${xSaid(c, 'x')}. What is x?` : c.ask && c.op === 'div' ? `What do you divide ${c.left} by to get ${c.total}?` : c.ask === 'a' ? `What times ${c.right} is ${c.total}?` : c.ask === 'b' ? `${c.left} times what is ${c.total}?` : `What is ${spoken(c)}?`;
export const tellWords = (c) => c.x ? `x is ${c.answer}. ${xSaid(c, c.answer)}` : `${spoken(c)} is ${c.total}`;

export function levelOf(rec) {
  if (!rec || !rec.a) return 'new';
  const fast = rec.fastDays?.length || 0;
  const days = rec.days?.length || 0;
  const daysSinceMiss = rec.lastMiss ? (Date.now() - rec.lastMiss) / 86400000 : Infinity;
  if (fast >= RULES.starDays && daysSinceMiss >= RULES.starCleanDays) return 'star';
  if (fast >= RULES.goldDays) return 'gold';
  if (fast >= RULES.silverDays) return 'silver';
  if (days >= RULES.bronzeDays) return 'bronze';
  return 'learning';
}

export const levelRank = (lvl) => LEVELS.indexOf(lvl);

// A region's medal tier is the lowest level among its 10 facts.
export function tableTier(profile, table) {
  let min = 5;
  for (const id of factsForTables([table])) min = Math.min(min, levelRank(levelOf(profile.facts[id])));
  return min >= 2 ? LEVELS[min] : null;
}

export function tableProgress(profile, table) {
  // 0..1 score for the progress bar: average level across the table
  let sum = 0;
  for (const id of factsForTables([table])) sum += levelRank(levelOf(profile.facts[id]));
  return sum / 50;
}

// Facts at this level or better in one land. Multara unless told otherwise: its
// ranks, frames and colors never count another land.
export function countAtLeast(profile, level, land = 'mul') {
  const r = levelRank(level);
  let n = 0;
  for (const id of factsForLand(land)) if (levelRank(levelOf(profile.facts[id])) >= r) n++;
  return n;
}

// Apply one answer to the fact record. t = when it happened (ms), so answers
// synced from another device count on the right day.
export function applyAnswer(profile, id, correct, ms, t) {
  const rec = profile.facts[id] || (profile.facts[id] = { a: 0, c: 0, ms: 0, days: [], fastDays: [], lastMiss: 0 });
  const d = today(t);
  rec.a++;
  if (correct) {
    rec.c++;
    rec.ms += ms;
    if (!rec.days.includes(d)) rec.days.push(d);
    if (ms <= profile.settings.fastMs && !rec.fastDays.includes(d)) rec.fastDays.push(d);
  } else {
    rec.lastMiss = Math.max(rec.lastMiss || 0, t);
  }
  rec.last = Math.max(rec.last || 0, t);
}

const WEIGHT = { new: 3, learning: 4, bronze: 2.4, silver: 1.5, gold: 0.8, star: 0.35 };
const DAY = 86400000;
const RECENT_MISS_MS = 3 * DAY;

// ---------- Learning order ----------
// Foundations first (a 1, 2, 10 or 5 in the fact), then squares (3 × 3, 4 × 4, ...),
// then derived facts that build on known ones (3s, 4s, 9s, 6s, 8s, then 7s).
// Regions and gyms keep their own order; this only decides which new fact
// comes in first and what Home suggests next.
const FOUNDATION = [1, 2, 10, 5];
const DERIVED = [3, 4, 9, 6, 8, 7];
export const TEACH_ORDER = [...FOUNDATION, ...DERIVED]; // table numbers, easiest first
// A divide fact is ranked by its divisor and answer, so ÷ comes in the same order.
export function learnRank(id) {
  const [a, b] = parseFactId(id).family;
  const f = FOUNDATION.findIndex((x) => x === a || x === b);
  if (f >= 0) return f * 100 + (a === FOUNDATION[f] ? b : a);
  if (a === b) return 1000 + a;
  const d = Math.min(DERIVED.indexOf(a), DERIVED.indexOf(b));
  return 2000 + d * 100 + (DERIVED[d] === a ? b : a);
}

// ---------- Turnaround facts ----------
// 3 × 7 and 7 × 3 are partners, and so are 21 ÷ 3 and 21 ÷ 7. Squares have no
// partner. Medals are never shared.
export function partnerFact(id) {
  const [a, b, total] = parseFactId(id).family;
  return a === b ? null : landOfFact(id) === 'div' ? divId(total, b) : factId(b, a);
}
const isKnownRec = (rec) => levelRank(levelOf(rec)) >= 2;
export function partnerKnown(profile, id) {
  const q = partnerFact(id);
  return !!q && isKnownRec(profile.facts[q]);
}
// Smart start for Dividia: a trainer who has 6 × 7 or 7 × 6 at Gold already knows
// everything 42 ÷ 6 needs, so those divide facts come in first.
export const twinGold = (profile, id) => twinsOf(id).some((t) => levelRank(levelOf(profile.facts[t])) >= levelRank('gold'));
// A new fact with a head start: its partner is known, or its multiply twin is Gold.
const headStart = (profile, id) => partnerKnown(profile, id) || twinGold(profile, id);

// "Turnaround!" line for the hint scroll after a miss, or null.
export function turnaroundHint(profile, id) {
  if (landOfFact(id) !== 'mul' || !partnerKnown(profile, id)) return null; // dividing teaches the family instead
  const [a, b] = parseFact(id);
  return `Turnaround! You know ${b} × ${a} = ${a * b}, so ${a} × ${b} = ${a * b} too.`;
}

// ---------- Suggested tables (Home "Next up") ----------
// A table is solid once 8 of its 10 facts are Bronze or better.
export function tableSolid(profile, table) {
  return factsForTables([table]).filter((id) => isKnownRec(profile.facts[id])).length >= 8;
}
// All 10 tables in the order we suggest learning them, given progress:
// 1. foundation tables (1, 2, 10, 5) that are not solid yet, in that order;
// 2. other tables that are not solid, most head start first (facts already known
//    or with a known turnaround partner), then 3, 4, 9, 6, 8, 7;
// 3. solid tables, weakest first, for review.
// Dividia uses the same order by number, and its head start counts Gold multiply twins.
export function suggestedTables(profile, land = 'mul') {
  const all = regionsOf(land).map((r) => r.table);
  const order = (ns) => ns.map((n) => all[n - 1]);
  const solid = Object.fromEntries(all.map((t) => [t, tableSolid(profile, t)]));
  const ahead = (t) => factsForTables([t]).filter((id) => isKnownRec(profile.facts[id]) || headStart(profile, id)).length;
  const found = order(FOUNDATION).filter((t) => !solid[t]);
  const rest = order(DERIVED).filter((t) => !solid[t])
    .map((t) => ({ t, h: ahead(t), d: DERIVED.indexOf(numberOf(t)) }))
    .sort((x, y) => y.h - x.h || x.d - y.d).map((x) => x.t);
  const review = all.filter((t) => solid[t])
    .map((t) => ({ t, s: tableProgress(profile, t), o: all.indexOf(t) }))
    .sort((x, y) => x.s - y.s || x.o - y.o).map((x) => x.t);
  return [...found, ...rest, ...review];
}

// ---------- Practice scheduler ----------
// Research-based mixing (incremental rehearsal + spacing):
// - Unknown facts (new, learning, or missed in the last 3 days) are kept to about
//   1 in 3 cards (1 in 4 with lots of known facts) once the pool has enough
//   known (Bronze+) facts. With few known facts there is no limit.
// - At most NEW_CAP brand-new facts per round, chosen in learning order. A new
//   fact whose turnaround partner is known is easier: it comes in first, counts
//   as half an unknown card and does not use a new slot.
// - A miss comes back about 3 cards later, then about 6 cards later if it was
//   right, then normal spacing takes over (onAnswer below).
// - Known facts are shuffled (weighted random), never the same fact twice in a row,
//   and facts not seen today or slow ones get a boost.
export const NEW_CAP = 3;
export const REQUEUE_GAPS = [3, 6];
const rounds = new WeakMap(); // per-round state, keyed by the round's requeue array

function roundOf(requeue) {
  let st = rounds.get(requeue);
  if (!st) { st = { picks: new Map(), lastServed: null }; rounds.set(requeue, st); }
  return st;
}

function shareFor(known) {
  if (known < 3) return null; // brand-new trainer: a normal round, no mixing limit
  if (known < 6) return 0.5;
  if (known < 12) return 1 / 3;
  return 0.25;
}

function scoreOf(profile, id, d, now) {
  const rec = profile.facts[id];
  let score = WEIGHT[levelOf(rec)];
  if (rec?.lastMiss && now - rec.lastMiss < RECENT_MISS_MS) score += 2.5;
  if (!rec?.days?.includes(d)) score += 0.8;
  if (rec && rec.c && rec.ms / rec.c > profile.settings.fastMs) score += 1;
  return score;
}

function bestOf(list, score) {
  let best = null, bestScore = -1;
  for (const id of list) {
    const s = score(id) * (0.6 + Math.random() * 0.8);
    if (s > bestScore) { bestScore = s; best = id; }
  }
  return best;
}

// Kind of card for mixing: 'known', 'unknown' (tried), 'new' (never tried) or 'easy' (new, with a head start).
export function cardKind(profile, id, now = Date.now()) {
  const rec = profile.facts[id];
  if (!rec || !rec.a) return headStart(profile, id) ? 'easy' : 'new';
  if (isKnownRec(rec) && !(rec.lastMiss && now - rec.lastMiss < RECENT_MISS_MS)) return 'known';
  return 'unknown';
}
const LOAD = { known: 0, unknown: 1, new: 1, easy: 0.5 };

// Pick the next fact for a session. opts.mix = false turns off the mixing limits
// (plain weighted pick, still with requeue and no back-to-back repeats).
export function pickNext(profile, pool, recent = [], requeue = [], n = 0, opts = {}) {
  if (!pool.length) return null;
  const st = roundOf(requeue);
  const last = recent[recent.length - 1];
  const record = (id, kind, slot) => { st.picks.set(n, { id, load: LOAD[kind] ?? 1, slot }); return id; };
  st.lastServed = null;

  // A missed fact comes back when it is due (never twice in a row if anything else can go).
  const due = requeue.filter((r) => r.at <= n).sort((x, y) => x.at - y.at);
  const go = due.find((r) => r.id !== last) || (pool.every((id) => id === last) ? due[0] : null);
  const serve = (r) => {
    requeue.splice(requeue.indexOf(r), 1);
    st.lastServed = { id: r.id, step: r.step };
    return record(r.id, 'unknown', false);
  };
  if (go) return serve(go);

  const d = today();
  const now = Date.now();
  const waiting = new Set(requeue.map((r) => r.id));
  const tries = [
    pool.filter((id) => !recent.includes(id) && !waiting.has(id)),
    pool.filter((id) => id !== last && !waiting.has(id)),
    pool.filter((id) => id !== last),
    pool,
  ];
  const cands = tries.find((c) => c.length);
  const score = (id) => scoreOf(profile, id, d, now);

  const prev = [...st.picks].filter(([k]) => k < n).map(([, v]) => v);
  const newUsed = prev.filter((v) => v.slot).length;
  const kinds = new Map(cands.map((id) => [id, cardKind(profile, id, now)]));
  const known = cands.filter((id) => kinds.get(id) === 'known');
  const tried = cands.filter((id) => kinds.get(id) === 'unknown');
  // New facts in order: Gold multiply twins (Dividia only), other easy ones, then the rest.
  const turn = (id) => (kinds.get(id) !== 'easy' ? 2 : twinGold(profile, id) ? 0 : 1);
  const fresh = cands.filter((id) => kinds.get(id) === 'new' || kinds.get(id) === 'easy')
    .sort((x, y) => turn(x) - turn(y) || learnRank(x) - learnRank(y));
  const nextEasy = fresh.find((id) => kinds.get(id) === 'easy');
  const nextNew = fresh.find((id) => kinds.get(id) === 'new');
  // New facts get a fair chance against facts already in progress.
  const uScore = (id) => kinds.get(id) === 'easy' ? 5 : kinds.get(id) === 'new' ? 3.5 : score(id);
  const take = (id) => { const k = kinds.get(id) || cardKind(profile, id, now); return record(id, k, k === 'new'); };
  const poolKnown = opts.mix === false ? 0 : pool.filter((id) => cardKind(profile, id, now) === 'known').length;
  const share = opts.mix === false ? null : shareFor(poolKnown);
  // A brand-new trainer (no known facts to mix in) gets one extra new fact so the round has some variety.
  const cap = share === null ? NEW_CAP + 1 : NEW_CAP;
  // Easy (turnaround) facts come in first and do not use a slot; one new fact at a time.
  const freshOk = nextEasy ? [nextEasy] : newUsed < cap && nextNew ? [nextNew] : [];
  let unknown = [...tried, ...freshOk];
  if (!unknown.length && !known.length) {
    // Everything else was just shown or is waiting for its re-ask. Repeat a fact
    // from a little further back (never the last one) before going over the new cap.
    const back = pool.filter((id) => id !== last && !waiting.has(id) && profile.facts[id]?.a);
    if (back.length) return take(bestOf(back, score));
    // Or bring a waiting re-ask in a little early.
    const early = requeue.filter((r) => r.id !== last && pool.includes(r.id)).sort((x, y) => x.at - y.at)[0];
    if (early) return serve(early);
    if (fresh.length) unknown = [fresh[0]];
  }

  if (share === null || !known.length || !unknown.length) {
    const all = [...known, ...unknown];
    return take(bestOf(all, (id) => kinds.get(id) === 'known' ? score(id) : uScore(id)));
  }
  const load = prev.reduce((s, v) => s + v.load, 0);
  const slack = Math.random() * 0.6;
  const wantUnknown = load + 1 <= share * (prev.length + 1) + slack;
  return take(wantUnknown ? bestOf(unknown, uScore) : bestOf(known, score));
}

// Call once per answered card (play, battles, quizzes). It schedules re-asks:
// a miss comes back REQUEUE_GAPS[0] cards later; if that re-ask is right it comes
// back once more REQUEUE_GAPS[1] cards later; after that normal spacing takes over.
// Uses S.requeue and S.n (the index of the card just answered).
export function onAnswer(S, id = S.fact, correct) {
  const requeue = S.requeue;
  const st = roundOf(requeue);
  const served = st.lastServed && st.lastServed.id === id ? st.lastServed : null;
  st.lastServed = null;
  if (!correct) {
    for (let i = requeue.length - 1; i >= 0; i--) if (requeue[i].id === id) requeue.splice(i, 1);
    requeue.push({ id, at: S.n + REQUEUE_GAPS[0], step: 1 });
  } else if (served?.step === 1) requeue.push({ id, at: S.n + REQUEUE_GAPS[1], step: 2 });
}
export const requeueMiss = (S) => onAnswer(S, S.fact, false);

// Tricky facts: missed in the last week and not answered right on a later day
// since. Getting one right on another day fixes it. Newest misses first.
export function trickyFacts(profile, tables, now = Date.now()) {
  const out = [];
  for (const id of factsForTables(tables)) {
    const r = profile.facts[id];
    if (!r?.lastMiss || now - r.lastMiss > 7 * 86400000) continue;
    const missDay = today(r.lastMiss);
    if ((r.days || []).some((d) => d > missDay)) continue;
    out.push([id, r.lastMiss]);
  }
  return out.sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

// A fact where Teacher K's hint could help: 'new' (never answered), or 'missed'
// (missed in the last few days, or often: under 70% right after 3 or more tries).
export function hintWorthy(profile, id, now = Date.now()) {
  const rec = profile.facts?.[id];
  if (!rec || !rec.a) return 'new';
  if (rec.lastMiss && now - rec.lastMiss < RECENT_MISS_MS) return 'missed';
  if (rec.a >= 3 && rec.c / rec.a < 0.7) return 'missed';
  return null;
}

// Skip-count ladder used by Teacher K's hint and the lesson after a miss. For
// 42 ÷ 6: count by 6s up to 42, and the number of jumps is the answer.
export function hintLadder(id) {
  const [a, b] = parseFactId(id).family;
  return Array.from({ length: b }, (_, i) => a * (i + 1));
}

// A short "how to think about it" trick for a fact, using the friendliest factor.
// Shown after a miss, next to the counting ladder.
const TRICK_ORDER = [1, 10, 2, 5, 9, 4, 3, 8, 6, 7];
// The trick factor t and the other factor n, so trickFor and trickSplit always agree.
export function trickFactor(id) {
  const [a, b] = parseFactId(id).family;
  const t = TRICK_ORDER.find((x) => x === a || x === b);
  return { t, n: t === a ? b : a };
}

// The dot picture behind each trick: t rows of n dots, cut into the parts the
// trick talks about. kind: 'row' (1s), 'tens' (10s, no picture), 'split' (rows
// stacked in groups that add up), 'half' (5s: 10 rows, the second half faded),
// 'minus' (9s: 10 rows, the last one taken away). For every fact the signed
// part values add up to the answer.
export function trickSplit(id) {
  const { t, n } = trickFactor(id);
  const part = (rows, op = '+') => ({ rows, cols: n, value: op === 'ghost' ? 0 : rows * n, op, label: `${rows} × ${n} = ${rows * n}` });
  const groups = { 2: [1, 1], 4: [2, 2], 3: [2, 1], 8: [4, 4], 6: [5, 1], 7: [5, 2] };
  let kind, parts;
  if (t === 1) { kind = 'row'; parts = [part(1)]; }
  else if (t === 10) { kind = 'tens'; parts = [part(10)]; }
  else if (t === 5) { kind = 'half'; parts = [part(5), { ...part(5, 'ghost'), label: 'other half' }]; }
  else if (t === 9) { kind = 'minus'; parts = [part(10), { ...part(1, '-'), value: -n, label: `take away ${n}` }]; }
  else { kind = 'split'; parts = groups[t].map((r) => part(r)); }
  return { t, n, kind, parts, total: t * n };
}

// Dividing is multiplying with a number missing: 42 ÷ 6 = ? is 6 × ? = 42.
export const missingLine = (id) => { const [a, , total] = parseFactId(id).family; return `${a} × ? = ${total}`; };

export function trickFor(id) {
  if (landOfFact(id) === 'div') {
    const [a, b, total] = parseFactId(id).family;
    return `Think ${missingLine(id)}. ${a} × ${b} = ${total}, so ${total} ÷ ${a} = ${b}.`;
  }
  const { t, n } = trickFactor(id);
  const ans = t * n;
  switch (t) {
    case 1: return `Anything times 1 stays the same: ${n}.`;
    case 10: return `Times 10: put a 0 on the end. ${n} becomes ${ans}.`;
    case 2: return `Times 2 is a double: ${n} + ${n} = ${ans}.`;
    case 5: return `Times 5 is half of times 10. ${n} × 10 = ${n * 10}, and half is ${ans}.`;
    case 9: return `Times 9: do times 10, then take away one ${n}. ${n * 10} − ${n} = ${ans}.`;
    case 4: return `Times 4: double, then double again. ${n} → ${n * 2} → ${ans}.`;
    case 3: return `Times 3: a double, plus one more ${n}. ${n * 2} + ${n} = ${ans}.`;
    case 8: return `Times 8: double three times. ${n} → ${n * 2} → ${n * 4} → ${ans}.`;
    case 6: return `Times 6: times 5, plus one more ${n}. ${n * 5} + ${n} = ${ans}.`;
    default: return `Times 7: times 5, plus times 2. ${n * 5} + ${n * 2} = ${ans}.`;
  }
}
