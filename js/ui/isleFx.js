// The special effects of the Isle of X. Everything here is decoration: nothing saves,
// nothing returns something a card has to wait for, and every function is safe to call
// with reduced motion (it does nothing, or shows the still picture).
//
//   field(host)      one canvas of glowing specks over a picture: embers, dust, sparks
//   solved(box)      the drawn x turns into its number
//   doorMoment(end)  a door of the cave bursts open
//   lairIntro(...)   XYbuddy comes up out of its nest, and its fire wipes to the battle
//   lairFx(arena)    embers in the battle, and fire on XYbuddy's attacks
//   voyage()         Bridgeon brings you to the island through the mist
//   xStone(cls)      the cave's treasure, a glowing crystal x (3D when its strip is there); caveKey, birdHTML too
//   turn3d(el)       one turn: the 3D strip, or a flip of the flat picture until it is there
import { sceneSrc, cssUrl, fxSrc, mapSrc } from '../core/assets.js';
import { sfx } from '../core/sound.js';
import { spinHTML, bindSpin, canSpin } from './spin.js';
import { X_SIGN } from './equation.js';
import { reducedMotion } from './dom.js';

const NOTHING = { on: false, attach() {}, burst() {}, comet() {}, implode() {}, stop() {} };
const R = Math.random, rnd = (a, b) => a + R() * (b - a), TAU = Math.PI * 2;
const setCss = (el, o) => { for (const k in o) el.style.setProperty(k, o[k]); return el; };
const make = (cls, html = '') => { const n = document.createElement('div'); n.className = cls; n.innerHTML = html; n.setAttribute('aria-hidden', 'true'); return n; };

// ---------- specks of light ----------
// Each color is painted once and then only stamped, so a frame is a few dozen drawImage calls.
const TINT = {
  ember: ['#FFF3C0', '#FF9A2E', '#F2542D'], gold: ['#FFFFFF', '#FFD85A', '#FFB02E'], pink: ['#FFFFFF', '#FF7DB5', '#D6246E'],
  teal: ['#FFFFFF', '#6FF2EC', '#22B8C9'], violet: ['#FFFFFF', '#D59BFF', '#8B5CF6'], dust: ['#FFFFFF', '#D9D2FF', '#A79CF0'], foam: ['#FFFFFF', '#FFFFFF', '#BDEBFF'],
};
const sprites = new Map();
function sprite(name) {
  if (sprites.has(name)) return sprites.get(name);
  const [tint, shape] = name.split('.'), [a, b, c] = TINT[tint], S = 64, cv = document.createElement('canvas'), g = cv.getContext('2d');
  cv.width = cv.height = S;
  g.translate(S / 2, S / 2);
  if (shape === 'star') { // a four-point sparkle, like the painted ones
    g.fillStyle = b; g.beginPath();
    for (let i = 0; i < 8; i++) { const r = i % 2 ? 6 : 31, t = (i * TAU) / 8; g.lineTo(Math.cos(t) * r, Math.sin(t) * r); }
    g.closePath(); g.fill();
    g.fillStyle = a; g.beginPath(); g.arc(0, 0, 8, 0, TAU); g.fill();
  } else if (shape === 'drop') {
    g.fillStyle = c; g.beginPath(); g.arc(0, 0, 26, 0, TAU); g.fill();
    g.fillStyle = a; g.beginPath(); g.arc(-3, -4, 19, 0, TAU); g.fill();
  } else {
    const f = g.createRadialGradient(0, 0, 0, 0, 0, S / 2), soft = shape === 'glow';
    if (!soft) { f.addColorStop(0, a); f.addColorStop(0.16, a); }
    f.addColorStop(soft ? 0 : 0.3, b + (soft ? 'C0' : 'E6')); f.addColorStop(soft ? 0.45 : 0.55, c + (soft ? '4A' : '55')); f.addColorStop(1, c + '00');
    g.fillStyle = f; g.fillRect(-S / 2, -S / 2, S, S);
  }
  sprites.set(name, cv);
  return cv;
}

