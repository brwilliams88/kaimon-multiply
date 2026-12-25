// The 2.0 welcome: a short deck for trainers who played before 2.0, shown once per trainer
// on this device, before Home. Teacher K hosts. One idea per card, and three of them have
// something to do. Skip (or Escape) ends it at any time; the last card starts playing.
// Who gets it and the names it uses: core/welcome2.js. Grown-ups, Help can replay it.
// Trainers who already played 2.0 get one card instead: what 2.1 added (openFresh).
import { drawnArt, drawnName, sketchSrc } from './holo.js';
import { allProfiles, setLand } from '../core/store.js';
import { VERSION } from '../data/changelog.js';
import { byId } from '../data/creatures.js';
import { cardFor } from '../core/facts.js';
import { currentLand } from '../core/lands.js';
import { limitReached } from '../core/playtime.js';
import { NAMES, planFresh, planWelcome } from '../core/welcome2.js';
import { trainerImg } from './avatars.js';
import { LOGO, LOGO_MATH, ICON_MATH, cssUrl, fxSrc, mapSrc, sceneSrc, trainerSrc, iconImg } from '../core/assets.js';
import { creatureArt } from '../core/art.js';
import { setSound, sfx, unlock } from '../core/sound.js';
import { signHTML, eqHTML } from './equation.js';
import { LAYOUTS, bindMap, mapHTML, tabsHTML } from './map.js';
import { iconCardDue, iconCardShown, showIconNotice } from './iconNotice.js';
import { isInstalled } from './install.js';
import { reasonsHTML } from './savePanel.js';
import { toSavePanel } from './saveNudge.js';
import { askDue, chipDue, noteAsked } from '../core/familySave.js';
import { SAVE_BTN, SAVE_LINE, SAVE_NAME } from '../core/names.js';
import { esc, reducedMotion, say } from './dom.js';

// ---------- who still has it coming ----------
const KEY = 'kaimon.welcome2'; // { due: [trainer ids] }, this device only
// Read while the page loads, before update.js records the new version.
const FRESH_KEY = 'kaimon.fresh21'; // { due: [trainer ids] }, the same for the 2.1 card
let plan = null, fresh = null;
try {
  const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
  plan = planWelcome({ version: VERSION, prev: localStorage.getItem('kaimon.ver'), saved, profiles: allProfiles() });
  if (plan && !saved) localStorage.setItem(KEY, JSON.stringify(plan));
  const had = JSON.parse(localStorage.getItem(FRESH_KEY) || 'null');
  fresh = planFresh({ version: VERSION, prev: localStorage.getItem('kaimon.ver'), saved: had, profiles: allProfiles(), welcome: plan });
  if (fresh && !had) localStorage.setItem(FRESH_KEY, JSON.stringify(fresh));
} catch { /* no storage: no welcome */ }
export const welcomeDue = (p) => !!p && !!plan?.due.includes(p.id);
export const freshDue = (p) => !!p && !!fresh?.due.includes(p.id);
function freshSeen(p) {
  if (!freshDue(p)) return;
  fresh = { due: fresh.due.filter((id) => id !== p.id) };
  try { localStorage.setItem(FRESH_KEY, JSON.stringify(fresh)); } catch { /* private mode */ }
}
function seen(p) {
  if (!welcomeDue(p)) return;
  plan = { due: plan.due.filter((id) => id !== p.id) };
  try { localStorage.setItem(KEY, JSON.stringify(plan)); } catch { /* private mode */ }
}

// ---------- the cards ----------
// Each card: pose, the words ([heading, line]), the picture, the main button, and bind(ctx),
// which wires the picture. ctx.done(pose, words) is the moment the card's little job is
// finished: new words, and the main button turns into Next. bind returns what the main
// button does until then, if it can do the job too.
const nameCard = () => ({
  pose: 'talking', words: ['Big news!', `${NAMES.was} has a new name. Tap the sign to flip it!`], btn: 'Flip it!',
  pic: `<button class="w2-sign" aria-label="Flip the sign to see the new name"><img class="w2-burst" src="${fxSrc('badge-burst')}" alt=""><span class="w2-flip"><span class="w2-face"><img src="${LOGO}" alt="${NAMES.was}" draggable="false"></span><span class="w2-face w2-new"><img src="${LOGO_MATH}" alt="${NAMES.now}" draggable="false"></span></span></button>`,
  bind({ pic, done }) {
    const sign = pic.querySelector('.w2-sign');
    const flip = () => {
      if (sign.classList.contains('on')) return;
      sign.classList.add('on'); sign.setAttribute('aria-label', NAMES.now);
      sfx.evolve?.();
      done('cheer', [`Now it’s ${NAMES.now}!`, 'Same Kaimon, and all your progress is still here. Now there’s more math to play.']);
    };
    sign.addEventListener('click', flip);
    return flip;
  },
});

