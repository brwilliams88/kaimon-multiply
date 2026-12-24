// The Isle of X: the island, the painted cave with its five doors, Captain Al (who keeps
// it) with his hello and his short lesson, and the moment XYbuddy is caught. Rules and progress: js/core/isle.js. A round of cards:
// isleRun.js. The battle: battle.js, kind 'isle'.
import { active, save } from '../core/store.js';
import { byId } from '../data/creatures.js';
import { creatureArt } from '../core/art.js';
import { sceneSrc, cssUrl, ballImg, ballSrc, fxSrc, uiImg, trainerBody, trainerFace } from '../core/assets.js';
import { ISLE, ISLE_BIRD, KEEPER, CHAMBERS, LAST, chamberOf, caveState, isleOpen, birdCaught } from '../core/isle.js';
import { caught as catchIt, ball as giveBall, seen, tipDone } from '../core/actions.js';
import { syncNow } from '../core/sync.js';
import { limitReached } from '../core/playtime.js';
import { sfx, unlock } from '../core/sound.js';
import { stage, ask, teacher } from './story.js';
import { X_SIGN } from './equation.js';
import { door, lockEq, scale, torch } from './isleArt.js';
import { heroHTML, holdSpin } from './heroSpin.js';
import { kidMark, kidLine } from './holo.js';
import { esc, on, sheet, say, reducedMotion, xText } from './dom.js';
import { CAVE_GLOWS, SKIP_AFTER, birdHTML, field, goInside, lairIntro, spotIn, turn3d, voyage, xStone } from './isleFx.js'; // the special effects

const BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 L8 12 L15 19" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const REST = 'Come back tomorrow. The cave is resting.';

// ---------- the lesson ----------
// Four taps: a box, the box turns into a letter, the letter is not a times sign, and what
// it stands for. Before the first chamber, and any time from the button on the island.
const al = (pose, lines) => teacher(pose, lines.map((t) => `<p>${xText(t)}</p>`).join(''), KEEPER.id);
const BOX = '<i class="scl-box"></i>';
export async function xLesson(p) {
  const six = (what) => `<span>6</span><span class="times">×</span>${what}`;
  const steps = [
    { pic: scale(six(BOX), '42', 'sway'), text: ['This scale is level. Both sides are the same.', 'So 6 times the box is 42.'], btn: 'Next' },
    { pic: scale(six(`<span class="scl-pop">${X_SIGN}</span>`), '42'), text: ['Grown-up math uses a letter where we used a box.', 'This one is called x.'], btn: 'Next' },
    { pic: `<div class="xvs"><figure><span class="xvs-x">${X_SIGN}</span><figcaption>The letter<b>A number is hiding</b></figcaption></figure><figure><span class="xvs-t">×</span><figcaption>The times sign<b>Multiply</b></figcaption></figure></div>`, text: ['Do not mix them up!', 'The letter is curly and pink. The times sign is straight.'], btn: 'Next' },
    { pic: scale(six('<b class="scl-ans scl-pop">7</b>'), '42') + `<p class="scl-so">${X_SIGN}<span>=</span><b>7</b></p>`, text: ['6 times 7 is 42, so x = 7.', 'Finding x has a name: algebra. You just did algebra!'], btn: 'I did algebra!' },
  ];
  const s = stage('What is x?');
  let ok = true;
  for (let i = 0; i < steps.length; i++) {
    const { pic, text, btn } = steps[i];
    say(text.join(' '));
    const act = await ask(s.el, `<div class="story-card isle-lesson"><div class="isle-pic">${pic}</div>
      ${al(i === 3 ? 'won' : 'talking', text)}
      <div class="story-foot"><span class="story-dots" aria-hidden="true">${steps.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</span><button class="btn-chunky btn-primary" data-act="next">${btn}</button></div></div>`, 'close');
    if (act === 'close') { ok = false; break; }
  }
  if (ok) tipDone(p, 'isle-lesson');
  s.close();
  return ok;
}

