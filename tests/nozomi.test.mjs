// Nozomi's Swim Lessons (js/core/nozomi.js): when she shows up, one lesson a day, progress
// that is the same on every device, prizes given once, and a battle twist nobody else gets.
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.fetch = async () => { throw new Error('no network in tests'); };
globalThis.addEventListener ??= () => {};
globalThis.innerWidth ??= 390; globalThis.innerHeight ??= 844;
globalThis.window ??= globalThis;
globalThis.document ??= { addEventListener() {}, querySelector: () => null, documentElement: { classList: { contains: () => false } } };
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const N = await import('../js/core/nozomi.js');
const F = await import('../js/core/facts.js');
const A = await import('../js/core/actions.js');
const B = await import('../js/core/battle.js');
const M = await import('../js/core/megas.js');
const W = await import('../js/core/wardrobe.js');
const { UNLOCKS } = await import('../js/data/wardrobe.js');
const { newProfile } = await import('../js/core/store.js');
const { applySnapshot } = await import('../js/core/sync.js');
const { applySystems, systemsSnap } = await import('../js/core/items.js');
const { OLD_KINDS } = await import('../js/core/catchup.js');
const { nextUp, suggestions } = await import('../js/core/nextup.js');
const { nozomiMarker } = await import('../js/ui/nozomi.js');
const WM = await import('../js/ui/map.js');
const { trophyCaseHTML } = await import('../js/ui/trophy.js');
const { charLook, paintKey } = await import('../js/ui/avatars.js');
const { trainerSrc, sceneSrc, sceneKey } = await import('../js/core/assets.js');

const copy = (x) => JSON.parse(JSON.stringify(x));
const at = (d, h = 12, m = 0) => new Date(2026, 11, d, h, m).getTime(); // December, this device's time
const RealDate = Date;
function clock(t, fn) {
  globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [t])); } static now() { return t; } };
  try { return fn(); } finally { globalThis.Date = RealDate; }
}
function trainer(badges = 2) {
  const p = newProfile('Ada', 0, 'p-nz');
  p.starter = 'kaimo'; p.createdAt = 1;
  for (let i = 1; i <= badges; i++) p.battles.champs['d' + i] = 1;
  p.tips = { 'nz-hello': 1 };
  return p;
}
const swimTo = (p, n) => { for (let i = 1; i <= n; i++) clock(at(i), () => N.passLesson(p, i)); };
const shape = (p, now) => { const { state, n, passed, days, lap } = N.nozomiQuest(p, now); return { state, n, passed, days, lap }; };

test('she sails over at 2 Dividia badges, and stays once she has been met', () => {
  const p = trainer(1); p.tips = {};
  assert.equal(N.nozomiQuest(p).state, 'hidden');
  assert.equal(N.nozomiQuest(p).todo, false);
  assert.equal(nozomiMarker(p), null);
  p.battles.champs[7] = 1; assert.equal(N.nozomiQuest(p).show, false, 'Multara badges are not Dividia badges');
  p.battles.champs.d9 = 1; assert.equal(N.nozomiQuest(p).state, 'new', 'any two will do');
  assert.deepEqual([nozomiMarker(p).region, nozomiMarker(p).label, nozomiMarker(p).quiet], ['d2', 'Nozomi needs a coach!', false]);
  A.tipDone(p, 'nz-hello'); assert.equal(N.nozomiQuest(p).state, 'lesson');
  p.battles.champs = {}; // a grown-up's surprise took the badges back
  assert.equal(N.nozomiQuest(p).state, 'lesson');
  assert.equal(N.nozomiQuest(null).state, 'hidden');
});

