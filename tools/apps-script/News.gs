/**
 * Kaimon Math: "What's new" emails to the news list, and a weekly usage
 * summary for the maker. Lives in the same Apps Script project as Code.gs
 * (add it with + > Script, name it News). It uses nothing from Code.gs.
 *
 * Run from the editor (pick the function, then Run):
 *   previewNews()        logs what would go out and to how many people. Sends nothing.
 *   sendNewsTest()       one [Test] copy to FEEDBACK_TO (or sendNewsTest('you@example.com')).
 *   sendNews()           send now, if there are new versions since the last news email.
 *                        Past the daily cap it stops and goes on the next day by itself.
 *   scheduleNews()       once: a daily check (newsDaily) and the weekly usage summary.
 *   sendUsageSummary()   the weekly digest to USAGE_TO (or FEEDBACK_TO), with charts.
 *   signinTemplate()     logs the sign-in code email to paste into Supabase.
 *   newsStatus()         logs where things stand.
 *   newsReset()          forgets the last send (the next one covers recent versions again).
 *
 * Script Properties to set (Project Settings > Script Properties):
 *   NEWS_KEY     the key from running  select public.rotate_secret('news');  in Supabase
 *   USAGE_TO     where the weekly digest goes (your own email)
 *   FEEDBACK_TO  where tests and feedback go (already used by Code.gs); the digest falls back to it
 *   NEWS_LAUNCH  optional, YYYY-MM-DD. Defaults to the date of version 1.0.0 in the changelog.
 * Kept here by the script: NEWS_LAST (last version sent to everyone), NEWS_LAST_AT,
 * NEWS_RUN (a send in progress), NEWS_DAY (emails sent today).
 *
 * Cadence (newsDaily): weekly for the first 3 weeks after launch, then monthly
 * (before launch: monthly), and only when there are versions newer than NEWS_LAST.
 * At most 80 news emails a day, and always 20 left in Gmail's daily quota for
 * weekly reports and invites.
 *
 * Big releases: a changelog entry with "big: true" and a story in newsStory_()
 * below leads the email with that story and its pictures instead of the list.
 * Who gets it, when, and how it is sent stay the same.
 *
 * Invites: the newest big release, sent to families the maker knows play. With
 * NEWS_INVITES_JOIN = yes they also go on the news list, until they unsubscribe. Without it,
 * each gets one note and nothing more. By hand only, never from a trigger, and only once
 * sendNews has finished for that release, so nobody gets two copies.
 *   previewNewsInvites()    logs how many would get it and why others are skipped. Sends nothing.
 *   sendNewsInviteTest()    one [Test] copy to FEEDBACK_TO.
 *   sendNewsInvites()       sends. Past the daily cap, run it again the next day.
 *   clearNewsInvites()      deletes the pasted addresses. Who got one is remembered as hashes.
 * Script Properties: NEWS_INVITES (the addresses, pasted any way, up to about 300),
 * NEWS_INVITES_JOIN ("yes" adds them to the news list; needs the migration
 * 20261224230000_news_add.sql first).
 * Kept by the script: NEWS_INVITES_SALT, NEWS_INVITES_SENT.
 */

var NEWS_SB_URL = 'https://qabevoqmalqjvesqzuse.supabase.co';
var NEWS_SB_KEY = 'sb_publishable_6VwJkmR4SMSCs7WXQKjbnA_R0hK8OUW'; // public, same as the game's
var NEWS_APP = 'https://brwilliams88.github.io/kaimon-multiply/';
var NEWS_CHANGELOG_URL = NEWS_APP + 'js/data/changelog.js';
var NEWS_UNSUB = NEWS_APP + 'unsubscribe.html?t=';
var NEWS_PLAY = NEWS_APP + '?ref=news';
var NEWS_PLAY_BIG = NEWS_APP + '?src=newsletter'; // the button in a big release email
var NEWS_IMG = NEWS_APP + 'assets/email/';
var NEWS_DAILY_MAX = 80;
var NEWS_RESERVE = 20;
var NEWS_FULL = 4;     // newest updates shown in full
var NEWS_LIST = 8;     // older ones listed by title
var NEWS_ITEMS = 4;    // bullets per update
var NEWS_FIRST_DAYS = 30; // the very first email covers this many days
var NEWS_WEEKLY_DAYS = 21;
var N_INK = '#14213D', N_INK2 = '#4A5675', N_SKY = '#CFE8FF', N_CORAL = '#FF6B4A', N_BLUE = '#2D7FF9', N_SUN = '#FFD23F';
var N_FONT = "'Fredoka', 'Trebuchet MS', Arial, sans-serif";

// ---------------------------------------------------------------- run from the editor

function previewNews() {
  var plan = newsPlan_({ cadence: false });
  var r = newsRecipients_();
  Logger.log(plan.entries.length
    ? 'Would send "' + plan.subject + '" (' + plan.entries.length + ' updates, v' + plan.entries[plan.entries.length - 1].version + ' to v' + plan.entries[0].version + ') to ' + r.length + ' people.'
    : 'Nothing new since v' + (newsProps_().getProperty('NEWS_LAST') || '?') + '.');
  var due = newsDue_(Date.now(), newsLaunch_(plan.log), +newsProps_().getProperty('NEWS_LAST_AT') || 0);
  Logger.log('Cadence: ' + (due.due ? 'due now' : 'next ' + new Date(due.next).toDateString()) + ' (' + due.every + ').');
  return plan.entries.length ? renderNewsEmail_(plan.entries, { token: '00000000-0000-0000-0000-000000000000', more: plan.more, first: plan.first }) : '';
}

function sendNewsTest(to) {
  to = newsEmail_(to || newsProps_().getProperty('FEEDBACK_TO') || '');
  if (!to) throw new Error('Add Script Property FEEDBACK_TO first, or pass an address.');
  var plan = newsPlan_({ cadence: false, test: true });
  var html = renderNewsEmail_(plan.entries, { token: '00000000-0000-0000-0000-000000000000', more: plan.more, first: plan.first, test: true });
  MailApp.sendEmail({ to: to, subject: '[Test] ' + plan.subject, htmlBody: html, body: newsText_(plan.entries, '00000000-0000-0000-0000-000000000000', plan.first), name: 'Kaimon Math' });
  Logger.log('Sent a test news email to ' + to + ' (' + plan.entries.length + ' updates).');
  return plan.entries.length;
}

function sendNews() { return newsLog_(newsRun_({ cadence: false })); }
function newsDaily() { return newsLog_(newsRun_({ cadence: true })); }

function scheduleNews() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var f = t.getHandlerFunction();
    if (f === 'newsDaily' || f === 'sendUsageSummary') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('newsDaily').timeBased().everyDays(1).atHour(10).inTimezone('America/Los_Angeles').create();
  ScriptApp.newTrigger('sendUsageSummary').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(7).inTimezone('America/Los_Angeles').create();
  Logger.log('Scheduled: newsDaily every day at 10 am, sendUsageSummary on Mondays at 7 am (California time).');
}

function newsStatus() {
  var P = newsProps_();
  var run = newsJson_(P.getProperty('NEWS_RUN'));
  Logger.log('Last news email: ' + (P.getProperty('NEWS_LAST') ? 'v' + P.getProperty('NEWS_LAST') + ' on ' + new Date(+P.getProperty('NEWS_LAST_AT')).toDateString() : 'never'));
  Logger.log(run ? 'In progress: v' + run.version + ', ' + run.sent + ' sent so far.' : 'Nothing in progress.');
  var inv = inviteParse_(P.getProperty('NEWS_INVITES')), done = inviteSent_(P);
  Logger.log('Invites: ' + inv.emails.length + ' pasted, ' + inv.emails.filter(function (e) { return done.s.indexOf(inviteHash_(P, e)) >= 0; }).length + ' of them sent. ' + done.s.length + ' sent in all. Joining the news list is ' + (inviteJoin_(P) ? 'on' : 'off') + '.');
  Logger.log('Gmail emails left today: ' + MailApp.getRemainingDailyQuota());
}

function newsReset() {
  var P = newsProps_();
  ['NEWS_LAST', 'NEWS_LAST_AT', 'NEWS_RUN', 'NEWS_DAY'].forEach(function (k) { P.deleteProperty(k); });
  Logger.log('News state cleared.');
}

// ---------------------------------------------------------------- sending

function newsLog_(out) { Logger.log(JSON.stringify(out)); return out; }

// Starts a send when allowed, or carries on with one in progress.
// Returns { state: 'nothing-new' | 'not-due' | 'paused' | 'done' | 'no-key', sent, left }.
function newsRun_(opt) {
  opt = opt || {};
  var P = newsProps_();
  if (!P.getProperty('NEWS_KEY')) return { state: 'no-key' };
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var run = newsJson_(P.getProperty('NEWS_RUN'));
    var log = newsChangelog_();
    if (!run) {
      var since = P.getProperty('NEWS_LAST') || '';
      var entries = newsSince_(log, since, Date.now());
      if (!entries.length) return { state: 'nothing-new' };
      if (opt.cadence) {
        var due = newsDue_(Date.now(), newsLaunch_(log), +P.getProperty('NEWS_LAST_AT') || 0);
        if (!due.due) return { state: 'not-due', next: new Date(due.next).toISOString() };
      }
      run = { from: since, version: entries[0].version, cursor: null, sent: 0, started: Date.now() };
      P.setProperty('NEWS_RUN', JSON.stringify(run));
    }
    // The same email every day of this send: versions after run.from, up to run.version.
    var plan = newsPlanFor_(log, run.from, run.version, run.started);
    var people = newsRecipients_();
    var todo = people.filter(function (r) { return newsAfter_(r, run.cursor); });
    var budget = newsBudget_(P);
    var sent = 0;
    for (var i = 0; i < todo.length && sent < budget; i++) {
      var r = todo[i];
      try {
        MailApp.sendEmail({ to: r.email, subject: plan.subject, name: 'Kaimon Math',
          htmlBody: renderNewsEmail_(plan.entries, { token: r.token, more: plan.more, first: plan.first }), body: newsText_(plan.entries, r.token, plan.first) });
      } catch (e) {
        console.error(e);
        if (/quota|limit|too many/i.test(String(e && e.message))) break; // try again tomorrow
      }
      sent++;
      run.sent++;
      run.cursor = { at: r.joined_at, token: r.token };
      newsSpend_(P, 1);
      P.setProperty('NEWS_RUN', JSON.stringify(run));
    }
    var left = people.filter(function (x) { return newsAfter_(x, run.cursor); }).length;
    if (!left) {
      P.setProperty('NEWS_LAST', run.version);
      P.setProperty('NEWS_LAST_AT', String(run.started));
      P.deleteProperty('NEWS_RUN');
      return { state: 'done', version: run.version, sent: sent, total: run.sent };
    }
    return { state: 'paused', version: run.version, sent: sent, left: left };
  } finally { lock.releaseLock(); }
}

// Emails this script may still send today.
function newsBudget_(P) {
  var day = Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyyMMdd');
  var d = newsJson_(P.getProperty('NEWS_DAY')) || {};
  var used = d.day === day ? d.n || 0 : 0;
  return Math.max(0, Math.min(NEWS_DAILY_MAX - used, MailApp.getRemainingDailyQuota() - NEWS_RESERVE));
}
function newsSpend_(P, n) {
  var day = Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyyMMdd');
  var d = newsJson_(P.getProperty('NEWS_DAY')) || {};
  P.setProperty('NEWS_DAY', JSON.stringify({ day: day, n: (d.day === day ? d.n || 0 : 0) + n }));
}

