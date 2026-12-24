// Nozomi's Swim Lessons at Halfmoon Harbor: her hello, the screen with the three lessons, a
// lesson (she swims a little further with every right answer), the Team Papa grunt who
// closes the cove, and the prizes. Rules and progress: js/core/nozomi.js. The tag team
// battle: battle.js, kind 'nozomi'.
import { active, save } from '../core/store.js';
import { sceneSrc, cssUrl, trainerBody, trainerFace, iconImg, fxSrc, uiImg } from '../core/assets.js';
import { SWIM, LESSONS, PASS, ROUND, PRIZE_KEY, nozomiQuest, canSwim, lessonOf, passLesson, finishLap, claimNozomiPrize, swimPool, swimNext, dayLine, GRUNT_JOKES } from '../core/nozomi.js';
import { askWords, tellWords, onAnswer, cardFor, factText, levelRank, LEVEL_LABEL } from '../core/facts.js';
import { answer, session, tipDone } from '../core/actions.js';
import { claimed } from '../core/items.js';
import { byId as wearItem, owns } from '../core/wardrobe.js';
import { syncNow } from '../core/sync.js';
import { partnerOf } from '../core/game.js';
import { limitReached } from '../core/playtime.js';
import { sfx, setSound, unlock } from '../core/sound.js';
import { quick } from '../core/prefs.js';
import { voiceSupported, stop as stopVoice } from '../core/voice.js';
import { micMode, micButton } from './micMode.js';
import { stage, ask } from './story.js';
import { eqHTML, eqFit } from './equation.js';
import { lessonHTML } from './trickArt.js';
import { afterRound } from './quests.js';
import { heroHTML, turnOnce } from './heroSpin.js';
import { unlockCardHTML, wireUnlockCard } from './moments.js';
import { $, on, esc, sheet, toast, say, wait, soundButton, reducedMotion, wirePad, guideKeys } from './dom.js';

const BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 L8 12 L15 19" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 L10 17.5 L19 7" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const DEL = '<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M11 3h15.5A3.5 3.5 0 0 1 30 6.5v11a3.5 3.5 0 0 1-3.5 3.5H11a2.4 2.4 0 0 1-1.9-.9L2.6 12l6.5-8.1A2.4 2.4 0 0 1 11 3z" fill="currentColor"/><path d="M15.5 8.2l7.6 7.6m0-7.6l-7.6 7.6" stroke="#fff" stroke-width="2.9" stroke-linecap="round"/></svg>';
const sceneAttr = () => `--scene:${esc(cssUrl(sceneSrc('swim')))}`;
const faceOf = () => trainerFace(SWIM.art);
const bodyOf = (pose) => trainerBody(SWIM.art, pose);
const stand = (pose, cls = '') => `<span class="nz-stand ${cls}">${bodyOf(pose)}</span>`;

// The painted cove (assets/scenes/swim.webp). Everything in it is placed in percent of the
// picture, so it fits at any size: the swim lane runs from 16% to 83% across, and the bell
// on the buoy is at 88%, 45%.
const DING = '<span class="nz-ding" aria-hidden="true"><i></i><i></i><i></i><b>Ding!</b></span>';
const swimmer = (L) => `<img class="nz-swimmer" src="${fxSrc(`nozomi-swim-${L.n || 3}`)}" alt="" draggable="false">`;
const cove = (inside = '', cls = '') => `<div class="nz-cove ${cls}" style="${sceneAttr()}">${inside}</div>`;

// ---------- the map ----------
// For the map of Dividia (map.js): Nozomi's face at Halfmoon Harbor, and a "!" while there
// is something to do. style: where it goes. '' while she is not there.
export function nozomiPin(p, style = '') {
  const q = nozomiQuest(p);
  if (!q.show) return '';
  return `<button class="nz-pin${q.todo ? ' todo' : ''}" data-nozomi style="${style}" aria-label="${SWIM.who} is at ${SWIM.place}.${q.todo ? ' She has something for you.' : ''}"><span>${faceOf()}</span>${q.todo ? iconImg('quest', 30, 'nz-bang') : ''}</button>`;
}
// For the region's sheet: a row with her face, a line and a button.
export function nozomiRow(p, regionKey) {
  const q = nozomiQuest(p);
  if (!q.show || regionKey !== SWIM.region) return '';
  const line = { new: 'She needs your help with something!', lesson: `Swim lesson ${q.n} is ready, Coach.`, rest: 'She is resting. Next lesson tomorrow!', finale: 'Trouble at the cove! Tag in!', done: q.lap ? 'One more lap?' : 'She swam today. See you tomorrow!' }[q.state];
  return `<div class="nz-row"><span class="nz-row-face" aria-hidden="true">${faceOf()}</span><div><strong>${SWIM.who}</strong><p>${line}</p></div><button class="btn-chunky" data-do="nozomi">${q.todo ? 'Go see her' : 'Say hi'}</button></div>`;
}

