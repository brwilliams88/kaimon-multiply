// Fry on the Low Tide Sandbar (rules: js/core/fry.js). Four french fries stick out of the
// sand. Pull one, and it turns out to be the tip of a tail. The battle is battle.js, as a
// big wild battle.
import { active, save } from '../core/store.js';
import { seen } from '../core/actions.js';
import { syncNow } from '../core/sync.js';
import { byId } from '../data/creatures.js';
import { creatureArt } from '../core/art.js';
import { mineArt } from '../core/looks.js';
import { fxSrc, sceneSrc, cssUrl } from '../core/assets.js';
import { partnerOf } from '../core/game.js';
import { FRY, fryBattle, fryAgain } from '../core/fry.js';
import { ISLETS } from '../core/islets.js';
import { renderBattle } from './battle.js';
import { $, on, esc, reducedMotion, say, toast } from './dom.js';
import { sfx, setSound } from '../core/sound.js';

const X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 L18 18 M18 6 L6 18" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';

export function renderFry(root, go) {
  const p = active(), again = (p.dex[FRY]?.caught || 0) > 0;
  setSound(p.settings.sound);
  root.style.setProperty('--rc', '#E0713C'); root.style.setProperty('--rl', '#FFE9DA'); root.style.setProperty('--ri', '#6B2D10');
  root.style.setProperty('--scene', 'none');
  root.innerHTML = `<section class="screen is-hello fr-screen">
    <button class="icon-btn is-out" data-home aria-label="Back to the map">${X}</button>
    <div class="is-frame"><div class="is-pic is-bar fr-pic" style="--scene:${esc(cssUrl(sceneSrc(ISLETS.bar.scene)))};--x:22;--y:88">
      <span class="fr-mon">${creatureArt(byId(FRY))}</span>
      <button class="fr-fries" data-pull aria-label="Pull out a french fry">${[0, 1, 2, 3].map((i) => `<i style="--i:${i}"><img src="${fxSrc('fry')}" alt="" draggable="false"></i>`).join('')}</button>
      <i class="fr-sand"></i><i class="fr-bits"></i>
      <span class="is-pal">${mineArt(p, partnerOf(p).species)}</span></div></div>
    <div class="is-card" role="status"><p class="is-place">${esc(ISLETS.bar.name)}</p>
      <div class="fr-ask"><h1 class="screen-title">${again ? 'Four fries again!' : 'Four french fries?'}</h1><p>${again ? 'You know whose tail that is.' : 'They’re sticking right out of the sand. That’s a funny place to grow fries.'}</p><button class="btn-chunky btn-primary btn-xl" data-pull>Pull one out!</button></div>
      <div class="fr-hi" hidden><h1 class="screen-title">Hey! That’s my tail!</h1><p>It’s Fry! It wants its fries back, and it wants to battle for them. Every card is from the 10s.</p><button class="btn-chunky btn-primary btn-xl" data-battle>Battle!</button><button class="link-btn" data-later>Not now</button></div>
    </div>
  </section>`;
  const box = $('.fr-screen', root);
  say(`${ISLETS.bar.name}. Four french fries are sticking out of the sand. Pull one out!`);
  $('.btn-primary', root).focus({ preventScroll: true });
  let pulled = false;
  const pull = () => {
    if (pulled) return;
    pulled = true;
    sfx.wobble();
    box.classList.add('tug');
    setTimeout(() => {
      if (!box.isConnected) return;
      box.classList.replace('tug', 'up');
      sfx.special();
      $('.fr-ask', root).hidden = true; $('.fr-hi', root).hidden = false;
      seen(p, FRY); save();
      say('Hey! That’s my tail! It’s Fry, and it wants to battle.');
      setTimeout(() => $('[data-battle]', root)?.focus({ preventScroll: true }), 500);
    }, reducedMotion() ? 150 : 850);
  };
  on(root, 'click', '[data-pull]', pull);
  on(root, 'click', '[data-home]', () => { sfx.tap(); go('home'); });
  on(root, 'click', '[data-later]', () => { sfx.tap(); go('home'); toast(fryAgain(p), 4200); });
  on(root, 'click', '[data-battle]', () => {
    sfx.tap();
    root.dataset.screen = document.body.dataset.screen = 'battle';
    renderBattle(root, () => { syncNow(); go('home'); }, { kind: 'wild', wild: fryBattle(p) }); // every way out goes back to the map
    root.firstElementChild?.classList.add('screen-in');
  });
}