// Recipients come sorted by (joined_at, token). The cursor is the last one sent.
function newsAfter_(r, cursor) {
  if (!cursor) return true;
  if (r.joined_at !== cursor.at) return r.joined_at > cursor.at;
  return r.token > cursor.token;
}

// Weekly for the first 3 weeks after launch, then monthly. Before launch, monthly.
function newsDue_(now, launch, lastAt) {
  var weekly = launch && now >= launch && now < launch + NEWS_WEEKLY_DAYS * 86400000;
  var gap = (weekly ? 7 : 30) * 86400000;
  var next = lastAt ? lastAt + gap - 12 * 3600000 : now; // a little slack for the trigger time
  // Launch day itself always gets a "we launched" email.
  if (launch && now >= launch && lastAt && lastAt < launch) next = now;
  return { due: now >= next, next: next, every: weekly ? 'weekly' : 'monthly' };
}

function newsLaunch_(log) {
  var s = newsProps_().getProperty('NEWS_LAUNCH') || '';
  if (!s) { var l = (log || []).filter(function (e) { return e.version === '1.0.0'; })[0]; s = l ? l.date : ''; }
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], 8) : 0; // midnight in California
}

// ---------------------------------------------------------------- what goes in it

function newsPlan_(opt) {
  var log = newsChangelog_();
  var since = newsProps_().getProperty('NEWS_LAST') || '';
  var entries = newsSince_(log, since, Date.now());
  // A test always shows something: the last three updates.
  if (!entries.length && opt && opt.test) entries = log.slice(0, 3);
  var p = newsPlanFor_(log, since || null, null, null, entries);
  p.log = log;
  return p;
}

function newsPlanFor_(log, from, to, started, entries) {
  if (!entries) {
    entries = newsSince_(log, from || '', started || Date.now());
    if (to) entries = entries.filter(function (e) { return newsCmp_(e.version, to) <= 0; });
  }
  var subject = entries.length
    ? 'New in Kaimon Math: ' + entries[0].title + (entries.length > 1 ? ', and ' + (entries.length - 1) + ' more update' + (entries.length > 2 ? 's' : '') : '')
    : 'Kaimon Math news';
  // The very first email (nothing sent before): the top highlights and "lots more", no long list.
  var first = !from && entries.length > NEWS_FULL;
  if (first) subject = 'New in Kaimon Math: ' + entries[0].title + ', and lots more';
  var big = newsBig_(entries);
  if (big) subject = big.story.subject;
  return { entries: entries, subject: subject, first: first, more: first ? 0 : Math.max(0, entries.length - NEWS_FULL - NEWS_LIST) };
}

// The newest big release in this email that has a story, or null for the usual list.
function newsBig_(entries) {
  var e = entries.filter(function (x) { return x.big && newsStory_(x.version); })[0];
  return e ? { entry: e, story: newsStory_(e.version), others: entries.length - 1 } : null;
}

// Versions newer than `since`, newest first. With no `since` (the first email
// ever): the last NEWS_FIRST_DAYS days.
function newsSince_(log, since, now) {
  if (since) return log.filter(function (e) { return newsCmp_(e.version, since) > 0; });
  var cut = Utilities.formatDate(new Date(now - NEWS_FIRST_DAYS * 86400000), 'America/Los_Angeles', 'yyyy-MM-dd');
  return log.filter(function (e) { return String(e.date || '') >= cut; });
}

function newsCmp_(a, b) {
  var x = String(a).split('.'), y = String(b).split('.');
  for (var i = 0; i < Math.max(x.length, y.length); i++) {
    var d = (+x[i] || 0) - (+y[i] || 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

// The game's changelog (js/data/changelog.js) from the live site, newest first.
function newsChangelog_() {
  var res = UrlFetchApp.fetch(NEWS_CHANGELOG_URL + '?t=' + Date.now(), { muteHttpExceptions: true, followRedirects: true });
  if (res.getResponseCode() !== 200) throw new Error('Could not load the changelog (' + res.getResponseCode() + ').');
  return newsParseChangelog_(res.getContentText());
}

function newsParseChangelog_(src) {
  var at = src.indexOf('CHANGELOG');
  if (at < 0) throw new Error('No CHANGELOG in changelog.js');
  var i = src.indexOf('[', at);
  var out = newsReadValue_(src, i);
  if (!Array.isArray(out.value)) throw new Error('CHANGELOG is not a list');
  // Quiet releases (behind-the-scenes work, "quiet: true") never go in a news email.
  return out.value.filter(function (e) {
    return e && /^\d+\.\d+\.\d+$/.test(e.version) && typeof e.title === 'string' && !e.quiet;
  }).map(function (e) {
    return { version: e.version, date: String(e.date || ''), title: String(e.title), items: (Array.isArray(e.items) ? e.items : []).filter(function (x) { return typeof x === 'string'; }), big: e.big === true };
  }).sort(function (a, b) { return newsCmp_(b.version, a.version); });
}

// A small reader for the plain data in changelog.js (objects, lists, strings,
// numbers). It never runs the file as code.
function newsReadValue_(s, i) {
  function skip() {
    for (;;) {
      while (i < s.length && /\s/.test(s[i])) i++;
      if (s[i] === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; continue; }
      if (s[i] === '/' && s[i + 1] === '*') { i = s.indexOf('*/', i + 2); if (i < 0) throw new Error('bad comment'); i += 2; continue; }
      return;
    }
  }
  function str() {
    var q = s[i++], out = '';
    while (i < s.length && s[i] !== q) {
      var c = s[i++];
      if (c === '\\') {
        var n = s[i++];
        if (n === 'n') out += '\n'; else if (n === 't') out += '\t'; else if (n === 'r') out += '';
        else if (n === 'u') {
          if (s[i] === '{') { var e = s.indexOf('}', i); out += String.fromCodePoint(parseInt(s.slice(i + 1, e), 16)); i = e + 1; }
          else { out += String.fromCharCode(parseInt(s.slice(i, i + 4), 16)); i += 4; }
        } else if (n === 'x') { out += String.fromCharCode(parseInt(s.slice(i, i + 2), 16)); i += 2; }
        else if (n === '\n') { /* line continuation */ } else out += n;
      } else if (q === '`' && c === '$' && s[i] === '{') throw new Error('template values are not data');
      else out += c;
    }
    if (s[i] !== q) throw new Error('unclosed string');
    i++;
    return out;
  }
  function val() {
    skip();
    var c = s[i];
    if (c === '[') {
      i++; var arr = [];
      for (;;) { skip(); if (s[i] === ']') { i++; return arr; } arr.push(val()); skip(); if (s[i] === ',') i++; else if (s[i] !== ']') throw new Error('bad list at ' + i); }
    }
    if (c === '{') {
      i++; var obj = {};
      for (;;) {
        skip();
        if (s[i] === '}') { i++; return obj; }
        var key;
        if (s[i] === '"' || s[i] === "'") key = str();
        else { var m = /^[A-Za-z_$][\w$]*/.exec(s.slice(i, i + 64)); if (!m) throw new Error('bad key at ' + i); key = m[0]; i += key.length; }
        skip(); if (s[i] !== ':') throw new Error('expected : at ' + i); i++;
        var v = val();
        if (key !== '__proto__') obj[key] = v;
        skip(); if (s[i] === ',') i++; else if (s[i] !== '}') throw new Error('bad object at ' + i);
      }
    }
    if (c === '"' || c === "'" || c === '`') return str();
    var lit = /^(-?\d+(\.\d+)?|true|false|null)/.exec(s.slice(i, i + 32));
    if (!lit) throw new Error('unexpected value at ' + i);
    i += lit[0].length;
    return lit[0] === 'true' ? true : lit[0] === 'false' ? false : lit[0] === 'null' ? null : +lit[0];
  }
  var value = val();
  return { value: value, end: i };
}

// ---------------------------------------------------------------- Supabase

function newsRpc_(fn, args) {
  var res = UrlFetchApp.fetch(NEWS_SB_URL + '/rest/v1/rpc/' + fn, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { apikey: NEWS_SB_KEY }, payload: JSON.stringify(args),
  });
  if (res.getResponseCode() >= 300) throw new Error(fn + ' failed (' + res.getResponseCode() + '): ' + res.getContentText().slice(0, 200));
  return JSON.parse(res.getContentText() || 'null');
}

// Everyone on the news list: [{ email, token, joined_at }], sorted.
function newsRecipients_() {
  var key = newsProps_().getProperty('NEWS_KEY');
  if (!key) throw new Error('Add Script Property NEWS_KEY first (see the top of News.gs).');
  var rows = newsRpc_('news_recipients', { key: key }) || [];
  var seen = {};
  return rows.map(function (r) { return { email: newsEmail_(r.email), token: String(r.token || ''), joined_at: String(r.joined_at || '') }; })
    .filter(function (r) {
      if (!r.email || !/^[0-9a-f-]{36}$/i.test(r.token) || seen[r.email]) return false;
      seen[r.email] = 1;
      return true;
    })
    .sort(function (a, b) { return a.joined_at === b.joined_at ? (a.token < b.token ? -1 : 1) : (a.joined_at < b.joined_at ? -1 : 1); });
}

// ---------------------------------------------------------------- the email

function newsEsc_(s) {
  return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
}
function newsEmail_(s) {
  s = String(s || '').trim().toLowerCase();
  return s.length <= 254 && /^[^\s@,;:<>()"'\\]+@[^\s@,;:<>()"'\\]+\.[a-z]{2,}$/.test(s) ? s : '';
}
function newsDate_(d) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || '');
  if (!m) return '';
  return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m[2] - 1] + ' ' + (+m[3]);
}
function newsBtn_(href, label, bg, fg) {
  return '<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="border-collapse:separate;margin:0 auto;"><tr><td align="center" style="background:' + bg + ';border:3px solid ' + N_INK + ';border-radius:18px;box-shadow:0 4px 0 ' + N_INK + ';">'
    + '<a href="' + newsEsc_(href) + '" style="display:inline-block;padding:14px 30px;font-family:' + N_FONT + ';font-size:19px;font-weight:700;color:' + fg + ';text-decoration:none;">' + label + '</a></td></tr></table>';
}
function newsCard_(inner, opt) {
  opt = opt || {};
  return '<tr><td style="padding:16px 0 0 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background:' + (opt.bg || '#FFFFFF') + ';border:3px solid ' + N_INK + ';border-radius:22px;">'
    + '<tr><td class="np" style="padding:' + (opt.pad || '20px 22px') + ';font-family:' + N_FONT + ';color:' + N_INK + ';">' + inner + '</td></tr></table></td></tr>';
}
function newsPill_(text, bg, fg) {
  return '<span style="display:inline-block;padding:2px 10px;border:2px solid ' + N_INK + ';border-radius:99px;background:' + bg + ';color:' + fg + ';font-family:' + N_FONT + ';font-size:13px;font-weight:700;line-height:18px;white-space:nowrap;">' + text + '</span>';
}

