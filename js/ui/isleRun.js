// One round of "solve for x" cards in the Cave of X: a chamber (6 of 8 right opens its
// door) or the daily run. The cave starts dark. Every right answer lights a torch, and a
// miss is taught with the fact family, like everywhere else. Rules: js/core/isle.js.
import { mineArt } from '../core/looks.js';
import { active, save } from '../core/store.js';
import { sceneSrc, cssUrl, trainerBody, trainerFace } from '../core/assets.js';
import { creatureArt } from '../core/art.js';
import { askWords, tellWords, onAnswer, factText, levelRank, LEVEL_LABEL, MISS } from '../core/facts.js';
import { ISLE, KEEPER, NEED, ROUND, LAST, caveState, chamberOf, clearChamber, finishRun, isleOpen, xDealer } from '../core/isle.js';
import { answer, session } from '../core/actions.js';
import { syncNow } from '../core/sync.js';
import { partnerOf } from '../core/game.js';
import { limitReached } from '../core/playtime.js';
import { sfx, setSound } from '../core/sound.js';
import { quick } from '../core/prefs.js';
import { voiceSupported, stop as stopVoice } from '../core/voice.js';
import { micMode, micButton } from './micMode.js';
import { eqHTML, eqFit } from './equation.js';
import { lessonHTML } from './trickArt.js';
import { afterRound } from './quests.js';
import { door, lockEq, torch } from './isleArt.js';
import { CAVE_GLOWS, caveKey, doorMoment, field, goInside, places, solved, spotIn, turn3d, xStone } from './isleFx.js'; // the special effects
import { $, on, esc, sheet, toast, say, wait, soundButton, reducedMotion, wirePad, guideKeys, xText } from './dom.js';

// Captain Al, when the door stays shut: true for the score, and always kind.
export const alSays = (right) => (right >= NEED - 1 ? 'So close! One more and the lock pops. My beard and I can wait.'
  : right === NEED - 2 ? 'You are getting warm! I saw that lock wiggle.'
  : right >= 2 ? `You found x ${right} times. Every x you find makes the next one easier!`
  : 'This is a tricky door! It took me years. Come on, we will look together.');

const DEL = '<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M11 3h15.5A3.5 3.5 0 0 1 30 6.5v11a3.5 3.5 0 0 1-3.5 3.5H11a2.4 2.4 0 0 1-1.9-.9L2.6 12l6.5-8.1A2.4 2.4 0 0 1 11 3z" fill="currentColor"/><path d="M15.5 8.2l7.6 7.6m0-7.6l-7.6 7.6" stroke="#fff" stroke-width="2.9" stroke-linecap="round"/></svg>';

