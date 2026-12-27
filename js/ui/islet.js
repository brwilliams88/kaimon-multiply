// A visit to one of the little islands far out at sea: the lighthouse, Palm Island or the
// Low Tide Sandbar (rules, prizes and days: js/core/islets.js). A hello, then real cards
// until five are right, and a prize. A miss is taught like everywhere else and costs nothing.
// The painted island stays on the card the whole time, and every right answer moves things
// along there: the lamp warms up, the Buddy follows the trail, or tiptoes closer.
import { mineArt } from '../core/looks.js';
import { active, save } from '../core/store.js';
import { sceneSrc, fxSrc, cssUrl, trainerBody, trainerFace } from '../core/assets.js';
import { creatureArt, shinyStar } from '../core/art.js';
import { askWords, tellWords, onAnswer, cardFor, factText, levelRank, LEVEL_LABEL } from '../core/facts.js';
import { ISLETS, NEED, awake, visitPool, visitNext, finishVisit, napper, SHINY, FRIES, friesFound, fryUp, fryWhen } from '../core/islets.js';
import { renderFry } from './fry.js'; // four fries found: Fry is under the sandbar
import { today } from '../core/store.js';
import { answer, session, seen, caught } from '../core/actions.js';
import { syncNow } from '../core/sync.js';
import { partnerOf } from '../core/game.js';
import { arrivalLevel } from '../core/levels.js';
import { limitReached } from '../core/playtime.js';
import { sfx, setSound } from '../core/sound.js';
import { quick } from '../core/prefs.js';
import { voiceSupported, stop as stopVoice } from '../core/voice.js';
import { micMode, micButton } from './micMode.js';
import { eqHTML, eqFit } from './equation.js';
import { lessonHTML } from './trickArt.js';
import { afterRound } from './quests.js';
import { rewardIcon, rewardName } from './items.js';
import { holoCardHTML, bindHolo, typeChips } from './holo.js';
import { $, on, esc, sheet, toast, say, wait, soundButton, reducedMotion, wirePad, guideKeys } from './dom.js';

const X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 L18 18 M18 6 L6 18" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 L10 17.5 L19 7" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const DEL = '<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M11 3h15.5A3.5 3.5 0 0 1 30 6.5v11a3.5 3.5 0 0 1-3.5 3.5H11a2.4 2.4 0 0 1-1.9-.9L2.6 12l6.5-8.1A2.4 2.4 0 0 1 11 3z" fill="currentColor"/><path d="M15.5 8.2l7.6 7.6m0-7.6l-7.6 7.6" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>';

const WORDS = {
  light: {
    hello: 'The lighthouse is dark!', ask: 'The ships can’t find their way home. Can you light it up again?', start: 'Light it up!', color: ['#6B4FD8', '#E9E3FF', '#2C2580'],
    goal: (n) => (n ? `${n} more to light it` : 'It’s lit!'), won: 'You lit the lighthouse!', line: 'All the ships can see it now. And look what was up there!', next: 'The light should stay on until next week.',
  },
  palm: {
    hello: 'Somebody hid a treasure!', ask: 'There’s a trail in the sand. Every card you get right is one step closer.', start: 'Follow the trail!', color: ['#1D9A6C', '#DDF7E8', '#0E4F37'],
    goal: (n) => (n ? `${n} more ${n === 1 ? 'step' : 'steps'}` : 'Dig here!'), won: 'You found the treasure!', line: 'It was under the sand the whole time.', next: 'Another one may turn up some other day.',
  },
  bar: {
    hello: 'Shh! Somebody is napping.', ask: 'A wild Kaimon came up with the low tide. Tiptoe closer, one right card at a time.', start: 'Tiptoe...', color: ['#E0713C', '#FFE9DA', '#6B2D10'],
    goal: (n) => (n ? `${n} more tiptoes`.replace('1 more tiptoes', '1 more tiptoe') : 'You made it!'), won: '', line: 'It woke up, yawned, and wants to come with you!', next: 'Low tide comes at a new time every day.',
  },
};
// Where the Buddy stands after each right answer, in percent of the picture: [x, y] of its feet.
const TRAIL = {
  light: [[25, 82]],
  palm: [[13, 86], [27, 80], [22, 72], [36, 67], [50, 66], [57, 62]],
  bar: [[13, 90], [22, 86], [30, 82], [37, 78], [43, 75], [48, 73]],
};

