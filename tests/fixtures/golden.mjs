// What Multara did before 2.0, so tests can prove it still does exactly that.
// golden(F, G, B) plays the multiply game with seeded luck and writes down every
// choice. multiply-golden.json was made by running it on the v1.2.2 code:
//   node tests/fixtures/golden.mjs <folder with the old code> > tests/fixtures/multiply-golden.json
// Never regenerate it from newer code.
process.env.TZ = 'UTC'; // days are local days, so pin the time zone
const DAY = 86400000;
export const NOW = Date.UTC(2026, 10, 20, 20);

export function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Trainers from brand new to nearly done, built only from saved-record shapes.
export function trainers(today) {
  const r = seeded(7);
  const make = (id, tables, reach) => {
    const p = { id, name: id, facts: {}, dex: { mossfawn: { seen: 2, caught: 1, shiny: 0 } }, balls: { super: 0, mega: 0, legend: 0 }, items: {}, mons: {}, evos: {}, play: {}, stats: { answers: 0, correct: 0, sessions: 0, bestStreak: 0 }, mythic: { sightings: 0, lastSeen: 0 }, battles: { champs: {}, boss: 0, wins: 0, played: 0 }, settings: { tables, fastMs: 5000, sessionLength: 15 }, starter: 'kaimo', createdAt: NOW - 40 * DAY };
    for (let a = 1; a <= 10; a++) for (let b = 1; b <= 10; b++) {
      if (r() > reach) continue;
      const n = Math.floor(r() * 24 * reach), days = [], fastDays = [];
      for (let i = 0; i < n; i++) { const d = today(NOW - (n - i) * DAY); days.push(d); if (r() < 0.8) fastDays.push(d); }
      const c = n * 2 + 1, miss = Math.floor(r() * 4);
      p.facts[`${a}x${b}`] = { a: c + miss, c, ms: c * (2000 + r() * 5000), days, fastDays, lastMiss: miss ? NOW - Math.floor(r() * 12 * DAY) : 0, last: NOW - DAY };
      p.stats.answers += c + miss; p.stats.correct += c;
    }
    return p;
  };
  return [make('new', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0), make('some', [1, 2, 5, 10], 0.4), make('mid', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0.75), make('far', [6, 7, 8, 9], 1)];
}

export async function golden(dir) {
  const real = { now: Date.now, random: Math.random };
  const mem = {};
  globalThis.localStorage ||= { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
  const F = await import(dir + '/js/core/facts.js'), G = await import(dir + '/js/core/game.js'), B = await import(dir + '/js/core/battle.js');
  const N = await import(dir + '/js/core/nextup.js'), Q = await import(dir + '/js/core/quests.js'), LR = await import(dir + '/js/core/lightning.js');
  const { today } = await import(dir + '/js/core/store.js');
  const T = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const out = {};
  Date.now = () => NOW;
  try {
    for (const p of trainers(today)) {
      Math.random = seeded(99);
      const o = out[p.id] = {};
      const ids = F.factsForTables(T);
      o.levels = ids.map((id) => F.levelRank(F.levelOf(p.facts[id]))).join('');
      o.kinds = ids.map((id) => F.cardKind(p, id)[0]).join('');
      o.ranks = ids.map((id) => F.learnRank(id)).join();
      o.tiers = T.map((t) => F.tableTier(p, t));
      o.progress = T.map((t) => F.tableProgress(p, t));
      o.count = ['bronze', 'silver', 'gold', 'star'].map((l) => F.countAtLeast(p, l));
      o.suggested = F.suggestedTables(p);
      o.tricky = F.trickyFacts(p, T);
      o.hints = ids.map((id) => [F.hintWorthy(p, id), F.turnaroundHint(p, id), F.trickFor(id), F.hintLadder(id).join('.'), F.answerOf(id)].join('|'));
      o.next = N.suggestions(p).map((s) => [s.kind, s.table ?? null, +s.score.toFixed(3)].join(':'));
      o.up = [0, 1, 2, 3].map((turn) => { const s = N.nextUp(p, { turn }); return `${s.kind}:${s.table ?? ''}`; });
      o.quests = Q.questsFor(p, '2026-11-20').map((q) => [q.key, q.kind, q.goal, q.t ?? '', q.text, JSON.stringify(q.reward)].join('|'));
      o.bolt = LR.boltPool(p).join();
      o.opps = [['champ', 3], ['champ', 8], ['quiz'], ['grunt', null, 2], ['boss']].map(([k, t, g]) => { const x = B.opponent(p, k, t, g); return [x.name, x.title, x.table ?? '', x.team.map((m) => `${m.species.id}.${m.lv}.${m.hp}`).join('+'), x.tables.join('.'), (x.facts || []).join('.')].join('|'); });
      // Three practice rounds with answers, then what is saved.
      o.picks = [];
      for (let round = 0; round < 3; round++) {
        const S = { n: 0, recent: [], requeue: [] }, pool = F.factsForTables(p.settings.tables);
        const line = [];
        for (; S.n < 15; S.n++) {
          const id = F.pickNext(p, pool, S.recent, S.requeue, S.n);
          S.recent.push(id); if (S.recent.length > 3) S.recent.shift();
          S.fact = id;
          const ok = Math.random() < 0.75;
          F.applyAnswer(p, id, ok, 1500 + Math.floor(Math.random() * 6000), NOW);
          F.onAnswer(S, id, ok);
          line.push(id + (ok ? '' : '!'));
        }
        o.picks.push(line.join(' '));
      }
      o.after = Object.entries(p.facts).sort().map(([k, r]) => [k, r.a, r.c, Math.round(r.ms), r.days.length, r.fastDays.length, r.lastMiss].join()).join(' ');
    }
  } finally { Date.now = real.now; Math.random = real.random; }
  return out;
}

if (process.argv[1] === new URL(import.meta.url).pathname) console.log(JSON.stringify(await golden(process.argv[2]), null, 1));