// One clock for every field. It stops when nothing is showing or the tab is hidden.
const fields = new Set();
let raf = 0, last = 0, slow = 0, thin = false;
const MAX = 110; // specks at once in one field, bursts and all
function tick(now) {
  raf = 0;
  const dt = Math.min(50, now - last || 16);
  // A device that can't keep up gets half the specks from then on.
  if (!thin && now - last < 200) { slow = dt > 27 ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 45) thin = true; }
  last = now;
  for (const f of fields) f.step(dt, now);
  if (fields.size && !document.hidden) raf = requestAnimationFrame(tick);
}
const wake = () => { if (!raf && fields.size && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick); } };
globalThis.document?.addEventListener?.('visibilitychange', wake);
export const fxStats = () => ({ fields: fields.size, specks: [...fields].map((f) => f.count()), thin }); // for tests and the timing script

// kind: what drifts there by itself. 'cave' dust and a few embers, 'fire' rising embers,
// 'none' only what is asked for. glows: [x, y, size, tint] in parts of a 3:2 painting, for
// crystals and flames that breathe. fit: how the painting fills the box, [x, y] of its
// background-position (as a part), or null when it is stretched over the box exactly.
export function field(host, { kind = 'cave', glows = [], fit = null, n = 26, cls = '' } = {}) {
  if (!host || reducedMotion()) return NOTHING;
  const cv = document.createElement('canvas');
  cv.className = `ifx ${cls}`; cv.setAttribute('aria-hidden', 'true');
  const g = cv.getContext('2d');
  if (!g) return NOTHING;
  let W = 0, H = 0, shown = true, gone = 0, held = 0, live = [], drift = [], clean = false;
  const still = kind === 'none' && !glows.length; // only bursts: out of sight, and free, in between
  const size = () => { const w = cv.clientWidth, h = cv.clientHeight; if (!w || (w === W && h === H)) return; W = cv.width = w; H = cv.height = h; if (!drift.length) drift = Array.from({ length: kind === 'none' ? 0 : n }, () => fresh({}, true)); };
  const ro = new ResizeObserver(size), io = new IntersectionObserver((es) => { shown = es[es.length - 1].isIntersecting; });
  // Where a point of the painting is in this box.
  const at = (x, y) => {
    if (!fit) return [x * W, y * H, W];
    const w = Math.max(W, H * 1.5), h = w / 1.5;
    return [(W - w) * fit[0] + x * w, (H - h) * fit[1] + y * h, w];
  };
  // A speck that starts again: dust anywhere, embers from the bottom.
  function fresh(s, any = false) {
    const hot = kind === 'fire' || R() < 0.25;
    s.hot = hot; s.img = sprite(hot ? 'ember' : R() < 0.5 ? 'dust' : 'teal');
    s.x = R() * W; s.y = any ? R() * H : hot ? H + 8 : R() * H;
    s.vx = rnd(-6, 6); s.vy = hot ? -rnd(16, kind === 'fire' ? 58 : 30) : rnd(-6, 2);
    s.r = hot ? rnd(3, 8) : rnd(2.5, 6); s.t = any ? R() : 0; s.life = hot ? rnd(3, 7) : rnd(5, 10); s.p = R() * TAU;
    return s;
  }
  const put = (img, x, y, r, a) => { g.globalAlpha = a > 1 ? 1 : a; g.drawImage(img, x - r, y - r, r * 2, r * 2); };
  function step(dt, now) {
    if (!cv.isConnected) { gone += dt; if (gone > 1200) api.stop(); return; }
    gone = 0;
    if (still && !live.length) { if (!clean) { clean = true; g.clearRect(0, 0, W, H); cv.style.visibility = 'hidden'; } return; }
    if (!W || (!shown && !live.length)) return;
    if (clean) { clean = false; cv.style.visibility = ''; }
    held += dt;
    if (!live.length && held < 30) return; // drifting needs no more than 30 frames a second
    const s = held / 1000; held = 0;
    g.clearRect(0, 0, W, H);
    const t = now / 1000;
    for (let i = 0; i < glows.length; i++) {
      const [x, y, r, tint] = glows[i], [px, py, w] = at(x, y);
      if (px < -60 || px > W + 60) continue;
      const fire = tint === 'ember';
      const k = fire ? 0.62 + 0.14 * Math.sin(t * 7 + i * 2) + 0.1 * Math.sin(t * 11.3 + i) : 0.4 + 0.32 * Math.sin(t * 1.25 + i * 1.7);
      put(sprite(tint + '.glow'), px, py, r * w * (fire ? 0.96 + 0.05 * Math.sin(t * 9 + i) : 1), k);
    }
    const some = thin ? drift.length >> 1 : drift.length;
    for (let i = 0; i < some; i++) {
      const o = drift[i];
      o.t += s / o.life;
      o.x += (o.vx + Math.sin(t * 1.6 + o.p) * 9) * s; o.y += o.vy * s;
      if (o.t >= 1 || o.y < -12) fresh(o);
      put(o.img, o.x, o.y, o.r, Math.sin(Math.min(1, o.t) * Math.PI) * (o.hot ? 0.95 : 0.6));
    }
    const now0 = live; live = []; // a comet adds its tail while it flies
    live = [...now0.filter((o) => o.step(o, s)), ...live];
    g.globalAlpha = 1;
  }
  const add = (o) => { if (live.length < (thin ? MAX / 2 : MAX)) live.push(o); };
  const flying = (o, s) => {
    o.t += s / o.life;
    if (o.t >= 1) return false;
    o.vy += o.g * s; o.vx *= 1 - o.drag * s; o.vy *= 1 - o.drag * s;
    o.x += o.vx * s; o.y += o.vy * s;
    put(o.img, o.x, o.y, o.r * (1 - o.t * 0.6), o.t < 0.6 ? 1 : (1 - o.t) / 0.4);
    return true;
  };
  const api = {
    on: true, el: cv,
    attach(h) { if (cv.parentNode !== h || h.firstChild !== cv) h.prepend(cv); size(); wake(); },
    // Specks thrown out from a point. up: how much they lean upward, g: how fast they fall.
    burst(x, y, { n: many = 16, tints = ['gold.star', 'pink', 'gold'], speed = 190, g: fall = 240, up = 40, r = [5, 11], life = [0.35, 0.8], from = 0, drag = 1.6 } = {}) {
      for (let i = 0; i < many; i++) {
        const a = (i / many) * TAU + rnd(-0.2, 0.2), v = speed * rnd(0.45, 1.15);
        add({ step: flying, img: sprite(tints[i % tints.length]), x: x + Math.cos(a) * from, y: y + Math.sin(a) * from, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, g: fall, drag, r: rnd(...r), t: 0, life: rnd(...life) });
      }
    },
    // One bright spark that flies along an arc, and a tail behind it. wait and ms in ms.
    comet(x0, y0, x1, y1, { ms = 380, wait = 0, tint = 'ember', r = 13, bow = 0.34, then = null } = {}) {
      const mx = (x0 + x1) / 2 + (y1 - y0) * bow, my = (y0 + y1) / 2 - Math.abs(x1 - x0) * bow - 26;
      add({ t: -wait, step(o, s) {
        o.t += s * 1000;
        if (o.t < 0) return true;
        const k = Math.min(1, o.t / ms), e = k * k * (3 - 2 * k), q = 1 - e;
        const x = q * q * x0 + 2 * q * e * mx + e * e * x1, y = q * q * y0 + 2 * q * e * my + e * e * y1;
        put(sprite(tint), x, y, r, 1); put(sprite(tint + '.glow'), x, y, r * 2.6, 0.8);
        for (let i = 0; i < 2; i++) add({ step: flying, img: sprite(tint), x: x + rnd(-3, 3), y: y + rnd(-3, 3), vx: rnd(-16, 16), vy: rnd(-22, 10), g: 0, drag: 0.5, r: rnd(3, 7), t: 0, life: rnd(0.2, 0.42) });
        if (k >= 1) { then?.(); return false; }
        return true;
      } });
    },
    // Specks that spiral in to a point: light pulled into a ball.
    implode(x, y, { n: many = 34, from = 150, ms = 560, tints = ['ember', 'gold', 'gold.star'] } = {}) {
      for (let i = 0; i < many; i++) {
        const a0 = R() * TAU, r0 = from * rnd(0.6, 1.15), late = rnd(0, 0.35), img = sprite(tints[i % tints.length]), r = rnd(4, 10);
        add({ t: 0, step(o, s) { o.t += (s * 1000) / ms; const k = (o.t - late) / (1 - late); if (k >= 1) return false; if (k < 0) return true; const e = k * k, d = r0 * (1 - e), a = a0 + e * 3.4; put(img, x + Math.cos(a) * d, y + Math.sin(a) * d, r * (1 - e * 0.5), Math.min(1, k * 4)); return true; } });
      }
    },
    stop() { ro.disconnect(); io.disconnect(); fields.delete(entry); cv.remove(); },
  };
  const entry = { step, count: () => live.length + drift.length };
  host.prepend(cv);
  ro.observe(cv); io.observe(cv);
  fields.add(entry); wake();
  size();
  return api;
}
// The middle of an element inside a field's box.
export function spotIn(el, box) {
  const a = el.getBoundingClientRect(), b = box.getBoundingClientRect();
  return { x: a.left - b.left + a.width / 2, y: a.top - b.top + a.height / 2, w: a.width, h: a.height };
}

