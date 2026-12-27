// Grown-ups "Weekly report" panel: this week so far as a little report card,
// plus the email settings (on/off, up to 5 grown-ups, test send or copy).
import { setSetting, save } from '../core/store.js';
import { syncNow } from '../core/sync.js';
import { weeklyReport, reportText, isleText, thisWeek, weekLabel, dayKey, weekStartOf, playedWeek } from '../core/report.js';
import { picWords, factStates } from '../core/reportPic.js';
import { factText, trickFor } from '../core/facts.js';
import { senderReady, invite, recipientStatus, sendReport, errorText, cleanEmail, validEmail, MAX_RECIPIENTS, queuedInvites } from '../core/mailer.js';
import { regionsOf } from '../core/lands.js';
import { signHTML, withSigns } from './equation.js';
import { itemImg, uiImg, trainerFace, LOGO_MATH as LOGO } from '../core/assets.js';
import { avatarSVG, trainerLook, lookImage } from './avatars.js';
import { SAVE_NAME } from '../core/names.js';
import { esc, on, toast, sheet, busy } from './dom.js';

// A PNG of the trainer for the email (the server only accepts PNG).
export async function trainerPNG(p, size = 200) {
  const url = await lookImage(trainerLook(p), 'won');
  const im = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = url; });
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  // Head and upper body, so the trainer reads well in the email's small circle.
  const W = im.naturalWidth, H = im.naturalHeight, side = Math.round(Math.min(W, H) * 0.6);
  c.getContext('2d').drawImage(im, Math.round((W - side) / 2), 0, side, side, 0, 0, size, size);
  const png = c.toDataURL('image/png');
  return png.length < 190000 ? png : null; // the server refuses bigger pictures
}

const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

// ---------- the report in pictures (js/core/reportPic.js) ----------
// The email says the same words and draws the same charts: renderPic_ in Code.gs.
const words = (s) => withSigns(esc(s).replace(/\d+ [\u00d7\u00f7\u2212+] \d+( = \d+)?/g, '<span class="nw">$&</span>')); // a fact never breaks over two lines
const BLUE = '#2D6FE8';