// Every visit turns up one french fry (js/core/fry.js). Four slots, the new one pops in.
function fryHTML(p) {
  const n = friesFound(p), again = (p.dex.fry?.caught || 0) > 0, full = n >= FRIES;
  const say = full ? (again ? 'Four fries again!' : 'Four fries! Whose are they?') : n === 1 ? (again ? 'Another french fry!' : 'Huh? A french fry!') : 'One more french fry!';
  const more = full ? `Something moved under the sandbar! ${fryWhen(p) === 'now' ? 'Go look, quick!' : `Low tide is ${fryWhen(p)}.`}` : n === 1 && !again ? 'It’s still warm. Who is dropping these?' : `${n} of ${FRIES}. Still warm.`;
  return { words: `${say} ${more}`, html: `<div class="is-fries${full ? ' full' : ''}"><span class="is-fry-row" aria-hidden="true">${Array.from({ length: FRIES }, (_, i) => `<i class="${i < n ? `on${i === n - 1 ? ' new' : ''}` : ''}"><img src="${fxSrc('fry')}" alt="" draggable="false"></i>`).join('')}</span><p><b>${esc(say)}</b> ${esc(more)}</p></div>` };
}

export function renderIslet(root, go) {
  const p = active(), at = Date.now(), id = awake(p, at);
  if (!id || limitReached(p)) { queueMicrotask(() => go('home')); return; }
  if (id === 'bar' && fryUp(p, at)) { renderFry(root, go); return; }
  setSound(p.settings.sound);
  const isle = ISLETS[id], W = WORDS[id], day = today(at);
  const who = id === 'bar' ? napper(p, day) : null, lv = who ? arrivalLevel(p, who) : 0;
  const pool = visitPool(p), trail = TRAIL[id];
  const S = { n: 0, streak: 0, best: 0, right: 0, tries: 0, recent: [], requeue: [], card: null, input: '', phase: 'ask', mustType: null, queued: [], xp: 0, startedAt: Date.now(), shownAt: 0 };
  root.style.setProperty('--rc', W.color[0]); root.style.setProperty('--rl', W.color[1]); root.style.setProperty('--ri', W.color[2]);
  root.style.setProperty('--scene', 'none');

  // The painted island with everything that moves in it, all placed in percent.
  const feet = (n) => trail[Math.min(n, trail.length - 1)];
  const picture = (n = 0, cls = '') => {
    const [x, y] = feet(n);
    const own = id === 'light' ? '<i class="is-beam"></i><i class="is-beam b"></i><i class="is-lamp"></i>'
      : id === 'palm' ? `<span class="is-spot"></span><img class="is-chest" src="${fxSrc('chest')}" alt="" draggable="false">`
        : `<span class="is-nap">${creatureArt(who, { mode: 'seen' })}<b>z</b><b>z</b><b>z</b></span>`;
    return `<div class="is-pic is-${id} ${cls}" style="--scene:${esc(cssUrl(sceneSrc(isle.scene)))};--x:${x};--y:${y};--lit:${(n / NEED).toFixed(2)}">${own}<span class="is-pal">${mineArt(p, partnerOf(p).species)}</span></div>`;
  };

  // ---------- hello ----------
  root.innerHTML = `<section class="screen is-hello">
    <button class="icon-btn is-out" data-home aria-label="Back to the map">${X}</button>
    <div class="is-frame">${picture(0)}</div>
    <div class="is-card"><p class="is-place">${esc(isle.name)}</p><h1 class="screen-title">${esc(W.hello)}</h1><p>${esc(W.ask)}</p><button class="btn-chunky btn-primary btn-xl" data-start>${esc(W.start)}</button></div>
  </section>`;
  say(`${isle.name}. ${W.hello} ${W.ask}`);
  root.querySelector('[data-start]').focus({ preventScroll: true });
  on(root, 'click', '[data-home]', () => { sfx.tap(); go('home'); });
  on(root, 'click', '[data-start]', () => { sfx.tap(); if (who) { seen(p, who.id); save(); } round(); });

  // ---------- the cards ----------
  function round() {
    const useVoice = p.settings.voice && voiceSupported();
    S.startedAt = Date.now();
    root.innerHTML = `
    <section class="screen play v2 is-run">
      <header class="play-top">
        <button class="icon-btn" data-exit aria-label="Leave the island">${X}</button>
        <div class="pips" aria-hidden="true">${'<span></span>'.repeat(NEED)}</div>
        ${useVoice ? micButton() : ''}${soundButton(p.settings.sound)}
      </header>
      <div class="play-body">
        <div class="stage"><div class="card3d"><div class="card-inner"><div class="face front">${picture(0, 'low')}<div class="is-top"></div></div><div class="face back"></div></div></div></div>
        <div class="pad-wrap">
          <div class="answer" aria-live="polite"><span class="answer-val empty" data-ph="?"></span><span class="answer-hint"></span></div>
          <div class="pad" role="group" aria-label="Number pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<button class="key" data-k="${d}">${d}</button>`).join('')}
            <button class="key key-del" data-k="del" aria-label="Delete">${DEL}</button><button class="key" data-k="0">0</button><button class="key key-go" data-k="go" aria-label="Check answer">${CHECK}</button></div>
        </div>
      </div>
    </section>`;
    const inner = $('.card-inner', root), top = $('.is-top', root), back = $('.back', root), pic = $('.is-pic', root);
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
    // Only the question is redrawn, so the island keeps everything that already happened on it.
    function drawTop(done = false) {
      const left = NEED - S.right;
      top.innerHTML = `<div class="card-head"><span class="chip">${esc(isle.name)}</span><span class="chip is-goal${left ? '' : ' ok'}">${esc(W.goal(left))}</span></div>
        <div class="qplate${done ? ' done' : ''}" style="${eqFit(S.card, { done })}">${eqHTML(S.card, { done })}</div>`;
    }
    function step() {
      const [x, y] = feet(S.right);
      pic.style.setProperty('--x', x); pic.style.setProperty('--y', y); pic.style.setProperty('--lit', (S.right / NEED).toFixed(2));
      pic.classList.remove('hop'); void pic.offsetWidth; pic.classList.add('hop');
      if (S.right === NEED) pic.classList.add('there');
    }
    function next() {
      if (S.right >= NEED) return finish();
      const fact = visitNext(p, pool, S);
      S.recent.push(fact); if (S.recent.length > 3) S.recent.shift();
      S.card = cardFor(fact);
      S.phase = 'ask'; S.mustType = null;
      drawTop(); flip(false); setInput('');
      mainVal.dataset.ph = '?'; hint.textContent = '';
      say(askWords(S.card));
      S.shownAt = performance.now();
      pips.forEach((x, i) => { x.className = i < S.right ? 'done ok' : i === S.right ? 'now' : ''; });
      S.mic?.ready();
      const q = S.queued; S.queued = []; q.forEach((v) => typeKey(v, true));
    }
    async function submit(via = 'pad') {
      if (S.phase === 'learn') return retype();
      if (S.phase !== 'ask' || !S.input) return;
      stopVoice();
      S.phase = 'result';
      S.answeredAt = performance.now();
      const fact = S.card.id, ok = parseInt(S.input, 10) === S.card.answer, xp0 = p.xp || 0, b0 = partnerOf(p);
      const lvl = answer(p, fact, ok, S.answeredAt - S.shownAt, via, null, { got: S.input });
      onAnswer(S, fact, ok);
      S.xp += (p.xp || 0) - xp0; S.tries++;
      save();
      const b1 = partnerOf(p);
      if (b1.level > b0.level) setTimeout(() => toast(b1.stage > b0.stage ? `${b0.species.name} is evolving! Check the home screen.` : `${b1.species.name} reached Lv ${b1.level}!`, 2400), 300);
      else if (ok && levelRank(lvl.after) > levelRank(lvl.before) && levelRank(lvl.after) >= 2) setTimeout(() => toast(`${factText(fact)} reached ${LEVEL_LABEL[lvl.after]}!`, 2000), 300);
      if (ok) {
        S.right++; S.streak++; S.best = Math.max(S.best, S.streak);
        drawTop(true); step();
        sfx.correct();
        if (S.right === NEED) setTimeout(() => sfx.special(), 350);
        say(`Right! ${tellWords(S.card)}.`);
        await nap((quick(p) ? 650 : 1200) + (S.right === NEED ? 900 : 0));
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
      if (inner.classList.contains('flipped')) { flip(false); if (!reducedMotion()) await wait(quick(p) ? 120 : 260); }
      if (!root.isConnected || !document.body.contains(screenEl)) return;
      S.n++;
      next();
    }

    // Play time counts even if the app is closed in the middle (as in play.js).
    const screenEl = root.firstElementChild;
    const flushTime = () => {
      if (!document.body.contains(screenEl)) { document.removeEventListener('visibilitychange', flushTime); return; }
      if (!document.hidden || S.done || !S.tries) return;
      session(p, Date.now() - S.startedAt, S.best, !!S.flushed);
      S.flushed = true; S.startedAt = Date.now(); save(); syncNow();
    };
    document.addEventListener('visibilitychange', flushTime);
    const endTime = () => { S.done = true; document.removeEventListener('visibilitychange', flushTime); session(p, Date.now() - S.startedAt, S.best, !!S.flushed); };

    function finish() {
      S.phase = 'over';
      S.mic?.destroy();
      stopVoice();
      const gives = finishVisit(p, id, at); // null: another device was here first today
      const joined = who && gives ? caught(p, who.id, who, { lv, luck: SHINY }) : null;
      endTime(); save(); syncNow();
      prize(gives, joined);
    }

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
      const sh = sheet('<h2>Leave the island?</h2><p>Your answers still count. You can come back today and start over.</p><div class="sheet-actions"><button class="btn-chunky" data-stop>Leave</button><button class="btn-chunky btn-primary" data-close>Keep going</button></div>');
      sh.el.querySelector('[data-stop]').addEventListener('click', () => { sh.close(); S.phase = 'over'; S.mic?.destroy(); stopVoice(); if (S.tries) endTime(); else S.done = true; save(); syncNow(); go('home'); });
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

  // ---------- the prize ----------
  function prize(gives, joined) {
    document.getElementById('toast')?.classList.remove('show');
    const head = !gives ? 'You did it!' : who ? `You caught ${who.name}!` : W.won;
    const line = !gives ? 'Somebody was here before you today, but your answers all count.' : joined?.shiny ? 'A shiny one! Shh, don’t tell the others.' : W.line;
    const pic = who && gives
      ? `<div class="is-holo">${holoCardHTML(who, { shiny: !!joined?.shiny, num: '#' + String(who.num).padStart(3, '0'), foot: `<span class="holo-types">${typeChips(who)}</span>` })}</div>`
      : `<div class="is-frame">${picture(NEED, 'there')}${id === 'palm' && gives ? `<img class="is-open" src="${fxSrc('chest-open')}" alt="" draggable="false">` : ''}</div>`;
    const prizes = joined ? (joined.shiny ? `<p class="is-prize shiny"><span>${shinyStar()}</span><b>Shiny ${esc(who.name)}!</b></p>` : '')
      : (gives || []).map((g) => `<p class="is-prize"><span>${rewardIcon(g)}</span><b>${esc(rewardName(g))}</b></p>`).join('');
    const fry = gives ? fryHTML(p) : null;
    root.innerHTML = `<section class="screen is-end is-end-${id}">
      ${pic}
      <div class="is-card"><h1 class="screen-title">${esc(head)}</h1><p>${esc(line)}</p>
        ${prizes ? `<div class="is-prizes">${prizes}</div>` : ''}
        ${fry ? fry.html : ''}
        <p class="is-next">${S.right} right${S.tries > S.right ? ` in ${S.tries} cards` : ', none wrong'} and +${S.xp} XP. ${esc(W.next)}</p>
        <button class="btn-chunky btn-primary btn-xl" data-home>Back to the map</button></div></section>`;
    $('.btn-primary', root).focus({ preventScroll: true });
    say(`${head} ${line} ${(gives || []).map(rewardName).join(', ')} ${fry ? fry.words : ''}`);
    const holo = $('.is-holo .holo', root);
    if (holo) { bindHolo(holo, { species: who, tapFlips: false }).reveal(); sfx.newCatch(); if (joined?.shiny) setTimeout(() => sfx.shiny(), 700); } else sfx.win();
    afterRound(p, root);
  }
}
