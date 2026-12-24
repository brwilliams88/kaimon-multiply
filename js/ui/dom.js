import { sfx } from '../core/sound.js';
import { withSigns, withX } from './equation.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// A number for the screen: always a number, whatever it was before (a saved record or a
// message from another device could hold anything).
export const num = (x) => { const n = typeof x === 'number' || typeof x === 'string' ? Number(x) : 0; return Number.isFinite(n) ? n : 0; };

// Plain text for the screen: safe, and with every ÷ drawn (a typed one reads as a plus, see
// equation.js). Use it for any text that can name a Dividia region or a ÷ fact. The span
// keeps the words and the sign in one piece inside a button that spaces out its parts.
export const signText = (s) => { const t = withSigns(esc(s)); return t.includes('op-div') ? `<span class="sg">${t}</span>` : t; };

// The same for text about the letter x (the Cave of X): every x on its own is drawn too.
export const xText = (s) => `<span class="sg">${withX(s, signText)}</span>`;

export function on(root, event, selector, fn) {
  root.addEventListener(event, (e) => {
    const el = e.target.closest(selector);
    if (el && root.contains(el)) fn(e, el);
  });
}

export function toast(msg, ms = 2600) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); void t.offsetWidth; }
  t.innerHTML = signText(msg);
  t.classList.toggle('wide', msg === NO_NET);
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), ms);
}