// entries: newest first. opt: { token, more, first, test, base, playUrl }
// first: the very first news email. It shows the top highlights and "lots more", not a long list.
function renderNewsEmail_(entries, opt) {
  opt = opt || {};
  var big = newsBig_(entries);
  if (big) return renderBigNews_(big, opt);
  var img = opt.base || NEWS_IMG, play = opt.playUrl || NEWS_PLAY;
  var unsub = NEWS_UNSUB + encodeURIComponent(opt.token || '');
  var full = entries.slice(0, NEWS_FULL), listed = opt.first ? [] : entries.slice(NEWS_FULL, NEWS_FULL + NEWS_LIST);
  var newest = entries[0] || { version: '', title: '' };
  var oldest = entries[entries.length - 1] || newest;
  var rows = [];

  rows.push('<tr><td style="padding:0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background:#FFFFFF;border:3px solid ' + N_INK + ';border-radius:24px;">'
    + '<tr><td style="padding:0;line-height:0;font-size:0;"><a href="' + newsEsc_(play) + '"><img src="' + img + 'header-news.jpg" width="594" alt="Kaimon Math news" style="display:block;width:100%;max-width:594px;height:auto;border:0;border-radius:21px 21px 0 0;"></a></td></tr>'
    + '<tr><td class="np" style="padding:20px 24px 22px 24px;border-top:3px solid ' + N_INK + ';font-family:' + N_FONT + ';color:' + N_INK + ';">'
    + '<div style="font-size:13px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:' + N_BLUE + ';line-height:18px;">' + (opt.test ? 'Test &middot; ' : '') + 'What\u2019s new &middot; v' + newsEsc_(newest.version) + '</div>'
    + '<div style="font-size:30px;font-weight:700;line-height:36px;margin:4px 0 6px 0;">New in Kaimon Math</div>'
    + '<div style="font-size:17px;line-height:25px;color:' + N_INK2 + ';">'
    + (opt.first ? 'Here are the newest updates, and there are lots more.' : entries.length > 1 ? entries.length + ' updates since our last note, from v' + newsEsc_(oldest.version) + ' to v' + newsEsc_(newest.version) + '.' : 'One new update.')
    + ' The game updates by itself: just open it and the new version loads.</div>'
    + '</td></tr></table></td></tr>');

  full.forEach(function (e, n) {
    var items = e.items.slice(0, NEWS_ITEMS).map(function (x) {
      return '<tr><td width="22" valign="top" style="padding:3px 0 6px 0;"><div style="width:10px;height:10px;margin-top:6px;border-radius:50%;background:' + N_SUN + ';border:2px solid ' + N_INK + ';"></div></td>'
        + '<td valign="top" style="padding:0 0 8px 0;font-family:' + N_FONT + ';font-size:16px;line-height:23px;color:' + N_INK + ';">' + newsEsc_(x) + '</td></tr>';
    }).join('');
    var extra = e.items.length > NEWS_ITEMS ? '<div style="font-size:14px;color:' + N_INK2 + ';padding-left:22px;">And ' + (e.items.length - NEWS_ITEMS) + ' more small change' + (e.items.length - NEWS_ITEMS > 1 ? 's' : '') + '.</div>' : '';
    rows.push(newsCard_(
      '<div style="padding-bottom:6px;">' + newsPill_('v' + newsEsc_(e.version), n === 0 ? N_SUN : '#EEF2F8', N_INK) + (e.date ? ' <span style="font-size:14px;color:' + N_INK2 + ';padding-left:6px;">' + newsDate_(e.date) + '</span>' : '') + '</div>'
      + '<div style="font-size:22px;font-weight:700;line-height:28px;padding:4px 0 10px 0;">' + newsEsc_(e.title) + '</div>'
      + (items ? '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' + items + '</table>' : '') + extra,
      { bg: n === 0 ? '#FFFFFF' : '#FBFDFF' }));
  });

  if (listed.length) {
    var li = listed.map(function (e) {
      return '<tr><td width="70" valign="top" style="padding:4px 10px 4px 0;font-family:' + N_FONT + ';font-size:14px;font-weight:700;color:' + N_INK2 + ';white-space:nowrap;">v' + newsEsc_(e.version) + '</td>'
        + '<td valign="top" style="padding:4px 0;font-family:' + N_FONT + ';font-size:16px;line-height:22px;color:' + N_INK + ';">' + newsEsc_(e.title) + '</td></tr>';
    }).join('');
    var more = opt.more ? '<div style="font-size:14px;color:' + N_INK2 + ';padding-top:8px;">Plus ' + opt.more + ' more. See them all in the game under Grown-ups, What\u2019s new.</div>' : '';
    rows.push(newsCard_('<div style="font-size:19px;font-weight:700;line-height:24px;padding-bottom:8px;">More updates</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' + li + '</table>' + more, { bg: '#F4FAFF' }));
  }

  if (opt.first && entries.length > full.length) {
    rows.push(newsCard_('<div style="font-size:19px;font-weight:700;line-height:24px;">And lots more</div>'
      + '<div style="font-size:16px;line-height:23px;color:' + N_INK2 + ';padding-top:4px;">New Kaimon, battles, sounds and fixes. See every update in the game under Grown-ups, What\u2019s new.</div>', { bg: '#F4FAFF' }));
  }
  rows.push('<tr><td align="center" style="padding:24px 0 6px 0;">' + newsBtn_(play, 'Play Kaimon Math', N_CORAL, '#FFFFFF') + '</td></tr>');

  newsFooter_(rows, unsub, play);

  return newsShell_('New in Kaimon Math', newest.title ? newest.title + (opt.first ? ', and lots more.' : entries.length > 1 ? ' and ' + (entries.length - 1) + ' more updates.' : '.') : '', rows.join(''));
}

// Why they get it, the Unsubscribe button and the privacy link: the same in every news email.
// why: the reason, when they did not sign up themselves.
function newsFooter_(rows, unsub, play, why) {
  rows.push('<tr><td align="center" class="np" style="padding:22px 20px 6px 20px;font-family:' + N_FONT + ';font-size:14px;line-height:21px;color:' + N_INK2 + ';">'
    + (why || 'You get this because you turned on ' + SAVE_NAME + ' in Kaimon Math and kept news emails on.') + '</td></tr>');
  rows.push('<tr><td align="center" style="padding:10px 0 4px 0;">'
    + '<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="border-collapse:separate;margin:0 auto;"><tr><td align="center" style="background:#FFFFFF;border:2px solid ' + N_INK + ';border-radius:14px;">'
    + '<a href="' + newsEsc_(unsub) + '" style="display:inline-block;padding:9px 20px;font-family:' + N_FONT + ';font-size:15px;font-weight:700;color:' + N_INK + ';text-decoration:none;">Unsubscribe</a></td></tr></table></td></tr>');
  rows.push('<tr><td align="center" style="padding:10px 16px 8px 16px;font-family:' + N_FONT + ';font-size:13px;line-height:19px;color:' + N_INK2 + ';">'
    + 'Or turn off news emails in the game\u2019s Grown-ups area.<br><a href="' + NEWS_APP + 'privacy.html" style="color:' + N_INK2 + ';">Privacy</a> &middot; <a href="' + newsEsc_(play) + '" style="color:' + N_INK2 + ';">brwilliams88.github.io/kaimon-multiply</a></td></tr>');
}

function newsText_(entries, token, first) {
  var big = newsBig_(entries);
  if (big) return bigNewsText_(big, token);
  var L = ['New in Kaimon Math', ''];
  entries.slice(0, first ? NEWS_FULL : NEWS_FULL + NEWS_LIST).forEach(function (e) {
    L.push('v' + e.version + ': ' + e.title);
    entries.indexOf(e) < NEWS_FULL && e.items.slice(0, NEWS_ITEMS).forEach(function (x) { L.push('  - ' + x); });
  });
  if (first && entries.length > NEWS_FULL) L.push('', 'And lots more. See every update in the game under Grown-ups, What\u2019s new.');
  L.push('', 'Play: ' + NEWS_PLAY, '', 'Unsubscribe: ' + NEWS_UNSUB + encodeURIComponent(token || ''));
  return L.join('\n');
}

// systemFonts: leave the web font out.
function newsShell_(title, preheader, rows, systemFonts) {
  return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>' + newsEsc_(title) + '</title>'
    + (systemFonts ? '' : '<link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&display=swap" rel="stylesheet">')
    + '<style>body{margin:0;padding:0;background:' + N_SKY + ';}a{color:' + N_INK + ';}'
    + '@media (max-width:620px){.nwrap{padding:12px 8px!important;}.np{padding-left:16px!important;padding-right:16px!important;}.nstat{display:inline-block!important;width:50%!important;box-sizing:border-box;padding-bottom:8px!important;}}' + (systemFonts ? '@media (max-width:480px){.nh1{font-size:27px!important;line-height:33px!important;}}' : '') + '</style></head>'
    + '<body style="margin:0;padding:0;background:' + N_SKY + ';">'
    + '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:' + N_SKY + ';">' + newsEsc_(preheader) + '&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:' + N_SKY + ';"><tr><td class="nwrap" align="center" style="padding:24px 12px;">'
    + '<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">' + rows + '</table>'
    + '</td></tr></table></body></html>';
}

// ---------------------------------------------------------------- big releases

