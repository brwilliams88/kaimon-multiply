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
const { weeklyReport, reportText } = await import('../js/core/report.js');
const { gymBadges, tableMedals } = await import('../js/core/extras.js');
const { factsForLand, trickFor } = await import('../js/core/facts.js');
const T = await import('../js/ui/twoLands.js');

const gs = vm.createContext({ console });
vm.runInContext(readFileSync(new URL('../tools/apps-script/Code.gs', import.meta.url), 'utf8') + '\n;globalThis.__t = { renderReportEmail_, cleanReport_, reportText_, trickOf_, fact_, tipText_ };', gs);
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
  assert.deepEqual(T.reportLands(r), []);
  assert.equal(T.reportWithBothLands(r), r);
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
    const d = T.reportLands(r).find((x) => x.land === 'div');
    assert.deepEqual(d.tricky, ['42/6']);
    const text = reportText(T.reportWithBothLands(r));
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
