// The grown-ups' screens, the trainer page and the report email with two lands.
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
const { newProfile } = await import('../js/core/store.js');
const { apply } = await import('../js/core/actions.js');
const { insights, tipText, headLine } = await import('../js/core/insights.js');
const { weeklyReport, reportText, briefWords, isleText, playedWeek, trendWeeks, weekStartOf } = await import('../js/core/report.js');
const { gymBadges, tableMedals } = await import('../js/core/extras.js');
const { factsForLand, trickFor } = await import('../js/core/facts.js');
const T = await import('../js/ui/twoLands.js');
globalThis.addEventListener ??= () => {}; globalThis.window ??= globalThis; globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
globalThis.document ??= { addEventListener() {}, querySelector: () => null, documentElement: { classList: { contains: () => false } } };
const { reportCardHTML } = await import('../js/ui/reportPanel.js');

const gs = vm.createContext({ console });
vm.runInContext(readFileSync(new URL('../tools/apps-script/Code.gs', import.meta.url), 'utf8') + '\n;globalThis.__t = { renderReportEmail_, cleanReport_, reportText_, trickOf_, fact_, tipText_, briefWords_, report_, isleText_ };', gs);
const E = gs.__t;

const NOW = new Date(2026, 11, 23, 12).getTime(), WEEK = '2026-12-20';
let n = 0;
const trainer = (plays) => {
  const p = newProfile('Ada', 0, 'p' + ++n); p.createdAt = NOW - 90 * 86400000;
  let t = NOW - 3600000;
  for (const [f, ok] of plays) apply(p, { id: 'e' + ++n, t: t += 4000, k: 'a', d: { f, ok, ms: 2000 } });
  apply(p, { id: 'e' + ++n, t, k: 'sess', d: { ms: 600000, best: 3 } });
  return p;
};
const many = (f, right, wrong) => [...Array(right).fill([f, 1]), ...Array(wrong).fill([f, 0])];
const divOnly = () => trainer([...many('42/6', 4, 5), ...many('24/6', 12, 0)]);
const both = () => trainer([...many('7x8', 20, 0), ...many('42/6', 4, 5)]);
const mulOnly = () => trainer([...many('7x8', 10, 4), ...many('2x3', 20, 0)]);

test('a trainer who never divided sees exactly what they saw before', () => {
  const p = mulOnly();
  assert.equal(T.metDividia(p), false);
  assert.equal(T.multaraOnly(p), p);
  assert.deepEqual(T.landInsights(p, 'mul', { now: NOW }), insights(p, { now: NOW }));
  const r = weeklyReport(p, WEEK, NOW);
  assert.deepEqual(r.brief.lands.map((x) => x.land), ['mul']);
  assert.doesNotMatch(reportText(r), /÷|[Dd]ivi/);
  assert.deepEqual(T.landBadges(p, 'mul').map(({ tag, land, ...b }) => b), gymBadges(p));
  assert.equal(T.landMedals(p, 'mul'), tableMedals(p));
});

test('Dividia shows up once a trainer has been there, in any of three ways', () => {
  assert.equal(T.metDividia(divOnly()), true);
  const p = mulOnly(); p.battles.champs[7] = 1;
  assert.equal(T.metDividia(p), false);
  assert.equal(T.metDividia({ ...p, land: 'div' }), true);
  p.battles.champs.d7 = 1;
  assert.equal(T.metDividia(p), true);
  assert.equal(T.landBadges(p, 'div').filter((b) => b.won).map((b) => b.tag).join(), '÷7s');
});