test('on the map she is one quest marker at Halfmoon Harbor, with words for every state', () => {
  const p = trainer(), mark = (now) => { const m = nozomiMarker(p, now); return m && [m.region, m.label, m.quiet]; };
  p.tips = {};
  assert.deepEqual(mark(at(1)), ['d2', 'Nozomi needs a coach!', false]);
  assert.match(nozomiMarker(p, at(1)).face, /assets\/trainers\/nozomi-swim\/face\.webp/); // her swim face
  p.tips = { 'nz-hello': 1 };
  assert.deepEqual(mark(at(1)), ['d2', 'Swim lesson 1 is ready', false]);
  clock(at(1), () => N.passLesson(p, 1));
  assert.deepEqual(mark(at(1, 13)), ['d2', 'Nozomi is resting', true]); // she can be visited, and there is no "!"
  assert.deepEqual(mark(at(2)), ['d2', 'Swim lesson 2 is ready', false]);
  clock(at(2), () => N.passLesson(p, 2)); clock(at(3), () => N.passLesson(p, 3));
  assert.deepEqual(mark(at(3)), ['d2', 'Tag team with Nozomi!', false]);
  clock(at(3), () => N.winFinale(p));
  assert.deepEqual(mark(at(3)), ['d2', 'One more lap with Nozomi?', false]);
  clock(at(3), () => N.finishLap(p));
  assert.deepEqual(mark(at(3, 13)), ['d2', 'Say hi to Nozomi', true]);
  assert.deepEqual(mark(at(4)), ['d2', 'One more lap with Nozomi?', false]);
  assert.equal(nozomiMarker(null), null);
  assert.equal(nozomiMarker(trainer(1) && Object.assign(trainer(1), { tips: {} })), null); // one Dividia badge: not here yet
  // The map draws it through its quest hook: a bubble on the harbor and a row on the harbor's sheet.
  const todo = { ...nozomiMarker(p, at(4)), onTap() {} }, quiet = { ...nozomiMarker(p, at(3, 13)), onTap() {} };
  for (const L of Object.values(WM.LAYOUTS)) {
    const html = WM.mapHTML({ ...p, land: 'div' }, L, { markers: [todo] });
    assert.match(html, /<button class="wm-quest" data-quest="d2"[^>]*aria-label="One more lap with Nozomi\?"><span class="wm-quest-face"><img[^>]*nozomi-swim2\/face\.webp[^>]*><\/span><img[^>]*icons\/quest\.webp/);
    const calm = WM.mapHTML({ ...p, land: 'div' }, L, { markers: [quiet] });
    assert.match(calm, /data-quest="d2"[^>]*aria-label="Say hi to Nozomi"/);
    assert.doesNotMatch(calm, /icons\/quest\.webp/); // nothing to do: her face, no "!"
  }
  assert.match(WM.questRowsHTML('d2', [todo]), /class="wms-quest" data-quest-row="0".*quest\.webp.*<strong>One more lap with Nozomi\?<\/strong>/);
  assert.match(WM.questRowsHTML('d2', [quiet]), /class="wms-quest quiet"/);
  assert.doesNotMatch(WM.questRowsHTML('d2', [quiet]), /quest\.webp/);
  assert.equal(WM.questRowsHTML('d3', [todo]), ''); // only at her own harbor
  // Home's Next up never points at her: she is an extra for a trainer who looks around.
  for (const t of [at(1), at(2), at(3), at(4)]) for (let turn = 0; turn < 4; turn++) {
    const nu = clock(t, () => nextUp({ ...p, land: 'div' }, { turn, now: t }));
    assert.doesNotMatch(JSON.stringify(nu), /nozomi|swim|nz:/i);
  }
  assert.ok(suggestions({ ...p, land: 'div' }).every((s) => !/nozomi|quest/.test(s.kind)));
});

test('one lesson a day, in order, by the trainer’s own midnight; the finale the same day as lesson 3', () => {
  const p = trainer();
  assert.equal(clock(at(1), () => N.passLesson(p, 2)), false, 'no skipping ahead');
  assert.equal(clock(at(1, 23, 58), () => N.passLesson(p, 1)), true);
  assert.deepEqual([N.nozomiQuest(p, at(1, 23, 59)).state, N.nozomiQuest(p, at(1, 23, 59)).n], ['rest', 2]);
  assert.equal(clock(at(1, 23, 59), () => N.passLesson(p, 2)), false);
  assert.equal(N.canSwim(p, 2, at(2, 0, 1)), true, 'two minutes later it is tomorrow');
  assert.equal(clock(at(2, 0, 1), () => N.passLesson(p, 2)), true);
  assert.equal(N.nozomiQuest(p, at(20)).n, 3, 'days off cost nothing');
  assert.equal(N.winFinale(p, at(20)), false, 'no battle before lesson 3');
  assert.equal(clock(at(20), () => N.passLesson(p, 3)), true);
  assert.equal(N.nozomiQuest(p, at(20)).state, 'finale');
  assert.equal(clock(at(20), () => N.passLesson(p, 1)), true, 'already passed');
  assert.equal(Object.keys(p.got).length, 3, 'and nothing more was written');
  assert.equal(clock(at(20), () => N.winFinale(p)), true);
  assert.equal(N.nozomiQuest(p, at(20)).state, 'done');
});