export function barsHTML(r, todayIdx = 7) {
  const most = Math.max(1, ...r.daily.map((d) => d.minutes));
  return `<div class="rp-bars" role="img" aria-label="Minutes each day: ${r.daily.map((d) => `${d.name} ${d.minutes}`).join(', ')}">
    ${r.daily.map((d, i) => `<div class="${d.minutes ? 'on' : ''}${i > todayIdx ? ' later' : ''}"><span>${d.minutes || ''}</span><i style="height:${d.minutes ? Math.max(8, Math.round((d.minutes / most) * 72)) : 4}px"></i><b>${d.name}</b></div>`).join('')}</div>
    <p class="rp-sub">Minutes played each day, ${r.minutes} in all.</p>`;
}
function ringHTML(land, i, n, on) {
  const C = 2 * Math.PI * 25, tag = land === 'div' ? `${signHTML('\u00f7')}${i + 1}` : `${i + 1}s`, full = n === 10;
  const pic = full ? `<circle cx="32" cy="32" r="29" fill="${BLUE}"/>` : `<circle cx="32" cy="32" r="25" fill="none" stroke="#E4ECF7" stroke-width="8"/>${n ? `<circle cx="32" cy="32" r="25" fill="none" stroke="${BLUE}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${(C * n / 10).toFixed(2)} ${C.toFixed(2)}" transform="rotate(-90 32 32)"/>` : ''}`;
  return `<button class="rp-ring${full ? ' full' : ''}${on ? ' on' : ''}" data-rp-ring="${i}" aria-pressed="${on}" aria-label="${land === 'div' ? `Divided by ${i + 1}` : `The ${i + 1}s`}: ${n} of 10 by heart"><span class="rp-pic"><svg viewBox="0 0 64 64" aria-hidden="true">${pic}</svg><b>${tag}</b></span><small>${full ? 'All 10' : `${n} of 10`}</small></button>`;
}
export const ringsHTML = (land, list, pick = -1) => `<div class="rp-rings">${list.map((n, i) => ringHTML(land, i, n, i === pick)).join('')}</div>`;
// One table's ten facts, under the rings: by heart, tricky this week, still learning, not met.
function factsHTML(p, r, land, pick) {
  if (pick < 0) return '<p class="rp-sub rp-tap">Tap a circle to see its ten facts.</p>';
  const t = regionsOf(land)[pick].table, st = factStates(p, r.week, t);
  return `<div class="rp-facts"><h4>${land === 'div' ? `Dividing by ${pick + 1}` : `The ${pick + 1}s`}</h4><div class="rp-tiles">${st.map((x) => `<span class="${x.k}">${words(factText(x.f))}<span class="sr">, ${LABEL[x.k]}</span></span>`).join('')}</div>
    <div class="rp-key" aria-hidden="true">${['heart', 'learning', 'tricky', 'new'].filter((k) => st.some((x) => x.k === k)).map((k) => `<span><i class="${k}"></i>${LABEL[k]}</span>`).join('')}</div></div>`;
}
const LABEL = { heart: 'By heart', learning: 'Still learning', tricky: 'Tricky now', new: 'Not met yet' };
export function growHTML(list) {
  const W = 540, H = 172, n = list.length, hi = Math.max(20, ...list.map((g) => g.n));
  const P = list.map((g, i) => [((i + 0.5) * W) / n, H - 8 - (g.n / hi) * (H - 58)]), line = 'M' + P.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L');
  return `<svg class="rp-grow" viewBox="0 0 ${W} ${H + 26}" role="img" aria-label="Facts by heart each week: ${list.map((g) => g.n).join(', ')}"><defs><linearGradient id="rpfill" x2="0" y2="1"><stop stop-color="${BLUE}" stop-opacity=".3"/><stop offset="1" stop-color="${BLUE}" stop-opacity=".03"/></linearGradient></defs>
    <path d="${line}L${P[n - 1][0]} ${H}L${P[0][0]} ${H}Z" fill="url(#rpfill)"/><path d="M0 ${H}H${W}" stroke="#D3DEEE" stroke-width="2"/><path d="${line}" fill="none" stroke="${BLUE}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>
    ${P.map(([x, y], i) => (i < n - 1 ? `<circle cx="${x}" cy="${y}" r="5" fill="#fff" stroke="${BLUE}" stroke-width="3"/><text x="${x}" y="${y - 14}" class="rp-n">${list[i].n}</text>` : `<circle cx="${x}" cy="${y}" r="9" fill="${BLUE}" stroke="#fff" stroke-width="3"/><text x="${x}" y="${y - 18}" class="rp-n now">${list[i].n}</text>`)
      + `<text x="${x}" y="${H + 20}" class="rp-d${i === n - 1 ? ' now' : ''}">${i === n - 1 ? 'Now' : weekLabel(list[i].week).split(' to ')[0]}</text>`).join('')}</svg>`;
}
const teachHTML = (text) => `<div class="rp-teach">${trainerFace('teacher-k')}<p><b>Teacher K\u2019s trick.</b> ${words(text)}</p></div>`;
export function mixHTML(m, name) {
  return `<h3>${words(m.title)}</h3><p class="rp-sub">${words(m.text)}</p>
    ${m.strip ? `<p class="rp-cap">Counting by ${m.strip.by}s</p><div class="rp-strip">${m.strip.steps.map((s) => `<div class="${s.k}"><i>${s.v}</i><small>${s.k === 'ok' ? 'the answer' : s.k === 'no' ? `${esc(name)}\u2019s answer` : ''}</small></div>`).join('')}</div>` : ''}
    ${teachHTML(m.trick)}`;
}
const TINT = ['#12A5A0', '#8B5CF6', '#F28C28', '#2D6FE8'];