test('switches: each land has its own, and the last one stays on', () => {
  const p = mulOnly();
  assert.deepEqual(T.flipTable(p, '7'), { key: 'tables', value: [1, 2, 3, 4, 5, 6, 8, 9, 10] });
  const off = T.flipTable(p, 'd7');
  assert.equal(off.key, 'divTables');
  assert.deepEqual(off.value, ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd8', 'd9', 'd10']);
  p.settings.divTables = off.value;
  assert.equal(T.flipTable(p, 'd7').value.length, 10);
  assert.equal(T.flipTable(p, 'd7').value[6], 'd7');
  p.settings.divTables = ['d3']; p.settings.tables = [4];
  assert.equal(T.flipTable(p, 'd3'), null);
  assert.equal(T.flipTable(p, 4), null);
});

test('insights are about the land they are for', () => {
  const p = divOnly(), mul = T.landInsights(p, 'mul', { now: NOW }), div = T.landInsights(p, 'div', { now: NOW });
  assert.equal(mul.head.k, 'new');
  assert.ok(!mul.tips.some((t) => t.k === 'keep'), 'never "No trouble spots" for a land that was not played');
  assert.equal(div.tips[0].t, 'd6');
  assert.match(tipText(div.tips[0], 'last7').title, /÷6s/);
  const b = both();
  assert.match(headLine(T.landInsights(b, 'mul', { now: NOW }).head, 'last7'), /20 cards/);
  assert.equal(T.weekCards(b, 'mul', NOW), 20);
  assert.equal(T.weekCards(b, 'div', NOW), 9);
});

test('the weekly report names division trouble spots', () => {
  for (const p of [divOnly(), both()]) {
    const r = weeklyReport(p, WEEK, NOW);
    assert.deepEqual(r.brief.tricky, [{ f: '42/6', n: 5 }]);
    assert.match(reportText(r), /To practice together\n  42 ÷ 6 = 7/);
    const text = reportText({ ...r, pic: null }); // the older words, still used by the email for older games
    assert.match(text, /Practice the ÷6s/);
    assert.doesNotMatch(text, /No trouble spots/);
  }
});

const mail = (p) => { const r = weeklyReport(p, WEEK, NOW); return E.cleanReport_(JSON.parse(JSON.stringify(r)), 'Ada', WEEK); };
test('the email script shows division too, and nothing new for times tables only', () => {
  for (const p of [divOnly(), both()]) {
    const d = mail(p);
    for (const out of [E.renderReportEmail_(d, {}).replace(/<\/?span[^>]*>/g, ''), E.reportText_(d)]) {
      assert.match(out, /Practice the ÷6s/);
      assert.match(out, /42 ÷ 6 = 7/);
      assert.doesNotMatch(out, /No trouble spots/);
    }
  }
  const d = mail(mulOnly());
  assert.equal(d.division, null);
  assert.doesNotMatch(E.renderReportEmail_(d, {}), /÷|[Dd]ivision/);
});

test('the email script uses the same words as the game', () => {
  for (const f of factsForLand('div')) assert.equal(E.trickOf_(f), trickFor(f));
  for (const tip of T.landInsights(both(), 'div', { now: NOW }).tips) assert.deepEqual({ ...E.tipText_(tip, 'week') }, tipText(tip, 'week'));
});

test('the email script takes new Kaimon and a bigger Kaidex, and still refuses junk', () => {
  const raw = { cards: 5, right: 5, dex: { caught: 70, total: 107 }, newEntries: [{ id: 'slipocroc', num: 60, art: 'slipocroc', name: 'Slip-o-croc', type: 'leaf' }, { name: '<b>x</b>' }],
    division: { tables: [{ table: 'd6', answers: 5, right: 4 }, { table: '<i>', answers: 9 }], trickiest: [{ f: '42/6' }, { f: '43/6' }, { f: '110/10' }, { f: '<b>' }],
      insights: { tips: [{ k: 'misses', t: 7, n: 3, of: 3 }, { k: 'tricky', t: 'd7', f: '42/6', n: 3 }] } } };
  const d = E.cleanReport_(raw, 'Ada', WEEK);
  assert.deepEqual({ ...d.dex }, { caught: 70, total: 107 });
  assert.equal(d.newEntries.length, 1);
  assert.equal(d.newEntries[0].art, 'slipocroc');
  assert.equal(d.division.cards, 5);
  assert.equal([...d.division.tricky].join(), '42/6');
  assert.equal(d.division.insights, null, 'a times table in division tips, and a fact from another region, are dropped');
});

// ---------- the 30-second read ----------
const D = 86400000, onDay = (p, back, facts, ms = 900000) => { let t = NOW - back * D - 3600000; for (const [f, ok, slow] of facts) apply(p, { id: 'd' + ++n, t: t += 3000, k: 'a', d: { f, ok, ms: slow || 1500 } }); apply(p, { id: 'd' + ++n, t, k: 'open', d: { ms } }); };
const clean = (r) => E.cleanReport_(JSON.parse(JSON.stringify(r)), 'Ada', r.week);
// Knows 6 x 7 by heart, misses 42 / 7.
const twin = () => { const p = trainer([]); for (const b of [12, 10, 8]) onDay(p, b, many('6x7', 4, 0)); onDay(p, 1, [...many('6x7', 3, 0), ...many('42/7', 1, 3), ...many('8/2', 9, 0)]); return p; };

test('knows 6 x 7 but not 42 / 7: the report says so, first', () => {
  const p = twin(), r = weeklyReport(p, WEEK, NOW);
  assert.deepEqual(r.brief.twin, { f: '42/7', knows: '6x7', more: 0 });
  assert.match(reportText(r), /42 ÷ 7 = 6 \(knows 6 × 7, not this way yet\)/);
  assert.match(reportText({ ...r, pic: null }), /Knows 6 × 7, not yet 42 ÷ 7\. They are the same fact, turned around\. Ask: 7 times what makes 42\? It’s 6/);
  assert.match(E.renderReportEmail_(clean(r), {}).replace(/<\/?span[^>]*>/g, ''), /Knows 6 × 7, not yet 42 ÷ 7/);
  assert.ok(!r.brief.tricky.some((x) => x.f === '42/7'), 'and does not say it twice');
});
test('no twin pattern from one slip, a times fact not known yet, or one missed this week too', () => {
  const none = (p) => assert.equal(weeklyReport(p, WEEK, NOW).brief.twin, null);
  none(both()); // never multiplied by 6
  const slip = twin(); slip.facts['42/7'].c = 9; slip.facts['42/7'].a = 10; for (const r of Object.values(slip.play)) if (r.m) r.m = { '42/7': 1 }; none(slip);
  const also = twin(); onDay(also, 0.5, many('6x7', 0, 1)); none(also);
});
test('both lands add up to the week, and one land is not split', () => {
  const p = twin(), r = weeklyReport(p, WEEK, NOW), [m, d] = r.brief.lands;
  assert.deepEqual([m.land, d.land, m.cards + d.cards, m.right + d.right, m.minutes + d.minutes], ['mul', 'div', r.cards, r.right, r.minutes]);
  assert.equal(m.accuracy, 100); assert.ok(d.accuracy < 100);
  const one = weeklyReport(mulOnly(), WEEK, NOW);
  assert.equal(one.brief.lands[0].minutes, one.minutes);
  assert.doesNotMatch(E.renderReportEmail_(clean(one), {}), /Dividing|÷/);
  assert.ok(E.renderReportEmail_(clean(one), {}).length < E.renderReportEmail_(clean(r), {}).length);
});
test('week by week: only with 3 played weeks, a missed week in between says so, never one point', () => {
  const p = trainer([]);
  const rows = () => trendWeeks(p, weekStartOf(WEEK));
  onDay(p, 1, many('2x3', 10, 0)); assert.deepEqual(rows(), []);
  onDay(p, 8, many('2x3', 9, 1)); assert.deepEqual(rows(), []);
  onDay(p, 22, many('2x3', 8, 2)); // the week of day 15 has no play
  assert.deepEqual(rows().map((x) => [x.cards, x.accuracy, x.days]), [[10, 80, 1], [0, null, 0], [10, 90, 1], [10, 100, 2]]); // and the session every sample trainer has
  const r = weeklyReport(p, WEEK, NOW);
  assert.match(reportText({ ...r, pic: null }), /Week by week\n.*80% right, 1 day\n.*no play\n/);
  assert.match(E.renderReportEmail_(clean(r), {}), /Week by week[\s\S]*No play/);
});
test('the email script says the brief in the same words as the game', () => {
  for (const p of [twin(), both(), divOnly(), mulOnly()]) {
    const b = weeklyReport(p, WEEK, NOW).brief, mine = briefWords(b), its = JSON.parse(JSON.stringify(E.briefWords_(clean(weeklyReport(p, WEEK, NOW)).brief)));
    for (const k of ['stronger', 'twin', 'tricky', 'tip', 'trick']) assert.deepEqual(its[k], JSON.parse(JSON.stringify(mine[k])), k);
    for (const k of ['lands', 'heart']) assert.deepEqual(its[k].map((x) => x.text), mine[k].map((x) => x.text), k);
    assert.deepEqual(its.trend.map((x) => [x.label, x.now]), mine.trend.map((x) => [x.label, x.now]));
  }
});
test('the Cave of X gets one line, in the game and in the email, and none in a week without it', () => {
  const p = both(), plain = weeklyReport(p, WEEK, NOW);
  assert.deepEqual(plain.isle, { doors: 0, runs: 0 });
  for (const s of [reportText(plain), reportCardHTML(p, plain), E.renderReportEmail_(clean(plain), {}), E.reportText_(clean(plain))]) assert.doesNotMatch(s, /algebra/);
  p.got = { 'x:ch:1:2026-12-18': 1, 'x:ch:2:2026-12-21': 1, 'x:ch:3:2026-12-22': 1 };
  const r = weeklyReport(p, WEEK, NOW), line = /Tried algebra: opened 2 doors in the Cave of( |&nbsp;)X\./;
  for (const s of [reportText(r), reportCardHTML(p, r), E.renderReportEmail_(clean(r), {}), E.reportText_(clean(r))]) assert.match(s, line);
  for (const [x, words] of [[{ doors: 1, runs: 0 }, 'opened 1 door'], [{ doors: 1, runs: 1 }, 'opened 1 door and played 1 round'], [{ doors: 0, runs: 3 }, 'played 3 rounds']]) {
    assert.equal(isleText(x), `Tried algebra: ${words} in the Cave of X.`); assert.equal(E.isleText_(x), isleText(x));
  }
  assert.equal(isleText(undefined), ''); assert.equal(E.isleText_(clean({ week: WEEK, isle: '<b>' }).isle), '');
});
test('the email script takes no odd brief, and does without one', () => {
  const r = weeklyReport(twin(), WEEK, NOW), bad = JSON.parse(JSON.stringify(r));
  Object.assign(bad.brief, { twin: { f: '42/7', knows: '2x3' }, tricky: [{ f: '<b>' }, { f: '43/6' }], tip: { k: '<i>' }, up: { n: 1e9, facts: [{ f: 'x', lv: 9 }], tables: [{ t: 'd99', n: 1 }] }, trend: [{ week: '<' }] });
  const b = clean(bad).brief;
  assert.equal(b.twin, null); assert.equal(b.tricky.length, 0); assert.equal(b.tip.k, 'keep'); assert.equal(b.up.tables.length, 0); assert.equal(b.trend.length, 0);
  delete bad.brief;
  assert.match(E.renderReportEmail_(clean(bad), {}), /What to practice next/); // a game from before 2.0
});
test('no email for a week with no cards, and no pile of old weeks', async () => {
  const { reportDue } = await import('../js/core/mailer.js');
  const p = trainer([]); Object.assign(p.settings, { reportOn: true, reportTo: ['a@b.co'], reportFrom: '2026-11-01' });
  onDay(p, 24, many('2x3', 5, 0)); // the week of Nov 29
  const at = (m, d) => new Date(2026, m - 1, d, 12).getTime();
  assert.equal(reportDue(p, at(12, 7)), '2026-11-29');
  apply(p, { id: 'open', t: NOW - 7 * D, k: 'open', d: { ms: 400000 } }); // a look around is not play
  for (const d of [14, 21, 23]) assert.equal(reportDue(p, at(12, d)), null, `Dec ${d}`);
  onDay(p, 1, many('2x3', 5, 0)); // back in the week of Dec 20
  assert.equal(reportDue(p, at(12, 24)), null, 'not until the week is over');
  assert.equal(reportDue(p, at(12, 28)), '2026-12-20');
  assert.equal(playedWeek(p, '2026-12-13'), false);
  const none = E.report_({ to: ['a@b.co'], pid: 'pAda', device: 'd12345', week: '2026-12-13', report: { cards: 0, minutes: 6 } }); // an older game asks
  assert.deepEqual({ ...none }, { ok: true, sent: 0, empty: true });
});
