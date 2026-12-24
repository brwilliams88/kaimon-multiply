// The story of Dividia: the first ferry ride (four picture cards, a Skip button), Teacher
// K's hello with Splitten, one short lesson before the first division round, and the bird
// from the drawings. Then, after both of Papa's gyms, the torn map (the Isle of X). Each is told once per trainer (a 'tip', so it follows the family).
// When each one is due: core/legends.js storyNext and needsDivLesson.
import { byId } from '../data/creatures.js';
import { creatureArt } from '../core/art.js';
import { hasArt, itemImg, sceneSrc, svgUri, trainerBody, fxSrc, cssUrl } from '../core/assets.js';
import { active, save } from '../core/store.js';
import { currentLand } from '../core/lands.js';
import { storyNext } from '../core/legends.js';
import { caught, seen, tipDone } from '../core/actions.js';
import { dexState } from '../core/game.js';
import { arrivalLevel } from '../core/levels.js';
import { sfx } from '../core/sound.js';
import { withSigns } from './equation.js';
import { sketchKey, sketchSrc } from './holo.js';
import { esc, reducedMotion, say } from './dom.js';

const CARDS = [
  'Long ago, Dividia was one big island.',
  'Dividix shared it into ten fair pieces, so every Kaimon had a home.',
  'Bridges joined the pieces back together. Friends could visit.',
  'Kids here have always drawn a great fire bird. Nobody has ever caught it.',
];

// ---------- pictures: assets/story/1 to 4, or a simple drawing ----------
const INK = '#14213D';
const isle = (x, y, r, c = '#9ADB9C') => `<g transform="translate(${x} ${y})"><ellipse cy="${r * 0.3}" rx="${r}" ry="${r * 0.5}" fill="#C99A5B"/><ellipse rx="${r}" ry="${r * 0.5}" fill="#FBE7B2"/><ellipse rx="${r * 0.82}" ry="${r * 0.38}" fill="${c}" stroke="none"/></g>`;
const TEN = [[90, 100], [190, 75], [290, 95], [385, 75], [478, 110], [455, 205], [355, 225], [260, 200], [165, 230], [75, 205]];
const TINT = ['#A5B1EC', '#8FD0F5', '#8FD694', '#D8B591', '#F2A07B', '#F9DC73', '#CDEBFA', '#BAC5D5', '#BFEBDD', '#A994DC'];
const ROAD = TEN.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join('');
const paper = (body) => svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 320"><rect width="560" height="320" fill="#8FD8F7"/><path d="M0 40h560M0 150h560M0 280h560" stroke="#fff" stroke-opacity=".4" stroke-width="5" stroke-dasharray="26 40" stroke-linecap="round"/><g stroke="${INK}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`);
const BIRD = '<path d="M100 84C70 40 34 26 10 34c22 8 30 18 34 30-14-4-24-2-34 6 20 2 32 12 42 26 10 14 26 24 42 26l-16 38 22-16 22 16-16-38c16-2 32-12 42-26 10-14 22-24 42-26-10-8-20-10-34-6 4-12 12-22 34-30-24-8-60 6-90 50z"/><path d="M91 72l3-14 6 9 6-9 3 14M96 103l4 6 4-6"/><circle cx="93" cy="93" r="2.5"/><circle cx="107" cy="93" r="2.5"/>';
const DRAWN = {
  1: () => paper(isle(280, 150, 220)),
  2: () => paper(TEN.map(([x, y], i) => isle(x, y, 42, TINT[i])).join('')),
  3: () => paper(`<path d="${ROAD}" fill="none" stroke-width="17"/><path d="${ROAD}" fill="none" stroke="#E3AE6C" stroke-width="9"/>${TEN.map(([x, y], i) => isle(x, y, 42, TINT[i])).join('')}`),
  4: () => svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 320"><rect width="560" height="320" fill="#F0D3A7"/><path d="M0 80h560M0 160h560M0 240h560" stroke="#D9B27C" stroke-width="4"/><g transform="translate(172 34) rotate(-4 108 126)"><rect width="216" height="252" fill="#FFFDF3" stroke="${INK}" stroke-width="4"/><g fill="none" stroke="#59616F" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round" transform="translate(8 38)">${BIRD}</g><circle cx="108" cy="14" r="9" fill="#FF6B4A" stroke="${INK}" stroke-width="4"/></g></svg>`),
};
const cardSrc = (n) => (hasArt('story', n) ? `assets/story/${n}.webp` : DRAWN[n]());

// ---------- one full-screen card at a time ----------
let open = null;
export const storyOpen = () => !!open;
export function stage(label) {
  const back = document.activeElement;
  const el = document.createElement('div');
  el.className = 'story';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', label);
  document.body.appendChild(el);
  document.documentElement.classList.add('story-open');
  const app = document.getElementById('app');
  if (app) app.inert = true;
  open = el;
  return { el, close() {
    if (open !== el) return;
    open = null;
    document.documentElement.classList.remove('story-open');
    const now = document.getElementById('app');
    if (now) now.inert = false;
    el.classList.add('out');
    setTimeout(() => el.remove(), reducedMotion() ? 0 : 240);
    if (back?.isConnected) back.focus({ preventScroll: true });
  } };
}
// Show html and wait for one of its [data-act] buttons. Escape counts as escKey.
export function ask(el, html, escKey) {
  el.innerHTML = html;
  el.querySelector('.btn-primary')?.focus({ preventScroll: true });
  return new Promise((done) => {
    const end = (v) => { document.removeEventListener('keydown', key, true); el.removeEventListener('click', click); done(v); };
    const click = (e) => { const b = e.target.closest('[data-act]'); if (b) { sfx.tap(); end(b.dataset.act); } };
    const key = (e) => {
      e.stopPropagation(); // nothing behind the story hears a key
      if (e.key === 'Escape') { e.preventDefault(); end(escKey); }
    };
    el.addEventListener('click', click);
    document.addEventListener('keydown', key, true);
  });
}
export const teacher = (pose, html, who = 'teacher-k') => `<div class="story-k"><span class="story-teacher">${trainerBody(who, pose)}</span><div class="story-say">${html}</div></div>`;
const done = (label) => `<div class="story-foot end"><button class="btn-chunky btn-primary" data-act="go">${label}</button></div>`;