// The report card for any week (r from weeklyReport). view: { land, pick } for the rings, and
// nav: { back, on } for the week arrows.
export function reportCardHTML(p, r, { land = null, pick = -1, nav = { back: false, on: false } } = {}) {
  const x = r.pic, w = x ? picWords(x, p.name) : null, L = land || x?.land || 'mul', h = x?.heart[L];
  const todayIdx = r.partial ? r.daily.findIndex((d) => d.key === dayKey(new Date())) : 7, algebra = isleText(r.isle);
  const own = p.name;
  return `
    <article class="rp-card" aria-label="${esc(own)}'s report for ${esc(r.label)}">
      <header class="rp-head">
        <div class="rp-top"><h2>${esc(own)}\u2019s week</h2><img src="${LOGO}" alt="" draggable="false"></div>
        <div class="rp-week"><button data-rp-week="-1" aria-label="The week before"${nav.back ? '' : ' disabled'}>${ARROW(-1)}</button><strong aria-live="polite">${esc(r.label)}${r.partial ? '<small>So far</small>' : ''}</strong><button data-rp-week="1" aria-label="The week after"${nav.on ? '' : ' disabled'}>${ARROW(1)}</button></div>
      </header>
      ${!x ? `<div class="wr-empty">${uiImg('kaizo-sleep')}<p><strong>No cards ${r.partial ? 'yet this week' : 'that week'}.</strong><br>A few minutes a day keeps the facts fresh.</p></div>` : `
      <section><p class="rp-title">${words(w.title)}</p><p class="rp-lead">${words(w.lead)}</p>${barsHTML(r, todayIdx)}${algebra ? `<p class="rp-sub">${esc(algebra).replace('of X', 'of&nbsp;X')}</p>` : ''}</section>
      <section data-rp-know><div class="rp-sw" role="group" aria-label="Times or division">${['mul', 'div'].map((l) => `<button data-rp-land="${l}" class="${l === L ? 'on' : ''}" aria-pressed="${l === L}">${l === 'mul' ? '\u00d7 Times' : `${signHTML('\u00f7')} Division`}</button>`).join('')}</div>
        <h3>${h.n} of 100 ${L === 'mul' ? 'times' : 'division'} facts by heart</h3>${h.up ? `<p class="rp-sub">${h.up} more than the week before.</p>` : ''}
        ${ringsHTML(L, x.rings[L], pick)}${factsHTML(p, r, L, pick)}</section>
      ${w.grow ? `<section><h3>${words(w.grow.title)}</h3><p class="rp-sub">${w.grow.text}</p>${growHTML(x.grow)}</section>` : ''}
      ${w.mix ? `<section>${mixHTML(w.mix, own)}</section>` : ''}
      ${w.list.length ? `<section><h3>${['', 'One', 'Two', 'Three'][w.list.length]} to practice together</h3><ul class="rp-list">${w.list.map((y) => `<li><strong>${words(y.text)}</strong><span>${y.notes.map(words).join('<br>')}</span></li>`).join('')}</ul>${w.mix ? '' : teachHTML(trickFor(x.list[0].f))}</section>` : ''}
      ${w.team.length ? `<section><h3>Playing together</h3><ul class="rp-team">${w.team.map((y, i) => `<li><i style="background:${TINT[i]}" aria-hidden="true">${esc(y.n[0].toUpperCase())}</i><p><b>${esc(y.n)}</b>${y.text}</p></li>`).join('')}</ul></section>` : ''}`}
    </article>`;
}
const ARROW = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d < 0 ? 'M15 5 L8 12 L15 19' : 'M9 5 L16 12 L9 19'}" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const STATE = {
  confirmed: ['ok', 'Said yes'],
  pending: ['wait', 'Waiting for a yes'],
  invited: ['wait', 'Waiting for a yes'],
  stopped: ['no', 'Said no thanks'],
  unsent: ['no', 'Yes email not sent'],
  queued: ['wait', 'Sends when online'],
};
const statusCache = {}; // pid -> { email: state }

