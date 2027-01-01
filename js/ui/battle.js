// Flashcard battles. Every move is an answer: right answers attack, wrong answers
// let the other side hit back. Rewards come only from answering.
import { mineArt } from '../core/looks.js';
import { kidMark, kidLine } from './holo.js';
import { papaJoins, papaJoinLine } from '../core/papaJoin.js';
import { showPapaJoins } from './papaJoin.js';
import { active, save } from '../core/store.js';
import { TYPES, byId, MYTHIC_ID } from '../data/creatures.js';
import { creatureArt } from '../core/art.js';
import { factsForTables, pickNext, onAnswer, cardFor, askWords, tellWords, factText, missCard, MISS } from '../core/facts.js';
import { regionByKey, regionsOf, regionTag } from '../core/lands.js';
import { eqHTML, withSigns, DIV_SIGN } from './equation.js';
import { lessonInline } from './trickArt.js';
import { answer, ball as giveBall, battle as recordBattle, session, caught as catchIt, escaped } from '../core/actions.js';
import { myTeam, opponent, attack, powerFor, powerLabel, moveName, HIT_BACK, rewardFor, gymOpen } from '../core/battle.js';
import { BALLS, ballForStreak } from '../core/game.js';
import { WILD, wildOpponent, wildHitBack, throwNow, rollWildCatch, runLine } from '../core/wild.js'; import { calmMode } from '../core/lightning.js'; // [wild] wild battles
import { SHARE, DUP_XP } from '../core/levels.js';
import { syncNow } from '../core/sync.js';
import { dadJoke, DAD_JOKES } from '../data/dadjokes.js';
import { DIV_GYMS } from '../data/dividia.js';
import { KEEPER, LAST, canBattleBird, clearChamber } from '../core/isle.js'; // the Cave of X
import { nozomiQuest, winFinale } from '../core/nozomi.js'; // Nozomi's Swim Lessons
import { goInside, lairFx, solved } from './isleFx.js'; // and its special effects: nothing waits for them
import { SPLIT, stretch, splitStep, splitHit, papa2Open, rivalReady, RIVAL_AT, rivalKey } from '../core/battle.js';
import { voiceSupported, stop as stopVoice } from '../core/voice.js';
import { micMode, micButton } from './micMode.js';
import { sfx, setSound, unlock } from '../core/sound.js';
import { ballIcon } from './home.js';
import { teamSheet } from './teamPicker.js';
import { trainerArt, trainerFull, playerArt, CHAMP_LINES } from './trainerArt.js';
import { fxImg, poseSwap, glowBall, kairoArrive, kairoCaught, legendThrow } from './moments.js';
import { heroHTML, holdSpin, turnOnce, warmSpin } from './heroSpin.js';
import { sceneSrc, cssUrl, sceneKey, fxSrc, typeIcon, badgeImg, ballSrc, trainerFace, trainerKey } from '../core/assets.js';
import { quick } from '../core/prefs.js';
import { limitReached } from '../core/playtime.js';
import { startMusic, stopMusic, setPinch, battlePlace } from '../core/music.js';
import { $, on, esc, signText, xText, sheet, reducedMotion, soundButton, setFlame, fitHpName, say, wirePad, guideKeys } from './dom.js';
import { shootFx } from './shot.js';
import { secondWindNow, isFinalRep, finaleHit, finaleCards, lossLine, WIND_LINES, WIND_BACK } from '../core/finale.js'; import { spinArt, catchTurn } from './kaiSpin.js'; import { setLift } from '../core/music.js'; // the finale at Papa's second gym
import { tear, breakUp } from './glitch.js'; // Glitcher's effects
import { plateBreak, platesHTML } from './rock.js'; // Rock-o-dile's stone armor
import { vsHint, matchType, matchTypes } from '../data/types.js'; import { typesGuide } from './typesGuide.js'; // [types] type matchups
import { pendingPrize } from '../core/surprise.js'; import { byId as wearItem } from '../core/wardrobe.js'; import { hatPic } from './wardrobe.js'; import { trainerLook as lookFor, charLook } from './avatars.js'; // a surprise's Boss Papa prize
import { canSnack, useSnack, itemCount, claimSurprisePrize } from '../core/items.js'; import { towerCrystal } from '../core/tower.js'; import { claimGymCrystals } from '../core/megas.js'; import { itemIcon } from './items.js'; // [systems] Power Snack

// Special hit-back moves for the big opponents. Papazilla lifts.
const FOE_MOVES = { papa: 'Dumbbell Drop', legend: 'Hundred Blast', mythic: 'Dream Burst' };
// The ball each side throws. Yours is a Capture Ball; Gym Leaders use Super Balls,
// Boss Papa a Mega Ball.
const FOE_BALL = { rival: 'super', dboss: 'mega', champ: 'super', quiz: 'super', boss: 'mega', grunt: 'capture' };
// What each Gym Leader says when they hand over their badge. Kind, never sore.
const GIFT_LINES = {
  ...Object.fromEntries(Object.entries(DIV_GYMS).map(([k, g]) => [k, g.gift])), // Dividia
  1: 'You beat me! Your ones were mighty too.',
  2: 'What a battle, matey! You sailed right through the twos.',
  3: 'Whew, that was hot! Your threes are on fire.',
  4: 'You flew right past me! Your fours are sky high.',
  5: 'Zap! You were as fast as lightning.',
  6: 'Brilliant! Your sixes are as sharp as crystals.',
  7: 'Great hustle! You made the sevens look easy.',
  8: 'Every gear clicked! Your eights work perfectly.',
  9: 'You found every nine, even in the dark.',
  10: 'You showed me everything. The sky is yours!',
};
// When Boss Papa loses, only his good-sport lines fit; the rest are for his hello.
const LOSING = /you beat me|you win|remind me of/i;
const pickOf = (list) => list[Math.floor(Math.random() * list.length)];
const bossLoses = () => { const l = DAD_JOKES.boss.filter((j) => LOSING.test(j)); return l.length ? pickOf(l) : dadJoke('boss'); };
const bossHello = () => { const l = DAD_JOKES.boss.filter((j) => !LOSING.test(j)); return l.length ? pickOf(l) : dadJoke('boss'); };
// Boss Papa calls out his partner. Gym puns, of course.
const PAPAZILLA_LINES = [
  'Papazilla, come on out! Don\u2019t worry, I\u2019ll spot you.',
  'Papazilla! It\u2019s leg day. Show them your squats!',
  'Time for the heavy lifting. Papazilla, you\u2019re up!',
];

// The other side of the result card. Teacher K is on your side either way: she gives
// a thumbs-up with her stamp when you win and points to the lesson when you don't.
const duelPose = (kind, won) => kind === 'quiz' ? (won ? 'stamp' : 'point') : won ? 'lost' : 'won';
// When you win, the other trainer gets a short beat: they stand tall (Boss Papa laughs
// with his dumbbell), then the loss sinks in. Two existing frames, no new art.
const duelThem = (opp, kind, won) => won && kind !== 'quiz'
  ? poseSwap(trainerFull(opp, kind === 'boss' || kind === 'dboss' ? 'won' : 'base'), trainerFull(opp, 'lost'), 'duel-swap')
  : trainerFull(opp, duelPose(kind, won));

// The name gets the whole top line so long names fit; the team balls sit under the bar, beside the HP number.
const hpBar = (who) => `<div class="hp hp-${who}"><div class="hp-top"><span class="hp-name"></span><span class="hp-lv"></span></div><div class="hp-bar"><span></span></div><div class="hp-bot"><span class="hp-dots"></span><span class="hp-num"></span></div></div>`;

// Names like "÷2s Gym Leader", with the ÷ drawn (equation.js).
const opName = (s) => withSigns(esc(s));
// What the other side says, with every ÷ (and in the Cave of X every letter x) drawn.
const spoken = (kind, s) => (kind === 'isle' ? xText(s) : signText(s));