test('devices that swim offline end up the same, in any order, with nothing lost', () => {
  const evs = [], on = (list) => { const p = trainer(); p.family = true; p.outbox = []; for (const [t, fn] of list) clock(t, () => fn(p)); evs.push(...p.outbox); };
  on([[at(1, 9), (p) => N.passLesson(p, 1)], [at(2, 9), (p) => N.passLesson(p, 2)], [at(3, 9), (p) => N.passLesson(p, 3)], [at(3, 10), (p) => { N.winFinale(p); }]]);
  on([[at(1, 18), (p) => N.passLesson(p, 1)]]);
  on([[at(2, 8), (p) => N.passLesson(p, 1)], [at(3, 8), (p) => N.passLesson(p, 2)], [at(4, 8), (p) => N.passLesson(p, 3)], [at(4, 9), (p) => { N.winFinale(p); }], [at(5), (p) => N.finishLap(p)]]);
  assert.equal(evs.length, 10);
  const states = new Set();
  for (let k = 0; k < 200; k++) {
    const p = trainer(), order = evs.map((e, i) => [Math.sin((i + 1) * (k + 1) * 12.9898) * 43758.5453 % 1, e]).sort((a, b) => a[0] - b[0]).map(([, e]) => e);
    for (const e of [...order, order[k % 10]]) A.apply(p, copy(e));
    states.add(JSON.stringify([Object.keys(p.got).sort(), shape(p, at(5)), shape(p, at(6)), p.items]));
  }
  assert.equal(states.size, 1);
  const [keys, now, , items] = JSON.parse([...states][0]);
  assert.deepEqual(now.days, { 1: '2026-12-01', 2: '2026-12-02', 3: '2026-12-03' }, 'each from its first day');
  assert.equal(items.megaCrystal || 0, 0, 'she never touches the Mega Crystals');
  assert.equal(keys.filter((k) => k === 'nz:win').length, 1, 'two devices won, one claim, so one bell'); assert.ok(!keys.includes('nz:mega'));
});

test('a snapshot carries it, and an older version just keeps the claims', () => {
  const p = trainer(); p.family = true; p.outbox = [];
  swimTo(p, 3); clock(at(3), () => N.winFinale(p)); clock(at(4), () => N.finishLap(p));
  assert.ok(p.outbox.every((e) => OLD_KINDS.includes(e.k) && e.k === 'prize' && e.d.g.length === 0));
  assert.deepEqual(p.outbox.map((e) => e.d.r), ['nz:l:1:2026-12-01', 'nz:l:2:2026-12-02', 'nz:l:3:2026-12-03', 'nz:win', 'nz:lap:2026-12-04']);
  const again = trainer(0); applySnapshot(again, copy(systemsSnap(p)));
  assert.deepEqual(shape(again, at(4)), shape(p, at(4)));
  const old = trainer(), before = copy(old);
  for (const e of p.outbox) assert.equal(applySystems(old, copy(e)), true);
  const { got, ...rest } = copy(old); delete before.got;
  assert.deepEqual(rest, before);
  assert.equal(Object.keys(got).length, 5);
});

test('the prizes: the Harbor Bell and the goggles, always, and once ever', () => {
  const p = trainer(), bells = () => (trophyCaseHTML(p).match(/data-keepsake="harbor-bell"/g) || []).length;
  p.items.megaCrystal = M.MEGA_IDS.length; // a bag full of crystals changes nothing
  assert.equal(W.owns(p, 'goggles'), false); assert.equal(bells(), 0);
  assert.ok(!trophyCaseHTML(p).includes('Keepsakes'), 'no empty shelf that gives it away');
  swimTo(p, 3); assert.equal(bells(), 0, 'not before the battle is won');
  N.winFinale(p, at(3)); N.winFinale(p, at(4));
  assert.equal(bells(), 1);
  assert.match(trophyCaseHTML(p), /assets\/ui\/icons\/bell\.webp/);
  assert.equal(p.items.megaCrystal, M.MEGA_IDS.length);
  assert.equal(W.owns(p, 'goggles'), true);
  const it = UNLOCKS.find((u) => u.id === 'goggles');
  assert.deepEqual(W.fresh(p).filter((x) => x.id === 'goggles'), [it]);
  W.markSeen(p, [it]); assert.ok(!W.fresh(p).includes(it), 'celebrated once');
  assert.equal(B.rewardFor(p, 'nozomi'), null, 'no ball on top');
  p.battles.champs = {}; assert.equal(bells(), 1, 'it stays, whatever a surprise takes back');
});

