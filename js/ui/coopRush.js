// Times Two: Gym Rush. Two players tag-team through every Gym Leader, easiest
// times table to hardest, then Boss Papa. Each brings 3 Kaimon. Every move is an
// answer. When one player's Kaimon are all out, their turns become Support turns:
// right answers heal their partner's Kaimon, and 5 right brings one of their own
// back, so nobody sits and watches. The run saves at a checkpoint after every gym.
//
// This is only the screen. The rules are in core/rushGame.js. It draws from G.S, sends
// every tap to G.act() and plays the step that comes back, on one device or on two
// (core/duoPlay.js; the extra pieces for two devices are in duoStage.js).
import { mineArt } from '../core/looks.js';
import { active, save } from '../core/store.js';
import { TYPES, byId } from '../data/creatures.js';
import { creatureArt } from '../core/art.js';
import { cardFor, askWords, tellWords } from '../core/facts.js';
import { eqHTML, withSigns } from './equation.js';
import { lessonInline } from './trickArt.js';
import { syncNow } from '../core/sync.js';
import { powerFor, powerLabel, moveName } from '../core/battle.js';
import { matchType } from '../data/types.js';
import { sfx, setSound, unlock } from '../core/sound.js';
import { startMusic, stopMusic, setPinch, battlePlace } from '../core/music.js';
import { trainerImg } from './avatars.js';
import { gymSrc, gymInsideSrc, cssUrl, fxSrc, trainerFace, trainerBody, itemImg, trainerKey, uiSrc } from '../core/assets.js';
import { ballIcon } from './home.js';
import { quick } from '../core/prefs.js';
import { $, on, esc, num, signText, sheet, reducedMotion, soundButton, setFlame, fitHpName, say, wirePad, guideKeys } from './dom.js';
import { shootFx } from './shot.js';
import {
  playerFor, PACKS, packTeam, teamOf, avgLevel, gymLabel, allOut, SUPPORT, rushOrder, isPapaGym, gymKey, RUSH_LENGTHS, TURN_CARDS,
  savedRun, savePal, sideColor, LEFT_COLOR, initials,
} from '../core/coop.js';
import { rushGame, CHARGE } from '../core/rushGame.js';
import { localGame, hostGame, friendGame, farTeam } from '../core/duoPlay.js';
import { stepGone } from '../core/duoGate.js';
import { duoStage } from './duoStage.js';
import { prizeHTML } from './shareTwo.js';
import { handoff, tagLines, teamPatchHTML, faceOf } from './coop.js';
import { turnBar } from './turnBar.js';
import { colorOf, shades } from './sides.js';
import { GYM_SCENES } from '../data/gymScenes.js';
import { DIV_GYMS } from '../data/dividia.js';
import { currentLand, numberOf, regionTag, regionByKey } from '../core/lands.js';

const GO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 L10 17.5 L19 7" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const DEL = '<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M11 3h15.5A3.5 3.5 0 0 1 30 6.5v11a3.5 3.5 0 0 1-3.5 3.5H11a2.4 2.4 0 0 1-1.9-.9L2.6 12l6.5-8.1A2.4 2.4 0 0 1 11 3z" fill="currentColor"/><path d="M15.5 8.2l7.6 7.6m0-7.6l-7.6 7.6" stroke="#fff" stroke-width="2.9" stroke-linecap="round"/></svg>';
const pickOf = (a) => a[Math.floor(Math.random() * a.length)];
const hpBar = (who) => `<div class="hp hp-${who}"><div class="hp-top"><span class="hp-name"></span><span class="hp-lv"></span></div><div class="hp-bar"><span></span></div><div class="hp-bot"><span class="hp-dots"></span><span class="hp-num"></span></div></div>`;