export function renderBattle(root, go, { kind = 'champ', table = 1, grunt, wild = null } = {}) {
  const p = active();
  // A locked gym never starts a battle, whatever the way in. Back to Home.
  if (kind === 'champ' && !gymOpen(p, table)) { queueMicrotask(() => go('home')); return; }
  if ((kind === 'dboss' && !papa2Open(p)) || (kind === 'rival' && rivalReady(p) !== +table && !p.battles.champs[rivalKey(table)])) { queueMicrotask(() => go('home')); return; }
  if (kind === 'nozomi' && nozomiQuest(p).state !== 'finale') { queueMicrotask(() => go('nozomi')); return; }
  if (kind === 'isle' && !canBattleBird(p)) { queueMicrotask(() => go('isle')); return; }
  setSound(p.settings.sound);
  unlock();
  // [wild] A wild battle (from practice, see play.js): one wild Kaimon against your
  // Buddy. The rest of your team cheers from the side and still gets half the XP.
  const isWild = kind === 'wild' && !!wild;
  // A big wild battle (Mossyshark, js/core/mossy.js, Glitcher, js/core/glitcher.js, Fry, js/core/fry.js,
  // and Rock-o-dile, js/core/rock.js):
  // its HP goes all the way down, and then the ball never misses. Everything it does
  // differently is in this object. Every other battle has none, and nothing below that
  // asks for it runs.
  const big = (isWild && wild.big) || null;
  const ask = isWild ? wild.ask || null : null; // the bridge keeps its missing-number cards
  const calm = isWild && calmMode(p); // Calm mode: no speed meter, every hit the same
  const opp = isWild ? wildOpponent(wild.species, wild.lv, wild.table) : opponent(p, kind, table, grunt);
  if (big) { opp.team[0].hp = opp.team[0].max = big.hp; opp.ui = { type: big.type }; opp.deal = big.deal; }
  const fin = !!opp.finale; // Papa's second gym: two halves and a Final rep (js/core/finale.js). false in every other battle
  if (opp.ui?.go) go = opp.ui.go(go); // Hundred Tower hook: every way out goes back to the Tower
  let crew = myTeam(p);
  let mine = isWild ? crew.slice(0, 1) : crew;
  if (!isWild) stretch(p, opp, mine); // Dividia: more HP for a strong team, so Split Strike gets its turn
  const pool = isWild && wild.pool?.length ? wild.pool : opp.facts || factsForTables(opp.tables);
  const useVoice = p.settings.voice && voiceSupported();
  const S = {
    me: 0, foe: 0, n: 0, streak: 0, best: 0, correct: 0, answered: 0, recent: [], requeue: [],
    fact: null, shownAt: 0, input: '', phase: 'intro', mustType: null, listening: false, startedAt: Date.now(), raf: 0,
  };
  const region = kind === 'tower' ? null : regionByKey(opp.table);
  const isPapa = kind === 'boss' || kind === 'dboss';
  const land = String(opp.tables[0]).startsWith('d') ? 'div' : 'mul'; // the land its cards come from
  // Its music: the land's battle theme with the touch of the place (Nozomi's cove is in Dividia).
  // A wild battle inside practice keeps the practice tune.
  if (!isWild || big?.alone) battlePlace({ land: kind === 'nozomi' ? 'div' : land, type: opp.ui?.type || (kind === 'champ' ? region?.type : null) });
  const t = opp.ui?.type ? TYPES[opp.ui.type] : region ? TYPES[region.type] : kind === 'quiz' ? TYPES.dragon : kind === 'rival' ? TYPES.leaf : TYPES.papa;
  root.style.setProperty('--rc', t.color);
  root.style.setProperty('--rl', t.light);
  root.style.setProperty('--ri', t.ink);
  // The arena is the place itself: the Gym Leader's region, or Papa's Gym for Team Papa.
  root.style.setProperty('--scene', cssUrl(sceneSrc(big?.scene || (ask ? 'bridge' : sceneKey({ kind, table: opp.table })))));

  const introLine = opp.ui?.intro || (kind === 'champ' ? (CHAMP_LINES[opp.table] || `Welcome to ${region.name}! Can you divide by ${region.n}?`) : kind === 'quiz' ? 'Pop Quiz! These are the facts that keep getting away from you. Let\u2019s catch them today!' : kind === 'boss' ? bossHello() : opp.says ? opp.says.hello : dadJoke('appear', land)); // Hundred Tower hook: opp.ui.intro

  // A tag team partner (opp.tag, js/core/nozomi.js). Every other battle has none, and then
  // nothing here is drawn or runs.
  const tagPal = (pose) => (opp.tag ? `<span class="tag-pal">${opp.tag.body(pose)}</span>` : '');

  // What this battle is for, shown at the top of the intro.
  function stakeHTML() {
    if (opp.ui?.stake) return opp.ui.stake; // Hundred Tower hook
    if (kind === 'champ') return `${badgeImg(opp.table, 'vsi-badge')}<span><small>${opp.rematch ? 'Rematch' : 'Win the'}</small><strong>${esc(region.badge)}</strong></span>`;
    // Papa's Gym is a CrossFit gym, so its sign is a chalkboard with today's workout.
    const papaMark = '<span class="pg-mark" aria-hidden="true">P</span>';
    if (kind === 'rival') return `${ballIcon('mega')}<span><small>${opp.rematch ? 'Rematch' : 'Win a Mega Ball'}</small><strong>Rival battle</strong></span>`;
    if (kind === 'dboss') return `${papaMark}<span><small>${opp.says.stake}</small><strong>Papa’s Gym</strong><em>Today’s workout: every ${DIV_SIGN}, two halves, one Final rep</em></span>`;
    if (kind === 'boss') return `${papaMark}<span><small>The final gym</small><strong>Papa’s Gym</strong><em>Today’s workout: 3 Kaimon, every table</em></span>`;
    if (kind === 'quiz') return `${ballIcon('mega')}<span><small>Win a Mega Ball</small><strong>Pop Quiz</strong></span>`;
    return `${papaMark}<span><small>Ambush!</small><strong>Team Papa</strong><em>Today’s workout: beat 1 Kaimon</em></span>`;
  }

  // Papa's Gym: how close his Kaimon is to joining you (papaJoin.js).
  const joinLine = isPapa ? papaJoinLine(p, kind === 'dboss' ? 'papa2' : 'papa') : '';

  // [types] One short type tip on the VS screen. Tap it for the Types guide.
  function typesHintHTML() {
    const h = vsHint(mine, opp.team);
    if (!h) return '';
    return `<button class="vsi-types tone-${h.tone}" data-types data-focus="${h.d}" aria-label="${esc(`${h.text} ${h.sub}`.trim())} Tap for the Types guide.">${typeIcon(h.a, 'vt-ic')}<span class="vt-txt"><strong>${esc(h.text)}</strong>${h.sub ? `<small>${esc(h.sub)}</small>` : ''}</span><span class="vt-more">Types</span></button>`;
  }

  root.innerHTML = `
    <section class="screen play battle v2 battle-${isPapa ? 'boss' : kind}${isWild ? (calm ? ' calm-mode' : '') : ' intro-on'}${fin ? ' battle-finale' : ''}${big ? ` big-wild bw-${wild.species.id}` : ''}">
      <header class="play-top">
        <button class="icon-btn" data-exit aria-label="Leave battle"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 L18 18 M18 6 L6 18" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></button>
        ${isWild ? `<div class="vs-chip wild-chip-top"><span class="vs-av wild-av">${creatureArt(opp.team[0].species)}</span><span><strong>Wild <span class="wt-name">${esc(opp.name)}</span></strong><small class="wild-turns" aria-live="polite"></small></span></div>`
        : `<div class="vs-chip"><span class="vs-av">${trainerArt(opp)}</span><span><strong>${esc(opp.name)}</strong><small>${opName(opp.ui?.chip || (opp.kind === 'champ' ? `${regionTag(opp.table)} Gym Leader` : opp.kind === 'boss' ? 'The final gym' : opp.kind === 'dboss' ? 'Papa’s Gym 2' : opp.says ? opp.title : opp.kind === 'quiz' ? 'Pop Quiz' : 'Team Papa'))}</small></span></div>`}
        ${soundButton(p.settings.sound)}
        <div class="streak" data-tier="0" aria-live="polite" title="Streak: right answers in a row" aria-label="Streak"><span class="streak-flame" aria-hidden="true"><svg viewBox="0 0 24 24"><path class="fl-out" d="M12 1.8c.9 3.2-1.2 5-2.7 6.8C7.7 10.5 6.6 12.3 6.6 14.6a5.4 5.4 0 0 0 10.8 0c0-2.9-1.5-4.8-2.6-6.2-.3 1.6-1.1 2.5-2.1 3 .5-3.1-.1-6.5-.7-9.6z" stroke="#14213D" stroke-width="1.5" stroke-linejoin="round"/><path class="fl-in" d="M12.1 10.6c.4 1.7-.6 2.6-1.3 3.5-.5.6-.9 1.3-.9 2.1a2.2 2.2 0 0 0 4.4 0c0-1.3-.7-2.1-1.2-2.8-.2.7-.5 1-1 1.2.2-1.4 0-2.7 0-4z"/></svg></span><span class="streak-num">0</span></div>
      </header>
      <div class="play-body">
        <div class="arena">
          <div class="side foe">${hpBar('foe')}<div class="mon foe-mon"></div></div>
          <div class="center">
            <div class="q-card">${land === 'div' && !calm ? '<span class="split-meter" role="img"></span>' : ''}${opp.tag ? '<span class="tag-meter" role="img"></span>' : ''}<div class="q"></div><span class="power-strip" aria-hidden="true"><span class="power-fill"></span></span></div>
            <p class="b-msg" aria-live="polite"></p>
          </div>
          <div class="side me"><div class="mon me-mon"></div>${hpBar('me')}</div>
          <div class="fx" aria-hidden="true"></div>
          ${isWild ? '' : `<div class="overlay intro vs-intro" role="dialog" aria-modal="true" aria-label="${esc(opp.name)} wants to battle">
            <div class="vsi">
              <div class="vsi-stake">${stakeHTML()}</div>
              <div class="vsi-side vsi-foe">
                <div class="vsi-body">${trainerFull(opp, kind === 'quiz' ? 'quiz' : 'talking')}</div>
                <div class="vsi-info">
                  <p class="vsi-speech">${spoken(kind, introLine)}</p>
                  <div class="vsi-tag"><small>${opName(opp.kind === 'champ' ? `${regionTag(opp.table)} Gym Leader` : opp.title)}</small><strong>${esc(opp.name)}</strong></div>
                  <span class="team-row vsi-team">${opp.team.map((m) => `<span class="mini">${creatureArt(m.species, { mode: 'seen' })}</span>`).join('')}</span>
                </div>
              </div>
              <div class="vsi-vs" aria-hidden="true"><span>VS</span></div>
              <div class="vsi-side vsi-me">
                <div class="vsi-body">${playerArt(p, 'base')}${tagPal('talking')}</div>
                <div class="vsi-info">
                  <div class="vsi-tag"><small>Trainer</small><strong>${esc(p.name)}</strong></div>
                  <button class="team-row team-change vsi-team" data-team aria-label="Your team. Tap to change it.">${mine.map((m) => `<span class="mini">${mineArt(p, m.species)}</span>`).join('')}<span class="tc-label">Change team</span></button>
                </div>
              </div>
              <div class="vsi-actions">
                ${joinLine ? `<p class="vsi-join">${esc(joinLine)}</p>` : ''}
                ${typesHintHTML()}
                <button class="btn-chunky btn-primary btn-xl" data-start>Battle!</button>
                <button class="link-btn vsi-later" data-leave>Not now</button>
              </div>
            </div>
            <span class="so-preload" aria-hidden="true">${playerArt(p, 'throw')}</span>
          </div>`}
        </div>
        <div class="pad-wrap">
          <div class="answer" aria-live="polite"><span class="answer-val empty" data-ph="?"></span><span class="answer-hint"></span><span class="power-strip" aria-hidden="true"><span class="power-fill"></span></span></div>
          <div class="pad" role="group" aria-label="Number pad">
            ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<button class="key" data-k="${d}">${d}</button>`).join('')}
            <button class="key key-del" data-k="del" aria-label="Delete"><svg viewBox="0 0 32 24" aria-hidden="true"><path d="M11 3h15.5A3.5 3.5 0 0 1 30 6.5v11a3.5 3.5 0 0 1-3.5 3.5H11a2.4 2.4 0 0 1-1.9-.9L2.6 12l6.5-8.1A2.4 2.4 0 0 1 11 3z" fill="currentColor"/><path d="M15.5 8.2l7.6 7.6m0-7.6l-7.6 7.6" stroke="#fff" stroke-width="2.9" stroke-linecap="round"/></svg></button>
            <button class="key" data-k="0">0</button>
            <button class="key key-go" data-k="go" aria-label="Attack with this answer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 L10 17.5 L19 7" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
          </div>
          ${useVoice ? micButton() : ''}
        </div>
      </div>
    </section>`;

  { const mic = root.querySelector('[data-mic]'); const snd = root.querySelector('.play-top .sound-btn'); if (mic && snd) snd.before(mic); }
  root.querySelector('.hp-me')?.insertAdjacentHTML('beforeend', '<button class="snack-btn" data-snack hidden></button>'); // [systems] Power Snack, just above your HP
  const el = {
    arena: $('.arena', root), q: $('.q', root), qcard: $('.q-card', root), msg: $('.b-msg', root),
    foeMon: $('.foe-mon', root), meMon: $('.me-mon', root), foeHp: $('.hp-foe', root), meHp: $('.hp-me', root),
    power: $('.q-card .power-strip', root), powerFill: $('.q-card .power-fill', root), fx: $('.fx', root),
    val: $('.answer-val', root), hint: $('.answer-hint', root), streak: $('.streak-num', root),
    mic: $('[data-mic]', root), intro: $('.intro', root),
  };

  const lair = kind === 'isle' ? (goInside(), lairFx(el.arena)) : null;

  // ---------- drawing ----------
  function setInput(v) { S.input = v; root.querySelectorAll('.answer-val').forEach((x) => { x.textContent = v || ''; x.classList.toggle('empty', !v); }); guideKeys(root, S.phase === 'learn' ? S.mustType : null, v || ''); }

  function drawHp(box, team, idx, known) {
    const m = team[idx];
    $('.hp-name', box).textContent = known ? m.species.name : (box === el.foeHp && !p.dex[m.species.id]?.caught ? 'Wild ???' : m.species.name);
    $('.hp-lv', box).textContent = m.lv ? `Lv ${m.lv}` : '';
    fitHpName($('.hp-name', box));
    // One ball per Kaimon on that side: bright while it can still battle, gray once it's out.
    const left = team.filter((x) => x.hp > 0).length;
    $('.hp-dots', box).innerHTML = team.map((x, i) => `<i class="${x.hp <= 0 ? 'out' : i === idx ? 'on' : ''}"></i>`).join('');
    $('.hp-dots', box).setAttribute('aria-label', `${left} of ${team.length} Kaimon left`);
    $('.hp-dots', box).title = `${left} of ${team.length} Kaimon left`;
    const pct = Math.max(0, m.hp / m.max) * 100;
    const bar = $('.hp-bar > span', box);
    bar.style.width = pct + '%';
    bar.className = pct <= 25 ? 'low' : pct <= 50 ? 'mid' : '';
    $('.hp-num', box).textContent = `${Math.max(0, m.hp)} / ${m.max}`;
    if (box === el.meHp) drawSnack(); // [systems]
  }
  // [systems] Power Snack: tap it, then a right answer feeds it to the Kaimon out now.
  // Every move stays an answer: the snack only works on a right one.
  function drawSnack() {
    const btn = root.querySelector('[data-snack]');
    if (!btn) return;
    const show = S.snack || (canSnack(p, mine[S.me]) && S.phase !== 'intro' && S.phase !== 'over');
    btn.hidden = !show;
    if (!show) return;
    btn.classList.toggle('armed', !!S.snack);
    btn.setAttribute('aria-pressed', !!S.snack);
    btn.setAttribute('aria-label', S.snack ? 'Power Snack ready. Get a card right to feed it.' : `Use a Power Snack. You have ${itemCount(p, 'snack')}.`);
    btn.innerHTML = `${itemIcon('snack', 'snk-img')}<b>${S.snack ? 'Ready!' : itemCount(p, 'snack')}</b>`;
  }
  function feedSnack() {
    if (!S.snack) return;
    const r = useSnack(p, mine, S.me);
    S.snack = false;
    if (r) { save(); sfx.levelUp(); popNumber(el.meMon, '+' + r.healed, 'heal'); drawHp(el.meHp, mine, S.me, true); el.msg.textContent = `${mine[S.me].species.name} ate the Power Snack!`; }
    drawSnack();
  }
  function drawMons() {
    const many = opp.team[S.foe].split;
    el.foeMon.innerHTML = many ? `<span class="split-pack n${many}">${creatureArt(opp.team[S.foe].species).repeat(many)}</span>` : creatureArt(opp.team[S.foe].species);
    el.meMon.innerHTML = mineArt(p, mine[S.me].species);
    drawHp(el.foeHp, opp.team, S.foe, true);
    drawHp(el.meHp, mine, S.me, true);
  }
  function updateStreak() {
    el.streak.textContent = S.streak;
    const box = el.streak.closest('.streak');
    box.classList.toggle('hot', S.streak >= 3);
    setFlame(box, S.streak);
  }
  function popNumber(target, text, cls = '') {
    const r = target.getBoundingClientRect(), a = el.arena.getBoundingClientRect();
    const n = document.createElement('span');
    n.className = 'dmg ' + cls;
    n.textContent = text;
    n.style.left = (r.left - a.left + r.width / 2) + 'px';
    n.style.top = (r.top - a.top + r.height * 0.25) + 'px';
    el.fx.appendChild(n);
    setTimeout(() => n.remove(), 1200);
  }
  // ---------- timing ----------
  // Every beat is short, and a tap (or a key) skips the rest of it: nap() returns at
  // once after skip(). Reduced motion keeps each beat to a quick fade.
  const wakers = new Set();
  function nap(ms) {
    if (S.skip || ms <= 0) return Promise.resolve();
    if (reducedMotion()) ms = Math.min(ms, 150);
    return new Promise((res) => {
      const w = () => { clearTimeout(t); wakers.delete(w); res(); };
      const t = setTimeout(w, ms);
      wakers.add(w);
    });
  }
  const busy = () => S.phase === 'result' || S.phase === 'start' || S.phase === 'throw';
  function skip() {
    if (!busy() || S.skip || S.hold) return;
    S.skip = true;
    [...wakers].forEach((w) => w());
    if (S.phase !== 'throw') el.fx.querySelectorAll('.so-ball, .so-trainer, .so-flash').forEach((n) => n.remove());
  }
  const anim = async (node, cls, ms) => { node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); await nap(ms); node.classList.remove(cls); };
  const spot = (node) => {
    const r = node.getBoundingClientRect(), a = el.arena.getBoundingClientRect();
    return { x: r.left - a.left + r.width / 2, y: r.top - a.top + r.height / 2, w: r.width, h: r.height, aw: a.width, ah: a.height };
  };
  // A type attack lands on the target: fire, water, a dumbbell for Papazilla, and so on,
  // with a shockwave ring and a flash in the attacker's type color.
  function hitFx(target, type, big = false) {
    if (reducedMotion()) return;
    const s = spot(target), t = TYPES[type] || TYPES.dragon;
    const q = quick(p) ? ' quick' : '';
    const ring = document.createElement('span');
    ring.className = 'hit-ring' + (big ? ' big' : '') + q;
    ring.style.cssText = `--tc:${t.color};--tl:${t.light};width:${s.w}px;height:${s.w}px;left:${s.x - s.w / 2}px;top:${s.y - s.w / 2}px`;
    el.fx.appendChild(ring);
    const im = document.createElement('img');
    im.className = 'atk-fx' + (big ? ' big' : '') + q;
    im.src = fxSrc('attack-' + type);
    im.alt = '';
    const size = s.w * (big ? 1.5 : 1.15);
    im.style.width = im.style.height = size + 'px';
    im.style.left = (s.x - size / 2) + 'px';
    im.style.top = (s.y - size / 2) + 'px';
    el.fx.appendChild(im);
    setTimeout(() => { im.remove(); ring.remove(); }, 900);
  }
  // A big, readable callout for the moments that matter: a special move, a perfect
  // answer, Papazilla. It never holds up the battle.
  function callout(text, { type = null, at = 'foe', crit = false, sub = '', big = false, eff = null, effType = null, raw = false } = {}) { // raw: sub is safe html
    el.fx.querySelectorAll('.callout').forEach((n) => n.remove());
    const c = document.createElement('div');
    const t = type && TYPES[type];
    c.className = `callout at-${at}${t ? ' typed' : ''}${crit ? ' crit' : ''}${big ? ' big' : ''}${quick(p) ? ' quick' : ''}`;
    if (t) c.style.cssText = `--tc:${t.color};--ti:${t.ink};--tl:${t.light}`;
    c.innerHTML = `<span class="co-plate">${t ? typeIcon(type, 'co-ic') : ''}<span class="co-text">${esc(text)}</span></span>${sub ? `<span class="co-sub">${raw ? sub : esc(sub)}</span>` : ''}${eff ? effTag(eff, effType) : ''}`; // [types] eff: a matchup tag under it
    el.fx.appendChild(c);
    setTimeout(() => c.remove(), 1100);
  }
  // [types] Super effective (your type is strong against the foe) or Not very effective
  // (weak). Small and gone in about a second; it never holds up the battle. With a
  // callout (a special move or a critical hit) it rides under it, so they never collide.
  const effTag = (eff, type, cls = 'co-eff') => { const t = TYPES[type] || TYPES.dragon; return `<span class="${cls} ${eff}" style="--tc:${t.color};--tl:${t.light};--ti:${t.ink}">${typeIcon(type, 'eff-ic')}<span>${eff === 'strong' ? 'Super effective!' : 'Not very effective...'}</span></span>`; };
  function effPop(eff, type) {
    el.fx.querySelectorAll('.eff-pop').forEach((n) => n.remove());
    const w = document.createElement('div');
    w.innerHTML = effTag(eff, type, `eff-pop${quick(p) ? ' quick' : ''}`);
    const n = w.firstElementChild;
    el.fx.appendChild(n);
    setTimeout(() => n.remove(), 1300);
  }
  // Team Papa and Boss Papa can't help themselves: a dad joke from the corner.
  function joke(text, ms = 4200) {
    if (!isPapa && kind !== 'grunt' && !opp.tag) return;
    const top = $('.play-top', root);
    top.querySelector('.b-joke')?.remove();
    const b = document.createElement('p');
    b.className = 'b-joke';
    b.setAttribute('role', 'status');
    b.innerHTML = `<span class="bj-face" aria-hidden="true">${opp.tag ? trainerArt(opp) : trainerFace(trainerKey(opp))}</span><span>${esc(text)}</span>`;
    // Right under the other side's name and HP, so those can always be read.
    let y = el.foeHp.offsetHeight + el.arena.getBoundingClientRect().top - top.getBoundingClientRect().top;
    for (let n = el.foeHp; n && n !== el.arena; n = n.offsetParent) y += n.offsetTop;
    b.style.top = `${Math.round(y + el.arena.clientTop + 9)}px`;
    top.appendChild(b);
    // Small phones have no room there without hiding the question: beside the face at the top instead.
    if (b.offsetTop + b.offsetHeight + 4 > el.qcard.getBoundingClientRect().top - top.getBoundingClientRect().top) { b.classList.add('up'); b.style.top = ''; }
    setTimeout(() => { b.classList.add('out'); setTimeout(() => b.remove(), 300); }, ms);
  }

  // ---------- Split Strike ----------
  function drawSplit() {
    const m = $('.split-meter', root);
    if (!m) return;
    const n = S.split || 0, full = n >= SPLIT.fill;
    m.innerHTML = `<b>${full ? 'Split ready!' : 'Split'}</b>${Array.from({ length: SPLIT.fill }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}`;
    m.classList.toggle('full', full);
    m.setAttribute('aria-label', full ? 'Split Strike is ready. Your next right answer uses it.' : `Split Strike: ${n} of ${SPLIT.fill}`);
  }
  // ---------- tag team ----------
  // Every opp.tag.every right answers the partner's Kaimon jumps in with a strike of its
  // own, on top of your hit. If your hit knocked one out, it lands on the next one.
  function drawTag() {
    const m = opp.tag && $('.tag-meter', root);
    if (!m) return;
    const n = S.tag || 0;
    m.innerHTML = `<span class="tag-face" aria-hidden="true">${opp.tag.face()}</span>${Array.from({ length: opp.tag.every }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}`;
    m.setAttribute('aria-label', `${opp.tag.move}: ${n} of ${opp.tag.every}`);
  }
  async function tagStrike() {
    const T = opp.tag, foe = opp.team[S.foe], q = quick(p);
    S.tag = 0;
    const ally = document.createElement('span');
    ally.className = `tag-ally${reducedMotion() ? ' calm' : ''}`;
    ally.innerHTML = creatureArt(T.species);
    el.fx.appendChild(ally);
    sfx.special();
    callout(`${T.move}!`, { type: T.type, big: true, sub: `${T.who} tags in!` });
    el.msg.textContent = `${T.who}'s ${T.species.name} jumps in!`;
    say(`${T.who} tags in. ${T.move}!`);
    await nap(q ? 260 : 460);
    await shootFx(el.fx, el.arena, ally, el.foeMon, T.type, { quick: q });
    hitFx(el.foeMon, T.type, true);
    sfx.hit();
    foe.hp -= T.dmg;
    popNumber(el.foeMon, '-' + T.dmg, 'tag');
    anim(el.foeMon, 'shake', 420);
    drawHp(el.foeHp, opp.team, S.foe, true);
    drawTag();
    await nap(q ? 420 : 760);
    ally.classList.add('out');
    setTimeout(() => ally.remove(), 260);
  }

  // Small copies fan out from your Kaimon and hit together: about half a second.
  async function splitFx(n, slow = 0) {
    if (reducedMotion() || S.skip) return;
    const from = spot(el.meMon), to = spot(el.foeMon), size = from.w * (n > 5 ? 0.34 : 0.42), dur = slow || (quick(p) ? 340 : 460);
    const art = mineArt(p, mine[S.me].species);
    const minis = Array.from({ length: n }, (_, i) => {
      const m = document.createElement('span'), a = n === 1 ? 0 : (i / (n - 1) - 0.5) * 2; // -1 to 1 across the fan
      m.className = 'split-mini';
      m.innerHTML = art;
      m.style.cssText = `width:${size}px;height:${size}px;left:${-size / 2}px;top:${-size / 2}px`;
      el.fx.appendChild(m);
      const at = (x, y, s) => `translate(${x}px, ${y}px) scale(${s})`;
      m.animate([{ transform: at(from.x, from.y, 0.3), opacity: 0 }, { transform: at(from.x + a * from.w * 0.7, from.y - from.h * (0.55 - Math.abs(a) * 0.2), 1), opacity: 1, offset: 0.42 }, { transform: at(to.x + a * to.w * 0.25, to.y, 0.8), opacity: 1 }], { duration: dur, easing: 'cubic-bezier(.4, 0, .6, 1)', fill: 'forwards' });
      return m;
    });
    await nap(dur);
    minis.forEach((m) => m.remove());
  }

  // ---------- send-out ----------
  // A ball arcs in, pops open with a flash, and the Kaimon bursts out. At the start
  // your trainer steps in and throws. About 600 ms; a tap skips it.
  async function sendOut(side, { trainer = false, big = false } = {}) {
    const mon = side === 'me' ? el.meMon : el.foeMon;
    const hp = side === 'me' ? el.meHp : el.foeHp;
    if (reducedMotion() || S.skip) {
      mon.classList.remove('so-hidden');
      anim(hp, 'hp-in', 200);
      await anim(mon, 'so-fade', 180);
      return;
    }
    mon.classList.add('so-hidden');
    const kindOfBall = side === 'me' ? 'capture' : (FOE_BALL[kind] || 'super');
    const q = quick(p);
    let s = spot(mon);
    const size = Math.max(34, Math.min(big ? 80 : 62, s.w * (big ? 0.34 : 0.26)));
    let from = side === 'me' ? { x: -size, y: s.ah * 0.9 } : { x: s.aw + size, y: -size };
    let th = null;
    if (trainer) {
      th = document.createElement('div');
      th.className = 'so-trainer' + (q ? ' quick' : '');
      th.innerHTML = playerArt(p, 'throw');
      el.fx.appendChild(th);
      await nap(q ? 100 : 140);
      if (S.skip) { th.remove(); mon.classList.remove('so-hidden'); return; }
      const t = spot(th);
      from = { x: t.x - t.w * 0.4, y: t.y - t.h * 0.34 }; // the throwing hand (the pose is mirrored)
    }
    s = spot(mon);
    const to = { x: s.x, y: s.y + s.h * 0.12 };
    const ball = document.createElement('img');
    ball.className = 'so-ball' + (big ? ' big' : '');
    ball.src = ballSrc(kindOfBall);
    ball.alt = '';
    ball.style.cssText = `width:${size}px;height:${size}px;left:${-size / 2}px;top:${-size / 2}px`;
    el.fx.appendChild(ball);
    sfx.throw();
    const dur = q ? 220 : 280;
    const peak = Math.min(from.y, to.y) - s.ah * 0.1;
    const spin = side === 'me' ? 1 : -1;
    ball.animate([
      { transform: `translate(${from.x}px, ${from.y}px) rotate(0deg) scale(.8)` },
      { transform: `translate(${(from.x + to.x) / 2}px, ${peak}px) rotate(${spin * 300}deg) scale(1)`, offset: 0.5 },
      { transform: `translate(${to.x}px, ${to.y}px) rotate(${spin * 600}deg) scale(1)` },
    ], { duration: dur, easing: 'cubic-bezier(.3, .1, .6, 1)', fill: 'forwards' });
    if (th) setTimeout(() => th.classList.add('out'), dur * 0.6);
    await nap(dur);
    th?.remove();
    if (S.skip) { ball.remove(); mon.classList.remove('so-hidden'); return; }
    // Pop! The ball opens, a flash, and out comes the Kaimon.
    ball.src = ballSrc(kindOfBall, true);
    ball.getAnimations().forEach((x) => x.cancel());
    ball.style.transform = `translate(${to.x}px, ${to.y}px)`;
    ball.classList.add('open');
    const fl = document.createElement('span');
    fl.className = 'so-flash' + (big ? ' big' : '');
    const fs = s.w * (big ? 1.5 : 1.2);
    fl.style.cssText = `width:${fs}px;height:${fs}px;left:${s.x - fs / 2}px;top:${s.y - fs / 2}px`;
    el.fx.appendChild(fl);
    mon.classList.remove('so-hidden');
    anim(hp, 'hp-in', 300);
    anim(mon, big ? 'so-pop-big' : 'so-pop', big ? 500 : 340);
    setTimeout(() => { ball.remove(); fl.remove(); }, 420);
    // The pop finishes on its own; the next card can come up while it settles.
    await nap(big ? 360 : q ? 140 : 200);
  }

  // ---------- power meter ----------
  function startPower() {
    cancelAnimationFrame(S.raf);
    el.power.classList.remove('locked');
    const tick = () => {
      if (S.phase !== 'ask') return;
      const pw = powerFor(performance.now() - S.shownAt);
      // A transform (no layout), and a class change only when the color step changes.
      const c = pw >= 0.9 ? 'power-fill max' : pw >= 0.6 ? 'power-fill hi' : 'power-fill';
      if (el.powerFill.className !== c) el.powerFill.className = c;
      el.powerFill.style.transform = `scaleX(${Math.round(pw * 400) / 400})`;
      S.raf = requestAnimationFrame(tick);
    };
    tick();
  }
  function lockPower(pw) {
    cancelAnimationFrame(S.raf);
    el.powerFill.style.transform = `scaleX(${pw})`;
    el.power.classList.add('locked');
  }

  // ---------- flow ----------
  function next() {
    // Glitcher's Unknown: a short glitch first, and only then a card that is easy to read.
    const unknown = !!big?.unknown?.(S.n);
    if (unknown && S.warned !== S.n) { S.warned = S.n; return useUnknown().then(next); }
    const dealt = opp.deal?.(S); // the Cave of X deals its own cards: a letter for a number
    const id = dealt ? dealt.id : pickNext(p, pool, S.recent, S.requeue, S.n);
    S.recent.push(id); if (S.recent.length > 3) S.recent.shift();
    S.fact = id;
    S.card = dealt || (unknown ? missCard(id) : cardFor(id, ask));
    el.q.innerHTML = eqHTML(S.card);
    say(askWords(S.card));
    el.qcard.className = 'q-card';
    el.msg.textContent = S.n === 0 ? 'Answer to attack!' : '';
    if (fin && S.wind && !S.told) { S.told = true; el.msg.innerHTML = withSigns('Whole families now: × and ÷ together!'); }
    if (fin && isFinalRep(opp, S.foe)) finalRep();
    setInput('');
    el.hint.textContent = '';
    el.val.dataset.ph = '?';
    S.phase = 'ask';
    S.skip = false;
    S.mustType = null; guideKeys(root, null); el.msg.classList.remove('learn');
    drawSnack(); // [systems]
    drawSplit();
    drawTag();
    S.shownAt = performance.now();
    startPower();
    S.mic?.ready();
    flushKeys();
  }

  // ---------- the finale [finale] ----------
  // A pause that Reduce Motion doesn't shorten, for words that need reading. A tap ends it.
  const hold = (ms) => (S.skip ? Promise.resolve() : new Promise((res) => {
    const w = () => { clearTimeout(t); wakers.delete(w); res(); }, t = setTimeout(w, ms);
    wakers.add(w);
  }));
  // Halfzilla is down to half and gets up again: Papa calls it, the lights change, the music
  // goes up, and from here on the cards are whole fact families. Under two seconds; a tap
  // skips it after the first half second.
  async function secondWind() {
    S.wind = true;
    opp.deal = finaleCards(p);
    const line = pickOf(WIND_LINES), cut = document.createElement('div');
    cut.className = 'wind-cut';
    cut.innerHTML = `<i class="wc-band"></i><span class="wc-papa">${trainerFull(opp, 'talking')}</span><span class="wc-txt"><b>Second half!</b><span>${signText(line)}</span></span>`;
    S.skip = false; S.hold = true;
    el.fx.querySelectorAll('.callout, .eff-pop').forEach((n) => n.remove());
    root.querySelector('.b-joke')?.remove(); // he is talking now
    el.msg.textContent = '';
    el.qcard.classList.add('pre');
    el.arena.classList.add('wind-in', 'half2');
    el.foeMon.classList.add('winding');
    el.arena.appendChild(cut);
    setLift(true);
    sfx.vs();
    say(`Second half! ${line}`);
    await hold(500);
    S.hold = false;
    if (!S.skip) { sfx.crit(); if (!reducedMotion()) anim(el.arena, 'stomp', 380); }
    await hold(1300);
    cut.classList.add('out');
    setTimeout(() => cut.remove(), 200);
    el.arena.classList.remove('wind-in');
    el.foeMon.classList.remove('winding');
    el.foeMon.classList.add('winded'); // the glow stays, on the small ones too
  }
  // The card that ends it. A miss teaches as always, and the next card is another Final rep.
  function finalRep() {
    el.qcard.classList.add('final-rep');
    el.arena.classList.add('last-rep');
    el.msg.textContent = 'Get this one right to win!';
    callout('Final rep!', { type: 'papa', big: true, sub: S.reps ? 'You have got this!' : 'One right answer wins it!' });
    if (!S.reps) sfx.special();
    S.reps = (S.reps || 0) + 1;
  }
  // The biggest hit in the game. The Buddy charges up, then its best move: a Mega form's own
  // move, or a Split Strike. A slow beat as it lands, and the four small ones fly off.
  async function finalBlow(dmg) {
    const me = mine[S.me], foe = opp.team[S.foe], mega = !!me.species.megaForm, calmly = reducedMotion(), type = me.species.type;
    el.arena.classList.remove('last-rep');
    el.arena.classList.add('blow');
    el.qcard.classList.add('blow-off');
    const name = mega ? moveName(me.species) : 'Split Strike';
    el.msg.textContent = `${me.species.name} gives it everything!`;
    say(`${name}!`);
    sfx.special();
    callout(`${name}!`, { type, big: true, sub: 'Final rep!' });
    el.meMon.classList.add('charge');
    await nap(620);
    if (!calmly && !S.skip) {
      if (mega) await Promise.all([0, 90, 180].map((ms) => nap(ms).then(() => shootFx(el.fx, el.arena, el.meMon, el.foeMon, type))));
      else await splitFx(8, 640);
    }
    el.meMon.classList.remove('charge');
    el.arena.classList.add('impact');
    sfx.crit(); sfx.hit();
    const at = spot(el.foeMon);
    if (!calmly) { // behind them, so they are seen flying off
      el.foeMon.insertAdjacentHTML('afterbegin', `<img class="blow-star" src="${fxSrc('badge-burst')}" alt="">`);
      hitFx(el.arena, type, true);
    }
    hitFx(el.foeMon, type, true);
    foe.hp = 0;
    popNumber(el.foeMon, '-' + dmg, 'crit blow-num');
    drawHp(el.foeHp, opp.team, S.foe, true);
    await nap(420); // the slow beat: everything hangs in the air
    anim(el.arena, 'stomp', 380);
    sfx.faint();
    if (calmly) el.foeMon.classList.add('faint');
    else el.foeMon.querySelectorAll('.kart').forEach((k, i) => {
      const x = [-1.5, 0.9, -1.1, 1.2][i % 4] * at.w, y = [-1.3, -1.6, 0.9, 1.1][i % 4] * at.w; // out over the edges, one each way
      k.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${x}px, ${y}px) rotate(${i % 2 ? 540 : -540}deg) scale(.45)`, opacity: 0.9 }], { duration: 1050, delay: i * 80, easing: 'cubic-bezier(.3, .2, .5, 1)', fill: 'both' });
    });
    el.msg.textContent = 'All of them are out! You did it!';
    await nap(1200);
    el.foeMon.classList.add('wild-gone');
    el.arena.classList.remove('blow', 'impact');
    return finish(true);
  }

  async function useUnknown() {
    S.phase = 'result';
    S.skip = false;
    const sp = opp.team[0].species, q = quick(p);
    el.msg.classList.remove('learn');
    el.msg.textContent = `${sp.name} used Unknown! Find the missing number.`;
    say('Unknown! Find the missing number.');
    sfx.special();
    callout('Unknown!', { type: sp.type, big: true, sub: 'A number is missing!' });
    tear(el.foeMon);
    tear(el.qcard);
    await nap(q ? 420 : 800);
  }

  // The other side sends out its next Kaimon. Papazilla gets a proper entrance.
  async function foeNext() {
    const sp = opp.team[S.foe].species;
    drawMons();
    const many = opp.team[S.foe].split;
    if (many) { // Halfzilla: beaten, so it splits into smaller ones
      el.msg.textContent = `${sp.name} split into ${many} small ones!`;
      sfx.special();
      callout(`Split into ${many}!`, { type: 'papa', big: true });
      await anim(el.foeMon, 'so-pop', quick(p) ? 260 : 420);
      await nap(quick(p) ? 160 : 320);
      return;
    }
    if (sp.type === 'papa') {
      el.msg.textContent = `${opp.name} sends out ${sp.name}!`;
      setPinch(true); // the music gets heavier for the last fight
      el.arena.classList.add('papa-in');
      const so = sendOut('foe', { big: true });
      await nap(quick(p) ? 220 : 300);
      callout(`${sp.name}!`, { type: 'papa', big: true });
      await so;
      sfx.crit();
      if (!reducedMotion() && !S.skip) anim(el.arena, 'stomp', 380);
      await nap(300);
      el.arena.classList.remove('papa-in');
      joke(sp.id === 'papazilla' ? pickOf(PAPAZILLA_LINES) : 'Halfzilla, come on out! He never shares. He just splits!');
      return;
    }
    el.msg.textContent = `${opp.name} sends out ${sp.name}!`;
    await sendOut('foe');
    if (isPapa) joke(dadJoke('appear', land));
  }

  async function submit(via = 'pad') {
    if (S.phase === 'learn') return checkRetype();
    if (S.phase !== 'ask' || !S.input) return;
    stopVoice();
    S.phase = 'result';
    S.skip = false;
    const ms = performance.now() - S.shownAt;
    const pw = calm ? WILD.calmPower : powerFor(ms);
    S.lastPw = pw;
    const ans = S.card.answer;
    const ok = parseInt(S.input, 10) === ans;
    // The Buddy gets the XP; the other two on the team get half (levels.js).
    const res = answer(p, S.fact, ok, ms, via, crew.slice(1).map((m) => m.key), { ask: opp.ask || ask || (big && S.card.ask ? MISS : null), got: S.input });
    if (res.xp) S.teamXP = (S.teamXP || 0) + Math.round(res.xp * SHARE);
    if (res.evolved.length) S.evolved = [...(S.evolved || []), ...res.evolved];
    onAnswer(S, S.fact, ok);
    S.answered++;
    save();
    const q = quick(p);

    if (ok) {
      S.correct++; S.streak++; S.best = Math.max(S.best, S.streak);
      updateStreak();
      lockPower(pw);
      sfx.correct();
      el.qcard.classList.add('right');
      el.q.innerHTML = eqHTML(S.card, { done: true });
      if (lair) solved(el.q);
      const me = mine[S.me], foe = opp.team[S.foe];
      let hit = attack(me, pw, S.streak, foe); // [types] x1.5 strong, x0.75 weak
      // As many copies as the answer. On a × card (Papa's second half) the first number, so 6 × 7 is 6 copies.
      const copies = land === 'div' && S.card.op === 'mul' ? S.card.a : ans;
      if (land === 'div' && !calm) { // Split Strike
        const st = splitStep(S.split, copies);
        S.split = st.meter;
        if (st.strike) hit = splitHit(hit);
        else drawSplit();
      }
      if (fin) {
        hit.dmg = finaleHit(opp, S.foe, hit.dmg, { wind: S.wind, row: S.row, total: S.missed?.length, strike: hit.split });
        S.row = 0;
        if (isFinalRep(opp, S.foe)) return finalBlow(hit.dmg);
      }
      if (big) hit.dmg = big.soften(hit.dmg); // always about as many right answers, whatever the Buddy
      const move = moveName(me.species), effType = matchType(me.species);
      el.msg.textContent = hit.split ? `Split Strike! ${me.species.name} splits into ${copies}!` : hit.special ? `${powerLabel(pw)}! ${me.species.name} used ${move}!` : `${powerLabel(pw)}! ${me.species.name} attacks!`;
      if (hit.special || hit.split) sfx.special();
      if (hit.split) callout('Split Strike!', { type: me.species.type, big: true, sub: S.card.ask ? `${ans} hits at once!` : withSigns(`${factText(S.card.id)} = ${ans} hits at once!`), raw: true, eff: hit.eff, effType });
      if (hit.special) callout(`${move}!`, { type: me.species.type, crit: hit.crit, sub: hit.crit ? 'Critical!' : '', eff: hit.eff, effType });
      else if (hit.crit && !hit.split) callout('Critical!', { crit: true, eff: hit.eff, effType });
      const lunge = anim(el.meMon, 'lunge', q ? 200 : 260);
      await nap(q ? 40 : 60);
      if (hit.split) await splitFx(copies); else await shootFx(el.fx, el.arena, el.meMon, el.foeMon, me.species.type, { quick: q, shot: me.species.shot });
      if (hit.split) drawSplit();
      hitFx(el.foeMon, me.species.type, hit.special || hit.crit || hit.split);
      lair?.hit(el.foeMon);
      await lunge;
      hit.crit ? sfx.crit() : sfx.hit();
      foe.hp -= hit.dmg;
      if (isWild) foe.hp = Math.max(1, foe.hp); // [wild] worn out, never knocked out: it still has to be caught
      popNumber(el.foeMon, '-' + hit.dmg, (hit.crit ? 'crit' : '') + (hit.eff ? ' eff-' + hit.eff : ''));
      if (hit.eff) { if (!hit.special && !hit.crit && !hit.split) effPop(hit.eff, effType); say(hit.eff === 'strong' ? 'Super effective!' : 'Not very effective.'); } // [types]
      anim(el.foeMon, 'shake', 420);
      drawHp(el.foeHp, opp.team, S.foe, true);
      const last = S.foe === opp.team.length - 1;
      if (last && kind === 'champ' && foe.hp / foe.max < 0.5 && !p.battles.champs[opp.table]) warmSpin(`badge-${opp.table}`, 190); // nearly won
      if (last && foe.hp > 0 && foe.hp / foe.max < 0.4) setPinch(true);
      if (last && foe.hp > 0 && foe.hp / foe.max < 0.5 && !S.joked && opp.team[S.foe].species.type !== 'papa') { S.joked = true; joke(dadJoke('appear', land)); }
      if (hit.crit) el.msg.textContent = hit.special ? `${move}! Critical hit!` : 'Critical hit!';
      if (S.snack) { await nap(q ? 160 : 220); feedSnack(); } // [systems] Power Snack
      await nap(q ? 240 : 320);
      if (big?.plates) await crackPlate(foe, me);
      if (isWild) { drawTurns(); if (big ? foe.hp <= 1 : throwNow(foe.hp, foe.max, S.answered)) return wildThrow(pw); S.n++; return next(); } // [wild]
      if (opp.tag) { S.tag = (S.tag || 0) + 1; drawTag(); if (S.tag >= opp.tag.every && foe.hp > 0) await tagStrike(); }
      if (foe.hp <= 0) {
        sfx.faint();
        el.foeMon.classList.add('faint');
        el.msg.textContent = `${foe.species.name} is out!`;
        await nap(q ? 420 : 600);
        el.foeMon.classList.remove('faint');
        if (S.foe + 1 >= opp.team.length) return finish(true);
        S.foe++;
        await foeNext();
        if (opp.tag && S.tag >= opp.tag.every) await tagStrike();
        if (fin && isFinalRep(opp, S.foe)) await nap(450); // "Split into 4!" first, then the Final rep
      } else if (fin && secondWindNow(S.foe, foe, S.wind)) await secondWind();
      S.n++;
      next();
    } else {
      S.streak = 0; updateStreak();
      cancelAnimationFrame(S.raf);
      sfx.wrong();
      const foe = opp.team[S.foe], me = mine[S.me];
      el.qcard.classList.add('wrong');
      say(`Not quite. ${tellWords(S.card)}.`);
      el.q.innerHTML = eqHTML(S.card, { done: true });
      if (lair) solved(el.q, { wrong: true });
      if (fin) { S.row = (S.row || 0) + 1; (S.missed ||= []).push(S.fact); }
      if (big) { S.misses = (S.misses || 0) + 1; drawTurns(); }
      const fm = big?.attack || FOE_MOVES[foe.species.type];
      el.msg.textContent = fm ? `${foe.species.name} used ${fm}!` : `${foe.species.name} hits back!`;
      if (fm) callout(`${fm}!`, { type: foe.species.type, at: 'me' });
      if (big?.glitch) tear(el.foeMon);
      const back = anim(el.foeMon, 'lunge-foe', q ? 200 : 260);
      lair?.strike(el.foeMon, el.meMon);
      await nap(q ? 40 : 60);
      await shootFx(el.fx, el.arena, el.foeMon, el.meMon, foe.species.type, { quick: q, shot: foe.species.shot });
      hitFx(el.meMon, foe.species.type, foe.species.type === 'papa');
      await back;
      sfx.ouch();
      const hurt = isWild ? wildHitBack(HIT_BACK, foe.lv, me.lv) : fin && S.wind ? WIND_BACK : HIT_BACK; // [wild] a much stronger wild one hits a bit harder
      me.hp -= hurt;
      popNumber(el.meMon, '-' + hurt, 'mine');
      anim(el.meMon, 'shake', 420);
      drawHp(el.meHp, mine, S.me, true);
      await nap(q ? 300 : 420);
      const fainted = me.hp <= 0;
      if (fainted) {
        sfx.faint();
        el.meMon.classList.add('faint');
        el.msg.textContent = `${me.species.name} is out!`;
        await nap(q ? 420 : 600);
        el.meMon.classList.remove('faint');
        if (S.me + 1 >= mine.length) { S.lost = true; }
        else {
          S.me++;
          drawMons();
          el.msg.textContent = `Go, ${mine[S.me].species.name}!`;
          await sendOut('me');
        }
      }
      // Learn the fact before moving on.
      el.msg.innerHTML = `<span class="retype-k">${trainerFace(kind === 'isle' ? KEEPER.id : 'teacher-k')}</span><span class="retype-body"><span class="ladder-inline">${lessonInline(S.card)}</span><span class="retype">Type <span class="answer-val empty" data-ph="${ans}"></span> to keep going</span></span>`;
      el.msg.classList.add('learn');
      S.phase = 'learn';
      S.skip = false;
      S.mustType = ans;
      setInput('');
      el.val.dataset.ph = `Type ${ans}`;
      S.mic?.ready();
      flushKeys();
    }
  }

  function checkRetype() {
    if (parseInt(S.input, 10) === S.mustType) {
      sfx.tap();
      S.phase = 'moving';
      if (big?.misses && (S.lost || S.misses >= big.misses)) return useLeave();
      if (S.lost) return finish(false);
      if (isWild && !big) { drawTurns(); const f = opp.team[0]; if (throwNow(f.hp, f.max, S.answered)) return wildThrow(S.lastPw || 0.5); } // [wild]
      S.n++;
      next();
    } else { setInput(''); sfx.wrong(); }
  }

  // ---------- wild battles [wild] ----------
  // A wild Kaimon from practice. Every move is an answer: right ones knock its HP
  // down (it never faints), wrong ones let it hit back. After a few answers, or once
  // its HP is in the red, you throw a ball: the lower its HP, the better the odds.
  function drawTurns() {
    const box = $('.wild-turns', root);
    if (!box) return;
    if (big) { // no turns to count. Glitcher's three misses, if it has them
      if (big.plates) { box.innerHTML = `<span class="wt-lv">Lv ${opp.team[0].lv}</span>${platesHTML(big.plates.parts(opp.team[0].hp))}`; return; }
      const m = big.misses, used = Math.min(m || 0, S.misses || 0);
      box.innerHTML = `<span class="wt-lv">Lv ${opp.team[0].lv}</span>${m ? `<span class="wt-pips" aria-hidden="true">${Array.from({ length: m }, (_, i) => `<i class="${i < used ? 'used' : ''}"></i>`).join('')}</span><span class="sr-only">He leaves after ${m - used} more ${m - used === 1 ? 'miss' : 'misses'}</span>` : ''}`;
      return;
    }
    const left = Math.max(0, WILD.turns - S.answered);
    box.innerHTML = `<span class="wt-lv">Lv ${opp.team[0].lv}</span><span class="wt-pips" aria-hidden="true">${Array.from({ length: WILD.turns }, (_, i) => `<i class="${i < S.answered ? 'used' : ''}"></i>`).join('')}</span><span class="sr-only">${left} ${left === 1 ? 'answer' : 'answers'} until you throw</span>`;
  }

  async function startWild() {
    S.phase = 'start';
    const sp = opp.team[0].species;
    drawMons();
    drawTurns();
    if (!reducedMotion()) el.meMon.classList.add('so-hidden');
    el.qcard.classList.add('pre');
    el.msg.textContent = big ? big.hello : `Wild ${sp.name} wants to battle!`;
    sfx.special();
    callout(big ? big.call : 'Wild battle!', { type: sp.type, big: !!big, sub: big ? big.sub : 'Knock its HP down, then throw!' });
    if (big?.glitch) tear(el.foeMon);
    if (big?.music && p.settings.music !== false) startMusic();
    anim(el.foeHp, 'hp-in', 300);
    await Promise.all([reducedMotion() ? nap(150) : anim(el.foeMon, 'so-pop', 340), sendOut('me', { trainer: true })]);
    await nap(quick(p) ? 300 : 650);
    next();
    el.msg.textContent = big?.start ? big.start : big?.misses ? `Knock his HP down! He leaves after ${big.misses} misses.` : 'Right answers knock its HP down!';
  }

  // Rock-o-dile's armor: every fourth right answer breaks a plate. That takes levels off it,
  // and your Buddy catches its breath.
  async function crackPlate(foe, me) {
    const { broken, levels, breath } = big.plates, n = broken(foe.hp);
    if (n <= (S.plates || 0)) return;
    S.plates = n;
    foe.lv = levels[n];
    drawHp(el.foeHp, opp.team, S.foe, true);
    drawTurns();
    sfx.crit();
    plateBreak(el.foeMon);
    const last = n === levels.length - 1;
    callout('Crack!', { type: big.type, big: true, sub: `Down to Lv ${foe.lv}` });
    const back = last ? 0 : Math.min(breath, me.max - me.hp);
    if (back) { me.hp += back; drawHp(el.meHp, mine, S.me, true); popNumber(el.meMon, '+' + back, 'heal'); }
    el.msg.textContent = last ? 'The last plate broke!' : `A plate broke!${back ? ` ${me.species.name} caught its breath.` : ''}`;
    await nap(quick(p) ? 420 : 750);
  }

  // Glitcher's Leave: he breaks up into little squares and is gone. Nothing is lost.
  async function useLeave() {
    S.phase = 'throw';
    S.skip = false;
    cancelAnimationFrame(S.raf);
    el.msg.classList.remove('learn');
    el.msg.textContent = `${opp.name} used Leave!`;
    el.qcard.classList.add('pre');
    sfx.escape();
    callout('Leave!', { type: opp.team[0].species.type, big: true });
    breakUp(el.foeMon);
    await nap(900);
    el.foeMon.classList.add('wild-gone');
    return finishWild({ won: false, caught: false });
  }

  // Pick a ball for the throw. Only asks when you have special balls; the free
  // ball (better on a streak) is always first.
  function pickBall(why = '') {
    const free = ballForStreak(p, Math.max(S.streak, wild.streak || 0));
    const owned = ['super', 'mega', 'legend'].filter((k) => k !== free && (p.balls[k] || 0) > 0);
    if (!owned.length) return Promise.resolve(free);
    return new Promise((resolve) => {
      const ov = document.createElement('div');
      ov.className = 'wild-pick';
      ov.setAttribute('role', 'group');
      ov.setAttribute('aria-label', 'Pick a ball to throw');
      ov.innerHTML = `<p class="wp-title">${why ? `<small>${esc(why)}</small>` : ''}Pick a ball to throw</p>
        <div class="wp-row">${[free, ...owned].map((k, i) => `<button class="wp-ball${i ? '' : ' on'}" data-wp="${k}" data-free="${i ? 0 : 1}" aria-label="${BALLS[k].name}${i ? `, ${p.balls[k]} left` : ', free'}">${ballIcon(k)}<span>${BALLS[k].name.replace(' Ball', '')}</span><small>${i ? `${p.balls[k]} left` : 'Free'}</small></button>`).join('')}</div>`;
      el.arena.appendChild(ov);
      setTimeout(() => ov.querySelector('[data-wp]')?.focus({ preventScroll: true }), 50);
      on(ov, 'click', '[data-wp]', (e, b) => {
        if (!ov.isConnected) return;
        sfx.tap();
        const k = b.dataset.wp;
        warmSpin(k);
        if (b.dataset.free !== '1') giveBall(p, k, -1);
        ov.remove();
        resolve(k);
      });
    });
  }

  // The throw: your trainer steps in, the ball arcs over, pulls the Kaimon in and
  // shakes. About 1.5 seconds; a tap skips to the end. Reduced motion: a quick fade.
  async function throwAnim(kindOfBall, roll) {
    const mon = el.foeMon, q = quick(p);
    sfx.throw();
    if (reducedMotion()) {
      await nap(150);
      if (roll.caught) { mon.classList.add('wild-gone'); sfx.caught(); } else sfx.escape();
      return;
    }
    const th = document.createElement('div');
    th.className = 'so-trainer' + (q ? ' quick' : '');
    th.innerHTML = playerArt(p, 'throw');
    el.fx.appendChild(th);
    // The ball is made now, so its 3D strip can be in place when it leaves the hand.
    const b = document.createElement('span');
    b.className = 'so-ball wild-ball';
    b.innerHTML = heroHTML(kindOfBall, '', true);
    const pic = b.querySelector('img'), spin = holdSpin(b.querySelector('.sp3'));
    await nap(q ? 100 : 160);
    const t = spot(th), s = spot(mon);
    const size = Math.max(34, Math.min(64, s.w * 0.28));
    const from = { x: t.x - t.w * 0.4, y: t.y - t.h * 0.34 }, to = { x: s.x, y: s.y + s.h * 0.05 };
    b.style.cssText = `width:${size}px;height:${size}px;left:${-size / 2}px;top:${-size / 2}px`;
    el.fx.appendChild(b);
    const dur = q ? 260 : 380, peak = Math.min(from.y, to.y) - s.ah * 0.15;
    const roll3d = spin.ready; // one turn in 3D and a small lean, or else the flat spin
    const fly = b.animate([
      { transform: `translate(${from.x}px, ${from.y}px) rotate(0deg) scale(.8)` },
      { transform: `translate(${(from.x + to.x) / 2}px, ${peak}px) rotate(${roll3d ? -14 : -320}deg) scale(1)`, offset: 0.5 },
      { transform: `translate(${to.x}px, ${to.y}px) rotate(${roll3d ? 0 : -640}deg) scale(1)` },
    ], { duration: dur, easing: 'cubic-bezier(.3, .1, .6, 1)', fill: 'forwards' });
    if (roll3d) spin.turn({ turns: to.x < from.x ? -1 : 1, ms: dur - 40 });
    setTimeout(() => th.classList.add('out'), dur * 0.6);
    await nap(dur);
    spin.end();
    th.remove();
    fly.cancel();
    b.style.transform = `translate(${to.x}px, ${to.y}px)`;
    // Pop! It opens and pulls the Kaimon in, then snaps shut and drops.
    pic.src = ballSrc(kindOfBall, true);
    mon.classList.add('wild-in');
    await nap(q ? 200 : 320);
    pic.src = ballSrc(kindOfBall);
    // Drop to the ground with the Web Animations API, so it always starts where it is.
    const land = `translate(${to.x}px, ${s.y + s.h * 0.34}px)`;
    b.animate([{ transform: b.style.transform }, { transform: land }], { duration: 180, easing: 'ease-in' });
    b.style.transform = land;
    await nap(200);
    const shakes = Math.min(3, q ? Math.min(roll.shakes, 1) : roll.shakes);
    for (let i = 0; i < shakes; i++) {
      await nap(q ? 200 : 300);
      sfx.wobble();
      // One transform, so the shake turns the ball where it sits.
      b.animate([{ transform: land }, { transform: `${land} rotate(-22deg)` }, { transform: `${land} rotate(18deg)` }, { transform: land }], { duration: 280, easing: 'ease-in-out' });
    }
    await nap(q ? 160 : 260);
    if (roll.caught) {
      sfx.caught();
      b.animate([{ transform: land }, { transform: `${land} scale(1.2)` }, { transform: land }], { duration: 380, easing: 'cubic-bezier(.3, 1.6, .5, 1)' });
      const fl = document.createElement('span');
      const fs = size * 2.4, bs = spot(b);
      fl.className = 'so-flash';
      fl.style.cssText = `width:${fs}px;height:${fs}px;left:${bs.x - fs / 2}px;top:${bs.y - fs / 2}px`;
      el.fx.appendChild(fl);
      setTimeout(() => fl.remove(), 450);
      await nap(380);
    } else {
      sfx.escape();
      pic.src = ballSrc(kindOfBall, true);
      b.animate([{ transform: land, opacity: 1 }, { transform: `${land} translateY(-30%) scale(1.15)`, opacity: 0 }], { duration: 380, easing: 'ease-out', fill: 'forwards' });
      mon.classList.remove('wild-in');
      anim(mon, 'so-pop', 340);
      await nap(380);
      b.remove();
      mon.classList.add('wild-run');
      await nap(q ? 260 : 420);
    }
  }

  async function wildThrow(pw = 0.5) {
    S.phase = 'pick';
    cancelAnimationFrame(S.raf);
    S.mic?.pause();
    stopVoice();
    const foe = opp.team[0], sp = foe.species, left = foe.hp / foe.max;
    el.qcard.classList.add('pre');
    if (big?.glitch) el.foeMon.classList.add('calm-glitch');
    el.msg.textContent = big ? big.worn : left <= WILD.red ? `${sp.name} is worn out. Throw a ball!` : `${sp.name} wants to run. Throw a ball!`;
    const ball = big ? ballForStreak(p, S.streak) : await pickBall(left <= WILD.red ? `${sp.name}'s HP is low!` : `${sp.name} wants to run!`);
    if (big) await nap(700);
    if (S.phase !== 'pick') return; // let go while picking
    S.phase = 'throw';
    S.skip = false;
    const roll = big ? { caught: true, shakes: 3 } : rollWildCatch(sp, ball, left, pw); // a big one is yours once its HP is gone
    el.msg.textContent = `${BALLS[ball].name}, go!`;
    await throwAnim(ball, roll);
    let res = null;
    if (roll.caught) { res = catchIt(p, sp.id, sp, { lv: foe.lv, o: 'wild', ...(big?.luck ? { luck: big.luck } : {}) }); big?.caught?.(); }
    else escaped(p, sp.id);
    save();
    return finishWild({ won: true, caught: roll.caught, res, shakes: roll.shakes, ball });
  }

  // The end of a wild battle: caught, broke free, or it ran off. No penalty either way.
  async function finishWild(out) {
    S.phase = 'over';
    cancelAnimationFrame(S.raf);
    S.mic?.destroy();
    stopVoice();
    const foe = opp.team[0], sp = foe.species;
    const xp0 = p.xp || 0;
    const bev = recordBattle(p, 'wild', opp.table, out.won, crew.slice(1).map((m) => m.key), { n: sp.id, lv: foe.lv, c: out.caught ? 1 : 0 });
    if (out.res?.evolved?.length) S.evolved = [...(S.evolved || []), ...out.res.evolved];
    if (bev.evolved?.length) S.evolved = [...(S.evolved || []), ...bev.evolved];
    if (bev.d.x) S.teamXP = (S.teamXP || 0) + Math.round(bev.d.x * SHARE);
    const bonusXP = (p.xp || 0) - xp0;
    save();
    syncNow();
    if (out.caught) sfx.win(); else if (!out.won) sfx.lose();
    const r = out.res;
    const num = String(sp.num).padStart(3, '0');
    if (big?.alone) { stopMusic(0.25); endTime(); save(); syncNow(); }
    const head = out.caught ? (r?.isNew ? 'New Kaimon!' : 'Caught!') : out.won ? 'So close!' : 'Good battle!';
    const title = out.caught ? `You caught ${sp.name}!` : big ? big.gone : `${sp.name} got away`;
    const line = out.caught
      ? (r?.isNew ? `#${num} added to your Kaidex. It joins your team at Lv ${r.lv}.` : r?.dup ? `Your ${sp.name} got stronger: +${DUP_XP} XP.` : `It joins your team at Lv ${r?.lv || foe.lv}.`)
      : out.won ? `${out.shakes === 2 ? 'Argh! It broke free at the last second.' : 'It broke free!'} ${runLine()}` : big ? big.goneLine : `${sp.name} was really strong. ${runLine()}`;
    const rm = reducedMotion();
    const ov = document.createElement('div');
    ov.className = `overlay result br wild-res ${out.caught ? 'won' : 'lost'}`;
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-label', title);
    ov.innerHTML = `
      <div class="br-bg" aria-hidden="true"><span class="${out.caught ? 'br-rays' : 'br-glow'}"></span></div>
      <div class="intro-card br-card">
        <div class="br-ribbon"><span>${head}</span></div>
        <div class="wr-art${out.caught ? ' got' : ' ran'}">${out.caught && !rm ? fxImg('badge-burst', 'wr-burst') : ''}${big && out.caught ? spinArt(sp, { shiny: !!r?.shiny }) : creatureArt(sp, { shiny: !!r?.shiny })}${out.caught ? `<span class="wr-ball">${ballIcon(out.ball)}</span>` : ''}</div>
        <h2>${esc(title)}${r?.shiny ? ' <span class="new-tag shiny-tag">Shiny!</span>' : ''}</h2>
        <p class="speech intro-speech">${signText(line)}</p>
        <div class="br-stats result-stats">
          <span class="br-stat"><strong>${S.correct}/${S.answered}</strong><small>right</small></span>
          <span class="br-stat"><strong>Lv ${foe.lv}</strong><small>wild level</small></span>
          ${bonusXP ? `<span class="br-stat xp"><strong>+${bonusXP}</strong><small>battle bonus XP</small></span>` : ''}
        </div>
        ${r?.isNew && kidLine(sp) ? `<p class="kid-said">${kidMark()}<span>${esc(kidLine(sp))}</span></p>` : ''}
        ${teamLine()}
        ${out.caught ? '' : '<p class="br-kind">Every answer still counts as practice.</p>'}
        <div class="sheet-actions"><button class="btn-chunky btn-primary btn-xl" data-done>${big?.alone ? 'Back to shore' : 'Keep going'}</button></div>
      </div>`;
    el.arena.appendChild(ov);
    if (big && out.caught) catchTurn(ov.querySelector('.wr-art'), sp);
    setTimeout(() => ov.querySelector('[data-done]')?.focus({ preventScroll: true }), rm ? 0 : 300);
    on(ov, 'click', '[data-done]', () => { sfx.tap(); go('wild-done', { won: out.won, caught: out.caught, res: r, ball: out.ball }); });
  }

  // ---------- badge ceremony ----------
  // The first time you beat a Gym Leader: the badge flies in, the leader hands it over
  // with a kind word, and it drops into its slot in your badge case.
  function ceremony() {
    return new Promise((resolve) => {
      const cases = regionsOf(region.land);
      const have = cases.filter((r) => p.battles.champs[r.table]).length;
      const rm = reducedMotion();
      const ov = document.createElement('div');
      ov.className = 'overlay ceremony' + (rm ? ' rm' : '');
      ov.setAttribute('role', 'dialog');
      ov.setAttribute('aria-modal', 'true');
      ov.setAttribute('aria-label', `You earned the ${region.badge}`);
      ov.innerHTML = `
        <div class="cer">
          <div class="cer-rays" aria-hidden="true"></div>
          <div class="cer-prize">
            <div class="cer-badge" aria-hidden="true"><img class="cer-burst" src="${fxSrc('badge-burst')}" alt="" draggable="false">${heroHTML(`badge-${opp.table}`, 'cer-badge-img')}</div>
            <h2 class="cer-title"><small>You earned the</small><strong>${esc(region.badge)}!</strong></h2>
            <div class="cer-case" role="img" aria-label="Badge case: ${have} of ${cases.length} badges">
              ${cases.map((r) => `<span class="cer-slot${r.table === opp.table ? ' new' : p.battles.champs[r.table] ? ' won' : ''}">${badgeImg(r.table)}${r.table === opp.table ? fxImg('capture-burst', 'cer-slot-fx') : ''}</span>`).join('')}
            </div>
            <p class="cer-count"><strong>${have}</strong> of ${cases.length} badges</p>
          </div>
          <div class="cer-leader">
            <div class="cer-body">${poseSwap(trainerFull(opp, 'lost'), trainerFull(opp, 'base'), 'cer-swap')}</div>
            <p class="cer-speech"><small>${esc(opp.name)}</small>${esc(GIFT_LINES[opp.table] || `You earned it! You can divide by ${region.n} like a champ.`)} Here is the ${esc(region.badge)}.</p>
          </div>
          <div class="cer-actions"><button class="btn-chunky btn-primary btn-xl" data-continue>Continue</button></div>
        </div>`;
      el.arena.appendChild(ov);
      setTimeout(() => sfx.badge(), rm ? 0 : 380);
      const spin = turnOnce($('.cer-badge .sp3', ov), { wait: 650, ms: 1500 }); // it drops in, rocks once to each side, and rests
      const btn = $('[data-continue]', ov);
      setTimeout(() => btn.focus({ preventScroll: true }), rm ? 0 : 500);
      btn.addEventListener('click', () => {
        sfx.tap();
        spin.end();
        ov.classList.add('gone');
        setTimeout(() => { ov.remove(); resolve(); }, rm ? 0 : 200);
      }, { once: true });
    });
  }

  // The team's share of the XP, and any Kaimon that evolved during the battle.
  function teamLine() {
    const others = crew.slice(1).map((m) => m.species.name);
    const lines = [];
    if (others.length && S.teamXP) lines.push(`${others.join(' and ')} got +${S.teamXP} XP${others.length > 1 ? ' each' : ''}.`);
    const evo = (S.evolved || [])[0];
    if (evo) lines.push(`${byId(evo.from.split('.')[0]).name} is evolving! Go Home to see it.`);
    return lines.length ? `<p class="res-team">${esc(lines.join(' '))}</p>` : '';
  }

  async function finish(won) {
    if (isWild) return finishWild({ won, caught: false }); // [wild]
    S.phase = 'over'; drawSnack(); // [systems]
    cancelAnimationFrame(S.raf);
    S.mic?.destroy();
    stopVoice();
    stopMusic(0.25);
    $('.b-joke', root)?.remove();
    const firstBadge = won && kind === 'champ' && !p.battles.champs[opp.table];
    // A surprise's Boss Papa prize takes the place of the usual reward (surprise.js).
    const prize = won && kind === 'boss' ? pendingPrize(p) : null;
    const reward = won && !prize ? rewardFor(p, kind, opp.table) : null;
    const xpBefore = p.xp || 0;
    const L = opp.log; // the Cave of X saves its battle as a wild one
    const bev = recordBattle(p, L?.kind || kind, opp.table, won, crew.slice(1).map((m) => m.key), L ? { ...L.extra, x: won ? L.xp : 0 } : null);
    if (won && kind === 'isle') clearChamber(p, LAST);
    if (won && kind === 'nozomi') winFinale(p);
    if (bev.evolved?.length) S.evolved = [...(S.evolved || []), ...bev.evolved];
    if (bev.d.x) S.teamXP = (S.teamXP || 0) + Math.round(bev.d.x * SHARE);
    const bonusXP = (p.xp || 0) - xpBefore;
    if (reward) giveBall(p, reward.ball, reward.n);
    if (prize) claimSurprisePrize(p, prize);
    if (won && kind === 'tower') towerCrystal(p, opp.table); // Hundred Tower: a floor's first win gives a Mega Crystal, once ever
    const crystal = won && region?.land === 'div' && claimGymCrystals(p).length > 0; // Dividia: a first gym win gives a Mega Crystal
    const joined = won && isPapa ? papaJoins(p) : []; // the third win over Boss Papa: his Kaimon joins too (papaJoin.js)
    endTime();
    save();
    syncNow();
    won ? sfx.win() : sfx.lose();
    if (firstBadge) await ceremony();

    const line = fin ? (won ? dadJoke('bossLoses', land) : lossLine(S.missed)) : opp.ui ? (won ? opp.ui.win : opp.ui.lose) : kind === 'champ'
      ? (won ? (opp.rematch ? `You won the rematch! ${region.badge} polished.` : `You did it! You earned the ${region.badge}!`) : `Great battle! Practice your ${regionTag(opp.table)} and come back.`)
      : kind === 'quiz' ? (won ? 'A+! Those tricky facts didn’t stand a chance. See you at next week’s quiz!' : 'Good try! Every miss is a fact you’re about to learn. You can take the quiz again anytime this week.')
      : kind === 'rival' ? (won ? opp.says.win : opp.says.lose)
      : kind === 'boss' ? (won ? bossLoses() : dadJoke('papaWins')) : dadJoke(won ? (kind === 'dboss' ? 'bossLoses' : 'kidWins') : 'papaWins', land);

    const rm = reducedMotion();
    const COLORS = ['#FFD23F', '#FF6B4A', '#3FA34D', '#2D7FF9', '#FF6B9A', 'var(--rc)'];
    const bossWin = won && isPapa;
    const rival = won && region?.land === 'div' ? rivalReady(p) : null; // 3, 6 or 9 badges: the rival is right outside
    const papaNext = won && region?.land === 'div' && !rival && firstBadge && papa2Open(p);
    const confetti = won && !rm ? `<div class="br-confetti">${Array.from({ length: bossWin ? 36 : 22 }, (_, i) => `<i style="--x:${(i * 37) % 100}%;--d:${((i * 53) % 90) / 100}s;--r:${(i * 71) % 360}deg;--s:${0.8 + ((i * 29) % 50) / 100};--c:${COLORS[i % COLORS.length]}"></i>`).join('')}</div>` : '';
    const ov = document.createElement('div');
    ov.className = 'overlay result br ' + (won ? 'won' : 'lost') + (bossWin ? ' boss-win' : '');
    ov.innerHTML = `
      <div class="br-bg" aria-hidden="true"><span class="${won ? 'br-rays' : 'br-glow'}"></span>${confetti}</div>
      <div class="intro-card br-card">
        <div class="br-ribbon">${bossWin ? fxImg('levelup-wings', 'br-wings') : ''}<span>${fin && won ? 'Final rep: done!' : bossWin ? 'Champion!' : won ? 'Victory!' : 'Good battle!'}</span></div>
        <div class="duel">
          <figure class="duel-me${won ? ' win' : ''}"><span class="duel-pic">${bossWin ? fxImg('badge-burst', 'duel-burst') : ''}${playerArt(p, won ? 'won' : 'lost')}${tagPal(won ? 'won' : 'base')}</span><figcaption>${esc(p.name)}${won ? '<span class="duel-tag">Winner!</span>' : ''}</figcaption></figure>
          <span class="duel-vs" aria-hidden="true">VS</span>
          <figure class="duel-them${won ? '' : ' win'}"><span class="duel-pic">${duelThem(opp, kind, won)}</span><figcaption>${esc(opp.name)}${won ? '' : '<span class="duel-tag">Winner</span>'}</figcaption></figure>
        </div>
        <h2>${fin && won ? `${esc(p.name)} finished Papa’s last workout!` : won ? `${esc(p.name)} beat ${esc(opp.name)}!` : `${esc(opp.name)} won this time`}</h2>
        <p class="speech intro-speech">${spoken(kind, line)}</p>
        <div class="br-stats result-stats">
          <span class="br-stat"><strong>${S.correct}/${S.answered}</strong><small>right</small></span>
          <span class="br-stat"><strong>${S.best}</strong><small>best streak</small></span>
          ${bonusXP ? `<span class="br-stat xp"><strong>+${bonusXP}</strong><small>win bonus XP</small></span>` : ''}
        </div>
        ${reward ? `<p class="result-reward br-prize"><span class="br-ball">${glowBall(reward.ball) ? fxImg('shiny-ring', 'br-aura') : ''}${ballIcon(reward.ball)}</span><span>You got a <strong>${BALLS[reward.ball].name}</strong>!</span></p>` : ''}
        ${crystal ? `<p class="result-reward br-prize"><span class="br-ball">${heroHTML('crystal-mega')}</span><span>You found a <strong>Mega Crystal</strong>!</span></p>` : ''}
        ${prize ? prizeHTML(prize) : ''}
        ${teamLine()}
        ${won ? '' : '<p class="br-kind">Every answer still counts as practice.</p>'}
        <div class="sheet-actions">
          ${won ? '' : '<button class="btn-chunky btn-primary" data-again>Try again</button>'}
          ${rival ? '<button class="btn-chunky btn-primary" data-then="rival">Your rival wants to battle!</button>' : papaNext ? '<button class="btn-chunky btn-primary" data-then="dboss">Papa’s second gym is open!</button>' : ''}
          <button class="btn-chunky ${won && !rival && !papaNext ? 'btn-primary' : ''}" data-home>${opp.ui?.homeLabel?.(won) || (reward?.mythic ? 'Wait... what is that?' : joined.length ? 'Wait... who is that?' : 'Home')}</button>
        </div>
      </div>`;
    el.arena.appendChild(ov);
    if (crystal) turnOnce(ov.querySelector('.br-prize .sp3'), { wait: 1000, late: 900 });
    on(ov, 'click', '[data-again]', () => go(limitReached(p) ? 'home' : 'battle', { kind, table: opp.stage || opp.table }));
    on(ov, 'click', '[data-then]', (e, b) => go(limitReached(p) ? 'home' : 'battle', { kind: b.dataset.then, table: rival }));
    on(ov, 'click', '[data-home]', async () => { if (reward?.mythic) return mythicMoment(ov); if (joined.length) await showPapaJoins(p); go('home'); });
  }

  // A surprise's prize: what came back, with Kairo flying in to cheer.
  function prizeHTML(pr) {
    const balls = Object.entries(pr.balls).filter(([k, n]) => n > 0 && BALLS[k]);
    const hats = pr.hats.map(wearItem).filter(Boolean);
    const parts = [...balls.map(([k, n]) => `${n > 1 ? n + ' ' : 'a '}<strong>${BALLS[k].name}${n > 1 ? 's' : ''}</strong>`), ...hats.map((h) => `your <strong>${esc(h.name)}</strong> back`)];
    if (!parts.length) return '';
    const words = parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0];
    const L = charLook(lookFor(p));
    return `<p class="result-reward br-prize sup-prize"><span class="sup-prize-art">${balls.map(([k]) => `<span class="br-ball">${glowBall(k) ? fxImg('shiny-ring', 'br-aura') : ''}${ballIcon(k)}</span>`).join('')}${hats.map((h) => `<span class="sup-prize-hat">${hatPic(L, h.id)}</span>`).join('')}</span><span>You got ${words}!</span>${p.dex[MYTHIC_ID]?.caught ? `<span class="sup-cheer" aria-hidden="true">${creatureArt(byId(MYTHIC_ID))}</span>` : ''}</p>`;
  }

  // After Boss Papa falls for the first time, Kai's mythic comes down to meet the trainer.
  async function mythicMoment(ov) {
    const m = byId(MYTHIC_ID);
    ov.className = 'overlay result mythic-moment';
    ov.innerHTML = `
      <div class="intro-card">
        ${kairoArrive(m)}
        <h2>It came down from the sky!</h2>
        <p>The Kaimon that has been flying past all this time lands right in front of you. It wants to join your team.</p>
        <button class="btn-chunky btn-primary btn-xl" data-throw>${ballIcon('legend')} Throw a Legend Ball</button>
      </div>`;
    sfx.mythic();
    let thrown = false;
    on(ov, 'click', '[data-throw]', async (e, btn) => {
      if (thrown) return;
      thrown = true;
      btn.disabled = true;
      if ((p.balls.legend || 0) > 0) giveBall(p, 'legend', -1);
      catchIt(p, MYTHIC_ID);
      save(); syncNow();
      await legendThrow(ov.querySelector('.mythic-arrive'));
      sfx.caught();
      ov.querySelector('.intro-card').innerHTML = `
        ${kairoCaught(m)}
        <h2>You caught Kairo!</h2>
        <p>The mythic Kaimon, Kaidex #${String(m.num).padStart(3, '0')}. Some say a trainer named Kai dreamed it up.</p>
        <p class="kid-said">${kidMark()}<span>${esc(kidLine(m))}</span></p>
        <button class="btn-chunky btn-primary" data-dex>See it in the Kaidex</button>`;
      on(ov, 'click', '[data-dex]', () => go('kaidex'));
    });
  }


  // Count play time even if the app is closed mid-session: when the app is hidden,
  // record the time so far, and carry on from there if the player comes back.
  const screenEl = root.firstElementChild;
  const flushTime = () => {
    if (!document.body.contains(screenEl)) { document.removeEventListener('visibilitychange', flushTime); return; }
    if (isWild && !big?.alone) return; // [wild] practice counts the time of a wild battle
    if (!document.hidden || S.done) return;
    if (!S.answered) return;
    session(p, Date.now() - S.startedAt, S.best, !!S.flushed);
    S.flushed = true; S.startedAt = Date.now(); save(); syncNow();
  };
  document.addEventListener('visibilitychange', flushTime);
  const endTime = () => { if (big && S.done) return; if (isWild && !big?.alone) { S.done = true; return; } S.done = true; document.removeEventListener('visibilitychange', flushTime); session(p, Date.now() - S.startedAt, S.best, !!S.flushed); };
  // ---------- input ----------
  on(root, 'click', '[data-start]', async () => {
    if (S.phase !== 'intro') return;
    S.phase = 'start';
    sfx.tap();
    el.intro.classList.add('gone');
    root.querySelector('.battle')?.classList.remove('intro-on');
    if (p.settings.music !== false) startMusic();
    drawMons();
    // Both sides throw: theirs from the top corner, yours with your trainer.
    if (!reducedMotion()) { el.foeMon.classList.add('so-hidden'); el.meMon.classList.add('so-hidden'); }
    el.qcard.classList.add('pre');
    await nap(160);
    el.intro.remove();
    el.msg.textContent = opp.ui?.appear || `${opp.name} sends out ${opp.team[0].species.name}!`; // Hundred Tower hook: a guardian has no ball
    await Promise.all([opp.ui?.appear ? (el.foeMon.classList.remove('so-hidden'), anim(el.foeMon, 'enter', 600)) : sendOut('foe'), sendOut('me', { trainer: true })]); // Hundred Tower hook
    next();
  });
  // Back out before the battle starts: Not now (or Esc on a keyboard).
  on(root, 'click', '[data-team]', () => {
    if (S.phase !== 'intro') return;
    sfx.tap();
    teamSheet(p, () => {
      crew = mine = myTeam(p);
      stretch(p, opp, mine);
      const row = root.querySelector('.team-change');
      if (row) row.innerHTML = mine.map((m) => `<span class="mini">${mineArt(p, m.species)}</span>`).join('') + '<span class="tc-label">Change team</span>';
      const hint = root.querySelector('.vsi-types'), tip = typesHintHTML(); // [types] the tip follows the new team
      if (hint) hint.outerHTML = tip; else if (tip) root.querySelector('[data-start]')?.insertAdjacentHTML('beforebegin', tip);
      drawMons();
    }, { vs: { types: [...new Set(opp.team.flatMap((m) => matchTypes(m.species)))], label: opp.name } });
  });
  on(root, 'click', '[data-types]', (e, b) => { // [types] the Types guide, from the VS screen
    if (S.phase !== 'intro') return;
    sfx.tap();
    typesGuide({ focus: b.dataset.focus || null });
  });
  on(root, 'click', '[data-snack]', (e) => { // [systems] Power Snack
    e.stopPropagation();
    if (S.phase === 'intro' || S.phase === 'over') return;
    sfx.tap();
    S.snack = !S.snack && canSnack(p, mine[S.me]);
    if (S.snack && S.phase !== 'learn') el.msg.textContent = 'Snack ready! Get a card right to feed it.'; // keep the Type it lesson on screen
    drawSnack();
  });
  on(root, 'click', '[data-leave]', () => { sfx.tap(); go('home'); });
  // Number pad: every tap lands on finger down (dom.js wirePad). A tap during an
  // attack skips the rest of it, and a digit tapped then (or while the next card
  // comes up) waits and lands on the next question, so no tap is lost.
  function typeKey(v, quiet = false) {
    if (!quiet) v === 'del' ? sfx.keyDel() : sfx.key(v);
    if (v === 'del') setInput(S.input.slice(0, -1));
    else if (S.input.length < 3) setInput(S.input + v);
    if (S.phase === 'learn' && S.input.length >= String(S.mustType).length) checkRetype();
  }
  S.queued = [];
  function flushKeys() {
    const q = S.queued; S.queued = [];
    q.forEach((v) => { if (S.phase === 'ask' || S.phase === 'learn') typeKey(v, true); });
  }
  wirePad(root, (v) => {
    if (busy() || S.phase === 'moving') {
      skip();
      if (v !== 'go' && S.queued.length < 3) { S.queued.push(v); v === 'del' ? sfx.keyDel() : sfx.key(v); }
      return;
    }
    if (v === 'go') return submit('pad');
    if (S.phase !== 'ask' && S.phase !== 'learn') return;
    typeKey(v);
  });
  on(root, 'click', '[data-exit]', () => {
    if (isWild) { // [wild] let it go: it runs off, and the answers still count
      if (S.phase === 'over') return root.querySelector('[data-done]')?.click();
      const sh = sheet(`<h2>Let it go?</h2><p>${big ? esc(big.leave) : `${esc(opp.name)} will run off. Your answers still count.`}</p><div class="sheet-actions"><button class="btn-chunky" data-stop>Let it go</button><button class="btn-chunky btn-primary" data-close>Keep battling</button></div>`);
      sh.el.querySelector('[data-stop]').addEventListener('click', () => {
        sh.close(); S.mic?.destroy(); stopVoice(); cancelAnimationFrame(S.raf);
        S.phase = 'over'; root.querySelector('.wild-pick')?.remove();
        if (big?.alone) { stopMusic(); if (S.answered) endTime(); }
        save(); go('wild-done', { left: true });
      });
      return;
    }
    if (S.phase === 'over') { const h = root.querySelector('.overlay.result [data-home]'); return h ? h.click() : go('home'); }
    const sh = sheet(`<h2>Leave the battle?</h2><p>Your answers still count for practice.</p><div class="sheet-actions"><button class="btn-chunky" data-stop>Leave</button><button class="btn-chunky btn-primary" data-close>Keep battling</button></div>`);
    sh.el.querySelector('[data-stop]').addEventListener('click', () => {
      sh.close(); S.mic?.destroy(); stopVoice(); stopMusic(); cancelAnimationFrame(S.raf);
      if (S.answered) { endTime(); save(); syncNow(); }
      go('home');
    });
  });
  if (el.mic) {
    S.mic = micMode({
      btn: el.mic, profile: p, say: (m) => { el.hint.textContent = m; },
      waiting: () => S.phase === 'ask' || S.phase === 'learn',
      onPartial: (n) => setInput(String(n)),
      onResult: (n) => { setInput(String(n)); el.hint.textContent = ''; if (S.phase === 'learn') checkRetype(); else if (S.phase === 'ask') submit('voice'); },
    });
  }
  // A tap anywhere on the arena or the pad skips the rest of an animation. A digit
  // tapped early still counts: the beat finishes before the click lands.
  root.addEventListener('pointerdown', (e) => {
    if (e.target.closest('[data-exit], [data-sound], [data-mic], .overlay')) return;
    skip();
  });
  const onKey = (e) => {
    if (!document.body.contains(root.querySelector('.battle'))) { document.removeEventListener('keydown', onKey); return; }
    if (document.querySelector('.sheet-wrap')) return;
    if (isWild && (S.phase === 'over' || S.phase === 'pick')) { if (e.key === 'Enter') { e.preventDefault(); $(S.phase === 'over' ? '[data-done]' : '.wild-pick [data-wp]', root)?.click(); } return; } // [wild]
    if (S.phase === 'over') { if (e.key === 'Enter') { const c = $('.ceremony [data-continue]', root); if (c) { e.preventDefault(); c.click(); } } return; }
    if (busy()) {
      skip();
      if (e.key === 'Enter') e.preventDefault();
      else if (!e.again && /^[0-9]$/.test(e.key)) { const key = e.key; setTimeout(() => onKey({ key, again: true, preventDefault() {} }), 0); }
      return;
    }
    if (S.phase === 'intro' && e.key === 'Enter') { e.preventDefault(); $('[data-start]', root)?.click(); return; }
    if (S.phase === 'intro' && e.key === 'Escape') { go('home'); return; }
    if (/^[0-9]$/.test(e.key)) $(`[data-k="${e.key}"]`, root)?.click();
    else if (e.key === 'Backspace') $('[data-k="del"]', root)?.click();
    else if (e.key === 'Enter') { e.preventDefault(); submit('keyboard'); }
  };
  document.addEventListener('keydown', onKey);
  drawMons();
  if (isWild) startWild(); // [wild] no VS screen: the wild one jumps right in
}
