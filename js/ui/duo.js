// Two-device play, before the game: picking one, the code to share, the friend's screen to
// type it in, and meeting up. The rooms and codes are in core/duo.js, the games in
// coopCatch.js and coopRush.js.
import { active } from '../core/store.js';
import { sfx, unlock } from '../core/sound.js';
import { currentLand } from '../core/lands.js';
import { uiImg, uiSrc } from '../core/assets.js';
import { qrSvg } from '../core/qr.js';
import { limitReached } from '../core/playtime.js';
import { savedRun, rushOrder, gymLabel, CATCH_LENGTHS, RUSH_LENGTHS, whoNow } from '../core/coop.js';
import { ABC, CODE_LEN, cleanCode, sayCode, findCode, joinLink, farId, hostRoom, joinRoom, duoOn } from '../core/duo.js';
import { sendTeam } from '../core/duoPlay.js';
import { charLook } from './avatars.js';
import { coopLogo } from './shareTwo.js';
import { faceOf, modesHTML } from './coop.js';
import { withSigns } from './equation.js';
import { $, on, esc, signText, sheet, toast, wait } from './dom.js';

const BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 L8 12 L15 19" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const DEL = '<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M11 3h15.5A3.5 3.5 0 0 1 30 6.5v11a3.5 3.5 0 0 1-3.5 3.5H11a2.4 2.4 0 0 1-1.9-.9L2.6 12l6.5-8.1A2.4 2.4 0 0 1 11 3z" fill="currentColor"/><path d="M15.5 8.2l7.6 7.6m0-7.6l-7.6 7.6" stroke="#fff" stroke-width="2.9" stroke-linecap="round"/></svg>';
const DOTS = '<i class="dz-dots" aria-hidden="true"><b></b><b></b><b></b></i>';
const ico = (name, px, cls = '') => `<img class="dz-ico ${cls}" src="${uiSrc(name)}" alt="" width="${px}" height="${px}" draggable="false">`;
const boxes = (code, cls = '') => `<span class="dz-code ${cls}" aria-label="${esc([...code].join(' ') || 'No letters yet')}">${Array.from({ length: CODE_LEN }, (_, i) => `<i class="${code[i] ? 'on' : i === code.length ? 'now' : ''}${i === 3 ? ' gap' : ''}" aria-hidden="true">${code[i] || ''}</i>`).join('')}</span>`;
export const WHY = {
  none: ['We can’t find that game', 'Check the code with your friend. Codes last 10 minutes, so you may need a new one.'],
  old: ['That code is too old', 'Codes last 10 minutes. Ask your friend for a new one.'],
  full: ['That game is full', 'Two players are in it already. Start one of your own!'],
  ver: ['Time to update', 'Update Kaimon on both devices to play together. Close the app and open it again.'],
  bad: ['Something went wrong', 'Ask your friend to make a new code.'],
  net: ['Can’t reach the internet', 'Check your Wi-Fi and try again.'],
};
// The message that goes with a code. Only the game's own words. With the share sheet the
// link goes along on its own (apps put it after the text), so the text must not have it too.
// A copied message has to be whole, so there the link is in the words.
export const shareText = (code, link = '') => `Play Kaimon Math with me! Tap the link to join my game${link ? `: ${link}` : '.'} Or open Kaimon, tap Times Two or Share Two, then Join a friend, and type ${sayCode(code)}. The code works for 10 minutes.`;

// The one room this device is in. It lives on while the screens change.
let room = null;
const leave = () => { room?.game?.end(); room?.close(); room = null; };
document.addEventListener('visibilitychange', () => { if (room && !room.over) room.show(document.visibilityState === 'visible'); });
addEventListener('online', () => room?.kick());
addEventListener('pagehide', (e) => {
  if (!room || room.over) return;
  // The host's page is going for good (closed or loaded again, not just in the back): the
  // room can't come back, so say goodbye, and the friend hears it right away.
  if (!e.persisted && room.role === 'host') room.close(); else room.show(false);
});
addEventListener('pageshow', (e) => { if (e.persisted && room && !room.over) room.show(true); });
export const inRoom = () => !!room && !room.over;

