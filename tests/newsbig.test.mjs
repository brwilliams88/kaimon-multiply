// The big release news email (newsStory_ in tools/apps-script/News.gs): the 2.0.0 one
// renders, and everything about sending stays as it was. Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import vm from 'node:vm';
import { APP_URL } from '../js/core/urls.js';
import { CHANGELOG } from '../js/data/changelog.js';

const root = new URL('../', import.meta.url);
const text = (f) => readFileSync(new URL(f, root), 'utf8');
const TOKEN = '11111111-2222-3333-4444-555555555555', PLAY = APP_URL + '?src=newsletter', UNSUB = APP_URL + 'unsubscribe.html?t=';
const people = [1, 2, 3].map((n) => ({ email: `p${n}@example.com`, token: TOKEN.replace(/.$/, n), joined_at: `2026-12-0${n}` }));

// News.gs as Apps Script runs it, with stand-ins for Google. Nothing is really sent.
function script(props = {}, quota = 100) {
  const P = { ...props }, sent = [], logs = [];
  const reply = (s) => ({ getResponseCode: () => 200, getContentText: () => s });
  const ctx = vm.createContext({ console,
    Logger: { log: (s) => logs.push(String(s)) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => P[k] ?? null, setProperty: (k, v) => { P[k] = v; }, deleteProperty: (k) => { delete P[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    MailApp: { sendEmail: (m) => sent.push(m), getRemainingDailyQuota: () => quota - sent.length },
    Utilities: { formatDate: (d, tz, f) => { const s = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(d); return f === 'yyyyMMdd' ? s.replace(/-/g, '') : s; } },
    UrlFetchApp: { fetch: (u) => reply(u.includes('changelog.js') ? text('js/data/changelog.js') : JSON.stringify(people)) },
  });
  vm.runInContext(`${text('tools/apps-script/Code.gs')}\n${text('tools/apps-script/News.gs')}\n;globalThis.t = { previewNews, sendNewsTest, sendNews, newsDaily, renderNewsEmail_, newsText_, newsParseChangelog_, newsPlanFor_, newsStory_ };`, ctx);
  return { t: ctx.t, P, sent, logs };
}
const S = script(), log = S.t.newsParseChangelog_(text('js/data/changelog.js'));
const entries = log.filter((e) => e.version === '2.0.0');
const html = S.t.renderNewsEmail_(entries, { token: TOKEN }), plain = S.t.newsText_(entries, TOKEN);

test('2.0.0 is marked as a big release, and only versions with a story are', () => {
  assert.deepEqual(CHANGELOG.filter((e) => e.big).map((e) => e.version), ['2.0.0']);
  for (const e of CHANGELOG) assert.equal(!!e.big, !!S.t.newsStory_(e.version), e.version);
});

test('the 2.0.0 email has the play button and the unsubscribe button with the right addresses', () => {
  assert.equal(html.split(`<a href="${PLAY}" style="display:inline-block`).length - 1, 2, 'the same button at the top and the bottom');
  assert.ok(html.includes(`<a href="${UNSUB + TOKEN}"`) && html.includes('>Unsubscribe</a>'));
  assert.ok(plain.includes(PLAY) && plain.includes(UNSUB + TOKEN));
  assert.doesNotMatch(html, /undefined|\[object|\*\*/);
  assert.doesNotMatch(plain, /undefined|\[object|\*\*|<\w/);
});

test('no em dash, no typed division sign, no franchise word, and names spelled right', () => {
  const all = S.t.newsPlanFor_(log, null, null, null, entries).subject + html + plain;
  assert.doesNotMatch(all, /\u2014|&mdash;|\u00f7|pok[e\u00e9]mon/i);
  for (const n of ['Kaimon Math', 'Multara', 'Dividia', 'Maxbetter', 'Seb-Bee', 'Captain Al Gebra', 'Isle of X', 'Family Save', 'Share Two', 'Times Two']) for (const s of [html, plain]) assert.ok(s.includes(n), n);
  assert.doesNotMatch(all, /xybuddy/i, 'the cave keeps its secret');
});

test('small enough for Gmail, with alt text and a real, mail-safe picture behind every address', () => {
  assert.ok(Buffer.byteLength(html) < 100000, `${Buffer.byteLength(html)} bytes`);
  const imgs = [...html.matchAll(/<img [^>]*>/g)].map((m) => m[0]);
  assert.ok(imgs.length >= 10);
  for (const i of imgs) {
    const src = /src="([^"]+)"/.exec(i)[1];
    assert.ok(src.startsWith(APP_URL + 'assets/email/news-2.0/') && /\.(jpg|png)$/.test(src), src);
    const f = new URL(src.slice(APP_URL.length), root);
    assert.ok(existsSync(f), src);
    assert.ok(statSync(f).size < 150000, `${src} is too big`);
    assert.match(i, /alt="/);
    if (/\.jpg/.test(src)) assert.match(i, /alt="[^"]{20,}"/, src);
  }
});

test('a normal release still gets the usual list', () => {
  const usual = log.filter((e) => e.version === '1.2.2');
  const h = S.t.renderNewsEmail_(usual, { token: TOKEN });
  assert.ok(h.includes('header-news.jpg') && h.includes('?ref=news') && h.includes(UNSUB + TOKEN));
  assert.equal(S.t.newsPlanFor_(log, '1.2.1', null, null, usual).subject, 'New in Kaimon Math: An easy address: playkaimon.com');
});

test('previewNews sends nothing, and sendNewsTest sends one copy to the owner', () => {
  const s = script({ NEWS_KEY: 'k', NEWS_LAST: '1.2.2', FEEDBACK_TO: 'owner@example.com' });
  assert.ok(s.t.previewNews().includes(PLAY));
  assert.equal(s.sent.length, 0);
  assert.match(s.logs[0], /to 3 people/);
  s.t.sendNewsTest();
  assert.equal(s.sent.length, 1);
  assert.equal(s.sent[0].to, 'owner@example.com');
  assert.match(s.sent[0].subject, /^\[Test\] /);
  assert.equal(s.P.NEWS_LAST, '1.2.2', 'a test never counts as sent');
});

test('sendNews: one each with its own unsubscribe link, never past the budget, and only once', () => {
  const s = script({ NEWS_KEY: 'k', NEWS_LAST: '1.2.2' });
  assert.equal(s.t.sendNews().state, 'done');
  assert.deepEqual(s.sent.map((m) => m.to), people.map((p) => p.email));
  s.sent.forEach((m, i) => { for (const b of [m.htmlBody, m.body]) assert.ok(b.includes(UNSUB + people[i].token)); });
  assert.equal(s.t.sendNews().state, 'nothing-new');
  const low = script({ NEWS_KEY: 'k', NEWS_LAST: '1.2.2' }, 22); // 20 stay in reserve
  assert.equal(low.t.sendNews().state, 'paused');
  assert.equal(low.sent.length, 2);
  const early = script({ NEWS_KEY: 'k', NEWS_LAST: '1.2.2', NEWS_LAST_AT: String(Date.now() - 86400000) });
  assert.equal(early.t.newsDaily().state, 'not-due');
  assert.equal(early.sent.length, 0);
});