const landsCard = (p) => ({
  pose: 'point', words: ['Your world got bigger', 'This is Multara, the land of multiplying. What’s across the sea?'], btn: 'Set sail',
  pic: '<div class="wm w2-map"></div>',
  bind({ pic, done }) {
    // The trainer's own map from Home, as a picture: the spots don't open here.
    const box = pic.querySelector('.w2-map'), wide = matchMedia('(min-width: 600px)');
    let map = null, at = 'mul';
    const still = () => box.querySelectorAll('.wm-land, .wm-bridge').forEach((n) => { n.inert = true; });
    const draw = () => {
      map?.destroy();
      const L = wide.matches ? LAYOUTS.wide : LAYOUTS.phone, q = { ...p, land: at };
      box.innerHTML = tabsHTML(q).replace(/<small>.*?<\/small>/g, '') + `<div class="w2-crop">${mapHTML(q, L)}</div>`;
      map = bindMap(box, L, { land: at, onSwipe: to });
      still();
      box.dataset.at = at;
    };
    const to = (id) => {
      if (id === at) return;
      at = box.dataset.at = id;
      map.slideTo(id); still();
      box.querySelectorAll('[data-land]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.land === id));
      sfx.throw?.();
      if (id === 'div') done('cheer', ['Welcome to Dividia!', 'It’s the land of dividing: ten new islands, ten new gyms and ten new badges.']);
    };
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-land]');
      if (b) to(b.dataset.land); else if (e.target.closest('.w2-crop')) to(at === 'mul' ? 'div' : 'mul');
    });
    wide.addEventListener('change', draw);
    draw();
    return { act: () => to('div'), stop: () => { map?.destroy(); wide.removeEventListener('change', draw); } };
  },
});

const numberCard = () => ({
  pose: 'think', words: ['The Missing Number Bridge', 'Some numbers hide on the bridge. Which one is hiding here?'], btn: 'Next', quiet: true,
  pic: `<div class="w2-eqs" style="--scene:${cssUrl(sceneSrc('bridge')).replace(/"/g, "'")}">
      <p class="w2-eq" data-eq="mul">${eqHTML(cardFor('3x4', 'b'))}</p>
      <p class="w2-eq w2-eq2" data-eq="div" hidden>${eqHTML(cardFor('12/3'), { done: true })}</p>
      <div class="w2-keys" role="group" aria-label="Pick the hidden number">${[3, 4, 6].map((n) => `<button class="key" data-n="${n}">${n}</button>`).join('')}</div></div>`,
  bind({ pic, done, words }) {
    pic.addEventListener('click', (e) => {
      const b = e.target.closest('[data-n]');
      if (!b || b.disabled) return;
      if (b.dataset.n !== '4') {
        sfx.wrong?.(); b.disabled = true;
        words('think', ['Not that one', 'Count by 3s to 12: 3, 6, 9, 12. How many did you count?']);
        return;
      }
      pic.querySelector('[data-eq="mul"]').innerHTML = eqHTML(cardFor('3x4', 'b'), { done: true });
      pic.querySelector('[data-eq="div"]').hidden = false;
      pic.querySelector('.w2-keys').remove();
      sfx.correct();
      done('won', ['You just divided!', 'Dividing is multiplying backwards. You already know how it works.']);
    });
  },
});

const mini = (id) => { const s = byId(id); return `<figure>${creatureArt(s)}<figcaption>${esc(s.name)}</figcaption></figure>`; };
const kidPic = (id) => { const s = byId(id); return `<figure>${drawnArt(s)}<img class="w2-sketch" src="${sketchSrc(s.sketch)}" alt="" draggable="false"><figcaption>${esc(drawnName(s))}</figcaption></figure>`; };
const kaimonCard = () => ({
  pose: 'talking', words: ['50 new Kaimon', 'This is Splitten. Something funny happens when you surprise it.'], btn: 'Surprise it!',
  pic: `<div class="w2-new40"><button class="w2-split" aria-label="Surprise Splitten"><span>${creatureArt(byId('splitten'))}</span><span>${creatureArt(byId('splitten'))}</span></button>
    <div class="w2-minis"><div class="w2-kids">${kidPic('slipocroc')}${kidPic('octobuddy')}<p>Drawn by kids</p></div><div>${mini('halfin')}${mini('equalope')}</div></div></div>`,
  bind({ pic, done }) {
    const b = pic.querySelector('.w2-split');
    const split = () => {
      if (b.classList.contains('on')) return;
      b.classList.add('on'); b.setAttribute('aria-label', 'Splitten is now two Splittens');
      sfx.newCatch();
      done('cheer', ['It splits in two!', 'Kaidex cards tilt and flip now. Some have a kid’s drawing on the back!']);
    };
    b.addEventListener('click', split);
    return split;
  },
});