// The story of a big release, by version. To make one for a later release: mark its
// changelog entry "big: true", add its words here, and put its pictures (JPG or PNG,
// 1200 px wide, under 150 KB) in assets/email/<dir>. Plain text only: it is escaped,
// except **bold**. A typed division sign can read as a plus, so spell it out.
function newsStory_(version) {
  if (version === '2.0.0') return {
    dir: 'news-2.0/',
    subject: 'Kaimon Multiply grew up. Meet Kaimon Math',
    preheader: 'Kaimon can divide now: a new land and 50 new Kaimon.',
    eyebrow: 'Merry Christmas from Kai and Blair',
    title: 'Kaimon Multiply is now Kaimon Math!',
    hero: { img: 'hero-xmas.jpg', alt: 'Kaimon Math. On a snowy Christmas morning Kai opens a big present. Two little lands rise out of it with a times sign and a divide sign, while three Kaimon cheer beside a Christmas tree.' },
    lead: ['Our Christmas present to you: a whole new land for dividing, 50 new Kaimon, a rival, play together on two devices, and a secret island.',
      'Everything your kid earned is **still there**: every trainer, every Kaimon, every badge.'],
    button: 'Play Kaimon Math',
    why: { title: 'Why I made it', text: [
      'Kids who finish their times tables need division next. It comes easiest when it is tied to the facts they already know. If you know 6 times 7 is 42, you are most of the way to 42 divided by 6.',
      'That is what the new land, Dividia, is for. (Division was one of Maxwell\u2019s ideas. Good one, Maxwell.)',
      'The game still works the same way. Answer cards, catch Kaimon, earn badges. In a battle, every move is an answer.'] },
    newTitle: 'What\u2019s new',
    blocks: [
      { img: 'lands.jpg', alt: 'The new world map: green Multara on the left, the ten islands of Dividia on the right, with a bridge and a ferry between them.', title: 'A new land, all about dividing',
        text: ['Dividia has ten islands, ten gyms and ten new badges, and it is open from day one. Multara, the times tables land, is right next door.',
          'Answer a card to pay the fare on the S.S. Equals and win fair winds. Skip it and you row across, slowly.'],
        aside: { img: 'nozomi.png', alt: 'Nozomi in swim goggles and orange floaties.', text: 'Little Leader Nozomi is back, too. She wants to learn to swim, and your kid is the coach.' } },
      { img: 'kaimon.jpg', alt: 'Eleven of the new Kaimon in a meadow, with a pizza dinosaur, a bee, a clover horse and a kitten that splits in two.', title: '50 new Kaimon, 110 in all',
        text: ['A kitten that splits in two. A dinosaur with a pizza for a frill. And one very rare Kaimon that nobody has met yet. Some were drawn by real kids:'],
        img2: { img: 'drawings.jpg', alt: 'Three kids\u2019 drawings, each above the Kaimon it became: Slip-o-croc by Maxwell, Mega Octobuddy by Sebby and Mossyshark by Kai.' },
        caption: 'Slip-o-croc by Maxwell, Mega Octobuddy by Sebby and Mossyshark by Kai.' },
      { img: 'battle.jpg', alt: 'Maxbetter gives a thumbs up, Seb-Bee cheers in his bee hoodie, and a Kaimon splits into three copies.', title: 'A rival, a Honey Gym and Split Strike',
        text: ['Maxbetter gets better every time you meet him. His little brother Seb-Bee runs the Honey Gym.',
          'Get 3 right in Dividia and your Kaimon splits into copies that attack together. A real final battle waits at Boss Papa\u2019s second gym.'] },
      { img: 'devices.jpg', alt: 'Two tablets side by side, each with its own trainer and Kaimon.', title: 'Play together on two devices',
        text: ['Open Times Two (Share Two in Dividia), tap Two devices, get a code and tap **Send to a friend**. They tap the link and join, from the same room or far away. No chat, and no way to meet strangers.'] },
      { img: 'island.jpg', alt: 'A sunset beach with a big X in the sand, a glowing cave, and Captain Al Gebra, an old treasure hunter with a white mustache.', title: 'And a secret island',
        text: ['Beat Boss Papa in both lands and something far off comes out of the fog. Captain Al Gebra is waiting on the Isle of X with a first taste of real algebra.',
          'I won\u2019t say what is at the bottom of the cave.'] },
    ],
    tryIt: { title: 'Three fun things to try first', list: [
      'Walk across the Missing Number Bridge by finding the hiding numbers.',
      'Open a card in your Kaidex. Tilt it, then flip it over.',
      'Tap **Drawn by kids** in the Kaidex to see the real drawings.'] },
    grownups: { title: 'For grown-ups', rows: [
      { img: 'family-save.png', title: SAVE_NAME, text: ['A cloud backup of your kid\u2019s progress, tied to your email. Lost tablet or new phone? Restore it and keep playing. If you got this email, it is on already. Check in Grown-ups that every kid says **Backed up**.',
        'I use your email to sign you in, keep the backup, and send the weekly report and news like this if you leave them on. It is never shared or sold.'],
        invite: ['A cloud backup of your kid\u2019s progress, tied to your email. Lost tablet or new phone? Restore it and keep playing. It takes about a minute: open Grown-ups, then the Family tab.',
          'If you turn it on, I use your email to sign you in, keep the backup, and send the weekly report and news if you leave them on. It is never shared or sold.'] },
      { img: 'report.png', title: 'A better weekly report', text: ['What is getting stronger and what to work on next, in both lands. It comes on Sundays, only after a week with play. The on and off switch is in Grown-ups.'] },
      { img: 'drawing.png', title: 'Send your Kaimon', text: ['Does your kid draw their own? Send it to me from Grown-ups, on the Help tab. Some may join the game, with the drawing and a first name on the card, and only with your OK.'] },
    ] },
    watch: { title: 'What to expect when you update', rows: [
      { title: 'It updates by itself.', text: 'Open the game with internet and give it a minute. The new version loads on its own.' },
      { title: 'A short welcome comes first.', text: 'Trainers who have played before get a quick tour from Teacher K. They can skip it.' },
      { title: 'There is a new icon.', img: 'icon.png', alt: 'The new icon: Kaizo hugging a blue ball.', text: 'It still says Kaimon under it, and the old icon keeps working, so you don\u2019t have to do anything. Android phones and computers usually swap it by themselves. An iPhone or iPad keeps the old one unless you add the game again.' },
      { title: 'Where is Grown-ups?', text: 'Tap Menu on the map, then Grown-ups. Forgot the PIN? Use your email or wait a day to set a new one. Nothing is lost.' },
    ], care: { title: 'Please don\u2019t remove the old app first', text: ['Taking Kaimon off a Home Screen erases everything saved only on that device. Back up with ' + SAVE_NAME + ' **before** you remove it.',
      'Want the new icon on an iPhone or iPad? In the app, go to Grown-ups, Help, **New icon help**. It checks that every trainer is safe, then shows the steps. Add the new one first and remove the old one last.'] } },
    thanks: { title: 'Thank you', text: ['To Kai, Maxwell and Sebby, who drew some of these Kaimon. And to you, for letting your kid play a game a dad makes for his son.',
      'If something is broken, confusing or great, just reply to this email.'], sign: 'Blair (Kai\u2019s dad)' },
  };
  return null;
}

function bigP_(text, opt) {
  opt = opt || {};
  return '<p style="margin:0;padding:' + (opt.pad || '0 0 10px 0') + ';font-family:' + N_FONT + ';font-size:' + (opt.size || 17) + 'px;line-height:' + Math.round((opt.size || 17) * 1.5) + 'px;color:' + (opt.color || N_INK) + ';">'
    + newsEsc_(text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/Seb-Bee/g, '<span style="white-space:nowrap;">Seb-Bee</span>') + '</p>';
}
function bigH_(text, size) {
  return '<h2 style="margin:0;padding:0 0 8px 0;font-family:' + N_FONT + ';font-size:' + (size || 24) + 'px;line-height:' + Math.round((size || 24) * 1.25) + 'px;font-weight:700;color:' + N_INK + ';">' + newsEsc_(text) + '</h2>';
}
// A wide picture. The alt text is styled too, for mail apps that hide pictures.
function bigImg_(base, pic, round) {
  return '<img src="' + base + pic.img + '" width="594" alt="' + newsEsc_(pic.alt) + '" style="display:block;width:100%;max-width:594px;height:auto;border:0;border-radius:' + round + ';font-family:' + N_FONT + ';font-size:15px;line-height:22px;color:' + N_INK + ';">';
}
// A white card with an optional picture across its top.
function bigCard_(pic, inner, opt) {
  opt = opt || {};
  var bg = opt.bg || '#FFFFFF';
  return '<tr><td style="padding:' + (opt.top === undefined ? 18 : opt.top) + 'px 0 0 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="' + bg + '" style="border-collapse:separate;background:' + bg + ';border:3px solid ' + N_INK + ';border-radius:24px;">'
    + (pic ? '<tr><td style="padding:0;border-bottom:3px solid ' + N_INK + ';">' + pic + '</td></tr>' : '')
    + '<tr><td class="np" style="padding:20px 24px 14px 24px;font-family:' + N_FONT + ';color:' + N_INK + ';">' + inner + '</td></tr></table></td></tr>';
}
function bigRow_(left, width, inner) {
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td width="' + width + '" valign="top" style="width:' + width + 'px;padding:2px 14px 8px 0;">' + left + '</td><td valign="top" style="padding:0 0 8px 0;">' + inner + '</td></tr></table>';
}

// big: from newsBig_. opt: the same as renderNewsEmail_ ({ token, test, base, playUrl }).
function renderBigNews_(big, opt) {
  var s = big.story, img = (opt.base || NEWS_IMG) + s.dir, play = opt.playUrl || NEWS_PLAY_BIG;
  var top = '21px 21px 0 0', rows = [];
  var ps = function (list, o) { return list.map(function (t) { return bigP_(t, o); }).join(''); };
  var link = function (html) { return '<a href="' + newsEsc_(play) + '" style="text-decoration:none;color:' + N_INK + ';">' + html + '</a>'; };
  var btn = function () { return newsBtn_(play, newsEsc_(s.button), '#D6402B', '#FFFFFF'); };
  var small = function (pic, w) { return '<img src="' + img + pic.img + '" width="' + w + '" height="' + w + '" alt="' + newsEsc_(pic.alt || '') + '" style="display:block;border:0;width:' + w + 'px;height:' + w + 'px;">'; };

  if (opt.invite) rows.push('<tr><td class="np" align="center" style="padding:2px 24px 16px 24px;">' + bigP_(opt.invite === 'join' ? INVITE_TOP_JOIN : INVITE_TOP, { pad: '0' }) + '</td></tr>');
  rows.push(bigCard_(link(bigImg_(img, s.hero, top)),
    '<div style="font-size:14px;font-weight:700;line-height:20px;color:#1D5FC4;">' + (opt.test ? 'Test &middot; ' : '') + newsEsc_(s.eyebrow) + '</div>'
    + '<h1 class="nh1" style="margin:0;padding:2px 0 8px 0;font-family:' + N_FONT + ';font-size:32px;line-height:38px;font-weight:700;color:' + N_INK + ';">' + newsEsc_(s.title) + '</h1>'
    + ps(s.lead, { size: 18 }) + '<div style="padding:8px 0 12px 0;">' + btn() + '</div>', { top: 0 }));
  rows.push(bigCard_('', bigH_(s.why.title) + ps(s.why.text)));

  rows.push('<tr><td class="np" style="padding:30px 24px 0 24px;">' + bigH_(s.newTitle, 28) + '</td></tr>');
  s.blocks.forEach(function (b, i) {
    rows.push(bigCard_(bigImg_(img, b, top), bigH_(b.title) + ps(b.text) + (b.aside ? bigRow_(small(b.aside, 76), 76, bigP_(b.aside.text, { pad: '8px 0 2px 0' })) : '')
      + (b.img2 ? '<div style="padding:4px 0 8px 0;">' + bigImg_(img, b.img2, '12px') + '</div>' + bigP_(b.caption, { size: 15, color: N_INK2 }) : ''), { top: i ? 18 : 6 }));
  });
  rows.push(bigCard_('', bigH_(s.tryIt.title) + s.tryIt.list.map(function (t, i) {
    return bigRow_('<div style="width:28px;height:28px;border:2px solid ' + N_INK + ';border-radius:16px;background:#FFFFFF;text-align:center;font-family:' + N_FONT + ';font-size:16px;font-weight:700;line-height:28px;color:' + N_INK + ';">' + (i + 1) + '</div>', 32, bigP_(t, { pad: '4px 0 2px 0' }));
  }).join(''), { bg: '#FFE58A' }));

  // For grown-ups: calmer, with small pictures. row.invite: the words for someone who may not have saved yet.
  rows.push(bigCard_('', bigH_(s.grownups.title, 28) + s.grownups.rows.map(function (r) {
    return bigRow_(small(r, 52), 52, bigH_(r.title, 20) + ps(opt.invite && r.invite || r.text, { size: 16 }));
  }).join('')));
  rows.push(bigCard_('', bigH_(s.watch.title) + s.watch.rows.map(function (r) {
    var words = bigP_('**' + r.title + '** ' + r.text, { size: 16 });
    return r.img ? bigRow_(small(r, 72), 72, words) : words;
  }).join('')
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFE9E2" style="border-collapse:separate;background:#FFE9E2;border:2px solid ' + N_INK + ';border-radius:16px;margin:6px 0 10px 0;"><tr><td style="padding:14px 16px 6px 16px;">'
    + bigH_(s.watch.care.title, 19) + ps(s.watch.care.text, { size: 16 }) + '</td></tr></table>'));

  rows.push(bigCard_('', bigH_(s.thanks.title) + ps(s.thanks.text) + bigP_('**' + s.thanks.sign + '**')));
  rows.push('<tr><td align="center" style="padding:26px 0 4px 0;">' + btn() + '</td></tr>');
  if (big.others) rows.push('<tr><td align="center" class="np" style="padding:18px 20px 0 20px;">' + bigP_(bigOthers_(big), { size: 14, color: N_INK2 }) + '</td></tr>');
  if (opt.invite === 'once') {
    rows.push('<tr><td align="center" class="np" style="padding:22px 20px 0 20px;">' + inviteEnd_().map(function (t) { return bigP_(t, { size: 14, color: N_INK2 }); }).join('')
      + '<p style="margin:0;padding:2px 0 8px 0;font-family:' + N_FONT + ';font-size:13px;line-height:19px;"><a href="' + NEWS_APP + 'privacy.html" style="color:' + N_INK2 + ';">Privacy</a></p></td></tr>');
  } else newsFooter_(rows, NEWS_UNSUB + encodeURIComponent(opt.token || ''), play, opt.invite ? INVITE_JOIN : '');
  return newsShell_(s.title, s.preheader, rows.join(''), true);
}

