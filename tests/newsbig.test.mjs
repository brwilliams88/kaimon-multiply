// The big release news email (newsStory_ in tools/apps-script/News.gs): the 2.0.0 one
// renders, and everything about sending stays as it was. Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { APP_URL } from '../js/core/urls.js';
import { CHANGELOG } from '../js/data/changelog.js';

const root = new URL('../', import.meta.url);
const text = (f) => readFileSync(new URL(f, root), 'utf8');
const TOKEN = '11111111-2222-3333-4444-555555555555', PLAY = APP_URL + '?src=newsletter', UNSUB = APP_URL + 'unsubscribe.html?t=';
const people = [1, 2, 3].map((n) => ({ email: `p${n}@example.com`, token: TOKEN.replace(/.$/, n), joined_at: `2026-12-0${n}` }));

// News.gs as Apps Script runs it, with stand-ins for Google. Nothing is really sent.
function script(props = {}, quota = 100, { list = people, log: changes = text('js/data/changelog.js'), mail = () => {}, add = () => TOKEN } = {}) {
  const P = { ...props }, sent = [], logs = [], rpcs = [];
  const reply = (s) => ({ getResponseCode: () => 200, getContentText: () => s });
  const ctx = vm.createContext({ console,
    Logger: { log: (s) => logs.push(String(s)) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => P[k] ?? null, setProperty: (k, v) => { P[k] = v; }, deleteProperty: (k) => { delete P[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    MailApp: { sendEmail: (m) => { mail(m); sent.push(m); }, getRemainingDailyQuota: () => quota - sent.length },
    Utilities: { DigestAlgorithm: { SHA_256: 'sha256' }, computeDigest: (a, t) => [...new Int8Array(createHash(a).update(t).digest())], getUuid: () => 'salt', formatDate: (d, tz, f) => { const s = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(d); return f === 'yyyyMMdd' ? s.replace(/-/g, '') : s; } },
    UrlFetchApp: { fetch: (u, o) => { rpcs.push(u.split('/').pop()); return reply(u.includes('changelog.js') ? changes : u.endsWith('news_add') ? JSON.stringify(add(JSON.parse(o.payload))) : JSON.stringify(list)); } },
  });
  vm.runInContext(`${text('tools/apps-script/Code.gs')}\n${text('tools/apps-script/News.gs')}\n;globalThis.t = { previewNews, sendNewsTest, sendNews, newsDaily, renderNewsEmail_, newsText_, newsParseChangelog_, newsPlanFor_, newsStory_, newsStatus, inviteParse_, inviteMask_, previewNewsInvites, sendNewsInviteTest, sendNewsInvites, clearNewsInvites };`, ctx);
  return { t: ctx.t, P, sent, logs, rpcs };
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

// ---------- one-time invites ----------
const PASTE = 'Ann@Example.org\nBob Lee <bob@example.org>; cy@example.org , cy@example.org\n"Doe, Jane" <jane@example.org>\nP1@example.com\nnot@an@address\n  <mailto:di@example.org>.\n';
const INVITED = ['ann', 'bob', 'cy', 'jane', 'di'].map((n) => n + '@example.org');
const SENT = { NEWS_KEY: 'k', NEWS_LAST: '2.0.0' }; // what a finished sendNews leaves
const plainObj = (x) => JSON.parse(JSON.stringify(x));

test('invites: a messy paste becomes clean addresses, and logs only ever show a mask', () => {
  const got = plainObj(S.t.inviteParse_(PASTE));
  assert.deepEqual(got.emails, [...INVITED.slice(0, 4), 'p1@example.com', 'di@example.org']);
  assert.deepEqual([got.bad, got.twice, got.none], [['not@an@address'], 1, 1]);
  assert.deepEqual(plainObj(S.t.inviteParse_('a@b.co c@d.co')).emails, ['a@b.co', 'c@d.co'], 'line breaks lost in the paste');
  assert.deepEqual(plainObj(S.t.inviteParse_(null)).emails, []);
  assert.equal(S.t.inviteMask_('blair@gmail.com'), 'b***@gmail.com');
});

test('invites: preview sends nothing and says why someone is skipped', () => {
  const s = script({ NEWS_KEY: 'k', NEWS_INVITES: PASTE }), before = { ...s.P };
  assert.deepEqual(plainObj(s.t.previewNewsInvites()), { send: 5, skip: 2 });
  s.t.newsStatus();
  assert.equal(s.sent.length, 0);
  assert.deepEqual(s.P, before, 'nothing is written either');
  const logs = s.logs.join('\n');
  assert.match(logs, /p\*\*\*@example\.com \(on the news list/);
  assert.match(logs, /not an email address/);
  assert.match(logs, /Invites: 6 pasted, 0 of them sent/);
  for (const e of [...INVITED, 'p1@example.com', 'Doe', 'Lee']) assert.ok(!logs.toLowerCase().includes(e.toLowerCase()), e);
});

test('invites: one email each, never twice, and it still works after sendNews', () => {
  const s = script({ NEWS_KEY: 'k', NEWS_LAST: '2.0.0', NEWS_INVITES: PASTE });
  assert.deepEqual(plainObj(s.t.sendNewsInvites()), { state: 'done', sent: 5, left: 0, failed: 0, skipped: 0 });
  assert.deepEqual(s.sent.map((m) => m.to), INVITED);
  for (const m of s.sent) assert.ok(!m.cc && !m.bcc);
  assert.equal(s.P.NEWS_LAST, '2.0.0');
  assert.ok(!s.rpcs.includes('news_add'), 'joining the list is off by default');
  assert.equal(s.t.sendNewsInvites().sent, 0);
  s.t.clearNewsInvites();
  assert.ok(!('NEWS_INVITES' in s.P));
  assert.ok(!INVITED.some((e) => JSON.stringify(s.P).includes(e)), 'only hashes are kept');
  s.P.NEWS_INVITES = 'BOB@example.org, new@example.org';
  s.t.sendNewsInvites();
  assert.deepEqual(s.sent.slice(5).map((m) => m.to), ['new@example.org']);
  assert.ok(!INVITED.some((e) => s.logs.join().includes(e)));
});

test('invites: the daily budget is shared, and the next run carries on', () => {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date()).replace(/-/g, '');
  const s = script({ ...SENT, NEWS_INVITES: PASTE, NEWS_DAY: JSON.stringify({ day, n: 78 }) });
  assert.deepEqual(plainObj(s.t.sendNewsInvites()), { state: 'paused', sent: 2, left: 3, failed: 0, skipped: 0 });
  assert.equal(JSON.parse(s.P.NEWS_DAY).n, 80);
  assert.equal(s.t.sendNewsInvites().sent, 0);
  s.P.NEWS_DAY = JSON.stringify({ day: '20200101', n: 80 });
  assert.equal(s.t.sendNewsInvites().state, 'done');
  assert.deepEqual(s.sent.map((m) => m.to), INVITED);
});

test('invites: a failed send is not written down as sent', () => {
  let bad = true;
  const s = script({ ...SENT, NEWS_INVITES: PASTE }, 100, { mail: (m) => { if (bad && m.to === INVITED[1]) throw new Error(`Invalid email: ${m.to}`); } });
  assert.deepEqual(plainObj(s.t.sendNewsInvites()), { state: 'done', sent: 4, left: 0, failed: 1, skipped: 0 });
  assert.ok(!s.logs.join().includes(INVITED[1]));
  bad = false;
  s.t.sendNewsInvites();
  assert.equal(s.sent.at(-1).to, INVITED[1]);
});

test('invites: refused before the release is live, from a trigger, or with a key that shows no list', () => {
  const opts = { ...SENT, NEWS_INVITES: PASTE };
  const early = script(opts, 100, { log: "export const CHANGELOG = [{ version: '1.2.2', date: '2026-11-28', title: 'Old', items: [] }];" });
  assert.equal(early.t.sendNewsInvites().state, 'not-ready');
  assert.throws(() => early.t.sendNewsInviteTest('me@example.com'));
  const trig = script(opts);
  assert.equal(trig.t.sendNewsInvites({ triggerUid: '1' }).state, 'by-hand-only');
  const wrong = script(opts, 100, { list: [] });
  assert.throws(() => wrong.t.sendNewsInvites(), /NEWS_KEY/);
  for (const s of [early, trig, wrong]) assert.equal(s.sent.length, 0);
  assert.doesNotMatch(text('tools/apps-script/News.gs'), /newTrigger\('sendNewsInvites/);
});

test('invites: honest words at the top and the bottom, and no claim that Family Save is on', () => {
  const s = script({ NEWS_KEY: 'k', FEEDBACK_TO: 'owner@example.com' });
  s.t.sendNewsInviteTest();
  const [m] = s.sent;
  assert.equal(m.to, 'owner@example.com');
  assert.match(m.subject, /^\[Test\] Kaimon Multiply grew up/);
  for (const b of [m.htmlBody, m.body]) {
    assert.match(b, /sending you this once because I think your family plays Kaimon/);
    assert.match(b, /one-time note from Blair/);
    assert.match(b, /Just reply and tell me/);
    assert.doesNotMatch(b, /unsubscribe|You get this because you turned on|it is on already|\u2014|undefined/i);
    assert.ok(b.includes(PLAY));
  }
  assert.ok(Buffer.byteLength(m.htmlBody) < 100000);
  assert.match(html, /it is on already/); // the news list's own email is unchanged
  assert.doesNotMatch(html, /one-time note/);
});

const JOIN = { NEWS_KEY: 'k', NEWS_LAST: '2.0.0', NEWS_INVITES: PASTE, NEWS_INVITES_JOIN: 'yes' };
test('invites: only after sendNews has finished, joining or not, and preview says so', () => {
  for (const NEWS_INVITES_JOIN of ['yes', '']) for (const wait of [{ NEWS_LAST: '1.2.2' }, { NEWS_LAST: '' }, { NEWS_RUN: '{"version":"2.0.0","sent":1}' }]) {
    const s = script({ ...JOIN, NEWS_INVITES_JOIN, ...wait });
    assert.equal(s.t.sendNewsInvites().state, 'send-news-first');
    s.t.previewNewsInvites();
    assert.match(s.logs.join('\n'), /NOT YET: run sendNews first/);
    assert.equal(s.sent.length, 0);
    assert.ok(!s.rpcs.includes('news_add'));
  }
  const s = script(JOIN);
  s.t.previewNewsInvites();
  assert.doesNotMatch(s.logs.join('\n'), /NOT YET/);
  assert.ok(!s.rpcs.includes('news_add'), 'preview adds nobody');
});

test('invites that join the list: told so at the top, with their own Unsubscribe at the bottom', () => {
  const asked = [], list = [...people], token = (n) => TOKEN.replace(/.$/, n);
  // The morning 2.0.0 went out: nothing newer in the changelog yet.
  const upTo2 = `export const CHANGELOG = ${JSON.stringify(CHANGELOG.slice(CHANGELOG.findIndex((e) => e.version === '2.0.0')))};`;
  const s = script(JOIN, 100, { list, log: upTo2, add: ({ key, address }) => { assert.equal(key, 'k'); asked.push(address); list.push({ email: address, token: token(asked.length + 3), joined_at: '2026-12-25' }); return token(asked.length + 3); } });
  assert.deepEqual(plainObj(s.t.sendNewsInvites()), { state: 'done', sent: 5, left: 0, failed: 0, skipped: 0 });
  assert.deepEqual(asked, INVITED);
  s.sent.forEach((m, i) => {
    for (const b of [m.htmlBody, m.body]) {
      assert.match(b, /I added you to the Kaimon news list because I think your family plays\. The Unsubscribe button at the bottom takes you off\./);
      assert.ok(b.includes(UNSUB + token(i + 4)), 'the token news_add gave');
      assert.ok(b.includes('Blair added you because he thinks your family plays Kaimon.'));
      assert.doesNotMatch(b, /one-time note|this once|You get this because|it is on already|\u2014/);
    }
    assert.ok(m.htmlBody.includes('>Unsubscribe</a>'));
  });
  assert.equal(s.t.sendNewsInvites().sent, 0);
  assert.equal(s.t.sendNews().state, 'nothing-new', 'the release goes to nobody twice');
});

test('invites that join the list: someone who opted out gets nothing at all', () => {
  const s = script(JOIN, 100, { add: ({ address }) => (address === INVITED[1] ? null : TOKEN) });
  assert.deepEqual(plainObj(s.t.sendNewsInvites()), { state: 'done', sent: 4, left: 0, failed: 0, skipped: 1 });
  assert.ok(!s.sent.some((m) => m.to === INVITED[1]));
  assert.match(s.logs.join('\n'), /skip: b\*\*\*@example\.org \(opted out before/);
  assert.ok(!s.logs.join().includes(INVITED[1]));
});

test('invites that join the list: added but not sent (Gmail said no) is sent next time', () => {
  let full = true;
  const list = [...people];
  const s = script({ ...JOIN, NEWS_INVITES: INVITED[0] }, 100, { list, add: ({ address }) => { list.push({ email: address, token: TOKEN, joined_at: '2026-12-25' }); return TOKEN; }, mail: () => { if (full) throw new Error('Service invoked too many times'); } });
  assert.equal(s.t.sendNewsInvites().state, 'paused');
  full = false;
  assert.equal(s.t.sendNewsInvites().sent, 1);
  assert.ok(s.sent[0].body.includes(UNSUB + TOKEN));
});

test('the invite test copy is the version that would go out', () => {
  const s = script({ ...JOIN, FEEDBACK_TO: 'owner@example.com' });
  s.t.sendNewsInviteTest();
  assert.match(s.sent[0].htmlBody, /I added you to the Kaimon news list/);
  assert.ok(s.sent[0].htmlBody.includes('>Unsubscribe</a>'));
  assert.ok(!s.rpcs.includes('news_add'));
});

test('the privacy page and README say that Blair adds a few families himself', () => {
  assert.match(text('privacy.html'), /to a few families Blair knows and adds himself\. Every report and news email has a way to stop\./);
  for (const f of ['privacy.html', 'README.md']) assert.doesNotMatch(text(f), /Emails only go to/);
});

test('invited once, then on the news list by Family Save: one copy, whatever the order', () => {
  const list = [...people], ann = { email: INVITED[0], token: TOKEN, joined_at: '2026-12-25' };
  const copies = (s) => s.sent.filter((m) => m.to === ann.email).length;
  const s = script({ NEWS_KEY: 'k', NEWS_LAST: '1.2.2', NEWS_INVITES: ann.email }, 100, { list });
  assert.equal(s.t.sendNewsInvites().state, 'send-news-first');
  list.push(ann); // turned on Family Save
  assert.equal(s.t.sendNews().state, 'done');
  assert.equal(s.t.sendNewsInvites().sent, 0);
  assert.equal(copies(s), 1);
  const later = [...people], z = script({ NEWS_KEY: 'k', NEWS_LAST: '1.2.2', NEWS_INVITES: ann.email }, 100, { list: later });
  z.t.sendNews();
  assert.equal(z.t.sendNewsInvites().sent, 1);
  later.push(ann);
  z.t.sendNews(); z.t.sendNewsInvites();
  assert.equal(copies(z), 1);
});

test('invites: one Gmail inbox written three ways gets one copy, at the address as pasted', () => {
  const s = script({ ...SENT, NEWS_INVITES: 'Ann.B.Lee@gmail.com\nannblee+kaimon@gmail.com\nannblee@googlemail.com\na.b@example.org\nab@example.org' });
  s.t.sendNewsInvites();
  assert.deepEqual(s.sent.map((m) => m.to), ['ann.b.lee@gmail.com', 'a.b@example.org', 'ab@example.org']);
  s.P.NEWS_INVITES = 'annblee@gmail.com';
  assert.equal(s.t.sendNewsInvites().sent, 0);
  const on = script({ ...SENT, NEWS_INVITES: 'ann.blee@gmail.com' }, 100, { list: [{ ...people[0], email: 'annblee@gmail.com' }] });
  assert.equal(on.t.sendNewsInvites().sent, 0, 'already on the list under another spelling');
});
