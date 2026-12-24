// Fair Share cards and the Split Ball (core/fairshare.js): the pack on the card, and
// the moment after a right answer: berries dealt out, the ball splits, everyone joins.
import { creatureArt } from '../core/art.js';
import { ballSrc, berryImg } from '../core/assets.js';
import { shareWords } from '../core/fairshare.js';
import { heroHTML, holdSpin } from './heroSpin.js';

const spots = (n, one) => `<span class="pack" style="--cols:${n > 5 ? Math.ceil(n / 2) : n}">${Array.from({ length: n }, (_, i) => `<span class="pack-one" style="--i:${i}">${one}</span>`).join('')}</span>`;

// The question side: the pack, and the fact said as berries.
export const packHTML = (species, card) => `
  <p class="share-ask">${berryImg('share-berry')}<span>${shareWords(card)}</span></p>
  <div class="card-wild pack-wild"><div class="wild-art">${spots(card.right, creatureArt(species))}</div></div>`;

// The right answer: every Kaimon's berries, and the ball waiting in the middle.
export const packCatchHTML = (species, card) => `
  <div class="pack-share">
    ${spots(card.right, `${creatureArt(species)}<b class="pack-got">${berryImg()}${card.answer}</b><img class="pack-ball" src="${ballSrc('split')}" alt="" draggable="false">`)}
    ${heroHTML('split', 'split-ball', true)}
  </div>`;

// nap(ms) is the round's own wait, so a tap skips ahead. About 1.4 seconds.
export async function animatePack(zone, { nap, quick, sfx }) {
  const box = zone.querySelector('.pack-share'), ball = zone.querySelector('.split-ball');
  const spin = holdSpin(ball), pic = ball.querySelector('img') || ball;
  await nap(40);
  box.classList.add('dealt');
  await nap(quick ? 330 : 560);
  sfx.throw();
  // With its strip ready the ball turns once in 3D on the way. Without it, it spins flat.
  box.classList.toggle('spun', spin.ready);
  void box.offsetWidth; // the lighter tilt counts from the start of the throw
  box.classList.add('thrown');
  if (spin.ready) spin.turn({ ms: quick ? 150 : 250 });
  await nap(quick ? 170 : 280);
  spin.end();
  // The ball breaks into equal small balls, one for each Kaimon.
  pic.src = ballSrc('split', true);
  const c = ball.getBoundingClientRect();
  for (const m of zone.querySelectorAll('.pack-ball')) {
    const r = m.getBoundingClientRect();
    m.style.setProperty('--fx', `${c.left + c.width / 2 - r.left - r.width / 2}px`);
    m.style.setProperty('--fy', `${c.top + c.height / 2 - r.top - r.height / 2}px`);
  }
  box.classList.add('split');
  await nap(quick ? 200 : 340);
  sfx.wobble();
  box.classList.add('in');
  await nap(quick ? 120 : 260);
}
