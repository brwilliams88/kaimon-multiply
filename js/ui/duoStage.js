// The extra pieces a Times Two screen gets when each player has a device: whose turn it is,
// the partner's backup answers, the spark, double hits, cheers, and waiting for a friend.
// The screens (coopCatch.js, coopRush.js) say when; core/duoPlay.js says what counts.
import { esc, sheet, toast, reducedMotion, $ } from './dom.js';
import { sfx } from '../core/sound.js';
import { uiImg, uiSrc } from '../core/assets.js';
import { CHEERS, CHEER_MS, ALONE_MS, ENDED_MS } from '../core/duo.js';
import { curOf } from '../core/duoPlay.js';
import { faceOf } from './coop.js';
import { colorOf } from './sides.js';

const ico = (name, px) => `<img class="dz-ico" src="${uiSrc(name)}" alt="" width="${px}" height="${px}" draggable="false">`;
const DOTS = '<i class="dz-dots" aria-hidden="true"><b></b><b></b><b></b></i>';
const FORCE_MS = 12000; // a double hit waits this long before one player may go on without the other
export const cheersHTML = () => `<div class="dz-cheers" role="group" aria-label="Cheer for your friend">${CHEERS.map((c) => `<button class="dz-cheer" data-cheer="${c.id}">${ico(c.icon, 44)}<span>${esc(c.text)}</span></button>`).join('')}</div>`;

