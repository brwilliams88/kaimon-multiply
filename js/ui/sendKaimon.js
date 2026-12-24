// "Send your Kaimon": a grown-up sends in a kid's own drawing (Grown-ups, Help tab, behind
// the parent PIN). The rules are in core/drawing.js. It goes out through the feedback
// mailer (ui/feedback.js), straight to the maker's email. With no internet it waits on this
// device. There is no prize for sending one: every reward in the game comes from answering.
import { esc, on, sheet } from './dom.js';
import { sendMail, shrinkShot } from './feedback.js';
import { signHTML } from './equation.js';
import { kidMark, sketchSrc, typeChips } from './holo.js';
import { cleanDrawing, drawingMail, firstName, missing, DRAW_TYPES, HONEST_TEXT, KID_MAX, LINE_MAX, NAME_MAX, PER_DAY, PIC, YES_TEXT } from '../core/drawing.js';
import { creatureArt } from '../core/art.js';
import { trainerBody, typeIcon, iconImg } from '../core/assets.js';
import { deviceKind } from '../core/analytics.js';
import { IS_PREVIEW } from '../core/env.js';
import { registerOutbox, outboxChanged } from '../core/outbox.js';
import { sfx } from '../core/sound.js';
import { deviceId } from '../core/store.js';
import { status } from '../core/sync.js';
import { TYPES, byId } from '../data/creatures.js';
import { VERSION } from '../data/changelog.js';

// ---------- sending ----------
const OUTBOX = 'kaimon.drawingOutbox', SENT = 'kaimon.drawingDay';
const DAY = 86400000, KEEP = 30 * DAY;
const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false;
const read = () => { try { const x = JSON.parse(localStorage.getItem(OUTBOX) || '[]'); return Array.isArray(x) ? x : []; } catch { return []; } };
// False when the device has no room for the picture.
function write(list) {
  let ok = true;
  try { if (list.length) localStorage.setItem(OUTBOX, JSON.stringify(list)); else localStorage.removeItem(OUTBOX); } catch { ok = false; }
  outboxChanged();
  return ok;
}
export const queuedDrawings = () => read().length;
// Pictures sit in the same storage as every trainer's progress. So at most this many wait,
// and one only stays when there is still room for play after it.
export const WAITING_MAX = 2;
const ROOM = 200000;
function hasRoom() {
  const k = 'kaimon.room';
  try { localStorage.setItem(k, 'x'.repeat(ROOM)); return true; } catch { return false; } finally { try { localStorage.removeItem(k); } catch { /* private mode */ } }
}
function keep(next, old) {
  if (write(next) && hasRoom()) return true;
  write(old);
  return false;
}

const today = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
export function drawingsLeft(now = Date.now()) {
  try { const x = JSON.parse(localStorage.getItem(SENT) || 'null'); return x?.day === today(now) ? Math.max(0, PER_DAY - (+x.n || 0)) : PER_DAY; } catch { return PER_DAY; }
}
const countOne = (now) => { try { localStorage.setItem(SENT, JSON.stringify({ day: today(now), n: PER_DAY - drawingsLeft(now) + 1 })); } catch { /* private mode */ } };

// One try. 'done', 'later' (no internet, or no clear answer) or 'tomorrow' (the mailer said
// not today). Unlike a feedback note, a drawing has no copy in a table, so a "no" is kept.
async function sendOne(item) {
  try {
    const r = await sendMail(item.mail, { raw: true });
    return r === 'drop' || r?.ok ? 'done' : r ? 'tomorrow' : 'later';
  } catch { return 'later'; }
}

