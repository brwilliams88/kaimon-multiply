// Times Two: Catch Party. Two players take turns, a few cards each. Each player's cards
// come from their own fact levels, and their own tricky ("stretch") cards bring the rarer
// Kaimon. Right answers from either player fill one Team Power bar; when it's full, the
// next card is a rare one and the partner jumps in beside the thrower for a Team Throw.
// Every reward comes from answering.
//
// This is only the screen. The rules are in core/catchGame.js. It draws from G.S, sends
// every tap to G.act() and plays the step that comes back, on one device or on two
// (core/duoPlay.js; the extra pieces for two devices are in duoStage.js).
import { active } from '../core/store.js';
import { TYPES, byId } from '../data/creatures.js';
import { creatureArt, shinyStar } from '../core/art.js';
import { cardFor, askWords, tellWords, factText } from '../core/facts.js';
import { regionByKey, currentLand } from '../core/lands.js';
import { eqHTML, eqFit } from './equation.js';
import { syncNow } from '../core/sync.js';
import { ballForStreak, BALLS, dexState, partnerOf } from '../core/game.js';
import { powerFor, powerLabel } from '../core/battle.js';
import { sfx, setSound, unlock } from '../core/sound.js';
import { trainerImg } from './avatars.js';
import { startMusic } from '../core/music.js';
import { lessonHTML } from './trickArt.js';
import { ballIcon } from './home.js';
import { ballSrc, sceneSrc, cssUrl, sceneKey, fxSrc, typeIcon, itemImg, trainerFace, trainerBody, uiSrc } from '../core/assets.js';
import { fxImg, glowBall } from './moments.js';
import { heroHTML, holdSpin, warmSpin } from './heroSpin.js';
import { quick } from '../core/prefs.js';
import { $, on, esc, num, signText, sheet, wait, toast, soundButton, reducedMotion, setFlame, say, wirePad, guideKeys } from './dom.js';
import {
  playerFor, CATCH_LENGTHS, gamesWith, friendLevel, nextFriendLevel,
} from '../core/coop.js';
import { catchGame, isHere } from '../core/catchGame.js';
import { localGame, hostGame, friendGame } from '../core/duoPlay.js';
import { stepGone } from '../core/duoGate.js';
import { duoStage } from './duoStage.js';
import { handoff, tagLines, teamPatchHTML, faceOf } from './coop.js';
import { prizeHTML } from './shareTwo.js';
import { shareWords } from '../core/fairshare.js';
import { packHTML, packCatchHTML, animatePack } from './fairShare.js';
import { turnBar } from './turnBar.js';

// Drawn, not typed: a typed star's outline has ragged points.
const STAR = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 6 L29.4 17.4 L41.9 19 L32.7 27.6 L35.1 40 L24 33.9 L12.9 40 L15.3 27.6 L6.1 19 L18.6 17.4 Z"/></svg>';

