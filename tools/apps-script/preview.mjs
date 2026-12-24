// Builds preview.html (the weekly report email), preview-invite.html and
// preview-release.html (the big release news email) from
// sample data, using the same template code as the Apps Script (Code.gs) and
// the same weeklyReport() as the game. Run: node tools/apps-script/preview.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';

const here = new URL('.', import.meta.url);
const mem = {};
globalThis.localStorage ??= { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
const { newProfile } = await import(new URL('../../js/core/store.js', here));
const { apply } = await import(new URL('../../js/core/actions.js', here));
const { weeklyReport } = await import(new URL('../../js/core/report.js', here));

// The email template, loaded exactly as Apps Script runs it (no Google services needed to render).
const ctx = vm.createContext({ console });
vm.runInContext(readFileSync(new URL('Code.gs', here), 'utf8') + '\n;globalThis.__t = { renderReportEmail_, renderInviteEmail_, cleanReport_ };', ctx);
const T = ctx.__t;

// A sample trainer: a week of play built from events, like the game does.
const WEEK = '2026-11-08';
const p = newProfile('Kai', 0, 'pSample');
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const at = (day, h, m = 0) => new Date(2026, 10, day, h, m).getTime();
let n = 0;
const ev = (t, k, d) => apply(p, { id: 'e' + n++, t, k, d });
const play = (day, facts, mins, acc) => {
  let t = at(day, 16);
  for (let i = 0; i < mins * 3; i++) {
    const f = facts[Math.floor(rnd() * facts.length)];
    const hard = /^[6-9]x[6-9]$/.test(f) || f === '42/7' || f === '56/7'; // the 6s to 9s against each other are the tricky ones
    ev(t += 20000, 'a', { f, ok: rnd() < (hard ? acc - 0.25 : 0.99) ? 1 : 0, ms: (hard ? 3000 : 1500) + rnd() * 3500 });
  }
  ev(t, 'sess', { ms: mins * 60000, best: 8 + Math.floor(rnd() * 14) });
  ev(t + 1000, 'open', { ms: mins * 66000 });
};
const D = ['12/6', '18/6', '24/6', '30/6', '10/2', '14/2', '8/2'], D7 = ['42/7', '56/7', '14/7', '21/7'];
const T7 = ['7x1', '7x2', '7x3', '7x4', '7x6', '7x7', '7x8', '7x9'];
const T8 = ['8x3', '8x4', '8x6', '8x7', '8x8', '8x9'];
const easy = ['2x5', '5x5', '10x7', '2x9', '5x6', '3x3', '4x4'];
for (const d of [-13, -11, -10]) play(d, [...easy, '6x7', '7x6'], 7, 1.2); // three weeks before
for (const d of [2, 3, 5]) play(d, [...easy, ...T7.slice(0, 4)], 9, 0.86); // the week before
play(9, [...T7, ...easy], 14, 0.88);
play(10, [...T7, ...easy], 11, 0.9);
play(11, [...T8, ...easy], 8, 0.84);
play(13, [...D, ...D7, ...easy], 16, 0.8);
play(14, [...D, ...D7, '9x6', '6x9'], 12, 0.8);
ev(at(10, 17), 'catch', { n: 'gearpus', s: 0 });
ev(at(13, 17), 'catch', { n: 'lumoth', s: 0 });
ev(at(13, 17, 5), 'catch', { n: 'gearpus', s: 0 });
ev(at(14, 17), 'catch', { n: 'flurrypup', s: 0 });
ev(at(11, 17), 'battle', { o: 'champ', tb: 7, w: 1 });
ev(at(14, 17), 'battle', { o: 'grunt', tb: 8, w: 1 });
ev(at(13, 18), 'prize', { r: 'x:ch:1:2026-11-13', g: [] });
ev(at(14, 18), 'prize', { r: 'x:ch:2:2026-11-14', g: [] });

const report = weeklyReport(p, WEEK, at(15, 9, 30));
const data = T.cleanReport_(JSON.parse(JSON.stringify(report)), 'Kai', WEEK);
const base = '../../assets/email/';
const html = T.renderReportEmail_(data, { base, image: base + 'trainer-kai.png', stopUrl: '#stop' });
writeFileSync(new URL('preview.html', here), html);
// A trainer who only multiplies: the same report, shorter.
const q = newProfile('Ada', 0, 'pAda');
{ let k = 0, t = at(9, 16); for (let i = 0; i < 60; i++) apply(q, { id: 'q' + k++, t: t += 20000, k: 'a', d: { f: [...T7, ...easy][i % 15], ok: i % 9 ? 1 : 0, ms: 2500 } }); apply(q, { id: 'q', t, k: 'open', d: { ms: 1300000 } }); }
const one = T.cleanReport_(JSON.parse(JSON.stringify(weeklyReport(q, WEEK, at(15, 9, 30)))), 'Ada', WEEK);
writeFileSync(new URL('preview-multiply.html', here), T.renderReportEmail_(one, { base, image: base + 'trainer-kai.png', stopUrl: '#stop' }));
// A quiet week (only a test report can look like this: nothing goes out for a week with no play): the same trainer the week after, with no play.
const empty = T.cleanReport_(JSON.parse(JSON.stringify(weeklyReport(p, '2026-11-15', at(22, 9, 30)))), 'Kai', '2026-11-15');
writeFileSync(new URL('preview-empty.html', here), T.renderReportEmail_(empty, { base, image: base + 'trainer-kai.png', stopUrl: '#stop' }));
writeFileSync(new URL('preview-invite.html', here), T.renderInviteEmail_('Kai', '#yes', { base }));
// The news email for the newest big release ("big: true" in the changelog), with News.gs as it runs.
const nctx = vm.createContext({ console });
vm.runInContext(['Code.gs', 'News.gs'].map((f) => readFileSync(new URL(f, here), 'utf8')).join('\n') + '\n;globalThis.__n = { newsParseChangelog_, renderNewsEmail_ };', nctx);
const bigOne = nctx.__n.newsParseChangelog_(readFileSync(new URL('../../js/data/changelog.js', here), 'utf8')).filter((e) => e.big).slice(0, 1);
if (bigOne.length) writeFileSync(new URL('preview-release.html', here), nctx.__n.renderNewsEmail_(bigOne, { base, token: 'preview' }));
console.log(`Wrote preview.html (${html.length} bytes), preview-multiply.html, preview-empty.html, preview-invite.html and preview-release.html. ${data.cards} cards, ${data.accuracy}% right.`);