function bigOthers_(big) {
  return 'This email also covers ' + big.others + ' smaller update' + (big.others > 1 ? 's' : '') + '. See them all in the game under Grown-ups, What\u2019s new.';
}

function bigNewsText_(big, token, invite) {
  var s = big.story, L = [];
  var add = function (t) { L.push(t.replace(/\*\*/g, '')); };
  var part = function (title, list) { L.push('', title.toUpperCase(), ''); list.forEach(function (t, i) { if (i) L.push(''); add(t); }); };
  if (invite) L.push(invite === 'join' ? INVITE_TOP_JOIN : INVITE_TOP, '');
  add(s.title); L.push(''); s.lead.forEach(add);
  L.push('', s.button + ': ' + NEWS_PLAY_BIG);
  part(s.why.title, s.why.text);
  part(s.newTitle, s.blocks.map(function (b) { return b.title + '\n' + b.text.join(' ') + (b.aside ? ' ' + b.aside.text : '') + (b.caption ? ' ' + b.caption : ''); }));
  part(s.tryIt.title, [s.tryIt.list.map(function (t, i) { return (i + 1) + '. ' + t; }).join('\n')]);
  part(s.grownups.title, s.grownups.rows.map(function (r) { return r.title + '\n' + (invite && r.invite || r.text).join(' '); }));
  part(s.watch.title, s.watch.rows.map(function (r) { return r.title + ' ' + r.text; }).concat([s.watch.care.title + '\n' + s.watch.care.text.join(' ')]));
  part(s.thanks.title, s.thanks.text.concat([s.thanks.sign]));
  L.push('', s.button + ': ' + NEWS_PLAY_BIG);
  if (big.others) L.push('', bigOthers_(big));
  if (invite === 'once') return L.concat([''], inviteEnd_()).join('\n');
  L.push('', invite ? INVITE_JOIN : 'You get this because you turned on ' + SAVE_NAME + ' in Kaimon Math and kept news emails on.', 'Unsubscribe: ' + NEWS_UNSUB + encodeURIComponent(token || ''));
  return L.join('\n');
}

// ---------------------------------------------------------------- one-time invites

// Every address in a messy paste: one per line, commas, semicolons, spaces, "Name <a@b.c>".
// bad: things with an @ that are not an address. none: entries with no address at all.
function inviteParse_(raw) {
  var out = { emails: [], bad: [], twice: 0, none: 0 }, seen = {};
  String(raw || '').split(/[\n\r,;]+/).forEach(function (part) {
    if (!part.trim()) return;
    var words = part.split(/[\s<>()\[\]"]+/).filter(function (w) { return w.indexOf('@') >= 0; });
    if (!words.length) out.none++;
    words.forEach(function (w) {
      var e = newsEmail_(w.replace(/^mailto:/i, '').replace(/^'+|['.:]+$/g, ''));
      if (!e) out.bad.push(w);
      else if (seen[e]) out.twice++;
      else { seen[e] = 1; out.emails.push(e); }
    });
  });
  return out;
}
// b***@gmail.com: all that ever goes in a log.
function inviteMask_(e) {
  var at = String(e).lastIndexOf('@');
  return at < 1 ? '***' : e.charAt(0) + '***' + e.slice(at);
}
function inviteJoin_(P) { return /^yes$/i.test(String(P.getProperty('NEWS_INVITES_JOIN') || '').trim()); }

// Who got one, as short salted hashes. s: sent. p: put on the news list, email not sent yet.
function inviteSent_(P) {
  var x = newsJson_(P.getProperty('NEWS_INVITES_SENT')) || {};
  return { s: x.s || [], p: x.p || [] };
}
// One Gmail inbox can be written many ways (dots, +tags). Only for telling people apart: mail
// always goes to the address as it was pasted.
function inviteKey_(e) {
  var m = /^([^@]+)@(gmail|googlemail)\.com$/.exec(e);
  return m ? m[1].split('+')[0].replace(/\./g, '') + '@gmail.com' : e;
}
function inviteHash_(P, e) {
  var salt = P.getProperty('NEWS_INVITES_SALT');
  if (!salt) return ''; // nothing was ever sent
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + inviteKey_(e)).slice(0, 6)
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

// The email: the newest big release on the live site. Null until it is published.
function invitePlan_() {
  var entry = newsChangelog_().filter(function (e) { return e.big && newsStory_(e.version); })[0];
  return entry ? { entry: entry, story: newsStory_(entry.version), others: 0 } : null;
}

// Who would get one now, and why the others don't.
function inviteList_(P) {
  var got = inviteParse_(P.getProperty('NEWS_INVITES')), done = inviteSent_(P), on = {}, seen = {}, skip = [], todo = [];
  var people = newsRecipients_();
  // A wrong NEWS_KEY looks like an empty list, and then nobody could be skipped.
  if (!people.length) throw new Error('The news list came back empty. Check NEWS_KEY before sending invites.');
  people.forEach(function (r) { on[inviteKey_(r.email)] = r.token; });
  got.emails.forEach(function (e) {
    var h = inviteHash_(P, e), k = inviteKey_(e), first = !seen[k];
    seen[k] = 1;
    if (!first) skip.push([e, 'the same inbox as another one here']);
    else if (h && done.s.indexOf(h) >= 0) skip.push([e, 'already got one']);
    else if (on[k] && done.p.indexOf(h) < 0) skip.push([e, 'on the news list, so sendNews covers it']);
    else todo.push({ email: e, token: on[k] || '' });
  });
  got.bad.forEach(function (w) { skip.push([w, 'not an email address']); });
  return { todo: todo, skip: skip, twice: got.twice, none: got.none };
}

// Invites always wait for sendNews to finish. Anyone invited before that who joins the news list
// (invited onto it, or by saving with an email) would get the email twice.
function inviteWaits_(P, big) {
  return !!(P.getProperty('NEWS_RUN') || newsCmp_(P.getProperty('NEWS_LAST') || '0', big.entry.version) < 0);
}

function previewNewsInvites() {
  var P = newsProps_(), big = invitePlan_(), L = inviteList_(P);
  Logger.log(big ? 'Would send "' + big.story.subject + '" once to ' + L.todo.length + ' people. Room for ' + newsBudget_(P) + ' more emails today.' : 'The big release is not on the live site yet, so sendNewsInvites would refuse.');
  L.todo.forEach(function (r) { Logger.log('  send: ' + inviteMask_(r.email)); });
  L.skip.forEach(function (x) { Logger.log('  skip: ' + inviteMask_(x[0]) + ' (' + x[1] + ')'); });
  if (L.twice) Logger.log('  ' + L.twice + ' pasted more than once.');
  if (L.none) Logger.log('  ' + L.none + ' with no email address in it.');
  Logger.log('Joining the news list is ' + (inviteJoin_(P) ? 'ON: they stay on it until they unsubscribe. Anyone who opted out before is skipped when sending.' : 'off: one note each, and nothing after it.'));
  if (big && inviteWaits_(P, big)) Logger.log('NOT YET: run sendNews first and let it finish. Until then sendNewsInvites refuses, so nobody gets two copies.');
  return { send: L.todo.length, skip: L.skip.length };
}

function inviteMail_(big, r, join, test) {
  var opt = { invite: join ? 'join' : 'once', token: r.token, test: test };
  return { to: r.email, subject: (test ? '[Test] ' : '') + big.story.subject, name: 'Kaimon Math', htmlBody: renderBigNews_(big, opt), body: bigNewsText_(big, r.token, opt.invite) };
}

function sendNewsInviteTest(to) {
  var P = newsProps_();
  to = newsEmail_(to || P.getProperty('FEEDBACK_TO') || '');
  if (!to) throw new Error('Add Script Property FEEDBACK_TO first, or pass an address.');
  var big = invitePlan_();
  if (!big) throw new Error('The big release is not on the live site yet.');
  MailApp.sendEmail(inviteMail_(big, { email: to, token: '00000000-0000-0000-0000-000000000000' }, inviteJoin_(P), true));
  Logger.log('Sent a test invite to ' + inviteMask_(to) + '.');
}

// Returns { state: 'done' | 'paused' | 'not-ready' | 'send-news-first' | 'by-hand-only', sent, left, failed, skipped }.
function sendNewsInvites(e) {
  if (e && e.triggerUid) return newsLog_({ state: 'by-hand-only' }); // a trigger passes its own event
  var P = newsProps_(), lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var big = invitePlan_(), join = inviteJoin_(P);
    if (!big) return newsLog_({ state: 'not-ready' });
    if (inviteWaits_(P, big)) return newsLog_({ state: 'send-news-first' });
    if (!P.getProperty('NEWS_INVITES_SALT')) P.setProperty('NEWS_INVITES_SALT', Utilities.getUuid());
    var todo = inviteList_(P).todo, budget = newsBudget_(P), done = inviteSent_(P), sent = 0, failed = 0, skipped = 0;
    var keep = function () { P.setProperty('NEWS_INVITES_SENT', JSON.stringify(done)); };
    for (var i = 0; i < todo.length && sent < budget; i++) {
      var r = todo[i], h = inviteHash_(P, r.email);
      if (join && !r.token) {
        done.p.push(h); keep();
        r.token = String(newsRpc_('news_add', { key: P.getProperty('NEWS_KEY'), address: r.email }) || '');
        if (!/^[0-9a-f-]{36}$/i.test(r.token)) { // said no before: no email at all, not even a one-time note
          done.p = done.p.filter(function (x) { return x !== h; }); keep();
          skipped++;
          Logger.log('  skip: ' + inviteMask_(r.email) + ' (opted out before, or the list would not take it)');
          continue;
        }
      }
      // Written down before it goes: if the script is cut off here, nobody gets it twice.
      done.s.push(h); keep();
      try { MailApp.sendEmail(inviteMail_(big, r, join)); } catch (err) {
        done.s.pop(); keep();
        if (/quota|limit|too many/i.test(String(err && err.message))) break; // run it again tomorrow
        failed++;
        Logger.log('Could not send to ' + inviteMask_(r.email) + '.');
        continue;
      }
      done.p = done.p.filter(function (x) { return x !== h; }); keep();
      sent++;
      newsSpend_(P, 1);
    }
    var left = todo.length - sent - failed - skipped;
    return newsLog_({ state: left ? 'paused' : 'done', sent: sent, left: left, failed: failed, skipped: skipped });
  } finally { lock.releaseLock(); }
}

