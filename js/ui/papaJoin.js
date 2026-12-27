// The show when Papazilla or Halfzilla joins (the rules: js/core/papaJoin.js). Boss Papa
// grumbles, then the new Kaimon comes up as a holo card like any other new catch.
import { byId } from '../data/creatures.js';
import { creatureArt } from '../core/art.js';
import { sceneSrc, trainerBody, fxSrc, cssUrl } from '../core/assets.js';
import { active, save } from '../core/store.js';
import { status, syncNow } from '../core/sync.js';
import { papaJoins, papaReady, papaShown, papaToShow } from '../core/papaJoin.js';
import { sfx } from '../core/sound.js';
import { holoCardHTML, bindHolo, typeChips } from './holo.js';
import { stage, ask, storyOpen } from './story.js';
import { say } from './dom.js';

const SHOW = {
  papazilla: {
    lines: ['You keep beating me! Now Papazilla wants to train with YOU on its days off.', 'It already packed its dumbbells. Fine. That is a big weight off my shoulders.'],
    btn: 'Come on, Papazilla!', head: 'Papazilla joined your team!', text: 'It still helps Boss Papa in his battles. It gets paid in snacks.',
  },
  halfzilla: {
    lines: ['Halfzilla never shares. Not a snack. Not even a crumb.', 'But now it wants to share a trainer: YOU. I am only half upset.'],
    btn: 'Come on, Halfzilla!', head: 'Halfzilla joined your team!', text: 'It will share its trainer. It will not share its snacks.',
  },
};

async function show(p, id) {
  const x = SHOW[id], sp = byId(id), scene = sceneSrc(sp.land === 'div' ? 'papa2' : 'papa');
  const s = stage(x.head);
  sfx.special();
  say(x.lines.join(' '));
  await ask(s.el, `<div class="story-card papa-join">
    <div class="story-gift" style="--scene:${cssUrl(scene).replace(/"/g, "'")}"><img class="story-burst" src="${fxSrc('badge-burst')}" alt="" aria-hidden="true">${creatureArt(sp)}</div>
    <div class="story-k"><span class="story-teacher">${trainerBody('boss-papa', 'lost')}</span><div class="story-say">${x.lines.map((l) => `<p>${l}</p>`).join('')}</div></div>
    <div class="story-foot end"><button class="btn-chunky btn-primary" data-act="go">${x.btn}</button></div></div>`, 'go');
  sfx.newCatch();
  say(x.head);
  const last = ask(s.el, `<div class="story-card papa-join card">
    <h2 class="pj-head"><small>New Kaimon!</small>${x.head}</h2>
    <div class="pj-holo">${holoCardHTML(sp, { num: '#' + String(sp.num).padStart(3, '0'), scene, foot: `<span class="holo-types">${typeChips(sp)}</span>` })}</div>
    <p class="pj-text"><b>Lv 45.</b> ${x.text}</p>
    <div class="story-foot end"><button class="btn-chunky btn-primary" data-act="go">Welcome to the team!</button></div></div>`, 'go');
  const card = bindHolo(s.el.querySelector('.holo'), { species: sp, tapFlips: false });
  card.reveal(700);
  await last;
  card.destroy();
  papaShown(p, id);
  s.close();
}

// Shows everyone waiting, one after the other. Safe to call when there is nobody.
export async function showPapaJoins(p) {
  for (const id of papaToShow(p)) { if (storyOpen()) return; await show(p, id); }
}

// On Home: trainers whose wins are from before this, and a show that was cut short. Waits
// for a quiet moment. Just before giving, a family trainer syncs, so a Kaimon that already
// joined on another device isn't given again. A sync that was already running may have read
// the family log before that, so it gets a new one. No internet or a slow one: it is given
// anyway, and an extra copy is only ever counted once (dayCatches in game.js).
const freshSync = async () => { if (status().busy) await syncNow(); await syncNow(); };
const caughtUp = (p) => (!p.family || !status().signedIn || navigator.onLine === false ? null
  : Promise.race([freshSync(), new Promise((r) => setTimeout(r, 12000))]).catch(() => {}));
let timer = 0;
export function papaSoon(ms = 1700, ready = '') {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    const p = active();
    if (!p || document.body.dataset.screen !== 'home') return;
    if (!papaReady(p).length && !papaToShow(p).length) return;
    const busy = storyOpen() || document.querySelector('.sheet-wrap, .coach, .sup-scene, .overlay, .tt-intro, .w2');
    if (busy) return papaSoon(1500);
    // Then look at everything again: the sync may have brought it, or the trainer moved on.
    if (papaReady(p).length && ready !== p.id) { const wait = caughtUp(p); if (wait) { await wait; return papaSoon(0, p.id); } }
    if (papaJoins(p).length) { save(); syncNow(); }
    showPapaJoins(p);
  }, ms);
}
