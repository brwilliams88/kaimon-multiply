/**
 * Kaimon Math: weekly report emails.
 *
 * A Google Apps Script web app, run by the Kaimon Gmail account. The game posts
 * JSON here. The email itself is always built here from numbers, never from
 * HTML sent by a device, and it only goes to grown-ups who said yes, or who
 * saved the trainer with that same email and proved it with a sign-in code.
 * See README.md in this folder for how to deploy it.
 *
 * Requests (POST, JSON in a text/plain body):
 *   { type: 'invite', to, trainer, pid, device }   one "say yes" email
 *   { type: 'owner', to, trainer, pid, device, token }  the signed-in grown-up's own email: no "say yes" needed
 *   { type: 'status', to: [..], pid, device }       who said yes
 *   { type: 'report', to: [..], trainer, pid, device, week, test, report, image }
 *   { type: 'feedback', kind: 'drawing', drawing: { name, n, op, type, line, yes }, shot, name, from, text, version, os, device }  a kid's own Kaimon, to the maker
 *   { type: 'feedback', kind, text, stars, name, from, version, where, os, browser, place, device }  to the maker
 * Replies are JSON: { ok: true, ... } or { ok: false, error }.
 *
 * Saved in Script Properties (no progress is ever saved):
 *   c:<email>|<pid>   said yes (time)       x:<email>|<pid>  said stop (time)
 *   i:<email>          last yes email (time) t:<token>        a yes link waiting
 *   w:<pid>|<week>     weekly report sent    n:<day>:<device> emails today
 *   g:<day>            emails today, all     secret           signs stop links
 *   o:<day>:<device>   owner checks today    k:<day>:<device> kid drawings today
 */

var APP_URL = 'https://brwilliams88.github.io/kaimon-multiply/';
var ASSET_BASE = APP_URL + 'assets/email/';
var IMG_VERSION = '3'; // bump when files in assets/email change
// Yes and Stop links open this page on the game's own site. It posts back here.
// (Links straight to this script fail for people signed in to several Google accounts.)
var PAGE_URL = APP_URL + 'reports.html';
var MAX_TO = 5;               // grown-ups per trainer
var DEVICE_DAILY = 20;        // emails a device can cause per day
var DAILY_ALL = 80;           // emails per day in total (Gmail allows 100)
var INVITES_DAILY = 25;       // "say yes" emails per day in total
var INVITE_GAP_MS = 20 * 3600 * 1000; // one "say yes" email per address per day
var TOKEN_DAYS = 14;
var RESEND_GAP_MS = 3 * 60 * 1000; // Resend: at most every 3 minutes
var RESENDS_DAILY = 3;            // and 3 extra times a day per address
var IMAGE_MAX_BYTES = 140000; // trainer picture (PNG)
var BODY_MAX = 400000;
var FEEDBACK_DEVICE_DAILY = 5; // feedback notes a device can send per day
var FEEDBACK_MAX = 2000;       // characters
var DRAWING_DEVICE_DAILY = 3;  // kid drawings a device can send per day (PER_DAY in js/core/drawing.js)
var OWNER_DEVICE_DAILY = 30;   // sign-in checks a device can ask for per day
// What saving with an email is called (the same as SAVE_NAME in js/core/names.js). News.gs uses it too.
var SAVE_NAME = 'Family Save';
// The game's sign-in server. The key is public, the same one the game uses.
var SB_URL = 'https://qabevoqmalqjvesqzuse.supabase.co';
var SB_KEY = 'sb_publishable_6VwJkmR4SMSCs7WXQKjbnA_R0hK8OUW';

// ---------------------------------------------------------------- web app

