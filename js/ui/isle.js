// The Isle of X: the island with its cave, the five doors, Teacher K's short lesson, and
// the moment XYbuddy is caught. Rules and progress: js/core/isle.js. A round of cards:
// isleRun.js. The battle: battle.js, kind 'isle'.
import { active, save } from '../core/store.js';
import { byId } from '../data/creatures.js';
import { creatureArt } from '../core/art.js';
import { sceneSrc, cssUrl, ballImg, ballSrc, fxSrc, uiImg } from '../core/assets.js';
import { ISLE, ISLE_BIRD, CHAMBERS, LAST, caveState, isleOpen, birdCaught } from '../core/isle.js';
import { caught as catchIt, ball as giveBall, seen, tipDone } from '../core/actions.js';
import { syncNow } from '../core/sync.js';
import { limitReached } from '../core/playtime.js';
import { sfx, unlock } from '../core/sound.js';
import { stage, ask, teacher } from './story.js';
import { X_SIGN } from './equation.js';
import { door, lockEq, scale, torch } from './isleArt.js';
import { heroHTML, holdSpin } from './heroSpin.js';
import { kidMark, kidLine } from './holo.js';
import { esc, on, sheet, wait, say, reducedMotion, xText } from './dom.js';

const BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 L8 12 L15 19" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const REST = 'Come back tomorrow. The cave is resting.';

// ---------- the lesson ----------
// Four taps: a box, the box turns into a letter, the letter is not a times sign, and what
// it stands for. Before the first chamber, and any time from the button on the island.
const BOX = '<i class="scl-box"></i>';
export async function xLesson(p) {
  const six = (what) => `<span>6</span><span class="times">×</span>${what}`;
  const steps = [
    { pic: scale(six(BOX), '42', 'sway'), text: ['This scale is level. Both sides are the same.', 'So 6 times the box is 42.'], btn: 'Next' },
    { pic: scale(six(`<span class="scl-pop">${X_SIGN}</span>`), '42'), text: ['Grown-up math uses a letter where we used a box.', 'This one is called x.'], btn: 'Next' },
    { pic: `<div class="xvs"><figure><span class="xvs-x">${X_SIGN}</span><figcaption>The letter<b>A number is hiding</b></figcaption></figure><figure><span class="xvs-t">×</span><figcaption>The times sign<b>Multiply</b></figcaption></figure></div>`, text: ['Do not mix them up!', 'The letter is curly and pink. The times sign is straight.'], btn: 'Next' },
    { pic: scale(six('<b class="scl-ans scl-pop">7</b>'), '42') + `<p class="scl-so">${X_SIGN}<span>=</span><b>7</b></p>`, text: ['6 times 7 is 42, so x = 7.', 'You already know these facts. Just find the number!'], btn: 'Got it!' },
  ];
  const s = stage('What is x?');
  let ok = true;
  for (let i = 0; i < steps.length; i++) {
    const { pic, text, btn } = steps[i];
    say(text.join(' '));
    const act = await ask(s.el, `<div class="story-card isle-lesson"><div class="isle-pic">${pic}</div>
      ${teacher(i === 2 ? 'think' : i === 3 ? 'talking' : 'point', text.map((t) => `<p>${xText(t)}</p>`).join(''))}
      <div class="story-foot"><span class="story-dots" aria-hidden="true">${steps.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</span><button class="btn-chunky btn-primary" data-act="next">${btn}</button></div></div>`, 'close');
    if (act === 'close') { ok = false; break; }
  }
  if (ok) tipDone(p, 'isle-lesson');
  s.close();
  return ok;
}

