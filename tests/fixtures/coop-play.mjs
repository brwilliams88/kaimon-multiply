// Plays whole one-device Times Two games on the stage (stage.mjs) with seeded luck, and
// writes down everything they did: every event with its time, every word spoken, and what
// the cards and result screens showed. coop-golden.json was made by running this on the
// screens as they were BEFORE two-device play:
//   node tests/fixtures/coop-play.mjs > tests/fixtures/coop-golden.json
// Never regenerate it from newer code, unless one-device play is meant to change.
process.env.TZ = 'UTC';
import { createHash } from 'node:crypto';
import { setStage, makeClock, seeded } from './stage.mjs';

const realTimeout = globalThis.setTimeout;
const DAY = 86400000;
const hash = (s) => createHash('sha256').update(s.replace(/\s+/g, ' ').replace(/> | </g, (x) => x.trim())).digest('hex').slice(0, 12);
const { page, clock } = globalThis.kaimonStage || setStage({ clock: makeClock() }); // the test's own stage, if it has one
const C = await import('../../js/core/coop.js');
const S = await import('../../js/core/store.js');
const { factsForTables } = await import('../../js/core/facts.js');
const { renderCoopCatch } = await import('../../js/ui/coopCatch.js');
const { renderCoopRush } = await import('../../js/ui/coopRush.js');

export function trainer(id, name, { reach = 0.5, land = 'mul', seed = 5 } = {}) {
  const r = seeded(seed), p = S.newProfile(name, 0, id);
  Object.assign(p, { starter: 'kaimo', land, family: true, xp: 900, dex: { kaimo: { seen: 1, caught: 1, shiny: 0 }, puddlepup: { seen: 2, caught: 1, shiny: 0 } }, tips: { first: 1 } });
  Object.assign(p.settings, { sound: false, music: false, voice: false });
  for (const t of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 'd1', 'd2', 'd3', 'd4', 'd5']) for (const f of factsForTables([t])) {
    if (r() > reach) continue;
    const n = 1 + Math.floor(r() * 12), days = [];
    for (let i = 0; i < n; i++) days.push(S.today(Date.now() - (n - i) * DAY));
    p.facts[f] = { a: n * 2, c: n * 2, ms: n * 5000, days, fastDays: days, lastMiss: 0, last: Date.now() - DAY };
    p.stats.answers += n * 2; p.stats.correct += n * 2;
  }
  return p;
}