function mailHTML(p) {
  const s = p.settings;
  const to = s.reportTo || [];
  const st = { ...(statusCache[p.id] || {}) };
  for (const e of queuedInvites(p.id)) st[e] = 'queued';
  const ready = senderReady();
  const tag = (e) => { const k = STATE[st[e]]; return ready && k ? `<span class="wr-tag ${k[0]}">${k[1]}</span>` : ''; };
  return `
    <label class="row wr-onrow"><span>Email a weekly report<small class="row-note">Sunday mornings, last week's report goes to the grown-ups below, if there was any play that week. It sends from a family device the first time the game is open after 9 am, in your own time zone.</small></span><input type="checkbox" class="switch" data-wr-on ${s.reportOn ? 'checked' : ''} aria-label="Email a weekly report"></label>
    ${p.family
      ? `<p class="note">${esc(p.name)} is in ${SAVE_NAME}, so this list is on every family device. Only one device sends each week.</p>`
      : '<p class="note">Turning this on sends this week’s summary from this device to be emailed. The summary is not kept on a server. Only the email addresses are kept, so we know who said yes.</p>'}
    <div class="wr-to-list">
      ${to.map((e) => `<div class="wr-to"><span class="wr-to-who"><span class="wr-to-e">${esc(e)}</span>${tag(e)}</span><span class="wr-to-act">${ready && st[e] && !['confirmed', 'stopped', 'queued'].includes(st[e]) ? `<button class="btn-chunky btn-sm" data-wr-resend="${esc(e)}">Resend</button>` : ''}<button class="btn-chunky btn-sm btn-danger-soft" data-wr-del="${esc(e)}" aria-label="Remove ${esc(e)}">Remove</button></span></div>`).join('')}
    </div>
    ${to.length < MAX_RECIPIENTS ? `<form class="wr-add" data-wr-form novalidate><input class="field" type="email" inputmode="email" autocomplete="email" maxlength="254" placeholder="Grown-up's email" aria-label="Grown-up's email" data-wr-email><button class="btn-chunky btn-primary" data-wr-add>Add</button></form>` : ''}
    <p class="note">${to.length ? `${to.length} of ${MAX_RECIPIENTS} emails.` : `Add up to ${MAX_RECIPIENTS} emails.`} Anyone you add first gets one email and taps Yes before any report comes.</p>
    ${ready
      ? `<div class="btn-row"><button class="btn-chunky" data-wr-test ${to.length ? '' : 'disabled'}>Send a test report</button></div>`
      : `<div class="wr-notset"><p class="note"><b>The email sender is not set up yet.</b> You can copy this report and paste it into a message.</p><button class="btn-chunky" data-wr-copy>Copy report</button></div>`}
    ${s.reportSent ? `<p class="note wr-last">Last weekly report: week of ${esc(weekLabel(s.reportSent))}.</p>` : ''}`;
}

// The week, land and table on show. Opening Grown-ups again starts at this week, or at last
// week while this one has no cards yet (every Sunday morning).
let at = { pid: null, week: null, land: null, pick: -1 };
const shift = (week, n) => { const d = weekStartOf(week); d.setDate(d.getDate() + 7 * n); return dayKey(d); };
const firstWeek = (p) => { const d = Object.entries(p.play || {}).filter(([, r]) => r.a > 0).map(([k]) => k).sort()[0]; return d ? dayKey(weekStartOf(d)) : thisWeek(); };
const startWeek = (p) => { const w = thisWeek(), old = shift(w, -1); return !playedWeek(p, w) && playedWeek(p, old) ? old : w; };
function cardHTML(p) {
  if (at.pid !== p.id || !at.week) at = { pid: p.id, week: startWeek(p), land: null, pick: -1 };
  return reportCardHTML(p, weeklyReport(p, at.week), { land: at.land, pick: at.pick, nav: { back: at.week > firstWeek(p), on: at.week < thisWeek() } });
}
export function reportPanelHTML(p) {
  at = { pid: p.id, week: startWeek(p), land: null, pick: -1 };
  return `<div data-wr-card>${cardHTML(p)}</div>
    <div class="wr-mail" data-wr-mail>${mailHTML(p)}</div>`;
}