// What 2.1 added: a card in the welcome, or the only card for a trainer who already knows 2.0.
const NOTE = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M12 24.5 V8.5 L25 5.5 V21.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="8.6" cy="24.6" rx="4.4" ry="3.5" fill="currentColor"/><ellipse cx="21.6" cy="21.6" rx="4.4" ry="3.5" fill="currentColor"/></svg>';
const newsCard = (p, alone = false) => ({
  pose: 'cheer', btn: alone ? 'Let’s play!' : 'Next',
  words: alone ? ['New in Kaimon Math!', 'Look what we just added. Turn your sound on!'] : ['And there’s more!', 'Music everywhere, and you can play with a friend.'],
  pic: `<ul class="w2-news">
      <li><span class="w2-news-pic"><img src="${sceneSrc('d7', true)}" alt="" draggable="false"><i>${NOTE}</i></span><span><b>Music everywhere</b><small>Every place has its own sound when you practice. Dividia’s gyms have a new battle song.</small></span></li>
      <li><span class="w2-news-pic two">${trainerImg(p.look || null, 'face')}${trainerImg({ char: 'p05', color: 'gold' }, 'face')}</span><span><b>${alone ? 'A new look for two' : 'Play with a friend'}</b><small>${alone ? 'In Times Two and Share Two, the number pad shows whose turn it is.' : 'Times Two and Share Two are for two players, on one device or two.'}</small></span></li>
      <li><span class="w2-news-pic icon">${iconImg('two-phones', 64)}</span><span><b>Help your friend</b><small>On two devices, a star key means you can help on their turn.</small></span></li>
    </ul>`,
  bind: () => null,
});

const iconCard = (p, go, close) => ({
  pose: 'point', words: ['A new app icon, too', 'Your old one still works. Want the new one? Show this to a grown-up.'], btn: 'Next',
  pic: `<div class="w2-icon"><img src="${ICON_MATH}" alt="The new icon" draggable="false"><button class="btn-chunky" data-icon>For grown-ups: the new icon</button></div>`,
  bind({ pic, replay }) {
    iconCardShown();
    pic.querySelector('[data-icon]').addEventListener('click', () => { sfx.tap(); showIconNotice({ go, unlocked: replay, onLeave: () => close() }); });
  },
});

// Only for a trainer with real progress that is not saved yet.
const saveCard = (p, go, close) => ({
  pose: 'talking', words: ['Back up your progress', 'You have earned a lot! Show a grown-up this card.'], btn: 'Next', quiet: true,
  pic: `<div class="w2-save"><p class="in2-tag">For grown-ups</p><div class="w2-save-head">${iconImg('save-cloud', 56)}<p class="w2-save-line"><b>${SAVE_NAME}</b>: ${SAVE_LINE.toLowerCase()}. Right now it’s saved on this device only.</p></div>${reasonsHTML()}<button class="btn-chunky btn-primary" data-save>${SAVE_BTN}</button></div>`,
  bind({ pic, replay }) {
    if (!replay) noteAsked(p);
    pic.querySelector('[data-save]').addEventListener('click', () => { sfx.tap(); close(); toSavePanel(go); });
  },
});

// A door: the land itself, as painted on the map, with its medal on the frame.
const door = (land, sym, scene, name, does, line) => {
  const place = mapSrc(`${land}-phone`), sea = mapSrc('sea'), medal = mapSrc(`crest-${land}`);
  const pic = place ? `<span class="w2-place"${sea ? ` style="--sea:${cssUrl(sea).replace(/"/g, "'")}"` : ''}><img src="${place}" alt="" draggable="false"></span>` : `<span class="w2-place"><img class="flat" src="${sceneSrc(scene, true)}" alt="" draggable="false"></span>`;
  return `<button class="w2-door w2-door-${land}" data-go="${land}">${pic}<span class="w2-medal">${medal ? `<img src="${medal}" alt="" draggable="false">` : ''}<b>${signHTML(sym)}</b></span><strong>${name}</strong><small>${does}</small><span class="btn-chunky btn-primary">${line}</span></button>`;
};
const doors = (first) => door('mul', '×', '1', 'Multara', 'The land of multiplying', first) + door('div', '÷', 'ferry', 'Dividia', 'The land of dividing', 'Set sail');
const goCard = (p, go, close) => ({
  pose: 'won', words: ['Where to first?', 'You can switch lands on the map any time.'], btn: null,
  pic: `<div class="w2-doors">${doors('Play now')}</div>`,
  bind({ pic }) {
    pic.addEventListener('click', (e) => {
      const land = e.target.closest('[data-go]')?.dataset.go;
      if (!land) return;
      sfx.tap(); close();
      if (land !== currentLand(p)) setLand(p, land);
      // The first trip to Dividia starts on Home, with the ferry ride (story.js).
      if (limitReached(p) || (land === 'div' && !p.tips?.['div-story'])) go('home'); else go('play', { table: null });
    });
  },
});