// The first time on the island: Captain Al says who he is.
async function hello(p) {
  const s = stage(`Meet ${KEEPER.name}`);
  const lines = [`Ahoy! I am ${KEEPER.name}. ${KEEPER.full}!`, 'They named a whole kind of math after me. (They did not.)', 'I have looked for X my whole life. Will you help me?'];
  say(lines.join(' '));
  await ask(s.el, `<div class="story-card isle-hello"><div class="story-gift" style="--scene:${cssUrl(sceneSrc('isle')).replace(/"/g, "'")}"><span class="ih-al">${trainerBody(KEEPER.id, 'talking')}</span></div>
    <div class="story-say">${lines.map((t) => `<p>${esc(t)}</p>`).join('')}</div>
    <div class="story-foot end"><button class="btn-chunky btn-primary" data-act="go">Aye aye, Captain!</button></div></div>`, 'go');
  tipDone(p, 'isle-hello');
  s.close();
}

// Where the doors are in the painting (assets/scenes/cave.webp), in percent: the middle of
// each lock plate, and the top of the torch beside it.
const SPOTS = [[16.4, 14.2, 24.1, 9.5], [34, 29.1, 41.7, 24], [49.5, 44.7, 57.4, 39.6], [61.2, 61, 69.3, 55.7], [74.1, 79.4, 83.3, 73.2]];
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 L10 17.5 L19 7" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// Rocks and crystals close to the eye, dark and soft. They move more than the painting does,
// which is all the depth there is (css/isleFx.css).
const FORE = `<svg class="cv-fore" viewBox="0 0 600 400" preserveAspectRatio="none" aria-hidden="true"><path d="M-30 -30 H630 V34 L604 78 L588 30 L566 52 L548 14 L500 26 L482 6 L300 -8 L150 2 L128 20 L108 4 L62 14 L44 44 L26 12 L4 58 L-30 30 Z" fill="#1B1646"/><path d="M-30 430 V322 L4 306 L26 336 L52 330 L78 366 L130 372 L168 396 L420 404 L486 388 L520 392 L548 362 L580 356 L600 318 L630 306 V430 Z" fill="#1B1646"/><path d="M10 348 L20 312 L36 300 L44 340 Z M572 372 L578 336 L592 324 L602 366 Z" fill="#2B6E8C"/><path d="M36 300 L44 340 L30 346 Z M592 324 L602 366 L588 368 Z" fill="#48B8C4"/></svg>`;