test('the words match her picture: two floaties until lesson 3', () => {
  const src = readFileSync(new URL('../js/ui/nozomi.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src + N.LESSONS.map((l) => l.about).join(' '), /one floatie/i);
});
test('no floaties from lesson 3 on', () => {
  const p = trainer(), art = (d) => N.swimArt(p, at(d));
  assert.equal(art(1), N.SWIM.art);
  clock(at(1), () => N.passLesson(p, 1)); assert.equal(art(2), N.SWIM.art);
  clock(at(2), () => N.passLesson(p, 2)); assert.equal(art(2), N.SWIM.art, 'still today: floaties on');
  assert.equal(art(3), N.SWIM.art2, 'lesson 3 is up');
  clock(at(3), () => N.passLesson(p, 3)); assert.equal(art(3), N.SWIM.art2);
  assert.match(nozomiMarker(p, at(3)).face, /nozomi-swim2\/face/);
  const o = N.tagOpponent(p); assert.match(o.tag.body('won'), /nozomi-swim2\/won/); assert.match(o.tag.face(), /nozomi-swim2\/face/);
  N.winFinale(p, at(3)); assert.equal(art(9), N.SWIM.art2);
  for (const pose of ['base', 'talking', 'won', 'lost', 'face']) assert.ok(existsSync(new URL('../' + trainerSrc(N.SWIM.art2, pose), import.meta.url)), pose);
});

test('losing the tag team: the words fit the score', () => {
  assert.equal(N.loseLine(9, 12), 'So close! Tag in again?');
  assert.match(N.loseLine(6, 12), /^You got 6 right! A few more/); assert.match(N.loseLine(1, 12), /^You got 1 right, and that is a start/);
  assert.doesNotMatch(N.loseLine(0, 15), /close|0/); assert.ok(N.loseLine());
  const o = N.tagOpponent(trainer()), S = { correct: 0, answered: 0 };
  assert.equal(o.deal(S), null, 'the battle picks its own cards'); S.correct = 7; S.answered = 9;
  assert.equal(o.ui.lose, N.loseLine(7, 9));
});

test('the goggles go on every trainer, over the hatless art', () => {
  for (const look of [{ char: 'kai' }, { char: 'p03', color: 'green' }, { char: 'p03', color: 'teal' }, { char: 'm', head: 'buns', outfit: 'zip', hair: 'brown', skin: 1, color: 'blue' }]) {
    const L = { ...look, hat: 'goggles' };
    assert.equal(charLook(L).hat, 'goggles');
    assert.match(paintKey(L, 'stand'), /\|goggles$/);
    assert.doesNotMatch(paintKey(L, 'won') || '', /goggles/, 'battles stay hatless');
  }
  assert.equal(paintKey({ char: 'kai', hat: 'papa' }, 'stand'), null, 'the other hats are as they were');
});

test('a lap once a day, only after the win', () => {
  const p = trainer();
  assert.equal(N.finishLap(p, at(1)), null);
  swimTo(p, 3); assert.equal(N.finishLap(p, at(3)), null);
  N.winFinale(p, at(3));
  assert.ok(clock(at(4), () => N.finishLap(p)));
  assert.equal(N.nozomiQuest(p, at(4, 23)).lap, false);
  assert.equal(clock(at(4, 23), () => N.finishLap(p)), null);
  assert.equal(N.nozomiQuest(p, at(5)).lap, true);
  assert.equal(N.dayLine(at(4, 1)), N.dayLine(at(4, 23)));
  assert.notEqual(N.dayLine(at(4)), N.dayLine(at(5)));
});

test('lessons ask the trainer’s own facts from both lands', () => {
  const p = trainer(), mine = [...F.factsForRegion(6), ...F.factsForRegion('d1')];
  for (const id of mine) p.facts[id] = { a: 3, c: 3, ms: 6000, days: ['2026-11-01', '2026-11-02'], fastDays: [], lastMiss: 0 };
  assert.deepEqual(N.swimPool(p).sort(), [...mine].sort());
  const S = { n: 0, recent: [], requeue: [] }, pool = N.swimPool(p), seen = new Set();
  for (; S.n < 60; S.n++) { const id = N.swimNext(p, pool, S); assert.ok(mine.includes(id)); seen.add(id.includes('/')); S.recent.push(id); if (S.recent.length > 3) S.recent.shift(); F.onAnswer(S, id, S.n % 4 > 0); }
  assert.equal(seen.size, 2);
  const thin = trainer(); assert.equal(N.swimPool(thin).length, 200, 'a thin history still has cards');
  thin.settings.tables = [2]; thin.settings.divTables = ['d2'];
  assert.equal(N.swimPool(thin).length, 20, 'only regions a grown-up has on');
});

test('the tag team twist is only in Nozomi’s battle', () => {
  const p = trainer();
  for (let t = 1; t <= 10; t++) p.battles.champs[t] = 1;
  const o = B.opponent(p, 'nozomi');
  assert.equal(o.tag.every, 3); assert.equal(o.tag.move, 'Splash Strike');
  assert.equal(B.opponent(p, 'champ', 1).team.length, 2);
  assert.equal(o.log.kind, 'grunt');
  assert.ok(o.tag.dmg >= 18 && o.team.every((m) => m.hp === m.max && m.hp > o.tag.dmg), 'one strike never knocks a fresh one out');
  for (const [kind, table] of [['champ', 1], ['champ', 7], ['champ', 'd1'], ['champ', 'd7'], ['rival', 3], ['quiz'], ['grunt'], ['boss'], ['dboss'], ['tower', 1], ['isle']]) assert.equal(B.opponent(p, kind, table).tag, undefined, kind);
  // Each place the battle screen does something for it asks for opp.tag first.
  const src = readFileSync(new URL('../js/ui/battle.js', import.meta.url), 'utf8');
  for (const line of src.split('\n').filter((l) => /tagStrike\(\)|drawTag\(\);/.test(l) && !/function|^ {4}drawTag\(\);$/.test(l))) assert.match(line, /if \(opp\.tag/, line);
  assert.match(src, /const m = opp\.tag && /);
  assert.match(src, /const tagPal = \(pose\) => \(opp\.tag \?/);
});

test('gym battles are set up exactly as before the quest', () => {
  const p = trainer(0); p.mons = { kaimo: { 0: { a: 150 * 24 * 23, e: 0, c: 1 } } };
  const pin = (t) => { const o = B.stretch(p, B.opponent(p, 'champ', t), B.myTeam(p)); return [o.name, o.team.map((m) => [m.species.id, m.lv, m.hp, m.max]), [1, 2, 3, 4, 5, 6].map((s) => B.attack(B.myTeam(p)[0], 1, s, o.team[0]).dmg), B.rewardFor(p, 'champ', t), Object.keys(o).sort()]; };
  const keys = ['kind', 'name', 'rematch', 'table', 'tables', 'team', 'title'];
  assert.deepEqual(pin(7), ['Coach Glacier', [['snoozle', 17, 55, 55], ['rimewolf', 19, 60, 60]], [25, 25, 37, 25, 25, 37], { ball: 'mega', n: 1 }, keys]);
  assert.deepEqual(pin('d7'), ['Iris', [['flurrypup-d', 17, 77, 77], ['prismoose', 19, 84, 84]], [25, 25, 37, 25, 25, 37], { ball: 'mega', n: 1 }, keys]);
});

test('the quest never gets in the way: Next up is the same with it and without it', () => {
  const p = trainer(); p.land = 'div'; p.stats.answers = 200;
  for (const id of F.factsForRegion('d1')) p.facts[id] = { a: 3, c: 3, ms: 6000, days: ['2026-11-01', '2026-11-02'], fastDays: [], lastMiss: 0 };
  const now = at(9), look = () => JSON.stringify([nextUp(p, { turn: 0, now }), suggestions(p, now)]), before = look();
  swimTo(p, 3); assert.equal(look(), before);
  assert.doesNotMatch(before, /nozomi/i);
});

test('every picture she needs is there', () => {
  for (const pose of ['base', 'talking', 'won', 'lost', 'face']) assert.ok(existsSync(new URL('../' + trainerSrc(N.SWIM.art, pose), import.meta.url)), pose);
  assert.equal(sceneKey({ kind: 'nozomi' }), 'swim');
  for (const f of [sceneSrc('swim'), 'assets/items/swim-goggles.webp', 'assets/ui/icons/quest.webp', ...[1, 2, 3].map((n) => `assets/fx/nozomi-swim-${n}.webp`)]) assert.ok(existsSync(new URL('../' + f, import.meta.url)), f);
});