// ---------- story beats ----------
const foot = (label, act = 'go') => `<div class="story-foot end"><button class="btn-chunky btn-primary" data-act="${act}">${label}</button></div>`;
const beat = (pic, who, lines, label) => `<div class="story-card nz-beat"><div class="nz-pic">${pic}</div>
  <div class="story-say"><small>${who}</small>${lines.map((t) => `<p>${esc(t)}</p>`).join('')}</div>${foot(label, 'next')}</div>`;
async function tell(name, beats) {
  const s = stage(name);
  for (const [pic, who, lines, label] of beats) { say(lines.join(' ')); await ask(s.el, beat(pic, who, lines, label), 'next'); }
  s.close();
}
async function hello(p) {
  await tell(`Meet ${SWIM.who} again`, [
    [cove(stand('won')), SWIM.who, ['It’s you! Remember me? I’m the Little Leader!', 'I sailed here all by myself on the S.S. Equals. (The captain helped.)'], 'Hi, Nozomi!'],
    [cove(`${stand('talking', 'side')}<span class="nz-look" aria-hidden="true"></span>`), SWIM.who, ['See that buoy way out there? I want to swim to it and ring the bell!', 'But I can’t swim yet. Not even a little.'], 'Oh no!'],
    [cove(stand('base')), SWIM.who, ['Every card you get right gives me a push.', 'Will you be my coach?'], 'I’m your coach!'],
  ]);
  tipDone(p, 'nz-hello');
}
async function gruntComes(p) {
  const sam = (pose) => cove(`<span class="nz-dip"><span>${trainerBody('grunt-1', pose)}</span></span>`, 'near');
  await tell('A grunt at the cove', [
    [sam('talking'), 'Grunt Squat Sam', [GRUNT_JOKES[0]], 'What?!'],
    [sam('won'), 'Grunt Squat Sam', [GRUNT_JOKES[1]], 'Groan...'],
    [cove(stand('talking')), SWIM.who, ['Hey! I just learned to swim here!', 'Coach, let’s be a tag team. Every third card you get right, I jump in!'], 'Tag team!'],
  ]);
  tipDone(p, 'nz-grunt');
}