// room: the open room of a two-device game (core/duo.js). solo: going on alone with a run
// that was started on two devices.
export function renderCoopRush(root, go, { partner, len = 'normal', fresh = false, room = null, solo = false } = {}) {
  const host = active(); // the trainer signed in here, on either device
  const far = room?.role === 'friend';
  const land = far ? room.S.land : currentLand(host), ORDER = rushOrder(land); // each land has its own run
  let G, A, B, resume = false;
  if (far) { G = friendGame(room, host); [A, B] = G.players; } else {
    const saved = savedRun(host, land);
    const who = room ? { k: 'far', id: room.friend.who, n: room.friend.n, look: room.friend.look } : partner;
    resume = !fresh && saved && (!who || saved.with.id === who.id);
    A = playerFor(host, { k: 'host' }, 'l');
    B = playerFor(host, room ? who : resume ? saved.with : partner || {}, 'r');
    if (!A || !B || (B.k === 'far' && !room && !solo)) { queueMicrotask(() => go('coop')); return; }
  }
  setSound(host.settings.sound);
  unlock();
  const players = [A, B];
  root.style.setProperty('--pr', colorOf(B)); // the ring around the right player's face
  const V = { due: 0, fi: 0, act: [0, 0] }; // what this screen is doing right now, and which Kaimon it shows
  let leave = () => go('coop');
  let el, bar = null, duo = null, S = null, run = null, wired = false;
  const wakers = new Set();

  function packPick() {
    const lv = avgLevel(teamOf(host));
    root.innerHTML = `<section class="screen coop tt-packs">
      <header class="tt-top"><button class="icon-btn back" data-back aria-label="Back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 L8 12 L15 19" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <span class="tt-pack-who">${faceOf(B.look, 'r')}<b>${esc(B.n)}, pick your team</b></span></header>
      <p class="tt-sub">All Lv ${lv}, to match ${esc(A.n)}'s team</p>
      <div class="tt-pack-list">${PACKS.map((pk) => `<button class="tt-pack" data-pack="${pk.id}"><strong>${esc(pk.name)}</strong><span class="tt-pack-mons">${packTeam(pk.id, lv).map((m) => `<span class="tt-pack-mon">${creatureArt(m.species)}<small>${esc(m.species.name)}</small></span>`).join('')}</span></button>`).join('')}</div>
      <div class="tt-pack-me">${faceOf(A.look, 'l sm')}<span>${esc(A.n)} brings ${teamOf(host).map((m) => esc(m.species.name)).join(', ')}</span></div>
    </section>`;
    on(root, 'click', '[data-back]', () => go('coop', { step: 'game', partner: { k: B.k, id: B.id, n: B.n, look: B.look }, game: 'rush', len }));
    on(root, 'click', '[data-pack]', (e, el) => { sfx.correct(); savePal(host, { id: B.id, pack: el.dataset.pack }); save(); syncNow(); B.pal.pk = el.dataset.pack; start(); });
  }

  function start() {
    if (!far) {
      const E = rushGame({ host, A, B, len, land, saved: resume ? savedRun(host, land) : null, team2: room ? farTeam(room.friend.team) : null, duo: !!room });
      if (B.k === 'far' && !room) E.act('solo'); // the host plays both turns
      G = room ? hostGame(E, room) : localGame(E);
    }
    G.onStep(onStep);
    if (G.S.ph === 'intro') battleScreen(); else redraw();
  }

  // ---------- the battle ----------
  function battleScreen() {
    S = G.S; run = S.run;
    Object.assign(V, { phase: 'intro', input: '', skip: false, fi: S.fi, act: [...run.act], ready: false });
    V.gym = S.id + run.step;
    const g = S.gym;
    const leaderKey = isPapaGym(g) ? 'boss-papa' : null;
    const region = !isPapaGym(g) ? TYPES[byId(S.foe[0].species.id).type] : TYPES.papa;
    root.style.setProperty('--rc', region?.color || '#2D7FF9'); root.style.setProperty('--rl', region?.light || '#DCEBFF'); root.style.setProperty('--ri', region?.ink || '#123F8C');
    // Each Gym Leader battles in front of their own gym (Papa's Gym for Boss Papa).
    root.style.setProperty('--scene', cssUrl(gymInsideSrc(gymKey(g))));
    const scene = GYM_SCENES[g] || (DIV_GYMS[g] && { gym: DIV_GYMS[g].gym, ...DIV_GYMS[g].scene }) || GYM_SCENES[1];
    V.lines = [...scene.out.map(([w, t]) => ({ w, t, at: 'out' })), ...scene.in.map(([w, t]) => ({ w, t, at: 'in' }))];
    V.line = -1;
    const leaderFace = isPapaGym(g) ? trainerFace('boss-papa') : champFace(g);
    const teamInitials = initials(A.n, B.n);
    root.innerHTML = `
      <section class="screen play battle v2 coop-rush tt-l">
        <header class="play-top">
          <button class="icon-btn" data-exit aria-label="Stop Gym Rush"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 L18 18 M18 6 L6 18" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></button>
          <div class="vs-chip"><span class="vs-av">${leaderFace}</span><span><strong>${esc(S.who)}</strong><small>Gym ${num(run.step) + 1} of ${ORDER.length} · ${isPapaGym(g) ? (land === 'div' ? 'all of Dividia' : 'every table') : land === 'div' ? withSigns(regionTag(g)) : gymLabel(g)}</small></span></div>
          ${soundButton(host.settings.sound)}
          <div class="streak" data-tier="0" aria-live="polite" title="Team streak"><span class="streak-flame" aria-hidden="true"><svg viewBox="0 0 24 24"><path class="fl-out" d="M12 1.8c.9 3.2-1.2 5-2.7 6.8C7.7 10.5 6.6 12.3 6.6 14.6a5.4 5.4 0 0 0 10.8 0c0-2.9-1.5-4.8-2.6-6.2-.3 1.6-1.1 2.5-2.1 3 .5-3.1-.1-6.5-.7-9.6z" stroke="#14213D" stroke-width="1.5" stroke-linejoin="round"/><path class="fl-in" d="M12.1 10.6c.4 1.7-.6 2.6-1.3 3.5-.5.6-.9 1.3-.9 2.1a2.2 2.2 0 0 0 4.4 0c0-1.3-.7-2.1-1.2-2.8-.2.7-.5 1-1 1.2.2-1.4 0-2.7 0-4z"/></svg></span><span class="streak-num">0</span></div>
        </header>
        <div class="tt-teams">${players.map((pl, i) => `<span class="tt-team-row tt-team-${pl.side}" data-pi="${i}">${faceOf(pl.look, pl.side + ' sm')}<b>${esc(pl.n)}</b><span class="tt-dots"></span></span>`).join('<span class="tt-turnc"></span>')}</div>
        <div class="play-body">
          <div class="arena">
            <div class="side foe">${hpBar('foe')}<div class="mon foe-mon"></div></div>
            <div class="center">
              <div class="q-card"><div class="q"></div><span class="power-strip" aria-hidden="true"><span class="power-fill"></span></span></div>
              <p class="b-msg" aria-live="polite"></p>
            </div>
            <div class="side me"><div class="mon me-mon"></div>${hpBar('me')}</div>
            <div class="fx" aria-hidden="true"></div>
          </div>
          <div class="pad-wrap">
            <div class="answer" aria-live="polite"><span class="answer-val empty" data-ph="?"></span><span class="answer-hint"></span></div>
            <div class="pad" role="group" aria-label="Number pad">
              ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<button class="key" data-k="${d}">${d}</button>`).join('')}
              <button class="key key-del" data-k="del" aria-label="Delete">${DEL}</button>
              <button class="key" data-k="0">0</button>
              <button class="key key-go" data-k="go" aria-label="Attack with this answer">${GO}</button>
            </div>
          </div>
        </div>
        <div class="tt-cut at-out" role="dialog" aria-modal="true" aria-label="Arriving at ${esc(scene.gym)}">
          <div class="tt-cut-bg out" style='background-image:${cssUrl(gymSrc(gymKey(g)))}'></div>
          <div class="tt-cut-bg in" style='background-image:${cssUrl(gymInsideSrc(gymKey(g)))}'></div>
          <div class="tt-cut-top"><span class="tt-vs-gym">Gym ${num(run.step) + 1} of ${ORDER.length} · ${esc(scene.gym)}</span><button class="tt-cut-skip" data-cut-skip>Skip</button></div>
          <div class="tt-cut-leader" data-who="L">${isPapaGym(g) ? trainerBody('boss-papa', 'talking') : champBody(g)}</div>
          <div class="tt-cut-kids"><span class="tt-cut-kid l" data-who="A">${trainerImg(A.look || null, 'won')}</span><span class="tt-cut-kid r" data-who="B">${trainerImg(B.look || null, 'won')}</span></div>
          <div class="tt-strip tt-cut-strip" aria-label="Gyms">${ORDER.map((x, i) => `<span class="${i < run.step ? 'done' : i === run.step ? 'now' : ''}${isPapaGym(x) ? ' papa' : ''}">${isPapaGym(x) ? 'P' : numberOf(x)}</span>`).join('')}</div>
          <div class="tt-cut-box" aria-live="polite"><span class="tt-cut-who"></span><p class="tt-cut-text"></p>
            <div class="tt-cut-foot"><span class="tt-cut-next" aria-hidden="true">Tap to keep going ▸</span><button class="btn-chunky btn-primary tt-cut-go" data-start hidden>Battle!</button></div></div>
          <div class="tt-vx" aria-hidden="true" style="--lc:${LEFT_COLOR};--rc2:${sideColor(B.look)};--fc:${region?.color || '#E8492A'};--fi:${region?.ink || '#7A1E0C'}">
            <div class="tt-vx-half us"><span class="tt-vx-kid a">${trainerImg(A.look || null, 'won')}</span><span class="tt-vx-kid b">${trainerImg(B.look || null, 'won')}</span></div>
            <div class="tt-vx-half them"><span class="tt-vx-foe">${isPapaGym(g) ? trainerBody('boss-papa', 'talking') : champBody(g)}</span></div>
            <span class="tt-vx-seam"></span>
            <span class="tt-vx-name us"><b>${esc(A.n)} <i>&amp;</i> ${esc(B.n)}</b><small>Team ${esc(teamInitials)}</small></span><span class="tt-vx-name them"><b>${esc(S.who)}</b><small>${esc(scene.gym)} · ${isPapaGym(g) ? (land === 'div' ? 'all of Dividia' : 'every table') : withSigns(gymLabel(g))}</small></span>
            <span class="tt-vx-tap">Tap to battle!</span>
            <span class="tt-vx-badge"><i class="tt-vx-ring"></i><img src="${uiSrc('tt-burst')}" alt="" draggable="false"><b>VS</b></span>
          </div>
        </div>
      </section>`;
    el = {
      sec: $('.coop-rush', root), q: $('.q', root), qcard: $('.q-card', root), msg: $('.b-msg', root), foeMon: $('.foe-mon', root), meMon: $('.me-mon', root),
      foeHp: $('.hp-foe', root), meHp: $('.hp-me', root), fx: $('.fx', root), val: $('.answer-val', root), hint: $('.answer-hint', root),
      streak: $('.streak-num', root), arena: $('.arena', root), powerFill: $('.q-card .power-fill', root), power: $('.q-card .power-strip', root),
    };
    if (host.settings.music !== false) startMusic('duet'); // the Times Two theme under the scene; battle at VS
    wire();
    duo?.end();
    bar = turnBar(root, el.sec, players);
    duo = G.duo ? duoStage(G, { root, sec: el.sec, bar, go, meter: '.dz-charge', redraw, stop: (to) => leave(false, to), rewind: () => { V.shownAt = performance.now(); }, charge: CHARGE.max }) : null;
    if (reducedMotion()) el.sec.querySelector('.tt-cut').classList.add('calm');
    cutNext();
  }
  // The arrival scene: outside the gym the team talks, then the scene fades inside,
  // where the Gym Leader is waiting. A tap moves on; Skip goes straight to Battle!
  function cutNext() {
    const cut = root.querySelector('.tt-cut');
    if (!cut || V.phase !== 'intro') return;
    if (V.line >= V.lines.length - 1) return;
    V.line++;
    const ln = V.lines[V.line];
    const inside = ln.at === 'in';
    if (inside && !cut.classList.contains('at-in')) { cut.classList.remove('at-out'); cut.classList.add('at-in'); sfx.open?.(); }
    const who = ln.w === 'L' ? { n: S.who, c: '#14213D' } : ln.w === 'A' ? { n: A.n, c: LEFT_COLOR } : { n: B.n, c: sideColor(B.look) };
    cut.querySelectorAll('[data-who]').forEach((x) => {
      const on = x.dataset.who === ln.w;
      x.classList.toggle('speaking', on);
      x.classList.remove('hop');
      if (on) { void x.offsetWidth; x.classList.add('hop'); }
    });
    const box = cut.querySelector('.tt-cut-box');
    for (const [k, v] of Object.entries(shades(who.c))) box.style.setProperty(`--${k}`, v);
    box.querySelector('.tt-cut-who').textContent = who.n;
    const text = box.querySelector('.tt-cut-text');
    const words = ln.t.replace(/\{A\}/g, A.n).replace(/\{B\}/g, B.n);
    text.innerHTML = signText(words);
    text.classList.remove('pop'); void text.offsetWidth; text.classList.add('pop');
    say(words);
    const last = V.line === V.lines.length - 1;
    box.querySelector('.tt-cut-next').hidden = last;
    box.querySelector('[data-start]').hidden = !last;
    if (last) cut.classList.add('ready');
    sfx.tap();
  }
  function cutSkip() {
    const cut = root.querySelector('.tt-cut');
    if (!cut) return;
    V.line = V.lines.length - 2;
    cutNext();
  }
  // Battle! opens the VS splash: the team on one side, the Gym Leader on the
  // other, VS slams in. It waits for a tap, then wipes into the battle.
  function begin() {
    if (V.phase !== 'intro') return;
    V.phase = 'vs';
    unlock(); sfx.tap();
    const cut = root.querySelector('.tt-cut');
    const calm = reducedMotion();
    cut?.classList.add('vsx');
    setTimeout(() => sfx.vs?.(), calm ? 0 : 420);
    battlePlace({ land, type: isPapaGym(S.gym) ? null : regionByKey(S.gym)?.type }); // each gym's own touch, like a battle alone
    if (host.settings.music !== false) startMusic(isPapaGym(S.gym) && land === 'div' ? 'boss2' : undefined); // Papa's second gym has its own march
    V.vsReady = false;
    drawAll();
    setTimeout(() => { if (V.phase === 'vs') { V.vsReady = true; cut?.classList.add('vs-ready'); } }, calm ? 300 : 1300);
  }
  function fight() {
    if (V.phase !== 'vs' || !V.vsReady) return;
    V.phase = 'wipe';
    sfx.tap();
    const cut = root.querySelector('.tt-cut');
    cut?.classList.add('out');
    setTimeout(() => {
      cut?.remove();
      V.phase = 'ask';
      el.msg.textContent = `Go, ${myMon()?.species.name || 'team'}!`;
      if (duo) duo.ready();
      G.act('ready');
    }, reducedMotion() ? 0 : 380);
  }
  function champFace(t) { return trainerFace(champKey(t)); }
  function champBody(t) { return trainerBody(champKey(t), 'talking'); }
  function champKey(t) { return trainerKey({ kind: 'champ', table: t }); }

  // The Kaimon drawn right now. It follows the rules a beat later, so a hit is seen first.
  const settle = () => { S = G.S; run = S.run; V.fi = S.fi; V.act = [...run.act]; };
  function cur() { return players[run.cur]; }
  function partnerOf() { return players[1 - run.cur]; }
  function teamOfPl(i) { return run.teams[i]; }
  function myMon() { return teamOfPl(run.cur)[V.act[run.cur]]; }
  function inSupport() { return allOut(teamOfPl(run.cur)); }
  function partnerMon() { return teamOfPl(1 - run.cur)[V.act[1 - run.cur]]; }
  const myTurn = () => G.mine(run.cur);

  function drawHp(box, m, team, idx, name) {
    $('.hp-name', box).textContent = name || m.species.name;
    $('.hp-lv', box).textContent = m.lv ? `Lv ${m.lv}` : '';
    fitHpName($('.hp-name', box));
    $('.hp-dots', box).innerHTML = team.map((x, i) => `<i class="${x.hp <= 0 ? 'out' : i === idx ? 'on' : ''}"></i>`).join('');
    const pct = Math.max(0, m.hp / m.max) * 100;
    const bar = $('.hp-bar > span', box);
    bar.style.width = pct + '%';
    bar.className = pct <= 25 ? 'low' : pct <= 50 ? 'mid' : '';
    $('.hp-num', box).textContent = `${Math.max(0, m.hp)} / ${m.max}`;
  }
  function drawAll() {
    const pl = cur();
    el.sec.classList.toggle('tt-l', pl.side === 'l');
    el.sec.classList.toggle('tt-r', pl.side === 'r');
    el.sec.classList.toggle('tt-support', inSupport());
    bar.turn(pl);
    bar.segs(S.cards, TURN_CARDS);
    if (!G.duo) bar.solo(pl, inSupport() ? 'Support turn' : `Card ${Math.min(S.cards + 1, TURN_CARDS)} of ${TURN_CARDS}`);
    const f = S.foe[V.fi];
    el.foeMon.innerHTML = creatureArt(f.species);
    drawHp(el.foeHp, f, S.foe, V.fi);
    const shown = inSupport() ? partnerMon() : myMon();
    const shownTeam = inSupport() ? teamOfPl(1 - run.cur) : teamOfPl(run.cur);
    const shownIdx = inSupport() ? V.act[1 - run.cur] : V.act[run.cur];
    if (shown) {
      const owner = inSupport() ? partnerOf() : pl;
      el.meMon.innerHTML = owner.k === 'host' || owner.k === 'pro' ? mineArt(owner.prof, shown.species) : creatureArt(shown.species); // a trainer from this device wears the color they picked
      el.meMon.classList.toggle('tt-flip', pl.side === 'r');
      drawHp(el.meHp, shown, shownTeam, shownIdx, inSupport() ? `${partnerOf().n}'s ${shown.species.name}` : null);
    }
    root.querySelectorAll('.tt-team-row').forEach((row) => {
      const i = +row.dataset.pi;
      row.classList.toggle('on', i === run.cur);
      row.querySelector('.tt-dots').innerHTML = teamOfPl(i).map((m) => `<i class="${m.hp <= 0 ? 'out' : ''}"></i>`).join('');
    });
    const tc = root.querySelector('.tt-turnc');
    if (tc && !G.duo) tc.textContent = inSupport() ? `Support ${run.sup[run.cur] % SUPPORT.revive} of ${SUPPORT.revive}` : '';
    el.streak.textContent = S.streak;
    const box = el.streak.closest('.streak');
    box.classList.toggle('hot', S.streak >= 3);
    setFlame(box, S.streak);
  }

  // ---------- what to show next ----------
  // With two devices a step can come in while the last one is still playing: hurry it
  // along, then show the next one. On one device every step starts right away.
  let chain = Promise.resolve();
  const SHOW = {
    card: showCard, right: showRight, miss: showMiss, typed: () => { if (!far) G.act('next'); }, hand: () => { showHand(); }, gym: battleScreen,
    check: () => checkpoint(S.beat), won: winScreen, lost: runOver, solo: redraw, full: redraw,
    wait: () => { duo?.both(); }, meter: () => { S = G.S; duo?.spark(S.bk.by); }, rdy: () => {},
  };
  function onStep(k) {
    if (!G.duo || k === 'meter' || k === 'wait' || k === 'rdy') return SHOW[k]?.();
    wake(); V.due++;
    chain = chain.then(() => { V.due--; S = G.S; run = S.run; return stepGone(k, S) ? undefined : SHOW[k]?.(); }).catch((e) => console.warn('step', k, e));
    return undefined;
  }
  function wake() { V.skip = true; [...wakers].forEach((w) => w()); }
  // Draws whatever the game is up to right now: back after a dropped line, or on alone.
  function redraw() {
    S = G.S; run = S.run;
    V.ho?.close();
    if (S.ph === 'check') return checkpoint(S.beat);
    if (S.ph === 'won') return winScreen();
    if (S.ph === 'lost') return runOver();
    const there = root.querySelector('.coop-rush');
    if (S.ph === 'intro') { if (there && V.gym === S.id + run.step) { if (!G.duo && !root.querySelector('.tt-cut')) G.act('ready'); return undefined; } return battleScreen(); }
    if (!there || V.gym !== S.id + run.step) battleScreen();
    root.querySelector('.tt-cut')?.remove();
    settle(); drawAll();
    if (S.ph === 'hand') return showHand();
    if (S.ph === 'result' || S.ph === 'typed') return undefined;
    showCard();
    if (S.ph === 'learn') return teach();
    if (G.duo) duo.again();
    return undefined;
  }

  // ---------- cards ----------
  function showCard() {
    V.ho?.close();
    settle();
    root.querySelector('.tt-cut')?.remove();
    const pl = cur();
    V.early = false;
    V.card = cardFor(S.q.f); V.n = S.q.n;
    G.shown();
    el.q.innerHTML = eqHTML(V.card);
    el.qcard.className = 'q-card';
    // Leaving a "type the answer" moment: clear Teacher K's note so it never sits
    // under the next card.
    if (el.msg.classList.contains('learn')) { el.msg.classList.remove('learn'); el.msg.textContent = `Go, ${myMon()?.species.name || 'team'}!`; }
    if (V.tagged && !inSupport()) el.msg.textContent = `Go, ${myMon().species.name}!`;
    V.tagged = false;
    if (inSupport()) el.msg.innerHTML = `<b>Support turn!</b> Right answers heal ${esc(partnerOf().n)}'s Kaimon. ${num(SUPPORT.revive - (run.sup[run.cur] % SUPPORT.revive))} more brings one of yours back!`;
    setInput('');
    V.phase = 'ask'; V.skip = false; V.mustType = null; guideKeys(root, null);
    V.shownAt = performance.now();
    say(`${pl.n}. ${askWords(V.card)}`);
    drawAll();
    duo?.card();
    startPower();
  }
  function startPower() {
    cancelAnimationFrame(V.raf);
    el.power.classList.remove('locked');
    const tick = () => {
      if (V.phase !== 'ask' || !el.powerFill.isConnected) return; // answered, or the screen is gone
      const pw = powerFor(performance.now() - V.shownAt);
      const c = pw >= 0.9 ? 'power-fill max' : pw >= 0.6 ? 'power-fill hi' : 'power-fill';
      if (el.powerFill.className !== c) el.powerFill.className = c;
      el.powerFill.style.transform = `scaleX(${Math.round(pw * 400) / 400})`;
      V.raf = requestAnimationFrame(tick);
    };
    tick();
  }
  function setInput(v) { V.input = v; root.querySelectorAll('.answer-val').forEach((x) => { x.textContent = v || ''; x.classList.toggle('empty', !v); }); guideKeys(root, V.phase === 'learn' ? V.mustType : null, v || ''); }

  function submit() {
    if (V.phase === 'learn') return checkRetype();
    if (V.phase !== 'ask' || !V.input || S.ph !== 'card') return;
    const v = V.input, ms = performance.now() - V.shownAt;
    if (!myTurn()) return duo.backup(v, ms, V.card, setInput);
    V.phase = 'result'; V.skip = false;
    if (G.duo) { lockIn(powerFor(ms)); V.early = duo.mine(v, V.card); } // right or wrong shows at once
    G.act('answer', { v, ms });
  }
  function lockIn(pw) {
    cancelAnimationFrame(V.raf);
    el.powerFill.style.transform = `scaleX(${pw})`; el.power.classList.add('locked');
  }
  async function showRight() {
    if (V.n !== S.q.n) showCard();
    const r = S.r, pl = cur(), q = quick(host);
    const support = r.support;
    if (G.duo) { V.phase = 'result'; V.skip = false; duo.quiet(); duo.result(S.q.dbl && !r.strike, !!V.input && !myTurn()); }
    if (r.pw != null || !far) lockIn(r.pw ?? powerFor(performance.now() - V.shownAt));
    el.q.innerHTML = eqHTML(V.card, { done: true });
    if (!V.early) sfx.correct();
    el.qcard.classList.add('right');
    if (support) {
      const back = r.back >= 0 ? teamOfPl(run.cur)[r.back] : null;
      pop(el.meMon, '+' + SUPPORT.heal, 'heal');
      el.msg.innerHTML = back ? `<b>${esc(back.species.name)} is back!</b> ${esc(pl.n)} can battle again!` : `${esc(partnerOf().n)}'s ${esc(partnerMon()?.species.name || 'Kaimon')} feels better!`;
      if (back) { sfx.levelUp?.(); V.act[run.cur] = r.back; }
      drawAll();
      await nap(q ? 500 : 800);
      return after();
    }
    const me = myMon(), f = S.foe[r.fi];
    const move = moveName(me.species);
    el.msg.textContent = r.strike ? `Tag Strike! ${me.species.name} used ${move}!` : r.special ? `${powerLabel(r.pw)}! ${me.species.name} used ${move}!` : `${powerLabel(r.pw)}! ${me.species.name} attacks!`;
    if (r.strike) sfx.special();
    if (r.special) sfx.special();
    const lg = lunge(el.meMon, 'lunge', q ? 200 : 260);
    await nap(q ? 40 : 60);
    await shootFx(el.fx, el.arena, el.meMon, el.foeMon, me.species.type, { quick: q, shot: me.species.shot });
    hitFx(el.foeMon, me.species.type, r.special || r.crit);
    await lg;
    r.crit ? sfx.crit() : sfx.hit();
    pop(el.foeMon, '-' + r.dmg, r.crit ? 'crit' : '');
    if (r.eff) say(r.eff === 'strong' ? 'Super effective!' : 'Not very effective.');
    drawHp(el.foeHp, f, S.foe, r.fi);
    await nap(q ? 260 : 360);
    if (r.out) {
      sfx.faint();
      el.foeMon.classList.add('faint');
      el.msg.textContent = `${f.species.name} is out!`;
      await nap(q ? 420 : 600);
      el.foeMon.classList.remove('faint');
      if (r.won) return after();
      V.fi = S.fi;
      if (['papazilla', 'halfzilla'].includes(S.foe[V.fi].species.id)) { setPinch(true); el.msg.textContent = `Boss Papa sends out ${S.foe[V.fi].species.name}!`; }
      drawAll();
      await nap(q ? 300 : 500);
    }
    return after();
  }
  // The host's device (or the only one) says when the next card comes.
  function after() { if (!far) G.act('next'); }
  // A wrong answer: the gym's Kaimon hits back (not on a Support turn).
  async function showMiss() {
    if (V.n !== S.q.n) showCard();
    const r = S.r, q = quick(host);
    if (G.duo) { V.phase = 'result'; V.skip = false; duo.quiet(); }
    lockIn(r.pw);
    el.q.innerHTML = eqHTML(V.card, { done: true });
    if (!V.early) sfx.wrong();
    el.qcard.classList.add('wrong');
    say(`Not quite. ${tellWords(V.card)}.`);
    if (!r.support) {
      const me = teamOfPl(run.cur)[r.act], f = S.foe[V.fi];
      el.msg.textContent = `${f.species.name} hits back!`;
      const lg = lunge(el.foeMon, 'lunge-foe', q ? 200 : 260);
      await nap(q ? 40 : 60);
      await shootFx(el.fx, el.arena, el.foeMon, el.meMon, f.species.type, { quick: q, shot: f.species.shot });
      hitFx(el.meMon, f.species.type, false);
      await lg;
      sfx.ouch();
      pop(el.meMon, '-' + r.hurt, 'mine');
      drawAll();
      await nap(q ? 300 : 420);
      if (r.out) {
        sfx.faint();
        el.meMon.classList.add('faint');
        el.msg.textContent = `${me.species.name} is out!`;
        await nap(q ? 420 : 600);
        el.meMon.classList.remove('faint');
        V.act = [...run.act];
        drawAll();
      }
    }
    teach();
  }
  // Teacher K shows the trick. Whose turn it is types the answer to go on.
  function teach() {
    const ans = V.card.answer, mine = myTurn();
    el.msg.innerHTML = `<span class="retype-k">${trainerFace('teacher-k')}</span><span class="retype-body"><span class="ladder-inline">${lessonInline(V.card)}</span>${mine ? `<span class="retype">Type <span class="answer-val empty" data-ph="${num(ans)}"></span> to keep going</span>` : ''}</span>`;
    el.msg.classList.add('learn');
    if (!mine) { V.phase = 'watch'; setInput(''); duo.learning(); return; }
    duo?.oops();
    V.phase = 'learn';
    V.mustType = ans;
    setInput('');
    el.val.dataset.ph = `Type ${ans}`;
  }
  function checkRetype() {
    if (parseInt(V.input, 10) === V.mustType) { sfx.tap(); V.phase = 'moving'; G.act('typed'); }
    else { setInput(''); sfx.wrong(); }
  }
  async function showHand() {
    V.phase = 'handoff';
    V.tagged = true;
    duo?.quiet();
    const was = cur(), to = players[S.to];
    V.ho = handoff(root, {
      from: was, to, watch: !G.mine(S.to),
      said: G.duo && !S.sup ? tagLines(was, to, S.q.n) : S.sup ? [[was, 'Your turn!'], [to, 'I’ll heal you up!']] : null,
      sub: S.sup ? `<b>${esc(to.n)}'s Support turn:</b> right answers heal ${esc(was.n)}'s Kaimon. ${SUPPORT.revive} right brings one of yours back!` : G.duo ? 'Next up is a <b>double hit</b>. Both of you answer it!' : 'Your first right answer is a <b>Tag Strike</b>: extra power!',
    });
    if (await V.ho) G.act('go');
  }

  // ---------- a gym beaten, checkpoints ----------
  function checkpoint(beaten) {
    V.phase = 'over';
    sfx.win();
    setPinch(false);
    syncNow();
    duo?.over(false);
    if (host.settings.music !== false) startMusic('duet'); else stopMusic(0.4);
    const lenG = RUSH_LENGTHS[run.len]?.gyms || 3;
    const rest = run.sit >= lenG;
    const nextG = ORDER[run.step];
    root.innerHTML = `<section class="screen coop tt-check">
      <div class="tt-check-art" aria-hidden="true" style='--hall:${cssUrl(gymInsideSrc(gymKey(beaten)))}'>
        <img class="tt-check-burst" src="${fxSrc('badge-burst')}" alt="" draggable="false">
        <span class="tt-vs-kid l">${trainerImg(A.look || null, 'won')}</span>
        <span class="tt-vs-kid r">${trainerImg(B.look || null, 'won')}</span>
      </div>
      <h1 class="screen-title">You beat ${isPapaGym(beaten) ? 'Boss Papa' : `${withSigns(gymLabel(beaten))} gym`}!</h1>
      <div class="tt-check-card">
        ${teamPatchHTML(A, B, { size: 'md' })}
        <div><strong>Checkpoint!</strong><p>${num(run.step)} gym${run.step === 1 ? '' : 's'} beaten. ${far ? `You can stop any time. ${esc(A.n)} has the run saved and can send you a new code.` : 'Your team is saved, so you can stop any time.'}</p></div>
      </div>
      <div class="tt-strip big" aria-label="Gyms">${ORDER.map((x, i) => `<span class="${i < run.step ? 'done' : i === run.step ? 'now' : ''}${isPapaGym(x) ? ' papa' : ''}">${isPapaGym(x) ? 'P' : numberOf(x)}</span>`).join('')}</div>
      <p class="tt-check-snack">${itemImg('power-snack')}<span>Snack break! Every Kaimon healed a little${run.teams.some((t) => t.some((m) => m.hp > 0)) ? '' : ''}.</span></p>
      ${rest ? prize() : ''}
      ${rest ? `<p class="tt-check-rest">That's ${num(run.sit)} gyms today. A great spot for a break!</p>` : ''}
      <div class="tt-check-actions">
        <button class="btn-chunky btn-primary btn-xl" data-next>${signText(`Next gym: ${gymLabel(nextG)}`)}</button>
        <button class="btn-chunky" data-break>Take a break</button>
      </div>
    </section>`;
  }
  const prize = () => prizeHTML({ ...A, ...S.fin.pl[0] }, { ...B, ...S.fin.pl[1] }, land);
  function winScreen() {
    V.phase = 'over';
    sfx.win();
    setPinch(false);
    duo?.over(true);
    syncNow();
    root.innerHTML = `<section class="screen coop tt-check tt-win">
      <div class="tt-check-art" aria-hidden="true" style='--hall:${cssUrl(gymInsideSrc(gymKey(ORDER[ORDER.length - 1])))}'>
        <img class="tt-check-burst" src="${fxSrc('badge-burst')}" alt="" draggable="false">
        <span class="tt-vs-kid l">${trainerImg(A.look || null, 'won')}</span>
        <span class="tt-vs-papa">${trainerBody('boss-papa', 'lost')}</span>
        <span class="tt-vs-kid r">${trainerImg(B.look || null, 'won')}</span>
      </div>
      <h1 class="screen-title">You beat Boss Papa together!</h1>
      <div class="tt-check-card">${teamPatchHTML(A, B, { size: 'md' })}<div><strong>All 11 gyms!</strong><p>Every Gym Leader and Boss Papa. That's the whole Gym Rush. Amazing teamwork!</p></div></div>
      ${prize()}
      <div class="tt-check-actions"><button class="btn-chunky btn-primary btn-xl" data-home>Done</button></div>
    </section>`;
  }
  function runOver() {
    V.phase = 'over';
    stopMusic(0.4);
    duo?.over(true);
    syncNow();
    const beaten = run.step;
    root.innerHTML = `<section class="screen coop tt-check tt-over">
      <div class="tt-check-art" aria-hidden="true" style='--hall:${cssUrl(gymInsideSrc(gymKey(ORDER[run.step] ?? ORDER[0])))}'>
        <span class="tt-vs-kid l">${trainerImg(A.look || null, 'lost')}</span>
        <span class="tt-vs-kid r">${trainerImg(B.look || null, 'lost')}</span>
      </div>
      <h1 class="screen-title">Your team needs a rest!</h1>
      <div class="tt-check-card">${teamPatchHTML(A, B, { size: 'md' })}<div><strong>${num(beaten)} gym${beaten === 1 ? '' : 's'} beaten</strong><p>${beaten ? `You made it to ${signText(gymLabel(ORDER[beaten]))}. ` : ''}Every Kaimon gave it their all. Try again and go even further!</p></div></div>
      ${prize()}
      <div class="tt-check-actions">
        <button class="btn-chunky btn-primary btn-xl" data-again>New run</button>
        <button class="btn-chunky" data-home>Done</button>
      </div>
    </section>`;
  }

  // ---------- small helpers ----------
  function nap(ms) {
    if (V.skip || V.due || ms <= 0) return Promise.resolve();
    if (reducedMotion()) ms = Math.min(ms, 150);
    return new Promise((res) => { const w = () => { clearTimeout(t); wakers.delete(w); res(); }; const t = setTimeout(w, ms); wakers.add(w); });
  }
  async function lunge(node, cls, ms) { node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); await nap(ms); node.classList.remove(cls); }
  function pop(target, text, cls = '') {
    const r = target.getBoundingClientRect(), a = el.arena.getBoundingClientRect();
    const n = document.createElement('span');
    n.className = 'dmg ' + cls;
    n.textContent = text;
    n.style.left = (r.left - a.left + r.width / 2) + 'px';
    n.style.top = (r.top - a.top + r.height * 0.25) + 'px';
    el.fx.appendChild(n);
    setTimeout(() => n.remove(), 1200);
  }
  function hitFx(target, type, big) {
    if (reducedMotion()) return;
    const r = target.getBoundingClientRect(), a = el.arena.getBoundingClientRect();
    const t = TYPES[type] || TYPES.dragon;
    const s = { x: r.left - a.left + r.width / 2, y: r.top - a.top + r.height / 2, w: r.width };
    const im = document.createElement('img');
    im.className = 'atk-fx' + (big ? ' big' : '') + (quick(host) ? ' quick' : '');
    im.src = fxSrc('attack-' + type);
    im.alt = '';
    const size = s.w * (big ? 1.5 : 1.15);
    im.style.cssText = `width:${size}px;height:${size}px;left:${s.x - size / 2}px;top:${s.y - size / 2}px;--tc:${t.color}`;
    el.fx.appendChild(im);
    setTimeout(() => im.remove(), 900);
  }
  function wire() {
    if (wired) return;
    wired = true;
    on(root, 'click', '[data-start]', (e) => { e.stopPropagation(); if (V.phase === 'vs') fight(); else begin(); });
    on(root, 'click', '[data-cut-skip]', (e) => { e.stopPropagation(); cutSkip(); });
    on(root, 'click', '.tt-cut', (e) => { if (V.phase === 'vs') return fight(); if (!e.target.closest('button')) cutNext(); });
    on(root, 'click', '[data-next]', () => { sfx.tap(); G.act('gym'); });
    // Leaving Gym Rush goes back to the Times Two screen, not all the way Home.
    const toCoop = () => go('coop', { step: 'game', partner: { k: B.k, id: B.id, n: B.n, look: B.look }, game: 'rush', len: run?.len || len });
    leave = (done = false, to = 'coop') => { if (!done) G.stop(); syncNow(); if (room) { room.forget?.(); G.end?.(); room.close(); return go(to, to === 'coop' ? { step: 'who' } : {}); } toCoop(); };
    on(root, 'click', '[data-break]', () => { sfx.tap(); leave(); });
    on(root, 'click', '[data-home]', () => { if (G.duo) return leave(true); toCoop(); });
    on(root, 'click', '[data-again]', () => { if (G.duo) return duo.rematch(); go('coop', { step: 'game', partner: run.with, game: 'rush', len: run.len }); });
    wirePad(root, (v) => {
      if (duo?.blocks()) return;
      if (V.phase === 'result') { if (!V.skip) wake(); return; }
      if (v === 'go') return submit();
      if (V.phase !== 'ask' && V.phase !== 'learn') return;
      v === 'del' ? sfx.keyDel() : sfx.key(v);
      if (v === 'del') setInput(V.input.slice(0, -1)); else if (V.input.length < 3) setInput(V.input + v);
      if (V.phase === 'learn' && V.input.length >= String(V.mustType).length) checkRetype();
    });
    on(root, 'click', '.arena', () => { if (V.phase === 'result' && !V.skip) wake(); });
    on(root, 'click', '[data-exit]', () => {
      const sh = sheet(`<h2>Stop Gym Rush?</h2><p>${far ? `You keep every answer. ${esc(A.n)} has the run saved at ${signText(gymLabel(ORDER[run.step]))} and can send you a new code to keep going.` : `Your team is saved at ${signText(gymLabel(ORDER[run.step]))}. Come back to keep going.`}</p><div class="sheet-actions"><button class="btn-chunky" data-stop>Stop</button><button class="btn-chunky btn-primary" data-close>Keep going</button></div>`);
      sh.el.querySelector('[data-stop]').addEventListener('click', () => {
        sh.close();
        // Back to the checkpoint before this gym: HP as it was saved, this gym starts fresh.
        leave();
      });
    });
    const onKey = (e) => {
      if (!root.isConnected || root.dataset.screen !== 'coopRush') { document.removeEventListener('keydown', onKey); return; }
      if (!root.querySelector('.coop-rush')) return;
      if (document.querySelector('.sheet-wrap, .tt-handoff')) return;
      if (root.querySelector('.tt-cut')) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (V.phase === 'vs') fight(); else if (V.line >= V.lines.length - 1) begin(); else cutNext(); } return; }
      if (/^[0-9]$/.test(e.key)) $(`[data-k="${e.key}"]`, root)?.click();
      else if (e.key === 'Backspace') $('[data-k="del"]', root)?.click();
      else if (e.key === 'Enter') { e.preventDefault(); submit(); }
    };
    document.addEventListener('keydown', onKey);
  }

  // A friend picks a ready-made team the first time (it's saved with them after that).
  if (!far && !resume && B.k === 'pal' && !B.pal.pk) packPick(); else start();
}