// ---------- the deck ----------
let open = false;

// A brand new trainer picks a land too, after the first game (firstGame.js): the same two
// doors on one card. Anything but Dividia stays in Multara. onPick(land) runs once.
export function openLandPick(onPick) {
  if (open) return;
  open = true;
  const el = document.createElement('div');
  el.className = 'w2 w2-pick'; el.tabIndex = -1;
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Where to first?');
  el.innerHTML = `<div class="w2-in"><span></span>
    <div class="w2-pic"><div class="w2-doors">${doors('Start here')}</div></div>
    <div class="w2-k"><img class="w2-teacher" src="${trainerSrc('teacher-k', 'point')}" alt="Teacher K" draggable="false"><div class="w2-say"><h2>Where to first?</h2><p>New to dividing? Start in Multara. You can switch lands on the map any time.</p></div></div></div>`;
  const app = document.getElementById('app');
  const pick = (land) => {
    if (!open) return;
    open = false;
    document.removeEventListener('keydown', key, true);
    document.documentElement.classList.remove('w2-open');
    if (app) app.inert = false;
    el.remove();
    onPick(land);
  };
  const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); pick('mul'); } };
  document.body.appendChild(el);
  document.documentElement.classList.add('w2-open');
  if (app) app.inert = true;
  document.addEventListener('keydown', key, true);
  el.addEventListener('click', (e) => { const land = e.target.closest('[data-go]')?.dataset.go; if (land) { unlock(); sfx.tap(); pick(land); } });
  el.querySelector('[data-go="mul"]').focus({ preventScroll: true });
  say('Where to first? Multara, the land of multiplying, or Dividia, the land of dividing.');
}

export const welcomeOpen = () => open;
export const newsWaiting = () => !!(plan?.due.length || fresh?.due.length); // someone here still has a welcome or the 2.1 card coming