const LAST = 'kaimon.coop.last';
const lastPick = () => { try { return JSON.parse(localStorage.getItem(LAST) || '{}'); } catch { return {}; } };

export function renderDuo(root, go, { step = 'pick', code = '', back = '' } = {}) {
  const p = active();
  unlock();
  if (!duoOn()) { queueMicrotask(() => { toast('A grown-up turned off Two-device play'); go(p.stats?.answers ? 'coop' : 'home'); }); return; }
  leave();
  for (const n of ['shield', 'star-burst', 'clap', 'thumbs-up', 'hourglass']) new Image().src = uiSrc(`icons/${n}`); // ready before the game needs them
  const land = currentLand(p), me = { n: p.name, look: p.look || null };
  const far = ((r) => (r && r.with.k === 'far' ? r : null))(savedRun(p, land));
  const pick = { game: far ? 'rush' : lastPick().game || 'catch', len: lastPick().len || 'normal' };
  let typed = cleanCode(code), why = null, other = !far, sent = '';
  const face = (x, side) => faceOf(x.look, side + ' big');
  // The friend sees the host's game: Times Two or Share Two, once the host has said which.
  const frame = (html) => {
    root.innerHTML = `<section class="screen coop dz dz-step-${step}">
      <header class="tt-top"><button class="icon-btn back" data-back aria-label="Back">${BACK}</button>${coopLogo(room?.pick?.land || land)}<span class="dz-top-pic" aria-hidden="true">${ico('icons/two-phones', 48)}</span></header>
      ${html}</section>`;
  };
  const tooLate = () => {
    if (!limitReached(p)) return false;
    sheet(`<div class="celebrate"><div class="rest-art">${uiImg('kaizo-sleep')}</div><h2>That's today's Kaimon time for ${esc(p.name)}!</h2><p>Come back tomorrow, or a grown-up can add more time.</p><button class="btn-chunky btn-primary" data-close>Okay</button></div>`);
    return true;
  };

  // ---------- the host: pick a game ----------
  const drawPick = () => (other ? drawGames() : drawKeep());
  const drawGames = () => frame(`<h1 class="tt-h">Pick a game for two</h1>
      <div class="tt-game">${modesHTML({ pick, land })}
      <button class="btn-chunky btn-primary btn-xl dz-get" data-get>${ico('icons/key', 40)}<span>Get a code</span></button>
      ${far ? `<button class="link-btn dz-solo" data-keep>Back to your run with ${esc(whoNow(p, far.with).n)}</button>` : ''}</div>`);
  // A Gym Rush that was started on two devices: this is what "Keep going" on Home means.
  function drawKeep() {
    const F = whoNow(p, far.with), n = esc(F.n);
    pick.game = 'rush'; pick.len = Object.hasOwn(RUSH_LENGTHS, far.len) ? far.len : 'normal';
    frame(`<div class="dz-card dz-keep"><div class="dz-pair">${face(me, 'l')}<span class="dz-star">${ico('icons/star-burst', 56)}</span>${face(F, 'r')}</div>
        <h1 class="tt-h">Keep going with ${n}</h1>
        <p class="dz-next">Gym Rush. Next up: <b>${signText(gymLabel(rushOrder(land)[far.step]))}</b></p>
        <button class="btn-chunky btn-primary btn-xl dz-get" data-get>${ico('icons/key', 40)}<span>Get a code for ${n}</span></button>
        <button class="btn-chunky dz-here" data-solo>Keep playing here</button>
        <p class="dz-fine">Without ${n}, you play both turns.</p></div>
      <button class="link-btn dz-solo" data-other>Pick another game</button>`);
  }

  // ---------- the host: the code ----------
  let clock = 0;
  function openRoom() {
    try { localStorage.setItem(LAST, JSON.stringify(pick)); } catch { /* private mode */ }
    room = hostRoom({ name: p.name, look: charLook(p.look), who: farId(p.id), pick: { g: pick.game, len: pick.len, land }, cleanLook: charLook });
    const R = room;
    R.on('change', () => { if (root.isConnected) drawCode(true); });
    R.on('update', () => { if (root.isConnected) toast(WHY.ver[1].split('. ')[0] + '.', 5000); });
    R.on('line', () => { if (root.isConnected) lineNote(); });
    R.on('peer', (s) => { if (root.isConnected && R.friend && !R.S) { if (s === 'gone') { toast(`${R.friend.n} left`); R.friend = null; R.peer = 'none'; R.renew(); } else drawCode(true); } });
    step = 'code'; drawCode();
    clearInterval(clock);
    clock = setInterval(() => { if (!root.isConnected) return clearInterval(clock); const t = $('.dz-left', root); if (t) t.textContent = left(); return undefined; }, 1000);
  }
  const left = () => { const s = Math.max(0, Math.round((room.until - Date.now()) / 1000)); return s > 60 ? `Good for ${Math.ceil(s / 60)} more minutes` : `Good for ${s} more second${s === 1 ? '' : 's'}`; };
  function lineNote() {
    const w = $('.dz-waiting span', root);
    if (w && room.status === 'open') w.innerHTML = room.line === 'on' ? `Waiting for your friend${DOTS}` : room.line === 'retry' ? 'No internet right now. Trying again' + DOTS : `Opening your game${DOTS}`;
  }
  function drawCode(pop = false) {
    const R = room;
    const what = R.pick.g === 'rush' ? 'Gym Rush' : 'Catch Party';
    if (R.friend) {
      const F = R.friend, run = savedRun(p, land), on2 = R.pick.g === 'rush' && run && run.with.id === F.who;
      frame(`<div class="dz-meet${pop ? ' pop' : ''}"><div class="dz-pair">${face(me, 'l')}<span class="dz-star">${ico('icons/star-burst', 56)}</span>${face(F, 'r')}</div>
        <h1 class="tt-h">${esc(F.n)} is here!</h1>
        <p class="dz-say">${what}${on2 ? `. Keep going: next up ${signText(gymLabel(rushOrder(land)[run.step]))}!` : ''}</p>
        ${R.peer === 'away' ? `<p class="dz-waiting">${ico('icons/hourglass', 40)}<span>Waiting for ${esc(F.n)}${DOTS}</span></p>` : ''}
        <button class="btn-chunky btn-primary btn-xl dz-go" data-play${R.peer === 'away' ? ' disabled' : ''}>Let’s play!</button></div>`);
      if (pop) sfx.special?.();
      return;
    }
    if (R.status === 'old') {
      frame(`<div class="dz-card dz-old">${ico('icons/hourglass', 88)}<h1 class="tt-h">That code ran out</h1><p>Codes last 10 minutes. Get a new one and send it to your friend.</p><button class="btn-chunky btn-primary btn-xl" data-renew>${ico('icons/key', 40)}<span>New code</span></button></div>`);
      return;
    }
    // The big button does it all: the friend taps the link and is in. The code is for a
    // friend who would rather type it.
    frame(`<div class="dz-card dz-share${sent ? ' sent' : ''}">
        <h1 class="tt-h">${sent || 'Invite your friend'}</h1>
        ${sent ? `<p class="dz-waiting in">${ico('icons/hourglass', 40)}<span></span></p>` : ''}
        <button class="btn-chunky ${sent ? '' : 'btn-primary '}btn-xl dz-send" data-share>${ico('icons/plane', sent ? 36 : 56)}<span>${sent ? 'Send again' : 'Send to a friend'}</span></button>
        ${sent ? '' : '<p class="dz-tip">They tap the link and join your game.</p>'}
        <p class="dz-or"><span>or tell them the code</span></p>
        <button class="dz-code-btn" data-copy aria-label="Copy the code">${boxes(R.code, 'big')}</button>
        <p class="dz-left">${left()}</p>
        <p class="dz-steps">In Kaimon: <b>Times Two</b> or <b>Share Two</b>, then <b>Join a friend</b></p>
      </div>
      ${sent ? '' : `<p class="dz-waiting">${ico('icons/hourglass', 40)}<span></span></p>`}
      <details class="dz-qr"><summary>Friend right next to you? Scan this</summary><div class="dz-qr-in">${qrSvg(joinLink(R.code), { label: 'QR code that opens Kaimon with this code' })}<p>Point the other device’s camera at it.</p></div></details>`);
    lineNote();
  }
  async function share() {
    const url = joinLink(room.code), mine = room.code;
    sfx.tap();
    const done = (word) => { if (root.isConnected && room?.code === mine && !room.friend) { sent = word; drawCode(); } };
    if (navigator.share) {
      try { await navigator.share({ text: shareText(mine), url }); return done('Sent!'); } catch (e) { if (e?.name === 'AbortError') return undefined; } // they changed their mind
    }
    return copy(shareText(mine, url), '', () => done('Copied! Paste it to your friend'));
  }
  async function copy(t, ok, then) {
    try { await navigator.clipboard.writeText(t); then ? then() : toast(ok, 3200); } catch {
      sheet(`<h2>Send this to your friend</h2><textarea class="field dz-copy" readonly rows="6">${esc(t)}</textarea><div class="sheet-actions"><button class="btn-chunky btn-primary" data-close>Done</button></div>`).el.querySelector('textarea').select();
    }
  }
  function play() {
    const R = room, F = R.friend, rush = R.pick.g === 'rush', run = rush && savedRun(p, land);
    if (!F || tooLate()) return;
    const start = (fresh) => { clearInterval(clock); go(rush ? 'coopRush' : 'coopCatch', { room: R, len: R.pick.len, fresh }); };
    if (run && run.with.id !== F.who) {
      const sh = sheet(`<h2>Start a new Gym Rush?</h2><p>Your run with ${esc(whoNow(p, run.with).n)} is saved at ${signText(gymLabel(rushOrder(land)[run.step]))}. A new run with ${esc(F.n)} replaces it.</p>
        <div class="sheet-actions"><button class="btn-chunky btn-primary" data-new-run>Start a new run</button><button class="btn-chunky" data-close>Keep it</button></div>`);
      sh.el.querySelector('[data-new-run]').addEventListener('click', () => { sh.close(); start(true); });
      return;
    }
    start(false);
  }

  // ---------- the friend: type the code ----------
  function drawJoin() {
    if (why && back) {
      const n = esc(back);
      return frame(`<div class="dz-card dz-old">${ico('icons/hourglass', 88)}<h1 class="tt-h">${n}’s game is over</h1><p>You keep everything you caught and every answer. Ask ${n} for a new code to play again.</p><button class="btn-chunky btn-primary btn-xl" data-type>${ico('icons/ticket', 40)}<span>Type a new code</span></button></div>`);
    }
    frame(`<div class="dz-card dz-type${why ? ' bad' : ''}">
        <h1 class="tt-h">Type your friend’s code</h1>
        <div class="dz-slots" aria-live="polite">${boxes(typed, 'big')}</div>
        <p class="dz-help">${why ? `<b>${esc(WHY[why][0])}</b> ${esc(WHY[why][1])}` : 'It has 6 letters and numbers.'}</p>
        <div class="dz-keys" role="group" aria-label="Letters and numbers">${[...ABC].map((k) => `<button class="dz-key${/\d/.test(k) ? ' num' : ''}" data-key="${k}">${k}</button>`).join('')}<button class="dz-key del" data-key="del" aria-label="Delete">${DEL}</button></div>
        <button class="link-btn dz-paste" data-paste>Paste the code</button>
      </div>`);
    return undefined;
  }
  function setTyped(c) {
    typed = cleanCode(c);
    const box = $('.dz-slots', root);
    if (box) box.innerHTML = boxes(typed, 'big');
    if (why && typed.length) { why = null; $('.dz-type', root)?.classList.remove('bad'); $('.dz-help', root).textContent = 'It has 6 letters and numbers.'; }
    if (typed.length === CODE_LEN) join();
  }
  const press = (k) => {
    if (step !== 'join' || room) return;
    if (k === 'del') { sfx.keyDel(); return setTyped(typed.slice(0, -1)); }
    if (typed.length >= CODE_LEN) typed = '';
    sfx.key(2 + (ABC.indexOf(k) % 8));
    setTyped(typed + k);
  };
  function join() {
    if (tooLate()) { typed = ''; return drawJoin(); }
    why = null;
    const R = room = joinRoom({ code: typed, name: p.name, look: charLook(p.look), who: farId(p.id), team: sendTeam(p), cleanLook: charLook });
    R.on('change', () => {
      if (step === 'game') return; // the game's own screen says what happened (duoStage.js)
      if (R.status === 'no') { why = R.why; if (['net', 'ver', 'bad'].includes(why)) back = ''; if (room === R) leave(); typed = why === 'net' || why === 'ver' ? typed.slice(0, -1) : ''; if (root.isConnected) { sfx.wrong(); step = 'join'; drawJoin(); } return; }
      if (root.isConnected && step !== 'game') drawIn();
    });
    R.on('peer', (s) => {
      if (!root.isConnected) return;
      if (s === 'gone') { const n = R.host.n; leave(); toast(`${n} closed the game`); step = 'join'; typed = ''; drawJoin(); } else drawIn();
    });
    // The host started a game (or another one in the same room).
    R.on('begin', () => { step = 'game'; go(R.S.g === 'rush' ? 'coopRush' : 'coopCatch', { room: R }); });
    step = 'in'; drawIn();
    return undefined;
  }
  function drawIn() {
    const R = room;
    if (!R || step === 'game') return;
    step = 'in';
    if (!R.host) return frame(`<div class="dz-card dz-look">${ico('icons/key', 88, 'dz-turnkey')}<h1 class="tt-h">Finding your friend${DOTS}</h1><div class="dz-slots">${boxes(R.code, 'big')}</div></div>`);
    const L = R.pick?.g === 'rush' ? RUSH_LENGTHS[R.pick.len] : CATCH_LENGTHS[R.pick?.len];
    frame(`<div class="dz-meet pop"><div class="dz-pair">${face(R.host, 'l')}<span class="dz-star">${ico('icons/star-burst', 56)}</span>${face(me, 'r')}</div>
      <h1 class="tt-h">You’re in!</h1>
      <p class="dz-say">${withSigns(`${esc(R.host.n)} picked ${R.pick?.g === 'rush' ? 'Gym Rush' : 'Catch Party'}${R.pick?.land === 'div' ? ' in Dividia' : ''}`)}${L && R.pick.g !== 'rush' ? `, about ${L.mins} minutes` : ''}.</p>
      <p class="dz-waiting">${ico('icons/hourglass', 40)}<span>${R.peer === 'away' || R.line !== 'on' ? 'Waiting for' : 'Starting soon with'} ${esc(R.host.n)}${DOTS}</span></p></div>`);
    return undefined;
  }

  // ---------- taps ----------
  on(root, 'click', '[data-other]', () => { sfx.tap(); other = true; pick.game = 'catch'; pick.len = 'normal'; drawPick(); });
  on(root, 'click', '[data-keep]', () => { sfx.tap(); other = false; drawPick(); });
  on(root, 'click', '[data-type]', () => { sfx.tap(); back = ''; why = null; typed = ''; drawJoin(); });
  on(root, 'click', '[data-back]', () => { sfx.tap(); clearInterval(clock); leave(); go('coop', { step: 'who' }); });
  on(root, 'click', '[data-game]', (e, el) => { sfx.tap(); pick.game = el.dataset.game; if (!(pick.game === 'rush' ? RUSH_LENGTHS : CATCH_LENGTHS)[pick.len]) pick.len = 'normal'; drawPick(); });
  on(root, 'click', '[data-len]', (e, el) => { sfx.tap(); pick.len = el.dataset.len; drawPick(); });
  on(root, 'click', '[data-get]', () => { sfx.tap(); if (!tooLate()) openRoom(); });
  on(root, 'click', '[data-solo]', () => { sfx.tap(); go('coopRush', { partner: far.with, len: far.len, solo: true }); });
  on(root, 'click', '[data-share]', share);
  on(root, 'click', '[data-copy]', () => { sfx.tap(); copy(sayCode(room.code), 'Code copied!'); });
  on(root, 'click', '[data-renew]', () => { sfx.tap(); sent = ''; room.renew(); });
  on(root, 'click', '[data-play]', () => { sfx.tap(); play(); });
  on(root, 'click', '[data-paste]', async () => {
    sfx.tap();
    let t = '';
    try { t = await navigator.clipboard.readText(); } catch { return toast('Couldn’t paste. Type the code instead.'); }
    const c = findCode(t);
    if (!c) return toast('No code to paste yet. Copy your friend’s message first.', 3400);
    setTyped(''); setTyped(c);
    return undefined;
  });
  root.addEventListener('pointerdown', (e) => { const k = e.target.closest('[data-key]'); if (!k) return; e.preventDefault(); k.classList.add('down'); setTimeout(() => k.classList.remove('down'), 130); press(k.dataset.key); });
  root.addEventListener('click', (e) => { const k = e.target.closest('[data-key]'); if (k && e.detail === 0) press(k.dataset.key); }); // keyboards and screen readers
  const onKey = (e) => {
    if (!root.isConnected) return document.removeEventListener('keydown', onKey);
    if (step !== 'join' || document.querySelector('.sheet-wrap') || e.metaKey || e.ctrlKey || e.altKey) return undefined;
    if (e.key === 'Backspace') press('del'); else if (e.key.length === 1 && ABC.includes(e.key.toUpperCase())) press(e.key.toUpperCase());
    return undefined;
  };
  document.addEventListener('keydown', onKey);
  const onPaste = (e) => { if (!root.isConnected) return document.removeEventListener('paste', onPaste); const c = step === 'join' && findCode(e.clipboardData?.getData('text')); if (c) { setTyped(''); setTyped(c); } return undefined; };
  document.addEventListener('paste', onPaste);

  if (step === 'join') { if (typed.length === CODE_LEN) { drawJoin(); wait(250).then(() => { if (root.isConnected && !room) join(); }); } else drawJoin(); } else { step = 'pick'; drawPick(); }
}