// Crystals and light in assets/scenes/cave.webp: [x, y, size, tint] in parts of the painting.
export const CAVE_GLOWS = [
  [0.068, 0.17, 0.07, 'teal'], [0.245, 0.285, 0.06, 'teal'], [0.39, 0.45, 0.07, 'teal'], [0.505, 0.61, 0.065, 'teal'], [0.63, 0.81, 0.075, 'teal'],
  [0.055, 0.7, 0.11, 'teal'], [0.08, 0.375, 0.07, 'violet'], [0.155, 0.85, 0.08, 'violet'], [0.022, 0.49, 0.055, 'violet'], [0.35, 0.47, 0.05, 'violet'],
  [0.43, 0.955, 0.075, 'teal'], [0.955, 0.38, 0.06, 'teal'], [0.93, 0.93, 0.05, 'violet'], [0.96, 0.67, 0.11, 'ember'], [0.71, 0.27, 0.05, 'teal'],
];

// ---------- 3D things ----------
const CALM_TURN = { ready: false, end() {} };
// size and place come from the class it is given.
const box3 = (kind, name, cls, label = '') => `<span class="${kind} ${cls}">${spinHTML(name, { cls: `${kind}-in`, label })}</span>`;
export const xStone = (cls = '', label = '') => box3('xst', 'x-stone', cls, label);
export const caveKey = (cls = '') => box3('xst', 'cave-key', cls);
export const birdHTML = (cls = '') => box3('xyb', 'xybuddy', cls);
// Turns once. With a strip, in 3D. Without one, the flat picture flips like a card.
export function turn3d(box, { turns = 1, ms = 1100, wait = 0 } = {}) {
  const pic = box?.querySelector('.xst-in, .xyb-in');
  if (!pic || reducedMotion()) return CALM_TURN;
  const strip = pic.classList.contains('sp3') && canSpin(pic.dataset.spin), spin = strip ? bindSpin(pic, { touch: false }) : null;
  spin?.load();
  let flip = null, over = false;
  const flat = () => { if (!over && box.isConnected) flip = box.animate([{ transform: 'perspective(700px) rotateY(0deg)' }, { transform: `perspective(700px) rotateY(${turns * 360}deg)` }], { duration: ms, easing: 'cubic-bezier(.45, 0, .3, 1)' }); };
  const t = setTimeout(async () => { if (over) return; if (!spin) flat(); else if (!await spin.play({ turns, ms }) && !spin.running) flat(); }, wait);
  return { get ready() { return strip; }, end() { over = true; clearTimeout(t); flip?.cancel(); spin?.destroy(); } };
}