let openSheets = 0;
// The page behind a sheet stays exactly where it was. When the first sheet opens we
// note the scroll spot, the screen and the focused button; when the last one closes
// we put the scroll back (iOS Safari can jump to the top while the page is locked)
// and, for keyboard users, return focus to the button that opened it.
let keepY = 0, keepScreen = null, keepFocus = null, keepFocusKey = null, byKeys = false;
// A selector for a button by its first data- attribute, to find it again after a redraw.
export const keyOf = (el) => { const a = el && [...el.attributes].find((x) => x.name.startsWith('data-')); return a ? `${el.tagName}[${a.name}${a.value ? `="${CSS.escape(a.value)}"` : ''}]` : null; };
const navNow = () => document.body.dataset.nav || '';
addEventListener('keydown', (e) => { if (e.key === 'Tab' || e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') byKeys = true; }, true);
addEventListener('pointerdown', () => { byKeys = false; }, true);
const pageY = () => window.scrollY || (document.scrollingElement || document.documentElement).scrollTop || 0;
function holdPage() {
  keepY = pageY();
  keepScreen = navNow(); // app.js counts every screen change
  const f = document.activeElement;
  keepFocus = f && f !== document.body && !f.closest('.sheet-wrap') ? f : null;
  keepFocusKey = keyOf(keepFocus);
  document.documentElement.classList.add('sheet-open');
}
function releasePage(typed) {
  document.documentElement.classList.remove('sheet-open');
  // Only on the same screen: a sheet that closes after going to another screen leaves it alone.
  if (keepScreen === null || keepScreen !== navNow()) { keepScreen = keepFocus = keepFocusKey = null; return; }
  const y = keepY, scr = keepScreen;
  if (Math.abs(pageY() - y) > 0.5) window.scrollTo(0, y);
  // WebKit can move the page a frame later, after a sheet redrew the screen under it
  // (Change team on the Trainer page). Put it back, unless the player scrolled or left.
  requestAnimationFrame(() => {
    if (!document.documentElement.classList.contains('sheet-open') && scr === navNow() && Math.abs(pageY() - y) > 0.5 && !document.querySelector('.sheet-wrap.open')) window.scrollTo(0, y);
  });
  // iOS can move the page again a moment later, as the keyboard slides away after
  // typing in a sheet. Put it back once more, unless the player has scrolled since.
  if (typed) {
    let moved = false;
    const mark = () => { moved = true; };
    const evs = ['touchstart', 'wheel', 'keydown'];
    evs.forEach((ev) => addEventListener(ev, mark, { capture: true, passive: true, once: true }));
    setTimeout(() => {
      evs.forEach((ev) => removeEventListener(ev, mark, { capture: true }));
      if (!moved && !openSheets && scr === navNow() && Math.abs(pageY() - y) > 0.5) window.scrollTo(0, y);
    }, 400);
  }
  // Keyboard players get focus back on the button that opened the sheet. Wait a tick:
  // closing can redraw the screen (a new name, a new team), so find the new button.
  const f = keepFocus, key = keepFocusKey;
  if (byKeys && f) setTimeout(() => {
    const a = document.activeElement;
    if (openSheets || scr !== navNow() || (a && a !== document.body && !a.closest('.sheet-wrap'))) return;
    const to = f.isConnected ? f : key && document.querySelector(`#app ${key}`);
    to?.focus({ preventScroll: true });
  }, 0);
  keepScreen = keepFocus = keepFocusKey = null;
}
// Bottom sheet / dialog. Returns a close function.
// back: a sheet opened from another sheet (like the Menu). Its own buttons and
// Escape return to the parent; tapping outside closes everything.
export function sheet(html, { onClose, cls = '', back = null, backLabel = 'Menu', x = false } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  const top = back ? `<button class="sheet-back" data-sheetback aria-label="Back to ${backLabel}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 L8 12 L15 19" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>${backLabel}</button>` : '';
  // x: a close button that stays in the top corner while the sheet scrolls.
  const xbar = x ? `<div class="sheet-xbar"><button class="sheet-x" data-close aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 L18 18 M18 6 L6 18" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></button></div>` : '';
  wrap.innerHTML = `<div class="sheet ${cls}" role="dialog" aria-modal="true" tabindex="-1">${xbar}${top}${html}</div>`;
  // The sheet's first heading is its title: one look everywhere, and screen readers say it.
  const sh = wrap.firstElementChild;
  const head = sh.querySelector('h1, h2, h3');
  if (head) {
    head.classList.add('sheet-title');
    if (!head.id) head.id = 'sheet-t' + (++sheetIds);
    sh.setAttribute('aria-labelledby', head.id);
  }
  // While a sheet is open the screen behind it stays still (see the touch guard in app.js).
  if (openSheets++ === 0) holdPage();
  document.body.appendChild(wrap);
  const stopHint = moreHint(sh);
  requestAnimationFrame(() => wrap.classList.add('open'));
  // Focus moves into the sheet (unless the sheet already focused a field), so
  // keyboard and screen reader players start inside it.
  requestAnimationFrame(() => { if (!wrap.contains(document.activeElement) && wrap.isConnected) sh.focus({ preventScroll: true }); });
  sfx.open();
  let done = false;
  const close = (toParent = false) => {
    if (done) return;
    done = true;
    sfx.close();
    // A focused button inside the sheet would be removed with it: let go of it first.
    const typed = wrap.contains(document.activeElement) && document.activeElement.matches('input, textarea, select');
    if (wrap.contains(document.activeElement)) document.activeElement.blur();
    if (--openSheets <= 0) { openSheets = 0; releasePage(typed); }
    wrap.classList.remove('open');
    wrap.classList.add('closing');
    setTimeout(() => wrap.remove(), 220);
    document.removeEventListener('keydown', onKey);
    stopHint();
    onClose?.();
    if (toParent && back) back();
  };
  const onKey = (e) => {
    // Only the top sheet listens.
    const wraps = document.querySelectorAll('.sheet-wrap:not(.closing)');
    if (wraps[wraps.length - 1] !== wrap) return;
    if (e.key === 'Escape') close(true);
    else if (e.key === 'Tab') trapTab(e, sh);
  };
  document.addEventListener('keydown', onKey);
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap) close(false);
    else if (e.target.closest('[data-close], [data-sheetback]')) close(true);
  });
  return { el: wrap.firstElementChild, close: () => close(false) };
}

let sheetIds = 0;

