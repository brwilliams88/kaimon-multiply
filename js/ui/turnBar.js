// The turn bar: the top of the number pad in Times Two and Share Two. The whole pad sits in
// a tray in the color of whoever's turn it is, and the bar says it in words, with their face
// and one mark per card of the turn. The same on one device and on two (duoStage.js says
// what goes in it there).
import { esc } from './dom.js';
import { faceOf } from './coop.js';
import { colorOf, paint } from './sides.js';

export function turnBar(root, sec, players) {
  const el = document.createElement('div');
  el.className = 'dz-band tt-turn';
  el.innerHTML = '<div class="tt-turn-row"></div><span class="tt-segs" aria-hidden="true"></span>';
  sec.querySelector('.pad-wrap').prepend(el);
  sec.style.setProperty('--lc', colorOf(players[0]));
  sec.style.setProperty('--rc2', colorOf(players[1]));
  root.style.setProperty('--pr', colorOf(players[1])); // the ring around the right player's face, here and on the results
  // Catch Party's top row: a name under each face, and what the bar is for.
  for (const pl of players) sec.querySelector(`.tt-hud-${pl.side}`)?.insertAdjacentHTML('beforeend', `<b class="tt-hud-n">${esc(pl.n)}</b>`);
  sec.querySelector('.tt-power-bar')?.insertAdjacentHTML('beforeend', '<b class="tt-power-lab">Team Power</b>');
  const row = el.querySelector('.tt-turn-row'), segs = el.querySelector('.tt-segs');
  let key = '';
  const bar = {
    el,
    // small may hold markup (the game's own words only). both: the two faces together.
    set(cls, pl, big, small = '', { both = false, right = '' } = {}) {
      const k = [cls, pl.side, big, small].join('|');
      if (k === key) return false;
      key = k;
      el.className = `dz-band tt-turn ${cls}`;
      const faces = both ? `<span class="dz-both">${faceOf(players[0].look, 'l')}${faceOf(players[1].look, 'r')}</span>` : faceOf(pl.look, pl.side);
      row.innerHTML = `${faces}<span class="dz-band-text" aria-live="polite"><b>${esc(big)}</b>${small ? `<small>${small}</small>` : ''}</span>${right}`;
      return true;
    },
    // One mark per card of this turn: done, now, still to come.
    segs(at, n) {
      segs.innerHTML = Array.from({ length: n }, (_, i) => `<i class="${i < at ? 'done' : i === at ? 'now' : ''}"></i>`).join('');
    },
    // Whose color the tray has.
    turn(pl) { paint(sec, pl); },
    // One device: the player's name, big, because they share the screen.
    solo(pl, small) { bar.set('mine solo', pl, `${pl.n}’s turn!`, small); },
  };
  return bar;
}