// ---------- her screen ----------
export function renderNozomi(root, go) {
  const p = active();
  let q = nozomiQuest(p);
  if (!q.show) { queueMicrotask(() => go('home')); return; }
  let busy = false;
  if (claimNozomiPrize(p)) { save(); syncNow(); } // right after the win, or later if it had to wait for room

  const lead = () => ({
    new: 'Coach! Will you help me swim to the buoy?', lesson: ['I’m ready, Coach! Floaties on!', 'One floatie today. I’m getting brave!', 'No floaties, Coach. Today I ring that bell!'][q.n - 1],
    rest: 'Phew! My arms are noodles. Let’s swim again tomorrow!', finale: 'That grunt is in OUR cove! Tag in with me, Coach?', done: dayLine(),
  }[q.state]);
  const steps = () => LESSONS.map((l) => {
    const done = q.passed >= l.n, now = q.n === l.n;
    return `<li class="${done ? 'done' : now ? 'now' : ''}"><span class="nz-step">${done ? CHECK : l.n}</span><span class="nz-step-t"><strong>${l.name}</strong><small>${done ? 'She did it!' : now && q.state === 'rest' ? 'Tomorrow' : l.about}</small></span></li>`;
  }).join('') + `<li class="${q.state === 'done' ? 'done' : q.state === 'finale' ? 'now' : ''}"><span class="nz-step">${q.state === 'done' ? CHECK : iconImg('bell', 30)}</span><span class="nz-step-t"><strong>${q.passed === LESSONS.length ? 'Tag team!' : '???'}</strong><small>${q.state === 'done' ? 'The cove is safe!' : q.state === 'finale' ? 'You and Nozomi against Team Papa' : 'Something for after the bell'}</small></span></li>`;
  const act = () => {
    if (q.state === 'finale') return ['Tag team battle', 'Every third right answer, she jumps in.', 'Tag in!'];
    if (q.state === 'rest') return [`Lesson ${q.n}: ${lessonOf(q.n).name}`, 'Nozomi is tired. Come back tomorrow!', ''];
    if (q.state === 'done') return ['One more lap?', q.lap ? `${ROUND} cards, once a day` : 'She swam her lap. More tomorrow!', q.lap ? 'Swim!' : ''];
    return [`Lesson ${q.n}: ${lessonOf(q.n).name}`, `${ROUND} cards. Get ${PASS} right to pass.`, 'Start'];
  };
  const draw = () => {
    q = nozomiQuest(p);
    const [title, sub, btn] = act();
    root.innerHTML = `
      <section class="screen nz-screen">
        <header class="topbar"><button class="icon-btn" data-back aria-label="Back">${BACK}</button><div class="nz-title"><h1 class="screen-title">${SWIM.name}</h1><p>${SWIM.place}</p></div></header>
        <div class="nz-layout">
          <div class="nz-hero" style="${sceneAttr()}"><p class="nz-lead"><small>${SWIM.who}</small>${esc(lead())}</p><span class="nz-her">${bodyOf({ done: 'won', rest: 'lost', finale: 'base' }[q.state] || 'talking')}</span></div>
          <div class="nz-side">
            <div class="nz-card${btn ? ' up' : ''}"><span class="nz-card-t"><strong>${esc(title)}</strong><small>${esc(sub)}</small></span>${btn ? `<button class="btn-chunky btn-primary btn-xl" data-go>${btn}</button>` : ''}</div>
            <ol class="nz-steps">${steps()}</ol>
          </div>
        </div>
      </section>`;
  };
  draw();
  unlock();
  // The prizes, once, after the tag team battle.
  const prizes = async () => {
    const goggles = wearItem('goggles'), news = owns(p, 'goggles') && !p.wardrobe?.goggles, crystal = claimed(p, PRIZE_KEY);
    const s = stage('Your prizes'), line = 'We did it, Coach! These are for you.';
    say(`${line} ${crystal ? 'A Mega Crystal. ' : ''}Swim Goggles, just like mine.`);
    const shown = ask(s.el, `<div class="story-card nz-prize"><div class="nz-pic">${cove(`<img class="story-burst" src="${fxSrc('badge-burst')}" alt="" aria-hidden="true">${stand('won')}`)}</div>
      <div class="story-say"><small>${SWIM.who}</small><p>${line}</p></div>
      ${crystal ? `<p class="nz-crystal">${heroHTML('crystal-mega')}<span>You got a <strong>Mega Crystal</strong>!</span></p>` : ''}
      ${news ? unlockCardHTML(p, [goggles], { cls: 'nz-goggles' }) : ''}${foot('Thank you, Nozomi!')}</div>`, 'go');
    if (news) wireUnlockCard(s.el.querySelector('.nz-goggles'), p, [goggles]);
    if (crystal) turnOnce(s.el.querySelector('.nz-crystal .sp3'), { wait: 600 });
    sfx.newCatch();
    await shown;
    tipDone(p, 'nz-prize');
    s.close();
  };
  (async () => {
    const due = q.state === 'new' ? hello : q.state === 'finale' && !p.tips?.['nz-grunt'] ? gruntComes : q.state === 'done' && !p.tips?.['nz-prize'] ? prizes : null;
    if (!due) return;
    busy = true;
    await due(p);
    busy = false;
    if (root.isConnected) draw();
  })();

  on(root, 'click', '[data-back]', () => { sfx.tap(); go('home'); });
  on(root, 'click', '[data-go]', () => {
    sfx.tap();
    if (busy) return;
    if (limitReached(p)) { sheet(`<div class="celebrate"><div class="rest-art">${uiImg('kaizo-sleep')}</div><h2>That's today's Kaimon time!</h2><p>Nozomi will still be here tomorrow.</p><button class="btn-chunky btn-primary" data-close>Okay</button></div>`); return; }
    q = nozomiQuest(p);
    if (q.state === 'finale') go('battle', { kind: 'nozomi' });
    else if (q.lap) go('nozomiSwim', { lap: true });
    else if (q.state === 'lesson') go('nozomiSwim', { lesson: q.n });
    else draw();
  });
}