// "More below": a sheet taller than the screen gets a soft fade at its bottom edge and
// a small pill, so players know to scroll. It hides at the end and comes back when
// they scroll up. It never takes taps (pointer-events: none in CSS), and it sits just
// above a sheet's own sticky footer (like the team picker's Done bar) if it has one.
function moreHint(sh) {
  const hint = document.createElement('div');
  hint.className = 'sheet-more';
  hint.setAttribute('aria-hidden', 'true');
  hint.innerHTML = '<span class="sheet-more-fade"></span><span class="sheet-more-pill">More below<svg viewBox="0 0 24 24"><path d="M6 9.5 L12 15.5 L18 9.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
  let raf = 0, alive = true;
  const update = () => {
    raf = 0;
    if (!alive) return;
    if (hint.parentNode !== sh || sh.lastElementChild !== hint) sh.appendChild(hint); // a redraw can drop or bury it
    const cs = getComputedStyle(sh);
    const foot = sh.querySelector('.tp-done, [data-sheet-foot]');
    hint.style.setProperty('--sm-pb', cs.paddingBottom);
    hint.style.setProperty('--sm-pl', cs.paddingLeft);
    hint.style.setProperty('--sm-pr', cs.paddingRight);
    hint.style.setProperty('--sm-foot', foot ? `${foot.offsetHeight}px` : '0px');
    hint.classList.toggle('has-foot', !!foot);
    const more = sh.scrollHeight - sh.clientHeight > 12 && sh.scrollTop + sh.clientHeight < sh.scrollHeight - 12;
    hint.classList.toggle('show', more);
  };
  const soon = () => { if (!raf) raf = requestAnimationFrame(update); };
  sh.addEventListener('scroll', soon, { passive: true });
  addEventListener('resize', soon);
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(soon) : null;
  ro?.observe(sh);
  const watchKids = () => { if (ro) [...sh.children].forEach((c) => c !== hint && ro.observe(c)); };
  watchKids();
  const mo = new MutationObserver(() => { watchKids(); soon(); });
  mo.observe(sh, { childList: true, subtree: true });
  update();
  setTimeout(soon, 260); // after the open animation and late images
  return () => {
    alive = false;
    sh.removeEventListener('scroll', soon);
    removeEventListener('resize', soon);
    ro?.disconnect(); mo.disconnect();
    if (raf) cancelAnimationFrame(raf);
  };
}
// Tab stays inside an open sheet (it is a modal dialog).
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
function trapTab(e, box) {
  const els = [...box.querySelectorAll(FOCUSABLE)].filter((el) => el.getClientRects().length && !el.closest('[hidden], [inert]'));
  if (!els.length) { e.preventDefault(); return; }
  const first = els[0], last = els[els.length - 1], a = document.activeElement;
  if (e.shiftKey && (a === first || a === box || !box.contains(a))) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && (a === last || !box.contains(a))) { e.preventDefault(); first.focus(); }
}

// Screen reader announcements (a question, right or wrong) in one live region
// that stays on the page, so every change is read out.
export function say(text) {
  let el = document.getElementById('sr-say');
  if (!el) { el = document.createElement('div'); el.id = 'sr-say'; el.className = 'sr'; el.setAttribute('aria-live', 'polite'); el.setAttribute('aria-atomic', 'true'); document.body.appendChild(el); }
  el.textContent = '';
  setTimeout(() => { el.textContent = text; }, 60);
}

// Hold-to-open for the grown-ups area, so kids don't wander in by accident.
export function holdButton(el, ms, fn) {
  let h = null;
  const start = (e) => { e.preventDefault(); el.classList.add('holding'); h = setTimeout(() => { el.classList.remove('holding'); fn(); }, ms); };
  const end = () => { clearTimeout(h); el.classList.remove('holding'); };
  el.addEventListener('pointerdown', start);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => el.addEventListener(ev, end));
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') fn(); });
}

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const wait = (ms) => new Promise((r) => setTimeout(r, reducedMotion() ? Math.min(ms, 150) : ms));

// Sound on/off button for the top bars. Saves to the trainer's settings.
const SPK = '<path d="M4 9.5 H8 L13 5 V19 L8 14.5 H4 Z" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>';
export const soundIcon = (on) => `<svg viewBox="0 0 24 24" aria-hidden="true">${SPK}${on
  ? '<path d="M16 9 Q18.5 12 16 15 M18.5 6.5 Q23 12 18.5 17.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'
  : '<path d="M16.5 9.5 L21.5 14.5 M21.5 9.5 L16.5 14.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'}</svg>`;
