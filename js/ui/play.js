import { mineArt } from '../core/looks.js';
import { active, save, setLand } from '../core/store.js';
import { TYPES, byId, MYTHIC_ID, FUTURE_ID } from '../data/creatures.js';
import { creatureArt, shinyStar } from '../core/art.js';
import { factsForTables, pickNext, onAnswer, cardFor, askWords, tellWords, factText, MISS, levelRank, LEVEL_LABEL, tableTier } from '../core/facts.js';
import { regionByKey, regionsOf, landOfKey, tablesFor, regionTag, currentLand } from '../core/lands.js';
import { holoCardHTML, bindHolo, typeChips, kidMark, kidLine } from './holo.js';
import { eqHTML, eqFit, withSigns } from './equation.js';
import { answer, seen, caught as catchIt, escaped, ball as giveBall, sighting, session } from '../core/actions.js';
import { syncNow } from '../core/sync.js';
import { pickEncounter, asLocal, shyPeek, ballForStreak, rollCatch, mythicCameo, BALLS, dexState } from '../core/game.js';
import { powerFor, powerLabel, GRUNTS, rivalReady, papa2Open, papa2Won } from '../core/battle.js';
import { RIVAL_NAME } from '../data/dividia.js';
import { dadJoke } from '../data/dadjokes.js';
import { trainerArt } from './trainerArt.js';
import { lessonHTML } from './trickArt.js';
import { limitReached, roundsToday, GOAL_ROUNDS } from '../core/playtime.js';
import { partnerOf } from '../core/game.js';
import { DUP_XP, arrivalLevel } from '../core/levels.js';
import { bridgePool, bridgeCount, legendVisit, legendFlyby, BRIDGE_NEED } from '../core/legends.js';
import { bridgeWords, bridgeWalk } from './map.js'; // walking across the bridge: where to, and the words
import { FAIR, wantsPack, shareWords } from '../core/fairshare.js';
import { heroHTML, holdSpin, warmSpin } from './heroSpin.js';
import { packHTML, packCatchHTML, animatePack } from './fairShare.js';
import { wantsBattle, WILD } from '../core/wild.js'; // [wild] wild levels and wild battles
import { renderBattle } from './battle.js';
import { GLITCHER, glitchesIn, metGlitcher, glitcherBattle } from '../core/glitcher.js'; import { glitchIn } from './glitch.js'; // Glitcher
import { ROCK, QUARRY, rockComes, metRock, rockBattle, ROCK_LEVELS } from '../core/rock.js'; import { quakeIn } from './rock.js'; // Rock-o-dile
import { voiceSupported, stop as stopVoice } from '../core/voice.js';
import { micMode, micButton } from './micMode.js';
import { sfx, setSound } from '../core/sound.js'; import { setHot } from '../core/music.js';
import { ballIcon, medal } from './home.js';
import { trainerLook, trainerImg } from './avatars.js';
import { ballSrc, sceneSrc, cssUrl, sceneKey, uiImg, itemImg, fxSrc, typeIcon, trainerFace, trainerBody, CARD_BACK } from '../core/assets.js';
import { trickyPool, markTrickyDone } from '../core/nextup.js';
import { fxImg, glowBall, unlockCardHTML, wireUnlockCard } from './moments.js';
import { wardrobeCheck } from './wardrobe.js';
import { quick } from '../core/prefs.js';
import { $, on, esc, sheet, wait, toast, soundButton, reducedMotion, setFlame, say, wirePad, guideKeys } from './dom.js';
import { secondChance, lanternGlow, offerHint, openScroll } from './items.js'; import { hintedMs, hintPlan, hintDue } from '../core/items.js'; import { hintWorthy } from '../core/facts.js'; import { afterRound } from './quests.js'; import { calmMode } from '../core/lightning.js'; // [systems] items, quests, Calm mode
import { firstGameGuide, finishFirstGame, wantsFirstGame, GUIDE_FACTS } from './firstGame.js';
import { noteRound } from './feedback.js';
import { saveAskHTML, wireSaveAsk } from './saveNudge.js'; // not saved yet: Teacher K asks, once in a while

// The belt's streak ball wears a little flame (it comes from your streak, and it's free).
const FLAME = '<svg viewBox="0 0 24 24"><path d="M12 1.8c.9 3.2-1.2 5-2.7 6.8C7.7 10.5 6.6 12.3 6.6 14.6a5.4 5.4 0 0 0 10.8 0c0-2.9-1.5-4.8-2.6-6.2-.3 1.6-1.1 2.5-2.1 3 .5-3.1-.1-6.5-.7-9.6z" fill="#FF8A3D" stroke="#14213D" stroke-width="1.8" stroke-linejoin="round"/></svg>';

// On the bridge's results: how far along Bridgeon is.
function bridgeCard(p) {
  const n = Math.min(bridgeCount(p), BRIDGE_NEED), here = n >= BRIDGE_NEED;
  return `<section class="res-card res-sec bridge-goal"><h2 class="res-h">${here ? 'Something is on the bridge!' : 'Something lives here...'}<span class="res-count">${n}/${BRIDGE_NEED}</span></h2>
    <span class="bar xp-bar"><span style="width:${Math.round((n / BRIDGE_NEED) * 100)}%"></span></span>
    <p>${here ? 'Keep crossing. It can show up on any card.' : `Get ${BRIDGE_NEED} missing numbers right to meet it.`}</p></section>`;
}