// ---------- the screen ----------
export function renderIsle(root, go) {
  const p = active();
  if (!isleOpen(p)) { queueMicrotask(() => go('home')); return; }
  let busy = false, entered = false;
  const bird = byId(ISLE_BIRD);

  let picked = 0; // the door the card is about: the one that is up, until another is tapped

  const stateOf = (c, st) => (st.cleared >= c.n ? 'open' : st.ready === c.n ? 'ready' : st.next === c.n ? 'rest' : 'locked');
  const spot = (c, st, now) => {
    const state = stateOf(c, st), [x, y, tx, ty] = SPOTS[c.n - 1];
    return `${state === 'open' ? `<span class="cv-fire" style="left:${tx}%;top:${ty}%"></span>` : ''}<button class="cv-door cv-${state}${now === c.n ? ' on' : ''}" data-door="${c.n}" style="left:${x}%;top:${y}%" aria-pressed="${now === c.n}" aria-label="Chamber ${c.n}, ${c.name}. ${{ open: 'Open', ready: 'Ready', rest: 'Tomorrow', locked: 'Locked' }[state]}"><span>${state === 'open' ? CHECK : c.n}</span></button>`;
  };
  const card = (c, st) => {
    const state = stateOf(c, st), nest = c.n === LAST, catchNow = nest && st.pending;
    const art = nest ? `<span class="il-bird">${creatureArt(bird, { mode: birdCaught(p) || catchNow ? 'full' : 'seen' })}</span>` : state === 'open' ? xStone('il-stone') : ''; // the treasure of an open door
    const words = catchNow ? `${bird.name} is waiting to be caught!` : { open: nest ? `${bird.name} lives here.` : 'You opened this door!', ready: c.about, rest: REST, locked: nest ? c.about : `Open Chamber ${c.n - 1} first.` }[state];
    const cta = catchNow ? `<button class="btn-chunky btn-primary il-go" data-catch>${ballImg('legend', 'ball-svg')}Catch it!</button>`
      : state === 'ready' ? `<button class="btn-chunky btn-primary il-go" data-chamber="${c.n}">${nest ? 'Battle!' : 'Go in'}</button>` : '';
    return `<div class="il-row il-${state}${nest ? ' il-nest' : ''}${cta ? ' il-now' : ''}">
      <span class="il-door">${torch(state === 'open', 'l')}${door(c.n, state, { plate: nest || state === 'open' ? '' : lockEq(c.n) })}${art}${torch(state === 'open', 'r')}</span>
      <span class="il-text"><small>Chamber ${c.n}</small><strong>${esc(c.name)}</strong><span class="il-words">${xText(words)}</span></span>${cta}
    </div>`;
  };

  // Captain Al's line for today.
  const lead = (st) => st.pending ? `Great whiskers! ${bird.name} is tired out. Go and catch it!`
    : st.daily ? (st.dailyReady ? 'The whole cave is open, thanks to you! Got time for some algebra?' : 'You did your algebra for today. New cards come tomorrow!')
    : st.resting ? `${REST} So is my back.`
    : st.next === LAST ? 'One door left! Something hot is glowing behind it...'
    : st.next === 1 ? 'Five doors go down into my cave. Find x to open each one!'
    : `Door ${st.next} is ready. Find x to open it!`;

  const draw = () => {
    const st = caveState(p), now = picked || (st.pending || st.daily ? LAST : st.next);
    root.innerHTML = `
      <section class="screen isle-screen${entered ? '' : ' enter'}">
        <header class="topbar">
          <button class="icon-btn" data-back aria-label="Back">${BACK}</button>
          <div class="il-title"><h1 class="screen-title">${ISLE.name}</h1><p>${ISLE.taste}</p></div>
          <button class="pill il-help" data-lesson>${xText('What is x?')}</button>
        </header>
        <div class="il-layout">
          <div class="il-hero" style="--scene:${esc(cssUrl(sceneSrc('isle')))}"><span class="il-sky"></span>
            <p class="il-lead"><small>${KEEPER.name}</small>${xText(lead(st))}</p><span class="il-al">${trainerBody(KEEPER.id, st.pending || st.daily ? 'won' : 'talking')}</span>
          </div>
          <div class="il-cave">
            <h2 class="il-h">${ISLE.cave}<span>${st.cleared} of 5 open</span></h2>
            <div class="cv" style="--scene:${esc(cssUrl(sceneSrc('cave')))}"><div class="cv-deep">${CHAMBERS.map((c) => spot(c, st, now)).join('')}</div>${FORE}</div>
            ${st.daily ? `<div class="il-daily${st.dailyReady ? '' : ' done'}"><span class="il-daily-x">${xStone()}</span><span><strong>${xText(ISLE.daily)}</strong><i class="il-tag">Algebra</i><small>${st.dailyReady ? '8 cards, once a day' : 'Done! Come back tomorrow.'}</small></span>${st.dailyReady ? '<button class="btn-chunky btn-primary" data-daily>Start</button>' : ''}</div>` : ''}
            <div class="il-card" aria-live="polite">${card(chamberOf(now), st)}</div>
          </div>
        </div>
      </section>`;
    entered = true;
    // The cave breathes: dust, a few embers, crystals and the torches that burn.
    const deep = root.querySelector('.cv-deep');
    air ||= field(deep, { n: 24, glows: [...CAVE_GLOWS, ...SPOTS.slice(0, st.cleared).map(([, , x, y]) => [x / 100, y / 100 - 0.02, 0.1, 'ember'])] });
    air.attach(deep);
    turn3d(root.querySelector('.il-door .il-stone, .il-daily:not(.done) .xst'), { wait: 500 });
  };
  let air = null;
  draw();
  unlock();
  const trip = voyage(); // in from the map: over the sea and through the mist (nothing waits for it but the hello)
  if (!p.tips?.['isle-hello'] && !caveState(p).pending) trip.then(() => { if (root.isConnected) hello(p); });

  const resting = () => {
    if (!limitReached(p)) return false;
    sheet(`<div class="celebrate"><div class="rest-art">${uiImg('kaizo-sleep')}</div><h2>That's today's Kaimon time!</h2><p>The cave will still be here tomorrow.</p><button class="btn-chunky btn-primary" data-close>Okay</button></div>`);
    return true;
  };
  on(root, 'click', '[data-back]', () => { sfx.tap(); go('home'); });
  on(root, 'click', '[data-door]', (e, b) => {
    sfx.tap();
    picked = +b.dataset.door;
    draw();
    root.querySelector(`[data-door="${picked}"]`)?.focus({ preventScroll: true });
  });
  on(root, 'click', '[data-lesson]', () => { sfx.tap(); if (!busy) xLesson(p); });
  on(root, 'click', '[data-daily]', () => { sfx.tap(); if (!busy && !resting()) go('isleRun', { daily: true }); });
  on(root, 'click', '[data-chamber]', async (e, b) => {
    const n = +b.dataset.chamber;
    sfx.tap();
    if (busy || caveState(p).ready !== n || resting()) return;
    if (n === LAST) { if (!p.dex[ISLE_BIRD]?.seen) { seen(p, ISLE_BIRD); save(); } busy = true; return lairIntro(bird, () => { busy = false; if (root.isConnected) go('battle', { kind: 'isle' }); }); }
    if (n === 1 && !p.tips?.['isle-lesson']) { busy = true; const ok = await xLesson(p); busy = false; if (!ok) return; }
    if (root.isConnected) go('isleRun', { chamber: n });
  });
  on(root, 'click', '[data-catch]', () => { sfx.tap(); catchBird(); });

  // ---------- the Legend Ball moment (like the Hundred Tower's, css/tower.css) ----------
  async function catchBird() {
    if (busy || !caveState(p).pending) return;
    busy = true;
    const rm = reducedMotion(), ov = document.createElement('div');
    ov.className = 'overlay tw-catch cx';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-label', `Catch ${bird.name}`);
    ov.style.setProperty('--scene', cssUrl(sceneSrc('cave-lair')));
    ov.innerHTML = `
      <div class="cx-dark" aria-hidden="true"></div>
      <div class="twc-stage"><div class="cx-rays" aria-hidden="true"></div><img class="twc-ring" src="${fxSrc('shiny-ring')}" alt="" draggable="false"><div class="twc-mon">${birdHTML('kart')}</div>${heroHTML('legend', 'twc-ball', true)}<img class="twc-burst" src="${fxSrc('capture-burst')}" alt="" draggable="false"></div>
      <div class="twc-card"><p class="twc-kicker">${ISLE.cave}</p><h2>${bird.name} is tired out!</h2><p>Throw your Legend Ball. It never misses!</p>
        <button class="btn-chunky btn-primary btn-xl" data-throw>${ballImg('legend', 'ball-svg')}Throw the Legend Ball</button></div>`;
    document.body.appendChild(ov);
    goInside();
    const fire = field(ov, { kind: 'fire', n: 26, cls: 'ifx-top', glows: [[0.5, 0.42, 0.16, 'ember']], fit: [0.5, 0.3] });
    document.documentElement.classList.add('sheet-open');
    new Image().src = ballSrc('legend', true);
    sfx.mythic();
    requestAnimationFrame(() => ov.classList.add('in'));
    const spin = holdSpin(ov.querySelector('.twc-ball')), btn = ov.querySelector('[data-throw]');
    btn.focus();
    btn.addEventListener('click', async () => {
      // Saved first, so closing the app mid-throw can't lose it. Another device may have
      // caught it in the meantime: then there is nothing more to save.
      if (!birdCaught(p)) {
        if ((p.balls.legend || 0) > 0) giveBall(p, 'legend', -1);
        catchIt(p, ISLE_BIRD, bird);
        save(); syncNow();
      }
      const card = ov.querySelector('.twc-card'), st = ov.querySelector('.twc-stage'), ball = ov.querySelector('.twc-ball img');
      // The best catch in the game: the ball leaves the hand, time slows down just before it
      // lands, the light is pulled in, three shakes, one quiet beat, and then the burst.
      // After the first second a tap skips to the end of it.
      let skip = rm, hurry = null;
      const beat = (ms) => (skip ? Promise.resolve() : new Promise((r) => { const t = setTimeout(r, ms); hurry = () => { clearTimeout(t); r(); }; }));
      const t0 = performance.now();
      ov.addEventListener('click', () => { if (!skip && performance.now() - t0 > SKIP_AFTER) { skip = true; ov.classList.add('rush'); hurry?.(); } });
      const mid = () => spotIn(st, ov);
      card.classList.add('hide');
      sfx.throw();
      st.classList.toggle('spun', spin.ready);
      st.classList.add('throw'); ov.classList.add('dim');
      if (spin.ready) spin.turn({ ms: 1040 });
      await beat(1080);
      spin.end();
      st.classList.add('absorb');
      if (!rm) { ball.src = ballSrc('legend', true); const m = mid(); fire.implode(m.x, m.y, { from: m.w * 0.62 }); }
      await beat(600);
      if (!rm) ball.src = ballSrc('legend');
      st.classList.add('wobble');
      for (let i = 0; i < 3; i++) {
        await beat(460);
        if (skip) break;
        sfx.wobble();
        const m = mid(); fire.burst(m.x, m.y, { n: 8 + i * 5, speed: 120 + i * 40, up: 30, g: 40, from: m.w * 0.12, r: [4, 9], tints: ['gold', 'ember'] });
      }
      await beat(560); // the quiet beat
      st.classList.add('caught'); ov.classList.add('lit');
      sfx.newCatch();
      if (!rm) { const m = mid(); fire.burst(m.x, m.y, { n: 64, speed: m.w * 1.5, up: 130, g: 210, r: [7, 19], life: [0.7, 1.7], tints: ['gold.star', 'ember', 'gold', 'pink'] }); }
      await beat(560);
      const proud = turn3d(ov.querySelector('.twc-mon .xyb'), { ms: 1200 });
      await beat(1000);
      card.innerHTML = `<p class="twc-kicker">Legendary · Kaidex #${String(bird.num).padStart(3, '0')}</p><h2>You caught ${bird.name}!</h2>
        <p>Nobody had ever caught the great fire bird, until you!</p>
        <div class="ie-al"><span>${trainerFace(KEEPER.id)}</span><p>I looked for X my whole life. You found it, and the Y too!</p></div>
        <p class="kid-said">${kidMark()}<span>${esc(kidLine(bird))}</span></p>
        <div class="sheet-actions"><button class="btn-chunky" data-dex>Kaidex</button><button class="btn-chunky btn-primary" data-done>Awesome!</button></div>`;
      card.insertAdjacentHTML('beforeend', `<span class="cx-stamp" aria-hidden="true"><small>Kaidex</small><b>#${String(bird.num).padStart(3, '0')}</b><small>Caught!</small></span>`);
      card.classList.remove('hide');
      card.classList.add('won');
      setTimeout(() => { if (ov.classList.contains('in')) sfx.stamp(); }, rm ? 0 : 560);
      card.querySelector('[data-done]').focus();
      const close = (to) => {
        sfx.tap();
        ov.classList.remove('in');
        document.documentElement.classList.remove('sheet-open');
        setTimeout(() => { proud.end(); fire.stop(); ov.remove(); busy = false; if (to) go(to); else if (root.isConnected) { picked = 0; draw(); scrollTo(0, 0); } }, rm ? 0 : 220);
      };
      card.querySelector('[data-done]').addEventListener('click', () => close());
      card.querySelector('[data-dex]').addEventListener('click', () => close('kaidex'));
    }, { once: true });
  }
  // Beaten and not caught yet: it comes right to the trainer.
  if (caveState(p).pending) trip.then(() => setTimeout(() => { if (root.isConnected && !document.querySelector('.sheet-wrap')) catchBird(); }, reducedMotion() ? 50 : 450));
}