// ---------- the x turns into its number ----------
// box holds eqHTML(card, { done: true }), just put there. The number is in place already:
// the letter spins away on top of it. All CSS, half a second, and nothing waits for it.
// wrong: a soft fade from one to the other, no sparks.
export const SOLVE_MS = 520;
export function solved(box, { wrong = false, was = null } = {}) {
  const row = box?.querySelector('.eqx.done .eqx-row'), ans = row?.querySelector('.ans');
  if (!ans || reducedMotion()) return null;
  ans.innerHTML = `<b class="xf-n">${ans.textContent}</b><i class="xf-x" aria-hidden="true">${X_SIGN.replace(/<span class="sr-only">x<\/span>/, '')}</i>${wrong ? '' : `<i class="xf-ring"></i>${Array.from({ length: 8 }, (_, i) => `<i class="xf-sp" style="--a:${i * 45 + 14}deg;--l:${i % 2 ? 1.05 : 0.8}em"></i>`).join('')}`}`;
  ans.classList.add('xf', ...(wrong ? ['soft'] : []));
  // The other signs slide to their new places instead of jumping there.
  if (was) [...row.children].forEach((c, i) => {
    const a = was[i], b = c.getBoundingClientRect();
    if (!a || c === ans || !b.height) return;
    const dx = a.left + a.width / 2 - b.left - b.width / 2, dy = a.top + a.height / 2 - b.top - b.height / 2;
    c.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${a.height / b.height})` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2, .8, .3, 1)' });
  });
  return ans;
}
// Where the pieces of the question are, taken just before solved().
export const places = (box) => (reducedMotion() ? null : [...(box.querySelector('.eqx-row')?.children || [])].map((c) => c.getBoundingClientRect()));

// ---------- a tap skips the rest ----------
// After the first second a tap anywhere finishes a big moment. The tap itself does nothing
// else. Returns a function that takes the listener off.
export const SKIP_AFTER = 1000;
export function skippable(el, fn) {
  const t0 = performance.now();
  const off = () => { el.removeEventListener('click', tap, true); removeEventListener('keydown', key, true); };
  const go = (e) => { e.preventDefault(); e.stopPropagation(); if (performance.now() - t0 < SKIP_AFTER) return; off(); fn(); };
  const tap = (e) => go(e), key = (e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') go(e); };
  el.addEventListener('click', tap, true); addEventListener('keydown', key, true);
  return off;
}

// ---------- a door opens ----------
// end: the results screen of a won chamber (.isle-end, isleRun.js), with .dm-* pieces in it.
export function doorMoment(end, n) {
  if (reducedMotion()) { end.classList.add('unlock', 'swing', 'shown'); end.querySelectorAll('.tch').forEach((t) => t.classList.add('lit')); sfx.win(); return; }
  const f = field(end, { kind: 'cave', n: 22, glows: CAVE_GLOWS, fit: [0.5, 0.5], cls: 'ifx-top' });
  const scene = end.querySelector('.ie-scene'), dr = scene.querySelector('.dr'), lock = dr.querySelector('.dr-lock'), stone = scene.querySelector('.xst');
  const timers = [], spin = [];
  let over = false;
  const later = (ms, fn) => timers.push(setTimeout(() => { if (end.isConnected && !over) fn(); }, ms));
  const open = () => { end.classList.add('unlock', 'burst', 'swing'); };
  const finish = () => { if (over) return; over = true; timers.forEach(clearTimeout); off(); open(); end.classList.add('stamped', 'shown', 'rush'); end.querySelectorAll('.tch').forEach((t) => t.classList.add('lit')); };
  const off = skippable(end, finish);
  end.classList.add('live');
  later(260, () => { end.querySelectorAll('.tch').forEach((t) => { t.classList.add('lit', 'now'); const s = spotIn(t, end); f.burst(s.x, s.y - s.h * 0.2, { n: 9, tints: ['ember', 'gold'], speed: 90, up: 90, g: 60 }); }); sfx.special(); });
  // The key with the x flies in, turning, and turns once more in the lock.
  const key = scene.querySelector('.dm-key');
  spin.push(turn3d(key, { turns: 1, ms: 560, wait: 380 }));
  later(380, () => end.classList.add('keyed'));
  later(1000, () => { end.classList.add('strain'); spin.push(turn3d(key, { turns: 1, ms: 480 })); sfx.door(); const s = spotIn(lock, end); f.burst(s.x, s.y - s.h * 0.4, { n: 8, speed: 110, r: [3, 7], tints: ['gold.star', 'gold'] }); });
  later(1530, () => { // the lock bursts
    const s = spotIn(lock, end);
    for (const side of ['l', 'r']) { const c = lock.cloneNode(true); c.className = `dr-lock dm-half ${side}`; lock.after(c); }
    f.burst(s.x, s.y, { n: 34, speed: 330, g: 520, up: 120, r: [6, 15], life: [0.5, 1.1], tints: ['gold.star', 'gold', 'ember', 'violet'] });
    open();
  });
  for (let i = 0; i < 7; i++) later(1730 + i * 130, () => { const s = spotIn(dr, end); f.burst(s.x, s.y + s.h * 0.16, { n: 5, speed: 120, up: 60, g: -30, r: [4, 9], life: [0.8, 1.5], from: s.w * 0.16, tints: ['gold', 'gold.star', 'violet'] }); }); // light keeps pouring out
  later(1900, () => { if (stone) spin.push(turn3d(stone, { turns: 2, ms: 1700 })); });
  later(2400, () => { end.classList.add('stamped'); sfx.stamp(); });
  later(2480, () => { const s = spotIn(end.querySelector('.dm-stamp'), end); f.burst(s.x, s.y, { n: 14, speed: 210, up: 20, from: s.w * 0.3, tints: ['gold.star', 'gold'] }); });
  later(2640, () => sfx.win());
  later(2850, () => { over = true; off(); end.classList.add('shown'); });
}

// ---------- XYbuddy's lair ----------
const lairBg = () => cssUrl(sceneSrc('cave-lair'));
// Painted-looking tongues of flame along both edges of the fire that crosses the screen.
const flames = () => {
  const edge = (dir, x, amp, k) => { let d = ''; for (let i = 0; i < 6; i++) { const y = i * 200, a = amp * (0.7 + ((i * k) % 3) * 0.2); d += ` C${x + dir * a * 0.3} ${y + 30} ${x + dir * a} ${y + 40} ${x + dir * a * 1.35} ${y + 14} C${x + dir * a * 1.1} ${y + 100} ${x + dir * a * 0.35} ${y + 120} ${x} ${y + 200}`; } return d; };
  const band = (x0, x1, amp, fill, line) => { // the back edge has long tongues, the front edge short ones
    let back = '', pts = [];
    for (let i = 6; i >= 0; i--) pts.push(i * 200);
    for (let i = 0; i < 6; i++) { const y = pts[i], a = amp * (0.75 + ((i * 2) % 3) * 0.22); back += ` C${x0 - a * 0.35} ${y - 40} ${x0 - a} ${y - 60} ${x0 - a * 1.5} ${y - 34} C${x0 - a} ${y - 130} ${x0 - a * 0.3} ${y - 150} ${x0} ${y - 200}`; }
    return `<path d="M${x1} 0${edge(1, x1, amp * 0.42, 2)} L${x0} 1200${back} Z" fill="${fill}"${line ? ' stroke="#14213D" stroke-width="12" stroke-linejoin="round"' : ''}/>`;
  };
  return `<svg viewBox="0 0 2000 1200" preserveAspectRatio="none">${band(520, 1660, 320, '#D9342B', true)}${band(640, 1560, 270, '#F9762B')}${band(800, 1470, 220, '#FFB02E')}${band(990, 1390, 170, '#FFE27A')}</svg>`;
};
// It crosses the whole screen in about 0.9 s: in, then out again. mid() is called while the
// fire hides everything, and the fire only moves on once that is drawn, so a slow device never
// shows the cut.
export function fireSweep(mid) {
  if (reducedMotion()) { mid(); return; }
  const n = make('fsw', `<div class="fsw-fire">${flames()}</div>${mapSrc('xybuddy-fly') ? `<img class="fsw-bird" src="${mapSrc('xybuddy-fly')}" alt="" draggable="false">` : ''}`);
  document.body.appendChild(n);
  sfx.wing();
  let done = false;
  const once = () => {
    if (done) return;
    done = true;
    mid();
    requestAnimationFrame(() => requestAnimationFrame(() => n.classList.add('out')));
    setTimeout(() => { n.classList.add('out'); setTimeout(() => n.remove(), 520); }, 500); // even if no frame comes
  };
  n.firstElementChild.addEventListener('animationend', once);
  setTimeout(once, 700);
}
// The entrance, over everything. then() opens the battle; it is called once, always.
export function lairIntro(bird, then) {
  if (reducedMotion()) { then(); return; }
  const ov = make('lx', `<div class="lx-cam"><div class="lx-bg"></div><div class="lx-heat"></div><div class="lx-heat b"></div></div><div class="lx-dark"></div><div class="lx-warm"></div><div class="lx-rays"></div>${birdHTML('lx-bird')}<div class="lx-name"><small>The great fire bird</small><strong>${bird.name}</strong></div>`);
  setCss(ov, { '--scene': lairBg() });
  document.body.appendChild(ov);
  const f = field(ov, { kind: 'fire', n: 34, cls: 'ifx-top', glows: [[0.23, 0.31, 0.1, 'ember'], [0.77, 0.31, 0.1, 'ember'], [0.5, 0.42, 0.17, 'ember']], fit: [0.5, 0.42] });
  const timers = [];
  let over = false, spin = CALM_TURN;
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));
  const leave = () => {
    if (over) return;
    over = true; timers.forEach(clearTimeout); off();
    fireSweep(() => { spin.end(); f.stop(); ov.remove(); then(); });
  };
  const off = skippable(ov, leave), nest = () => ({ x: ov.clientWidth / 2, y: ov.clientHeight * 0.46 });
  sfx.lair();
  spin = turn3d(ov.querySelector('.lx-bird'), { ms: 1050, wait: 1550 });
  later(620, () => f.burst(nest().x, nest().y + 40, { n: 16, speed: 130, up: 150, g: -40, tints: ['ember', 'gold'], life: [0.6, 1.2] }));
  later(1050, () => { const c = nest(); ov.classList.add('up'); f.burst(c.x, c.y, { n: 52, speed: 470, up: 140, g: 160, r: [7, 18], life: [0.6, 1.4], tints: ['ember', 'gold', 'ember', 'gold.star'] }); });
  later(3150, leave);
}
// The battle in the nest: rising embers and firelight behind it, fire on XYbuddy's moves.
// Nothing here is waited for, so every beat of battle.js keeps its length.
export function lairFx(arena) {
  if (reducedMotion() || !arena) return { hit() {}, strike() {} };
  const warm = make('lf-warm'), flash = make('lf-flash');
  arena.prepend(warm, flash);
  const f = field(arena, { kind: 'fire', n: 22, cls: 'ifx-back', glows: [[0.23, 0.31, 0.09, 'ember'], [0.77, 0.31, 0.09, 'ember'], [0.5, 0.42, 0.13, 'ember']], fit: [0.5, 0.62] });
  const over = field(arena, { kind: 'none', cls: 'ifx-top' });
  return {
    // One of ours lands on it: a puff of embers comes off its feathers.
    hit(mon) { const s = spotIn(mon, arena); over.burst(s.x, s.y, { n: 14, speed: 200, up: 70, g: 120, r: [5, 11], tints: ['ember', 'gold'] }); },
    // It strikes: three streaks of fire cross over with its flame, and the nest flares up.
    strike(from, to) {
      const a = spotIn(from, arena), b = spotIn(to, arena);
      [-0.3, 0.12, 0.42].forEach((bow, i) => over.comet(a.x, a.y, b.x + (i - 1) * b.w * 0.2, b.y, { ms: 250 + i * 40, wait: 60 + i * 45, r: 15 - i * 2, bow, then: () => over.burst(b.x, b.y, { n: 9, speed: 170, up: 110, g: -40, tints: ['ember', 'gold'], life: [0.35, 0.8] }) }));
      flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
    },
    end() { f.stop(); over.stop(); },
  };
}

// ---------- the way there ----------
// The island's screen plays this on the way in from the map: Bridgeon carries you over an
// evening sea and the island comes up out of the mist. The whole trip the first time since
// the app was opened, and only the mist after that. A tap skips it right away.
let sailed = false, indoors = false;
export const goInside = () => { indoors = true; }; // a round, the lair: coming back from there is not a trip
const wave = (top, fill, line, amp, len) => { let d = `M0 ${top}`; for (let x = 0; x < 2400; x += len) d += ` q${len / 4} ${-amp} ${len / 2} 0 t${len / 2} 0`; return `<svg viewBox="0 0 2400 300" preserveAspectRatio="none"><path d="${d} V300 H0 Z" fill="${fill}"${line ? ` stroke="${line}" stroke-width="7"` : ''}/></svg>`; };
const MIST = () => `<div class="vy-mist">${['cloud-1', 'cloud-bank', 'cloud-1', 'cloud-bank', 'cloud-1'].map((c, i) => (mapSrc(c) ? `<img class="vm${i}" src="${mapSrc(c)}" alt="" draggable="false">` : '')).join('')}</div>`;
export function voyage() {
  const inside = indoors;
  indoors = false;
  if (inside || reducedMotion()) return Promise.resolve(false);
  const full = !sailed;
  sailed = true;
  return new Promise((done) => {
    const ov = make(`vy${full ? '' : ' short'}`, full ? `<div class="vy-cam"><div class="vy-sky"><i class="vy-sun"></i></div>${mapSrc('isle') ? `<img class="vy-isle" src="${mapSrc('isle')}" alt="" draggable="false">` : ''}<div class="vy-haze"></div>
      <div class="vy-w vw1">${wave(40, '#7C6FD6', '', 14, 300)}</div><div class="vy-w vw2">${wave(44, '#4F8FE0', '#BFE3FF', 20, 400)}</div>
      <div class="vy-ride"><img src="${fxSrc('bridgeon-ride')}" alt="" draggable="false"></div>
      <div class="vy-w vw3">${wave(46, '#2E6FD0', '#DDF3FF', 26, 600)}</div></div>
      <div class="vy-lines">${Array.from({ length: 9 }, (_, i) => `<i style="top:${8 + ((i * 37) % 84)}%;--d:${(i * 0.17) % 0.7}s;--w:${24 + ((i * 29) % 40)}vw"></i>`).join('')}</div>${MIST()}` : MIST());
    document.body.appendChild(ov);
    const timers = [];
    let over = false, f = NOTHING;
    const clear = () => { if (over) return; over = true; timers.forEach(clearTimeout); removeEventListener('pointerdown', skip, true); removeEventListener('keydown', skip, true); ov.classList.add('clear'); done(true); setTimeout(() => { f.stop(); ov.remove(); }, 900); };
    const skip = (e) => { e.preventDefault?.(); e.stopPropagation?.(); clear(); };
    if (!full) { timers.push(setTimeout(clear, 60)); return; }
    f = field(ov, { kind: 'none', cls: 'ifx-top' });
    const ride = ov.querySelector('.vy-ride');
    // Spray from its chest, and foam it leaves behind.
    for (let i = 0; i < 15; i++) timers.push(setTimeout(() => {
      const s = spotIn(ride, ov), y = s.y + s.h * 0.3;
      f.burst(s.x + s.w * 0.44, y, { n: 6, speed: s.w * 0.34, up: s.w * 0.44, g: s.w * 1.5, r: [4, 11], life: [0.4, 0.8], tints: ['foam.drop'], drag: 0.4 });
      f.burst(s.x - s.w * 0.4, y, { n: 3, speed: s.w * 0.2, up: s.w * 0.12, g: s.w * 0.7, r: [4, 9], life: [0.4, 0.7], tints: ['foam.drop'] });
    }, 120 + i * 135));
    sfx.voyage();
    addEventListener('pointerdown', skip, true); addEventListener('keydown', skip, true);
    timers.push(setTimeout(clear, 2350));
  });
}