// ---------- the screen ----------
export function renderIsle(root, go) {
  const p = active();
  if (!isleOpen(p)) { queueMicrotask(() => go('home')); return; }
  let busy = false;
  const bird = byId(ISLE_BIRD);

  const row = (c, st) => {
    const state = st.cleared >= c.n ? 'open' : st.ready === c.n ? 'ready' : st.next === c.n ? 'rest' : 'locked';
    const nest = c.n === LAST;
    const catchNow = nest && st.pending;
    const art = nest ? `<span class="il-bird">${creatureArt(bird, { mode: birdCaught(p) || catchNow ? 'full' : 'seen' })}</span>` : '';
    const words = catchNow ? `${bird.name} is waiting to be caught!` : { open: nest ? `${bird.name} lives here` : 'Open', ready: c.about, rest: REST, locked: nest ? c.about : `Open Chamber ${c.n - 1} first` }[state];
    const cta = catchNow ? `<button class="btn-chunky btn-primary il-go" data-catch>${ballImg('legend', 'ball-svg')}Catch it!</button>`
      : state === 'ready' ? `<button class="btn-chunky btn-primary il-go" data-chamber="${c.n}">${nest ? 'Battle!' : 'Go in'}</button>` : '';
    return `<li class="il-row il-${state}${nest ? ' il-nest' : ''}${cta ? ' il-now' : ''}">
      <span class="il-door">${torch(state === 'open', 'l')}${door(c.n, state, { plate: nest || state === 'open' ? '' : lockEq(c.n) })}${art}${torch(state === 'open', 'r')}</span>
      <span class="il-text"><small>Chamber ${c.n}</small><strong>${esc(c.name)}</strong><span class="il-words">${xText(words)}</span></span>${cta}
    </li>`;
  };

  const lead = (st) => st.pending ? `You found every x! ${bird.name} is tired out. Go and catch it!`
    : st.daily ? (st.dailyReady ? 'The whole cave is open. Come and find x every day.' : 'You found x today. New cards come tomorrow!')
    : st.resting ? `Chamber ${st.cleared} is open! ${REST}`
    : st.next === LAST ? 'One door left. Something is glowing behind it...'
    : st.next === 1 ? 'X marks the spot! Five doors go down into this cave. Find x to open each one.'
    : `Chamber ${st.next} is ready. Find x to open the next door.`;

  const draw = () => {
    const st = caveState(p);
    root.innerHTML = `
      <section class="screen isle-screen">
        <header class="topbar">
          <button class="icon-btn" data-back aria-label="Back">${BACK}</button>
          <h1 class="screen-title">${ISLE.name}</h1>
          <button class="pill il-help" data-lesson>${xText('What is x?')}</button>
        </header>
        <div class="il-layout">
          <div class="il-hero"><div class="il-view" style="--scene:${esc(cssUrl(sceneSrc('isle')))}"><span class="il-kicker">${st.daily ? 'The cave is open' : `${st.cleared} of 5 doors open`}</span></div>
            <p class="il-lead">${xText(lead(st))}</p>
            ${st.daily ? `<div class="il-daily${st.dailyReady ? '' : ' done'}"><span class="il-daily-x">${X_SIGN}</span><span><strong>${xText(ISLE.daily)}</strong><small>${st.dailyReady ? '8 cards, once a day' : 'Done for today. Come back tomorrow!'}</small></span>${st.dailyReady ? '<button class="btn-chunky btn-primary" data-daily>Start</button>' : ''}</div>` : ''}
          </div>
          <div class="il-cave" style="--scene:${esc(cssUrl(sceneSrc('cave')))}"><h2 class="il-h">${ISLE.cave}</h2><ol class="il-doors">${CHAMBERS.map((c) => row(c, st)).join('')}</ol></div>
        </div>
      </section>`;
  };
  draw();
  unlock();
  // Straight to the door that is up now, once the trainer knows the place.
  if (caveState(p).cleared > 0 && innerHeight > innerWidth) setTimeout(() => { if (root.isConnected) root.querySelector('.il-now')?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'center' }); }, 500);

  const resting = () => {
    if (!limitReached(p)) return false;
    sheet(`<div class="celebrate"><div class="rest-art">${uiImg('kaizo-sleep')}</div><h2>That's today's Kaimon time!</h2><p>The cave will still be here tomorrow.</p><button class="btn-chunky btn-primary" data-close>Okay</button></div>`);
    return true;
  };
  on(root, 'click', '[data-back]', () => { sfx.tap(); go('home'); });
  on(root, 'click', '[data-lesson]', () => { sfx.tap(); if (!busy) xLesson(p); });
  on(root, 'click', '[data-daily]', () => { sfx.tap(); if (!busy && !resting()) go('isleRun', { daily: true }); });
  on(root, 'click', '[data-chamber]', async (e, b) => {
    const n = +b.dataset.chamber;
    sfx.tap();
    if (busy || caveState(p).ready !== n || resting()) return;
    if (n === LAST) { if (!p.dex[ISLE_BIRD]?.seen) { seen(p, ISLE_BIRD); save(); } return go('battle', { kind: 'isle' }); }
    if (n === 1 && !p.tips?.['isle-lesson']) { busy = true; const ok = await xLesson(p); busy = false; if (!ok) return; }
    if (root.isConnected) go('isleRun', { chamber: n });
  });
  on(root, 'click', '[data-catch]', () => { sfx.tap(); catchBird(); });

  // ---------- the Legend Ball moment (like the Hundred Tower's, css/tower.css) ----------
  async function catchBird() {
    if (busy || !caveState(p).pending) return;
    busy = true;
    const rm = reducedMotion(), ov = document.createElement('div');
    ov.className = 'overlay tw-catch';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-label', `Catch ${bird.name}`);
    ov.style.setProperty('--scene', cssUrl(sceneSrc('cave-lair')));
    ov.innerHTML = `
      <div class="twc-stage"><img class="twc-ring" src="${fxSrc('shiny-ring')}" alt="" draggable="false"><div class="twc-mon">${creatureArt(bird)}</div>${heroHTML('legend', 'twc-ball', true)}<img class="twc-burst" src="${fxSrc('capture-burst')}" alt="" draggable="false"></div>
      <div class="twc-card"><p class="twc-kicker">${ISLE.cave}</p><h2>${bird.name} is tired out!</h2><p>Throw your Legend Ball. It never misses!</p>
        <button class="btn-chunky btn-primary btn-xl" data-throw>${ballImg('legend', 'ball-svg')}Throw the Legend Ball</button></div>`;
    document.body.appendChild(ov);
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
      card.classList.add('hide');
      sfx.throw();
      st.classList.toggle('spun', spin.ready);
      st.classList.add('throw');
      if (spin.ready) spin.turn({ ms: 580 });
      await wait(rm ? 0 : 620);
      spin.end();
      st.classList.add('absorb');
      if (!rm) ball.src = ballSrc('legend', true);
      await wait(rm ? 0 : 520);
      if (!rm) ball.src = ballSrc('legend');
      st.classList.add('wobble');
      for (let i = 0; i < 3; i++) { await wait(rm ? 0 : 420); sfx.wobble(); }
      st.classList.add('caught');
      sfx.newCatch();
      await wait(rm ? 0 : 700);
      card.innerHTML = `<p class="twc-kicker">Legendary · Kaidex #${String(bird.num).padStart(3, '0')}</p><h2>You caught ${bird.name}!</h2>
        <p>The great fire bird from the drawings. Nobody had ever caught it, until you!</p>
        <p class="kid-said">${kidMark()}<span>${esc(kidLine(bird))}</span></p>
        <div class="sheet-actions"><button class="btn-chunky" data-dex>Kaidex</button><button class="btn-chunky btn-primary" data-done>Awesome!</button></div>`;
      card.classList.remove('hide');
      card.classList.add('won');
      card.querySelector('[data-done]').focus();
      const close = (to) => {
        sfx.tap();
        ov.classList.remove('in');
        document.documentElement.classList.remove('sheet-open');
        setTimeout(() => { ov.remove(); busy = false; if (to) go(to); else if (root.isConnected) { draw(); scrollTo(0, 0); } }, rm ? 0 : 220);
      };
      card.querySelector('[data-done]').addEventListener('click', () => close());
      card.querySelector('[data-dex]').addEventListener('click', () => close('kaidex'));
    }, { once: true });
  }
  // Beaten and not caught yet: it comes right to the trainer.
  if (caveState(p).pending) setTimeout(() => { if (root.isConnected && !document.querySelector('.sheet-wrap')) catchBird(); }, reducedMotion() ? 50 : 450);
}