// ---------- a lesson, or the daily lap ----------
export function renderNozomiSwim(root, go, { lesson = 0, lap = false } = {}) {
  const p = active();
  const L = lap ? { ...lessonOf(3), n: 0 } : lessonOf(lesson);
  // Only what is up today, whatever the way in.
  if (!L || (lap ? !nozomiQuest(p).lap : !canSwim(p, L.n))) { queueMicrotask(() => go('nozomi')); return; }
  setSound(p.settings.sound);
  const pool = swimPool(p), far = lap ? ROUND : PASS, bell = L.reach === 1;
  const S = { n: 0, streak: 0, best: 0, right: 0, results: [], recent: [], requeue: [], card: null, input: '', phase: 'ask', mustType: null, queued: [], xp: 0, startedAt: Date.now(), shownAt: 0 };
  const useVoice = p.settings.voice && voiceSupported();
  root.innerHTML = `
    <section class="screen play v2 nz-swim">
      <header class="play-top">
        <button class="icon-btn" data-exit aria-label="Stop the lesson"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 L18 18 M18 6 L6 18" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></button>
        <div class="pips" aria-hidden="true">${'<span></span>'.repeat(ROUND)}</div>
        ${useVoice ? micButton() : ''}${soundButton(p.settings.sound)}
      </header>
      <div class="play-body">
        <div class="stage"><div class="card3d"><div class="card-inner"><div class="face front">${cove(`${swimmer(L)}${bell ? '' : `<span class="nz-mark" style="--reach:${L.reach}">${iconImg('target', 40)}</span>`}`, 'lane')}<div class="nz-top"></div></div><div class="face back"></div></div></div></div>
        <div class="pad-wrap">
          <div class="answer" aria-live="polite"><span class="answer-val empty" data-ph="?"></span><span class="answer-hint"></span></div>
          <div class="pad" role="group" aria-label="Number pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<button class="key" data-k="${d}">${d}</button>`).join('')}
            <button class="key key-del" data-k="del" aria-label="Delete">${DEL}</button><button class="key" data-k="0">0</button><button class="key key-go" data-k="go" aria-label="Check answer">${CHECK}</button></div>
        </div>
      </div>
    </section>`;
  root.style.setProperty('--rc', '#1D8FC4'); root.style.setProperty('--rl', '#CFEFFB'); root.style.setProperty('--ri', '#0D4F70');
  root.style.setProperty('--scene', 'none');
  const inner = $('.card-inner', root), top = $('.nz-top', root), back = $('.back', root), water = $('.nz-cove', root);
  const pips = [...root.querySelectorAll('.pips span')], hint = $('.answer-hint', root), mainVal = $('.pad-wrap .answer-val', root);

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
  const goal = () => { const left = far - S.right; return left > 0 ? `${left} more to swim` : 'She made it!'; };
  // Only the question is redrawn: the water stays, so she swims on from where she is.
  function drawTop(done = false) {
    top.innerHTML = `<div class="card-head"><span class="chip">${lap ? 'One more lap' : `Lesson ${L.n}`}</span><span class="chip nz-goal${S.right >= far ? ' ok' : ''}">${goal()}</span></div>
      <div class="qplate${done ? ' done' : ''}" style="${eqFit(S.card, { done })}">${eqHTML(S.card, { done })}</div>`;
  }
  function stroke() {
    water.style.setProperty('--at', (Math.min(1, S.right / far) * L.reach).toFixed(3));
    water.classList.remove('stroke'); void water.offsetWidth; water.classList.add('stroke');
    if (S.right === far && bell) setTimeout(() => water.insertAdjacentHTML('beforeend', DING), 350);
    if (S.right === far) $('.nz-mark', water)?.classList.add('hit');
  }
  function next() {
    if (S.n >= ROUND) return finish();
    const id = swimNext(p, pool, S);
    S.recent.push(id); if (S.recent.length > 3) S.recent.shift();
    S.card = cardFor(id);
    S.phase = 'ask'; S.mustType = null;
    drawTop(); flip(false); setInput('');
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
    const id = S.card.id, ok = parseInt(S.input, 10) === S.card.answer, xp0 = p.xp || 0, b0 = partnerOf(p);
    const lv = answer(p, id, ok, S.answeredAt - S.shownAt, via);
    onAnswer(S, id, ok);
    S.xp += (p.xp || 0) - xp0;
    S.results[S.n] = ok;
    save();
    const b1 = partnerOf(p);
    if (b1.level > b0.level) setTimeout(() => toast(b1.stage > b0.stage ? `${b0.species.name} is evolving! Check the home screen.` : `${b1.species.name} reached Lv ${b1.level}!`, 2400), 300);
    else if (ok && levelRank(lv.after) > levelRank(lv.before) && levelRank(lv.after) >= 2) setTimeout(() => toast(`${factText(id)} reached ${LEVEL_LABEL[lv.after]}!`, 2000), 300);
    if (ok) {
      S.right++; S.streak++; S.best = Math.max(S.best, S.streak);
      drawTop(true); stroke();
      sfx.correct();
      if (S.right === far) setTimeout(() => (bell ? sfx.ferry() : sfx.special()), 350);
      say(`Right! ${tellWords(S.card)}.`);
      await nap((quick(p) ? 650 : 1200) + (S.right === far ? 600 : 0));
      S.phase = 'done';
      advance();
    } else {
      S.streak = 0;
      sfx.wrong();
      const ans = S.card.answer;
      back.innerHTML = `<div class="card-head"><span class="chip">Not quite</span></div>
        <div class="card-q answer-reveal" style="${eqFit(S.card, { done: true })}">${eqHTML(S.card, { done: true })}</div>
        <div class="hint-scroll">${lessonHTML(p, S.card)}<span class="hint-teacher" aria-hidden="true">${trainerBody('teacher-k', 'point')}</span></div>
        <div class="retype"><span class="learn-teacher">${trainerFace('teacher-k')}</span><span class="retype-label">Type it to keep going</span><span class="answer-val empty" data-ph="${ans}"></span></div>`;
      flip(true);
      S.phase = 'learn'; S.mustType = ans;
      say(`Not quite. ${tellWords(S.card)}. Type ${ans} to keep going.`);
      mainVal.dataset.ph = `Type ${ans}`;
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
    if (inner.classList.contains('flipped')) { flip(false); if (!reducedMotion()) await wait(quick(p) ? 120 : 260); } // back to the water
    if (!root.isConnected) return;
    S.n++;
    next();
  }

  function finish() {
    S.phase = 'over';
    S.mic?.destroy();
    stopVoice();
    const won = lap || (S.right >= PASS && passLesson(p, L.n));
    if (lap) finishLap(p);
    endTime();
    save();
    syncNow();
    document.getElementById('toast')?.classList.remove('show');
    const rang = won && L.n === 3;
    const head = lap ? 'What a lap!' : rang ? 'She rang the bell!' : won ? 'Lesson passed!' : 'Almost!';
    const says = lap ? 'Did you see that, Coach? I got the seagulls wet!' : !won ? 'I got tired in the middle. I need one more try!'
      : ['I kicked so hard, the fish waved back!', 'My arms are as strong as Papa’s! Well, almost.', 'Ding ding ding! I did it! WE did it!'][L.n - 1];
    const line = lap ? 'Come back tomorrow for another one.' : !won ? 'Let’s try that lesson again.' : rang ? 'Wait... who is that in the water?' : 'The next lesson is tomorrow.';
    root.innerHTML = `<section class="screen nz-end${won ? ' won' : ''}">
      <div class="nz-end-pic">${cove(`${rang ? DING : ''}${stand(won ? 'won' : 'lost', rang ? 'side' : '')}`)}</div>
      <div class="nz-end-card">
        <h1 class="screen-title">${head}</h1><p class="nz-says"><span aria-hidden="true">${faceOf()}</span><span>${esc(says)}</span></p><p class="nz-line">${line}</p>
        <div class="nz-stats"><span><strong>${S.right}<small>/${ROUND}</small></strong>right</span><span><strong>${S.best}</strong>in a row</span><span><strong>+${S.xp}</strong>XP</span></div>
        ${won ? '' : `<p class="nz-need">${PASS} right gets her across.</p>`}
        <div class="nz-actions">${won ? `<button class="btn-chunky btn-primary btn-xl" data-out>${rang ? 'Go and see!' : 'High five!'}</button>` : '<button class="btn-chunky" data-out>Not now</button><button class="btn-chunky btn-primary btn-xl" data-again>Try again</button>'}</div>
      </div></section>`;
    $('.btn-primary', root).focus({ preventScroll: true });
    say(`${head} ${line}`);
    if (won) { sfx.win(); if (rang) setTimeout(() => sfx.ferry(), 500); }
    afterRound(p, root);
    on(root, 'click', '[data-out]', () => { sfx.tap(); go('nozomi'); });
    on(root, 'click', '[data-again]', () => { sfx.tap(); if (limitReached(p)) go('nozomi'); else go('nozomiSwim', { lesson: L.n }); });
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
    const sh = sheet('<h2>Stop swimming?</h2><p>Your answers still count. Nozomi will wait for you.</p><div class="sheet-actions"><button class="btn-chunky btn-primary" data-stop>Stop</button><button class="btn-chunky" data-close>Keep going</button></div>');
    sh.el.querySelector('[data-stop]').addEventListener('click', () => { sh.close(); S.phase = 'over'; S.mic?.destroy(); stopVoice(); if (S.results.length) endTime(); else S.done = true; save(); syncNow(); go('nozomi'); });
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