// ---------- a join link in a browser with no trainers ----------
// Most likely a friend who is new here: one tap, make a trainer, and into the game. But on an
// iPhone, Safari can't see the trainers of the Home Screen app, so it says where those are too.
export function joinPage(root, code, onNew) {
  root.innerHTML = `<section class="screen coop dz dz-page">
    <div class="dz-card dz-new"><span class="dz-page-pic">${ico('icons/two-phones', 96)}</span>
      <h1 class="tt-h">Your friend wants to play!</h1>
      <p>New to Kaimon? Make your trainer, then you will join your friend’s game.</p>
      <button class="btn-chunky btn-primary btn-xl" data-stay>Make my trainer</button>
    </div>
    <div class="dz-card dz-have"><h2>Already have a trainer?</h2>
      <p>Open <b>Kaimon</b> from your Home Screen. Tap <b>Times Two</b> or <b>Share Two</b>, then <b>Join a friend</b>, and type:</p>
      ${boxes(code)}
      <button class="btn-chunky" data-copy-code>Copy the code</button>
    </div></section>`;
  $('[data-copy-code]', root).addEventListener('click', async () => { try { await navigator.clipboard.writeText(sayCode(code)); toast('Code copied! Now open Kaimon.'); } catch { toast(`Your code is ${sayCode(code)}`, 5000); } });
  $('[data-stay]', root).addEventListener('click', () => { unlock(); sfx.tap(); onNew(); });
}