// table: one region's save key (7 or 'd7'), or nothing for a mixed round in the
// trainer's land. ask: MISS plays the round as missing-number cards (6 × ? = 42); with no
// table that is the Missing Number Bridge, over the multiply facts this trainer knows.
// cross: the land a bridge round walks to ('mul' or 'div', from Home). Only a FINISHED
// round crosses, right answers or wrong; leaving early stays put. It is carried here in
// memory only: nothing about it is saved.
export function renderPlay(root, go, { table, focus, guide, ask = null, cross = null } = {}) {
  const p = active();
  // A trainer who has never answered a card (say the app closed during Teacher K's
  // hello) gets the guided first game from any Play button, once.
  if (!guide && !focus && wantsFirstGame(p)) guide = true;
  setSound(p.settings.sound);
  const bridge = !guide && ask === MISS && (!table || landOfKey(table) === 'mul');
  const land = guide || bridge ? 'mul' : table ? landOfKey(table) : currentLand(p);
  const tables = table ? [table] : tablesFor(p, land);
  // focus 'tricky': a round of the facts that got away lately (from Home's Next up).
  const tricky = focus === 'tricky' ? trickyPool(p) : null;
  // guide: the guided first game with Teacher K (a few very easy cards).
  const pool = guide ? GUIDE_FACTS : tricky?.length ? tricky : bridge && !table ? bridgePool(p) : factsForTables(tables);
  const bestBefore = p.stats.bestStreak || 0;
  const goalBefore = roundsToday(p);
  const buddyBefore = partnerOf(p);
  const S = {
    n: 0, length: guide ? GUIDE_FACTS.length : p.settings.sessionLength, streak: 0, best: 0, correct: 0, answered: 0,
    recent: [], requeue: [], catches: [], levelUps: [], misses: [], startedAt: Date.now(),
    fact: null, species: null, shownAt: 0, input: '', phase: 'ask', mustType: null, listening: false, raf: 0,
  };
  const useVoice = !guide && p.settings.voice && voiceSupported();
  const landTables = regionsOf(land).map((r) => r.table);
  const tierBefore = Object.fromEntries(landTables.map((t) => [t, tableTier(p, t)]));
  // Warm up every ball picture, so a fast throw never cuts a half-loaded picture short.
  for (const k of Object.keys(BALLS)) for (const o of [false, true]) new Image().src = ballSrc(k, o);

  root.innerHTML = `
    <section class="screen play v2${guide ? ' guided' : ''}">
      <header class="play-top">
        <button class="icon-btn" data-exit aria-label="Stop practicing"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 L18 18 M18 6 L6 18" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></button>
        <div class="pips" aria-hidden="true">${Array.from({ length: S.length }, () => '<span></span>').join('')}</div>
        ${guide ? '<button class="pill guide-skip" data-guide-skip>Skip</button>' : ''}
        ${soundButton(p.settings.sound)}
        <div class="streak" data-tier="0" aria-live="polite" title="Streak: right answers in a row"><span class="streak-flame" aria-hidden="true"><svg viewBox="0 0 24 24"><path class="fl-out" d="M12 1.8c.9 3.2-1.2 5-2.7 6.8C7.7 10.5 6.6 12.3 6.6 14.6a5.4 5.4 0 0 0 10.8 0c0-2.9-1.5-4.8-2.6-6.2-.3 1.6-1.1 2.5-2.1 3 .5-3.1-.1-6.5-.7-9.6z" stroke="#14213D" stroke-width="1.5" stroke-linejoin="round"/><path class="fl-in" d="M12.1 10.6c.4 1.7-.6 2.6-1.3 3.5-.5.6-.9 1.3-.9 2.1a2.2 2.2 0 0 0 4.4 0c0-1.3-.7-2.1-1.2-2.8-.2.7-.5 1-1 1.2.2-1.4 0-2.7 0-4z"/></svg></span><span class="streak-num">0</span><span class="sr-only streak-sr"></span></div>
      </header>
      <div class="play-body">
        <div class="fly-lane" aria-hidden="true"><div class="mythic-fly">${creatureArt(byId(MYTHIC_ID), { mode: 'seen' })}</div></div>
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
            <button class="key key-del" data-k="del" aria-label="Delete"><svg viewBox="0 0 32 24" aria-hidden="true"><path d="M11 3h15.5A3.5 3.5 0 0 1 30 6.5v11a3.5 3.5 0 0 1-3.5 3.5H11a2.4 2.4 0 0 1-1.9-.9L2.6 12l6.5-8.1A2.4 2.4 0 0 1 11 3z" fill="currentColor"/><path d="M15.5 8.2l7.6 7.6m0-7.6l-7.6 7.6" stroke="#fff" stroke-width="2.9" stroke-linecap="round"/></svg></button>
            <button class="key" data-k="0">0</button>
            <button class="key key-go" data-k="go" aria-label="Check answer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 L10 17.5 L19 7" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
          </div>
          ${useVoice ? micButton() : ''}
        </div>
      </div>
    </section>`;

  if (calmMode(p)) root.querySelector('.play')?.classList.add('calm-mode'); // [systems] Calm mode hides the speed meter
  // Say it: a small mic button in the top bar, so the card gets the room.
  { const mic = root.querySelector('[data-mic]'); const snd = root.querySelector('.play-top .sound-btn'); if (mic && snd) snd.before(mic); }
  const el = {
    inner: $('.card-inner', root), front: $('.front', root), back: $('.back', root),
    val: $('.answer-val', root), hint: $('.answer-hint', root), pips: [...root.querySelectorAll('.pips span')],
    streak: $('.streak-num', root), stage: $('.stage', root), mic: $('[data-mic]', root),
    fly: $('.mythic-fly', root), donePile: $('.done-pile', root),
  };

  // Flip the card. The flip eases out fast and is edge-on after about 70 ms, so the
  // faces swap at 60 ms: the face turning away is never seen backwards, even when
  // its animated pieces sit on their own layers (which can ignore backface-visibility).
  let flipTimer = 0;
  function flip(toBack, ...extra) {
    clearTimeout(flipTimer);
    if (toBack) el.inner.classList.add('flipped', ...extra);
    else el.inner.classList.remove('flipped', 'wrong');
    flipTimer = setTimeout(() => el.inner.classList.toggle('back-up', toBack), 60);
  }

  // The answer shows in the card itself ("3 × 5 = ?"), and in the small field
  // under it for screen readers. Every slot shows the same input.
  function setInput(v) {
    S.input = v;
    root.querySelectorAll('.answer-val').forEach((x) => { x.textContent = v || ''; x.classList.toggle('empty', !v); });
    guideKeys(root, S.phase === 'learn' ? S.mustType : null, v || '');
  }

  // Streak: just a flame and the number of right answers in a row. When a streak
  // makes the throws a better ball (5 in a row: Super, 10: Mega; ballForStreak),
  // a short note pops in under the flame, and the belt's first ball shows it.
  function updateStreak() {
    el.streak.textContent = S.streak;
    const box = el.streak.closest('.streak');
    const ball = ballForStreak(p, S.streak);
    box.classList.toggle('hot', S.streak >= 3);
    setFlame(box, S.streak);
    box.querySelector('.streak-sr').textContent = `${S.streak} right in a row${ball === 'capture' ? '' : `. You throw ${BALLS[ball].name}s now`}`;
    if (S.streak > 0 && ball !== ballForStreak(p, S.streak - 1)) streakNote(box, ball);
  }
  let noteTimer = 0;
  function streakNote(box, ball) {
    root.querySelector('.streak-note')?.remove();
    clearTimeout(noteTimer);
    const n = document.createElement('div');
    n.className = 'streak-note';
    n.setAttribute('role', 'status');
    n.innerHTML = `${ballIcon(ball)}<span><b>${S.streak} in a row!</b> You throw ${BALLS[ball].name}s now.</span>`;
    box.after(n);
    noteTimer = setTimeout(() => { n.classList.add('out'); setTimeout(() => n.remove(), reducedMotion() ? 0 : 300); }, 1600);
  }

  // Ball belt: the free ball (better on a streak) plus any special balls you own.
  // The picked ball (gold ring, name at the left) is the one a right answer throws.
  function beltHTML(species) {
    S.pick = 'free';
    if (S.wildBattle) return ''; // [wild] a battle comes first; you pick the ball at the throw
    const free = ballForStreak(p, S.streak + 1);
    const owned = ['super', 'mega', 'legend'].filter((k) => (p.balls[k] || 0) > 0);
    if (!owned.length && free === 'capture') return '';
    S.freeKind = free;
    const rare = ['rare', 'legendary'].includes(species.rarity);
    const btn = (k, count, isFree) => `<button class="belt-ball${isFree ? ' on' : ''}" data-ball="${isFree ? 'free' : k}" aria-pressed="${isFree}" aria-label="${BALLS[k].name}${isFree ? (k === 'capture' ? '' : ', from your streak, free') : `, ${count} left`}">${ballIcon(k)}${isFree ? (k === 'capture' ? '' : `<span class="bb-badge streak-badge" aria-hidden="true">${FLAME}</span>`) : `<span class="bb-badge">${count}</span>`}</button>`;
    return `<div class="belt${rare && owned.length ? ' rare' : ''}" role="group" aria-label="Pick a ball. A right answer throws it.">
      <span class="belt-name" aria-hidden="true">${BALLS[free].name}</span>
      <span class="belt-balls">${btn(free, 0, true)}${owned.map((k) => btn(k, p.balls[k], false)).join('')}</span>
    </div>`;
  }

  function next() {
    if (S.n >= S.length) return finish();
    const id = guide ? GUIDE_FACTS[S.n] : pickNext(p, pool, S.recent, S.requeue, S.n);
    S.recent.push(id); if (S.recent.length > 3) S.recent.shift();
    S.fact = id;
    S.card = cardFor(id, ask);
    const at = S.card.table;
    const lingering = S.linger;
    S.linger = null;
    // A legendary of Dividia can turn up, once a round at most (core/legends.js).
    const legend = !guide && !lingering && !S.legend && S.n > 0 ? legendVisit(p, { land, table: at, ask }) : null;
    if (legend) S.legend = legend.id;
    // Never the same one twice in a row, visitors from the other half of the fact family, and
    // now and then a common one from anywhere, at a local's level (core/game.js). The guided first game keeps its own few cards as they are.
    const variety = guide ? undefined : { visitors: true, not: S.last };
    let species = lingering || legend || pickEncounter(p, at, variety);
    // [wild] Every wild Kaimon shows its level. Rare and legendary ones (and any far
    // above your Buddy) battle first; at most WILD.perRound of those in one round.
    const buddyLv = partnerOf(p).level;
    let lvl = lingering ? S.lingerLv : arrivalLevel(p, asLocal(species, at));
    if (!lingering && !legend && !guide && S.wildCount >= WILD.perRound) {
      for (let i = 0; i < 8 && wantsBattle(species, lvl, buddyLv); i++) { species = pickEncounter(p, at, variety); lvl = arrivalLevel(p, asLocal(species, at)); }
    }
    // Very rarely the picture tears, and Glitcher is there instead (core/glitcher.js). A miss
    // doesn't scare him off: he is on the next card too.
    const instead = !guide && !bridge && !lingering && !legend && S.rock !== 'again' && S.n > 0 && (S.glitch === 'again' || (!S.glitch && glitchesIn(p))) ? species : null;
    const comes = instead && S.glitch !== 'again';
    if (instead) { species = byId(GLITCHER); lvl = arrivalLevel(p, species); S.glitch = 'here'; }
    // In Foursquare Quarry the ground can shake, and Rock-o-dile climbs out (core/rock.js). A
    // miss doesn't scare it off either.
    if (at === QUARRY) S.fours = (S.fours || 0) + 1;
    const dug = !guide && !bridge && !lingering && !legend && !instead && (S.rock === 'again' || (!S.rock && at === QUARRY && rockComes(p, S.fours))) ? species : null;
    const shakes = dug && S.rock !== 'again';
    if (dug) { species = byId(ROCK); lvl = ROCK_LEVELS[0]; S.rock = 'here'; }
    S.wildLv = lvl;
    S.wildBattle = !guide && !lingering && wantsBattle(species, lvl, buddyLv);
    S.species = species;
    S.last = species.id;
    // Fair Share (Dividia): now and then a whole pack shows up (core/fairshare.js).
    S.pack = land === 'div' && !lingering && !S.wildBattle && wantsPack({ fact: id, species, n: S.n, had: S.packs });
    if (S.pack) S.packs = (S.packs || 0) + 1;
    const known = dexState(p, species.id) === 'caught';
    if (!lingering) seen(p, species.id);
    const region = regionByKey(at);
    // A visitor's chip shows its own type and says so. Everyone else's shows the region's type.
    const from = species.region !== at && !guide ? regionByKey(species.region) : null;
    const t = TYPES[region.type];
    root.style.setProperty('--rc', t.color);
    root.style.setProperty('--rl', t.light);
    root.style.setProperty('--ri', t.ink);
    root.style.setProperty('--scene', cssUrl(sceneSrc(bridge ? 'bridge' : sceneKey({ table: at }))));
    el.front.innerHTML = `
      <div class="card-head"><span class="chip wild-chip" aria-live="polite">${lingering ? `<strong>${esc(species.name)}</strong> is still here!` : `${S.pack ? 'A pack of' : 'Wild'} <strong>${esc(species.name)}</strong>${known ? '' : ' <span class="wild-new">New!</span>'}`}</span><span class="chip card-type" title="${esc(from ? `Visiting from ${from.name}` : region.name)}">${from ? `${typeIcon(species.type)}Visitor<span class="sr-only"> from ${esc(from.name)}</span>` : `${typeIcon(region.type)}${t.name}`}</span></div>
      <div class="qplate" style="${eqFit(S.card)}">${eqHTML(S.card)}<span class="power-strip" aria-hidden="true"><span class="power-fill"></span></span></div>
      ${S.pack ? packHTML(species, S.card) : `<div class="card-wild${lingering ? ' stay' : ''}${S.wildBattle ? ' strong' : ''}"><div class="wild-art">${creatureArt(species)}<span class="wild-lv" aria-label="Level ${S.wildLv}">Lv ${S.wildLv}</span></div>${S.wildBattle ? '<span class="wild-strong"><span>Strong one!</span> <span>Battle it first</span></span>' : ''}</div>
      ${beltHTML(species)}`}`;
    if (comes) glitchIn(el.front, creatureArt(instead), instead.name);
    if (shakes) quakeIn(el.front, creatureArt(dug), dug.name);
    el.front.classList.toggle('has-pack', !!S.pack);
    el.front.classList.toggle('has-belt', !!el.front.querySelector('.belt'));
    say(`${lingering ? `${species.name} is still here.` : `${S.pack ? 'A pack of' : 'Wild'} ${species.name}.`} ${S.pack ? shareWords(S.card) : askWords(S.card)}`);
    el.stage.dataset.left = Math.max(0, Math.min(2, S.length - S.n - 1));
    if (S.n === 0 && !S.dealt && !quick(p)) {
      // The first card is dealt face down (the Kaimon card back), then flips up.
      S.dealt = true;
      S.padAt = Infinity; // the pad waits for the flip
      el.back.innerHTML = `<img class="cover-art" src="${CARD_BACK}" alt="" draggable="false">`;
      el.back.classList.add('cover');
      el.inner.classList.add('no-anim', 'flipped', 'back-up');
      void el.inner.offsetWidth;
      el.inner.classList.remove('no-anim');
      el.stage.classList.add('dealing');
      setTimeout(() => {
        flip(false);
        S.padAt = performance.now() + 100;
        S.shownAt = performance.now();
        el.stage.classList.remove('dealing');
        setTimeout(() => { el.back.classList.remove('cover'); if (el.back.querySelector('.cover-art')) el.back.innerHTML = ''; }, 320);
      }, 560);
    } else {
      el.back.classList.remove('cover');
      el.back.innerHTML = '';
      el.front.classList.remove('catching');
      if (el.inner.classList.contains('flipped')) flip(false);
    }
    if (!S.wildBattle) warmSpin(S.pack ? 'split' : ballForStreak(p, S.streak + 1)); // the ball a right answer throws
    setInput('');
    el.hint.textContent = '';
    el.val.dataset.ph = '?';
    S.phase = 'ask';
    S.mustType = null; guideKeys(root, null);
    S.shownAt = S.lastKey = performance.now();
    // Teacher K's hint is never on a card when it is dealt. It pops in later, only
    // when it can help: a new fact or one missed lately or often (soon), or after
    // a few seconds with no key pressed on any card (core/items.js hintPlan).
    S.hintPlan = guide ? null : hintPlan(p, { n: S.n, worthy: hintWorthy(p, id), lastOffer: S.lastOffer });
    armHint();
    runPower();
    S.mic?.ready();
    el.pips.forEach((pip, i) => pip.className = i < S.n ? (S.results?.[i] ? 'done ok' : 'done') : i === S.n ? 'now' : '');
    flushKeys();
    if (G) { if (S.n > 0) G.deal(S.n, S.streak); return; }
    maybeMythic();
    lanternGlow(p, root); // [systems] Lucky Lantern
  }

  // Power meter: full for a quick answer, drains slowly, never runs out.
  function runPower() {
    cancelAnimationFrame(S.raf);
    const fill = $('.front .power-fill', root);
    // A transform (no layout) and a class change only when the color step changes,
    // so the meter costs next to nothing while a kid is typing.
    let cls = '', w = -1;
    const tick = () => {
      if (S.phase !== 'ask' || !fill.isConnected) return;
      const pw = powerFor(performance.now() - S.shownAt);
      const c = pw >= 0.9 ? 'power-fill max' : pw >= 0.6 ? 'power-fill hi' : 'power-fill';
      if (c !== cls) fill.className = cls = c;
      const nw = Math.round(pw * 400) / 400;
      if (nw !== w) fill.style.transform = `scaleX(${w = nw})`;
      S.raf = requestAnimationFrame(tick);
    };
    tick();
  }

  async function maybeMythic() {
    const who = mythicCameo(p);
    if (!who) return maybeShy();
    await wait(900);
    if (S.phase !== 'ask') return;
    const future = who === 'kairos';
    sighting(p, future);
    save();
    el.fly.innerHTML = creatureArt(byId(future ? FUTURE_ID : MYTHIC_ID), { mode: 'seen' });
    el.fly.classList.toggle('future', future);
    el.fly.classList.remove('go'); void el.fly.offsetWidth; el.fly.classList.add('go');
    sfx.mythic();
    if (future && (p.dex[FUTURE_ID]?.seen || 0) === 1) setTimeout(() => toast('Something huge flew past! It looked like it came from the future. Check your Kaidex.', 4200), 1400);
    else if (!future && p.mythic.sightings === 1) setTimeout(() => toast('Something flew past! Look for #109 in your Kaidex.', 3800), 1400);
  }

  // A shy Kaimon that isn't ready to be caught (Slip-o-croc) slides past now and then.
  async function maybeShy() {
    const s = shyPeek(p, S.card.table) || legendFlyby(p, { land, table: S.card.table });
    if (!s) return;
    await wait(900);
    if (S.phase !== 'ask') return;
    seen(p, s.id);
    save();
    el.fly.innerHTML = creatureArt(s, { mode: 'seen' });
    el.fly.classList.remove('future', 'go'); void el.fly.offsetWidth; el.fly.classList.add('go');
    toast(s.minBuddy ? `Something slipped past! It only comes close to a Buddy at Lv ${s.minBuddy}.` : `${s.name} flew past! Nobody has ever caught it.`, 3400);
  }

  async function submit(via = 'pad') {
    if (S.phase === 'learn') return checkRetype();
    if (S.phase !== 'ask' || !S.input) return;
    if (G?.waiting) { G.waiting = false; S.shownAt = performance.now(); }
    G?.answered();
    stopVoice();
    clearTimeout(hintTimer);
    S.phase = 'result';
    S.skip = false;
    S.answeredAt = performance.now();
    const ms0 = performance.now() - S.shownAt;
    const ms = S.hinted === S.n ? hintedMs(p, ms0) : ms0; // [systems] a hinted answer is never a fast one
    const ans = S.card.answer;
    const ok = parseInt(S.input, 10) === ans;
    if (!ok && await secondChance(p, S)) { answer(p, S.fact, false, ms, via, null, { ask, got: S.input }); onAnswer(S, S.fact, false); save(); S.phase = 'ask'; setInput(''); S.shownAt = S.lastKey = performance.now(); armHint(); runPower(); S.mic?.ready(); return; } // [systems] Second Chance Charm: the miss counts, the streak and the Kaimon stay
    const region = regionByKey(S.card.table);
    const xp0 = p.xp || 0, pl0 = partnerOf(p);
    const lv = answer(p, S.fact, ok, ms, via, null, { ask, got: S.input, xp: S.pack ? FAIR.xp : 0 });
    onAnswer(S, S.fact, ok);
    const gained = (p.xp || 0) - xp0;
    S.xp = (S.xp || 0) + gained;
    const pl1 = partnerOf(p);
    if (pl1.level > pl0.level) setTimeout(() => toast(pl1.stage > pl0.stage ? `${pl0.species.name} is evolving! Check the home screen.` : `${pl1.species.name} reached Lv ${pl1.level}!`, 2600), 1400);
    // The last Triple XP answer of the day: say so on the results (a toast here would cover the next card).
    if (lv.boosted && lv.boostLeft === 0) S.boostEnd = true;
    S.answered++;
    S.results = S.results || [];
    S.results[S.n] = ok;
    if (levelRank(lv.after) > levelRank(lv.before) && levelRank(lv.after) >= 2) S.levelUps.push({ id: S.fact, level: lv.after });

    if (ok) {
      S.correct++;
      S.streak++;
      S.best = Math.max(S.best, S.streak);
      sfx.correct();
      say(`Right! ${tellWords(S.card)}.`);
      if (S.wildBattle) return wildBattle(region, gained, lv, ms <= p.settings.fastMs); // [wild]
      if (S.pack) return fairShare(region, gained, lv, ms <= p.settings.fastMs);
      // The ball the player picked on the belt, or the free one (streaks upgrade it).
      let ball = ballForStreak(p, S.streak);
      if (S.pick !== 'free' && (p.balls[S.pick] || 0) > 0) { ball = S.pick; giveBall(p, S.pick, -1); }
      S.pick = 'free';
      const fast = ms <= p.settings.fastMs;
      const pw = powerFor(ms0); // [systems] the throw uses the real time
      cancelAnimationFrame(S.raf);
      // The guided first game: the first right answer always catches.
      const roll = G?.mustCatch() ? { caught: true, shakes: 2 } : rollCatch(S.species, ball, pw);
      const caught = roll.caught;
      let result = null;
      // The trainer's very first wild catch (only their starter so far) gets its own banner.
      const firstEver = caught && !Object.entries(p.dex).some(([id, e]) => e?.caught && byId(id)?.region !== 0);
      if (caught) result = catchIt(p, S.species.id, S.species, { lv: S.wildLv });
      if (result) result.firstEver = firstEver;
      if (caught) S.catches.push({ id: S.species.id, isNew: result.isNew, shiny: result.shiny });
      else { escaped(p, S.species.id); if (Math.random() < 0.5) { S.linger = S.species; S.lingerLv = S.wildLv; } }
      save();
      updateStreak();
      // Catch right on the card: the question shows its answer and the Kaimon spot
      // becomes the catch. No flip; a flip now only means a miss.
      el.front.classList.remove('has-belt');
      el.front.classList.add('catching');
      el.front.innerHTML = (`
        <div class="card-head"><span class="chip">${region.name}</span><span class="head-tags">${fast ? '<span class="chip card-type fast">Fast</span>' : ''}<span class="chip xp-chip">${itemImg('xp-star')}+${gained} XP${lv.boosted ? '<span class="x3" aria-hidden="true">×3</span><span class="sr-only">, triple XP</span>' : ''}</span></span></div>
        <div class="qplate done" style="${eqFit(S.card, { done: true })}">${eqHTML(S.card, { done: true })}</div>
        <div class="catch-zone${glowBall(ball) ? ' ball-glow' : ''}">
          <div class="catch-art">${result?.isNew ? fxImg('badge-burst', 'catch-halo') : ''}${creatureArt(S.species, { shiny: result?.shiny })}</div>
          <div class="catch-thrower" aria-hidden="true">${trainerImg(trainerLook(p), 'throw')}</div>
          <img class="catch-fx beam" src="${fxSrc('capture-beam')}" alt="" aria-hidden="true">
          <img class="catch-fx swirl" src="${fxSrc('capture-swirl')}" alt="" aria-hidden="true">
          <img class="catch-fx burst" src="${fxSrc('capture-burst')}" alt="" aria-hidden="true">
          <div class="throw-ball">${glowBall(ball) ? fxImg('shiny-ring', 'ball-aura') : ''}${heroHTML(ball, 'ball-svg ball-img', true)}</div>
        </div>
        <p class="catch-msg" aria-live="polite">${powerLabel(pw)} throw! ${BALLS[ball].name}!</p>`);
      S.skip = false;
      await animateCatch(roll, result, pw, ball);
      if (S.levelUps.length && S.levelUps[S.levelUps.length - 1].id === S.fact) {
        const l = S.levelUps[S.levelUps.length - 1];
        sfx.levelUp();
        toast(`${factText(S.fact)} reached ${LEVEL_LABEL[l.level]}!`);
      }
      S.phase = 'done';
      // Guided first game: Teacher K talks about the first catch, then Next moves on.
      if (caught && G?.caught(result.isNew, () => { if (S.phase === 'done') advance(); })) return;
      // Give a new Kaimon its moment; repeats stay quick but visible. Quick mode
      // keeps only a short look. A tap moves on at any time.
      const q = quick(p);
      await wait(caught ? (result.isNew ? (kidLine(S.species) ? 4200 : q ? 1500 : 2400) : (q ? 650 : 1300)) : (q ? 500 : 850));
      if (S.phase === 'done') advance();
    } else {
      S.streak = 0;
      updateStreak();
      S.misses.push(S.fact);
      sfx.wrong();
      save();
      cancelAnimationFrame(S.raf);
      // The wild Kaimon gets spooked and dashes off before the card flips to the lesson.
      const wild = el.front.querySelector('.card-wild');
      if (wild) {
        wild.classList.add('flee');
        wild.querySelector('.wild-art')?.insertAdjacentHTML('beforeend', '<span class="flee-bang" aria-hidden="true">!</span><span class="flee-dust" aria-hidden="true"><i></i><i></i><i></i></span>');
        const line = el.front.querySelector('.wild-chip');
        if (S.glitch === 'here' && S.species.id === GLITCHER) S.glitch = 'again';
        if (S.rock === 'here' && S.species.id === ROCK) S.rock = 'again';
        if (line) line.innerHTML = S.rock === 'again' && S.species.id === ROCK ? '<strong>Rock-o-dile</strong> ducked!' : S.glitch === 'again' ? '<strong>Glitcher</strong> flickered. Still close!' : `Oh no! <strong>${esc(S.species.name)}</strong> ran away!`;
        setTimeout(() => sfx.escape(), 380);
        await nap(reducedMotion() ? 150 : 1150); // a tap skips ahead to the lesson
        S.wake = null;
      }
      el.back.innerHTML = `
        <div class="card-head"><span class="chip">Not quite</span></div>
        <div class="card-q answer-reveal" style="${eqFit(S.card, { done: true })}">${eqHTML(S.card, { done: true })}</div>
        <div class="hint-scroll">${lessonHTML(p, S.card)}<span class="hint-teacher" aria-hidden="true">${trainerBody('teacher-k', 'point')}</span></div>
        <div class="retype"><span class="learn-teacher">${trainerFace('teacher-k')}</span><span class="retype-label">Type it to keep going</span><span class="answer-val empty" data-ph="${ans}"></span></div>`;
      flip(true, 'wrong');
      G?.wrong();
      S.phase = 'learn';
      S.mustType = ans;
      say(`Not quite. ${tellWords(S.card)}. Type ${ans} to keep going.`);
      setInput('');
      el.val.dataset.ph = `Type ${ans}`;
      setInput('');
      S.mic?.ready();
    }
  }

  // [wild] A strong wild Kaimon: the right answer starts a short wild battle (battle.js,
  // every move an answer). It opens on top of practice, and practice picks up after.
  async function wildBattle(region, gained, lv, fast) {
    S.phase = 'wild';
    S.wildCount = (S.wildCount || 0) + 1;
    S.linger = null;
    cancelAnimationFrame(S.raf);
    updateStreak();
    save();
    const sp = S.species, wildLv = S.wildLv;
    el.front.classList.remove('has-belt');
    el.front.classList.add('catching');
    el.front.innerHTML = `
      <div class="card-head"><span class="chip">${region.name}</span><span class="head-tags">${fast ? '<span class="chip card-type fast">Fast</span>' : ''}<span class="chip xp-chip">${itemImg('xp-star')}+${gained} XP${lv.boosted ? '<span class="x3" aria-hidden="true">×3</span><span class="sr-only">, triple XP</span>' : ''}</span></span></div>
      <div class="qplate done" style="${eqFit(S.card, { done: true })}">${eqHTML(S.card, { done: true })}</div>
      <div class="catch-zone wild-call"><div class="catch-art">${creatureArt(sp)}<span class="wild-lv">Lv ${wildLv}</span></div></div>
      <p class="catch-msg" aria-live="polite"><strong>${esc(sp.name)}</strong> wants to battle!</p>`;
    sfx.special();
    await wait(quick(p) ? 650 : 1100);
    S.mic?.pause();
    stopVoice();
    const xp0 = p.xp || 0;
    const host = document.createElement('div');
    host.className = 'wild-host';
    document.body.appendChild(host);
    document.documentElement.classList.add('wild-open');
    const rock = sp.id === ROCK;
    const him = sp.id === GLITCHER ? glitcherBattle(p) : rock ? rockBattle(p) : null;
    if (rock) { S.rock = 'met'; metRock(p); save(); } else if (him) { S.glitch = 'met'; metGlitcher(p); save(); }
    setHot(true); // the place's own tune, on its toes
    const out = await new Promise((resolve) => {
      renderBattle(host, (name, params) => resolve(params || {}), { kind: 'wild', wild: { species: sp, lv: wildLv, table: S.card.table, pool, streak: S.streak, ask: bridge ? ask : null, ...him } });
      host.firstElementChild?.classList.add('screen-in');
    });
    setHot(false);
    S.xp = (S.xp || 0) + ((p.xp || 0) - xp0);
    const closing = host;
    closing.classList.add('out');
    document.documentElement.classList.remove('wild-open');
    setTimeout(() => closing.remove(), reducedMotion() ? 0 : 220);
    const r = out.res;
    const zone = $('.catch-zone', el.front), msg = $('.catch-msg', el.front);
    if (out.caught && r) {
      S.catches.push({ id: sp.id, isNew: r.isNew, shiny: r.shiny });
      zone?.classList.add('caught');
      if (zone && r.isNew) holoReveal(zone, sp, r.shiny);
      else if (zone) zone.querySelector('.catch-art').innerHTML = `${r.isNew ? fxImg('badge-burst', 'catch-halo') : ''}${creatureArt(sp, { shiny: r.shiny })}`;
      if (msg) msg.innerHTML = r.dup ? `Caught ${esc(sp.name)}! <span class="catch-xp">+${DUP_XP} XP</span>` : `You caught ${esc(sp.name)}! <span class="catch-xp">Lv ${r.lv}</span>`;
      if (r.evolved?.length) setTimeout(() => toast(`${byId(r.evolved[0].from.split('.')[0]).name} is evolving! Check the home screen.`, 2600), 600);
    } else {
      zone?.classList.add('ran');
      if (msg) msg.innerHTML = out.left ? `You let <strong>${esc(sp.name)}</strong> go.` : `<strong>${esc(sp.name)}</strong> ${him ? him.big.ran || 'glitched away' : 'ran off'}. Good battle!`;
    }
    S.phase = 'done';
    await wait(quick(p) ? 500 : 900);
    if (S.phase === 'done') advance();
  }

  // Fair Share: the right answer deals the berries out, and the pack always joins.
  async function fairShare(region, gained, lv, fast) {
    cancelAnimationFrame(S.raf);
    const sp = S.species;
    const result = catchIt(p, sp.id, sp, { lv: S.wildLv });
    S.catches.push({ id: sp.id, isNew: result.isNew, shiny: result.shiny });
    save();
    updateStreak();
    el.front.classList.add('catching');
    el.front.innerHTML = `
      <div class="card-head"><span class="chip">${region.name}</span><span class="head-tags">${fast ? '<span class="chip card-type fast">Fast</span>' : ''}<span class="chip xp-chip">${itemImg('xp-star')}+${gained} XP${lv.boosted ? '<span class="x3" aria-hidden="true">×3</span><span class="sr-only">, triple XP</span>' : ''}</span></span></div>
      <div class="qplate done" style="${eqFit(S.card, { done: true })}">${eqHTML(S.card, { done: true })}</div>
      <div class="catch-zone fair absorbed">
        <div class="catch-art">${result.isNew ? fxImg('badge-burst', 'catch-halo') : ''}${creatureArt(sp, { shiny: result.shiny })}</div>
        ${packCatchHTML(sp, S.card)}
      </div>
      <p class="catch-msg" aria-live="polite">${S.card.answer} each. Fair share!</p>`;
    const zone = $('.catch-zone', el.front);
    await animatePack(zone, { nap, quick: quick(p), sfx });
    S.wake = null;
    zone.querySelector('.pack-share')?.remove();
    zone.classList.remove('absorbed');
    caughtNow(zone, $('.catch-msg', el.front), result, 'The pack joins you!');
    if (S.levelUps.length && S.levelUps[S.levelUps.length - 1].id === S.fact) {
      sfx.levelUp();
      toast(`${factText(S.fact)} reached ${LEVEL_LABEL[S.levelUps[S.levelUps.length - 1].level]}!`);
    }
    S.phase = 'done';
    const q = quick(p);
    await wait(result.isNew ? (q ? 1500 : 2400) : (q ? 650 : 1300));
    if (S.phase === 'done') advance();
  }

  function checkRetype() {
    if (parseInt(S.input, 10) === S.mustType) { sfx.tap(); S.phase = 'done'; advance(); }
    else { setInput(''); sfx.wrong(); }
  }

  // The throw: under 2 seconds, about half that in Quick mode, and a tap skips
  // straight to the result (nap() returns early once S.skip is set).
  const nap = (ms) => new Promise((res) => {
    if (S.skip) return res();
    const t = setTimeout(res, ms);
    S.wake = () => { clearTimeout(t); res(); };
  });
  async function animateCatch(roll, result, pw = 0.5, ball = 'capture') {
    const caught = roll.caught;
    const zone = $('.catch-zone', el.front);
    const msg = $('.catch-msg', el.front);
    const ballEl = $('.throw-ball img.ball-img', zone), spin = holdSpin($('.throw-ball .sp3', zone));
    const q = quick(p);
    const shakes = q ? Math.min(roll.shakes, 1) : roll.shakes;
    zone.classList.toggle('quick', q);
    // Your trainer slides in from the corner and throws, then slides back out
    // once the ball starts to shake.
    await nap(30);
    zone.classList.add('trainer-in');
    await nap(q ? 200 : 320);
    sfx.throw();
    // With its strip ready the ball turns once in 3D on the way, front again as it lands.
    // Without it, it spins flat.
    zone.style.setProperty('--spin', spin.ready ? '-14deg' : '-' + (360 + Math.round(pw * 540)) + 'deg');
    zone.classList.toggle('spun', spin.ready);
    zone.classList.add('thrown');
    if (spin.ready) spin.turn({ ms: q ? 260 : 380 });
    await nap(q ? 300 : 420);
    spin.end();
    // The ball pops open and pulls the Kaimon in with a beam of light, then snaps shut.
    if (ballEl) ballEl.src = ballSrc(ball, true);
    zone.classList.add('absorbed');
    await nap(q ? 120 : 220);
    if (ballEl) ballEl.src = ballSrc(ball);
    zone.classList.add('shut', 'trainer-out');
    for (let i = 0; i < shakes; i++) { await nap(q ? 200 : 260); sfx.wobble(); zone.classList.toggle('wob'); }
    await nap(shakes ? (q ? 140 : 220) : 120);
    S.wake = null;
    if (caught) caughtNow(zone, msg, result);
    else {
      if (ballEl) ballEl.src = ballSrc(ball, true);
      zone.classList.add('escaped');
      sfx.escape();
      msg.textContent = roll.shakes === 2 ? 'Argh! So close! The answer still counts.' : roll.shakes === 1 ? 'It broke free! The answer still counts.' : 'It popped right out! The answer still counts.';
    }
  }

  // A Kaimon you never had before shows up as its Kaidex card (holo.js). It comes in back
  // first and turns round once. A finger spins it; a tap still moves on to the next question.
  function holoReveal(zone, s, shiny, head = 'New Kaimon!') {
    zone.classList.add('holo-in');
    zone.insertAdjacentHTML('beforeend', `<div class="catch-holo"><div class="catch-holo-in">${holoCardHTML(s, { shiny, num: '#' + String(s.num).padStart(3, '0'), foot: `<span class="holo-types">${typeChips(s)}</span>` })}<strong class="holo-new" aria-hidden="true">${head}</strong></div></div>`);
    // Between the answer and the message, whatever their sizes are on this screen.
    const box = zone.querySelector('.catch-holo'), z = zone.getBoundingClientRect(), of = (sel) => $(sel, el.front)?.getBoundingClientRect();
    const top = of('.qplate'), low = of('.catch-msg');
    if (top) box.style.top = `${Math.max(0, top.bottom - z.top + 8)}px`;
    if (low) box.style.bottom = `${Math.max(0, z.bottom - low.top + 18)}px`;
    bindHolo(zone.querySelector('.holo'), { species: s, tapFlips: false }).reveal();
  }

  // It joined: the Kaimon pops back up, and a new one gets its banner.
  function caughtNow(zone, msg, result, lead = '') {
    zone.classList.add('caught');
    if (result.shiny) { zone.classList.add('shiny-catch'); setTimeout(() => sfx.shiny(), 700); }
    const s = S.species;
    const shinyTag = result.shiny ? `<span class="tags"><span class="new-tag shiny-tag">${shinyStar()}Shiny! A rare sparkly one!</span></span>` : '';
    if (result.isNew) {
      sfx.newCatch();
      const head = result.firstEver ? 'Your first catch!' : 'New Kaimon!';
      const kid = kidLine(s); // drawn by a kid: said once, with the first catch
      msg.innerHTML = `You caught ${esc(s.name)}! <span class="catch-xp">Lv ${result.lv}</span>${shinyTag}${kid ? `<span class="catch-kid">${kidMark()}<span>${esc(kid)}</span></span>` : ''}`;
      holoReveal(zone, s, result.shiny, head); // after the words, so the card fits above them
    } else {
      sfx.caught();
      // Already have one: yours gets stronger. Otherwise a new one joins at its own level.
      msg.innerHTML = result.dup ? `Caught ${esc(s.name)}! <span class="catch-xp">+${DUP_XP} XP</span>${shinyTag}` : `Caught ${esc(s.name)}! <span class="catch-xp">Lv ${result.lv}</span>${shinyTag}`;
    }
    if (result.evolved?.length) setTimeout(() => toast(`${byId(result.evolved[0].from.split('.')[0]).name} is evolving! Check the home screen.`, 2600), 900);
    if (lead) msg.insertAdjacentHTML('afterbegin', `${lead} `);
  }

  // Done with a card: it slides off to the done pile, and the next one is dealt
  // from the deck (which gets smaller as you go).
  async function advance() {
    if (S.phase !== 'done') return;
    S.phase = 'moving';
    const card = root.querySelector('.card3d');
    const calm = reducedMotion();
    if (card && !calm) {
      card.classList.add('card-out');
      await wait(quick(p) ? 180 : 260);
    }
    S.n++;
    if (S.n >= S.length) { card?.classList.remove('card-out'); return next(); }
    if (card) {
      // Reset the flip instantly while the card is off screen, then deal the next one in.
      el.inner.classList.add('no-anim');
      el.inner.classList.remove('flipped', 'wrong', 'back-up');
      void el.inner.offsetWidth;
      el.inner.classList.remove('no-anim');
      card.classList.remove('card-out');
      if (!calm) { card.classList.remove('card-in'); void card.offsetWidth; card.classList.add('card-in'); }
    }
    el.donePile && (el.donePile.dataset.n = Math.min(3, S.n));
    next();
  }

  function finish() {
    if (S.answered) noteRound(); // the rating prompt waits for one (feedback.js)
    if (G) G.answered();
    S.mic?.destroy();
    stopVoice();
    endTime();
    if (tricky) markTrickyDone(p);
    const newBadges = [];
    for (const t of landTables) {
      const now = tableTier(p, t);
      if (now && levelRank(now) > levelRank(tierBefore[t] || 'learning')) { newBadges.push({ t, tier: now }); giveBall(p, 'legend', 1); }
    }
    // The Missing Number Bridge is the long way across: the round is done, so the trainer is
    // on the far side. The land is set the way the ferry sets it; no fare is used or paid.
    const walked = bridgeWalk({ bridge: bridge && !table, cross, here: currentLand(p) });
    if (walked) setLand(p, walked);
    save();
    syncNow();
    document.getElementById('toast')?.classList.remove('show');
    // Team Papa sometimes jumps out at the end of a practice.
    const ambush = !guide && S.answered >= 8 && Math.random() < 0.3 && !limitReached(p);
    const grunt = 1 + Math.floor(Math.random() * 6);
    // Dividia: a rival battle or Papa's second gym that is waiting shows up here until it is won.
    const rival = land === 'div' && !limitReached(p) ? rivalReady(p) : null;
    const invite = rival ? { kind: 'rival', table: rival, head: `${esc(RIVAL_NAME)} is waving at you!`, text: `You have ${rival} Dividia badges. Time for a rival battle!` }
      : land === 'div' && papa2Open(p) && !papa2Won(p) && !limitReached(p) ? { kind: 'dboss', head: 'Papa’s second gym is open!', text: 'You won every Dividia badge. Boss Papa is waiting.' } : null;
    const uniq = [];
    for (const c of S.catches) { const u = uniq.find((x) => x.id === c.id); if (!u) uniq.push({ ...c }); else { u.isNew ||= c.isNew; u.shiny ||= c.shiny; } }
    const ups = [];
    for (const l of S.levelUps) { const i = ups.findIndex((x) => x.id === l.id); if (i < 0) ups.push(l); else ups[i] = l; }
    ups.sort((x, y) => levelRank(y.level) - levelRank(x.level));

    // Results: celebrate, then one big "Play again" so the next round is one tap away.
    const n = S.answered, ok = S.correct, acc = n ? ok / n : 0;
    const tone = acc >= 0.9 ? 'great' : acc >= 0.7 ? 'good' : acc >= 0.5 ? 'ok' : 'tough';
    const title = { great: 'Amazing round', good: 'Great round', ok: 'Nice work', tough: 'Good practice' }[tone];
    const sub = n && ok === n ? 'Every single card right!' : `${S.misses.length ? 'Missed ones come back soon for another try.' : 'Keep it going!'}`;
    const pose = { great: 'kaizo-cheer', good: 'kaizo-cheer', ok: 'kaizo-wave', tough: 'kaizo-hint' }[tone];
    const party = tone === 'great' || tone === 'good';
    const buddy = partnerOf(p);
    const leveled = buddy.level > buddyBefore.level, evolved = buddy.stage > buddyBefore.stage;
    const newBest = S.best > bestBefore && S.best >= 3;
    const results = Array.from({ length: n }, (_, i) => !!S.results?.[i]);
    const shown = ups.slice(0, 8);
    // A new Wardrobe color from this round's right answers.
    const wear = guide ? [] : wardrobeCheck(p);
    root.innerHTML = `
      <section class="screen summary res res-${tone}">
        <div class="res-grid">
          <div class="res-col">
            <div class="res-hero">
              <div class="res-mascot" aria-hidden="true">${party ? `<img class="res-burst" src="${fxSrc('badge-burst')}" alt="" draggable="false">` : ''}${uiImg(pose, 'res-kaizo')}</div>
              <div class="res-hero-text">
                <h1 class="screen-title res-title">${title}, ${esc(p.name)}!</h1>
                ${walked ? `<p class="res-walk" role="status">${esc(bridgeWords(walked).arrived)}</p>` : ''}
                <p class="res-sub">${sub}</p>
                ${goalBefore < GOAL_ROUNDS && roundsToday(p) >= GOAL_ROUNDS ? `<span class="res-goal"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 L10 17.5 L19 7" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>Today's goal done!</span>` : ''}
              </div>
            </div>
            <div class="res-card res-score">
              <div class="res-big" role="img" aria-label="${ok} of ${n} cards right"><strong>${ok}<span>/${n}</span></strong><small>cards right</small></div>
              <div class="res-mini">
                <span class="res-stat">${itemImg('streak-flame', 'res-ic')}<span><b>${S.best}</b> best streak${newBest ? '<em>New best!</em>' : ''}</span></span>
                <span class="res-stat">${ballIcon('capture')}<span><b>${S.catches.length}</b> caught</span></span>
              </div>
              <div class="res-pips" aria-hidden="true">${results.map((r, i) => `<i class="${r ? 'ok' : 'miss'}" style="--i:${i}"></i>`).join('')}</div>
            </div>
            ${guide ? '' : saveAskHTML(p)}
            <div class="res-card res-buddy${leveled ? ' up' : ''}">
              <span class="res-buddy-art">${leveled ? `<img class="res-glow" src="${fxSrc('evolve-glow')}" alt="" aria-hidden="true" draggable="false">` : ''}${mineArt(p, buddy.species)}</span>
              <span class="res-buddy-text">
                <strong>${evolved ? `${esc(buddyBefore.species.name)} is evolving!` : leveled ? `${esc(buddy.species.name)} reached Lv ${buddy.level}!` : `${esc(buddy.species.name)} got stronger`}</strong>
                <span class="bar xp-bar"><span style="width:${Math.round((buddy.into / buddy.need) * 100)}%"></span></span>
                <small><span class="res-xp">${itemImg('xp-star', 'res-ic')}+${S.xp || 0} XP</span>${evolved ? ' Go Home to see it.' : buddy.max ? ' Top level!' : ` ${Math.ceil(buddy.need - buddy.into)} XP to Lv ${buddy.level + 1}`}</small>
                ${S.boostEnd ? '<small class="res-boost">That was your last Triple XP for today. It comes back tomorrow!</small>' : ''}
              </span>
            </div>
          </div>
          <div class="res-col">
            ${newBadges.map((b) => `<div class="res-card res-newmedal">
              <span class="res-newmedal-art" aria-hidden="true"><img class="res-burst" src="${fxSrc('badge-burst')}" alt="" draggable="false">${itemImg('medal-' + b.tier)}</span>
              <span class="res-newmedal-text"><strong>${LEVEL_LABEL[b.tier]} medal for the ${withSigns(regionTag(b.t))}!</strong><small>You won a Legend Ball.</small></span>
              <span class="res-newmedal-ball" aria-hidden="true">${ballIcon('legend')}</span>
            </div>`).join('')}
            ${wear.length ? unlockCardHTML(p, wear, { cls: 'res-wd' }) : ''}
            <section class="res-card res-sec">
              <h2 class="res-h">${ballIcon('capture')}Caught this round${uniq.length ? `<span class="res-count">${S.catches.length}</span>` : ''}</h2>
              ${uniq.length ? `<div class="res-catches">${uniq.map((c, i) => { const s = byId(c.id); return `<div class="res-catch${c.isNew ? ' new' : ''}" style="--i:${i}">${creatureArt(s, { shiny: c.shiny })}<span${s.name.length > 10 ? ' class="long"' : ''}>${esc(s.name)}</span>${c.isNew ? '<em>New!</em>' : ''}</div>`; }).join('')}</div>`
                : `<p class="res-empty">${uiImg('kaizo-oops', 'res-empty-kaizo')}<span>No catches this time. Fast answers throw harder!</span></p>`}
            </section>
            ${bridge && !p.dex.bridgeon?.caught ? bridgeCard(p) : ''}
            <section class="res-card res-sec">
              <h2 class="res-h"><img class="res-h-ic" src="${fxSrc('levelup-wings')}" alt="" aria-hidden="true" draggable="false">Medals moving up${ups.length ? `<span class="res-count">${ups.length}</span>` : ''}</h2>
              ${ups.length ? `<div class="res-facts">${shown.map((l, i) => `<span class="res-fact lvl-${l.level}" style="--i:${i}">${itemImg('medal-' + l.level, 'res-fact-medal')}<b>${withSigns(factText(l.id))}</b><small>${LEVEL_LABEL[l.level]}</small></span>`).join('')}${ups.length > shown.length ? `<span class="res-fact more">+${ups.length - shown.length} more</span>` : ''}</div>`
                : `<p class="res-empty">${uiImg('kaizo-think', 'res-empty-kaizo')}<span>Get facts right and fast on different days to move them up: Bronze, Silver, Gold, then Star.</span></p>`}
            </section>
            ${invite ? `<div class="ambush">
              <span class="ambush-av">${trainerArt({ kind: invite.kind })}</span>
              <div class="ambush-text"><strong>${invite.head}</strong><p>${invite.text}</p></div>
              <button class="btn-chunky" data-invite>Battle!</button>
            </div>` : ambush ? `<div class="ambush">
              <span class="ambush-av">${trainerArt({ kind: 'grunt', grunt })}</span>
              <div class="ambush-text"><strong>${esc(GRUNTS[grunt - 1])} jumps out!</strong><p>${esc(dadJoke('appear', land))}</p></div>
              <button class="btn-chunky" data-ambush>Battle!</button>
            </div>` : ''}
          </div>
        </div>
        <div class="res-actions${guide ? ' guided' : ''}">
          ${guide ? `<button class="btn-chunky res-again res-again-sm" data-again>Play again</button>
          <button class="btn-chunky btn-primary btn-xl res-go-home" data-home>Go home<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12 H18 M13 6.5 L18.5 12 L13 17.5" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>` : `<button class="btn-chunky res-home" data-home>Home</button>
          <button class="btn-chunky btn-primary btn-xl res-again" data-again>Play again<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12 H18 M13 6.5 L18.5 12 L13 17.5" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`}
        </div>
      </section>`;
    wireSaveAsk(root, go);
    afterRound(p, root); // [systems] quest and milestone rewards
    if (newBadges.length || wear.length) setTimeout(() => sfx.levelUp(), 250);
    else if (party) setTimeout(() => sfx.win(), 250);
    on(root, 'click', '[data-again]', () => go(limitReached(p) ? 'home' : 'play', { table, focus, ask }));
    on(root, 'click', '[data-home]', () => go('home', guide ? { guide: 'next' } : walked ? { walked: true } : {}));
    if (G) G.results();
    if (wear.length) wireUnlockCard(root.querySelector('.res-wd'), p, wear, { onOpen: () => go('trainer', { wardrobe: true }) });
    on(root, 'click', '[data-invite]', () => go('battle', { kind: invite.kind, table: invite.table }));
    on(root, 'click', '[data-ambush]', () => go('battle', { kind: 'grunt', grunt }));
  }


  // Count play time even if the app is closed mid-session: when the app is hidden,
  // record the time so far, and carry on from there if the player comes back.
  const screenEl = root.firstElementChild;
  const flushTime = () => {
    if (!document.body.contains(screenEl)) { document.removeEventListener('visibilitychange', flushTime); return; }
    if (!document.hidden || S.done) return;
    if (!S.answered) return;
    session(p, Date.now() - S.startedAt, S.best, !!S.flushed);
    S.flushed = true; S.startedAt = Date.now(); save(); syncNow();
  };
  document.addEventListener('visibilitychange', flushTime);
  const endTime = () => { S.done = true; document.removeEventListener('visibilitychange', flushTime); session(p, Date.now() - S.startedAt, S.best, !!S.flushed); };
  // Input handlers
  // Number pad: every tap lands on finger down (dom.js wirePad). Taps while a card
  // is busy are never just lost:
  // - during the throw (or the "ran away" moment): a tap skips ahead, like tapping
  //   the card (but not a double tap of the check key right after answering);
  // - once the catch is shown: a tap moves on to the next card;
  // - while the next card slides in: digits wait and land on the new card.
  function typeKey(v, quiet = false) {
    if (S.phase === 'ask') G?.key();
    if (!quiet) v === 'del' ? sfx.keyDel() : sfx.key(v);
    if (v === 'del') setInput(S.input.slice(0, -1));
    else if (S.input.length < 3) setInput(S.input + v);
    if (S.phase === 'ask') { S.lastKey = performance.now(); armHint(); }
    if (S.phase === 'learn' && S.input.length >= String(S.mustType).length) checkRetype();
  }
  S.queued = [];
  function flushKeys() {
    const q = S.queued; S.queued = [];
    if (S.phase === 'ask' || S.phase === 'learn') q.forEach((v) => typeKey(v, true));
  }
  // The first card: a double tap on Play lands its second tap here, so the pad waits until
  // the card has flipped up (or half a second, when it is dealt face up). What counts is when
  // the finger came down: a slow device may only get to the tap later.
  S.padAt ??= performance.now() + 500;
  wirePad(root, (v, k, e) => {
    if (S.n === 0 && Math.min(performance.now(), e?.timeStamp || Infinity) < S.padAt) return;
    if (S.phase === 'done') { advance(); return; }
    if (S.phase === 'result') {
      if (!S.skip && performance.now() - (S.answeredAt || 0) > 400) { S.skip = true; S.wake?.(); }
      return;
    }
    if (S.phase === 'moving') {
      if (v !== 'go' && S.queued.length < 3) { S.queued.push(v); v === 'del' ? sfx.keyDel() : sfx.key(v); }
      return;
    }
    if (v === 'go') return submit('pad');
    if (S.phase !== 'ask' && S.phase !== 'learn') return;
    typeKey(v);
  });
  // Teacher K's hint pops in when it is due (see next()). One timer, moved along
  // by every key press.
  let hintTimer = 0;
  function armHint() {
    clearTimeout(hintTimer);
    if (S.phase !== 'ask' || !S.hintPlan || S.hinted === S.n || el.front.querySelector('[data-scroll]')) return;
    const at = hintDue(S.hintPlan, { shownAt: S.shownAt, lastKey: S.lastKey, typed: !!S.input });
    const card = S.n;
    hintTimer = setTimeout(() => {
      if (S.phase !== 'ask' || S.n !== card || S.hinted === S.n) return;
      if (offerHint(p, el.front)) S.lastOffer = S.n;
    }, Math.max(0, at - performance.now()));
  }
  on(root, 'click', '.card3d', () => {
    if (S.phase === 'done') advance();
    else if (S.phase === 'result' && !S.skip) { S.skip = true; S.wake?.(); }
  });
  on(root, 'click', '[data-scroll]', (e) => { e.stopPropagation(); if (S.phase === 'ask') openScroll(p, S, el.front); }); // [systems] Hint Scroll
  on(root, 'click', '[data-ball]', (e, b) => {
    e.stopPropagation();
    if (S.phase !== 'ask') return;
    sfx.tap();
    S.pick = b.dataset.ball;
    warmSpin(S.pick === 'free' ? S.freeKind : S.pick);
    root.querySelectorAll('[data-ball]').forEach((x) => { const on = x.dataset.ball === S.pick; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
    const name = root.querySelector('.belt-name');
    if (name) {
      name.textContent = BALLS[S.pick === 'free' ? S.freeKind : S.pick].name;
      name.classList.remove('pop'); void name.offsetWidth; name.classList.add('pop');
    }
  });
  on(root, 'click', '[data-exit]', () => {
    const sh = sheet(`<h2>Stop practicing?</h2><p>Your catches and progress are saved.</p><div class="sheet-actions"><button class="btn-chunky" data-stop>Stop</button><button class="btn-chunky btn-primary" data-close>Keep going</button></div>`);
    sh.el.querySelector('[data-stop]').addEventListener('click', () => { sh.close(); S.mic?.destroy(); stopVoice(); endTime(); if (guide) finishFirstGame(p); save(); syncNow(); go('home'); });
  });
  // Skip the guided first game: straight to Home, and it never comes back.
  on(root, 'click', '[data-guide-skip]', () => { sfx.tap(); S.mic?.destroy(); stopVoice(); G?.end(); if (S.answered) endTime(); else S.done = true; finishFirstGame(p); save(); go('home'); });
  if (el.mic) {
    let bubbleTimer = 0;
    const bubble = (msg) => {
      let b = root.querySelector('.voice-bubble');
      if (!b) { b = document.createElement('div'); b.className = 'voice-bubble'; b.setAttribute('role', 'status'); root.querySelector('.pad-wrap').appendChild(b); }
      b.textContent = msg;
      b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
      clearTimeout(bubbleTimer);
      bubbleTimer = setTimeout(() => b.classList.remove('show'), 3200);
    };
    S.mic = micMode({
      btn: el.mic, profile: p, say: bubble,
      waiting: () => S.phase === 'ask' || S.phase === 'learn',
      onPartial: (n) => { setInput(String(n)); if (S.phase === 'ask') { S.lastKey = performance.now(); armHint(); } },
      onResult: (n) => { setInput(String(n)); if (S.phase === 'learn') checkRetype(); else if (S.phase === 'ask') submit('voice'); },
    });
    S.mic.ready();
  }
  const onKey = (e) => {
    if (!document.body.contains(root.querySelector('.play'))) { document.removeEventListener('keydown', onKey); return; }
    if (document.querySelector('.sheet-wrap, .wild-host')) return; // [wild] a wild battle has its own keys
    if (e.target.closest?.('.coach') && (e.key === 'Enter' || e.key === ' ')) return; // Teacher K's button
    if (/^[0-9]$/.test(e.key)) $(`[data-k="${e.key}"]`, root)?.click();
    else if (e.key === 'Backspace') $('[data-k="del"]', root)?.click();
    else if (e.key === 'Enter') { e.preventDefault(); if (S.phase === 'done') advance(); else submit('keyboard'); }
  };
  document.addEventListener('keydown', onKey);

  // The guided first game: Teacher K's coach marks ride along with the round.
  const G = guide ? firstGameGuide(p, { onReady: () => { G.waiting = false; S.shownAt = performance.now(); } }) : null;
  updateStreak();
  next();
  if (G) { G.waiting = true; G.start(); }
}