export function bindReportPanel(panel, p) {
  const card = panel.querySelector('[data-wr-card]');
  const show = (sel) => { card.innerHTML = cardHTML(p); card.querySelector(sel)?.focus({ preventScroll: true }); };
  on(card, 'click', '[data-rp-week]', (ev, el) => { const n = +el.dataset.rpWeek; at.week = shift(at.week, n); at.pick = -1; show(`[data-rp-week="${n}"]:not(:disabled), [data-rp-week]:not(:disabled)`); });
  on(card, 'click', '[data-rp-land]', (ev, el) => { at.land = el.dataset.rpLand; at.pick = -1; show(`[data-rp-land="${at.land}"]`); });
  on(card, 'click', '[data-rp-ring]', (ev, el) => { const i = +el.dataset.rpRing; at.pick = at.pick === i ? -1 : i; show(`[data-rp-ring="${i}"]`); });
  const mail = panel.querySelector('[data-wr-mail]');
  // Redraw the email settings, keeping anything typed in the email box.
  const draw = () => {
    const box = mail.querySelector('[data-wr-email]');
    const v = box?.value || '', focused = box && document.activeElement === box;
    mail.innerHTML = mailHTML(p);
    const nb = mail.querySelector('[data-wr-email]');
    if (nb && v) nb.value = v;
    if (nb && focused) nb.focus();
  };
  const changed = () => { if (p.family) syncNow(); };
  const setStates = (obj) => { statusCache[p.id] = { ...(statusCache[p.id] || {}), ...obj }; };

  const refresh = async () => {
    if (!senderReady() || !(p.settings.reportTo || []).length) return;
    try {
      const r = await recipientStatus(p);
      const o = {};
      for (const e of r.confirmed || []) o[e] = 'confirmed';
      for (const e of r.pending || []) o[e] = 'pending';
      for (const e of r.stopped || []) o[e] = 'stopped';
      for (const e of p.settings.reportTo || []) if (!o[e]) o[e] = 'unsent';
      statusCache[p.id] = o;
      if (panel.isConnected) draw();
    } catch { /* offline: keep what we know */ }
  };
  refresh();
  // Invites that waited for the internet went out: show their new state.
  const onSent = () => { if (!panel.isConnected) { window.removeEventListener('kaimon:mailsent', onSent); return; } draw(); refresh(); };
  window.addEventListener('kaimon:mailsent', onSent);

  const sendInvite = async (e, opts) => {
    try { const r = await invite(p, e, opts); if (r.state !== 'queued') setStates({ [e]: r.state || 'invited' }); return opts?.resend ? r : r.state || 'invited'; }
    catch (err) { setStates({ [e]: 'unsent' }); throw err; }
  };

  on(mail, 'change', '[data-wr-on]', (ev, el) => {
    setSetting(p, 'reportOn', el.checked);
    // Start with the week going on now, so turning this on never mails an old week by surprise.
    if (el.checked) setSetting(p, 'reportFrom', thisWeek());
    save(); changed();
    toast(el.checked ? ((p.settings.reportTo || []).length ? 'Weekly report on' : 'Weekly report on. Add an email below.') : 'Weekly report off');
    draw();
    if (el.checked && !(p.settings.reportTo || []).length) mail.querySelector('[data-wr-email]')?.focus();
  });

  on(mail, 'submit', '[data-wr-form]', async (ev) => {
    ev.preventDefault();
    const inp = mail.querySelector('[data-wr-email]');
    const btn = mail.querySelector('[data-wr-add]');
    const e = cleanEmail(inp.value);
    const list = p.settings.reportTo || [];
    if (!e) { toast('Type an email first.'); inp.focus(); return; }
    if (!validEmail(e)) { toast('That email doesn’t look right.'); inp.focus(); return; }
    if (list.includes(e)) { toast('That email is already on the list.'); return; }
    if (list.length >= MAX_RECIPIENTS) { toast(`Up to ${MAX_RECIPIENTS} emails.`); return; }
    setSetting(p, 'reportTo', [...list, e]);
    save(); changed();
    inp.value = '';
    if (!senderReady()) { draw(); toast('Added'); return; }
    await busy(btn, 'Adding...', async () => {
      try {
        const st = await sendInvite(e);
        toast(st === 'queued' ? `Added. The email to ${e} goes out when this device is back online.` : st === 'confirmed' ? `${e} already said yes.` : st === 'stopped' ? `${e} asked not to get these emails.` : `Added. We emailed ${e} to say yes.`, 3400);
      } catch (err) { toast('Added. ' + errorText(err) + ' Tap Resend later.', 3600); }
    });
    draw();
  });

  on(mail, 'click', '[data-wr-del]', (ev, el) => {
    const e = el.dataset.wrDel;
    setSetting(p, 'reportTo', (p.settings.reportTo || []).filter((x) => x !== e));
    save(); changed();
    if (statusCache[p.id]) delete statusCache[p.id][e];
    toast(`Removed ${e}`);
    draw();
  });

  on(mail, 'click', '[data-wr-resend]', (ev, el) => busy(el, 'Sending...', async () => {
    const e = el.dataset.wrResend;
    try {
      const r = await sendInvite(e, { resend: true });
      toast(r.state === 'queued' ? 'No internet right now. It goes out when this device is back online.'
        : r.state === 'confirmed' ? `${e} already said yes.`
        : r.state === 'stopped' ? `${e} asked to stop these emails.`
        : r.sent ? `We emailed ${e} again. It can take a minute. Check Spam too.`
        : r.wait === 'tomorrow' ? `We've emailed ${e} a few times today. Try again tomorrow, and check Spam.`
        : `We just emailed ${e}. Check Spam, or try again in ${r.wait || 3} minute${r.wait === 1 ? '' : 's'}.`, 4000);
    }
    catch (err) { toast(errorText(err)); }
    draw();
  }));

  on(mail, 'click', '[data-wr-test]', (ev, el) => busy(el, 'Sending...', async () => {
    const r = weeklyReport(p, at.week); // the week on show
    let img = null;
    try { img = await trainerPNG(p); } catch { img = null; }
    try {
      const out = await sendReport(p, r, img, { test: true });
      if (out.confirmed || out.pending) {
        const o = {};
        for (const e of out.confirmed || []) o[e] = 'confirmed';
        for (const e of out.pending || []) o[e] = 'pending';
        setStates(o);
      }
      toast(out.sent ? `Test report sent to ${plural(out.sent, 'grown-up')}.` : 'Nobody has said yes yet. Check for the yes email first.', 3600);
    } catch (err) { toast(errorText(err)); }
    draw();
  }));

  on(mail, 'click', '[data-wr-copy]', async () => {
    const text = reportText(weeklyReport(p, at.week));
    try { await navigator.clipboard.writeText(text); toast('Report copied. Paste it into a message.'); }
    catch {
      const sh = sheet(`<h2>This week's report</h2><textarea class="field code wr-copytext" readonly>${esc(text)}</textarea><div class="sheet-actions"><button class="btn-chunky" data-close>Done</button></div>`);
      const ta = sh.el.querySelector('textarea'); ta.focus(); ta.select();
    }
  });
}