// One game, played by a script: it reads each card, waits a little (now fast, now slow),
// types the answer, misses every `miss`th card, and taps every button that is ready.
export async function play({ game, land = 'mul', len = 'quick', partner = 'pal', seed = 1, miss = 5, gyms = 2, hostReach = 0.5, before = 0 }) {
  await clock.run(60000);
  Math.random = seeded(seed);
  const host = trainer(`h${seed}`, 'Ada', { land, reach: hostReach, seed: seed + 10 }), other = trainer(`o${seed}`, 'Leo', { land, reach: 0.3, seed: seed + 20 });
  S.putProfile(other); S.putProfile(host); S.switchProfile(host.id);
  let who = { k: 'pro', id: other.id, n: 'Leo', look: null };
  if (partner === 'pal') { const x = C.savePal(host, { name: 'Maya', look: C.QUICK_LOOKS[2], pack: 'sky' }); who = { k: 'pal', id: x.id, n: 'Maya', look: x.look }; }
  for (let i = 0; i < before; i++) C.recordGame(host, { k: 'pro', id: other.id, n: 'Leo', look: null, prof: other }, { r: 'old' + i, g: 'catch', pts: 10, end: 1 });
  host.outbox.length = 0; other.outbox.length = 0;
  const t0 = Date.now(), says = [], shows = [];
  let ask = null, over = false, left = null;
  page.log = (kind, el, v) => {
    if (kind === 'text' && el.id === 'sr-say' && v) { says.push(v); if (!/^Not quite|^Right|^Super|^Not very/.test(v) && /\?$/.test(v)) ask = v; }
    if (kind === 'html' && (el.id === 'app' || el.matches('.front, .back, .q, .b-msg'))) shows.push(`${el.id || [...el.cls][0]} ${hash(v)}`);
  };
  const root = page.newApp();
  root.dataset.screen = game === 'catch' ? 'coopCatch' : 'coopRush';
  (game === 'catch' ? renderCoopCatch : renderCoopRush)(root, (name, params) => { left = [name, params?.step || null]; over = true; }, { partner: who, len, fresh: true });
  const press = (k) => root.querySelector(`[data-k="${k}"]`)?.fire('pointerdown');
  let n = 0, wins = 0;
  for (let i = 0; i < 40000 && !over; i++) {
    await clock.run(50);
    const go = root.querySelector('[data-ho-go]');
    if (go) { if (!go.disabled) go.click(); continue; }
    const cut = root.querySelector('.tt-cut');
    if (cut && !cut.cls.has('out')) { if (cut.cls.has('vs-ready')) cut.click(); else if (!cut.cls.has('vsx')) { const b = cut.querySelector('[data-start]'); (b.hidden ? cut.querySelector('[data-cut-skip]') : b).click(); } continue; }
    const hint = root.querySelector('.key.guide');
    if (hint) { press(hint.dataset.k); continue; }
    if (root.querySelector('[data-next]')) { if (++wins >= gyms) root.querySelector('[data-break]').click(); else root.querySelector('[data-next]').click(); continue; }
    if (root.querySelector('[data-again], [data-home]')) { await clock.run(3000); break; }
    if (!ask) continue;
    const m = ask.match(/(\d+) (times|divided by) (\d+)\?$/) || ask.match(/(\d+) (berries), (\d+) Kaimon/);
    if (!m) throw new Error('What is this card? ' + ask);
    ask = null; n++;
    const right = m[2] === 'times' ? m[1] * m[3] : m[1] / m[3];
    await clock.run([300, 1700, 900, 5200, 2600][n % 5]);
    for (const d of String(miss && n % miss === 0 ? right + 1 : right)) press(d);
    press('go');
  }
  page.log = null;
  const evs = (p) => p.outbox.map((e) => [e.k, e.t - t0, JSON.stringify(e.d).replaceAll(who.id, 'PAL')]);
  return { cards: n, left, says, shows, host: evs(host), partner: partner === 'pal' ? null : evs(other), rnd: Math.random() };
}

export const GAMES = {
  'catch, a friend, Multara': { game: 'catch', seed: 1 },
  'catch, a trainer, Multara, normal': { game: 'catch', partner: 'pro', len: 'normal', seed: 2, miss: 7 },
  'catch, a trainer, Dividia': { game: 'catch', partner: 'pro', land: 'div', seed: 3, miss: 0 },
  'catch, a friend, Dividia': { game: 'catch', land: 'div', len: 'normal', seed: 4, miss: 4, before: 2 },
  'rush, a friend, Multara': { game: 'rush', seed: 5, miss: 6 },
  'rush, a trainer, Multara, lots of misses': { game: 'rush', partner: 'pro', seed: 6, miss: 2, gyms: 4 },
  'rush, a trainer, Dividia': { game: 'rush', partner: 'pro', land: 'div', seed: 7, before: 2 },
  'rush, a friend, Multara, all the way': { game: 'rush', seed: 8, miss: 9, gyms: 12, hostReach: 0.9 },
  'catch, a trainer, Dividia, long, missed packs': { game: 'catch', partner: 'pro', land: 'div', len: 'long', seed: 9, miss: 2 },
};
export async function playAll() { const out = {}; for (const [k, o] of Object.entries(GAMES)) out[k] = await play(o); return out; }
if (process.argv[1]?.endsWith('coop-play.mjs')) { console.log(JSON.stringify(await playAll(), null, 0)); void realTimeout; process.exit(0); }