function clearNewsInvites() {
  newsProps_().deleteProperty('NEWS_INVITES');
  Logger.log('The pasted addresses are deleted.');
}

// The words that differ from the news email.
var INVITE_TOP = 'I\u2019m sending you this once because I think your family plays Kaimon.';
var INVITE_TOP_JOIN = 'I added you to the Kaimon news list because I think your family plays. The Unsubscribe button at the bottom takes you off.';
var INVITE_JOIN = 'Blair added you because he thinks your family plays Kaimon.';
function inviteEnd_() {
  return ['This is a one-time note from Blair. You are not on a list and won\u2019t get another. Want the news emails? In the game, open Grown-ups, turn on ' + SAVE_NAME + ' and keep the news box checked.',
    'Don\u2019t want notes like this? Just reply and tell me.'];
}

// ---------------------------------------------------------------- weekly stats digest

// The weekly digest for the maker: active players, new devices, places, share
// links, ratings, comments and top tables. Charts are drawn at send time with
// Apps Script's Charts service and attached as inline PNG pictures.
// opt: { to, test, data } (data is for tests and samples).
function sendUsageSummary(opt) {
  opt = opt && typeof opt === 'object' && !opt.triggerUid ? opt : {}; // a trigger passes an event object
  var P = newsProps_();
  var to = newsEmail_(opt.to || P.getProperty('USAGE_TO') || P.getProperty('FEEDBACK_TO') || '');
  if (!to) throw new Error('Add Script Property USAGE_TO (or FEEDBACK_TO) first.');
  var d = opt.data || usageData_();
  var charts = usageCharts_(d);
  var t = (d.week && d.week.totals) || {};
  MailApp.sendEmail({ to: to, name: 'Kaimon Math',
    subject: (opt.test ? '[Test] ' : '') + 'Kaimon this week: ' + (t.devices || 0) + ' players, ' + (t.minutes || 0) + ' minutes' + (opt.stamp || ''),
    htmlBody: renderUsageEmail_(d, { cids: charts.cids, test: opt.test }), body: usageText_(d), inlineImages: charts.inline });
  Logger.log('Sent the weekly digest to ' + to);
  return d;
}

// This week (7 days) for the numbers, and 8 weeks for the trends.
function usageData_() {
  var key = newsProps_().getProperty('NEWS_KEY');
  if (!key) throw new Error('Add Script Property NEWS_KEY first (see the top of News.gs).');
  var week = newsRpc_('usage_summary_key', { key: key, days: 7 });
  if (!week) throw new Error('The usage summary was refused. Check NEWS_KEY.');
  var trend = newsRpc_('usage_summary_key', { key: key, days: 56 }) || week;
  return { week: week, trend: trend };
}

var USAGE_NAMES = { iphone: 'iPhone', ipad: 'iPad', android: 'Android', chromebook: 'Chromebook', mac: 'Mac', windows: 'Windows', linux: 'Linux', computer: 'Computer',
  safari: 'Safari', chrome: 'Chrome', edge: 'Edge', firefox: 'Firefox', samsung: 'Samsung', other: 'Other', unknown: 'Unknown',
  share: 'Share menu', link: 'Copied link', email: 'Email', text: 'Text', whatsapp: 'WhatsApp', news: 'News email', device: 'Another device (QR)', facebook: 'Facebook', linkedin: 'LinkedIn',
  google: 'Google', instagram: 'Instagram', x: 'X (Twitter)', reddit: 'Reddit', bing: 'Bing', duckduckgo: 'DuckDuckGo', direct: 'Direct/unknown' };
var N_GRASS = '#3FA34D', N_PINK = '#E5487A';
var N_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function usageDay_(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? N_MONTHS[+m[2] - 1] + ' ' + (+m[3]) : ''; }
function usageFmt_(n) { n = Math.round(+n || 0); return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function usagePct_(a, b) { return b ? Math.round((100 * a) / b) + '%' : '0%'; }

// Weeks (Monday start) from a daily list: [{ week, n }].
function usageWeeks_(daily, key) {
  var out = [], byWeek = {};
  (daily || []).forEach(function (x) {
    var dt = new Date(String(x.day).slice(0, 10) + 'T12:00:00Z');
    var back = (dt.getUTCDay() + 6) % 7;
    var wk = new Date(dt.getTime() - back * 86400000).toISOString().slice(0, 10);
    if (!(wk in byWeek)) { byWeek[wk] = out.length; out.push({ week: wk, n: 0 }); }
    out[byWeek[wk]].n += +x[key] || 0;
  });
  return out;
}

function usageChartStyle_(b, opt) {
  opt = opt || {};
  return b.setDimensions(1104, opt.h || 460)
    .setOption('backgroundColor', { fill: '#FFFFFF' })
    .setOption('fontName', 'Arial')
    .setOption('chartArea', { left: 70, top: 24, width: '88%', height: opt.legend ? '66%' : '76%' })
    .setOption('legend', opt.legend ? { position: 'bottom', textStyle: { color: '#4A5675', fontSize: 22 } } : { position: 'none' })
    .setOption('hAxis', { textStyle: { color: '#8A94AA', fontSize: 20 }, showTextEvery: opt.every || 1, slantedText: false })
    .setOption('vAxis', { minValue: 0, viewWindow: opt.window || { min: 0 }, format: '0', gridlines: { color: '#E3EAF4', count: 4 }, baselineColor: N_INK, textStyle: { color: '#8A94AA', fontSize: 20 } })
    .setOption('lineWidth', 5).setOption('pointSize', opt.points || 0).setOption('bar', { groupWidth: '62%' });
}

// Returns { inline: { cid: blob }, cids: { name: 'cid:name' } }. Charts that fail are left out
// (the email then shows simple bars instead).
function usageCharts_(d) {
  var out = { inline: {}, cids: {} };
  if (typeof Charts === 'undefined') return out;
  var add = function (name, build) {
    try { out.inline[name] = build().getAs('image/png').setName(name + '.png'); out.cids[name] = 'cid:' + name; }
    catch (e) { console.error('chart ' + name + ': ' + (e && e.message)); }
  };
  var tr = d.trend || d.week || {};
  var active = tr.active || [];
  if (active.length) add('active', function () {
    var dt = Charts.newDataTable().addColumn(Charts.ColumnType.STRING, 'Day')
      .addColumn(Charts.ColumnType.NUMBER, 'Daily').addColumn(Charts.ColumnType.NUMBER, 'Weekly').addColumn(Charts.ColumnType.NUMBER, 'Monthly');
    active.forEach(function (a) { dt.addRow([usageDay_(a.day), +a.dau || 0, +a.wau || 0, +a.mau || 0]); });
    return usageChartStyle_(Charts.newLineChart().setDataTable(dt.build()).setColors([N_BLUE, N_GRASS, N_CORAL]), { legend: true, every: 14 }).build();
  });
  var weeks = usageWeeks_(tr.daily, 'new_devices');
  if (weeks.length) add('newdev', function () {
    var dt = Charts.newDataTable().addColumn(Charts.ColumnType.STRING, 'Week').addColumn(Charts.ColumnType.NUMBER, 'New devices');
    weeks.forEach(function (w) { dt.addRow([usageDay_(w.week), w.n]); });
    return usageChartStyle_(Charts.newColumnChart().setDataTable(dt.build()).setColors([N_BLUE]), { h: 380 }).build();
  });
  var rw = ((tr.ratings || {}).weekly) || [];
  if (rw.length) add('rating', function () {
    var dt = Charts.newDataTable().addColumn(Charts.ColumnType.STRING, 'Week').addColumn(Charts.ColumnType.NUMBER, 'Average stars');
    rw.forEach(function (w) { dt.addRow([usageDay_(w.week), +w.avg || 0]); });
    return usageChartStyle_(Charts.newLineChart().setDataTable(dt.build()).setColors(['#E0A800']), { h: 340, points: 14, window: { min: 1, max: 5 } }).build();
  });
  return out;
}

// 7 -> "7s" (times tables) and 'd7' -> "÷7s" (division).
function usageTag_(t) { return /^d/.test(t) ? '\u00f7' + String(t).slice(1) + 's' : t + 's'; }
function usageTile_(big, label, sub, color) {
  return '<td class="nstat" width="33%" valign="top" style="padding:0 4px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background:#FFFFFF;border:2px solid ' + N_INK + ';border-radius:16px;"><tr><td style="padding:12px 12px 12px 14px;font-family:' + N_FONT + ';color:' + N_INK + ';' + (color ? 'border-top:6px solid ' + color + ';border-radius:14px 14px 0 0;' : '') + '">'
    + '<div style="font-size:30px;font-weight:700;line-height:34px;">' + big + '</div><div style="font-size:14px;line-height:18px;color:' + N_INK2 + ';font-weight:600;">' + label + '</div>'
    + (sub ? '<div style="font-size:12px;line-height:16px;color:#8A94AA;padding-top:2px;">' + sub + '</div>' : '') + '</td></tr></table></td>';
}
function usageTiles_(tiles) { return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 -4px;"><tr>' + tiles.join('') + '</tr></table>'; }
function usageChange_(now, before) {
  if (!before && !now) return '';
  var d = now - before;
  if (!d) return 'same as last week';
  return (d > 0 ? '&#9650; ' : '&#9660; ') + Math.abs(d) + ' vs last week';
}
function usageBars_(list, nameWidth, color) {
  if (!list || !list.length) return '<div style="font-family:' + N_FONT + ';font-size:15px;color:' + N_INK2 + ';">None yet.</div>';
  var max = Math.max.apply(null, list.map(function (x) { return x.devices || 0; })) || 1;
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' + list.slice(0, 6).map(function (x) {
    var w = Math.max(3, Math.round((x.devices / max) * 100));
    return '<tr><td width="' + (nameWidth || 110) + '" style="padding:4px 8px 4px 0;font-family:' + N_FONT + ';font-size:15px;color:' + N_INK + ';">' + newsEsc_(USAGE_NAMES[x.name] || x.name) + '</td>'
      + '<td style="padding:4px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td width="' + w + '%" style="background:' + (color || N_BLUE) + ';height:12px;line-height:12px;font-size:0;border-radius:4px;">&nbsp;</td>' + (w < 100 ? '<td style="font-size:0;">&nbsp;</td>' : '') + '</tr></table></td>'
      + '<td width="44" align="right" style="padding:4px 0 4px 8px;font-family:' + N_FONT + ';font-size:15px;font-weight:700;color:' + N_INK + ';">' + usageFmt_(x.devices) + '</td></tr>';
  }).join('') + '</table>';
}
function usageH2_(text, mon) {
  return '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:10px;"><tr>'
    + (mon ? '<td width="44" valign="middle" style="padding-right:8px;"><img src="' + NEWS_IMG + 'kaimon/' + mon + '.png" width="40" height="40" alt="" style="display:block;border:0;"></td>' : '')
    + '<td valign="middle" style="font-family:' + N_FONT + ';font-size:20px;font-weight:700;color:' + N_INK + ';">' + text + '</td></tr></table>';
}
function usageImg_(cid, alt) { return '<img src="' + cid + '" width="552" alt="' + newsEsc_(alt) + '" style="display:block;width:100%;max-width:552px;height:auto;border:0;margin-top:12px;">'; }
// Simple bars when a chart picture can't be made.
function usageMiniBars_(list, key, color) {
  if (!list || !list.length) return '';
  var max = Math.max.apply(null, list.map(function (x) { return +x[key] || 0; }).concat([1]));
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:12px;"><tr>' + list.map(function (x) {
    var h = Math.max(3, Math.round(((+x[key] || 0) / max) * 70));
    return '<td valign="bottom" style="padding:0 1px;"><div style="height:' + h + 'px;line-height:' + h + 'px;font-size:0;background:' + (color || N_BLUE) + ';border-radius:3px 3px 0 0;">&nbsp;</div></td>';
  }).join('') + '</tr></table>';
}

