// Mossyshark at sea (js/core/mossy.js has the rules): the far-off island on a ferry
// crossing, the quiet line on the fare card, and the moment it comes up beside the ship.
// The battle itself is battle.js, as a big wild battle.
import { active, save } from '../core/store.js';
import { seen } from '../core/actions.js';
import { syncNow } from '../core/sync.js';
import { byId } from '../data/creatures.js';
import { creatureArt } from '../core/art.js';
import { fxSrc, mapSrc, cssUrl } from '../core/assets.js';
import { limitReached } from '../core/playtime.js';
import { MOSSY, FARES, mossyNear, mossySeen, mossyTease, farIsland, mossyBattle, MOSSY_AGAIN } from '../core/mossy.js';
import { renderBattle } from './battle.js';
import { $, on, esc, reducedMotion, say, toast } from './dom.js';
import { sfx, setSound } from '../core/sound.js';

const COVERS = '.sheet-wrap, .overlay, .sup-scene, .story, .w2, .tt-intro, dialog[open]';

// ---------- the fare card ----------
// "Something big is following the ship... 7 of 10". Goes under the ticket. el: the card's sheet.
export function teaseHTML(p) {
  const t = mossyTease(p);
  return t ? `<p class="ms-tease"><img src="${fxSrc('mossyshark-far')}" alt="" draggable="false"><span>${esc(t.line)}</span><b>${t.n} of ${FARES}</b></p>` : '';
}
export function teaseFare(p, el) {
  el?.querySelector('.wf-ticket')?.insertAdjacentHTML('afterend', teaseHTML(p));
}

// ---------- the crossing ----------
// Runs fn when the ship lands: after ms, or sooner when a tap skips the trip (the map takes
// 'trip' off its stage then).
function atLanding(stage, ms, fn) {
  let done = false, mo = null;
  const end = () => { if (done) return; done = true; clearTimeout(t); mo?.disconnect(); fn(); };
  const t = setTimeout(end, ms);
  if (globalThis.MutationObserver && stage.classList?.contains?.('trip')) {
    mo = new MutationObserver(() => { if (!stage.classList.contains('trip')) end(); });
    mo.observe(stage, { attributes: true, attributeFilter: ['class'] });
  }
}
// Call it when the ship leaves. stage: the map's box (.wm-stage). paid: this crossing's fare
// was answered. ms: how long the trip takes (SAIL_MS in map.js; the pictures here run on the
// stage's --trip, the same number). up(): opens the moment it comes up (go('mossy')); called
// once the ship has crossed, if nothing else opened over the map by then.
export function mossyCrossing(p, stage, { paid = false, up = () => {}, r = Math.random, ms = 1450 } = {}) {
  if (!stage || !p) return null;
  const calm = reducedMotion();
  if (paid && mossyNear(p) && !limitReached(p)) {
    stage.classList.add('ms-rumble');
    atLanding(stage, calm ? 500 : ms + 200, () => { stage.classList.remove('ms-rumble'); if (stage.isConnected && !document.querySelector(COVERS)) up(); });
    return 'up';
  }
  if (!farIsland(p, r)) return null;
  const first = !mossySeen(p);
  const far = document.createElement('div');
  far.className = `ms-far${calm ? ' calm' : ''}`;
  far.setAttribute('aria-hidden', 'true');
  far.innerHTML = `<img src="${fxSrc('mossyshark-far')}" alt="" draggable="false">`;
  stage.appendChild(far);
  seen(p, MOSSY);
  save();
  if (calm) { setTimeout(() => far.remove(), 2200); if (first) setTimeout(() => { if (stage.isConnected) toast('Was that an island? It had a fin!', 3600); }, 600); }
  else atLanding(stage, ms, () => { far.remove(); if (first && stage.isConnected) toast('Was that an island? It had a fin!', 3600); });
  return 'far';
}

// ---------- it comes up ----------
export function renderMossy(root, go) {
  const p = active();
  if (!mossyNear(p) || limitReached(p)) { queueMicrotask(() => go('home')); return; }
  setSound(p.settings.sound);
  const ship = mapSrc('ferry');
  root.innerHTML = `<section class="screen ms-screen">
    <div class="ms-sea" aria-hidden="true">
      ${['cloud-1', 'cloud-3'].map((c, i) => (mapSrc(c) ? `<img class="ms-cloud c${i + 1}" src="${mapSrc(c)}" alt="" draggable="false">` : '')).join('')}<i class="ms-deep"></i>
      ${ship ? `<img class="ms-ship" src="${ship}" alt="" draggable="false">` : ''}
      <span class="ms-isle"><img src="${fxSrc('mossyshark-far')}" alt="" draggable="false"></span>
      <span class="ms-up">${creatureArt(byId(MOSSY))}</span>
      <i class="ms-water"></i><i class="ms-foam f1"></i><i class="ms-foam f2"></i>
    </div>
    <div class="ms-words" role="status"><p class="ms-hush">The water is moving...</p>
      <div class="ms-hi"><h1>Mossyshark!</h1><p>It was a shark all along, with a whole village on its back. It followed you all this way to battle!</p>
        <button class="btn-chunky btn-primary btn-xl" data-battle>Battle!</button><button class="link-btn" data-later>Not now</button></div></div>
  </section>`;
  const box = $('.ms-screen', root);
  if (mapSrc('sea')) box.style.setProperty('--sea', cssUrl(mapSrc('sea')));
  let t = 0;
  const rise = () => {
    if (!box.isConnected || box.classList.contains('up')) return;
    clearTimeout(t);
    box.classList.add('up');
    sfx.special();
    say('Mossyshark! It wants to battle.');
    setTimeout(() => $('[data-battle]', root)?.focus({ preventScroll: true }), 700);
  };
  t = setTimeout(rise, reducedMotion() ? 500 : 1700);
  on(root, 'click', '.ms-screen:not(.up)', rise); // a tap skips the wait
  on(root, 'click', '[data-later]', () => { sfx.tap(); go('home'); toast(MOSSY_AGAIN, 4600); });
  on(root, 'click', '[data-battle]', () => {
    sfx.tap();
    root.dataset.screen = document.body.dataset.screen = 'battle';
    renderBattle(root, () => { syncNow(); go('home'); }, { kind: 'wild', wild: mossyBattle(p) }); // every way out goes back to the map
    root.firstElementChild?.classList.add('screen-in');
  });
}