// The first ferry ride, then Teacher K's hello.
async function ferry(p) {
  const s = stage('The story of Dividia');
  for (let i = 0; i < CARDS.length; i++) {
    say(CARDS[i]);
    const act = await ask(s.el, `<div class="story-card">
      <button class="pill story-skip" data-act="skip">Skip</button>
      <div class="story-pic"><img src="${cardSrc(i + 1)}" alt="" draggable="false"></div>
      <p class="story-text">${CARDS[i]}</p>
      <div class="story-foot"><span class="story-dots" aria-hidden="true">${CARDS.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</span><button class="btn-chunky btn-primary" data-act="next">Next</button></div></div>`, 'skip');
    if (act === 'skip') break;
  }
  const sp = byId('splitten');
  if (dexState(p, 'splitten') !== 'caught') caught(p, 'splitten', sp, { lv: Math.max(5, arrivalLevel(p, sp)) });
  tipDone(p, 'div-story');
  sfx.newCatch();
  const line = `Welcome to Dividia, ${p.name}! This is Splitten. It wants to come with you.`;
  const lesson = 'Dividing is sharing. And you already know these facts. They are your times facts, backwards.';
  say(`${line} ${lesson}`);
  await ask(s.el, `<div class="story-card">
    <div class="story-gift" style="--scene:${cssUrl(sceneSrc('ferry')).replace(/"/g, "'")}"><img class="story-burst" src="${fxSrc('badge-burst')}" alt="" aria-hidden="true">${creatureArt(sp)}</div>
    ${teacher('talking', `<p>${esc(line)}</p><p>${lesson}</p>`)}${done('Let’s go!')}</div>`, 'go');
  s.close();
}

// Before the first division round: the same fact, both ways. One tap.
export async function divLesson(p) {
  const s = stage('Teacher K');
  say('Stuck on 12 divided by 3? Think: 3 times what is 12? 3 times 4 is 12, so 12 divided by 3 is 4.');
  await ask(s.el, `<div class="story-card">
    ${teacher('point', `<p>${withSigns('Stuck on 12 ÷ 3?')}</p><p>Think: 3 times what is 12?</p>`)}
    <div class="story-facts"><span>3 × <b>4</b> = 12</span><span>${withSigns('12 ÷ 3 = <b>4</b>')}</span></div>${done('Got it!')}</div>`, 'go');
  tipDone(p, 'div-hello');
  s.close();
}

// The bird from the drawings: the same real drawing that is pinned up on card 4 and printed on its card fades into the real one, crossing the sky.
async function bird(p) {
  const s = stage('Something is flying over Dividia');
  if (!p.dex.xybuddy?.seen) seen(p, 'xybuddy');
  tipDone(p, 'div-bird');
  save();
  sfx.mythic();
  const line = 'Wait. Was that... the bird from the drawings? It is real!';
  say(line);
  await ask(s.el, `<div class="story-card">
    <div class="story-sky"><img class="story-sketch" src="${sketchSrc(sketchKey(byId('xybuddy')))}" alt=""><div class="story-flyer">${creatureArt(byId('xybuddy'))}</div></div>
    ${teacher('think', `<p>${line}</p>`)}${done('Wow!')}</div>`, 'go');
  s.close();
}

// Boss Papa is beaten in both lands: he drops a torn map. Where it leads: js/core/isle.js.
// 'kaimon:isle' tells the map on Home that the fog can lift now.
async function tornMap(p) {
  const s = stage('A torn map');
  const foot = (label, act = 'next') => `<div class="story-foot end"><button class="btn-chunky btn-primary" data-act="${act}">${label}</button></div>`;
  const papa = 'Hey, my map! I never could solve that thing. Maybe you can!';
  sfx.special();
  say(`Boss Papa dropped something. It is a torn map with an X on it. Boss Papa says: ${papa}`);
  await ask(s.el, `<div class="story-card">
    <div class="story-map"><span class="sm-papa">${trainerBody('boss-papa', 'lost')}</span>${itemImg('torn-map', 'sm-map')}</div>
    <p class="story-text">Boss Papa dropped a torn map!</p>
    <div class="story-k sm-k"><div class="story-say"><p>${papa}</p></div></div>${foot('Pick it up')}</div>`, 'next');
  const line = 'X marks the spot. But what is X?', tip = 'They say Bridgeon knows the way. Look by the Missing Number Bridge.';
  say(`${line} ${tip}`);
  await ask(s.el, `<div class="story-card">
    <div class="story-map big">${itemImg('torn-map', 'sm-map')}</div>
    ${teacher('think', `<p>${line}</p><p>${tip}</p>`)}${foot('Let’s find out!', 'go')}</div>`, 'go');
  tipDone(p, 'isle-map');
  s.close();
  dispatchEvent(new CustomEvent('kaimon:isle'));
}

// Called when Home is on screen, or the map moves to another land.
export function tellStory() {
  const p = active();
  if (!p || open || document.body.dataset.screen !== 'home' || document.querySelector('.sheet-wrap, .coach')) return;
  const due = storyNext(p, currentLand(p));
  if (due === 'ferry') ferry(p); else if (due === 'bird') bird(p); else if (due === 'map') tornMap(p);
}