export function duoStage(G, { root, sec, bar, go, meter, redraw, stop, rewind, charge = 0 }) {
  const R = G.duo, me = G.players[G.me], pal = G.players[1 - G.me];
  const live = () => !!G.duo && !ended;
  let ended = false, final = false, gaveUp = 0, away = null;
  const offs = [];

  // ---------- the turn bar: whose turn it is ----------
  const band = bar.el;
  const panel = document.createElement('div');
  panel.className = 'dz-panel';
  panel.hidden = true;
  $('.pad-wrap', sec).appendChild(panel);
  sec.classList.add('duo');
  // On the partner's turn the last key sends a star to the team, so it looks like one.
  const go2 = $('.key-go', sec), goSays = go2?.getAttribute('aria-label');
  go2?.insertAdjacentHTML('beforeend', `<img class="dz-go-star" src="${uiSrc('icons/star-burst')}" alt="" draggable="false">`);
  // Gym Rush: the stars the next Tag Strike has, between the two teams. A short phone has no
  // room for that row, so there the bar shows them (turn.css).
  const chargeHTML = charge ? `<span class="dz-charge" role="img"><small>Tag Strike</small><span>${Array.from({ length: charge }, () => '<i></i>').join('')}</span></span>` : '';
  if (charge) { const at = $('.tt-turnc', sec); if (at) at.innerHTML = chargeHTML; }
  // A long trainer name, short enough that "’s turn" always shows beside it.
  const cap = charge && innerWidth < 360 ? 7 : 10;
  const brief = (n) => { const w = String(n).split(' ')[0]; return w.length > cap ? `${w.slice(0, cap - 1)}…` : w; };
  const turnOf = (n) => `${brief(n)}’s turn`;
  const clap = `<button class="dz-cheer-btn" data-cheers aria-label="Cheer for ${esc(pal.n)}">${ico('icons/clap', 34)}</button>`;
  // The same thing in fewer words, for the smallest phones in Gym Rush.
  const two = (long, short) => `<span class="dz-lg">${long}</span><span class="dz-st">${short}</span>`;
  // Who is helping: their face with a shield on it, and the word.
  const helper = (pl, text) => `<span class="dz-role">${faceOf(pl.look, pl.side)}${ico('icons/shield', 20)}<b>${text}</b></span>`;

  function say(cls, face, big, small, html = false) {
    bar.set(cls, face, big, small ? (html ? small : esc(small)) : '', { both: cls === 'dbl' || cls === 'half', right: chargeHTML + clap });
    drawCharge();
  }
  function drawCharge() {
    sec.querySelectorAll('.dz-charge').forEach((box) => {
      box.setAttribute('aria-label', `Tag Strike power ${G.S.charge} of ${charge}`);
      box.querySelectorAll('i').forEach((x, i) => x.classList.toggle('on', i < G.S.charge));
    });
  }
  const show = (html) => { panel.innerHTML = html; panel.hidden = false; sec.classList.add('dz-paneled'); };
  const quiet = () => { clearTimeout(gaveUp); panel.hidden = true; panel.innerHTML = ''; sec.classList.remove('dz-paneled'); };

  function card() {
    quiet();
    if (!live()) return;
    const mine = G.mine(curOf(G.S)), dbl = G.S.q.dbl;
    sec.classList.toggle('dz-mine', mine && !dbl);
    sec.classList.toggle('dz-theirs', !mine && !dbl);
    sec.classList.toggle('dz-dbl', !!dbl);
    go2?.setAttribute('aria-label', mine || dbl ? goSays : `Back up ${pal.n} with this answer`);
    if (dbl) say('dbl', mine ? me : pal, 'Double hit!', 'Both of you answer!');
    else if (mine) say('mine', me, 'Your turn!', helper(pal, two(`${esc(brief(pal.n))} is your backup`, `${esc(brief(pal.n))} helps`)), true);
    else say('theirs', pal, turnOf(pal.n), `${helper(me, 'Backup')}<span class="dz-hint">${two('Answer to help!', 'Answer too!')}</span>`, true);
  }
  // The answer is in and the throw is on: no more "answer now". half: a double hit that only
  // one of them got. typed: this partner was still typing.
  function result(half, typed) {
    if (!live()) return;
    const mine = G.mine(curOf(G.S)), who = mine ? me : pal;
    if (half) say('half', who, 'So close!', charge ? 'A double hit takes you both' : 'A Team Throw takes you both');
    else if (G.S.q.dbl) say('dbl', who, 'Double hit!', 'You both got it!');
    else if (mine) say('mine', me, 'You got it!');
    else say('theirs', pal, `${brief(pal.n)} got it!`, typed ? `${brief(pal.n)} was first this time` : '');
  }
  // The turn taker waits for the partner's half of a double hit.
  function waitHalf() {
    const rush = G.S.g === 'rush';
    show(`<div class="dz-wait">${ico('icons/hourglass', 64)}<p><b>You got it!</b><span>Waiting for ${esc(pal.n)}’s answer${DOTS}</span></p></div><button class="btn-chunky dz-force" data-force hidden>${rush ? 'Attack' : 'Throw'} without ${esc(pal.n)}</button>`);
    clearTimeout(gaveUp);
    gaveUp = setTimeout(() => { const b = $('[data-force]', panel); if (b) b.hidden = false; }, FORCE_MS);
  }
  function backed(ok, dbl) {
    const S = G.S;
    if (ok) show(`<div class="dz-wait good">${ico('icons/star-burst', 64)}<p><b>${dbl ? 'You got it!' : 'Nice backup!'}</b><span>${dbl || !S.a[1 - G.me] ? `Waiting for ${esc(pal.n)}${DOTS}` : ''}</span></p></div><p class="dz-cheer-h">Cheer for ${esc(pal.n)}!</p>${cheersHTML()}`);
    else show(`<div class="dz-wait">${ico('icons/hourglass', 64)}<p><b>Good try!</b><span>Watch ${esc(pal.n)} answer it${DOTS}</span></p></div><p class="dz-cheer-h">Cheer for ${esc(pal.n)}!</p>${cheersHTML()}`);
  }

  // ---------- the spark: a right backup answer flies to the team's meter ----------
  function spark(by) {
    drawCharge();
    const to = [...sec.querySelectorAll(meter)].find((x) => x.getClientRects?.().length) || $(meter, sec), from = by === G.me ? go2 : [$(`.tt-hud-${G.players[by].side}, .tt-team-${G.players[by].side}`, sec), $('.dz-role', band)].find((x) => x?.getClientRects?.().length) || band;
    if (!to || !from) return;
    if (by !== G.me) { sfx.keyDel(); const w = $('.dz-band-text small', band); if (w) { w.innerHTML = `${ico('icons/star-burst', 20)}${two(`${esc(brief(pal.n))} backed you up!`, `${esc(brief(pal.n))} helped!`)}`; w.className = 'pop'; } }
    const t = to.getBoundingClientRect(), f = from.getBoundingClientRect();
    to.classList.remove('dz-hit'); void to.offsetWidth; to.classList.add('dz-hit');
    if (reducedMotion()) return;
    const im = document.createElement('img');
    im.src = uiSrc('icons/star-burst'); im.alt = ''; im.className = 'dz-spark';
    document.body.appendChild(im);
    const x0 = f.left + f.width / 2 - 24, y0 = f.top + f.height / 2 - 24, x1 = t.left + t.width / 2 - 24, y1 = t.top + t.height / 2 - 24;
    im.animate([
      { transform: `translate(${x0}px, ${y0}px) scale(.4)`, opacity: 0 },
      { transform: `translate(${x0}px, ${y0 - 16}px) scale(1.25) rotate(40deg)`, opacity: 1, offset: 0.25 },
      { transform: `translate(${x1}px, ${y1}px) scale(.5) rotate(200deg)`, opacity: 1 },
    ], { duration: 720, easing: 'cubic-bezier(.4, 0, .5, 1)' }).finished.catch(() => {}).then(() => im.remove());
  }

  // ---------- cheers ----------
  let cooling = 0;
  const soon = () => toast('One cheer at a time!', 1600);
  function cheer(id, btn) {
    if (!R.cheer(id)) return soon();
    sfx.tap();
    btn?.classList.add('sent');
    document.body.classList.add('dz-cooling');
    clearTimeout(cooling);
    cooling = setTimeout(() => { document.body.classList.remove('dz-cooling'); document.querySelectorAll('.dz-cheer.sent').forEach((x) => x.classList.remove('sent')); }, CHEER_MS);
    if (!btn?.closest('.dz-panel')) toast(`Sent to ${pal.n}!`, 1200); // on the panel, the button itself turns green
  }
  offs.push(R.on('cheer', (id) => {
    const c = CHEERS.find((x) => x.id === id);
    document.querySelector('.dz-burst')?.remove();
    const b = document.createElement('div');
    b.className = 'dz-burst' + (reducedMotion() ? ' calm' : '');
    b.style.setProperty('--pr', colorOf(G.players[1]));
    b.setAttribute('role', 'status');
    // Low on the picture, never over the numbers.
    const at = $('.arena, .stage', sec)?.getBoundingClientRect();
    if (at?.bottom > 0) b.style.top = `${Math.round(at.bottom - 24)}px`;
    b.innerHTML = `<span class="dz-burst-pic">${ico(c.icon, 92)}</span><span class="dz-burst-say">${faceOf(pal.look, pal.side)}<b>${esc(c.text)}</b></span>`;
    document.body.appendChild(b);
    sfx.correct();
    setTimeout(() => b.remove(), 1900);
  }));

  // ---------- a friend who drops out ----------
  function look() {
    if (!live() || !root.isConnected) return hide();
    const gone = R.peer === 'gone', off = R.line !== 'on', out = gone || R.peer === 'away' || off;
    if (final) { if (gone) { const b = $('[data-again]', root); if (b) { b.disabled = true; b.textContent = `${pal.n} left`; } } return hide(); }
    if (!out) { if (away) { hide(); rewind?.(); } return undefined; }
    if (!away) {
      away = document.createElement('div');
      away.className = 'dz-away';
      away.style.setProperty('--pr', colorOf(G.players[1]));
      document.body.appendChild(away);
      away.addEventListener('click', (e) => {
        if (e.target.closest('[data-alone]')) { sfx.tap(); hide(); quiet(); sec.querySelectorAll('.dz-charge').forEach((x) => x.remove()); go2?.setAttribute('aria-label', goSays); sec.classList.remove('duo', 'dz-mine', 'dz-theirs', 'dz-dbl'); G.alone(); }
        else { const b = e.target.closest('[data-leave]'); if (b) { sfx.tap(); hide(); stop(b.dataset.leave); } }
      });
    }
    const since = off ? lineAt : R.peerAt, quietFor = Date.now() - since, long = gone || quietFor >= ALONE_MS;
    const host = R.role === 'host', n = esc(pal.n), rush = G.S.g === 'rush';
    const broke = R.why === 'bad';
    // A host whose app was closed can't bring a Catch Party back, so after a fair wait the
    // friend hears that it looks over. If the host does come back, the game goes right on.
    const ended = !host && !broke && (gone || (!off && quietFor >= ENDED_MS));
    const title = broke ? 'Something went wrong' : gone ? `${n} had to go` : ended ? `It looks like ${n}’s game ended` : off ? `Getting you back${DOTS}` : `Waiting for ${n}${DOTS}`;
    const text = broke ? 'Ask your friend to make a new code. You keep every answer.'
      : ended ? (rush ? `You keep every answer. ${n} can send you a new code to keep going.` : `${gone ? 'This game is over. ' : ''}You keep everything you caught and every answer.`)
        : gone ? 'Your team is safe on this device.'
          : off ? 'The internet took a nap. The game waits right here.' : host ? 'The game waits right here.' : rush ? 'You keep every answer.' : 'You keep everything you caught.';
    const home = ended || broke;
    const html = `<div class="dz-away-card" role="dialog" aria-modal="true" aria-label="Waiting">
      <div class="dz-away-pic" aria-hidden="true">${faceOf(me.look, me.side + ' big')}${gone || ended ? '' : `<span class="dz-glass">${ico('icons/hourglass', 56)}</span>`}<span class="${gone || !off ? 'dz-far' : ''}">${faceOf(pal.look, pal.side + ' big')}</span></div>
      <h2>${title}</h2><p>${text}</p>
      ${long ? `<div class="dz-away-acts">${host ? `<button class="btn-chunky btn-primary" data-alone>Keep playing here</button><p class="dz-fine">You will play both turns. ${n} can’t come back to this game.</p>` : ''}<button class="btn-chunky${host ? '' : ' btn-primary'}" data-leave="${home ? 'home' : 'coop'}">${home ? 'Home' : 'Stop'}</button></div>` : ''}</div>`;
    if (away.dataset.h !== title + long) { away.dataset.h = title + long; away.innerHTML = html; }
    return undefined;
  }
  let lineAt = Date.now();
  const hide = () => { away?.remove(); away = null; };
  offs.push(R.on('peer', look), R.on('line', () => { lineAt = Date.now(); look(); }));
  const timer = setInterval(() => { if (!root.isConnected) return end(); if (away) look(); return undefined; }, 1000);

  // ---------- taps ----------
  const click = (e) => {
    const c = e.target.closest('[data-cheer]');
    if (c) { if (document.body.classList.contains('dz-cooling')) return soon(); cheer(c.dataset.cheer, c); c.closest('.sheet-wrap')?.querySelector('[data-close]')?.click(); return undefined; }
    if (!root.contains(e.target)) return undefined;
    if (e.target.closest('[data-cheers]')) { sfx.tap(); sheet(`<h2>Cheer for ${esc(pal.n)}</h2>${cheersHTML()}<div class="sheet-actions"><button class="btn-chunky" data-close>Close</button></div>`, { cls: 'dz-cheer-sheet' }); }
    if (e.target.closest('[data-force]')) { sfx.tap(); G.act('force'); }
    return undefined;
  };
  document.addEventListener('click', click);

  // ---------- another game together ----------
  offs.push(R.on('again', () => { const b = final && $('[data-again]', root); if (b) { b.textContent = `${pal.n} wants more!`; b.classList.add('dz-more'); sfx.correct(); } }));
  function rematch() {
    sfx.tap();
    if (R.role === 'friend') { G.act('again'); const b = $('[data-again]', root); if (b) { b.disabled = true; b.textContent = `Asked ${pal.n}!`; } return; }
    go(G.S.g === 'rush' ? 'coopRush' : 'coopCatch', { room: R, len: R.pick.len, fresh: true });
  }
  function end() {
    if (ended) return;
    ended = true;
    offs.forEach((f) => f());
    clearInterval(timer); clearTimeout(gaveUp); hide();
    document.removeEventListener('click', click);
    document.querySelectorAll('.dz-burst, .dz-spark').forEach((x) => x.remove());
  }
  queueMicrotask(look);

  return {
    card, spark, rematch, end, result,
    quiet: () => { quiet(); },
    // My own answer, right now: true when it was right, so the big moment doesn't ring twice.
    mine(v, c) {
      if (!live()) return false;
      const ok = parseInt(v, 10) === c.answer;
      ok ? sfx.correct() : sfx.wrong();
      if (ok && G.S.q.dbl) waitHalf();
      return true;
    },
    backup(v, ms, c, clear) {
      if (!live() || G.S.a[G.me]) return;
      const ok = parseInt(v, 10) === c.answer, dbl = G.S.q.dbl;
      ok ? sfx.correct() : sfx.close();
      clear('');
      backed(ok, dbl);
      G.act('answer', { v, ms });
    },
    // One half of a double hit is in.
    both() {
      if (!live()) return;
      const mine = G.mine(curOf(G.S));
      if (!G.S.a[G.me]) say('dbl', mine ? me : pal, 'Double hit!', `${brief(pal.n)} did it. Now you!`);
    },
    // Back after a drop, on a card that is already half answered.
    again() {
      if (!live() || !G.S.a[G.me]) return;
      if (G.mine(curOf(G.S))) waitHalf(); else backed(G.S.a[G.me].ok, G.S.q.dbl);
    },
    // My own miss: the band says so, whatever it said before.
    oops() { if (live()) say('mine', me, 'Your turn!', 'Learn it, then type it'); },
    learning() {
      if (!live()) return;
      say('theirs', pal, turnOf(pal.n), 'Learning this one');
      show(`<div class="dz-wait">${uiImg('kaizo-think', 'dz-think')}<p><b>${esc(pal.n)} is learning it</b><span>One more try${DOTS}</span></p></div><p class="dz-cheer-h">Cheer for ${esc(pal.n)}!</p>${cheersHTML()}`);
    },
    ready() { if (live()) { sec.classList.add('dz-dbl'); say('dbl', me, 'You’re ready!'); show(`<div class="dz-wait">${ico('icons/hourglass', 64)}<p><b>Almost time</b><span>Waiting for ${esc(pal.n)}${DOTS}</span></p></div>`); } },
    blocks: () => live() && (!panel.hidden || !!away),
    over(last) { final = last; quiet(); look(); },
    results() {
      root.addEventListener('click', (e) => {
        if (e.target.closest('[data-home]')) { sfx.tap(); end(); R.game?.end(); R.close(); go('coop'); }
        else if (e.target.closest('[data-again]')) rematch();
      });
    },
  };
}