export const soundButton = (on) => `<button class="icon-btn sound-btn${on ? '' : ' off'}" data-sound aria-pressed="${on}" aria-label="Sound ${on ? 'on' : 'off'}">${soundIcon(on)}</button>`;

// Show that a button is working: disabled, a spinner and a label like "Sending...".
export async function busy(btn, label, work) {
  if (!btn || btn.dataset.busy) return;
  const html = btn.innerHTML;
  btn.dataset.busy = '1';
  btn.disabled = true;
  btn.setAttribute('aria-busy', 'true');
  btn.innerHTML = `<span class="spin" aria-hidden="true"></span>${label}`;
  try { return await work(); }
  finally { if (btn.isConnected) { btn.innerHTML = html; btn.disabled = false; btn.removeAttribute('aria-busy'); delete btn.dataset.busy; } }
}
// What to say when something online fails. Messages we wrote (and the sign-in server's
// plain ones) are shown as they are; a browser's own error text ("Failed to fetch") never is.
export const NO_NET = 'Can’t reach the internet right now. Check your Wi-Fi and try again.';
export function kindError(err) {
  const m = String(err?.message ?? err ?? '').trim();
  if (/fetch|network|load failed|internet connection|connection was lost|offline|timed? ?out|aborted/i.test(m)) return NO_NET;
  if (!m || /^Error \d+$/.test(m) || /^(Type|Syntax|Range|Reference|URI)Error$/.test(err?.name || '') || /JSON|undefined|null|<html/i.test(m)) return 'Something didn’t work just now. Try again in a minute.';
  return m;
}
// Restoring a backup code: anything but our own message means the code was typed or copied wrong.
export const codeError = (err) => (err?.name === 'Error' && err.message ? kindError(err) : 'That code doesn’t look right. Check it and try again.');
// Sign-in codes are 6 digits; accept 6 to 10 in case the server setting changes.
export const cleanCode = (v) => (v || '').replace(/\D/g, '');
export const codeOk = (c) => c.length >= 6 && c.length <= 10;

// Streak flame size and heat. It grows at 1, 3, 5, 10, 15 and 25 in a row:
// orange, hotter orange, red with a glow (free Super Ball), blue (free Mega Ball),
// violet, then white-hot rainbow at 25.
export const FLAME_STEPS = [1, 3, 5, 10, 15, 25];
export const flameTier = (n) => FLAME_STEPS.filter((x) => n >= x).length;
// Set the tier on a streak box; a short flare when it moves up a step.
export function setFlame(box, n) {
  const t = flameTier(n), old = +box.dataset.tier || 0;
  box.dataset.tier = t;
  if (t > old) sfx.streak(t);
  if (t > old && t >= 3) { box.classList.remove('flare'); void box.offsetWidth; box.classList.add('flare'); setTimeout(() => box.classList.remove('flare'), 700); }
}

// The class for a Kaimon's name in a small box: 'two' for a long name in two words, which
// takes two lines, 'long' for one long word, which gets smaller (css/lands.css).
export const nameFit = (name) => (name.length <= 11 ? '' : name.includes(' ') ? ' two' : ' long');

// How wide a name is, in ems of the bold game font, as --nw for its style: the CSS caps the
// letter size with it, so a name always fits its box whatever its letters are ("Moonmonarch"
// is wider than most longer names). A name on two lines counts its longest word.
const ABC = '71 61 63 65 60 61 72 65 24 53 60 57 81 67 72 59 78 60 54 64 67 73 95 69 64 60 56 55 50 55 53 42 55 56 25 23 51 31 79 57 56 54 54 43 46 43 57 58 74 54 58 54'.split(' ').map(Number); // A to Z, then a to z, in hundredths
const letter = (c) => ABC[/[A-Z]/.test(c) ? c.charCodeAt(0) - 65 : /[a-z]/.test(c) ? c.charCodeAt(0) - 71 : -1] ?? 48;
export const nameWide = (s) => [...s].reduce((w, c) => w + letter(c), 0) / 100;
export const nameW = (name) => `--nw:${Math.max(...(nameFit(name) === ' two' ? name.split(' ') : [name]).map(nameWide)).toFixed(2)}`;