// replay: from Grown-ups. It ends back there, and nothing is marked as seen.
export const openFresh = (p, go, { onSkip } = {}) => openWelcome2(p, go, { onSkip, only: true });
export function openWelcome2(p, go, { replay = false, onSkip, only = false } = {}) {
  if (open || !p) return;
  open = true;
  const back = document.activeElement, app = () => document.getElementById('app');
  const el = document.createElement('div');
  el.className = `w2${only ? ' w2-only' : ''}`; el.tabIndex = -1;
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', only ? `New in ${NAMES.now}` : `Welcome to ${NAMES.now}`);
  el.innerHTML = `<div class="w2-in">
    <div class="w2-top"><button class="icon-btn" data-prev aria-label="Back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 L8 12 L15 19" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button><span class="w2-dots" role="img"></span><button class="pill" data-skip>Skip</button></div>
    <div class="w2-pic"></div>
    <div class="w2-k"><img class="w2-teacher" src="${trainerSrc('teacher-k', 'talking')}" alt="Teacher K" draggable="false"><div class="w2-say"><h2></h2><p></p></div></div>
    <div class="w2-foot"><button class="btn-chunky btn-xl" data-main></button></div></div>`;
  if (only) el.querySelector('.w2-top').innerHTML = `<img class="w2-logo" src="${LOGO_MATH}" alt="${NAMES.now}" draggable="false"><span hidden><button data-prev></button><span class="w2-dots"></span></span>`;
  document.body.appendChild(el);
  document.documentElement.classList.add('w2-open');
  if (app()) app().inert = true;
  setSound(p.settings.sound);
  for (const pose of ['cheer', 'point', 'think', 'won']) new Image().src = trainerSrc('teacher-k', pose); // so a new pose never blinks

  const $ = (s) => el.querySelector(s), main = $('[data-main]');
  let i = 0, act = null, stop = null, ended = false;
  const close = () => {
    if (ended) return;
    ended = true; open = false; stop?.();
    if (only) freshSeen(p); else if (!replay) seen(p);
    document.removeEventListener('keydown', key, true);
    document.documentElement.classList.remove('w2-open');
    if (app()) app().inert = false;
    el.classList.add('out');
    setTimeout(() => el.remove(), reducedMotion() ? 0 : 220);
    if (replay && back?.isConnected) back.focus({ preventScroll: true });
  };
  const skip = () => { sfx.tap(); close(); if (!replay) onSkip?.(); };
  const cards = only ? [newsCard(p, true)] : [nameCard(), landsCard(p), numberCard(), kaimonCard(), newsCard(p), ...((replay ? chipDue(p) : askDue(p)) ? [saveCard(p, go, close)] : []), ...((replay ? isInstalled() : iconCardDue()) ? [iconCard(p, go, close)] : []), goCard(p, go, close)];

  const words = (pose, [head, line]) => {
    $('.w2-teacher').src = trainerSrc('teacher-k', pose);
    $('.w2-say h2').textContent = head; $('.w2-say p').textContent = line;
    say(`${head} ${line}`);
  };
  const button = (label, quiet) => { main.textContent = label; main.classList.toggle('btn-primary', !quiet); };
  const show = (n, dir = 1, first = false) => {
    stop?.(); stop = act = null;
    i = n;
    const c = cards[i], old = $('.w2-pic'), pic = old.cloneNode(false); // a fresh box, so old taps never stack up
    pic.className = `w2-pic ${dir > 0 ? 'from-r' : 'from-l'}`;
    pic.innerHTML = c.pic;
    old.replaceWith(pic);
    $('[data-prev]').style.visibility = i ? '' : 'hidden';
    const dots = $('.w2-dots');
    dots.innerHTML = cards.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('');
    dots.setAttribute('aria-label', `Card ${i + 1} of ${cards.length}`);
    words(c.pose, c.words);
    main.hidden = !c.btn;
    if (c.btn) button(c.btn, c.quiet);
    const mine = () => i === n && !ended;
    const b = c.bind({ pic, replay, words: (...a) => mine() && words(...a),
      done: (pose, w) => { if (!mine()) return; act = null; words(pose, w); button('Next'); if (!el.contains(document.activeElement) || document.activeElement === document.body) main.focus({ preventScroll: true }); } });
    act = typeof b === 'function' ? b : b?.act || null; stop = b?.stop || null;
    // The first card starts with nothing ringed; Enter still presses the main button (see key).
    (first ? el : main.hidden ? pic.querySelector('button') : main).focus({ preventScroll: true });
  };
  const next = () => { if (i < cards.length - 1) show(i + 1); else if (only) skip(); };
  const prev = () => { if (i) show(i - 1, -1); };

  el.addEventListener('pointerdown', () => unlock(), { once: true });
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-skip]')) skip();
    else if (e.target.closest('[data-prev]')) { sfx.tap(); prev(); }
    else if (e.target.closest('[data-main]')) { if (act) act(); else { if (!only) sfx.tap(); next(); } }
  });
  // A sideways swipe turns the card, except on the map, which slides by itself.
  let from = null;
  el.addEventListener('pointerdown', (e) => { from = e.isPrimary && !e.target.closest('.w2-map') ? { x: e.clientX, y: e.clientY } : null; });
  el.addEventListener('pointerup', (e) => {
    if (!from) return;
    const dx = e.clientX - from.x, dy = e.clientY - from.y;
    from = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { if (dx < 0) { if (!only) next(); } else prev(); }
  });
  const key = (e) => {
    if (document.querySelector('.sheet-wrap:not(.closing)')) return; // the icon help is on top and listens for itself
    e.stopPropagation(); // nothing behind the welcome hears a key
    if (e.key === 'Escape') { e.preventDefault(); skip(); }
    else if (e.key === 'Enter' && document.activeElement === el) { e.preventDefault(); unlock(); main.click(); }
    else if (e.key === 'ArrowRight') { if (!only) next(); }
    else if (e.key === 'ArrowLeft') prev();
    else if (e.key === 'Tab') {
      const all = [...el.querySelectorAll('button:not([disabled])')].filter((b) => b.getClientRects().length && !b.closest('[inert]') && getComputedStyle(b).visibility !== 'hidden');
      const at = all.indexOf(document.activeElement), to = e.shiftKey ? at - 1 : at + 1;
      if (at < 0 || to < 0 || to >= all.length) { e.preventDefault(); all.at(e.shiftKey ? -1 : 0)?.focus(); }
    }
  };
  document.addEventListener('keydown', key, true);
  show(0, 1, true);
}
