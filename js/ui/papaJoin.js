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
  card.hint(700);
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
// for a quiet moment, and for family sync to catch up first, so a Kaimon that already
// joined on another device isn't given again.
const opened = Date.now();
const synced = (p) => { const s = status(); return !p.family || !s.signedIn || navigator.onLine === false || (!s.busy && (s.lastSync >= opened || !!s.error)); };
let timer = 0;
export function papaSoon(ms = 1700, tries = 0) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const p = active();
    if (!p || document.body.dataset.screen !== 'home') return;
    if (!papaReady(p).length && !papaToShow(p).length) return;
    const busy = storyOpen() || document.querySelector('.sheet-wrap, .coach, .sup-scene, .overlay, .tt-intro, .w2');
    if (busy || (!synced(p) && tries < 8)) return papaSoon(1500, busy ? tries : tries + 1);
    if (papaJoins(p).length) { save(); syncNow(); }
    showPapaJoins(p);
  }, ms);
}