export function renderIsleRun(root, go, { chamber = 0, daily = false } = {}) {
  const p = active(), st0 = caveState(p);
  const c = daily ? null : chamberOf(chamber);
  // Only what is up today, whatever the way in.
  if (!isleOpen(p) || (daily ? !st0.dailyReady : !c || c.n === LAST || st0.ready !== c.n)) { queueMicrotask(() => go('isle')); return; }
  setSound(p.settings.sound);
  goInside();
  const title = daily ? ISLE.daily : `Chamber ${c.n}`;
  const { deal } = xDealer(p, daily ? LAST : c.n);
  const S = { n: 0, streak: 0, best: 0, right: 0, results: [], recent: [], requeue: [], fact: null, card: null, input: '', phase: 'ask', mustType: null, queued: [], xp: 0, startedAt: Date.now(), shownAt: 0 };
  const useVoice = p.settings.voice && voiceSupported();

  root.innerHTML = `
    <section class="screen play v2 isle-run">
      <header class="play-top">
        <button class="icon-btn" data-exit aria-label="Leave the cave"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 L18 18 M18 6 L6 18" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></button>
        <div class="pips" aria-hidden="true">${'<span></span>'.repeat(ROUND)}</div>
        ${useVoice ? micButton() : ''}${soundButton(p.settings.sound)}
      </header>
      <div class="play-body">
        <div class="stage"><div class="card3d"><div class="card-inner"><div class="face front"></div><div class="face back"></div></div></div></div>
        <div class="pad-wrap">
          <div class="answer" aria-live="polite"><span class="answer-val empty" data-ph="?"></span><span class="answer-hint"></span></div>
          <div class="pad" role="group" aria-label="Number pad">
            ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<button class="key" data-k="${d}">${d}</button>`).join('')}
            <button class="key key-del" data-k="del" aria-label="Delete">${DEL}</button><button class="key" data-k="0">0</button>
            <button class="key key-go" data-k="go" aria-label="Check answer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 L10 17.5 L19 7" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
          </div>
        </div>
      </div>
    </section>`;
  root.style.setProperty('--rc', '#5B4FE0'); root.style.setProperty('--rl', '#E6E2FF'); root.style.setProperty('--ri', '#2C2580');
  root.style.setProperty('--scene', cssUrl(sceneSrc('cave')));
  const inner = $('.card-inner', root), front = $('.front', root), back = $('.back', root), card3d = $('.card3d', root);
  const pips = [...root.querySelectorAll('.pips span')], hint = $('.answer-hint', root), mainVal = $('.pad-wrap .answer-val', root);

  // The air of the cave: dust, embers, and crystals that breathe. One canvas under the question.
  const air = field(front, { n: 18, glows: CAVE_GLOWS, fit: [0.5, 0.5], cls: 'ifx-back' });
  const sparks = field(card3d, { kind: 'none', cls: 'ifx-top' });

  let flipTimer = 0;
  function flip(toBack) {
    clearTimeout(flipTimer);
    inner.classList.toggle('flipped', toBack); inner.classList.toggle('wrong', toBack);
    flipTimer = setTimeout(() => inner.classList.toggle('back-up', toBack), 60);
  }
  function setInput(v) {
    S.input = v;
    root.querySelectorAll('.answer-val').forEach((x) => { x.textContent = v; x.classList.toggle('empty', !v); });
    guideKeys(root, S.phase === 'learn' ? S.mustType : null, v);
  }
  // The dark wall under the question: eight torches, the first six open the door.
  const wall = () => `<div class="ir-wall"><span class="ir-buddy">${mineArt(p, partnerOf(p).species)}</span><span class="ir-torches">${Array.from({ length: ROUND }, (_, i) => torch(i < S.right, `${!daily && i === NEED - 1 ? 'last' : ''}`)).join('')}</span></div>`;
  const goal = () => (daily ? `${S.right} right` : S.right >= NEED ? 'Lock open!' : `${NEED - S.right} more right`);
  function drawFront() {
    front.innerHTML = `<div class="card-head"><span class="chip">${xText(title)}</span><span class="chip ir-goal${!daily && S.right >= NEED ? ' ok' : ''}">${goal()}</span></div>
      <div class="qplate" style="${eqFit(S.card)}">${eqHTML(S.card)}</div>${wall()}<span class="ir-fire" aria-hidden="true"></span>`;
    front.style.setProperty('--lit', S.right / ROUND);
    air.attach(front);
  }
  // A right answer: x turns into its number, and a spark flies from it to light the next
  // torch. Only what changes is drawn again. All of it is over before the card moves on, and
  // nothing waits for it.
  function drawSolved() {
    const plate = $('.qplate', front), chip = $('.ir-goal', front), was = places(plate);
    plate.classList.add('done'); plate.style.cssText = eqFit(S.card, { done: true });
    plate.innerHTML = eqHTML(S.card, { done: true });
    const ans = solved(plate, { was }), tch = front.querySelectorAll('.ir-torches .tch')[S.right - 1], fast = quick(p);
    chip.textContent = goal(); chip.classList.toggle('ok', !daily && S.right >= NEED);
    front.style.setProperty('--lit', S.right / ROUND);
    if (!tch) return;
    tch.classList.add('lit', 'now');
    if (!ans || !sparks.on) return;
    tch.classList.add('late'); // it catches fire when the spark gets there (css/isleFx.css)
    front.classList.toggle('fast', fast);
    const a = spotIn(ans, card3d), b = spotIn(tch, card3d);
    sparks.comet(a.x, a.y, b.x, b.y - b.h * 0.2, { wait: fast ? 60 : 170, ms: fast ? 240 : 360, bow: 0.2, then: () => sparks.burst(b.x, b.y - b.h * 0.2, { n: 10, tints: ['ember', 'gold'], speed: 110, up: 60, g: 80, r: [3, 8] }) });
  }

  function next() {
    if (S.n >= ROUND) return finish();
    S.card = deal(S);
    S.fact = S.card.id;
    S.recent.push(S.fact); if (S.recent.length > 3) S.recent.shift();
    S.phase = 'ask'; S.mustType = null; S.skip = false;
    drawFront();
    flip(false);
    setInput('');
    mainVal.dataset.ph = '?'; hint.textContent = '';
    say(askWords(S.card));
    S.shownAt = performance.now();
    pips.forEach((x, i) => { x.className = i < S.n ? (S.results[i] ? 'done ok' : 'done') : i === S.n ? 'now' : ''; });
    S.mic?.ready();
    const q = S.queued; S.queued = []; q.forEach((v) => typeKey(v, true));
  }

  async function submit(via = 'pad') {
    if (S.phase === 'learn') return retype();
    if (S.phase !== 'ask' || !S.input) return;
    stopVoice();
    S.phase = 'result';
    S.answeredAt = performance.now();
    const ok = parseInt(S.input, 10) === S.card.answer, xp0 = p.xp || 0, b0 = partnerOf(p);
    const lv = answer(p, S.fact, ok, S.answeredAt - S.shownAt, via, null, { ask: MISS });
    onAnswer(S, S.fact, ok);
    S.xp += (p.xp || 0) - xp0;
    S.results[S.n] = ok;
    save();
    const b1 = partnerOf(p);
    if (b1.level > b0.level) setTimeout(() => toast(b1.stage > b0.stage ? `${b0.species.name} is evolving! Check the home screen.` : `${b1.species.name} reached Lv ${b1.level}!`, 2400), 300);
    else if (ok && levelRank(lv.after) > levelRank(lv.before) && levelRank(lv.after) >= 2) setTimeout(() => toast(`${factText(S.fact)} reached ${LEVEL_LABEL[lv.after]}!`, 2000), 300);
    if (ok) {
      S.right++; S.streak++; S.best = Math.max(S.best, S.streak);
      drawSolved();
      sfx.correct();
      if (!daily && S.right === NEED) setTimeout(() => sfx.special(), 260);
      say(`Right! ${tellWords(S.card)}.`);
      await nap(quick(p) ? 700 : 1350);
      S.phase = 'done';
      advance();
    } else {
      S.streak = 0;
      sfx.wrong();
      back.innerHTML = `<div class="card-head"><span class="chip">Not quite</span></div>
        <div class="card-q answer-reveal" style="${eqFit(S.card, { done: true })}">${eqHTML(S.card, { done: true })}</div>
        <div class="hint-scroll">${lessonHTML(p, S.card)}<span class="hint-teacher" aria-hidden="true">${trainerBody(KEEPER.id, 'talking')}</span></div>
        <div class="retype"><span class="learn-teacher">${trainerFace(KEEPER.id)}</span><span class="retype-label">Type it to keep going</span><span class="answer-val empty" data-ph="${S.card.answer}"></span></div>`;
      solved($('.answer-reveal', back), { wrong: true });
      flip(true);
      S.phase = 'learn'; S.mustType = S.card.answer;
      say(`Not quite. ${tellWords(S.card)}. Type ${S.card.answer} to keep going.`);
      mainVal.dataset.ph = `Type ${S.card.answer}`;
      setInput('');
      S.mic?.ready();
    }
  }
  function retype() {
    if (parseInt(S.input, 10) === S.mustType) { sfx.tap(); S.phase = 'done'; advance(); } else { setInput(''); sfx.wrong(); }
  }
  const nap = (ms) => new Promise((res) => { const t = setTimeout(res, ms); S.wake = () => { clearTimeout(t); res(); }; });
  async function advance() {
    if (S.phase !== 'done') return;
    S.phase = 'moving';
    const calm = reducedMotion();
    if (!calm) { card3d.classList.add('card-out'); await wait(quick(p) ? 160 : 240); }
    if (!root.isConnected) return;
    S.n++;
    inner.classList.add('no-anim');
    inner.classList.remove('flipped', 'wrong', 'back-up');
    void inner.offsetWidth;
    inner.classList.remove('no-anim');
    card3d.classList.remove('card-out');
    if (!calm && S.n < ROUND) { card3d.classList.remove('card-in'); void card3d.offsetWidth; card3d.classList.add('card-in'); }
    next();
  }

  // ---------- the end: the lock opens, or one more try ----------
  function finish() {
    S.phase = 'over';
    S.mic?.destroy();
    stopVoice();
    const won = daily || (S.right >= NEED && clearChamber(p, c.n));
    if (daily) finishRun(p);
    endTime();
    save();
    syncNow();
    document.getElementById('toast')?.classList.remove('show');
    const rm = reducedMotion();
    const head = daily ? 'You solved for x!' : won ? `Chamber ${c.n} is open!` : S.right >= NEED - 2 ? 'Almost!' : 'Good try!';
    const line = daily ? 'That is algebra! New cards come tomorrow.' : !won ? 'Try this chamber again.'
      : c.n === LAST - 1 ? 'One door left, and something glows behind it. Come back tomorrow!' : 'The next door opens tomorrow.';
    const al = daily ? 'I could do algebra all day. And I do!' : !won ? alSays(S.right)
      : ['Well, tickle my spyglass! The lock fell right off.', 'Ha! I pushed on that door for ten years.', 'You found the big one! I only found my hat.', 'Four doors! You are a real x hunter.'][c.n - 1];
    root.innerHTML = `<section class="screen isle-end${won ? ' won' : ''}${won && !daily ? ' isle-door' : ''}${rm ? ' still' : ''}" style="--scene:${esc(cssUrl(sceneSrc('cave')))}">
      <div class="ie-scene">${won && !daily ? '<span class="dm-rays"></span>' : ''}${torch(won && rm, 'l')}${daily ? `<span class="ie-x">${xStone()}</span>` : door(c.n, 'ready', { big: true, plate: lockEq(c.n) })}${torch(won && rm, 'r')}${won && !daily ? `<span class="dm-beam"></span>${xStone('dm-stone')}${rm ? '' : caveKey('dm-key')}<span class="dm-stamp" aria-hidden="true"><b>${c.n}</b><em>Open!</em></span>` : ''}</div>
      <div class="ie-card">
        <h1 class="screen-title">${xText(head)}</h1><div class="ie-al"><span>${trainerFace(KEEPER.id)}</span><p>${xText(al)}</p></div><p class="ie-line">${line}</p>
        <div class="ie-stats"><span><strong>${S.right}<small>/${ROUND}</small></strong>right</span><span><strong>${S.best}</strong>in a row</span><span><strong>+${S.xp}</strong>XP</span></div>
        ${won || daily ? '' : `<p class="ie-need">${NEED} right opens the door.</p>`}
        <div class="ie-actions">${won ? '<button class="btn-chunky btn-primary btn-xl" data-cave>Back to the cave</button>' : '<button class="btn-chunky" data-cave>Not now</button><button class="btn-chunky btn-primary btn-xl" data-again>Try again</button>'}</div>
      </div></section>`;
    $('.btn-primary', root).focus({ preventScroll: true });
    say(`${head} ${line}`);
    // The one big moment: the torches catch, the lock bursts and light pours out (isleFx.js).
    // After the daily round, the treasure of the cave turns in the torchlight.
    const end = $('.isle-end', root);
    if (won && !daily) doorMoment(end, c.n);
    else {
      field(end, { n: 20, glows: CAVE_GLOWS, fit: [0.5, 0.5], cls: 'ifx-back' });
      if (daily) (async () => {
        if (!rm) await wait(350);
        if (!end.isConnected) return;
        end.querySelectorAll('.tch').forEach((t) => t.classList.add('lit', 'now'));
        end.classList.add('unlock');
        turn3d($('.xst', end), { turns: 2, ms: 1700 });
        sfx.win();
      })();
    }
    afterRound(p, root);
    on(root, 'click', '[data-cave]', () => { sfx.tap(); go('isle'); });
    on(root, 'click', '[data-again]', () => { sfx.tap(); if (limitReached(p)) go('isle'); else go('isleRun', { chamber: c.n }); });
  }

  // Play time counts even if the app is closed in the middle (as in play.js).
  const screenEl = root.firstElementChild;
  const flushTime = () => {
    if (!document.body.contains(screenEl)) { document.removeEventListener('visibilitychange', flushTime); return; }
    if (!document.hidden || S.done || !S.results.length) return;
    session(p, Date.now() - S.startedAt, S.best, !!S.flushed);
    S.flushed = true; S.startedAt = Date.now(); save(); syncNow();
  };
  document.addEventListener('visibilitychange', flushTime);
  const endTime = () => { S.done = true; document.removeEventListener('visibilitychange', flushTime); session(p, Date.now() - S.startedAt, S.best, !!S.flushed); };

  // ---------- input ----------
  function typeKey(v, quiet = false) {
    if (S.phase !== 'ask' && S.phase !== 'learn') return;
    if (!quiet) v === 'del' ? sfx.keyDel() : sfx.key(v);
    if (v === 'del') setInput(S.input.slice(0, -1));
    else if (S.input.length < 3) setInput(S.input + v);
    if (S.phase === 'learn' && S.input.length >= String(S.mustType).length) retype();
  }
  const skipOn = () => { if (S.phase === 'result' && performance.now() - S.answeredAt > 350) S.wake?.(); };
  wirePad(root, (v) => {
    if (S.phase === 'result') return skipOn();
    if (S.phase === 'moving') { if (v !== 'go' && S.queued.length < 3) S.queued.push(v); return; }
    if (v === 'go') return submit('pad');
    typeKey(v);
  });
  on(root, 'click', '.card3d', skipOn);
  on(root, 'click', '[data-exit]', () => {
    const sh = sheet('<h2>Leave the cave?</h2><p>Your answers still count. The door waits for a full round.</p><div class="sheet-actions"><button class="btn-chunky" data-stop>Leave</button><button class="btn-chunky btn-primary" data-close>Keep going</button></div>');
    sh.el.querySelector('[data-stop]').addEventListener('click', () => { sh.close(); S.phase = 'over'; S.mic?.destroy(); stopVoice(); if (S.results.length) endTime(); else S.done = true; save(); syncNow(); go('isle'); });
  });
  const mic = $('[data-mic]', root);
  if (mic) {
    S.mic = micMode({
      btn: mic, profile: p, say: (m) => { hint.textContent = m; }, waiting: () => S.phase === 'ask' || S.phase === 'learn',
      onPartial: (n) => setInput(String(n)), onResult: (n) => { setInput(String(n)); hint.textContent = ''; submit('voice'); },
    });
  }
  const onKey = (e) => {
    if (!document.body.contains(screenEl)) { document.removeEventListener('keydown', onKey); return; }
    if (document.querySelector('.sheet-wrap')) return;
    if (/^[0-9]$/.test(e.key)) $(`[data-k="${e.key}"]`, root)?.click();
    else if (e.key === 'Backspace') $('[data-k="del"]', root)?.click();
    else if (e.key === 'Enter') { e.preventDefault(); if (S.phase === 'result') skipOn(); else submit('keyboard'); }
  };
  document.addEventListener('keydown', onKey);
  next();
}