function doPost(e) {
  var out;
  try {
    var raw = (e && e.postData && e.postData.contents) || '';
    if (raw.length > BODY_MAX) throw new Error('too-big');
    var b = JSON.parse(raw || '{}');
    if (b.type === 'invite') out = invite_(b);
    else if (b.type === 'owner') out = owner_(b);
    else if (b.type === 'status') out = status_(b);
    else if (b.type === 'report') out = report_(b);
    else if (b.type === 'feedback') out = feedback_(b);
    else if (b.type === 'confirm') out = { ok: confirmYes(b.t) };
    else if (b.type === 'stop') out = { ok: stopReports([b.e, b.p, b.s].join('\n')) };
    else if (b.type === 'who') out = who_(b.t);
    else out = { ok: false, error: 'bad-request' };
  } catch (err) {
    console.error(err);
    out = { ok: false, error: /^[a-z-]+$/.test(err && err.message) ? err.message : 'bad-request' };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

// Links in emails land here. Each shows a page with a button, so link scanners
// in some inboxes can't say yes or stop by just opening the link.
function doGet(e) {
  var q = (e && e.parameter) || {};
  if (q.a === 'yes' && /^[a-f0-9]{40}$/.test(q.t || '')) {
    var pend = props_().getProperty('t:' + q.t);
    var who = pend ? JSON.parse(pend) : null;
    return page_(who
      ? { title: 'Say yes to weekly reports', body: 'Get a short email each Sunday morning about how <b>' + esc_(who.tr) + '</b> is doing with multiplying and dividing in Kaimon Math. It only comes for weeks with play.', button: 'Yes, send me reports', call: 'confirmYes', arg: q.t, done: 'You\u2019re all set. Reports come on Sunday mornings, after a week with play.' }
      : { title: 'This link has run out', body: 'Ask the grown-up who added you to tap Resend in Kaimon\u2019s Grown-ups area.' });
  }
  if (q.a === 'stop' && q.e && q.p && q.s) {
    return page_({ title: 'Stop weekly reports?', body: 'You won\u2019t get Kaimon Math weekly reports for this trainer anymore. Backed up progress stays backed up.', button: 'Stop the weekly report', call: 'stopReports', arg: [q.e, q.p, q.s].join('\n'), done: 'Done. No more weekly reports will come for this trainer.' });
  }
  return page_({ title: 'Kaimon Math', body: 'Times tables and division practice with Kaimon. <a href="' + APP_URL + '">Open the game</a>.' });
}

// Who a yes link is for, so the page can name the trainer. Nothing else is shared.
function who_(token) {
  if (!/^[a-f0-9]{40}$/.test(String(token))) return { ok: false };
  var pend = props_().getProperty('t:' + token);
  if (!pend) return { ok: false };
  return { ok: true, trainer: JSON.parse(pend).tr || '' };
}

// Called from the buttons on the doGet pages and from reports.html.
function confirmYes(token) {
  if (!/^[a-f0-9]{40}$/.test(String(token))) return false;
  return locked_(function (P) {
    var pend = P.getProperty('t:' + token);
    if (!pend) return false;
    var w = JSON.parse(pend);
    if (Date.now() - w.at > TOKEN_DAYS * 86400000) { P.deleteProperty('t:' + token); return false; }
    P.setProperty('c:' + w.e + '|' + w.pid, String(Date.now()));
    P.deleteProperty('x:' + w.e + '|' + w.pid);
    P.deleteProperty('t:' + token);
    return true;
  });
}

function stopReports(arg) {
  var parts = String(arg).split('\n');
  var email = cleanEmail_(parts[0]), pid = parts[1], sig = parts[2];
  if (!email || !validPid_(pid) || sig !== sign_(email + '|' + pid)) return false;
  return locked_(function (P) {
    P.deleteProperty('c:' + email + '|' + pid);
    P.setProperty('x:' + email + '|' + pid, String(Date.now()));
    return true;
  });
}

// Run once from the editor (Run > setup) to grant permissions and check the quota.
// Feedback goes to the address in Script Property FEEDBACK_TO (kept out of the
// public repo). Set it in Project Settings > Script Properties.
function setup() {
  sign_('hello');
  if (!props_().getProperty('FEEDBACK_TO')) Logger.log('Add Script Property FEEDBACK_TO (where feedback goes).');
  Logger.log('Emails left today: ' + MailApp.getRemainingDailyQuota());
  Logger.log('Web app URL (after deploying): ' + ScriptApp.getService().getUrl());
}

// ---------------------------------------------------------------- requests

// Feedback, ideas, bug reports and ratings from the game, sent to the maker as a
// small branded email (with a plain text copy). Every value is checked here.
var FEEDBACK_OS = { iphone: 'iPhone', ipad: 'iPad', android: 'Android', chromebook: 'Chromebook', mac: 'Mac', windows: 'Windows', linux: 'Linux', computer: 'Computer' };
var FEEDBACK_BROWSERS = { safari: 'Safari', chrome: 'Chrome', edge: 'Edge', firefox: 'Firefox', samsung: 'Samsung Internet', other: 'another browser' };
// mixed / mixedbug: one Send from the game's two boxes (what they love, and what
// should be better), sent as one email so it counts once against the daily limit.
var FEEDBACK_KINDS = { love: 'Something they love', idea: 'An idea', bug: 'A bug', mixed: 'Love and an idea', mixedbug: 'Love and a bug', review: 'A rating', drawing: 'A kid\u2019s own Kaimon', other: 'Feedback' };

function cleanFeedback_(b) {
  var kind = FEEDBACK_KINDS.hasOwnProperty(b.kind) ? b.kind : 'other';
  var part = function (x, n) { return String(x || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n); };
  var pl = b.place && typeof b.place === 'object' ? b.place : {};
  var cc = String(pl.country || '').toUpperCase();
  return {
    kind: kind,
    text: String(b.text || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, FEEDBACK_MAX),
    love: String(b.love || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, FEEDBACK_MAX),
    better: String(b.better || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, FEEDBACK_MAX),
    stars: int_(b.stars, 5, 0),
    from: cleanEmail_(b.from || ''),
    who: part(b.name, 40), // a name they chose to give (optional)
    version: /^[0-9.]{1,12}$/.test(String(b.version || '')) ? String(b.version) : '?',
    where: String(b.where || '').replace(/[^A-Za-z0-9 _-]/g, '').slice(0, 30),
    os: FEEDBACK_OS[b.os] || '', browser: FEEDBACK_BROWSERS[b.browser] || '',
    place: [part(pl.city, 60), part(pl.region, 60), /^[A-Z]{2}$/.test(cc) ? cc : ''].filter(function (x) { return x; }).join(', '),
    // An optional screenshot: a small JPEG the app already shrank (base64, no prefix).
    shot: /^[A-Za-z0-9+\/]+=*$/.test(String(b.shot || '')) && String(b.shot).length < SHOT_MAX ? String(b.shot) : '',
    mon: kind === 'drawing' ? cleanDrawing_(b.drawing) : null,
  };
}
// The Kaimon a kid drew. Null unless every part is there and a grown-up said yes.
function cleanDrawing_(d) {
  d = d && typeof d === 'object' ? d : {};
  var part = function (x, n) { return String(x || '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n); };
  var m = { name: part(d.name, 20), n: int_(d.n, 10, 0), op: d.op === 'div' ? 'div' : d.op === 'mul' ? 'mul' : '', type: DRAWING_TYPES.hasOwnProperty(d.type) ? d.type : '', line: part(d.line, 120) };
  return d.yes === true && m.name && m.n && m.op && m.type ? m : null;
}
var DRAWING_TYPES = { dragon: 'Dragon', leaf: 'Grass', water: 'Water', fire: 'Fire', wind: 'Flying', spark: 'Electric', stone: 'Rock', frost: 'Ice', metal: 'Steel', shadow: 'Shadow', cosmic: 'Cosmic' };
var DRAWING_YES = 'I am this child\u2019s grown-up. It is OK to use this drawing and first name in Kaimon.'; // YES_TEXT in js/core/drawing.js
var SHOT_MAX = 900000; // about 650 KB of picture

function feedback_(b) {
  var to = cleanEmail_(props_().getProperty('FEEDBACK_TO') || '');
  if (!to) return { ok: false, error: 'not-set-up' };
  var device = b.device;
  if (!validDevice_(device)) return { ok: false, error: 'bad-request' };
  var f = cleanFeedback_(b);
  if (!f.text && !f.stars) return { ok: false, error: 'empty' };
  var drawing = f.kind === 'drawing';
  if (drawing && (!f.mon || !f.shot || !f.who || !f.from)) return { ok: false, error: 'bad-drawing' };
  var ok = locked_(function (P) {
    var k = (drawing ? 'k:' : 'f:') + day_() + ':' + device, n = +P.getProperty(k) || 0;
    tidy_(P);
    if (n >= (drawing ? DRAWING_DEVICE_DAILY : FEEDBACK_DEVICE_DAILY) || !spend_(P, device, 1, false)) return false;
    P.setProperty(k, String(n + 1));
    return true;
  });
  if (!ok) return { ok: false, error: 'daily-limit' };
  MailApp.sendEmail(feedbackMail_(f, to));
  return { ok: true };
}

function feedbackMail_(f, to, opt) {
  var lines = [FEEDBACK_KINDS[f.kind] + (f.stars ? ' (' + f.stars + ' of 5 stars)' : '') + (f.who ? ' from ' + f.who : ''), '', f.text || '(no words, just stars)', '',
    '---', 'Version ' + f.version + (f.where ? ', from ' + f.where : ''),
    'Device: ' + ([f.os, f.browser].filter(function (x) { return x; }).join(', ') || 'not known'), f.mon ? '' : 'Place: ' + (f.place || 'not known'),
    f.from ? 'They’d like a reply: ' + f.from : 'No reply address given.'];
  var msg = { to: to, name: 'Kaimon Math feedback', subject: ((opt && opt.test) ? '[Test] ' : '') + 'Kaimon Math: ' + FEEDBACK_KINDS[f.kind] + (f.stars ? ' ' + new Array(f.stars + 1).join('★') : '') + (f.mon ? ', ' + f.mon.name + ',' : '') + (f.who ? ' from ' + f.who : ''),
    body: lines.join('\n'), htmlBody: renderFeedbackEmail_(f, opt) };
  if (f.from) msg.replyTo = f.from;
  if (f.shot) {
    var file = f.mon ? 'kaimon-drawing.jpg' : 'kaimon-screenshot.jpg';
    var blob = Utilities.newBlob(Utilities.base64Decode(f.shot), 'image/jpeg', file);
    msg.inlineImages = { shot: blob };
    msg.attachments = [blob.copyBlob().setName(file)];
    msg.body += f.mon ? '\n\nThe drawing is attached.' : '\n\nA screenshot is attached.';
  }
  return msg;
}

function renderFeedbackEmail_(f, opt) {
  opt = opt || {};
  var base = opt.base || ASSET_BASE, app = opt.appUrl || APP_URL;
  var chip = { love: ['Love', '#E5487A'], idea: ['Idea', '#2D7FF9'], bug: ['Bug', GRASS], mixed: ['Love + idea', '#7A4FD0'], mixedbug: ['Love + bug', '#7A4FD0'], review: ['Rating', '#C98A00'], drawing: ['Drawing', '#7A4FD0'], other: ['Feedback', INK2] }[f.kind];
  var stars = '';
  if (f.stars) {
    for (var i = 1; i <= 5; i++) stars += '<span style="font-size:34px;line-height:38px;color:' + (i <= f.stars ? '#FFC93C' : '#D5DCE8') + ';text-shadow:0 2px 0 ' + (i <= f.stars ? '#B8860B' : '#B8C2D3') + ';">&#9733;</span>';
    stars = '<div style="padding:6px 0 2px 0;letter-spacing:2px;">' + stars + ' <span style="font-family:' + FONT + ';font-size:16px;font-weight:700;color:' + INK2 + ';vertical-align:6px;">' + f.stars + ' of 5</span></div>';
  }
  var row = function (k, v) { return '<tr><td width="96" valign="top" style="padding:5px 10px 5px 0;font-family:' + FONT + ';font-size:14px;color:' + INK2 + ';">' + k + '</td><td valign="top" style="padding:5px 0;font-family:' + FONT + ';font-size:15px;color:' + INK + ';">' + v + '</td></tr>'; };
  var rows = [];
  rows.push('<tr><td style="padding:0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background:#FFFFFF;border:3px solid ' + INK + ';border-radius:24px;">'
    + '<tr><td style="padding:0;line-height:0;font-size:0;"><img src="' + base + 'header-invite.jpg" width="594" alt="" style="display:block;width:100%;max-width:594px;height:auto;border:0;border-radius:21px 21px 0 0;"></td></tr>'
    + '<tr><td class="kp" style="padding:18px 24px 20px 24px;border-top:3px solid ' + INK + ';font-family:' + FONT + ';color:' + INK + ';">'
    + '<div><span style="display:inline-block;padding:2px 12px;border-radius:99px;border:2px solid ' + INK + ';background:' + chip[1] + ';color:#FFFFFF;font-size:13px;font-weight:700;letter-spacing:.5px;">' + chip[0] + '</span>'
    + (opt.test ? ' <span style="font-size:13px;font-weight:700;color:' + INK2 + ';">TEST</span>' : '') + '</div>'
    + '<div style="font-size:26px;font-weight:700;line-height:32px;padding-top:8px;">' + esc_(FEEDBACK_KINDS[f.kind]) + (f.who ? ' from ' + esc_(f.who) : '') + '</div>'
    + stars + '</td></tr></table></td></tr>');
  var said = function (head, color, text) { return '<div style="font-size:13px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:' + color + ';padding-bottom:6px;">' + head + '</div><div style="font-size:18px;line-height:27px;">' + esc_(text).replace(/\n/g, '<br>') + '</div>'; };
  if (f.mon) {
    var ty = TYPE_COLORS[f.mon.type];
    rows.push(card_('<img src="' + (opt.shot || 'cid:shot') + '" alt="The drawing" style="display:block;margin:0 auto;max-width:100%;height:auto;border:3px solid ' + INK + ';border-radius:14px;">'
      + '<div style="font-size:30px;line-height:36px;font-weight:700;text-align:center;padding-top:14px;">' + esc_(f.mon.name) + '</div>'
      + '<div style="font-size:17px;font-weight:700;text-align:center;padding-bottom:10px;">Drawn by ' + esc_(f.who) + '</div>'
      + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">'
      + row('Loves', signs_((f.mon.op === 'div' ? '\u00f7' : '\u00d7') + f.mon.n) + ' (it ' + (f.mon.op === 'div' ? 'divides' : 'multiplies') + ')')
      + row('Type', '<span style="display:inline-block;padding:1px 12px;border:2px solid ' + INK + ';border-radius:99px;background:' + ty[1] + ';color:' + ty[2] + ';font-weight:700;">' + DRAWING_TYPES[f.mon.type] + '</span>')
      + (f.mon.line ? row('What it does', esc_(f.mon.line)) : '')
      + row('The yes', 'The grown-up checked: \u201c' + DRAWING_YES + '\u201d')
      + '</table>', { bg: '#FFFDF4' }));
  } else if (f.love && f.better) {
    // Both boxes: two cards, so each part reads on its own.
    rows.push(card_(said('What they love', '#E5487A', f.love), { bg: '#FFFDF4' }));
    rows.push(card_(said('What should be better', f.kind === 'mixedbug' ? GRASS : '#2D7FF9', f.better), { bg: '#FFFDF4' }));
  } else {
    rows.push(card_(f.text ? said('What they said', '#2D7FF9', f.text)
      : '<div style="font-size:16px;color:' + INK2 + ';">No words, just stars.</div>', { bg: '#FFFDF4' }));
  }
  if (f.shot && !f.mon) rows.push(card_('<div style="font-size:13px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#2D7FF9;padding-bottom:8px;">Their screenshot</div>'
    + '<img src="cid:shot" alt="Screenshot" style="display:block;max-width:100%;height:auto;border:2px solid ' + INK + ';border-radius:12px;">', { bg: '#FFFFFF' }));
  rows.push(card_('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">'
    + row('Name', f.who ? esc_(f.who) : '<span style="color:' + INK2 + ';">Not given</span>')
    + row('Device', esc_([f.os, f.browser].filter(function (x) { return x; }).join(', ') || 'Not known'))
    + row('Version', 'v' + esc_(f.version) + (f.where ? ' &middot; from ' + esc_(f.where) : ''))
    + (f.mon ? '' : row('Place', esc_(f.place || 'Not known')))
    + row('Reply', f.from ? '<a href="mailto:' + esc_(f.from) + '?subject=' + encodeURIComponent('Re: your Kaimon Math note') + '" style="color:#1E6FD9;font-weight:700;">' + esc_(f.from) + '</a>' : '<span style="color:' + INK2 + ';">No reply email given</span>')
    + '</table>'));
  if (f.from) rows.push('<tr><td align="center" style="padding:20px 0 4px 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;"><tr><td align="center" style="background:' + CORAL + ';border:3px solid ' + INK + ';border-radius:18px;box-shadow:0 4px 0 ' + INK + ';">'
    + '<a href="mailto:' + esc_(f.from) + '?subject=' + encodeURIComponent('Re: your Kaimon Math note') + '" style="display:inline-block;padding:12px 26px;font-family:' + FONT + ';font-size:18px;font-weight:700;color:#FFFFFF;text-decoration:none;">Reply</a></td></tr></table></td></tr>');
  rows.push('<tr><td align="center" style="padding:16px 16px 8px 16px;font-family:' + FONT + ';font-size:13px;line-height:19px;color:' + INK2 + ';">' + (f.mon ? 'Drawings only come by email. They are not saved in the dashboard.' : 'Every note is also saved in the <a href="' + app + 'admin.html" style="color:' + INK2 + ';">dashboard</a>.') + '</td></tr>');
  return shell_('Kaimon Math feedback', (f.stars ? f.stars + ' stars. ' : '') + (f.text || '').slice(0, 90), rows.join(''));
}

function invite_(b) {
  var to = cleanEmail_(b.to), pid = b.pid, device = b.device;
  if (!to || !validPid_(pid) || !validDevice_(device)) return { ok: false, error: 'bad-request' };
  var trainer = cleanName_(b.trainer);
  var send = locked_(function (P) {
    tidy_(P);
    if (P.getProperty('c:' + to + '|' + pid)) return { state: 'confirmed' };
    if (P.getProperty('x:' + to + '|' + pid)) return { state: 'stopped' };
    var last = +P.getProperty('i:' + to) || 0;
    // A first invite goes once a day per address. A grown-up tapping Resend can
    // send again after a few minutes, up to RESENDS_DAILY times a day.
    var rk = 'ir:' + day_() + ':' + to, resends = +P.getProperty(rk) || 0;
    if (Date.now() - last < INVITE_GAP_MS) {
      if (!b.resend) return { state: 'invited', sent: false };
      if (Date.now() - last < RESEND_GAP_MS) return { state: 'invited', sent: false, wait: Math.ceil((RESEND_GAP_MS - (Date.now() - last)) / 60000) };
      if (resends >= RESENDS_DAILY) return { state: 'invited', sent: false, wait: 'tomorrow' };
      P.setProperty(rk, String(resends + 1));
    }
    if (!spend_(P, device, 1, true)) return { error: 'daily-limit' };
    var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
    P.setProperty('t:' + token, JSON.stringify({ e: to, pid: pid, tr: trainer, at: Date.now() }));
    P.setProperty('i:' + to, String(Date.now()));
    return { state: 'invited', token: token };
  });
  if (send.error) return { ok: false, error: send.error };
  if (send.token) {
    var url = PAGE_URL + '?a=yes&t=' + send.token;
    MailApp.sendEmail({
      to: to,
      subject: 'Say yes to ' + possessive_(trainer) + ' weekly Kaimon report',
      htmlBody: renderInviteEmail_(trainer, url, {}),
      body: 'A grown-up wants to email you ' + possessive_(trainer) + ' weekly math report from Kaimon Math.\n\nSay yes here: ' + url + '\n\nNot expecting this? Ignore it. Nothing else will come.',
      name: 'Kaimon Math',
    });
  }
  return { ok: true, state: send.state, sent: !!send.token, wait: send.wait || null };
}

// The grown-up who saved this trainer, asking for the report at their own email. The
// app sends its short-lived sign-in pass. Supabase says whose pass it is, and it has to
// be this same email. A person who tapped Stop stays stopped.
// The pass is used for this one question. It is never saved, logged or sent back.
function owner_(b) {
  var to = cleanEmail_(b.to), pid = b.pid, device = b.device, pass = String(b.token || '');
  if (!to || !validPid_(pid) || !validDevice_(device) || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(pass) || pass.length > 4000) return { ok: false, error: 'bad-request' };
  var ok = locked_(function (P) {
    tidy_(P);
    var k = 'o:' + day_() + ':' + device, n = +P.getProperty(k) || 0;
    if (n >= OWNER_DEVICE_DAILY) return false;
    P.setProperty(k, String(n + 1));
    return true;
  });
  if (!ok) return { ok: false, error: 'daily-limit' };
  if (passEmail_(pass) !== to) return { ok: false, error: 'not-owner' };
  return locked_(function (P) {
    if (P.getProperty('x:' + to + '|' + pid)) return { ok: true, state: 'stopped' };
    if (!P.getProperty('c:' + to + '|' + pid)) P.setProperty('c:' + to + '|' + pid, String(Date.now()));
    return { ok: true, state: 'confirmed' };
  });
}
// The confirmed email a sign-in pass belongs to, or '' for a bad or old one.
function passEmail_(pass) {
  try {
    var r = UrlFetchApp.fetch(SB_URL + '/auth/v1/user', { method: 'get', headers: { apikey: SB_KEY, Authorization: 'Bearer ' + pass }, muteHttpExceptions: true, followRedirects: false });
    if (r.getResponseCode() !== 200) return '';
    var u = JSON.parse(r.getContentText()) || {};
    return u.email_confirmed_at || u.confirmed_at ? cleanEmail_(u.email) : '';
  } catch (e) { return ''; } // no console.error here: nothing about the pass goes in a log
}

function status_(b) {
  var list = cleanList_(b.to), pid = b.pid;
  if (!validPid_(pid)) return { ok: false, error: 'bad-request' };
  var P = props_();
  var out = { ok: true, confirmed: [], pending: [], stopped: [] };
  list.forEach(function (e) {
    if (P.getProperty('c:' + e + '|' + pid)) out.confirmed.push(e);
    else if (P.getProperty('x:' + e + '|' + pid)) out.stopped.push(e);
    else out.pending.push(e);
  });
  return out;
}

function report_(b) {
  var list = cleanList_(b.to), pid = b.pid, device = b.device, test = b.test === true;
  var week = String(b.week || '');
  if (!validPid_(pid) || !validDevice_(device) || !/^\d{4}-\d{2}-\d{2}$/.test(week)) return { ok: false, error: 'bad-request' };
  var d = cleanReport_(b.report, cleanName_(b.trainer), week);
  // Nothing was played: nothing to send. Not marked as sent, in case another family device has the play.
  if (!test && !d.cards) return { ok: true, sent: 0, empty: true };
  var img = cleanImage_(b.image);
  var plan = locked_(function (P) {
    tidy_(P);
    var confirmed = list.filter(function (e) { return P.getProperty('c:' + e + '|' + pid); });
    var pending = list.filter(function (e) { return confirmed.indexOf(e) < 0; });
    if (!test && P.getProperty('w:' + pid + '|' + week)) return { dup: true, confirmed: confirmed, pending: pending };
    if (!confirmed.length) return { confirmed: confirmed, pending: pending, send: [] };
    if (MailApp.getRemainingDailyQuota() < confirmed.length + 2) return { error: 'quota' };
    if (!spend_(P, device, confirmed.length, false)) return { error: 'daily-limit' };
    if (!test) P.setProperty('w:' + pid + '|' + week, String(Date.now()));
    return { confirmed: confirmed, pending: pending, send: confirmed };
  });
  if (plan.error) return { ok: false, error: plan.error };
  if (plan.dup) return { ok: true, sent: 0, dup: true, confirmed: plan.confirmed, pending: plan.pending };
  var sent = 0, chart = growBlob_(d.pic);
  plan.send.forEach(function (email) {
    var stop = PAGE_URL + '?a=stop&e=' + encodeURIComponent(email) + '&p=' + encodeURIComponent(pid) + '&s=' + sign_(email + '|' + pid);
    var others = plan.confirmed.filter(function (e) { return e !== email; });
    var html = d.pic ? renderPic_(d, { grow: chart ? 'cid:growth' : null, stopUrl: stop, test: test, others: others }) : renderReportEmail_(d, { image: img ? 'cid:trainer' : null, stopUrl: stop, test: test });
    var msg = {
      to: email,
      subject: (test ? 'Test: ' : '') + possessive_(d.trainer) + ' weekly report: ' + d.label,
      htmlBody: html,
      body: (d.pic ? picText_(d, others) : reportText_(d)) + '\n\nStop ' + possessive_(d.trainer) + ' weekly report: ' + stop,
      name: 'Kaimon Math',
    };
    if (d.pic) { if (chart) msg.inlineImages = { growth: chart }; } else if (img) msg.inlineImages = { trainer: img };
    try { MailApp.sendEmail(msg); sent++; } catch (err) { console.error(err); }
  });
  return { ok: true, sent: sent, confirmed: plan.confirmed, pending: plan.pending };
}

// ---------------------------------------------------------------- checks

function props_() { return PropertiesService.getScriptProperties(); }

function locked_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(props_()); } finally { lock.releaseLock(); }
}

function day_() { return Utilities.formatDate(new Date(), 'UTC', 'yyyyMMdd'); }

// Count emails against the daily caps. Returns false when a cap is reached.
function spend_(P, device, n, isInvite) {
  var day = day_();
  var dk = 'n:' + day + ':' + device, gk = 'g:' + day, ik = 'gi:' + day;
  var dn = +P.getProperty(dk) || 0, gn = +P.getProperty(gk) || 0, inv = +P.getProperty(ik) || 0;
  if (dn + n > DEVICE_DAILY || gn + n > DAILY_ALL || (isInvite && inv + n > INVITES_DAILY)) return false;
  P.setProperty(dk, String(dn + n));
  P.setProperty(gk, String(gn + n));
  if (isInvite) P.setProperty(ik, String(inv + n));
  return true;
}

// Forget old counters, yes links and sent marks.
function tidy_(P) {
  var day = day_(), now = Date.now();
  if (P.getProperty('tidy') === day) return;
  var all = P.getProperties();
  Object.keys(all).forEach(function (k) {
    var v = all[k];
    if (/^(n|g|gi|f|ir|o|k):/.test(k) && k.indexOf(day) < 0) P.deleteProperty(k);
    else if (k.indexOf('t:') === 0) { try { if (now - JSON.parse(v).at > TOKEN_DAYS * 86400000) P.deleteProperty(k); } catch (e) { P.deleteProperty(k); } }
    else if (/^(w|i):/.test(k) && now - (+v || 0) > 60 * 86400000) P.deleteProperty(k);
  });
  P.setProperty('tidy', day);
}

function sign_(s) {
  var P = props_();
  var secret = P.getProperty('secret');
  if (!secret) { secret = Utilities.getUuid() + Utilities.getUuid(); P.setProperty('secret', secret); }
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(s, secret)).replace(/=+$/, '').slice(0, 24);
}

function cleanEmail_(s) {
  s = String(s || '').trim().toLowerCase();
  return s.length <= 254 && /^[^\s@,;:<>()"'\\]+@[^\s@,;:<>()"'\\]+\.[a-z]{2,}$/.test(s) ? s : '';
}
function cleanList_(a) {
  if (!Array.isArray(a)) return [];
  var out = [];
  a.slice(0, MAX_TO).forEach(function (e) { e = cleanEmail_(e); if (e && out.indexOf(e) < 0) out.push(e); });
  return out;
}
function validPid_(s) { return typeof s === 'string' && /^[A-Za-z0-9_-]{3,40}$/.test(s); }
function validDevice_(s) { return typeof s === 'string' && /^[A-Za-z0-9_-]{4,40}$/.test(s); }
function cleanName_(s) {
  s = String(s || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  return s || 'Your trainer';
}

function cleanImage_(s) {
  if (typeof s !== 'string' || s.indexOf('data:image/png;base64,') !== 0 || s.length > IMAGE_MAX_BYTES * 1.4) return null;
  try {
    var bytes = Utilities.base64Decode(s.slice(22));
    if (bytes.length > IMAGE_MAX_BYTES || bytes[0] !== -119 || bytes[1] !== 80 || bytes[2] !== 78 || bytes[3] !== 71) return null; // \x89PNG
    return Utilities.newBlob(bytes, 'image/png', 'trainer.png');
  } catch (e) { return null; }
}

// Only numbers and a few known words make it into the email.
var TYPE_COLORS = {
  dragon: ['#2BB3A3', '#D5F4F0', '#0E5E55'], leaf: ['#3FA34D', '#DDF3E0', '#1E5E28'], water: ['#2D7FF9', '#DCEBFF', '#123F8C'],
  fire: ['#E8492A', '#FFE1D8', '#7A1E0C'], wind: ['#59C3C3', '#DDF5F5', '#1F6363'], spark: ['#F2B705', '#FFF3C4', '#6B5000'],
  stone: ['#9C6B3F', '#F1E4D6', '#4D3216'], frost: ['#7FD4F5', '#E0F5FD', '#1B5C78'], metal: ['#7A869A', '#E4E8EF', '#333B48'],
  shadow: ['#5B3F99', '#E9E1F7', '#2A1A4D'], cosmic: ['#2E3C8F', '#DEE2F7', '#121A45'], legend: ['#F2B705', '#FFF1C2', '#5C3B00'],
  papa: ['#2B2B33', '#F3D6DA', '#111111'], mythic: ['#FF6B9A', '#FFE0EC', '#5C1030'],
};
var TABLE_TYPE = ['leaf', 'water', 'fire', 'wind', 'spark', 'stone', 'frost', 'metal', 'shadow', 'cosmic'];
// Division (the land of Dividia) uses 'd1' to 'd10' where times tables use 1 to 10, and
// facts like "42/6" where times tables use "6x7". Same as js/core/lands.js.
var DIV_TYPE = ['cosmic', 'water', 'leaf', 'stone', 'fire', 'spark', 'frost', 'metal', 'wind', 'shadow'];
function isDiv_(t) { return String(t).charAt(0) === 'd'; }
function tag_(t) { return isDiv_(t) ? '\u00f7' + String(t).slice(1) + 's' : t + 's'; } // "7s" or "\u00f77s"
// A bold ÷ can read as a plus, so in badges and titles it is a plain, thin one.
function signs_(html) { return String(html).replace(/\u00f7/g, '<span style="font-family:Arial,sans-serif;font-weight:400;font-size:1.15em;">\u00f7</span>'); }
function tableType_(t) { return isDiv_(t) ? DIV_TYPE[+String(t).slice(1) - 1] : TABLE_TYPE[t - 1]; }
// "42/6" -> { a: 42, b: 6, ans: 7, sym } and "6x7" -> { a: 6, b: 7, ans: 42, sym }. Null when it isn't a fact in the game.
function fact_(f) {
  var s = String(f), m = /^(10|[1-9])x(10|[1-9])$/.exec(s);
  if (m) return { a: +m[1], b: +m[2], ans: m[1] * m[2], sym: ' \u00d7 ' };
  m = /^(\d{1,3})\/(10|[1-9])$/.exec(s);
  if (!m || String(+m[1]) !== m[1] || +m[1] % +m[2] || +m[1] < +m[2] || m[1] / m[2] > 10) return null;
  return { a: +m[1], b: +m[2], ans: m[1] / m[2], sym: ' \u00f7 ' };
}
var DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']; // weeks run Sunday to Saturday (the device's own time zone)
var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function int_(x, max, min) {
  var n = Math.round(Number(x));
  if (!isFinite(n)) return min || 0;
  return Math.max(min || 0, Math.min(max, n));
}
function intOrNull_(x, max, min) { return x === null || x === undefined || x === '' ? null : int_(x, max, min); }

function weekLabel_(week) {
  var p = week.split('-').map(Number);
  var a = new Date(Date.UTC(p[0], p[1] - 1, p[2])), b = new Date(a.getTime() + 6 * 86400000);
  return a.getUTCMonth() === b.getUTCMonth()
    ? MONTHS[a.getUTCMonth()] + ' ' + a.getUTCDate() + ' to ' + b.getUTCDate()
    : MONTHS[a.getUTCMonth()] + ' ' + a.getUTCDate() + ' to ' + MONTHS[b.getUTCMonth()] + ' ' + b.getUTCDate();
}

function cleanReport_(r, trainer, week) {
  r = r && typeof r === 'object' ? r : {};
  var arr = function (a, n) { return Array.isArray(a) ? a.slice(0, n) : []; };
  var fact = function (x) {
    x = x || {};
    var a = int_(x.a, 12, 1), b = int_(x.b, 12, 1);
    return { a: a, b: b, misses: intOrNull_(x.misses, 999), fastDays: int_(x.fastDays, 7) };
  };
  var mon = function (x) {
    x = x || {};
    // art: the picture's name, "007" for the first Kaimon and the id ("slipocroc") for newer ones.
    var name = String(x.name || ''), art = String(x.art || '');
    if (!/^[A-Za-z][A-Za-z' .-]{0,27}$/.test(name)) return null;
    return { num: int_(x.num, 999, 1), art: /^[a-z0-9-]{1,24}$/.test(art) ? art : '', name: name, n: int_(x.n, 999, 1), type: TYPE_COLORS[x.type] ? x.type : 'water', id: String(x.id || '').replace(/[^a-z0-9-]/g, '').slice(0, 24) };
  };
  var cards = int_(r.cards, 100000), right = Math.min(int_(r.right, 100000), cards);
  var ch = r.change || {}, pr = r.prev || {}, md = r.medals || {}, bt = r.battles || {}, dx = r.dex || {};
  var caughtList = arr(r.caughtList, 8).map(mon).filter(Boolean);
  var newEntries = arr(r.newEntries, 8).map(mon).filter(Boolean);
  var out = {
    trainer: trainer,
    week: week,
    label: weekLabel_(week),
    partial: r.partial === true,
    minutes: int_(r.minutes, 10080),
    daysPlayed: int_(r.daysPlayed, 7),
    cards: cards,
    right: right,
    accuracy: cards ? Math.round((right / cards) * 100) : null,
    daily: DAY_NAMES.map(function (name, i) { var x = arr(r.daily, 7)[i] || {}; return { name: DAY_NAMES.indexOf(x.name) >= 0 ? x.name : name, minutes: int_(x.minutes, 1440), cards: int_(x.cards, 100000) }; }),
    tables: arr(r.tables, 10).map(function (t) {
      t = t || {}; var a = int_(t.answers, 100000), c = Math.min(int_(t.right, 100000), a);
      return { table: int_(t.table, 10, 1), answers: a, right: c, accuracy: a ? Math.round((c / a) * 100) : 0 };
    }).filter(function (t) { return t.answers > 0; }),
    strongest: arr(r.strongest, 5).map(fact),
    trickiest: arr(r.trickiest, 5).map(fact),
    medals: { star: int_(md.star, 200), gold: int_(md.gold, 200), silver: int_(md.silver, 200), bronze: int_(md.bronze, 200) },
    caught: int_(r.caught, 9999),
    caughtList: caughtList,
    newEntries: newEntries,
    dex: { caught: int_(dx.caught, 999), total: int_(dx.total, 999) || 60 },
    battles: { played: int_(bt.played, 999), won: Math.min(int_(bt.won, 999), int_(bt.played, 999)) },
    bestStreak: int_(r.bestStreak, 999),
    prev: { minutes: int_(pr.minutes, 10080), cards: int_(pr.cards, 100000), accuracy: intOrNull_(pr.accuracy, 100) },
    change: { minutes: intOrNull_(ch.minutes, 10080, -10080), cards: intOrNull_(ch.cards, 100000, -100000), accuracy: intOrNull_(ch.accuracy, 100, -100) },
    insights: cleanInsights_(r.insights),
    division: cleanDivision_(r.division),
    brief: cleanBrief_(r.brief),
    isle: { doors: int_((r.isle || {}).doors, 5), runs: int_((r.isle || {}).runs, 7) },
  };
  out.pic = cleanPic_(r.pic, out); // the charts, from 2.3 on
  return out;
}
// The 30-second read (r.brief in js/core/report.js): both lands, what is getting stronger,
// what to work on next and the trend. Kind keys, table keys, fact ids and whole numbers
// only. A game from before 2.0 doesn't send it: null, and the older cards are used.
function anyFact_(f) { return field_(f, 'f') || field_(f, 'df'); }
function anyTable_(t) { return field_(t, 'd') || field_(t, [1, 10]); }
function cleanBrief_(x) {
  if (!x || typeof x !== 'object') return null;
  var arr = function (a, n) { return Array.isArray(a) ? a.slice(0, n) : []; };
  var one = function (o) { return o && typeof o === 'object' ? o : {}; };
  var land = function (l) { return l === 'mul' || l === 'div'; };
  var up = one(x.up), tw = one(x.twin), tip = cleanTip_(x.tip, isDiv_(one(x.tip).t)), cheer = cleanTip_(x.cheer, isDiv_(one(x.cheer).t));
  var lands = arr(x.lands, 2).map(one).filter(function (l) { return land(l.land); }).map(function (l) {
    var c = int_(l.cards, 100000), ok = Math.min(int_(l.right, 100000), c);
    return { land: l.land, cards: c, right: ok, accuracy: c ? Math.round((ok / c) * 100) : null, minutes: int_(l.minutes, 10080), prev: intOrNull_(l.prev, 100) };
  }).filter(function (l) { return l.cards; });
  if (!lands.length) return null;
  var twin = field_(tw.f, 'df') && field_(tw.knows, 'f') ? { f: tw.f, knows: tw.knows, more: int_(tw.more, 99) } : null;
  if (twin && fact_(twin.knows).ans !== fact_(twin.f).a) twin = null;
  var facts = arr(up.facts, 3).map(one).filter(function (y) { return anyFact_(y.f) && field_(y.lv, [2, 5]); }).map(function (y) { return { f: y.f, lv: y.lv }; });
  var trend = arr(x.trend, 4).map(one).filter(function (y) { return /^\d{4}-\d{2}-\d{2}$/.test(y.week); }).map(function (y) {
    return { week: y.week, minutes: int_(y.minutes, 10080), cards: int_(y.cards, 100000), accuracy: intOrNull_(y.accuracy, 100), days: int_(y.days, 7) };
  });
  return {
    lands: lands,
    up: { n: Math.max(facts.length, int_(up.n, 200)), facts: facts, tables: arr(up.tables, 3).map(one).filter(function (y) { return anyTable_(y.t) && field_(y.n, [1, 10]); }).map(function (y) { return { t: y.t, n: y.n }; }) },
    heart: arr(x.heart, 2).map(one).filter(function (y) { return land(y.land); }).map(function (y) { var n = int_(y.n, 100); return { land: y.land, n: n, prev: Math.min(n, int_(y.prev, 100)) }; }),
    cheer: cheer && cheer.k === 'table-up' ? cheer : null,
    twin: twin,
    tricky: arr(x.tricky, 3).map(one).filter(function (y) { return anyFact_(y.f); }).map(function (y) { return { f: y.f, n: int_(y.n, 999, 1) }; }),
    tip: tip && TIP_SPEC[tip.k].cheer !== true ? tip : { k: 'keep' },
    trend: trend.filter(function (y) { return y.cards; }).length >= 3 ? trend : [],
  };
}
// Same words as twinText() in js/core/insights.js.
function twinText_(t) {
  var x = fact_(t.f);
  return {
    title: 'Knows ' + fx_(t.knows) + ', not yet ' + fx_(t.f),
    why: 'They are the same fact, turned around.' + (t.more ? ' ' + t.more + ' more division fact' + (t.more === 1 ? ' is' : 's are') + ' like this.' : ''),
    act: 'Ask: ' + x.b + ' times what makes ' + x.a + '? It\u2019s ' + x.ans + ', so ' + fx_(t.f) + ' = ' + x.ans + '.',
  };
}
// One line about the Cave of X. Same words as isleText() in js/core/report.js.
function isleText_(x) {
  var did = [];
  if (x && x.doors) did.push('opened ' + x.doors + ' door' + (x.doors === 1 ? '' : 's'));
  if (x && x.runs) did.push('played ' + x.runs + ' round' + (x.runs === 1 ? '' : 's'));
  return did.length ? 'Tried algebra: ' + did.join(' and ') + ' in the Cave of X.' : '';
}
// Same words as briefWords() in js/core/report.js.
var LAND_WORD = { mul: 'Multiplying', div: 'Dividing' };
function briefWords_(b) {
  var stronger = [], more = b.up.n - b.up.facts.length;
  if (b.up.n) stronger.push(b.up.n + ' fact' + (b.up.n === 1 ? '' : 's') + ' moved up a level: ' + b.up.tables.map(function (x) { return x.n + ' in the ' + tag_(x.t); }).join(', ') + '.');
  if (b.up.facts.length) stronger.push(b.up.facts.map(function (x) { return fx_(x.f) + ' is now ' + LEVEL_WORDS[x.lv]; }).join(', ') + (more > 0 ? ', and ' + more + ' more.' : '.'));
  if (b.cheer) stronger.push('The ' + tag_(b.cheer.t) + ' went from ' + b.cheer.prev + '% to ' + b.cheer.pct + '% right.');
  var f = b.tricky.length ? b.tricky[0].f : null;
  return {
    lands: b.lands.map(function (x) { return { land: x.land, label: LAND_WORD[x.land], cards: x.cards, minutes: x.minutes, accuracy: x.accuracy, prev: x.prev, text: x.cards + (x.cards === 1 ? ' card, ' : ' cards, ') + x.minutes + ' min, ' + x.accuracy + '% right' }; }),
    stronger: stronger,
    heart: b.heart.map(function (h) { return { land: h.land, label: LAND_WORD[h.land], n: h.n, more: h.n - h.prev, text: h.n + ' of 100 ' + (h.land === 'div' ? 'division' : 'times table') + ' facts known by heart' + (h.n > h.prev ? ' (+' + (h.n - h.prev) + ' this week)' : '') }; }),
    twin: b.twin ? twinText_(b.twin) : null,
    tricky: b.tricky.map(function (x) { return fxa_(x.f); }),
    tip: tipText_(b.tip, 'week'),
    trick: !b.twin && f && b.tip.k !== 'tricky' ? 'A trick for ' + fx_(f) + ': ' + trickOf_(f) : '',
    trend: b.trend.map(function (x, i) { return { label: weekLabel_(x.week).split(' to ')[0], now: i === b.trend.length - 1, minutes: x.minutes, cards: x.cards, accuracy: x.accuracy, days: x.days }; }),
  };
}
// The week's division, or null when there was none.
function cleanDivision_(x) {
  if (!x || typeof x !== 'object') return null;
  var cards = 0, right = 0;
  (Array.isArray(x.tables) ? x.tables.slice(0, 10) : []).forEach(function (t) {
    if (!t || field_(t.table, 'd') === null) return;
    var a = int_(t.answers, 100000); cards += a; right += Math.min(int_(t.right, 100000), a);
  });
  if (!cards) return null;
  var tricky = (Array.isArray(x.trickiest) ? x.trickiest.slice(0, 5) : []).map(function (t) { return t && field_(t.f, 'df'); }).filter(Boolean);
  return { cards: cards, accuracy: Math.round((right / cards) * 100), tricky: tricky.slice(0, 3), insights: cleanInsights_(x.insights, true) };
}

// ---------------------------------------------------------------- insights
// "What to practice next" arrives as kind keys, table numbers, fact ids and
// whole numbers (js/core/insights.js). Anything that doesn't fit a known
// shape is dropped, and every word is built here from fixed templates.

// Field checks: [min, max] for whole numbers, 'f' for a fact id like "7x8". In division
// insights a table ('t') is 'd' ("d7") and a fact is 'df' ("42/6").
var TIP_SPEC = {
  misses: { need: { t: [1, 10], n: [1, 9999], of: [1, 9999] }, opt: { f: 'f', fn: [1, 9999] } },
  tricky: { need: { t: [1, 10], f: 'f', n: [1, 9999] } },
  dip: { need: { t: [1, 10], pct: [0, 100], prev: [0, 100] } },
  rest: { need: { t: [1, 10], d: [1, 999] }, opt: { off: [1, 1] } },
  slow: { need: { t: [1, 10], ds: [1, 999], fs: [1, 60] } },
  almost: { need: { t: [1, 10], lv: [2, 5], n: [1, 9], f: 'f' }, opt: { f2: 'f' } },
  explore: { need: { t: [1, 10], n: [0, 9] }, opt: { off: [1, 1] } },
  comeback: { need: {}, opt: { t: [1, 10] } },
  start: { need: { t: [1, 10] } },
  keep: { need: {} },
  'acc-up': { need: { pct: [0, 100], prev: [0, 100] }, cheer: true },
  'table-up': { need: { t: [1, 10], pct: [0, 100], prev: [0, 100] }, cheer: true },
  clean: { need: { n: [1, 100000] }, cheer: true },
  days: { need: { n: [1, 7] }, cheer: true },
  medals: { need: { n: [1, 200] }, cheer: true },
  more: { need: { n: [1, 10080], prev: [1, 10080] }, cheer: true },
};
var HEAD_SPEC = {
  'new': { need: {} }, empty: { need: {} }, first: { need: { n: [1, 100000] } },
  up: { need: { pct: [0, 100], prev: [0, 100] } }, strong: { need: { pct: [0, 100], n: [1, 100000] } },
  busy: { need: { n: [1, 100000], more: [1, 100000] } }, steady: { need: { n: [1, 100000] }, opt: { pct: [0, 100] } },
};

function field_(v, rule) {
  if (rule === 'd') return typeof v === 'string' && /^d(10|[1-9])$/.test(v) ? v : null;
  if (rule === 'df') return typeof v === 'string' && v.indexOf('/') > 0 && fact_(v) ? v : null;
  if (rule === 'f') return typeof v === 'string' && /^(10|[1-9])x(10|[1-9])$/.test(v) ? v : null;
  return typeof v === 'number' && isFinite(v) && Math.floor(v) === v && v >= rule[0] && v <= rule[1] ? v : null;
}
function shape_(x, specs, div) {
  var rule = function (key, r) { return !div ? r : key === 't' ? 'd' : r === 'f' ? 'df' : r; };
  if (!x || typeof x !== 'object' || typeof x.k !== 'string' || !specs.hasOwnProperty(x.k)) return null;
  var spec = specs[x.k], out = { k: x.k }, key, v;
  for (key in spec.need) { v = field_(x[key], rule(key, spec.need[key])); if (v === null) return null; out[key] = v; }
  for (key in (spec.opt || {})) {
    if (x[key] === undefined || x[key] === null) continue;
    v = field_(x[key], rule(key, spec.opt[key])); if (v === null) return null; out[key] = v;
  }
  return out;
}
function factTable_(f) { var s = String(f); return s.indexOf('/') > 0 ? 'd' + s.split('/')[1] : +s.split('x')[0]; }
function cleanTip_(x, div) {
  var t = shape_(x, TIP_SPEC, div);
  if (!t) return null;
  // The numbers must agree with each other, too.
  if (t.k === 'misses' && (t.n > t.of || (t.f && (factTable_(t.f) !== t.t || !t.fn || t.fn > t.n)) || (!t.f && t.fn))) return null;
  if ((t.k === 'tricky' || t.k === 'almost') && factTable_(t.f) !== t.t) return null;
  if (t.k === 'almost' && t.f2 && (factTable_(t.f2) !== t.t || t.f2 === t.f)) return null;
  return t;
}
function cleanInsights_(x, div) {
  if (!x || typeof x !== 'object') return null;
  var tips = [], used = {};
  (Array.isArray(x.tips) ? x.tips.slice(0, 2) : []).forEach(function (y) {
    var t = cleanTip_(y, div);
    if (!t || (t.t && used[t.t])) return;
    if (t.t) used[t.t] = true;
    tips.push(t);
  });
  var up = [];
  (x.trend && Array.isArray(x.trend.up) ? x.trend.up.slice(0, 10) : []).forEach(function (t) { if (field_(t, div ? 'd' : [1, 10]) !== null && up.indexOf(t) < 0) up.push(t); });
  var talk = cleanTalk_(x.talk);
  if (!tips.length && !talk) return null;
  var heart = shape_(x.heart && typeof x.heart === 'object' ? { k: 'heart', n: x.heart.n, prev: x.heart.prev } : null, { heart: { need: { n: [0, 100], prev: [0, 100] } } });
  return { period: x.period === 'last7' ? 'last7' : 'week', head: shape_(x.head, HEAD_SPEC), tips: tips, up: up, talk: talk, heart: heart };
}

// "Talk about it": one question a week, as a style key, a fact id and a source key.
var TALK_STYLES = ['way', 'turn', 'story', 'pattern'];
var TALK_SRC = { tricky: 'A tricky one this week.', fixed: 'Getting stronger this week.', often: 'Practiced a lot this week.', start: 'An easy one to start.' };
var TALK_TIP = 'Praise the thinking and sticking with it, not just the answer.';
var STORY = [['packs', 'juice box', 'juice boxes'], ['bags', 'apple', 'apples'], ['boxes', 'crayon', 'crayons'], ['plates', 'cookie', 'cookies'], ['nests', 'egg', 'eggs'], ['jars', 'marble', 'marbles']];
function talkFits_(k, a, b) {
  if (k === 'way') return true;
  if (k === 'turn') return a !== b && a > 1 && b > 1;
  if (k === 'story') return a > 1 && b > 1;
  if (k === 'pattern') return (a === 9 && b >= 2) || a === 5 || a === 10 || a === 2 || (a > 1 && b >= 3);
  return false;
}
function cleanTalk_(x) {
  if (!x || typeof x !== 'object' || TALK_STYLES.indexOf(x.k) < 0 || field_(x.f, 'f') === null) return null;
  var ab = String(x.f).split('x').map(Number);
  if (!talkFits_(x.k, ab[0], ab[1])) return null;
  return { k: x.k, f: x.f, src: TALK_SRC.hasOwnProperty(x.src) ? x.src : '' };
}
// Words for the talk question: { lead, q, a } as plain text. Same templates as talkText() in js/core/insights.js.
function talkText_(talk, name) {
  if (!talk) return null;
  var ab = String(talk.f).split('x').map(Number), a = ab[0], b = ab[1], ans = a * b;
  var lead = TALK_SRC[talk.src] || '';
  switch (talk.k) {
    case 'way': return { lead: lead, q: 'Ask ' + name + ': how could you figure out ' + a + ' \u00d7 ' + b + ' if you forgot it?', a: 'One way: ' + trick_(a, b) };
    case 'turn': return { lead: lead, q: 'Ask ' + name + ': is ' + a + ' \u00d7 ' + b + ' the same as ' + b + ' \u00d7 ' + a + '? Which one is easier to work out?', a: 'Yes, both are ' + ans + '. Turning a fact around is a great trick.' };
    case 'story':
      var st = STORY[ans % STORY.length];
      return { lead: lead, q: 'Ask ' + name + ' to make up a story for ' + a + ' \u00d7 ' + b + '.', a: 'Like ' + a + ' ' + st[0] + ' with ' + b + ' ' + (b === 1 ? st[1] : st[2]) + ' in each. That makes ' + ans + ' ' + st[2] + '.' };
    default:
      if (a === 9 && b >= 2) return { lead: lead, q: 'Ask ' + name + ': what do you notice about the digits in the 9s answers? Try ' + a + ' \u00d7 ' + b + ' = ' + ans + '.', a: 'The digits add up to 9: ' + String(ans).split('').join(' + ') + ' = 9.' };
      if (a === 5) return { lead: lead, q: 'Ask ' + name + ': what do you notice about how the 5s answers end?', a: 'They all end in 5 or 0, like ' + a + ' \u00d7 ' + b + ' = ' + ans + '.' };
      if (a === 10) return { lead: lead, q: 'Ask ' + name + ': what do you notice about the 10s answers?', a: 'They all end in 0. ' + b + ' \u00d7 10 is ' + b + ' with a 0 on the end: ' + ans + '.' };
      if (a === 2) return { lead: lead, q: 'Ask ' + name + ': what do you notice about the 2s answers?', a: 'They are all even numbers. ' + a + ' \u00d7 ' + b + ' is a double: ' + b + ' + ' + b + ' = ' + ans + '.' };
      var list = []; for (var i = 1; i <= b; i++) list.push(a * i);
      return { lead: lead, q: 'Ask ' + name + ' to count by ' + a + 's up to ' + a + ' \u00d7 ' + b + '.', a: list.join(', ') + '. Counting by ' + a + 's lands on ' + ans + '.' };
  }
}
// "By heart: 42 of 100 (+6 this week)": facts answered right and fast lately.
function heartText_(h, period) {
  if (!h) return '';
  var ch = h.n - h.prev, W = TIP_WORDS[period] || TIP_WORDS.week;
  return 'By heart: ' + h.n + ' of 100' + (ch > 0 ? ' (+' + ch + ' ' + W.inn + ')' : '');
}
function heartHTML_(h, period) {
  if (!h) return '';
  var ch = h.n - h.prev, W = TIP_WORDS[period] || TIP_WORDS.week;
  return '<div style="font-family:' + FONT + ';font-size:16px;line-height:24px;color:' + INK2 + ';margin:0 0 12px 0;">'
    + '<span style="display:inline-block;width:20px;height:20px;line-height:18px;margin-right:6px;border:2px solid ' + INK + ';border-radius:6px;background:#CFE5FF;color:#0F4C9E;font-size:13px;font-weight:700;text-align:center;vertical-align:-3px;">&#10003;</span>'
    + '<b style="color:' + INK + ';">By heart: ' + h.n + ' of 100</b> facts'
    + (ch > 0 ? ' <span style="display:inline-block;padding:0 8px;border-radius:99px;background:#DDF3E0;color:#1E5E28;font-size:13px;font-weight:700;line-height:20px;white-space:nowrap;">+' + ch + ' ' + W.inn + '</span>' : '')
    + '</div>';
}

// The "Talk about it" block (HTML), under What to practice next.
function talkHTML_(talk, name, img, top) {
  var w = talkText_(talk, name);
  if (!w) return '';
  return '<div style="' + (top ? 'margin-top:14px;padding-top:16px;border-top:2px dashed #D3DCEA;' : '') + 'font-family:' + FONT + ';color:' + INK + ';">'
    + '<div style="font-size:17px;font-weight:700;line-height:22px;">Talk about it'
    + '<span style="display:inline-block;margin-left:8px;padding:0 8px;border-radius:99px;background:' + SKY + ';color:#123F8C;font-size:12px;font-weight:700;line-height:19px;vertical-align:2px;">About 2 minutes</span></div>'
    + (w.lead ? '<div style="font-size:14px;line-height:20px;color:' + INK2 + ';padding-top:2px;">' + esc_(w.lead) + '</div>' : '')
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;margin-top:8px;"><tr>'
    + '<td style="padding:12px 14px;background:#EEF6FF;border:2px solid #B6DBFF;border-radius:16px;font-family:' + FONT + ';">'
    + '<div style="font-size:17px;font-weight:700;line-height:23px;color:' + INK + ';">' + esc_(w.q) + '</div>'
    + '<div style="font-size:15px;line-height:21px;color:' + INK2 + ';padding-top:6px;"><b style="color:#123F8C;">If they get stuck:</b> ' + esc_(w.a) + '</div>'
    + '</td></tr></table>'
    + '<div style="font-size:13px;line-height:19px;color:' + INK2 + ';padding-top:8px;">' + esc_(TALK_TIP) + '</div>'
    + '</div>';
}

// Words for one tip: { title, why, act } as plain text. Same templates as
// tipText() in js/core/insights.js.
var TIP_WORDS = { week: { inn: 'this week', prev: 'last week' }, last7: { inn: 'in the last 7 days', prev: 'the 7 days before' } };
var LEVEL_WORDS = ['', '', 'Bronze', 'Silver', 'Gold', 'Star'];
function fx_(f) { var x = fact_(f); return x.a + x.sym + x.b; }
function fxa_(f) { return fx_(f) + ' = ' + fact_(f).ans; }
// The trick for any fact. Dividing is multiplying with a number missing (trickFor in js/core/facts.js).
function trickOf_(f) {
  var x = fact_(f);
  if (String(f).indexOf('/') < 0) return trick_(x.a, x.b);
  return 'Think ' + x.b + ' \u00d7 ? = ' + x.a + '. ' + x.b + ' \u00d7 ' + x.ans + ' = ' + x.a + ', so ' + x.a + ' \u00f7 ' + x.b + ' = ' + x.ans + '.';
}
function span_(d) { return d < 14 ? d + ' days' : Math.floor(d / 7) + ' weeks'; }
function tipText_(tip, period) {
  var W = TIP_WORDS[period] || TIP_WORDS.week, t = tip.t ? tag_(tip.t) : '', hi5 = 'Worth a high five.';
  switch (tip.k) {
    case 'misses': return { title: 'Practice the ' + t, why: (tip.n === tip.of ? 'All ' + tip.n : tip.n + ' of the ' + tip.of) + ' misses ' + W.inn + ' were ' + t + (tip.f ? ' (' + fx_(tip.f) + ' most often)' : '') + '.', act: 'Play a few short rounds of just the ' + t + '.' };
    case 'tricky': return { title: 'Learn ' + fxa_(tip.f), why: 'Missed ' + tip.n + ' times ' + W.inn + '.', act: 'Teacher K\'s trick: ' + trickOf_(tip.f) };
    case 'dip': return { title: 'Review the ' + t, why: tip.pct + '% right ' + W.inn + ', from ' + tip.prev + '% ' + W.prev + '.', act: 'A short round of ' + t + ' a day brings it back.' };
    case 'rest': return { title: 'Try the ' + t + ' again', why: 'Not practiced in ' + span_(tip.d) + '.', act: tip.off ? 'The ' + t + ' are off in Settings. Turn them on, or play one round.' : 'One round keeps those facts fresh.' };
    case 'slow': return { title: 'Speed up the ' + t, why: 'Mostly right, but about ' + (tip.ds / 10).toFixed(1) + ' seconds each. Fast is ' + tip.fs + ' seconds or less.', act: 'Short daily rounds build speed. Fast answers earn Silver and Gold.' };
    case 'almost': return { title: 'Almost ' + LEVEL_WORDS[tip.lv] + ' on the ' + t, why: tip.n + ' of 10 facts are ' + LEVEL_WORDS[tip.lv] + ' or better.', act: 'Practice ' + fx_(tip.f) + (tip.f2 ? ' and ' + fx_(tip.f2) : '') + ' to finish.' };
    case 'explore': return tip.n
      ? { title: 'Explore the ' + t, why: tip.n + ' of the 10 facts tried so far.', act: 'A few more ' + t + ' rounds fill in the rest.' }
      : { title: 'Start the ' + t, why: 'Not tried yet. Ready for something new.', act: tip.off ? 'Turn on the ' + t + ' in Settings, or play one round.' : 'Play a ' + t + ' round to meet new facts.' };
    case 'comeback': return { title: 'Play a short round', why: 'No cards ' + W.inn + '.', act: 'Five minutes a day keeps the facts fresh.' + (t ? ' The ' + t + ' are a good place to start.' : '') };
    case 'start': return { title: 'Start with the ' + t, why: 'A friendly first table for quick wins.', act: 'Play one round together to see how it works.' };
    case 'keep': return { title: 'Keep it going', why: 'No trouble spots ' + W.inn + '.', act: 'A short round each day keeps every fact fresh.' };
    case 'acc-up': return { title: 'Great trend', why: tip.pct + '% right ' + W.inn + ', up from ' + tip.prev + '%.', act: hi5 };
    case 'table-up': return { title: 'The ' + t + ' are getting stronger', why: tip.pct + '% right ' + W.inn + ', up from ' + tip.prev + '%.', act: hi5 };
    case 'clean': return { title: 'No misses', why: tip.n + ' cards ' + W.inn + ' without a single miss.', act: 'Ready for a new table?' };
    case 'days': return { title: 'Great habit', why: period === 'last7' ? 'Played on ' + tip.n + ' of the last 7 days.' : 'Played on ' + tip.n + ' days ' + W.inn + '.', act: 'Little and often is the best way to learn.' };
    case 'medals': return { title: tip.n + ' new medals', why: 'Facts moved up a level ' + W.inn + '.', act: hi5 };
    case 'more': return { title: 'More practice', why: tip.n + ' minutes ' + W.inn + ', up from ' + tip.prev + '.', act: hi5 };
    default: return null;
  }
}
function headText_(head, period) {
  var W = TIP_WORDS[period] || TIP_WORDS.week;
  switch (head && head.k) {
    case 'new': return { title: 'Ready for a first round', sub: '' };
    case 'empty': return { title: 'Time for a short round', sub: 'no cards ' + W.inn + '.' };
    case 'first': return { title: period === 'last7' ? 'A great start' : 'A great first week', sub: head.n + ' cards so far.' };
    case 'up': return { title: 'Sharper than ' + W.prev, sub: head.pct + '% right, up from ' + head.prev + '%.' };
    case 'strong': return { title: 'Super accurate', sub: head.pct + '% right on ' + head.n + ' cards.' };
    case 'busy': return { title: 'More practice than ' + W.prev, sub: head.n + ' cards, ' + head.more + ' more.' };
    case 'steady': return { title: 'Steady practice', sub: head.n + ' cards' + (head.pct !== undefined ? ', ' + head.pct + '% right' : '') + '.' };
    default: return null;
  }
}
// The headline as one sentence. Same as headLine() in js/core/insights.js.
function headLine_(head, period) {
  var h = headText_(head, period);
  return !h ? '' : h.sub ? h.title + ': ' + h.sub : h.title + '!';
}

// ---------------------------------------------------------------- email design
// Email-safe: tables, inline styles, 600px wide, images by absolute URL.

var INK = '#14213D', INK2 = '#4A5675', SKY = '#CFE8FF', CORAL = '#FF6B4A', GRASS = '#3FA34D';
var FONT = "'Fredoka', 'Trebuchet MS', Arial, sans-serif";

function esc_(s) {
  return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
}
function possessive_(name) { return name + (/s$/i.test(name) ? '\u2019' : '\u2019s'); }
function plural_(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }

// A short "how to think about it" trick, same as the game's (js/core/facts.js).
function trick_(a, b) {
  var order = [1, 10, 2, 5, 9, 4, 3, 8, 6, 7];
  var t = order.filter(function (x) { return x === a || x === b; })[0];
  var n = t === a ? b : a, ans = a * b;
  switch (t) {
    case 1: return 'Anything times 1 stays the same: ' + n + '.';
    case 10: return 'Times 10: put a 0 on the end. ' + n + ' becomes ' + ans + '.';
    case 2: return 'Times 2 is a double: ' + n + ' + ' + n + ' = ' + ans + '.';
    case 5: return 'Times 5 is half of times 10. ' + n + ' \u00d7 10 = ' + n * 10 + ', and half is ' + ans + '.';
    case 9: return 'Times 9: do times 10, then take away one ' + n + '. ' + n * 10 + ' \u2212 ' + n + ' = ' + ans + '.';
    case 4: return 'Times 4: double, then double again. ' + n + ' \u2192 ' + n * 2 + ' \u2192 ' + ans + '.';
    case 3: return 'Times 3: a double, plus one more ' + n + '. ' + n * 2 + ' + ' + n + ' = ' + ans + '.';
    case 8: return 'Times 8: double three times. ' + n + ' \u2192 ' + n * 2 + ' \u2192 ' + n * 4 + ' \u2192 ' + ans + '.';
    case 6: return 'Times 6: times 5, plus one more ' + n + '. ' + n * 5 + ' + ' + n + ' = ' + ans + '.';
    case 7: return 'Times 7: times 5, plus times 2. ' + n * 5 + ' + ' + n * 2 + ' = ' + ans + '.';
    default: return 'Skip count by ' + a + ', ' + b + ' times. You land on ' + ans + '.';
  }
}


function card_(inner, opt) {
  opt = opt || {};
  return '<tr><td style="padding:' + (opt.top || 16) + 'px 0 0 0;">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background:' + (opt.bg || '#FFFFFF') + ';border:3px solid ' + INK + ';border-radius:22px;">'
    + '<tr><td class="kp" style="padding:' + (opt.pad || '20px 22px') + ';font-family:' + FONT + ';color:' + INK + ';">' + inner + '</td></tr></table></td></tr>';
}
function h2_(s) { return '<div style="font-family:' + FONT + ';font-size:19px;font-weight:700;line-height:24px;color:' + INK + ';margin:0 0 12px 0;">' + s + '</div>'; }




// A quiet week: one table that is a good place to start again (from checked data).
function startLine_(ins) {
  var tip = ins && ins.tips.filter(function (x) { return x.k === 'comeback' && x.t; })[0];
  return tip ? ' The ' + tag_(tip.t) + ' are a good place to start.' : '';
}

// Everything to practice next: the times tables tips, then what division needs. "No
// trouble spots" only stays when there are none in either land.
function allTips_(d) {
  var ins = d.insights || { period: 'week', head: null, tips: [], up: [], talk: null, heart: null };
  var spots = d.division && d.division.insights ? d.division.insights.tips.filter(function (t) { return t.k !== 'keep' && TIP_SPEC[t.k].cheer !== true; }) : [];
  if (!spots.length) return d.insights;
  var out = {}, k; for (k in ins) out[k] = ins[k];
  out.tips = ins.tips.filter(function (t) { return t.k !== 'keep' && t.k !== 'comeback'; }).concat(spots);
  return out;
}
// "40 cards, 85% right." and the facts that got away.
function divisionLine_(v) { return v.cards + (v.cards === 1 ? ' card, ' : ' cards, ') + v.accuracy + '% right.' + (v.tricky.length ? ' Tricky ones: ' + v.tricky.map(fxa_).join(', ') + '.' : ' No misses.'); }

// The "What to practice next" card for the report email.
function insightsHTML_(ins, img, name) {
  if (!ins.tips.length) return talkHTML_(ins.talk, name, img, false);
  var head = headLine_(ins.head, ins.period);
  var out = h2_('What to practice next');
  if (head) out += '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;margin:0 0 14px 0;"><tr>'
    + '<td style="padding:10px 14px;background:#FFF6D6;border:2px solid #F2D27A;border-radius:14px;font-family:' + FONT + ';font-size:16px;line-height:22px;color:' + INK2 + ';">'
    + '<b style="color:' + INK + ';">' + esc_(head) + '</b></td></tr></table>';
  out += heartHTML_(ins.heart, ins.period);
  out += '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;">';
  ins.tips.forEach(function (tip, i) {
    var w = tipText_(tip, ins.period);
    if (!w) return;
    var cheer = TIP_SPEC[tip.k].cheer === true;
    var c = tip.t ? TYPE_COLORS[tableType_(tip.t)] : null;
    var badge = c
      ? '<div style="width:50px;height:50px;line-height:46px;border:2px solid ' + INK + ';border-radius:14px;background:' + c[1] + ';color:' + c[2] + ';font-family:' + FONT + ';font-size:19px;font-weight:700;text-align:center;">' + signs_(tag_(tip.t)) + '</div>'
      : '<div style="width:50px;height:50px;border:2px solid ' + INK + ';border-radius:14px;background:' + (cheer ? '#FFF8DC' : SKY) + ';text-align:center;"><img src="' + img(cheer ? 'star.png' : 'ball.png') + '" width="32" height="32" alt="" style="display:inline-block;margin-top:8px;border:0;"></div>';
    var tag = '';
    out += '<tr><td width="62" valign="top" style="padding:' + (i ? 12 : 2) + 'px 12px 12px 0;' + (i ? 'border-top:2px solid #EEF2F8;' : '') + '">' + badge + '</td>'
      + '<td valign="top" style="padding:' + (i ? 12 : 2) + 'px 0 12px 0;' + (i ? 'border-top:2px solid #EEF2F8;' : '') + 'font-family:' + FONT + ';color:' + INK + ';">'
      + '<div style="font-size:18px;font-weight:700;line-height:23px;">' + signs_(esc_(w.title)) + tag + '</div>'
      + '<div style="font-size:15px;line-height:21px;color:' + INK2 + ';padding-top:2px;">' + esc_(w.why) + '</div>'
      + '<div style="font-size:15px;line-height:21px;font-weight:600;color:' + (cheer ? '#5C3B00' : '#123F8C') + ';padding-top:4px;">' + (cheer ? '' : '&#9656;&nbsp;') + esc_(w.act) + '</div>'
      + '</td></tr>';
  });
  out += '</table>';
  out += talkHTML_(ins.talk, name, img, true);
  return out;
}

// ---- the 2.0 cards, from d.brief
// A chip like "+6 this week" (green) or "-4" (soft).
function chip_(s, good) { return '<span style="display:inline-block;padding:0 9px;border-radius:99px;background:' + (good ? '#DDF3E0' : '#EEF2F8') + ';color:' + (good ? '#1E5E28' : INK2) + ';font-size:14px;font-weight:700;line-height:21px;white-space:nowrap;">' + s + '</span>'; }
// A fact never breaks over two lines.
function facts_(html) { return signs_(html.replace(/\d+ [\u00d7\u00f7] \d+( = \d+)?/g, '<span style="white-space:nowrap;">$&</span>')); }
function p_(html, top) { return '<div style="font-size:16px;line-height:23px;color:' + INK + ';padding-top:' + (top || 0) + 'px;">' + html + '</div>'; }
// The land's sign in a tile: the \u00f7 is big, thin and in Arial, so it can't be taken for a plus.
function signTile_(land) {
  return '<div style="width:46px;height:46px;border:2px solid ' + INK + ';border-radius:14px;background:' + (land === 'div' ? '#DCEBFF' : '#DDF3E0') + ';text-align:center;font-family:Arial,sans-serif;font-size:34px;font-weight:400;line-height:44px;color:' + INK + ';">' + (land === 'div' ? '\u00f7' : '\u00d7') + '</div>';
}
// "22 more minutes than last week. Last week: 84% right."
function vsLast_(d) {
  if (!d.prev.cards) return '';
  var m = d.change.minutes, out = [];
  if (m) out.push(Math.abs(m) + (m > 0 ? ' more' : ' fewer') + ' minute' + (Math.abs(m) === 1 ? '' : 's') + ' than last week.');
  if (d.change.accuracy) out.push('Last week: ' + d.prev.accuracy + '% right.');
  return out.length ? '<div style="font-size:15px;line-height:21px;color:' + INK2 + ';">' + out.join(' ') + '</div>' : '';
}
function landsCard_(w) {
  return card_('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' + w.lands.map(function (x, i) {
    var line = i ? 'border-top:2px solid #EEF2F8;' : '', gap = 'padding:' + (i ? 12 : 0) + 'px 0 ' + (i < w.lands.length - 1 ? 12 : 0) + 'px 0;';
    var ch = x.prev === null ? 0 : x.accuracy - x.prev;
    return '<tr><td width="60" valign="middle" style="' + gap + line + '">' + signTile_(x.land) + '</td><td valign="middle" style="' + gap + line + 'font-family:' + FONT + ';color:' + INK + ';">'
      + '<div style="font-size:18px;font-weight:700;line-height:23px;">' + x.label + (ch ? ' ' + chip_((ch > 0 ? 'up from ' : 'was ') + x.prev + '%', ch > 0) : '') + '</div>'
      + '<div style="font-size:16px;line-height:22px;color:' + INK2 + ';"><b style="color:' + INK + ';">' + x.cards + '</b> card' + (x.cards === 1 ? '' : 's') + ' &middot; <b style="color:' + INK + ';">' + x.minutes + '</b> min &middot; <b style="color:' + INK + ';">' + x.accuracy + '%</b> right</div></td></tr>';
  }).join('') + '</table>', { pad: '16px 20px' });
}
function strongerCard_(w, head, isle) {
  var out = h2_('Getting stronger');
  if (head) out += '<div style="font-size:17px;font-weight:700;line-height:23px;padding-bottom:4px;">' + esc_(head) + '</div>';
  w.stronger.forEach(function (s, i) { out += p_(facts_(esc_(s)), i ? 4 : 0); });
  if (w.heart.length) out += '<div style="padding-top:10px;">' + w.heart.map(function (h) {
    return '<div style="font-size:16px;line-height:25px;color:' + INK2 + ';"><b style="color:' + INK + ';">' + h.n + ' of 100</b> ' + (h.land === 'div' ? 'division' : 'times table') + ' facts by heart' + (h.more > 0 ? ' ' + chip_('+' + h.more + ' this week', true) : '') + '</div>';
  }).join('') + '</div>';
  if (isle) out += p_(esc_(isle).replace('of X', 'of&nbsp;X'), 8);
  return card_(out, { bg: '#F4FCF2', pad: '18px 22px' });
}
function nextCard_(b, w) {
  var out = h2_('Work on next');
  var row = function (x, first) {
    return '<div style="' + (first ? '' : 'margin-top:12px;padding-top:12px;border-top:2px solid #EEF2F8;') + '"><div style="font-size:18px;font-weight:700;line-height:24px;">' + facts_(esc_(x.title)) + '</div>'
      + '<div style="font-size:16px;line-height:22px;color:' + INK2 + ';padding-top:2px;">' + facts_(esc_(x.why)) + '</div>'
      + '<div style="font-size:16px;line-height:22px;font-weight:600;color:#123F8C;padding-top:4px;">' + facts_(esc_(x.act)) + '</div></div>';
  };
  if (w.twin) out += '<div style="padding:12px 14px;background:#FFF6D6;border:2px solid #F2D27A;border-radius:16px;margin-bottom:12px;">' + row(w.twin, true) + '</div>';
  if (w.tip && !(w.twin && b.tip.k === 'keep')) out += row(w.tip, true);
  if (w.tricky.length) out += '<div style="padding-top:12px;font-size:0;line-height:0;">' + w.tricky.map(function (f) {
    return '<span style="display:inline-block;margin:0 8px 8px 0;padding:3px 12px;border:2px solid ' + INK + ';border-radius:12px;background:#FFE9E2;font-family:' + FONT + ';font-size:17px;font-weight:600;line-height:26px;color:' + INK + ';white-space:nowrap;">' + facts_(esc_(f)) + '</span>';
  }).join('') + '</div>';
  if (w.trick) out += '<div style="font-size:16px;line-height:22px;color:' + INK2 + ';padding-top:4px;">' + facts_(esc_(w.trick)) + '</div>';
  return card_(out, { pad: '18px 22px' });
}
// Four weeks in rows: a bar for the minutes, then how much was right and the days played.
function trendCard_(w) {
  var most = Math.max.apply(null, w.trend.map(function (x) { return x.minutes; }).concat([1]));
  var td = 'font-family:' + FONT + ';font-size:15px;line-height:20px;padding:5px 0;color:';
  return card_(h2_('Week by week') + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' + w.trend.map(function (x) {
    var c = x.now ? INK : INK2, bold = x.now ? 'font-weight:700;' : '';
    return '<tr><td style="' + td + c + ';' + bold + 'white-space:nowrap;padding-right:12px;">' + (x.now ? 'This week' : esc_(x.label)) + '</td>'
      + (x.cards ? '<td width="100%" style="' + td + c + ';padding-right:12px;"><div style="width:' + Math.max(6, Math.round(x.minutes / most * 100)) + '%;height:14px;border:2px solid ' + INK + ';border-radius:99px;background:' + (x.now ? GRASS : '#B6DBFF') + ';font-size:0;line-height:0;">&nbsp;</div></td>'
        + '<td align="right" style="' + td + c + ';' + bold + 'white-space:nowrap;">' + x.minutes + ' min &middot; ' + x.accuracy + '% &middot; ' + x.days + ' day' + (x.days === 1 ? '' : 's') + '</td>'
        : '<td colspan="2" align="right" style="' + td + INK2 + ';">No play</td>') + '</tr>';
  }).join('') + '</table>', { pad: '18px 22px 14px 22px' });
}

function renderReportEmail_(d, opt) {
  opt = opt || {};
  var base = opt.base || ASSET_BASE, app = opt.appUrl || APP_URL;
  // ?v= makes Gmail fetch fresh copies when the pictures change (its image proxy caches by address).
  var img = function (f) { return base + f + '?v=' + IMG_VERSION; };
  var empty = !d.cards && !d.minutes;
  var rows = [];

  // Header art and title
  rows.push('<tr><td style="padding:0;">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background:#FFFFFF;border:3px solid ' + INK + ';border-radius:24px;overflow:hidden;">'
    + '<tr><td style="padding:0;line-height:0;font-size:0;"><a href="' + app + '"><img src="' + img((!d.cards && !d.minutes) ? 'header-quiet.jpg' : 'header-report.jpg') + '" width="594" alt="Kaimon Math" style="display:block;width:100%;max-width:594px;height:auto;border:0;border-radius:21px 21px 0 0;"></a></td></tr>'
    + '<tr><td class="kp" style="padding:18px 22px 20px 22px;border-top:3px solid ' + INK + ';">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>'
    + '<td width="104" valign="middle" style="padding:0 16px 0 0;"><div style="width:96px;height:96px;border:3px solid ' + INK + ';border-radius:50%;background:' + SKY + ';overflow:hidden;text-align:center;"><img src="' + (opt.image || img('trainer-kai.png')) + '" width="96" height="96" alt="" style="display:block;width:96px;height:96px;border:0;"></div></td>'
    + '<td valign="middle" style="font-family:' + FONT + ';color:' + INK + ';">'
    + '<div style="font-size:13px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#2D7FF9;line-height:18px;">' + (opt.test ? 'Test report' + (d.partial ? ' &middot; this week so far' : '') : 'Weekly report') + '</div>'
    + '<div style="font-size:30px;font-weight:700;line-height:36px;margin:2px 0;">' + esc_(possessive_(d.trainer)) + ' week</div>'
    + '<div style="font-size:17px;line-height:22px;color:' + INK2 + ';">' + esc_(d.label) + '</div>'
    + (empty ? '' : '<div style="font-size:16px;line-height:22px;color:' + INK + ';padding-top:6px;"><span style="white-space:nowrap;"><b>' + d.cards + '</b> ' + (d.cards === 1 ? 'card' : 'cards') + ' &middot;</span> <span style="white-space:nowrap;"><b>' + (d.accuracy === null ? 0 : d.accuracy) + '%</b> right &middot;</span> <span style="white-space:nowrap;"><b>' + d.daysPlayed + '</b> of 7 days</span></div>' + vsLast_(d))
    + '</td></tr></table></td></tr></table></td></tr>');

  if (empty) {
    rows.push(card_('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>'
      + '<td width="96" valign="middle"><img src="' + img('kaizo-sleep.png') + '" width="84" height="84" alt="" style="display:block;width:84px;height:84px;border:0;"></td>'
      + '<td valign="middle" style="font-family:' + FONT + ';color:' + INK + ';padding-left:10px;"><div style="font-size:20px;font-weight:700;line-height:26px;">No cards this week</div><div style="font-size:16px;line-height:22px;color:' + INK2 + ';">Kaizo is napping. A few minutes a day keeps the facts fresh.' + startLine_(d.insights) + '</div></td>'
      + '</tr></table>'));
    // Talk about it, even in a quiet week
    if (d.insights && d.insights.talk) rows.push(card_(talkHTML_(d.insights.talk, d.trainer, img, false), { pad: '20px 22px 18px 22px' }));
  } else {
    // Days of the week
    var dots = d.daily.map(function (x) {
      var on = x.minutes > 0 || x.cards > 0;
      return '<td align="center" width="14%" style="font-family:' + FONT + ';padding:0 2px;">'
        + '<div style="width:34px;height:34px;line-height:34px;margin:0 auto;border-radius:50%;border:2px solid ' + (on ? INK : '#C9D2E0') + ';background:' + (on ? GRASS : '#F1F4F8') + ';color:' + (on ? '#FFFFFF' : '#9AA6BD') + ';font-size:13px;font-weight:700;text-align:center;">' + (on ? x.minutes : '') + '</div>'
        + '<div style="font-size:13px;line-height:18px;padding-top:4px;color:' + (on ? INK : '#9AA6BD') + ';font-weight:600;">' + x.name + '</div></td>';
    }).join('');
    rows.push(card_(h2_('Minutes each day') + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>' + dots + '</tr></table>', { pad: '18px 16px 16px 16px' }));

    var w = d.brief ? briefWords_(d.brief) : null;
    if (w) {
      if (d.division) rows.push(landsCard_(w));
      rows.push(strongerCard_(w, d.insights && headLine_(d.insights.head, d.insights.period), isleText_(d.isle)));
      rows.push(nextCard_(d.brief, w));
      if (w.trend.length) rows.push(trendCard_(w));
      if (d.insights && d.insights.talk) rows.push(card_(talkHTML_(d.insights.talk, d.trainer, img, false), { pad: '18px 22px' }));
    }
    // What to practice next, from a game before 2.0 (built here from checked insight data)
    var next = w ? null : allTips_(d);
    if (next && (next.tips.length || next.talk)) rows.push(card_(insightsHTML_(next, img, d.trainer), { pad: '20px 22px 18px 22px' }));
    if (d.division && !w) rows.push(card_(h2_('Division this week') + '<div style="font-size:16px;line-height:23px;color:' + INK2 + ';">' + esc_(divisionLine_(d.division)) + '</div>', { pad: '18px 22px 18px 22px' }));

    // Wins, compact: one row of small chips
    var wins = [];
    [['star', 'Star'], ['gold', 'Gold'], ['silver', 'Silver'], ['bronze', 'Bronze']].forEach(function (m) {
      if (!w && d.medals[m[0]]) wins.push([img('medal-' + m[0] + '.png'), d.medals[m[0]], 'new ' + m[1]]);
    });
    if (d.caught) wins.push([img('ball.png'), d.caught, 'caught']);
    if (d.newEntries.length) wins.push([img('balls.png'), d.newEntries.length, 'new in the Kaidex']);
    if (d.battles.won) wins.push([img('star.png'), d.battles.won, d.battles.won === 1 ? 'battle won' : 'battles won']);
    if (d.bestStreak) wins.push([img('streak.png'), d.bestStreak, 'best streak']);
    if (wins.length) {
      rows.push(card_(h2_('This week’s wins') + '<div style="font-size:0;line-height:0;">' + wins.map(function (x) {
        return '<table role="presentation" align="left" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;margin:0 8px 8px 0;background:#FFF8DC;border:2px solid ' + INK + ';border-radius:14px;"><tr>'
          + '<td style="padding:5px 2px 5px 7px;"><img src="' + x[0] + '" width="26" height="26" alt="" style="display:block;width:26px;height:26px;border:0;"></td>'
          + '<td style="padding:5px 10px 5px 4px;font-family:' + FONT + ';color:' + INK + ';font-size:15px;line-height:20px;white-space:nowrap;"><b>' + x[1] + '</b> <span style="color:' + INK2 + ';">' + x[2] + '</span></td></tr></table>';
      }).join('') + '</div>', { pad: '18px 22px 10px 22px' }));
    }
  }

  // Button
  rows.push('<tr><td align="center" style="padding:22px 0 4px 0;">'
    + '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;"><tr><td align="center" style="background:' + CORAL + ';border:3px solid ' + INK + ';border-radius:18px;box-shadow:0 4px 0 ' + INK + ';">'
    + '<a href="' + app + '" style="display:inline-block;padding:13px 28px;font-family:' + FONT + ';font-size:18px;font-weight:700;color:#FFFFFF;text-decoration:none;">Play Kaimon Math</a></td></tr></table></td></tr>');

  // Footer
  rows.push('<tr><td align="center" style="padding:18px 16px 8px 16px;font-family:' + FONT + ';font-size:13px;line-height:19px;color:' + INK2 + ';">'
    + 'You get this because you backed up ' + esc_(possessive_(d.trainer)) + ' progress with this email, or said yes when a grown-up added you.<br>'
    + (opt.stopUrl ? '<a href="' + esc_(opt.stopUrl) + '" style="color:' + INK2 + ';">Stop ' + esc_(possessive_(d.trainer)) + ' weekly report</a> &middot; ' : '')
    + '<a href="' + app + '" style="color:' + INK2 + ';">brwilliams88.github.io/kaimon-multiply</a></td></tr>');

  return shell_(possessive_(d.trainer) + ' weekly report',
    empty ? 'No cards this week. A few minutes a day keeps the facts fresh.' : d.cards + ' cards, ' + d.accuracy + '% right, ' + d.minutes + (d.minutes === 1 ? ' minute' : ' minutes') + ' this week.',
    rows.join(''));
}

// ---------------------------------------------------------------- the report in pictures (2.3)
// r.pic from js/core/reportPic.js: rings, growth, the mix-up, what to practice and who they
// played with. The device sends numbers, fact ids and first names. Everything is checked in
// cleanPic_, and every word is made in picWords_: the same words as picWords() in the app
// (tests/reportpic.test.mjs compares them). A game from before 2.3 sends none: null.
function cleanPic_(x, d) {
  if (!x || typeof x !== 'object' || x.v !== 1 || !d.cards) return null;
  var arr = function (a, n) { return Array.isArray(a) ? a.slice(0, n) : []; };
  var row = function (a) { var r = arr(a, 10).map(function (n) { return int_(n, 10); }); while (r.length < 10) r.push(0); return r; };
  var sum = function (a) { return a.reduce(function (t, n) { return t + n; }, 0); };
  var R = x.rings || {}, H = x.heart || {}, rings = { mul: row(R.mul), div: row(R.div) };
  var heart = {};
  ['mul', 'div'].forEach(function (l) { var n = sum(rings[l]); heart[l] = { n: n, up: Math.min(n, int_((H[l] || {}).up, 100)) }; });
  var ac = arr(x.acc, 2), m = x.mix;
  var got = function (v) { return typeof v === 'number' && v >= 0 && v <= 999 && Math.floor(v) === v ? v : null; };
  var grow = arr(x.grow, 6).map(function (g) { g = g || {}; return /^\d{4}-\d{2}-\d{2}$/.test(g.week) ? { week: g.week, n: int_(g.n, 200) } : null; }).filter(Boolean);
  return {
    land: x.land === 'div' ? 'div' : 'mul', rings: rings, heart: heart,
    grow: grow.length >= 3 ? grow : [], fresh: arr(x.fresh, 2).filter(anyTable_),
    acc: [d.accuracy, intOrNull_(ac[1], 100)], cards: d.cards, up: int_(x.up, 200), days: d.daysPlayed,
    mix: m && anyFact_(m.f) && got(m.got) !== null && m.got !== fact_(m.f).ans ? { f: String(m.f), got: m.got, n: int_(m.n, 99, 2), wk: m.wk ? 1 : 0 } : null,
    list: arr(x.list, 3).map(function (y) {
      if (!y || !anyFact_(y.f)) return null;
      return { f: String(y.f), n: int_(y.n, 999), got: got(y.got), twin: anyFact_(y.twin) ? String(y.twin) : null };
    }).filter(Boolean),
    team: arr(x.team, 4).map(function (y) { y = y || {}; var n = typeof y.n === 'string' && y.n.trim() ? cleanName_(y.n) : ''; return n ? { n: n, one: int_(y.one, 99), two: int_(y.two, 99) } : null; })
      .filter(function (y) { return y && y.one + y.two > 0; }),
  };
}
function gap_(f) { var x = fact_(f); return x.a + ' ' + String(x.sym).trim() + ' ' + x.b; }
function isDivFact_(f) { return String(f).indexOf('/') > 0; }
function readWrong_(f, got) {
  var x = fact_(f);
  if (isDivFact_(f)) {
    if (got >= 1 && got <= 12 && Math.abs(got - x.ans) <= 3) return { k: 'next', by: x.b, at: x.ans, was: got };
    if (got === x.a - x.b) return { k: 'sub' };
    return { k: 'plain' };
  }
  var near = [[x.a, x.b], [x.b, x.a]].map(function (y) { var by = y[0], at = y[1]; return got % by === 0 && got / by >= 1 && got / by <= 12 ? { k: 'next', by: by, at: at, was: got / by } : null; })
    .filter(function (o) { return o && o.by > 1 && Math.abs(o.was - o.at) <= 3; }).sort(function (a, b) { return Math.abs(a.was - a.at) - Math.abs(b.was - b.at); })[0];
  if (near) return near;
  if (got === x.a + x.b) return { k: 'add' };
  if (x.ans > 9 && got > 9 && String(x.ans) === String(got).split('').reverse().join('')) return { k: 'swap' };
  return Math.abs(got - x.ans) <= 2 ? { k: 'near' } : { k: 'plain' };
}
var TIMES_WORD = ['', 'once', 'twice', 'three times', 'four times', 'five times', 'six times', 'seven times', 'eight times', 'nine times'];
function timesWord_(n) { return TIMES_WORD[n] || n + ' times'; }
function mixWords_(x, name) {
  if (!x) return null;
  var r = readWrong_(x.f, x.got), f = gap_(x.f), y = fact_(x.f), div = isDivFact_(x.f);
  var typed = 'On ' + f + ', ' + name + ' typed ' + x.got + ' ' + timesWord_(x.n) + (x.wk ? '' : ' in 4 weeks') + '.';
  var out = { trick: trickOf_(x.f), f: f, title: 'One to watch: ' + f, text: typed, strip: null };
  if (r.k === 'next') {
    var off = Math.abs(r.was - r.at), more = ['', 'one', 'two', 'three'][off] + ' ' + r.by + (off === 1 ? '' : 's') + ' too ' + (r.was > r.at ? 'many' : 'few');
    var other = div ? r.by * r.was + ' \u00f7 ' + r.by : r.by === y.a ? y.a + ' \u00d7 ' + r.was : r.was + ' \u00d7 ' + y.b;
    out.title = name + ' mixes up ' + f + ' and ' + other;
    out.text = div ? typed + ' ' + r.was + ' \u00d7 ' + r.by + ' is ' + r.was * r.by + ', ' + more + '.' : typed + ' That is ' + more + '.';
    var lo = Math.max(1, Math.min(r.at, r.was) - (off === 1 ? 2 : 1));
    out.strip = { by: r.by, steps: [0, 1, 2, 3, 4].map(function (i) { var k = lo + i; return { v: k * r.by, k: k === r.at ? 'ok' : k === r.was ? 'no' : '' }; }) };
  } else if (r.k === 'add') out.text = typed + ' That is ' + y.a + ' + ' + y.b + ', so the times sign was read as a plus.';
  else if (r.k === 'sub') out.text = typed + ' That is ' + y.a + ' \u2212 ' + y.b + ', so it was taking away, not dividing.';
  else if (r.k === 'swap') out.text = typed + ' The digits are right, just switched around.';
  else if (r.k === 'near') out.text = typed + ' That is only ' + Math.abs(x.got - y.ans) + ' away.';
  return out;
}
function picWords_(x, name) {
  var up = x.heart.mul.up + x.heart.div.up, kind = x.heart.mul.up && x.heart.div.up ? '' : x.heart.mul.up ? 'times ' : 'division ';
  var title = up ? name + ' learned ' + up + ' more ' + kind + (up === 1 ? 'fact' : 'facts') + ' by heart.'
    : x.up ? plural_(x.up, 'fact') + ' got stronger this week.' : name + ' practiced ' + plural_(x.days, 'day') + ' this week.';
  var acc = x.acc[0], old = x.acc[1], dn = old !== null && acc !== null ? acc - old : 0;
  var tags = x.fresh.map(function (t) { return 'the ' + tag_(t); }).join(' and '), F = tags && tags.charAt(0).toUpperCase() + tags.slice(1);
  var lead = F && dn <= -3 ? F + ' are brand new, so more answers were wrong this week. That is what learning something new looks like.'
    : F ? F + ' are brand new this week, and ' + acc + '% of answers were right.'
      : dn >= 5 ? acc + '% of answers were right, up from ' + old + '% last week.'
        : dn <= -8 ? acc + '% of answers were right. Last week it was ' + old + '%. The facts to practice are below.'
          : plural_(x.cards, 'card') + ', and ' + acc + '% of them were right.';
  var L = x.land, O = L === 'mul' ? 'div' : 'mul', h = x.heart[L], o = x.heart[O], g = x.grow, g0 = g.length && g[0].n, g1 = g.length && g[g.length - 1].n;
  return {
    title: title, lead: lead,
    rings: { title: h.n + ' of 100 ' + (L === 'mul' ? 'times' : 'division') + ' facts by heart', text: o.n ? (O === 'div' ? 'Division is' : 'Times facts are') + ' at ' + o.n + ' of 100' + (o.up ? ', up ' + o.up + ' this week' : '') + '.' : '' },
    grow: g.length ? { title: g1 > g0 ? g1 + ' facts by heart, up from ' + g0 : g1 + ' facts by heart', text: (x.heart.mul.n && x.heart.div.n ? 'Times and division together, over ' : 'Over ') + g.length + ' weeks.' } : null,
    mix: mixWords_(x.mix, name),
    list: x.list.map(function (y) { return { f: y.f, text: gap_(y.f) + ' = ' + fact_(y.f).ans, notes: y.twin ? ['knows ' + gap_(y.twin), 'not this way yet'] : ['missed ' + timesWord_(y.n)].concat(y.got !== null ? ['typed ' + y.got] : []) }; }),
    team: x.team.map(function (y) { var n = y.one + y.two; return { n: y.n, text: plural_(n, 'game') + ', ' + (!y.two ? 'sharing one device' : !y.one ? 'on two devices' : y.two + ' of them on two devices') }; }),
  };
}

// The line chart. Mail apps can't draw, so the script makes the picture itself: a PNG with one
// byte per dot (0 to 127 white to blue, 128 to 255 white to ink), points in the middle of equal
// columns so the dates under it line up. The digits are Fredoka, 16 grays, one hex letter a dot.
var GLYPHS = {"s0":[17,"00000000000000000000016adeda6100000003dfffffffd4000003efffffffffe20000cfffffffffffb0006fffffffffffff500bfffffc8cfffffb00fffffa000bfffff04fffff40006fffff36fffff10002fffff58ffffe00000fffff78ffffd00000effff88ffffe00000effff77fffff00000fffff66fffff20002fffff54fffff70006fffff20effffe303effffd009ffffffcffffff9003fffffffffffff4000afffffffffffa00001bfffffffffb00000019fffffff9000000000279b97200000"],"s1":[11,"000000000000000019c94000002dffff30004efffff6006fffffff707ffffffff76fffffffff7bfffffffff78fffffffff70bffdeffff700671effff700000effff700000effff700000effff700000effff700000effff700000effff700000effff700000effff700000effff700000cffff6000006fffd100000034410"],"s2":[17,"00000000000000000000016bdeca4000000006efffffffb1000007ffffffffffd10004ffffffffffff9000cfffffffffffff303ffffffa8bfffff806fffff3000bffffc08ffffe00007ffffe08ffffd0000afffff03ffff90006fffffd0015761008ffffff800000003cfffffff20000019ffffffff7000004dffffffff8000008ffffffffe5000005ffffffffe6443001efffffffffffffd36fffffffffffffff98fffffffffffffffb5fffffffffffffffa09ffffffffffffff400144444444444420"],"s3":[17,"0000000000000000000003aceeca8100000009ffffffffe5000007fffffffffff50002ffffffffffffe2008fffffffffffffa00afffff957effffe003efff80007fffff1004dfb1346cfffff0000000affffffffa0000000efffffffd20000000ffffffff700000000cffffffff500000003abefffffe118ceb300006fffff57ffffb00000fffff78fffff50006fffff65ffffffcbdffffff30dfffffffffffffc005fffffffffffff40004dffffffffff60000018effffffb300000000169b97200000"],"s4":[16,"00000000000000000007bb9100069950003ffffc009ffff6007fffff10cffff900bffffc00cffffa00fffff900cffffa04fffff600cffffa07fffff200cffffa0bffffd000cffffa0effffa000cffffa3fffff6000cffffa7fffffcbbbeffffaaffffffffffffffacffffffffffffffacffffffffffffffa7ffffffffffffffa0344444444dffffa0000000000cffffa0000000000cffffa0000000000cffffa0000000000bffff800000000004effc20000000000003200"],"s5":[15,"0000000000000000028bbbbbbbba2001effffffffffb005fffffffffffd007fffffffffffd009fffffffffffb00bffffebbbba8300dffff9000000000fffffda85000002fffffffffd30004fffffffffff6006ffffffffffff307ffffffffffffb01cffffcdffffff2006bb4007fffff4001200003fffff507ffb2009fffff36fffffccfffffe1cffffffffffff909fffffffffffe101bfffffffffe400006dffffffd30000000379a8500000"],"s6":[16,"000000000000000000000000158aa6000000004bffffff6000002cffffffff900003efffffffff90001dffffffffff60009ffffffffcb90002ffffffc510000008fffff7000000000effffc5751000003fffffffffe910006fffffffffffd3008ffffffffffffd108fffffffffffff908fffffe99effffe06fffff3005fffff24fffff3005fffff10fffffd9aeffffe00bffffffffffff8003fffffffffffe20007ffffffffff5000003bffffffc300000000269a8400000"],"s7":[16,"000000000000000007abbbbbbbbbb8408ffffffffffffff4cffffffffffffff7cffffffffffffff79ffffffffffffff42abbbbbbcfffffe0000000007fffff8000000002effffe100000001dfffff8000000008fffffd000000002ffffff500000000afffffb000000003ffffff200000000afffff7000000002fffffd0000000007fffff6000000000afffff1000000000dffffb0000000000effff90000000000effff70000000000affff400000000000344100000000"],"s8":[16,"000000023100000000003affffc500000008ffffffffa100009ffffffffffa0004ffffffffffff500affffffffffffc00dffffd44bfffff10effff9005fffff30cffffe75cfffff107ffffffffffffa001dffffffffffe2001cffffffffffe2009ffffffffffffd02ffffffdcffffff67fffff4002effffa8ffffe0000bffffb7fffff4002effffa4fffffe87dfffff70dfffffffffffff205ffffffffffff70008ffffffffff8000004cffffffc40000000048aa7500000"],"s9":[16,"000000000000000000016adedb710000004dfffffffe400002effffffffff5000afffffffffffd102fffffffffffff706fffff613cffffb08ffffc0007fffff07ffffe201bfffff13fffffebeffffff30dfffffffffffff203effffffffffff1004dffffffffffe000017effffffffa0000000007fffff6000000007fffffe10000346bffffff70007efffffffffd1000efffffffffe30000fffffffffe400000efffffffb20000009ffffea400000000044430000000000"],"s":23,"b0":[28,"000000000000000000000000000000000000038cdefdca500000000000000004cffffffffffd600000000000008ffffffffffffffa10000000000affffffffffffffffc1000000009ffffffffffffffffffb00000004ffffffffffffffffffff6000000dffffffffffffffffffffe100006ffffffffffffffffffffff80000bffffffffffffffffffffffd0001ffffffffff7216ffffffffff4005fffffffff500005fffffffff8008ffffffffc000000affffffffc00bffffffff70000005fffffffff00effffffff30000001fffffffff31fffffffff10000000dffffffff53ffffffffe00000000bffffffff64ffffffffd00000000affffffff74ffffffffd000000009ffffffff84ffffffffd000000009ffffffff84ffffffffd000000009ffffffff73ffffffffe00000000affffffff61fffffffff10000000bffffffff50fffffffff30000000dffffffff30cffffffff70000002fffffffff009ffffffffc0000007ffffffffc006fffffffff600001effffffff9002ffffffffff7216dfffffffff4000bffffffffffffffffffffffe00005ffffffffffffffffffffff800000dfffffffffffffffffffff1000005ffffffffffffffffffff80000000affffffffffffffffffd100000001bffffffffffffffffd20000000001bffffffffffffffd20000000000006efffffffffff910000000000000016cffffffe8300000000"],"b1":[18,"0000000000000000000000000000487751000000000009fffffe6000000001bfffffffe10000001bfffffffff5000002cffffffffff600002dfffffffffff70003effffffffffff7004efffffffffffff703effffffffffffff71efffffffffffffff77ffffffffffffffff78ffffffffffffffff74ffffffffffffffff709fffffffffffffff701bffffbaffffffff70007dc608ffffffff7000000008ffffffff7000000008ffffffff7000000008ffffffff7000000008ffffffff7000000008ffffffff7000000008ffffffff7000000008ffffffff7000000008ffffffff7000000008ffffffff7000000008ffffffff7000000008ffffffff7000000008ffffffff7000000008ffffffff7000000008ffffffff7000000008ffffffff7000000007ffffffff6000000006ffffffff5000000001effffffe10000000006effffe60000000000015765100"],"b2":[28,"00000000000000000000000000000000000016acdfdb96000000000000000019ffffffffffe920000000000004efffffffffffffe500000000003effffffffffffffff8000000002effffffffffffffffff80000000cffffffffffffffffffff4000007fffffffffffffffffffffd10001effffffffffffffffffffff60007fffffffffffffffffffffffc000bfffffffffa5126dfffffffff401fffffffff8000002fffffffff703fffffffff10000009ffffffff904ffffffffd00000007ffffffffa04ffffffffc00000009ffffffffa03ffffffffb0000001effffffff900dfffffff80000009fffffffff8004dfffffd2000009ffffffffff5000046776100001bffffffffffe000000000000005dfffffffffff70000000000001affffffffffffe1000000000006efffffffffffff500000000003cffffffffffffff900000000008fffffffffffffffb0000000001cfffffffffffffffa0000000002dfffffffffffffff70000000002dffffffffffffffa20000000000cffffffffffffffebbbbbb971006ffffffffffffffffffffffffd20dfffffffffffffffffffffffff93ffffffffffffffffffffffffffc4ffffffffffffffffffffffffffd3ffffffffffffffffffffffffffd0ffffffffffffffffffffffffffc07fffffffffffffffffffffffff8008fffffffffffffffffffffffd20003677777777777777777777400"],"b3":[28,"000000000000000000000000000000000000279bceedb9510000000000000019fffffffffffe70000000000003dffffffffffffffd40000000003efffffffffffffffff700000002dfffffffffffffffffff6000000afffffffffffffffffffff200003ffffffffffffffffffffffb00009fffffffffffffffffffffff3000bffffffffffdbdffffffffff7000bffffffffb10002dffffffffa0006fffffffe2000006ffffffffb0000affffff70000007ffffffffc000006dfffa0134469fffffffffa000000047302dffffffffffffff6000000000009ffffffffffffffd100000000000dffffffffffffff4000000000000effffffffffffd30000000000000effffffffffffd30000000000000dfffffffffffffd20000000000009ffffffffffffffc1000000000002effffffffffffff800000232000014447bfffffffffe102aeffffa000000005fffffffff50dfffffff600000000affffffff73ffffffffd000000009ffffffff73fffffffff60000001effffffff61ffffffffff710015dfffffffff40cfffffffffffffffffffffffff207ffffffffffffffffffffffffb001dfffffffffffffffffffffff30005ffffffffffffffffffffff8000008ffffffffffffffffffffa00000008ffffffffffffffffffc1000000005efffffffffffffff81000000000029ffffffffffffa30000000000000016bffffdcb7100000000"],"b4":[27,"0000000000000000000000000000000018ba85100000013576410000000cfffffe300003effffff4000005fffffffe2000bfffffffc00000affffffff7000effffffff10000effffffff6000fffffffff20003fffffffff3001fffffffff20006ffffffffe0001fffffffff2000affffffffa0001fffffffff2000effffffff70001fffffffff2002fffffffff30001fffffffff2006ffffffffe00001fffffffff2009ffffffffb00001fffffffff200dffffffff700001fffffffff202fffffffff400001fffffffff206fffffffff000001fffffffff209ffffffffb000001fffffffff20dffffffff8000001fffffffff21fffffffffffffffffffffffff25fffffffffffffffffffffffff29fffffffffffffffffffffffff2bfffffffffffffffffffffffff2bfffffffffffffffffffffffff29fffffffffffffffffffffffff27fffffffffffffffffffffffff21cffffffffffffffffffffffff200577777777777778fffffffff200000000000000001fffffffff200000000000000001fffffffff200000000000000001fffffffff200000000000000001fffffffff200000000000000001fffffffff200000000000000000fffffffff200000000000000000dffffffff000000000000000000afffffffb0000000000000000001cfffffc20000000000000000000036763000"],"b5":[24,"0000000000000000000000000000079bbaaa9998887773000001cfffffffffffffffff500009ffffffffffffffffffd0001ffffffffffffffffffff2004ffffffffffffffffffff3006ffffffffffffffffffff3008ffffffffffffffffffff200afffffffffffffffffffd000cfffffffffffffffffff5000effffffff977777777510001fffffffff200000000000003ffffffffe000000000000005ffffffffffeca50000000007ffffffffffffffe710000009ffffffffffffffffd300000bffffffffffffffffff50000dffffffffffffffffffe3000ffffffffffffffffffffd102fffffffffffffffffffff801fffffffffffffffffffffe108fffffffffffffffffffff6005dfffffd646afffffffff900007cffa10000affffffffb000000000000005ffffffffd000047400000005ffffffffd003dfffb200000affffffffb02efffffe6104afffffffff91dfffffffffffffffffffff58fffffffffffffffffffffe0afffffffffffffffffffff808ffffffffffffffffffffd101dfffffffffffffffffff30002cfffffffffffffffff7000001affffffffffffffe6000000003bfffffffffffa20000000000027beffedc820000000"],"b6":[26,"000000000000000000000000000000000000000000356775100000000000000017beffffffe600000000000029efffffffffff100000000008efffffffffffff4000000002dfffffffffffffff500000003effffffffffffffff50000002efffffffffffffffff4000000cfffffffffffffffffe1000009ffffffffffffffffff6000003fffffffffffffca8773000000bffffffffffe71000000000004ffffffffffa10000000000000afffffffffa000000000000001fffffffffb0000000000000005fffffffff78aa9720000000008ffffffffffffffffa30000000bffffffffffffffffff8000000efffffffffffffffffffb10001fffffffffffffffffffffc1002ffffffffffffffffffffffa003fffffffffffffffffffffff304fffffffffffffffffffffffa03ffffffffffc98aefffffffff02fffffffff800002fffffffff31fffffffff200000bffffffff40effffffff300000cffffffff30bffffffff900004fffffffff106fffffffffb779fffffffffe001ffffffffffffffffffffffa000bfffffffffffffffffffff30002ffffffffffffffffffffa000007ffffffffffffffffffd10000008ffffffffffffffffe3000000005efffffffffffffc2000000000039ffffffffffd600000000000000169bdfdcb500000000"],"b7":[26,"00000000000000000000000000003677777777777777777752001affffffffffffffffffffffa06ffffffffffffffffffffffff79ffffffffffffffffffffffffaaffffffffffffffffffffffffcaffffffffffffffffffffffffc9ffffffffffffffffffffffffa6ffffffffffffffffffffffff70bfffffffffffffffffffffff3006abbbbbbbbbbcfffffffffd0000000000000009fffffffff7000000000000004fffffffffe100000000000001dfffffffff700000000000000afffffffffe100000000000005ffffffffff600000000000001efffffffffc00000000000000affffffffff300000000000004ffffffffff800000000000000dfffffffffd000000000000007ffffffffff400000000000001efffffffff9000000000000008fffffffffe100000000000001efffffffff7000000000000006fffffffffe100000000000000bfffffffff7000000000000001fffffffffe1000000000000005fffffffff80000000000000008fffffffff2000000000000000affffffffc0000000000000000cffffffff70000000000000000dffffffff50000000000000000effffffff40000000000000000dffffffff30000000000000000afffffffe000000000000000002dffffff500000000000000000016777720000000000000"],"b8":[27,"0000000000012332000000000000000000028effffffa30000000000000019fffffffffffb2000000000003dfffffffffffffe40000000004fffffffffffffffff500000002efffffffffffffffffe3000000cfffffffffffffffffffc000004fffffffffffffffffffff50000bfffffffffffffffffffffb0000ffffffffffa8aefffffffff0002fffffffff40003fffffffff2004fffffffff00000cffffffff4003fffffffff20001effffffff4002fffffffffd645bfffffffff2000cfffffffffffffffffffffc00006fffffffffffffffffffff600000bfffffffffffffffffffc0000001dfffffffffffffffffd20000007fffffffffffffffffff9000004fffffffffffffffffffff60001dfffffffffffffffffffffe2008fffffffffffffffffffffff800dfffffffff86468fffffffffe02fffffffff7000006fffffffff34ffffffffe0000000effffffff43ffffffffd0000000cffffffff41fffffffff1000001effffffff30fffffffffb20001bfffffffff10affffffffffbbbefffffffffc004fffffffffffffffffffffff7000dfffffffffffffffffffffe10005fffffffffffffffffffff6000008fffffffffffffffffff90000000afffffffffffffffffa0000000007efffffffffffffe6000000000002affffffffffe820000000000000017bcefdb96100000000"],"b9":[26,"000000000000000000000000000000000027acedb961000000000000006cfffffffffe9300000000001bfffffffffffffe5000000002dffffffffffffffff80000001cffffffffffffffffff700000affffffffffffffffffff20002fffffffffffffffffffffb0008ffffffffffffffffffffff200dffffffffea89bfffffffff700fffffffff200007ffffffffb02ffffffffb000002fffffffff04ffffffffb000001fffffffff12fffffffff200007fffffffff30fffffffffe978cffffffffff40afffffffffffffffffffffff503fffffffffffffffffffffff400affffffffffffffffffffff3001cfffffffffffffffffffff20001dffffffffffffffffffff0000019ffffffffffffffffffc000000039efffffffffffffff90000000000479ba7fffffffff5000000000000000bffffffffe0000000000000007fffffffff900000000000001affffffffff30000000000017effffffffffb00000038abbcfffffffffffff3000007ffffffffffffffffffa000001efffffffffffffffffd1000004fffffffffffffffffe30000005ffffffffffffffffe400000005fffffffffffffffd3000000004ffffffffffffff910000000001efffffffffffb50000000000005fffffffeb7200000000000000026776530000000000000000"],"b":37};
function growDots_(list, W, H) {
  var px = new Uint8Array(W * H), n = list.length, top = 74, base = H - 6, hi = 1;
  list.forEach(function (v) { hi = Math.max(hi, v); });
  hi = Math.max(20, hi);
  var P = list.map(function (v, i) { return [(i + 0.5) * W / n, base - 10 - (v / hi) * (base - 10 - top)]; });
  // Mix a color in: to is 0 (white) or 127 (blue), a is how much.
  var mix = function (i, to, a) { if (a > 0) px[i] = Math.round(px[i] + (to - px[i]) * Math.min(1, a)); };
  var x, y, i, k;
  for (i = 0; i < n - 1; i++) {
    var A = P[i], B = P[i + 1], dx = B[0] - A[0], dy = B[1] - A[1], len = dx * dx + dy * dy;
    for (x = Math.floor(A[0]); x < Math.ceil(B[0]); x++) {
      var ly = A[1] + dy * Math.min(1, Math.max(0, (x + 0.5 - A[0]) / dx));
      for (y = Math.max(0, Math.floor(ly)); y < base; y++) mix(y * W + x, 127, 0.3 * (1 - (y - top) / (base - top)) + 0.03);
    }
    for (x = Math.max(0, Math.floor(A[0]) - 7); x < Math.min(W, Math.ceil(B[0]) + 7); x++) {
      var t0 = Math.min(1, Math.max(0, (x - A[0]) / dx)), my = A[1] + dy * t0, span = 9 + Math.abs(dy / dx) * 9;
      for (y = Math.max(0, Math.floor(my - span)); y < Math.min(H, my + span); y++) {
        var t = Math.min(1, Math.max(0, ((x + 0.5 - A[0]) * dx + (y + 0.5 - A[1]) * dy) / len)), ex = x + 0.5 - A[0] - dx * t, ey = y + 0.5 - A[1] - dy * t;
        k = y * W + x; var a = Math.min(1, Math.max(0, 5.5 - Math.sqrt(ex * ex + ey * ey)));
        if (a > 0) px[k] = Math.max(px[k], Math.round(px[k] + (127 - px[k]) * a));
      }
    }
  }
  for (x = 0; x < W; x++) for (y = base; y < base + 3; y++) px[y * W + x] = 26;
  var disc = function (c, r, to) { for (y = Math.floor(c[1] - r - 1); y <= c[1] + r + 1; y++) for (x = Math.floor(c[0] - r - 1); x <= c[0] + r + 1; x++) if (x >= 0 && y >= 0 && x < W && y < H) mix(y * W + x, to, r + 0.5 - Math.sqrt(Math.pow(x + 0.5 - c[0], 2) + Math.pow(y + 0.5 - c[1], 2))); };
  P.forEach(function (c, j) { if (j === n - 1) { disc(c, 21, 0); disc(c, 16, 127); } else { disc(c, 12, 127); disc(c, 7, 0); } });
  // The numbers above the points, in ink.
  P.forEach(function (c, j) {
    var s = j === n - 1 ? 'b' : 's', tall = GLYPHS[s], ds = String(list[j]).split(''), sp = s === 'b' ? 3 : 2;
    var w = ds.reduce(function (q, ch) { return q + GLYPHS[s + ch][0] + sp; }, -sp), gx = Math.round(Math.min(W - w, Math.max(0, c[0] - w / 2))), gy = Math.round(c[1] - (s === 'b' ? 28 : 20) - tall);
    ds.forEach(function (ch) {
      var G = GLYPHS[s + ch];
      for (var q = 0; q < G[1].length; q++) { var g = parseInt(G[1].charAt(q), 16), yy = gy + Math.floor(q / G[0]); if (g && yy >= 0) px[yy * W + gx + q % G[0]] = 128 + Math.round(g / 15 * 127); }
      gx += G[0] + sp;
    });
  });
  return px;
}
var CRC_ = null;
function crc_(bytes) {
  if (!CRC_) { CRC_ = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC_[n] = c >>> 0; } }
  var r = 0xFFFFFFFF;
  for (var i = 0; i < bytes.length; i++) r = CRC_[(r ^ bytes[i]) & 255] ^ (r >>> 8);
  return (r ^ 0xFFFFFFFF) >>> 0;
}
function be_(n) { return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]; }
// gzip(bytes) -> bytes. Its insides are the same squeezed data that a PNG holds.
function png_(px, W, H, gzip) {
  var raw = new Array((W + 1) * H), i, j = 0, a = 1, b = 0;
  for (var y = 0; y < H; y++) { raw[j++] = 0; for (var x = 0; x < W; x++) raw[j++] = px[y * W + x]; }
  for (i = 0; i < raw.length; i++) { a = (a + raw[i]) % 65521; b = (b + a) % 65521; }
  var gz = gzip(raw), body = [0x78, 0x9C];
  for (i = 10; i < gz.length - 8; i++) body.push(gz[i] & 255);
  body = body.concat(be_(b * 65536 + a));
  var pal = [], ends = [[45, 111, 232], [20, 33, 61]];
  for (i = 0; i < 256; i++) { var e = ends[i >> 7], t = (i & 127) / 127; for (var c = 0; c < 3; c++) pal.push(Math.round(255 + (e[c] - 255) * t)); }
  var chunk = function (name, data) { var d = name.split('').map(function (s) { return s.charCodeAt(0); }).concat(data); return be_(data.length).concat(d, be_(crc_(d))); };
  return [137, 80, 78, 71, 13, 10, 26, 10].concat(chunk('IHDR', be_(W).concat(be_(H), [8, 3, 0, 0, 0])), chunk('PLTE', pal), chunk('IDAT', body), chunk('IEND', []));
}
function growBlob_(pic) {
  if (!pic || !pic.grow.length) return null;
  try {
    var W = 1072, H = 330, signed = function (a) { return a.map(function (v) { return v > 127 ? v - 256 : v; }); };
    var bytes = png_(growDots_(pic.grow.map(function (g) { return g.n; }), W, H), W, H, function (raw) { return Utilities.gzip(Utilities.newBlob(signed(raw))).getBytes(); });
    return Utilities.newBlob(signed(bytes), 'image/png', 'growth.png');
  } catch (err) { console.error(err); return null; } // the email still goes, with the numbers in words
}

// "j***@gmail.com": enough to know who, without giving the address away.
function mask_(e) { var at = e.indexOf('@'); return e.charAt(0) + '***' + e.slice(at); }
// In the email the dots get an unseen space (above), or Gmail makes "gmail.com" a dark blue link.
function alsoLine_(others) {
  if (!others || !others.length) return 'Only you get this report.';
  var m = others.map(mask_);
  return 'This also went to ' + (m.length > 1 ? m.slice(0, -1).join(', ') + ' and ' + m[m.length - 1] : m[0]) + '.';
}
var BLUE = '#2D6FE8', SOFT = '#4A5B7C', LINE = '#E3EAF4';

function renderPic_(d, opt) {
  opt = opt || {};
  var base = (opt.base || ASSET_BASE) + 'week/', app = opt.appUrl || APP_URL, x = d.pic, name = d.trainer, w = picWords_(x, name), rows = [];
  var img = function (f) { return base + f + '?v=' + IMG_VERSION; };
  // A section: white, with room above it. No boxes.
  var T = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;">';
  var sec = function (html, top) { rows.push('<tr><td class="ks" style="padding:' + (top === undefined ? 50 : top) + 'px 44px 0 44px;font-family:' + FONT + ';color:' + INK + ';">' + html + '</td></tr>'); };
  var h = function (s) { return '<div class="kh" style="font-size:27px;line-height:32px;font-weight:700;">' + facts_(esc_(s)) + '</div>'; };
  var sub = function (s) { return '<div style="font-size:17px;line-height:25px;color:' + SOFT + ';padding-top:7px;">' + facts_(esc_(s)) + '</div>'; };

  rows.push('<tr><td style="padding:0;line-height:0;font-size:0;background:#2B6FE0;"><a href="' + app + '"><img src="' + img('header.jpg') + '" width="600" alt="Kaimon Math" style="display:block;width:100%;height:auto;border:0;"></a></td></tr>'
    + '<tr><td class="ks" style="padding:11px 44px 12px 44px;background:' + INK + ';font-family:' + FONT + ';font-size:17px;line-height:23px;font-weight:600;color:#FFFFFF;">'
    + T + '<tr><td style="font-family:' + FONT + ';font-size:17px;line-height:23px;font-weight:700;color:#FFFFFF;">' + esc_(possessive_(name)) + ' week</td><td align="right" style="font-family:' + FONT + ';font-size:17px;line-height:23px;font-weight:600;color:#CFE0FF;white-space:nowrap;">' + esc_(d.label) + (d.partial ? ' so far' : '') + '</td></tr></table></td></tr>');

  // The headline, and minutes for each day
  var most = Math.max.apply(null, d.daily.map(function (q) { return q.minutes; }).concat(1));
  var bars = d.daily.map(function (q) {
    var on = q.minutes > 0;
    return '<td width="14%" align="center" valign="bottom" style="padding:0 5px;font-family:' + FONT + ';">' + (on ? '<div style="font-size:16px;line-height:22px;font-weight:700;color:' + INK + ';">' + q.minutes + '</div>' : '')
      + '<div style="height:' + (on ? Math.max(8, Math.round(q.minutes / most * 72)) : 4) + 'px;line-height:4px;font-size:1px;background:' + (on ? BLUE : '#DCE5F2') + ';border-radius:' + (on ? 8 : 3) + 'px;">&nbsp;</div></td>';
  }).join('');
  var names = d.daily.map(function (q) { return '<td align="center" style="padding-top:7px;font-family:' + FONT + ';font-size:14px;line-height:18px;font-weight:600;color:' + (q.minutes > 0 ? '#33456A' : '#7F8DA8') + ';">' + q.name + '</td>'; }).join('');
  sec('<div class="kt" style="font-size:42px;line-height:46px;font-weight:700;">' + facts_(esc_(w.title)) + '</div><div style="font-size:19px;line-height:28px;color:#3C4A66;padding:14px 0 26px 0;">' + facts_(esc_(w.lead)) + '</div>'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:460px;"><tr>' + bars + '</tr><tr>' + names + '</tr></table>'
    + '<div style="font-size:16px;line-height:23px;color:' + SOFT + ';padding-top:12px;">Minutes played each day, ' + d.minutes + ' in all.' + (isleText_(d.isle) ? '<br>' + esc_(isleText_(d.isle)) : '') + '</div>', 36);

  // Ten rings, five to a row
  var L = x.land, ring = function (i) {
    var n = x.rings[L][i];
    return '<td width="20%" align="center" valign="top" style="padding:22px 6px 0 6px;font-family:' + FONT + ';"><img src="' + img((L === 'div' ? 'd' : 'm') + (i + 1) + '-' + n + '.png') + '" width="72" alt="' + (L === 'div' ? '\u00f7' + (i + 1) : i + 1 + 's') + '" style="display:block;width:100%;max-width:72px;height:auto;border:0;margin:0 auto;"><div style="font-size:15px;line-height:20px;font-weight:600;color:' + SOFT + ';padding-top:5px;white-space:nowrap;">' + (n === 10 ? 'All 10' : n + ' of 10') + '</div></td>';
  };
  sec(h(w.rings.title) + (w.rings.text ? sub(w.rings.text) : '<div style="height:10px;line-height:10px;">&nbsp;</div>') + T + '<tr>' + [0, 1, 2, 3, 4].map(ring).join('') + '</tr><tr>' + [5, 6, 7, 8, 9].map(ring).join('') + '</tr></table>');

  // Growth
  if (w.grow) {
    var last = x.grow.length - 1, alt = 'Facts by heart each week: ' + x.grow.map(function (g) { return g.n; }).join(', ');
    sec(h(w.grow.title) + sub(w.grow.text) + (opt.grow ? '<img src="' + opt.grow + '" width="512" alt="' + alt + '" style="display:block;width:100%;height:auto;border:0;margin-top:6px;">'
      + T + '<tr>' + x.grow.map(function (g, i) { var q = weekLabel_(g.week).split(' to ')[0]; return '<td width="' + (100 / (last + 1)).toFixed(2) + '%" align="center" style="padding-top:6px;font-family:' + FONT + ';font-size:13px;line-height:16px;font-weight:600;color:' + (i === last ? INK : SOFT) + ';">' + (i === last ? 'Now' : q) + '</td>'; }).join('') + '</tr></table>' : sub(alt + '.')));
  }

  var teach = function (title, text) {
    return T + '<tr><td width="84" valign="top" style="padding:26px 18px 0 0;"><img src="' + img('teacher-k.jpg') + '" width="84" height="84" alt="" style="display:block;width:84px;height:84px;border:0;border-radius:50%;"></td>'
      + '<td valign="middle" style="padding:26px 0 0 0;font-family:' + FONT + ';font-size:18px;line-height:26px;color:' + INK + ';"><b>' + title + '</b> ' + facts_(esc_(text)) + '</td></tr></table>';
  };
  // The mix-up: a piece of the count, blue for the answer and yellow for what was typed
  if (w.mix) {
    var steps = w.mix.strip ? '<div style="font-size:15px;line-height:20px;font-weight:600;color:' + SOFT + ';padding:20px 0 10px 0;">Counting by ' + w.mix.strip.by + 's</div>' + T + '<tr>' + w.mix.strip.steps.map(function (s) {
      var big = s.k ? 56 : 44, c = s.k === 'ok' ? [BLUE, BLUE, '#FFFFFF'] : s.k === 'no' ? ['#FFD23F', '#FFD23F', INK] : ['#FFFFFF', '#D3E1F5', '#5B6A86'];
      return '<td width="20%" align="center" valign="middle"><div style="width:' + big + 'px;height:' + big + 'px;line-height:' + big + 'px;margin:0 auto;border:3px solid ' + c[1] + ';border-radius:50%;background:' + c[0] + ';color:' + c[2] + ';font-family:' + FONT + ';font-size:' + (s.k ? 23 : 18) + 'px;font-weight:700;">' + s.v + '</div></td>';
    }).join('') + '</tr><tr>' + w.mix.strip.steps.map(function (s) { return '<td align="center" valign="top" style="padding-top:6px;font-family:' + FONT + ';font-size:14px;line-height:17px;font-weight:600;color:' + (s.k === 'ok' ? '#2257BE' : INK) + ';">' + (s.k === 'ok' ? 'the answer' : s.k === 'no' ? esc_(possessive_(name)) + ' answer' : '&nbsp;') + '</td>'; }).join('') + '</tr></table>' : '';
    sec(h(w.mix.title) + sub(w.mix.text) + steps + teach('Teacher K\u2019s trick.', w.mix.trick));
  }
  // What to practice
  if (w.list.length) {
    var N = ['', 'One', 'Two', 'Three'][w.list.length];
    sec(h(N + ' to practice together') + T.replace('separate;', 'separate;margin-top:16px;') + w.list.map(function (y, i) {
      var edge = 'border-top:2px solid ' + LINE + ';' + (i === w.list.length - 1 ? 'border-bottom:2px solid ' + LINE + ';' : '');
      return '<tr><td class="kq" style="padding:14px 0;' + edge + 'font-family:' + FONT + ';font-size:31px;line-height:38px;font-weight:700;white-space:nowrap;">' + signs_(y.text) + '</td><td align="right" style="padding:12px 0;' + edge + 'font-family:' + FONT + ';font-size:16px;line-height:21px;color:' + SOFT + ';">' + y.notes.map(function (q) { return facts_(esc_(q)); }).join('<br>') + '</td></tr>';
    }).join('') + '</table>' + (w.mix ? '' : teach('Teacher K\u2019s trick.', trickOf_(x.list[0].f))));
  }
  // Playing together
  if (w.team.length) {
    var tint = ['#12A5A0', '#8B5CF6', '#F28C28', '#2D6FE8'];
    sec(h('Playing together') + T.replace('separate;', 'separate;margin-top:16px;') + w.team.map(function (y, i) {
      var edge = 'border-top:2px solid ' + LINE + ';' + (i === w.team.length - 1 ? 'border-bottom:2px solid ' + LINE + ';' : '');
      return '<tr><td width="62" style="padding:12px 0;' + edge + '"><div style="width:48px;height:48px;line-height:48px;border-radius:50%;background:' + tint[i] + ';color:#FFFFFF;font-family:' + FONT + ';font-size:22px;font-weight:700;text-align:center;">' + esc_(y.n.charAt(0).toUpperCase()) + '</div></td>'
        + '<td style="padding:12px 0;' + edge + 'font-family:' + FONT + ';font-size:17px;line-height:23px;color:' + SOFT + ';"><b style="font-size:19px;color:' + INK + ';">' + esc_(y.n) + '</b><br>' + y.text + '</td></tr>';
    }).join('') + '</table>');
  }

  sec('<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;margin:0 auto;"><tr><td align="center" style="background:' + BLUE + ';border:3px solid ' + INK + ';border-radius:20px;box-shadow:0 5px 0 ' + INK + ';"><a href="' + app + '" style="display:inline-block;padding:13px 30px 14px 30px;font-family:' + FONT + ';font-size:19px;font-weight:700;color:#FFFFFF;text-decoration:none;">Open Kaimon Math</a></td></tr></table>'
    + '<div style="font-size:16px;line-height:23px;color:' + SOFT + ';text-align:center;padding-top:20px;">Every fact is in the game: Grown-ups, then Weekly report.</div>', 44);
  var f = 'color:#A9CBFA;';
  rows.push('<tr><td style="padding:40px 0 0 0;"></td></tr><tr><td class="ks" align="center" style="padding:28px 44px 30px 44px;background:' + INK + ';font-family:' + FONT + ';font-size:15px;line-height:24px;color:#E3EEFF;">'
    + '<b style="color:#FFFFFF;">' + esc_(alsoLine_(opt.others)).replace(/\.(?=[a-z])/gi, '&#8203;.&#8203;') + '</b><br>You get it because you backed up ' + esc_(possessive_(name)) + ' progress with this email, or said yes when a grown-up added you.<br>'
    + (opt.stopUrl ? '<a href="' + esc_(opt.stopUrl) + '" style="' + f + '">Stop ' + esc_(possessive_(name)) + ' weekly report</a><br>' : '') + '<a href="' + app + '" style="' + f + '">Open Kaimon Math</a></td></tr>');
  return picShell_(possessive_(name) + ' weekly report', w.title + ' ' + w.lead, rows.join(''), !!opt.test);
}
function picShell_(title, preheader, rows, test) {
  return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>' + esc_(title) + '</title>'
    + '<link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&display=swap" rel="stylesheet">'
    + '<style>body{margin:0;padding:0;background:#FFFFFF;}img{-ms-interpolation-mode:bicubic;}'
    + '@media (max-width:620px){.ks{padding-left:24px!important;padding-right:24px!important;}.kt{font-size:36px!important;line-height:40px!important;}.kh{font-size:25px!important;line-height:30px!important;}.kq{font-size:28px!important;}}</style></head>'
    + '<body style="margin:0;padding:0;background:#FFFFFF;"><div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#FFFFFF;">' + esc_(preheader) + '&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FFFFFF;"><tr><td align="center" style="padding:0;">'
    + (test ? '<div style="font-family:' + FONT + ';font-size:14px;line-height:20px;padding:8px 12px;color:' + SOFT + ';">Test report</div>' : '')
    + '<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#FFFFFF;">' + rows + '</table>'
    // A different line on every email, so Gmail never folds away parts that look like last week's.
    + '<div style="font-family:Arial,sans-serif;font-size:11px;line-height:16px;color:#5B6B8C;padding:10px 0 14px 0;">Sent ' + sentStamp_() + '</div>'
    + '</td></tr></table></body></html>';
}
// The same report in plain words, for mail apps that show no pictures.
function picText_(d, others) {
  var x = d.pic, w = picWords_(x, d.trainer), L = [possessive_(d.trainer) + ' week, ' + d.label, '', w.title, w.lead, ''];
  L.push('Minutes: ' + d.daily.map(function (q) { return q.name + ' ' + q.minutes; }).join(', ') + '. ' + d.minutes + ' in all.' + (isleText_(d.isle) ? '\n' + isleText_(d.isle) : ''), '', w.rings.title);
  L.push(x.rings[x.land].map(function (n, i) { return (x.land === 'div' ? '\u00f7' + (i + 1) : i + 1 + 's') + ' ' + n; }).join(', '));
  if (w.rings.text) L.push(w.rings.text);
  if (w.grow) L.push('', w.grow.title, x.grow.map(function (g) { return weekLabel_(g.week).split(' to ')[0] + ': ' + g.n; }).join(', '));
  if (w.mix) L.push('', w.mix.title, w.mix.text, 'Teacher K\u2019s trick. ' + w.mix.trick);
  if (w.list.length) { L.push('', 'To practice together'); w.list.forEach(function (y) { L.push('  ' + y.text + ' (' + y.notes.join(', ') + ')'); }); }
  if (w.team.length) { L.push('', 'Playing together'); w.team.forEach(function (y) { L.push('  ' + y.n + ': ' + y.text); }); }
  L.push('', alsoLine_(others), 'Play: ' + APP_URL);
  return L.join('\n');
}

function renderInviteEmail_(trainer, url, opt) {
  opt = opt || {};
  var base = opt.base || ASSET_BASE, app = opt.appUrl || APP_URL;
  var name = esc_(trainer);
  var rows = '<tr><td style="padding:0;">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background:#FFFFFF;border:3px solid ' + INK + ';border-radius:24px;">'
    + '<tr><td style="padding:0;line-height:0;font-size:0;"><img src="' + base + 'header-invite.jpg" width="594" alt="Kaimon Math" style="display:block;width:100%;max-width:594px;height:auto;border:0;border-radius:21px 21px 0 0;"></td></tr>'
    + '<tr><td class="kp" style="padding:24px 26px 26px 26px;border-top:3px solid ' + INK + ';font-family:' + FONT + ';color:' + INK + ';">'
    + '<div style="font-size:26px;font-weight:700;line-height:32px;">Weekly reports for ' + name + '?</div>'
    + '<div style="font-size:17px;line-height:25px;padding-top:10px;">A grown-up wants to email you <b>' + esc_(possessive_(trainer)) + '</b> math report from Kaimon Math on Sunday mornings: what they practiced, what is getting stronger and what to work on next, in multiplying and dividing. It only comes for weeks with play.</div>'
    + '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;margin-top:20px;"><tr><td align="center" style="background:' + GRASS + ';border:3px solid ' + INK + ';border-radius:18px;box-shadow:0 4px 0 ' + INK + ';">'
    + '<a href="' + esc_(url) + '" style="display:inline-block;padding:13px 28px;font-family:' + FONT + ';font-size:18px;font-weight:700;color:#FFFFFF;text-decoration:none;">Yes, send me reports</a></td></tr></table>'
    + '<div style="font-size:15px;line-height:22px;color:' + INK2 + ';padding-top:18px;">Not expecting this? Just ignore it. Nothing else will come.</div>'
    + '</td></tr></table></td></tr>'
    + '<tr><td align="center" style="padding:18px 16px 8px 16px;font-family:' + FONT + ';font-size:13px;line-height:19px;color:' + INK2 + ';"><a href="' + app + '" style="color:' + INK2 + ';">Kaimon Math</a> &middot; times tables and division practice for kids</td></tr>';
  return shell_('Say yes to weekly reports', 'A grown-up wants to send you ' + possessive_(trainer) + ' weekly math report.', rows);
}

function sentStamp_() {
  try { return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'America/Los_Angeles', "EEE, MMM d 'at' h:mm a"); }
  catch (e) { return new Date().toISOString().slice(0, 16).replace('T', ' '); }
}

function shell_(title, preheader, rows) {
  return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>' + esc_(title) + '</title>'
    + '<link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&display=swap" rel="stylesheet">'
    + '<style>body{margin:0;padding:0;background:' + SKY + ';}img{-ms-interpolation-mode:bicubic;}a{color:' + INK + ';}'
    + '@media (max-width:620px){.kwrap{padding:12px 8px!important;}.kp{padding-left:16px!important;padding-right:16px!important;}'
    + '.kstat{display:inline-block!important;width:50%!important;box-sizing:border-box;padding-bottom:8px!important;}'
    + '.kcol{display:block!important;width:100%!important;padding:0 0 10px 0!important;}'
    + '.kmon{display:inline-block!important;width:33%!important;box-sizing:border-box;}.kfill{display:none!important;}'
    + '.kteach{width:76px!important;padding-right:12px!important;}.kteach img{width:76px!important;height:76px!important;border-radius:14px!important;}}</style></head>'
    + '<body style="margin:0;padding:0;background:' + SKY + ';">'
    + '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:' + SKY + ';">' + esc_(preheader) + '&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:' + SKY + ';"><tr><td class="kwrap" align="center" style="padding:24px 12px;">'
    + '<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">' + rows + '</table>'
    // A small, different line on every email. Gmail hides parts of a new email that
    // look the same as an earlier one in the thread; this keeps the whole email showing.
    + '<div style="font-family:Arial,sans-serif;font-size:11px;line-height:16px;color:#5B6B8C;padding:10px 0 0 0;">Sent ' + sentStamp_() + '</div>'
    + '</td></tr></table></body></html>';
}

function reportText_(d) {
  var L = [possessive_(d.trainer) + ' weekly report: ' + d.label, ''];
  L.push('Minutes played: ' + d.minutes, 'Days played: ' + d.daysPlayed + ' of 7', 'Cards answered: ' + d.cards, 'Right: ' + (d.accuracy === null ? 0 : d.accuracy) + '%');
  var next = d.brief ? null : allTips_(d), w = d.brief ? briefWords_(d.brief) : null;
  if (w) {
    L.push('');
    w.lands.forEach(function (x) { L.push(x.label + ': ' + x.text); });
    L.push('', 'Getting stronger');
    w.stronger.concat(w.heart.map(function (h) { return h.text + '.'; }), isleText_(d.isle) || []).forEach(function (s) { L.push('  ' + s); });
    L.push('', 'Work on next');
    if (w.twin) L.push('  ' + w.twin.title + '. ' + w.twin.why + ' ' + w.twin.act);
    if (w.tip && !(w.twin && d.brief.tip.k === 'keep')) L.push('  ' + w.tip.title + '. ' + w.tip.why + ' ' + w.tip.act);
    if (w.tricky.length) L.push('  Tricky ones: ' + w.tricky.join(', '));
    if (w.trick) L.push('  ' + w.trick);
    if (w.trend.length) { L.push('', 'Week by week'); w.trend.forEach(function (x) { L.push('  ' + (x.now ? 'This week' : x.label) + ': ' + (x.cards ? x.minutes + ' min, ' + x.accuracy + '% right, ' + x.days + ' day' + (x.days === 1 ? '' : 's') : 'no play')); }); }
  }
  if (next && next.tips.length) {
    L.push('', 'What to practice next:');
    if (next.heart) L.push('  ' + heartText_(next.heart, next.period));
    next.tips.forEach(function (tip) { var w = tipText_(tip, next.period); if (w) L.push('  ' + w.title + '. ' + w.why + ' ' + w.act); });
  }
  var tk = d.insights && talkText_(d.insights.talk, d.trainer);
  if (tk) L.push('', 'Talk about it (about 2 minutes): ' + tk.q, 'If they get stuck: ' + tk.a, TALK_TIP);
  if (d.division && !w) L.push('', 'Division this week: ' + divisionLine_(d.division));
  if (d.caught) L.push('', 'Kaimon caught: ' + d.caught);
  L.push('Kaidex: ' + d.dex.caught + ' of ' + d.dex.total, '', 'Play: ' + APP_URL);
  return L.join('\n');
}

// The small page shown for yes and stop links.
function page_(o) {
  var btn = o.button
    ? '<button id="go" style="margin-top:22px;font:700 18px Fredoka,Arial,sans-serif;color:#fff;background:' + CORAL + ';border:3px solid ' + INK + ';border-radius:18px;box-shadow:0 4px 0 ' + INK + ';padding:13px 26px;cursor:pointer;">' + esc_(o.button) + '</button>'
      + '<p id="msg" style="font-size:17px;line-height:25px;"></p>'
      + '<script>document.getElementById("go").onclick=function(){var b=this;b.disabled=true;b.textContent="One moment...";'
      + 'google.script.run.withSuccessHandler(function(ok){b.style.display="none";document.getElementById("msg").textContent=ok?' + JSON.stringify(o.done) + ':"That link has run out. Ask for a new one.";})'
      + '.withFailureHandler(function(){b.disabled=false;b.textContent=' + JSON.stringify(o.button) + ';document.getElementById("msg").textContent="Something went wrong. Try again.";}).' + o.call + '(' + JSON.stringify(o.arg) + ');};</script>'
    : '';
  var html = '<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&display=swap" rel="stylesheet"></head>'
    + '<body style="margin:0;background:' + SKY + ';font-family:Fredoka,Arial,sans-serif;color:' + INK + ';">'
    + '<div style="max-width:520px;margin:24px auto;padding:0 12px;"><div style="background:#fff;border:3px solid ' + INK + ';border-radius:24px;overflow:hidden;">'
    + '<img src="' + ASSET_BASE + 'header-invite.jpg" alt="Kaimon Math" style="display:block;width:100%;height:auto;border-bottom:3px solid ' + INK + ';">'
    + '<div style="padding:22px 24px 26px;"><h1 style="margin:0;font-size:26px;">' + esc_(o.title) + '</h1><p style="font-size:17px;line-height:25px;">' + o.body + '</p>' + btn + '</div></div></div></body></html>';
  return HtmlService.createHtmlOutput(html).setTitle('Kaimon Math').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// ---------------------------------------------------------------- samples

// A small made-up drawing for the [Test] copy.
var SAMPLE_JPG = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABQODxIPDRQSEBIXFRQYHjIhHhwcHj0sLiQySUBMS0dARkVQWnNiUFVtVkVGZIhlbXd7gYKBTmCNl4x9lnN+gXz/2wBDARUXFx4aHjshITt8U0ZTfHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHz/wAARCAC0APADASIAAhEBAxEB/8QAGwABAAMBAQEBAAAAAAAAAAAAAAQFBgMCAQf/xABDEAACAQMCAwYDBQMHDQAAAAAAAQIDBBEFIRIxQQYiUWFxgRORoRQjsdHwFTLBQlJTVJKT8RYkMzZEcoKDorKzwuH/xAAZAQEAAwEBAAAAAAAAAAAAAAAAAQIEAwX/xAAgEQEBAQACAgMBAQEAAAAAAAAAAQIDERIhEzFBUSIE/9oADAMBAAIRAxEAPwDZgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFTrlxcWbtbi3qqPelTlTksxllZy9+nD9fZvpMlt6i2BC0/U6N+uGPcrKOZU309H1XmvFZwTQWWXqgACAAAAAAAAAAAACNe39CxgpV5PMs8MIrMpen5vbdAk7SQUukXlzqGoVqlaahTpU0o0oLbvN7t9WuHGfPkt83Ql79xOs3N6oAAgAAAAAAAAAAAAACv12m6mkXGMdxKo8+EWpP6IsDzOEakJQnFSjJYcWsprwCZevbFJtNSjKUZLlKMnFr0aLzTtcTxSv3Gm0tqzeIy/3ukX9H5bIoacZwgoVP8ASQ7k8vPeWz+qPRjzu4vT1+TizzZ7bcGW07VatjinU4q1ulhQWOKHhw5xt5N+nLD0tCtTuKMatGanCSymjVnU1O48vk4tcd606AAs5gAAAAADzOcacJTnJRjFZcm8JLxM9qGtVLj7uzc6NLfM2sSn6eC+T9Mb11qZndXxx65L1lO1HWqds3SteCtWWVLvd2m/PHN56fVbZz05zqzdSrUlUm+cpPL/APi3ey2PKSSSSwlySEpKEXKTwkssy75Lr09Ti4M8U7/Wh7N03GwqVHjFWtKUfZKO/vFluRtNoyt9OtqU4KE404qaWP3sb/XJJNcnU6eVq+VtAASqAAAAAAAAAAAAAAAAyGpUlR1S6gouMXNTin14km3/AGuL9Ijlp2jpqN9b1FnNSlKL/wCFrH/e/oVZj5Z1p7H/ADa8uOB0tbmtZVnVtpRjOSxJSWYy9V+vxI9WtToxzUkor8Sba6Xd3OJVf81pPD3WajW3TkuvPPoRma+4nl3xyeOvafX7V2tvTjx29d1XHPCkuHi8OL+OOvjsQH2o1O579jpydNbPuyqb+qx5bFpbaTZW0lONFTqLH3lTvSyuu/J+mCaaPlk/HlXj7vpm41+1U4qSbw1lZjST+TPvxe1X876UjRgj5r/E/HGdh2k1e2jGd5p/FSgsTk6coN9M55LfyJ1p2uta6UalvXhUw21FKSXhvtz26dfctCLc6bZ3cuKvbwlPKfGu7LK81uT8s/Yj41Ne3tbUJxdxwqEXmFOPKPn5vz+SWWcCZcaPc0N7af2in/Mm0prl15PrzwV9OtCo3FNqcdpQksSi/NHDU1fdenw74+vHPp0PtKkq9ejRcXJVKkYyiuscri+mT4TdEpqpq9Liz93TnUWPHaP4SZHHO9Rfn148drVAA2vFAAAAAAAAAAAAAAAAAABV9oLedawjKnGU5UqkZ8EIuTlnMXy8OLPsZK5qXP2tWdvBOu3hxi1Jxfg+nru/bDxpO1OruwtFb0JONzXW0otZhHq/fkvfwOehaVHTrZSqQX2ma77znC8F+ufsU3Mz/Vjrjk3J45vUfdK0alYqNWr97d471RtvHkvz5/gWYBntt91eToABCQAAAAAIOpaXb6jHM1wVorEKsecfz/x5E4Ey2e4jrtieK6srz7JecKfScnhNdGn4Pxfu1uans9a1aLuqlanOlKUo0+CUcfu5ec9VmTW22w1XTqeo2kqckviRTdOXLhl+XiQ+yupzUp6Vdt/Got/DcpJ7LZw9t/HbPgaMTOv9Se1d8m+vC3uNMAC7iAAAAAAAAAAAAAAAAHmc404SnOSjGKy5N4SXiein7U3btdFqqLalWapJpJ8+efZNCCm0yX7a16vqFXenRx8OEunNR238G/U0hWdnbf7PpFHMeGVTNSW+c55P5YLMz8mu9O2J1AiahqNvp1FVLhvvPEYx3lL0JZiO01SU9Zqxk8qnGMY+Swn+LY48eWuqb14xqdN1a21LjVByjOHOE0k8ePoTj8/0ipKlqtpKDw3VjH2bw/oz9AJ5MTF9GNeUAAclwiahqNvp1FVLhvvPEYx3lL0JZiO01SU9Zqxk8qnGMY+Swn+LZ048eWuqpvXjGp03VrbUuNUHKM4c4TSTx4+hOPz/AEipKlqtpKDw3VjH2bw/oz9AJ5MTF9GNeUDO9o6crK7ttVt2o1IzUZLlxPms457ZT35YNERdSt/tWn3FFR45Sg+FZxmS3X1wVxrx12nU7ixtLmneWtK4ovMKkVJeXk/NcjsZzsXdurp9W2k23QnlbLCjLfHzUvmaM1WdVwAAQAAAAAAAAAAAAAAZXtzVmqNnST7kpSk1jm1hL8WaoyXbr/Yf+Z/6k5+0X6XlClGhQp0YNuNOKim+eEsHQAxNQVGuaKtTUatKShcQXCnJvhlHwfhz/XS3BbOrm9xFks6qi0XQHYV3cXM4zqx2goN4W279f16XoA1q6vdJJJ1AAFUhUa5oq1NRq0pKFxBcKcm+GUfB+HP9dLcFs6ub3EWSzqqLRdAdhXdxczjOrHaCg3hbbv1/XpegDWrq90kknUAAVSzvZRO212/tKcn8KMZbPGXwyST+TZrzI9nf9atR9Kn/AJEa421mAAQAAAAAAAAAAAAAAZ/tnQdTSYVYwTdKqm5bZjFpr8eE0BwvbaN5Z1reeEqsHHLjnD6PHk9yZ6orNGqxraTayimkqajv4x2f4E0z3ZevUpSudPrvE6Mm1HnjfElnljOPmzQmXc61Y75vcAAUWcbq6oWdH4tzUVOGcZe+X6HqhWp3FGNWjNTpzWVJHy5t4XVvUoVVmFSOH5efqZujc3nZyrKhc05V7Ny7k1slnw8+fd/xd858p6+1ber7+mpBX22tafcxzG5hBpJuNR8DWem/P2PdbV9PoxUp3dJpvHclxv5LJHjf4nuJkpRhFynJRjFZbbwkjjaXtvew47atGolzxzXqua5GfutUutbf2PTaM4UpPFSpLwfjjkufr9C906yhp9nC3pvixvKWMOT8S1z4z39qzXd9fSUADmuHOvVjQoVK003GnFyaXPCWToUvam8dvp6owlideXC+eeFc/wCC9y2Z5XpFvU7c+w9BqF3cSgsNxhGe2dstr6xNWV+h2L07S6NCaSqY4qmEv3nvvjnjlnyLA1291mgACEgAAAAAAAAAAAAAAAMp2ntq1jqFLV7SOelV4yk+Sb8mtvbxZcWlzTvLancUW+CaysrDXiifcUKV1QnRrwU6c1iUX1MhUp3PZa9/lVtOrS2fVP8AhL6NfSu8+c9fa2deNaYHOhWp3FGNWjNTpzWVJHQyu4ealOFaDhVhGcHzjJZT9j0AKet2Z06rw8EalHHPgnnPzyfKPZjT6cm5/FqrGOGc8L12wXIL/Jr+q+Of45W9vRtaSp29ONOC6RXPzfi/M6gFFgA+SlGEXKclGMVltvCSA+VakaNKdSo8QhFyk/BIz2k06mua67+rBq1t393tjdPMVz575fP6o8169z2kvPsdjmnZwealRrn5v+C9/TU2FjQ0+1jb20eGEd23zk/F+Zpxjxnd+3DWvL1EkAF1QAAAAAAAAAAAAAAAAAADncUKV1QnRrwU6c1iUX1OgAxlzp+pdnasq9lJ3Fo23wtN8Kxzkl6c14dM4LPT9ds77hhx/BrPbgntl7cn13fr5GgKPUey1jeZnQX2Wr4013Xy5x9umOfUjWZr7TNXP0ngzb07tBpc2rWo7qhBZXeUlwrOFwvdbdI/M8vtLd2vcvtPcaj3S3p7ejT8zleHX46Tkn60wKGPauzcVx0a6ljdJJpP1yff8q7H+iuP7MfzK/Hr+J88/wBXoMyu1FxcP4VpYcVaX7q4nP12STex6+B2k1NxbTtKUnlb/D4cbb/yi04dfqLyT8W1/q9np+VWqcVT+jhvLp8ufUpYU9U7Sz/q1muu6jJZ/wCprHpt0LXT+yVnaz47mbupJ5Sa4Yrl06/PG/IvoQjThGEIqMYrCilhJeB1znOfpzurpwsLGhp9rG3to8MI7tvnJ+L8ySASgAAAAAAAAAAAAAAAAAAAAAAAAAAAAARP2Vp/9Qtf7mP5D9laf/ULX+5j+RLAHmEI04RhCKjGKwopYSXgegAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/9k=';

// Run from the editor (pick sendTestEmails, then Run) to get one of every email
// with [Test] in the subject, at the FEEDBACK_TO address: invite, weekly report,
// quiet week, two feedback notices, a kid's drawing, and (from News.gs) news, the weekly digest
// and the sign-in code email.
// Just the weekly report, one email, to FEEDBACK_TO.
function sendTestReport() { sendTestEmails('report'); }
function sendTestEmails(only) {
  var to = cleanEmail_(props_().getProperty('FEEDBACK_TO') || '');
  if (!to) throw new Error('Add Script Property FEEDBACK_TO first.');
  var week = Utilities.formatDate(new Date(Date.now() - 7 * 86400000), 'America/Los_Angeles', 'yyyy-MM-dd');
  var stop = PAGE_URL + '?a=stop&e=sample&p=sample&s=sample';
  var full = { cards: 184, right: 163, minutes: 74, daysPlayed: 5,
    daily: [['Sun', 12, 30], ['Mon', 18, 44], ['Tue', 0, 0], ['Wed', 15, 36], ['Thu', 9, 22], ['Fri', 20, 52], ['Sat', 0, 0]].map(function (x) { return { name: x[0], minutes: x[1], cards: x[2] }; }),
    tables: [{ table: 7, answers: 60, right: 50 }, { table: 8, answers: 48, right: 44 }, { table: 6, answers: 40, right: 36 }, { table: 2, answers: 36, right: 33 }],
    topTables: [7, 8], strongest: [{ a: 2, b: 5, fastDays: 4 }, { a: 8, b: 2, fastDays: 3 }, { a: 6, b: 6, fastDays: 3 }],
    trickiest: [{ a: 7, b: 8, misses: 5 }, { a: 6, b: 9, misses: 3 }, { a: 8, b: 7, misses: 2 }],
    medals: { bronze: 4, silver: 2, gold: 1, star: 0, total: 7 }, caught: 6,
    caughtList: [{ id: 'gearpus', num: 37, name: 'Gearpus', type: 'metal', n: 2 }, { id: 'puddlepup', num: 10, name: 'Puddlepup', type: 'water', n: 1 }],
    newEntries: [{ id: 'puddlepup', num: 10, name: 'Puddlepup', type: 'water' }], dex: { caught: 23, total: 60 },
    battles: { played: 3, won: 2 }, bestStreak: 14, isle: { doors: 2, runs: 0 }, prev: { minutes: 52, cards: 130, accuracy: 84 }, change: { minutes: 22, cards: 54, accuracy: 5 },
    insights: { v: 1, period: 'week', head: { k: 'up', pct: 89, prev: 84 }, trend: { up: [8] },
      heart: { n: 42, prev: 36 }, tips: [{ k: 'misses', t: 7, n: 10, of: 21, f: '7x8', fn: 5 }, { k: 'acc-up', pct: 89, prev: 84 }],
      talk: { k: 'way', f: '6x9', src: 'tricky' } },
    division: { tables: [{ table: 'd7', answers: 60, right: 47 }], trickiest: [{ f: '42/7' }] },
    brief: { lands: [{ land: 'mul', cards: 124, right: 116, minutes: 50, prev: 88 }, { land: 'div', cards: 60, right: 47, minutes: 24, prev: null }],
      up: { n: 7, tables: [{ t: 7, n: 4 }, { t: 'd2', n: 3 }], facts: [{ f: '7x4', lv: 4 }, { f: '7x3', lv: 3 }, { f: '10/2', lv: 2 }] },
      heart: [{ land: 'mul', n: 42, prev: 36 }, { land: 'div', n: 12, prev: 9 }], twin: { f: '42/7', knows: '6x7', more: 2 },
      tricky: [{ f: '7x8', n: 5 }, { f: '56/7', n: 3 }, { f: '6x9', n: 3 }], tip: { k: 'misses', t: 7, n: 10, of: 21, f: '7x8', fn: 5 },
      trend: [21, 14, 7, 0].map(function (n, i) { return { week: Utilities.formatDate(new Date(Date.now() - (n + 7) * 86400000), 'America/Los_Angeles', 'yyyy-MM-dd'), minutes: [38, 0, 52, 74][i], cards: [90, 0, 130, 184][i], accuracy: [81, null, 84, 89][i], days: [3, 0, 4, 5][i] }; }) } };
  full.pic = { v: 1, land: 'mul', rings: { mul: [10, 10, 8, 8, 10, 5, 2, 2, 6, 10], div: [6, 5, 1, 0, 6, 1, 0, 0, 0, 1] }, heart: { mul: { up: 5 }, div: { up: 9 } },
    grow: [27, 38, 55, 68, 77, 91].map(function (n, i) { return { week: Utilities.formatDate(new Date(Date.now() - (42 - i * 7) * 86400000), 'America/Los_Angeles', 'yyyy-MM-dd'), n: n }; }),
    fresh: [6, 8], acc: [89, 94], cards: 184, up: 7, days: 5, mix: { f: '6x7', got: 48, n: 3, wk: 1 },
    list: [{ f: '6x7', n: 4, got: 48 }, { f: '6x8', n: 3, got: 54 }, { f: '42/6', n: 0, got: null, twin: '6x7' }], team: [{ n: 'Theo', one: 0, two: 2 }, { n: 'Papa', one: 1, two: 0 }] };
  var mails = [];
  mails.push({ subject: '[Test] Say yes to Kai’s weekly Kaimon report', htmlBody: renderInviteEmail_('Kai', PAGE_URL + '?a=yes&t=' + new Array(41).join('0'), {}) });
  [['', full]].forEach(function (x) {
    var d = cleanReport_(x[1], 'Kai', week);
    mails.push({ subject: '[Test] ' + possessive_(d.trainer) + ' weekly report: ' + d.label + x[0], htmlBody: renderPic_(d, { grow: 'cid:growth', stopUrl: stop, others: ['jo@example.com'] }), chart: growBlob_(d.pic) });
  });
  var stamp = ' (' + sentStamp_() + ')';
  if (only === 'report') mails = mails.filter(function (m) { return m.chart; });
  mails.forEach(function (m) { var o = { to: to, subject: m.subject + stamp, htmlBody: m.htmlBody, body: 'Sample email from Kaimon Math.', name: 'Kaimon Math' }; if (m.chart) o.inlineImages = { growth: m.chart }; MailApp.sendEmail(o); });
  if (only === 'report') return;
  // Feedback notices, as they arrive from the game: a note with a name and reply email, and a rating.
  [{ kind: 'idea', text: 'Can the Kaidex show which region each Kaimon lives in?\nAnd maybe a map sticker for each one.', stars: 0, name: 'Mia', from: to, version: '0.5.38', where: 'menu', os: 'ipad', browser: 'safari', place: { city: 'Mountain View', region: 'California', country: 'US' } },
   { kind: 'review', text: 'Kai loves the battles. The music is a bit loud.', stars: 4, version: '0.5.38', where: 'prompt', os: 'iphone', browser: 'safari' },
   { kind: 'drawing', text: 'A sample drawing.', name: 'Mia', from: to, version: '2.0.0', where: 'drawing', os: 'ipad', shot: SAMPLE_JPG, drawing: { name: 'Cookiepup', n: 7, op: 'mul', type: 'fire', line: 'It bakes 7 cookies at a time.', yes: true } }].forEach(function (b) {
    var m = feedbackMail_(cleanFeedback_(b), to, { test: true });
    m.subject += stamp;
    MailApp.sendEmail(m);
  });
  // News, the weekly digest and the sign-in code email live in News.gs.
  var more = typeof newsTestEmails_ === 'function' ? newsTestEmails_(to, stamp) : 0;
  Logger.log('Sent ' + (mails.length + 2 + more) + ' sample emails to ' + to);
}