function renderUsageEmail_(d, opt) {
  opt = opt || {};
  if (d && d.totals) d = { week: d, trend: d }; // one summary for both
  var img = opt.base || NEWS_IMG, cids = opt.cids || {};
  var s = d.week || {}, tr = d.trend || s;
  var t = s.totals || {}, r = tr.ratings || s.ratings || {}, rw = s.ratings || {}, f = s.feedback || {};
  var act = tr.active || [], last = act[act.length - 1] || {}, prev = act[act.length - 8] || {};
  var wk = (s.active || []).slice(-7);
  var dauAvg = wk.length ? Math.round(wk.reduce(function (a, x) { return a + (+x.dau || 0); }, 0) / wk.length * 10) / 10 : 0;
  var span = (s.daily || []).length ? usageDay_(s.daily[0].day) + ' to ' + usageDay_(s.daily[s.daily.length - 1].day) : 'This week';
  var rows = [];
  var mons = ['001', '004', '007'].map(function (n) { return '<img src="' + img + 'kaimon/' + n + '.png" width="52" height="52" alt="" style="display:inline-block;border:0;margin-right:2px;">'; }).join('');

  rows.push('<tr><td style="padding:0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background:#FFFFFF;border:3px solid ' + N_INK + ';border-radius:24px;">'
    + '<tr><td style="padding:0;line-height:0;font-size:0;"><img src="' + img + 'header-stats.jpg" width="594" alt="" style="display:block;width:100%;max-width:594px;height:auto;border:0;border-radius:21px 21px 0 0;"></td></tr>'
    + '<tr><td class="np" style="padding:18px 24px 20px 24px;border-top:3px solid ' + N_INK + ';font-family:' + N_FONT + ';color:' + N_INK + ';">'
    + '<div style="font-size:13px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:' + N_BLUE + ';">' + (opt.test ? 'Test &middot; ' : '') + 'Weekly digest &middot; ' + newsEsc_(span) + '</div>'
    + '<div style="font-size:30px;font-weight:700;line-height:36px;margin:4px 0 8px 0;">How Kaimon did this week</div>'
    + '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td valign="middle" style="padding-right:10px;line-height:0;">' + mons + '</td>'
    + '<td valign="middle" style="font-family:' + N_FONT + ';font-size:16px;line-height:22px;color:' + N_INK2 + ';"><b style="color:' + N_INK + ';">' + usageFmt_(t.devices) + '</b> players, <b style="color:' + N_INK + ';">' + usageFmt_(t.minutes) + '</b> minutes and <b style="color:' + N_INK + ';">' + usageFmt_(t.cards) + '</b> cards answered.</td></tr></table>'
    + '</td></tr></table></td></tr>');

  // Active players
  rows.push(newsCard_(usageH2_('Active players', '001')
    + usageTiles_([usageTile_(usageFmt_(dauAvg), 'daily (average)', '', N_BLUE), usageTile_(usageFmt_(last.wau), 'weekly', usageChange_(+last.wau || 0, +prev.wau || 0), N_GRASS), usageTile_(usageFmt_(last.mau), 'monthly', 'last 30 days', N_CORAL)])
    + (cids.active ? usageImg_(cids.active, 'Daily, weekly and monthly active players, last 8 weeks') : usageMiniBars_(act, 'dau'))
    + '<div style="font-family:' + N_FONT + ';font-size:13px;color:#8A94AA;padding-top:6px;">Last 8 weeks, Pacific time. Weekly and monthly count each device once over the past 7 and 30 days.</div>'));

  // New devices
  rows.push(newsCard_(usageH2_('New devices', '004')
    + usageTiles_([usageTile_(usageFmt_(t.new_devices), 'new this week', ''), usageTile_(usagePct_(t.came_back, t.new_devices), 'came back another day', usageFmt_(t.came_back) + ' of ' + usageFmt_(t.new_devices)), usageTile_(usageFmt_(t.installed_all), 'installed', usageFmt_(t.devices_all) + ' devices all time')])
    + (cids.newdev ? usageImg_(cids.newdev, 'New devices each week') : '')));

  // Play
  rows.push(newsCard_(usageH2_('Play', '007')
    + usageTiles_([usageTile_(usageFmt_(t.minutes), 'minutes', t.devices ? Math.round(t.minutes / t.devices) + ' per player' : ''), usageTile_(usageFmt_(t.rounds), 'rounds', usageFmt_(t.cards) + ' cards'), usageTile_(usagePct_(t.right, t.cards), 'right answers', '')])
    + '<div style="height:8px;line-height:8px;font-size:0;">&nbsp;</div>'
    + usageTiles_([usageTile_(usageFmt_(t.battles), 'battles', usageFmt_(t.wins) + ' won'), usageTile_(usageFmt_(t.catches), 'Kaimon caught', ''), usageTile_(usageFmt_(t.opens), 'app opens', '')])
    + ((s.tables || []).length ? '<div style="font-family:' + N_FONT + ';font-size:16px;font-weight:700;padding:16px 0 6px 0;">' + ((s.tables || []).some(function (x) { return /^d/.test(x.table); }) ? 'Top tables' : 'Top times tables') + '</div>'
      + usageBars_((s.tables || []).slice(0, 6).map(function (x) { return { name: usageTag_(x.table), devices: x.answers }; }), 60, N_GRASS) : '')));

  // When kids play, by each player's own local hour
  var hrs = s.hours || [], useMin = hrs.some(function (x) { return +x.minutes > 0; }), hkey = useMin ? 'minutes' : 'opens';
  var htot = hrs.reduce(function (a, x) { return a + (+x[hkey] || 0); }, 0);
  var buckets = [['Morning', '5 to 11 am', function (h) { return h >= 5 && h <= 11; }], ['Afternoon', '12 to 4 pm', function (h) { return h >= 12 && h <= 16; }],
    ['Evening', '5 to 8 pm', function (h) { return h >= 17 && h <= 20; }], ['Late', '9 pm to 4 am', function (h) { return h >= 21 || h <= 4; }]];
  if (htot) rows.push(newsCard_(usageH2_('When kids play')
    + usageBars_(buckets.map(function (b) { return { name: b[0] + ' (' + b[1] + ')', devices: hrs.filter(function (x) { return b[2](+x.hour); }).reduce(function (a, x) { return a + (+x[hkey] || 0); }, 0) }; }), 190, '#8A5CF6')
    + '<div style="font-family:' + N_FONT + ';font-size:13px;color:#8A94AA;padding-top:6px;">' + (useMin ? 'Minutes played' : 'App opens') + ' by each player\u2019s own local time.</div>'
    + ((s.timezones || []).length ? '<div style="font-family:' + N_FONT + ';font-size:16px;font-weight:700;padding:16px 0 6px 0;">Time zones</div>'
      + usageBars_((s.timezones || []).map(function (z) { var p = String(z.name).split('/'); return { name: p[p.length - 1].replace(/_/g, ' ') + (p.length > 1 ? ' (' + p[0] + ')' : ''), devices: z.devices }; }), 190) : '')));

  // Where players are and how they found the game
  rows.push(newsCard_(usageH2_('Places')
    + usageBars_((s.places || []).map(function (p) { return { name: [p.city, p.region].filter(function (x) { return x; }).join(', ') || p.country, devices: p.devices }; }), 190)
    + '<div style="font-family:' + N_FONT + ';font-size:16px;font-weight:700;padding:16px 0 6px 0;">Sources (shared links and sites)</div>' + usageBars_(s.refs, 190, N_PINK)
    + '<div style="font-family:' + N_FONT + ';font-size:16px;font-weight:700;padding:16px 0 6px 0;">Devices</div>' + usageBars_(s.os, 190)));

  // Ratings
  var dist = r.dist || [0, 0, 0, 0, 0], dmax = Math.max.apply(null, dist.concat([1]));
  var stars = '';
  for (var i = 1; i <= 5; i++) stars += '<span style="color:' + (i <= Math.round(+r.avg || 0) ? '#FFC93C' : '#D5DCE8') + ';">&#9733;</span>';
  var distRows = [5, 4, 3, 2, 1].map(function (k) {
    var w = Math.max(dist[k - 1] ? 3 : 0, Math.round((dist[k - 1] / dmax) * 100));
    return '<tr><td width="28" style="font-family:' + N_FONT + ';font-size:14px;font-weight:700;color:' + N_INK + ';padding:2px 6px 2px 0;">' + k + '&#9733;</td><td style="padding:2px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F4F8FD;border-radius:4px;"><tr>'
      + (w ? '<td width="' + w + '%" style="background:#FFC93C;height:12px;line-height:12px;font-size:0;border-radius:4px;">&nbsp;</td>' : '') + '<td style="height:12px;font-size:0;">&nbsp;</td></tr></table></td><td width="34" align="right" style="font-family:' + N_FONT + ';font-size:14px;color:' + N_INK2 + ';padding-left:6px;">' + (dist[k - 1] || 0) + '</td></tr>';
  }).join('');
  rows.push(newsCard_(usageH2_('Ratings')
    + (r.count ? '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>'
      + '<td class="kcol" width="150" valign="top" align="center" style="font-family:' + N_FONT + ';padding-right:14px;"><div style="font-size:52px;font-weight:700;line-height:56px;color:' + N_INK + ';">' + (+r.avg).toFixed(1) + '</div><div style="font-size:24px;letter-spacing:2px;">' + stars + '</div>'
      + '<div style="font-size:13px;color:' + N_INK2 + ';">' + (r.raters != null ? usageFmt_(r.raters) + (r.raters === 1 ? ' device' : ' devices') + (r.count > r.raters ? ', ' + usageFmt_(r.count) + ' ratings in all' : '') : usageFmt_(r.count) + ' ratings') + '</div>'
      + '<div style="display:inline-block;margin-top:8px;padding:3px 10px;border:2px solid ' + N_INK + ';border-radius:99px;background:#DDF3E0;color:#1E5E28;font-size:14px;font-weight:700;">' + (r.csat || 0) + '% 4 or 5 stars</div></td>'
      + '<td valign="top"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' + distRows + '</table>'
      + '<div style="font-family:' + N_FONT + ';font-size:13px;color:' + N_INK2 + ';padding-top:8px;">' + usageFmt_(rw.new) + ' new this week' + (rw.new_avg ? ', averaging ' + (+rw.new_avg).toFixed(1) : '') + '.</div></td></tr></table>'
      + (cids.rating ? usageImg_(cids.rating, 'Average rating by week') : '')
      : '<div style="font-family:' + N_FONT + ';font-size:15px;color:' + N_INK2 + ';">No ratings yet.</div>')));

  // Latest comments
  var comments = (s.comments || []).slice(0, 5);
  var kindChip = { rating: ['Rating', '#C98A00'], love: ['Love', N_PINK], idea: ['Idea', N_BLUE], bug: ['Bug', N_GRASS] };
  rows.push(newsCard_(usageH2_('Latest comments (' + usageFmt_(f.new_comments) + ' new)')
    + (comments.length ? comments.map(function (c) {
      var k = kindChip[c.kind] || ['Note', N_INK2];
      var st = c.stars ? ' <span style="color:#FFC93C;font-size:15px;">' + new Array(c.stars + 1).join('&#9733;') + '</span>' : '';
      return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;margin-bottom:8px;background:#FBFDFF;border:2px solid #E3EAF4;border-radius:14px;"><tr><td style="padding:10px 12px;font-family:' + N_FONT + ';color:' + N_INK + ';">'
        + '<span style="display:inline-block;padding:0 8px;border-radius:99px;background:' + k[1] + ';color:#FFFFFF;font-size:12px;font-weight:700;line-height:18px;">' + k[0] + '</span>' + st
        + ' <span style="font-size:13px;color:' + N_INK2 + ';">' + (c.name ? newsEsc_(c.name) + ' &middot; ' : '') + usageDay_(c.created_at) + (c.city ? ' &middot; ' + newsEsc_(c.city) : '') + '</span>'
        + '<div style="font-size:15px;line-height:22px;padding-top:4px;">' + newsEsc_(c.text || '') + '</div></td></tr></table>';
    }).join('') : '<div style="font-family:' + N_FONT + ';font-size:15px;color:' + N_INK2 + ';">No comments yet.</div>')));

  rows.push('<tr><td align="center" style="padding:24px 0 6px 0;">' + newsBtn_(NEWS_APP + 'admin.html', 'Open the dashboard', N_CORAL, '#FFFFFF') + '</td></tr>');
  rows.push('<tr><td align="center" style="padding:14px 16px 8px 16px;font-family:' + N_FONT + ';font-size:13px;line-height:19px;color:' + N_INK2 + ';">Kaizo crunched these numbers for you. Usage counts hold no emails, real names or exact locations.</td></tr>');
  return newsShell_('Kaimon weekly digest', usageFmt_(t.devices) + ' players and ' + usageFmt_(t.minutes) + ' minutes this week.', rows.join(''));
}