let flushing = null;
export function flushDrawings(now = Date.now()) {
  if (flushing) return flushing;
  if (offline() || !read().length) return Promise.resolve(0);
  flushing = (async () => {
    let done = 0;
    for (const item of read()) {
      if (item.until > now) continue;
      const r = now - item.t > KEEP ? 'done' : await sendOne(item);
      if (r === 'later') continue;
      if (r === 'done') done++;
      // The mailer counts days in UTC, so "tomorrow" is the next one there.
      write(read().flatMap((x) => (x.id !== item.id ? [x] : r === 'done' ? [] : [{ ...x, until: (Math.floor(now / DAY) + 1) * DAY }])));
    }
    return done;
  })().finally(() => { flushing = null; });
  return flushing;
}
registerOutbox('drawing', { count: queuedDrawings, flush: () => flushDrawings(), one: 'drawing', many: 'drawings' });

// Saved here first, then sent. 'sent', 'queued', 'limit' (enough for today), 'missing', or
// 'lost' (not sent, and no room to keep it here). form.letGo: the names of older drawings that
// had to leave to make room, so the grown-up can send them again.
export async function submitDrawing(form, { now = Date.now(), wait = 45000 } = {}) {
  const mail = drawingMail(form, { device: deviceId(), version: VERSION, os: deviceKind() });
  if (!mail) return 'missing';
  if (!drawingsLeft(now)) return 'limit';
  const item = { id: 'k' + now.toString(36), t: now, mail };
  // Too many waiting: send those first if we can, and only then let the oldest go.
  if (read().length >= WAITING_MAX && !offline()) await flushDrawings(now);
  const old = read(), next = [...old, item].slice(-WAITING_MAX);
  if (keep(next, old)) {
    form.letGo = old.filter((x) => !next.includes(x)).map((x) => x.mail?.drawing?.name || 'a drawing');
    countOne(now);
    if (offline()) return 'queued';
    // A very slow connection: stop waiting, it keeps going by itself.
    let timer = 0;
    await Promise.race([Promise.resolve(flushing).then(() => flushDrawings(now)), new Promise((r) => { timer = setTimeout(r, wait); })]);
    clearTimeout(timer);
    return read().some((x) => x.id === item.id) ? 'queued' : 'sent';
  }
  if (offline() || await sendOne(item) !== 'done') return 'lost';
  countOne(now);
  return 'sent';
}

// ---------- the card in Grown-ups ----------
const SAMPLE = 'slipocroc'; // a kid's drawing that is in the game
const becameHTML = () => `<div class="sk-became" aria-hidden="true"><img src="${sketchSrc(SAMPLE)}" alt=""><svg viewBox="0 0 40 24"><path d="M3 12 H33 M24 3 L34 12 L24 21" fill="none" stroke="#14213D" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg><span>${creatureArt(byId(SAMPLE))}</span></div>`;
const printLink = (lazy) => `<a class="sk-print" href="my-kaimon.html" target="_blank" rel="noopener">${iconImg('printer', 32, '', lazy)}<span>Print a drawing sheet</span></a>`;

export function sendKaimonPanel() {
  const n = queuedDrawings();
  return `<div class="panel sk-panel">
    <div class="sk-hero">${becameHTML()}</div>
    <div class="sk-panel-body">
      <h2>${iconImg('pencil-star', 44, '', true)}Send your Kaimon</h2>
      <p>Did your kid draw a Kaimon? Send it in! Kids drew some of the Kaimon in this game, and yours may join them.</p>
      <button class="btn-chunky btn-primary" data-sendkaimon>Send your Kaimon</button>
      ${printLink(true)}
      ${n ? `<p class="note" data-sk-wait>${n === 1 ? 'One drawing is' : `${n} drawings are`} waiting to send. ${n === 1 ? 'It goes' : 'They go'} by ${n === 1 ? 'itself' : 'themselves'}.</p>` : ''}
    </div>
  </div>`;
}

// ---------- the form ----------
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 10 17.5 19 7" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const teacher = (pose, h2, line) => `<header class="sk-top"><span class="sk-bust">${trainerBody('teacher-k', pose, 'sk-teacher')}</span><div class="sk-say"><h2>${h2}</h2><p>${line}</p></div></header>`;
const radio = (name, value, on, inner, cls = '', style = '') => `<label class="sk-pick ${cls}"${style ? ` style="${style}"` : ''}><input type="radio" name="sk-${name}" value="${value}" data-sk="${name}" ${on ? 'checked' : ''}><span>${inner}</span></label>`;
const part = (n, title, inner) => `<section class="sk-part"><h3><i>${n}</i>${title}</h3>${inner}</section>`;
const credit = (kid) => (kid ? `We would write: <b>Drawn by ${esc(kid)}</b>` : 'First name only, please. It goes on the card if the drawing joins the game.');

// A card has room for 20 letters. A longer name says what will be kept.
export const cutLine = (name) => (String(name || '').trim().length > NAME_MAX ? `A name can have ${NAME_MAX} letters, so we will send <b>${esc(cleanDrawing({ name }).name)}</b>.` : '');

const formHTML = (f) => `${teacher('point', 'Send your Kaimon', 'Did your kid dream up a Kaimon? I would love to see it!')}
  <form class="sk-form" novalidate>
    ${part(1, 'The drawing', `<div class="sk-field" data-f="pic">
      <div class="sk-paper${f.pic ? ' has' : ''}" data-paper>
        <img alt="The drawing you picked" ${f.pic ? `src="data:image/jpeg;base64,${f.pic}"` : 'hidden'}>
        <p class="sk-empty">${iconImg('pencil-star', 56)}<span>Your drawing goes here</span></p>
      </div>
      <div class="sk-adds">
        <label class="sk-add sk-cam"><input type="file" accept="image/*" capture="environment" data-file>${iconImg('camera', 36)}<span>Take a photo</span></label>
        <label class="sk-add"><input type="file" accept="image/*" data-file>${iconImg('picture', 36)}<span>Pick a picture</span></label>
      </div>
      <p class="sk-fine">Only the drawing, please. No faces in the photo.</p>
      ${printLink()}
    </div>`)}
    ${part(2, 'All about it', `<div class="sk-field" data-f="name"><label class="sk-label" for="sk-name">Its name</label>
      <input class="field" id="sk-name" type="text" maxlength="60" autocomplete="off" autocapitalize="words" spellcheck="false" aria-describedby="sk-namecut" data-sk="name" value="${esc(f.name || '')}">
      <p class="sk-fine sk-cut" id="sk-namecut" role="status" data-namecut>${cutLine(f.name)}</p></div>
    <div class="sk-field" data-f="n" role="radiogroup" aria-label="The number it loves"><p class="sk-label">The number it loves</p>
      <div class="sk-nums">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => radio('n', n, +f.n === n, n)).join('')}</div></div>
    <div class="sk-field" data-f="op" role="radiogroup" aria-label="Multiply or divide"><p class="sk-label">What it does with numbers</p>
      <div class="sk-ops">${radio('op', 'mul', f.op === 'mul', `<b aria-hidden="true">${signHTML('×')}</b>Multiplies`)}${radio('op', 'div', f.op === 'div', `<b aria-hidden="true">${signHTML('÷')}</b>Divides`)}</div></div>
    <div class="sk-field" data-f="type" role="radiogroup" aria-label="Its type"><p class="sk-label">Its type</p>
      <div class="sk-types">${DRAW_TYPES.map((k) => radio('type', k, f.type === k, typeIcon(k) + TYPES[k].name, 'sk-type', `--rc:${TYPES[k].color};--rl:${TYPES[k].light}`)).join('')}</div></div>
    <div class="sk-field" data-f="line"><label class="sk-label" for="sk-line">What does it do? <small>(if you like)</small></label>
      <input class="field" id="sk-line" type="text" maxlength="${LINE_MAX}" autocomplete="off" placeholder="It bakes 7 cookies at a time" data-sk="line" value="${esc(f.line || '')}"></div>`)}
    ${part(3, 'For the grown-up', `<div class="sk-field" data-f="kid"><label class="sk-label" for="sk-kid">First name of the kid who drew it</label>
      <input class="field" id="sk-kid" type="text" maxlength="40" autocomplete="off" autocapitalize="words" spellcheck="false" aria-describedby="sk-credit" data-sk="kid" value="${esc(f.kid || '')}">
      <p class="sk-fine" id="sk-credit" data-credit>${credit(f.kid)}</p></div>
    <div class="sk-field" data-f="email"><label class="sk-label" for="sk-email">Your email</label>
      <input class="field" id="sk-email" type="email" inputmode="email" autocomplete="email" maxlength="254" autocapitalize="off" spellcheck="false" placeholder="you@example.com" data-sk="email" value="${esc(f.email || '')}">
      <p class="sk-fine">Only for writing back about this drawing. It doesn’t join any list.</p></div>
    <div class="sk-field" data-f="yes"><label class="sk-yes"><input type="checkbox" required data-sk="yes"><i aria-hidden="true">${CHECK}</i><span>${YES_TEXT}</span></label></div>`)}
    <p class="sk-honest">${HONEST_TEXT}</p>
    <p class="sk-error" data-error role="alert" hidden></p>
    <button class="btn-chunky btn-primary btn-xl sk-go" data-go>Send it in</button>
    <p class="sk-fine sk-center">It goes only to the maker of Kaimon Math, by email. <a href="privacy.html#drawings" target="_blank" rel="noopener">Privacy</a></p>
  </form>`;

const fullHTML = () => `${teacher('cheer', 'So many drawings!', `That is ${PER_DAY} for today. Send more tomorrow!`)}
  <div class="sk-form"><button class="btn-chunky btn-primary btn-xl sk-go" data-close>Done</button></div>`;

// The drawing on the back of a card, the way real kid drawings look in the Kaidex.
export function drawingCard(form) {
  const d = cleanDrawing(form), t = TYPES[d.type];
  return `<div class="holo sk-card" style="--rc:${t.color};--rl:${t.light}"><div class="holo-face"><div class="hb has-sketch">
    <div class="hb-head"><span class="hb-name${d.name.length > 10 ? ' long' : ''}${d.name.length > 14 ? ' sk-longer' : ''}">${esc(d.name)}</span></div>
    <div class="hb-meta"><span class="holo-types">${typeChips({ type: d.type })}</span><span class="holo-quiet">Loves ${signHTML(d.op === 'div' ? '÷' : '×')}${d.n}</span></div>
    <div class="hb-mid"><figure class="hb-sketch"><div class="hb-paper"><img src="data:image/jpeg;base64,${d.pic}" alt="The drawing of ${esc(d.name)}, by ${esc(d.kid)}"></div><figcaption>${kidMark()}Drawn by ${esc(d.kid)}</figcaption></figure></div>
  </div></div></div>`;
}

const thanksHTML = (form, state) => `${teacher(state === 'sent' ? 'cheer' : 'talking', state === 'sent' ? 'Your drawing is on its way!' : 'Your drawing is ready to go!',
    state === 'sent' ? `Thank you, ${esc(form.kid)}! What a Kaimon.` : `Thank you, ${esc(form.kid)}! It is safe on this device and goes by itself${offline() ? ' when you are back online' : ' soon'}.`)}
  <div class="sk-form sk-thanks" role="status">
    <div class="sk-stage">${iconImg('plane', 56, 'sk-plane')}${drawingCard(form)}</div>
    ${form.letGo?.length ? `<p class="sk-honest sk-letgo" role="alert">Only ${WAITING_MAX} drawings can wait on this device, so we had to let go of the oldest: ${form.letGo.map((n) => `<b>${esc(n)}</b>`).join(', ')}. Please send it again when you are online.</p>` : ''}
    <p class="sk-honest">${IS_PREVIEW ? 'This is a private test copy, so nothing was really sent.' : HONEST_TEXT}</p>
    <button class="btn-chunky btn-primary btn-xl sk-go" data-close>Done</button>
    ${drawingsLeft() ? '<button class="link-btn sk-again" data-again>Send another one</button>' : ''}
  </div>`;

// What was typed stays here while the app is open, so a stray tap outside loses nothing.
// The yes is never kept: a grown-up says it each time.
let draft = {};
export function openSendKaimon() {
  if (document.querySelector('.sheet-wrap:not(.closing) .sk-sheet')) return null; // one at a time
  if (!draft.email) draft.email = status().email || '';
  const sh = sheet(drawingsLeft() ? formHTML(draft) : fullHTML(), { cls: 'sk-sheet', x: true, onClose: () => { draft.yes = false; } });
  const el = sh.el, q = (s) => el.querySelector(s);
  // A sheet's own close button floats over the header, so new faces go in after it.
  const show = (html) => { const bar = q('.sheet-xbar'); el.innerHTML = html; el.prepend(bar); el.scrollTop = 0; q('h2').classList.add('sheet-title'); };
  const clearBad = (field) => { q(`[data-f="${field}"]`)?.classList.remove('bad'); if (!q('.sk-field.bad') && q('[data-error]')) q('[data-error]').hidden = true; };
  const complain = (words, fields = []) => {
    el.querySelectorAll('.sk-field').forEach((x) => x.classList.toggle('bad', fields.includes(x.dataset.f)));
    const e = q('[data-error]');
    e.textContent = words; e.hidden = false;
    const at = fields.length && q(`[data-f="${fields[0]}"]`);
    if (at) at.prepend(e); else q('[data-go]').before(e); // said right where the page goes
    if (at) { at.querySelector('input').focus({ preventScroll: true }); at.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  };

  on(el, 'input', '[data-sk]', (e, x) => {
    const k = x.dataset.sk;
    draft[k] = x.type === 'checkbox' ? x.checked : x.value;
    if (k === 'kid') q('[data-credit]').innerHTML = credit(firstName(x.value));
    if (k === 'name') q('[data-namecut]').innerHTML = cutLine(x.value);
    clearBad(k);
  });
  // Leaving the first name box tidies it, so a grown-up sees just what is sent.
  on(el, 'focusout', '[data-sk="kid"]', (e, x) => { draft.kid = x.value = firstName(x.value); });
  on(el, 'change', '[data-file]', async (e, x) => {
    const file = x.files?.[0], paper = q('[data-paper]');
    x.value = '';
    if (!file || paper.classList.contains('busy')) return;
    paper.classList.add('busy');
    let pic = '';
    try { pic = await shrinkShot(file, PIC); } catch { /* not a picture this browser can open */ }
    if (!paper.isConnected) return;
    paper.classList.remove('busy');
    if (!pic) return complain('That picture didn’t work. Try another one.', ['pic']);
    draft.pic = pic;
    const img = paper.querySelector('img');
    img.src = 'data:image/jpeg;base64,' + pic; img.hidden = false;
    paper.classList.remove('has'); void paper.offsetWidth; paper.classList.add('has');
    sfx.tap(); clearBad('pic');
  });
  on(el, 'click', '[data-again]', () => { sfx.tap(); show(formHTML(draft)); });
  on(el, 'submit', '.sk-form', async (e) => {
    e.preventDefault();
    const go = q('[data-go]');
    if (go.disabled) return;
    const todo = missing(draft);
    if (todo.length) return complain(todo.length > 1 ? `${todo[0][1]} ${todo.length - 1} more to go.` : todo[0][1], todo.map(([f]) => f));
    go.disabled = true; go.innerHTML = '<span class="spin" aria-hidden="true"></span>Sending...';
    const form = { ...draft, kid: firstName(draft.kid) };
    const state = await submitDrawing(form);
    if (state === 'sent' || state === 'queued') draft = { kid: form.kid, email: form.email };
    if (!el.isConnected) return;
    if (state === 'limit') return show(fullHTML());
    if (state === 'lost' || state === 'missing') { go.disabled = false; go.textContent = 'Send it in'; return complain('It didn’t send, and this device has no room to keep it. Try again when you are online.'); }
    sfx.win?.();
    show(thanksHTML(form, state));
    q('[data-close].sk-go')?.focus({ preventScroll: true });
  });
  return sh;
}