// Shrink a one-line label until it fits its box (down to `min` px), so names
// are shown in full instead of being cut off with "...".
export function fitText(el, min = 11) {
  if (!el) return;
  el.style.fontSize = '';
  let size = parseFloat(getComputedStyle(el).fontSize) || 16;
  while (el.scrollWidth > el.clientWidth + 0.5 && size > min) {
    size -= 0.5;
    el.style.fontSize = size + 'px';
  }
}

// The name in a battle's HP box, always in full: one line, a little smaller if it has to be.
// If that would be too small, two words take two lines.
export function fitHpName(el) {
  if (!el) return;
  el.classList.remove('two');
  el.style.fontSize = '';
  // The words themselves are measured: scrollWidth is a whole number, and a name wider than
  // its box by a hair would still end in "...".
  const words = document.createRange(), full = parseFloat(getComputedStyle(el).fontSize) || 16;
  words.selectNodeContents(el);
  const fits = () => words.getBoundingClientRect().width <= el.getBoundingClientRect().width;
  const shrink = (min) => { for (let size = full; !fits() && size > min;) el.style.fontSize = (size -= 0.5) + 'px'; };
  shrink(12);
  if (fits()) return;
  if (el.textContent.includes(' ')) { el.classList.add('two'); el.style.fontSize = '12px'; if (fits()) return; }
  shrink(8);
}

// Number pad keys ([data-k]) answer on finger down, not on finger up: a click on a
// phone waits for the finger to lift and is lost if the finger slides a little, so
// taps felt slow or went missing. press(value, key, event) runs once per tap.
// - pointerdown: the press, and the key's pressed look ('down') right away.
// - click: only for a click with no pointerdown before it (keyboard, switch access,
//   screen readers, and the screens' own key.click() for typed digits). The click a
//   phone sends after a handled pointerdown is skipped, so a tap never counts twice,
//   while two fast taps of the same digit still count as two.
// After a miss, the keys to press glow one at a time, so the right answer is easy to
// type even for a kid who missed the prompt. guideKeys(root, null) clears it.
export function guideKeys(root, ans, typed = '') {
  root.querySelectorAll('.key.guide').forEach((k) => k.classList.remove('guide'));
  if (ans == null) return;
  const want = String(ans);
  if (!want.startsWith(typed) || typed.length >= want.length) return;
  root.querySelector(`.key[data-k="${want[typed.length]}"]`)?.classList.add('guide');
}

export function wirePad(root, press) {
  const owed = new WeakMap(); // key -> clicks still to skip, and when the last tap was
  const keyOf = (e) => { const k = e.target.closest?.('[data-k]'); return k && root.contains(k) && !k.disabled ? k : null; };
  root.addEventListener('pointerdown', (e) => {
    const k = keyOf(e);
    if (!k || e.button > 0) return;
    e.preventDefault(); // no focus ring, no text selection, no copied mouse events
    k.classList.add('down');
    const o = owed.get(k), now = performance.now();
    owed.set(k, { n: (o && now - o.at < 1000 ? o.n : 0) + 1, at: now });
    press(k.dataset.k, k, e);
  });
  const lift = (e) => { const k = keyOf(e); if (k && !(e.type === 'pointerout' && k.contains(e.relatedTarget))) k.classList.remove('down'); };
  for (const t of ['pointerup', 'pointercancel', 'pointerout']) root.addEventListener(t, lift);
  root.addEventListener('click', (e) => {
    const k = keyOf(e);
    if (!k) return;
    const o = owed.get(k);
    if (e.detail !== 0 && o && o.n > 0 && performance.now() - o.at < 1000) { o.n--; return; }
    press(k.dataset.k, k, e);
  });
}