const DEL = '<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M11 3h15.5A3.5 3.5 0 0 1 30 6.5v11a3.5 3.5 0 0 1-3.5 3.5H11a2.4 2.4 0 0 1-1.9-.9L2.6 12l6.5-8.1A2.4 2.4 0 0 1 11 3z" fill="currentColor"/><path d="M15.5 8.2l7.6 7.6m0-7.6l-7.6 7.6" stroke="#fff" stroke-width="2.9" stroke-linecap="round"/></svg>';
const GO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 L10 17.5 L19 7" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// room: the open room of a two-device game (core/duo.js).
export function renderCoopCatch(root, go, { partner, len = 'normal', room = null } = {}) {
  const host = active(); // the trainer signed in here, on either device
  const far = room?.role === 'friend';
  let G;
  if (far) G = friendGame(room, host);
  else {
    const A = playerFor(host, { k: 'host' }, 'l');
    const B = room ? playerFor(host, { k: 'far', id: room.friend.who, n: room.friend.n, look: room.friend.look }, 'r') : partner && partner.k !== 'far' && playerFor(host, partner, 'r');
    if (!A || !B || !CATCH_LENGTHS[len]) { queueMicrotask(() => go('coop')); return; }
    const E = catchGame({ host, A, B, len, land: currentLand(host), duo: !!room }); // both players answer cards from the host's land
    G = room ? hostGame(E, room) : localGame(E);
  }
  setSound(host.settings.sound);
  unlock();
  const [A, B] = G.players, players = G.players;
  const L = CATCH_LENGTHS[G.S.len], land = G.S.land, FULL = G.S.full;
  const T = { phase: 'ask', input: '', due: 0 }; // what this screen is doing right now
  for (const k of Object.keys(BALLS)) for (const o of [false, true]) new Image().src = ballSrc(k, o);

  root.innerHTML = `
    <section class="screen play v2 coop-play tt-l">
      <header class="play-top tt-hud">
        <button class="icon-btn" data-exit aria-label="Stop playing"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 L18 18 M18 6 L6 18" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></button>
        <span class="tt-hud-p tt-hud-l" data-side="l">${faceOf(A.look, 'l')}<span class="tt-pips" aria-hidden="true"></span></span>
        <div class="tt-power" role="img" aria-label="Team Power">
          <span class="tt-power-top"><b class="tt-pts">0</b><small>team points</small><div class="streak" data-tier="0" aria-live="polite" title="Team streak"><span class="streak-flame" aria-hidden="true"><svg viewBox="0 0 24 24"><path class="fl-out" d="M12 1.8c.9 3.2-1.2 5-2.7 6.8C7.7 10.5 6.6 12.3 6.6 14.6a5.4 5.4 0 0 0 10.8 0c0-2.9-1.5-4.8-2.6-6.2-.3 1.6-1.1 2.5-2.1 3 .5-3.1-.1-6.5-.7-9.6z" stroke="#14213D" stroke-width="1.5" stroke-linejoin="round"/><path class="fl-in" d="M12.1 10.6c.4 1.7-.6 2.6-1.3 3.5-.5.6-.9 1.3-.9 2.1a2.2 2.2 0 0 0 4.4 0c0-1.3-.7-2.1-1.2-2.8-.2.7-.5 1-1 1.2.2-1.4 0-2.7 0-4z"/></svg></span><span class="streak-num">0</span></div><img class="tt-streak-ball" alt="" hidden></span>
          <span class="tt-power-bar"><span class="tt-power-fill"></span></span>
        </div>
        <span class="tt-hud-p tt-hud-r" data-side="r">${faceOf(B.look, 'r')}<span class="tt-pips" aria-hidden="true"></span></span>
        ${soundButton(host.settings.sound)}
      </header>
      <div class="play-body">
        <div class="stage">
          <div class="deck" aria-hidden="true"><i></i><i></i></div>
          <div class="done-pile" aria-hidden="true" data-n="0"><i></i><i></i><i></i></div>
          <div class="card3d"><div class="card-inner">
            <div class="face front"></div>
            <div class="face back"></div>
          </div></div>
        </div>
        <div class="pad-wrap">
          <div class="answer" aria-live="polite"><span class="answer-val empty" data-ph="?"></span><span class="answer-hint"></span><span class="power-strip" aria-hidden="true"><span class="power-fill"></span></span></div>
          <div class="pad" role="group" aria-label="Number pad">
            ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<button class="key" data-k="${d}">${d}</button>`).join('')}
            <button class="key key-del" data-k="del" aria-label="Delete">${DEL}</button>
            <button class="key" data-k="0">0</button>
            <button class="key key-go" data-k="go" aria-label="Check answer">${GO}</button>
          </div>
        </div>
      </div>
    </section>`;
  const sec = root.querySelector('.coop-play');
  const el = {
    inner: $('.card-inner', root), front: $('.front', root), back: $('.back', root), val: $('.answer-val', root), hint: $('.answer-hint', root),
    streak: $('.streak-num', root), stage: $('.stage', root), pts: $('.tt-pts', root), fill: $('.tt-power-fill', root), donePile: $('.done-pile', root),
  };
  const me = () => players[G.S.cur];
  const other = () => players[1 - G.S.cur];
  const myTurn = () => G.mine(G.S.cur);
  const bar = turnBar(root, sec, players);
  const duo = G.duo ? duoStage(G, { root, sec, bar, go, meter: '.tt-power-bar', redraw: resume, stop: (to) => leave(to), rewind: () => { T.shownAt = performance.now(); } }) : null;

  function setInput(v) { T.input = v; root.querySelectorAll('.answer-val').forEach((x) => { x.textContent = v || ''; x.classList.toggle('empty', !v); }); guideKeys(root, T.phase === 'learn' ? T.mustType : null, v || ''); }
  let flipTimer = 0;
  function flip(toBack, ...extra) {
    clearTimeout(flipTimer);
    if (toBack) el.inner.classList.add('flipped', ...extra); else el.inner.classList.remove('flipped', 'wrong');
    flipTimer = setTimeout(() => el.inner.classList.toggle('back-up', toBack), 60);
  }
  function drawHud() {
    const pl = me(), S = G.S;
    sec.classList.toggle('tt-l', pl.side === 'l');
    sec.classList.toggle('tt-r', pl.side === 'r');
    bar.turn(pl);
    bar.segs(S.card, L.cards);
    if (!G.duo) bar.solo(pl, `Card ${Math.min(S.card + 1, L.cards)} of ${L.cards}`);
    root.querySelectorAll('.tt-hud-p').forEach((x) => x.classList.toggle('on', x.dataset.side === pl.side));
    sec.querySelector('.tt-power').setAttribute('aria-label', `${pl.n}'s turn, card ${Math.min(S.card + 1, L.cards)} of ${L.cards}. Team Power.`);
    el.pts.textContent = S.pts.toLocaleString();
    el.fill.style.transform = `scaleX(${Math.min(1, S.power / FULL)})`;
    el.fill.parentElement.classList.toggle('full', S.power >= FULL);
    el.streak.textContent = S.streak;
    const box = el.streak.closest('.streak');
    box.classList.toggle('hot', S.streak >= 3);
    setFlame(box, S.streak);
    // A hot streak throws a better ball (5 in a row: Super, 10: Mega), same as solo play.
    const sb = root.querySelector('.tt-streak-ball'), kind = ballForStreak(host, S.streak);
    sb.hidden = kind === 'capture';
    if (kind !== 'capture') { sb.src = ballSrc(kind, false); sb.title = `${BALLS[kind]?.name || 'Better ball'} for the next throw`; }
  }

  // ---------- what to show next ----------
  // With two devices a step can come in while the last one is still playing: hurry it
  // along, then show the next one. On one device every step starts right away.
  let chain = Promise.resolve();
  const SHOW = { card: showCard, right: showRight, miss: showMiss, typed: () => { T.phase = 'done'; advance(); }, hand: () => { showHand(); }, over: finish, solo: resume, full: resume, wait: () => { duo?.both(); }, meter: () => { drawHud(); duo?.spark(G.S.bk.by); } };
  G.onStep((k) => {
    if (!G.duo || k === 'meter' || k === 'wait') return SHOW[k]?.();
    T.skip = true; T.wake?.(); T.due++;
    chain = chain.then(() => { T.due--; return stepGone(k, G.S) ? undefined : SHOW[k]?.(); }).catch((e) => console.warn('step', k, e));
  });

  // ---------- a card ----------
  function showCard() {
    const S = G.S, q = S.q, pl = me();
    T.ho?.close();
    if (far) dealIn();
    T.early = false; T.skip = false;
    T.shown = cardFor(q.f); T.n = q.n;
    G.shown();
    const at = T.shown.table;
    const species = T.species = byId(q.sp);
    const mine = pl.prof && isHere(pl) && myTurn();
    const region = regionByKey(at);
    const t = TYPES[region.type];
    root.style.setProperty('--rc', t.color); root.style.setProperty('--rl', t.light); root.style.setProperty('--ri', t.ink);
    root.style.setProperty('--scene', cssUrl(sceneSrc(sceneKey({ table: at }))));
    const known = mine && dexState(pl.prof, species.id) === 'caught';
    const rare = species.rarity === 'rare';
    el.front.innerHTML = `
      <div class="card-head"><span class="chip wild-chip">${q.team ? '<strong>Team Throw!</strong> A rare one' : q.still ? `<strong>${esc(species.name)}</strong> is still here!` : `${q.pack ? 'A pack of' : 'Wild'} <strong>${esc(species.name)}</strong>${!known && mine ? ' <span class="wild-new">New!</span>' : ''}`}</span><span class="chip card-type">${typeIcon(region.type)}${t.name}</span></div>
      <div class="qplate" style="${eqFit(T.shown)}">${eqHTML(T.shown)}<span class="power-strip" aria-hidden="true"><span class="power-fill"></span></span></div>
      ${q.pack ? packHTML(species, T.shown) : `<div class="card-wild${q.team ? ' tt-teamcard' : ''}"><div class="wild-art">${q.team ? fxImg('shiny-ring', 'tt-rare-ring') : ''}${creatureArt(species)}<span class="wild-lv">Lv ${num(q.lv)}</span></div>${rare && !q.team ? '<span class="tt-rare-tag">Rare!</span>' : ''}</div>`}
      <span class="tt-name-tag">${esc(pl.n)}</span>`;
    el.front.classList.remove('catching', 'has-belt');
    el.front.classList.toggle('has-pack', q.pack);
    if (el.inner.classList.contains('flipped')) flip(false);
    el.back.innerHTML = '';
    warmSpin(q.pack ? 'split' : q.team ? 'mega' : ballForStreak(host, S.streak + 1));
    setInput('');
    el.hint.textContent = '';
    T.phase = 'ask';
    T.mustType = null; guideKeys(root, null);
    T.shownAt = performance.now();
    say(`${pl.n}. ${q.pack ? shareWords(T.shown) : askWords(T.shown)}`);
    el.stage.dataset.left = Math.max(0, Math.min(2, L.cards - S.card - 1));
    drawHud();
    duo?.card();
    runPower();
    flushKeys();
  }
  function runPower() {
    cancelAnimationFrame(T.raf);
    const fill = $('.front .power-fill', root);
    let cls = '';
    const tick = () => {
      if (T.phase !== 'ask' || !fill?.isConnected) return;
      const pw = powerFor(performance.now() - T.shownAt);
      const c = pw >= 0.9 ? 'power-fill max' : pw >= 0.6 ? 'power-fill hi' : 'power-fill';
      if (c !== cls) fill.className = cls = c;
      fill.style.transform = `scaleX(${Math.round(pw * 400) / 400})`;
      T.raf = requestAnimationFrame(tick);
    };
    tick();
  }

  // ---------- answering ----------
  function submit() {
    if (T.phase === 'learn') return checkRetype();
    if (T.phase !== 'ask' || !T.input) return;
    const v = T.input, ms = performance.now() - T.shownAt;
    if (!myTurn()) return duo.backup(v, ms, T.shown, setInput);
    T.phase = 'result';
    T.skip = false;
    T.answeredAt = performance.now();
    cancelAnimationFrame(T.raf);
    if (G.duo) T.early = duo.mine(v, T.shown); // right or wrong shows at once; the throw waits for the host
    G.act('answer', { v, ms });
  }
  async function showRight() {
    if (T.n !== G.S.q.n) showCard();
    const S = G.S, r = S.r, pl = me(), region = regionByKey(T.shown.table), team = r.team, res = r.caught ? G.saw() : null;
    T.phase = 'result';
    if (G.duo) { T.skip = false; T.answeredAt = performance.now(); cancelAnimationFrame(T.raf); duo.quiet(); duo.result(S.q.dbl && !team, !!T.input && !myTurn()); if (el.inner.classList.contains('flipped')) flip(false); }
    if (!T.early) sfx.correct();
    if (r.pack) return fairShare(pl, region, r, res);
    const { ball, pw, fast, gained } = r;
    drawHud();
    say(`Right! ${tellWords(T.shown)}.`);
    el.front.classList.add('catching');
    el.front.innerHTML = `
      <div class="card-head"><span class="chip">${esc(region.name)}</span><span class="head-tags">${fast ? '<span class="chip card-type fast">Fast</span>' : ''}<span class="chip xp-chip">+${num(gained)}</span></span></div>
      <div class="qplate done" style="${eqFit(T.shown, { done: true })}">${eqHTML(T.shown, { done: true })}</div>
      <div class="catch-zone${glowBall(ball) ? ' ball-glow' : ''}${team ? ' tt-team-zone' : ''}">
        <div class="catch-art">${res?.isNew && pl.k !== 'pal' ? fxImg('badge-burst', 'catch-halo') : ''}${creatureArt(T.species, { shiny: res?.shiny })}</div>
        ${team ? `<div class="tt-buddy" aria-hidden="true">${trainerImg(other().look || null, 'won')}</div>` : ''}
        <div class="catch-thrower" aria-hidden="true">${trainerImg(pl.look || null, 'throw')}</div>
        <img class="catch-fx beam" src="${fxSrc('capture-beam')}" alt="" aria-hidden="true">
        <img class="catch-fx swirl" src="${fxSrc('capture-swirl')}" alt="" aria-hidden="true">
        <img class="catch-fx burst" src="${fxSrc('capture-burst')}" alt="" aria-hidden="true">
        <div class="throw-ball">${glowBall(ball) ? fxImg('shiny-ring', 'ball-aura') : ''}${heroHTML(ball, 'ball-svg ball-img', true)}</div>
      </div>
      <p class="catch-msg" aria-live="polite">${team ? `Team Throw! ${esc(pl.n)} and ${esc(other().n)}!` : `${powerLabel(pw)} throw! ${BALLS[ball].name}!`}</p>`;
    await animateCatch(r, res, pw, ball);
    T.phase = 'done';
    const q = quick(host);
    await rest(r.caught ? (res?.isNew ? (q ? 1100 : 1900) : (q ? 600 : 1100)) : (q ? 500 : 850));
    if (T.phase === 'done') advance();
  }
  // A miss: the wild one runs off, the card turns over and shows the trick. Whose turn it is
  // types the answer to go on; on two devices the other one watches. again: only draw it.
  async function showMiss(again = false) {
    if (T.n !== G.S.q.n) showCard();
    const ans = T.shown.answer, mine = myTurn();
    if (G.duo) { T.phase = 'result'; T.skip = false; cancelAnimationFrame(T.raf); duo.quiet(); }
    if (!again) {
      if (!T.early) sfx.wrong();
      drawHud();
      const wild = el.front.querySelector('.card-wild');
      if (wild) {
        wild.classList.add('flee');
        const line = el.front.querySelector('.wild-chip');
        if (line) line.innerHTML = `Oh no! <strong>${esc(T.species.name)}</strong> ran away!`;
        setTimeout(() => sfx.escape(), 380);
        await nap(reducedMotion() ? 150 : 1000);
      }
    }
    el.back.innerHTML = `
        <div class="card-head"><span class="chip">Not quite</span></div>
        <div class="card-q answer-reveal" style="${eqFit(T.shown, { done: true })}">${eqHTML(T.shown, { done: true })}</div>
        <div class="hint-scroll">${lessonHTML(me().prof || host, T.shown)}<span class="hint-teacher" aria-hidden="true">${trainerBody('teacher-k', 'point')}</span></div>
        ${mine ? `<div class="retype"><span class="learn-teacher">${trainerFace('teacher-k')}</span><span class="retype-label">Type it to keep going</span><span class="answer-val empty" data-ph="${num(ans)}"></span></div>` : ''}`;
    flip(true, 'wrong');
    if (!mine) { T.phase = 'watch'; setInput(''); duo.learning(); return; }
    duo?.oops();
    T.phase = 'learn';
    T.mustType = ans;
    say(`Not quite. ${tellWords(T.shown)}. Type ${ans} to keep going.`);
    setInput('');
    el.val.dataset.ph = `Type ${ans}`;
  }
  // Fair Share: the right answer deals the berries out, and the pack always joins.
  async function fairShare(pl, region, { fast, gained }, res) {
    const sp = T.species;
    drawHud();
    say(`Right! ${tellWords(T.shown)}.`);
    el.front.classList.add('catching');
    el.front.innerHTML = `
      <div class="card-head"><span class="chip">${esc(region.name)}</span><span class="head-tags">${fast ? '<span class="chip card-type fast">Fast</span>' : ''}<span class="chip xp-chip">+${num(gained)}</span></span></div>
      <div class="qplate done" style="${eqFit(T.shown, { done: true })}">${eqHTML(T.shown, { done: true })}</div>
      <div class="catch-zone fair absorbed">
        <div class="catch-art">${res?.isNew && pl.k !== 'pal' ? fxImg('badge-burst', 'catch-halo') : ''}${creatureArt(sp, { shiny: res?.shiny })}</div>
        ${packCatchHTML(sp, T.shown)}
      </div>
      <p class="catch-msg" aria-live="polite">${num(T.shown.answer)} each. Fair share!</p>`;
    const zone = $('.catch-zone', el.front), msg = $('.catch-msg', el.front), q = quick(host);
    await animatePack(zone, { nap, quick: q, sfx });
    T.wake = null;
    zone.querySelector('.pack-share')?.remove();
    zone.classList.remove('absorbed');
    zone.classList.add('caught');
    const isNew = res?.isNew && pl.k !== 'pal';
    isNew ? sfx.newCatch() : sfx.caught();
    msg.innerHTML = `The pack joins ${esc(pl.n)}!${isNew ? ' <span class="catch-xp">New!</span>' : ''}`;
    if (res?.shiny) msg.insertAdjacentHTML('beforeend', `<span class="tags"><span class="new-tag shiny-tag">${shinyStar()}Shiny!</span></span>`);
    T.phase = 'done';
    await rest(isNew ? (q ? 1100 : 1900) : (q ? 600 : 1100));
    if (T.phase === 'done') advance();
  }

  function checkRetype() {
    if (parseInt(T.input, 10) === T.mustType) { sfx.tap(); if (G.duo) T.phase = 'result'; G.act('typed'); }
    else { setInput(''); sfx.wrong(); }
  }
  // The pause after a throw. The friend's device doesn't need it: the host's says when.
  const rest = (ms) => (far ? Promise.resolve() : wait(ms));
  const nap = (ms) => new Promise((res) => { if (T.skip || T.due) return res(); const t = setTimeout(res, ms); T.wake = () => { clearTimeout(t); res(); }; });
  async function animateCatch(roll, result, pw, ball) {
    const zone = $('.catch-zone', el.front), msg = $('.catch-msg', el.front);
    const ballEl = $('.throw-ball img.ball-img', zone), spin = holdSpin($('.throw-ball .sp3', zone));
    const q = quick(host);
    const shakes = q ? Math.min(roll.shakes, 1) : roll.shakes;
    zone.classList.toggle('quick', q);
    await nap(30);
    zone.classList.add('trainer-in');
    await nap(q ? 200 : 320);
    sfx.throw();
    // One turn in 3D on the way (see play.js). The right player throws the other way.
    zone.style.setProperty('--spin', (G.S.cur ? '' : '-') + (spin.ready ? 14 : 360 + Math.round(pw * 540)) + 'deg');
    zone.classList.toggle('spun', spin.ready);
    zone.classList.add('thrown');
    if (spin.ready) spin.turn({ turns: G.S.cur ? -1 : 1, ms: q ? 260 : 380 });
    await nap(q ? 300 : 420);
    spin.end();
    if (ballEl) ballEl.src = ballSrc(ball, true);
    zone.classList.add('absorbed');
    await nap(q ? 120 : 220);
    if (ballEl) ballEl.src = ballSrc(ball);
    zone.classList.add('shut', 'trainer-out');
    for (let i = 0; i < shakes; i++) { await nap(q ? 200 : 260); sfx.wobble(); zone.classList.toggle('wob'); }
    await nap(shakes ? (q ? 140 : 220) : 120);
    T.wake = null;
    const s = T.species;
    if (roll.caught) {
      zone.classList.add('caught');
      if (result?.isNew && me().k !== 'pal') { sfx.newCatch(); msg.innerHTML = `${esc(me().n)} caught ${esc(s.name)}! <span class="catch-xp">New!</span>`; }
      else { sfx.caught(); msg.innerHTML = `${esc(me().n)} caught ${esc(s.name)}!${G.S.r?.team ? ' <span class="catch-xp">For both of you!</span>' : ''}`; }
      if (result?.shiny) msg.insertAdjacentHTML('beforeend', `<span class="tags"><span class="new-tag shiny-tag">${shinyStar()}Shiny!</span></span>`);
    } else {
      if (ballEl) ballEl.src = ballSrc(ball, true);
      zone.classList.add('escaped');
      sfx.escape();
      msg.textContent = roll.shakes === 2 ? 'Argh! So close! The answer still counts.' : 'It broke free! The answer still counts.';
    }
  }

  // The next card slides in where the last one left.
  function dealIn() {
    const card = root.querySelector('.card3d');
    if (card) {
      el.inner.classList.add('no-anim');
      el.inner.classList.remove('flipped', 'wrong', 'back-up');
      void el.inner.offsetWidth;
      el.inner.classList.remove('no-anim');
      card.classList.remove('card-out');
      if (!reducedMotion()) { card.classList.remove('card-in'); void card.offsetWidth; card.classList.add('card-in'); }
    }
    el.donePile.dataset.n = Math.min(3, far ? G.S.card : G.S.card + 1);
  }
  async function advance() {
    if (T.phase !== 'done' || far) return; // the host's device says when the next card comes
    T.phase = 'moving';
    const card = root.querySelector('.card3d');
    if (card && !reducedMotion()) { card.classList.add('card-out'); await wait(quick(host) ? 180 : 260); }
    dealIn();
    G.act('next');
  }

  // ---------- turns ----------
  async function showHand() {
    T.phase = 'handoff';
    drawHud(); duo?.quiet();
    const was = me(), to = players[G.S.to];
    T.ho = handoff(root, { from: was, to, said: G.duo ? tagLines(was, to, G.S.q.n) : null, sub: G.S.last ? '<b>Last turn!</b> Finish strong!' : '', watch: !G.mine(G.S.to) });
    if (await T.ho) G.act('go');
  }

  // ---------- results ----------
  function finish() {
    T.phase = 'over';
    const S = G.S, fin = G.fin, { goals, stars } = S.fin;
    const crate = fin.crate, newRecord = fin.record;
    duo?.over(true);
    syncNow();
    const high = (pl) => {
      if (pl.first) return `${factText(pl.first)} right for the first time!`;
      if (pl.rare) return `caught the rare ${byId(pl.rare).name}!`;
      if (pl.best >= 5) return `${num(pl.best)} right in a row!`;
      if (pl.backs >= 3) return `backed up ${num(pl.backs)} times!`;
      if (pl.caught) return `caught ${num(pl.caught)} Kaimon`;
      return `${num(pl.right)} card${pl.right === 1 ? '' : 's'} right. Keep going!`;
    };
    const uniq = [];
    for (const c of S.catches) if (!uniq.some((x) => x.id === c.id)) uniq.push(c);
    const pal = far ? A : B, n = gamesWith(host, pal.id);
    const fl = friendLevel(n), nx = nextFriendLevel(n);
    const buddy = partnerOf(host);
    const party = stars >= 2;
    // Two devices: which ones are in this trainer's Kaidex, and which in the friend's. A
    // Team Throw catch is in both.
    const caughtBy = (i) => {
      const pl = players[i], each = S.catches.filter((c) => c.team || c.by === pl.side), kinds = [];
      // The same one three times is one picture with a 3 on it.
      for (const c of each) { const k = kinds.find((x) => x.id === c.id && !x.team === !c.team && !x.shiny === !c.shiny); if (k) k.n++; else kinds.push({ ...c, n: 1 }); }
      return `<section class="res-card res-sec dz-caught${i === G.me ? ' mine' : ''}">
              <h2 class="res-h">${faceOf(pl.look, pl.side + ' sm')}${i === G.me ? 'You' : esc(pl.n)} caught<span class="res-count">${num(each.length)}</span></h2>
              ${each.length ? `<div class="res-catches">${kinds.map((c, k) => { const s = byId(c.id); return `<div class="res-catch${c.team ? ' new' : ''}" style="--i:${k}">${creatureArt(s, { shiny: c.shiny })}<span${s.name.length > 10 ? ' class="long"' : ''}>${esc(s.name)}</span>${c.team ? '<em>Team!</em>' : ''}${c.n > 1 ? `<b class="tt-many" aria-label="${num(c.n)} of them">×${num(c.n)}</b>` : ''}</div>`; }).join('')}</div>` : '<p class="res-empty"><span>None this time. Fast answers throw harder!</span></p>'}
            </section>`;
    };
    root.innerHTML = `
      <section class="screen coop-res">
        <div class="tt-res-top">
          <div class="tt-res-hero" aria-hidden="true"><img class="tt-res-burst" src="${uiSrc('tt-burst')}" alt="" draggable="false"><span class="tt-res-kid l">${trainerImg(A.look || null, 'won')}</span><span class="tt-res-kid r">${trainerImg(B.look || null, 'won')}</span></div>
          <div>
            <h1 class="screen-title">${party ? 'Great teamwork!' : 'Nice teamwork!'}</h1>
            <div class="tt-stars" role="img" aria-label="${num(stars)} of 3 stars">${[0, 1, 2].map((i) => `<span class="${i < stars ? 'on' : ''}" style="--i:${i}">${STAR}</span>`).join('')}</div>
          </div>
        </div>
        <div class="tt-res-grid">
          <div class="tt-res-col">
            <div class="res-card tt-res-pts"><span><b>${num(S.pts).toLocaleString()}</b><small>team points</small></span>${newRecord ? '<em class="tt-newrec">New team record!</em>' : `<small class="tt-rec-was">Team record: ${num(fin.was).toLocaleString()}</small>`}</div>
            ${prizeHTML({ ...A, ...S.fin.pl[0] }, { ...B, ...S.fin.pl[1] }, land)}
            <ul class="res-card tt-goals">${goals.map((g) => `<li class="${g.ok ? 'ok' : ''}"><span aria-hidden="true">${STAR}</span>${esc(g.text)}</li>`).join('')}</ul>
            <div class="res-card tt-highs">
              ${players.map((pl, i) => `<p>${faceOf(pl.look, pl.side + ' sm')}<span><b>${esc(pl.n)}</b>: ${signText(high(S.fin.pl[i]))}</span></p>`).join('')}
            </div>${G.duo ? caughtBy(1 - G.me) : ''}
          </div>
          <div class="tt-res-col">
            ${G.duo ? caughtBy(G.me) : `<section class="res-card res-sec">
              <h2 class="res-h">${ballIcon('capture')}Caught together<span class="res-count">${num(S.catches.length)}</span></h2>
              ${uniq.length ? `<div class="res-catches">${uniq.map((c, i) => { const s = byId(c.id); return `<div class="res-catch${c.team ? ' new' : ''}" style="--i:${i}">${creatureArt(s, { shiny: c.shiny })}<span${s.name.length > 10 ? ' class="long"' : ''}>${esc(s.name)}</span>${c.team ? '<em>Team!</em>' : ''}</div>`; }).join('')}</div>` : '<p class="res-empty"><span>No catches this time. Fast answers throw harder!</span></p>'}
            </section>`}
            <div class="res-card tt-res-more">
              <p>${creatureArt(buddy.species)}<span><b>${esc(buddy.species.name)}</b> got +${num(fin.xp)} XP${buddy.level > fin.lvWas ? ` and reached Lv ${buddy.level}!` : ''}</span></p>
              <p class="tt-friend"><span>${fl ? `<b>${esc(fl)}</b> with ${esc(pal.n)}` : `First game with ${esc(pal.n)}!`}${nx ? ` · ${nx.left} more game${nx.left === 1 ? '' : 's'} to ${nx.name}` : ''}</span></p>
              ${crate ? `<p class="tt-crate">${crate === 'super' ? ballIcon('super') : itemImg('power-snack')}<span><b>Team Crate!</b> You found ${crate === 'super' ? 'a Super Ball' : 'a Power Snack'}.</span></p>` : ''}
            </div>
          </div>
        </div>
        <div class="res-actions">
          <button class="btn-chunky res-home" data-home>Done</button>
          <button class="btn-chunky btn-primary btn-xl res-again" data-again>Play again</button>
        </div>
      </section>`;
    setTimeout(() => (party ? sfx.win() : sfx.levelUp?.()), 250);
    if (host.settings.music !== false) setTimeout(() => startMusic('duet'), 1600);
    // Team points count up.
    const ptsEl = root.querySelector('.tt-res-pts b');
    if (ptsEl && !reducedMotion() && S.pts > 0) {
      const t0 = performance.now(), dur = 1000;
      const step = (now) => { const k = Math.min(1, (now - t0) / dur); ptsEl.textContent = Math.round(S.pts * (1 - Math.pow(1 - k, 3))).toLocaleString(); if (k < 1 && ptsEl.isConnected) requestAnimationFrame(step); };
      ptsEl.textContent = '0'; requestAnimationFrame(step);
    }
    if (G.duo) return duo.results();
    on(root, 'click', '[data-home]', () => go('coop', { step: 'game', partner: { k: B.k, id: B.id, n: B.n, look: B.look }, game: 'catch', len }));
    on(root, 'click', '[data-again]', () => go('coop', { step: 'game', partner: { k: B.k, id: B.id, n: B.n, look: B.look }, game: 'catch', len }));
  }

  // ---------- input ----------
  function typeKey(v, quiet = false) {
    if (!quiet) v === 'del' ? sfx.keyDel() : sfx.key(v);
    if (v === 'del') setInput(T.input.slice(0, -1)); else if (T.input.length < 3) setInput(T.input + v);
    if (T.phase === 'learn' && T.input.length >= String(T.mustType).length) checkRetype();
  }
  T.queued = [];
  function flushKeys() { const q = T.queued; T.queued = []; if (T.phase === 'ask' || T.phase === 'learn') q.forEach((v) => typeKey(v, true)); }
  wirePad(root, (v) => {
    if (duo?.blocks()) return;
    if (T.phase === 'done') { advance(); return; }
    if (T.phase === 'result') { if (!T.skip && performance.now() - (T.answeredAt || 0) > 400) { T.skip = true; T.wake?.(); } return; }
    if (T.phase === 'moving') { if (v !== 'go' && T.queued.length < 3) T.queued.push(v); return; }
    if (v === 'go') return submit();
    if (T.phase !== 'ask' && T.phase !== 'learn') return;
    typeKey(v);
  });
  on(root, 'click', '.card3d', () => { if (T.phase === 'done') advance(); else if (T.phase === 'result' && !T.skip) { T.skip = true; T.wake?.(); } });
  on(root, 'click', '[data-exit]', () => {
    const sh = sheet(`<h2>Stop playing?</h2><p>Your catches and progress are saved.${far ? '' : G.duo ? ` The game ends for ${esc(B.n)} too.` : ''}</p><div class="sheet-actions"><button class="btn-chunky btn-primary" data-stop>Stop</button><button class="btn-chunky" data-close>Keep going</button></div>`);
    sh.el.querySelector('[data-stop]').addEventListener('click', () => {
      sh.close();
      leave();
    });
  });
  function leave(to = 'coop') {
    G.stop(); syncNow();
    if (room) { room.forget?.(); G.end?.(); room.close(); return go(to, to === 'coop' ? { step: 'who' } : {}); }
    go('coop', { step: 'game', partner: { k: B.k, id: B.id, n: B.n, look: B.look } });
  }
  const onKey = (e) => {
    if (!document.body.contains(sec)) { document.removeEventListener('keydown', onKey); return; }
    if (document.querySelector('.sheet-wrap, .tt-handoff')) return;
    if (/^[0-9]$/.test(e.key)) $(`[data-k="${e.key}"]`, root)?.click();
    else if (e.key === 'Backspace') $('[data-k="del"]', root)?.click();
    else if (e.key === 'Enter') { e.preventDefault(); if (T.phase === 'done') advance(); else submit(); }
  };
  document.addEventListener('keydown', onKey);
  // The opening scene: both trainers run in, high-five, one line each, then Start.
  function opening() {
    T.phase = 'intro';
    drawHud();
    T.ho = handoff(root, {
      from: B, to: A, intro: true, title: 'Catch Party!', watch: !G.mine(0),
      said: [[A, 'Let’s catch as many as we can!'], [B, 'Fill the bar for a Team Throw!']],
      button: `Start, ${esc(A.n)}!`,
    });
    T.ho.then((go) => { if (go) { T.phase = 'ask'; G.act('start'); } });
  }
  // Draws whatever the game is up to right now: back after a dropped line, or on alone.
  function resume() {
    const S = G.S;
    T.ho?.close();
    if (S.ph === 'intro') return opening();
    if (S.ph === 'over') return finish();
    if (S.ph === 'hand') return showHand();
    if (S.ph === 'result' || S.ph === 'typed') return drawHud();
    showCard();
    if (S.ph === 'learn') return showMiss(true);
    if (duo && G.duo) duo.again();
    return undefined;
  }
  if (G.S.ph === 'intro') opening(); else resume();
}