function usageText_(d) {
  if (d && d.totals) d = { week: d, trend: d };
  var s = d.week || {}, t = s.totals || {}, r = (d.trend || s).ratings || s.ratings || {}, f = s.feedback || {};
  var act = (d.trend || s).active || [], last = act[act.length - 1] || {};
  return ['Kaimon weekly digest', '',
    'Players (devices): ' + (t.devices || 0), 'Weekly active: ' + (last.wau || 0), 'Monthly active: ' + (last.mau || 0),
    'New devices: ' + (t.new_devices || 0), 'Minutes played: ' + (t.minutes || 0),
    'Rounds: ' + (t.rounds || 0), 'Cards: ' + (t.cards || 0), 'Came back 2+ days: ' + (t.returning || 0),
    'Average rating: ' + (r.avg === null || r.avg === undefined ? 'none yet' : r.avg + ' (' + (r.raters != null ? r.raters + ' devices, latest rating each' : (r.count || 0) + ' ratings') + ')'), 'New comments: ' + (f.new_comments || 0),
    '', 'Dashboard: ' + NEWS_APP + 'admin.html'].join('\n');
}

// ---------------------------------------------------------------- sign-in code email

// The sign-in code email. Supabase sends the real one: paste the output of
// signinTemplate() (or supabase/templates/sign-in.html) into Supabase >
// Authentication > Email Templates, for both "Magic Link" and "Confirm signup".
function renderSigninEmail_(code, opt) {
  opt = opt || {};
  var img = opt.base || NEWS_IMG;
  var rows = '<tr><td style="padding:0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background:#FFFFFF;border:3px solid ' + N_INK + ';border-radius:24px;">'
    + '<tr><td style="padding:0;line-height:0;font-size:0;"><img src="' + img + 'header-signin.jpg" width="594" alt="Kaimon Math" style="display:block;width:100%;max-width:594px;height:auto;border:0;border-radius:21px 21px 0 0;"></td></tr>'
    + '<tr><td class="np" align="center" style="padding:22px 24px 26px 24px;border-top:3px solid ' + N_INK + ';font-family:' + N_FONT + ';color:' + N_INK + ';">'
    + '<div style="font-size:13px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:' + N_BLUE + ';">' + (opt.test ? 'Test &middot; ' : '') + SAVE_NAME + '</div>'
    + '<div style="font-size:28px;font-weight:700;line-height:34px;padding:4px 0 10px 0;">Your sign-in code</div>'
    + '<div style="font-size:17px;line-height:25px;color:' + N_INK2 + ';">Type this code in Kaimon Math to sign in on this device.</div>'
    + '<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="border-collapse:separate;margin:18px auto 6px auto;"><tr><td align="center" style="background:#FFF8DC;border:3px solid ' + N_INK + ';border-radius:18px;box-shadow:0 4px 0 ' + N_INK + ';padding:12px 26px;font-family:' + N_FONT + ';font-size:40px;font-weight:700;letter-spacing:10px;color:' + N_INK + ';">' + code + '</td></tr></table>'
    + '<div style="font-size:14px;line-height:21px;color:' + N_INK2 + ';padding-top:14px;">The code works for a short time. Didn’t ask for it? You can ignore this email.</div>'
    + '</td></tr></table></td></tr>'
    + '<tr><td align="center" style="padding:18px 16px 8px 16px;font-family:' + N_FONT + ';font-size:13px;line-height:19px;color:' + N_INK2 + ';"><a href="' + NEWS_APP + '" style="color:' + N_INK2 + ';">Kaimon Math</a> &middot; multiply and divide practice for kids &middot; <a href="' + NEWS_APP + 'privacy.html" style="color:' + N_INK2 + ';">Privacy</a></td></tr>';
  return newsShell_('Your Kaimon sign-in code', 'Your sign-in code for Kaimon Math.', rows);
}
function signinTemplate() { var h = renderSigninEmail_('{{ .Token }}'); Logger.log(h); return h; }

// ---------------------------------------------------------------- [Test] copies

// Used by sendTestEmails() in Code.gs: a [Test] copy of the news email, the
// weekly digest and the sign-in code email. Real numbers when NEWS_KEY works,
// sample numbers otherwise.
function newsTestEmails_(to, stamp) {
  stamp = stamp || '';
  var n = 0;
  try { var plan = newsPlan_({ cadence: false, test: true });
    MailApp.sendEmail({ to: to, subject: '[Test] ' + plan.subject + stamp, name: 'Kaimon Math',
      htmlBody: renderNewsEmail_(plan.entries, { token: '00000000-0000-0000-0000-000000000000', more: plan.more, first: plan.first, test: true }), body: newsText_(plan.entries, '00000000-0000-0000-0000-000000000000', plan.first) });
    n++;
  } catch (e) { console.error('news test: ' + e.message); }
  var data = null;
  try { data = usageData_(); } catch (e) { data = usageSample_(); }
  sendUsageSummary({ to: to, test: true, data: data, stamp: stamp }); n++;
  MailApp.sendEmail({ to: to, subject: '[Test] Your Kaimon sign-in code' + stamp, name: 'Kaimon Math', htmlBody: renderSigninEmail_('123456', { test: true }), body: 'Your Kaimon Math sign-in code: 123456' });
  n++;
  return n;
}

// Sample numbers for the digest when there is no data yet.
function usageSample_() {
  var days = [], active = [], now = Date.now();
  for (var i = 55; i >= 0; i--) {
    var day = Utilities.formatDate(new Date(now - i * 86400000), 'America/Los_Angeles', 'yyyy-MM-dd'), k = 55 - i;
    var dau = 2 + Math.round(k / 8) + [0, 1, 1, 2, 3, 1, 0][k % 7];
    days.push({ day: day, players: dau, minutes: dau * 12, new_devices: k % 4 === 0 ? 2 : k % 3 === 0 ? 1 : 0 });
    active.push({ day: day, dau: dau, wau: dau + 4 + Math.round(k / 6), mau: dau + 9 + Math.round(k / 3) });
  }
  var week = { days: 7, totals: { devices: 14, new_devices: 6, came_back: 4, returning: 9, minutes: 520, rounds: 96, cards: 1450, right: 1320, opens: 61, battles: 22, wins: 17, catches: 74, installed_all: 8, devices_all: 31 },
    daily: days.slice(-7), active: active.slice(-7),
    refs: [{ name: 'linkedin', devices: 5 }, { name: 'direct', devices: 4 }, { name: 'whatsapp', devices: 3 }, { name: 'facebook', devices: 2 }, { name: 'device', devices: 2 }, { name: 'news.example.org', devices: 1 }],
    os: [{ name: 'ipad', devices: 7 }, { name: 'iphone', devices: 4 }, { name: 'chromebook', devices: 3 }],
    places: [{ city: 'Mountain View', region: 'California', country: 'US', devices: 6 }, { city: 'Brooklyn', region: 'New York', country: 'US', devices: 3 }, { city: 'Toronto', region: 'Ontario', country: 'CA', devices: 2 }],
    tables: [{ table: 7, answers: 320 }, { table: 8, answers: 260 }, { table: 6, answers: 210 }, { table: 9, answers: 150 }],
    hours: [{ hour: 7, minutes: 60 }, { hour: 8, minutes: 40 }, { hour: 15, minutes: 150 }, { hour: 16, minutes: 110 }, { hour: 18, minutes: 120 }, { hour: 19, minutes: 30 }, { hour: 21, minutes: 10 }],
    timezones: [{ name: 'America/Los_Angeles', devices: 9 }, { name: 'America/New_York', devices: 4 }, { name: 'America/Toronto', devices: 1 }],
    feedback: { new_comments: 3 },
    comments: [{ kind: 'idea', text: 'Can the Kaidex show where each Kaimon lives?', name: 'Mia', created_at: days[55].day, city: 'Brooklyn' },
      { kind: 'bug', text: 'The music kept playing after I closed the game.', created_at: days[54].day, city: 'Mountain View' },
      { kind: 'rating', stars: 5, text: 'Kai plays every morning before school!', created_at: days[53].day }],
    ratings: { count: 14, raters: 12, avg: 4.58, csat: 92, dist: [0, 0, 1, 3, 8], new: 4, new_avg: 4.75 } };
  var trend = { daily: days, active: active, ratings: { count: 14, raters: 12, avg: 4.58, csat: 92, dist: [0, 0, 1, 3, 8],
    weekly: [{ week: days[13].day, avg: 4.2, count: 2 }, { week: days[27].day, avg: 4.5, count: 3 }, { week: days[41].day, avg: 4.4, count: 3 }, { week: days[55].day, avg: 4.75, count: 4 }] } };
  return { week: week, trend: trend };
}

// ---------------------------------------------------------------- small helpers

function newsProps_() { return PropertiesService.getScriptProperties(); }
function newsJson_(s) { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } }
