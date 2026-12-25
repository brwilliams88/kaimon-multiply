// What the player sees when new progress can't be saved, or when a save could not be read
// (the rules are in core/store.js). A calm strip on Home and the other quiet screens. Where
// there are cards to answer it is only a small picture in the corner that takes no taps. It goes
// away by itself with the first save that works.
import { active, allProfiles, keptList, save, saveTrouble, onSaveTrouble } from '../core/store.js';
import { status } from '../core/sync.js';
import { SAVE_NAME } from '../core/names.js';
import { listNames } from '../core/welcome2.js';
import { iconImg } from '../core/assets.js';
import { sfx } from '../core/sound.js';
import { esc, say, sheet, toast } from './dom.js';

const QUIET = new Set(['welcome', 'home', 'kaidex', 'trainer', 'grownups']); // no cards here: room for words
const HUSH = 10 * 60000; // after a grown-up has read what to do, only the small chip stays for a while
const WORDS = {
  full: ['No room to save', 'New progress can’t be saved on this device. Show a grown-up.'],
  blocked: ['Can’t save right now', 'This browser isn’t letting the game save new progress. Show a grown-up.'],
  reopen: ['Open the game again', 'Your saved progress is still here, but the game couldn’t open it.'],
  kept: ['Some progress couldn’t be opened', 'It was kept, not erased. Show a grown-up.'],
};
let go = null, box = null, hushed = 0, keptRead = false, timer = 0;

export function startSaveNotice(goTo) {
  go = goTo;
  onSaveTrouble((t) => {
    if (t) say(WORDS[t].join('. '));
    else if (box && !document.querySelector('.key')) toast('Saved! Everything is on this device now.', 3200);
    draw();
  });
  // Back from making room in the phone's settings: try right away.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && saveTrouble()) save(); });
  draw();
}

const screen = () => document.body.dataset.screen;
// A kept save is news, not trouble: it is mentioned on the title screen and Home, until someone
// reads it, and again each time the game opens until a grown-up has seen it in Grown-ups.
const what = () => saveTrouble() || (!keptRead && ['welcome', 'home'].includes(screen()) && keptList().some((x) => !x.told) ? 'kept' : null);
export const drawSaveNotice = draw; // after every screen change, too (app.js)
function draw() {
  clearTimeout(timer);
  const k = what();
  if (!k) { box?.remove(); box = null; return; }
  const left = hushed - Date.now();
  if (left > 0) timer = setTimeout(draw, left + 50);
  if (!box) {
    box = document.createElement('aside');
    box.addEventListener('click', () => { sfx.tap(); if (what() === 'reopen') location.reload(); else if (what()) tell(what()); });
    document.body.appendChild(box);
  }
  const cls = `save-note is-${k} ${!QUIET.has(screen()) ? 'mark' : left > 0 && k !== 'kept' ? 'small' : 'strip'}`, [head, line] = WORDS[k];
  if (box.className === cls) return;
  box.className = cls;
  box.setAttribute('aria-label', head);
  box.innerHTML = `${iconImg(k === 'kept' ? 'shield' : 'cloud-warning', 44)}<p><b>${head}</b><span>${line.replace('grown-up', '<i>grown-up</i>')}</span></p><button class="btn-chunky btn-sm">${k === 'reopen' ? 'Open again' : 'What to do'}</button>`;
}

// For the grown-up. It only reads and explains: the PIN still guards everything in Grown-ups.
function tell(k) {
  if (document.querySelector('.save-tell')) return;
  const fam = allProfiles().filter((p) => p.family).map((p) => p.name), on = status().signedIn && fam.length;
  const steps = {
    full: [
      '<b>Keep the game open.</b> New play is still here while it’s open. The last save is safe too.',
      '<b>Make room.</b> Delete photos, videos or apps you don’t need, then come back. It saves by itself.',
      on ? `<b>Stay online.</b> ${esc(listNames(fam))} ${fam.length > 1 ? 'are' : 'is'} in ${SAVE_NAME}, so new play still goes there.` : `<b>Keep a copy.</b> In Grown-ups, under Family, turn on ${SAVE_NAME} or copy a backup code.`,
      '<b>Still no room?</b> The game’s own space may be full. In Grown-ups, under Family, back up a trainer nobody uses, then delete it.' + (keptList().length ? ' You can also copy and remove what was kept there.' : ''),
    ],
    blocked: [
      '<b>Keep the game open.</b> New play is still here while it’s open.',
      `<b>Keep a copy.</b> In Grown-ups, under Family, ${on ? 'copy a backup code' : `turn on ${SAVE_NAME} or copy a backup code`}.`,
      '<b>Check the browser.</b> Saving can be off in a private window, or when cookies and website data are blocked in its settings.',
    ],
    kept: [
      '<b>Nothing was erased.</b> The game kept what it couldn’t open. You can copy it in Grown-ups, under Family.',
      `<b>Used ${SAVE_NAME}?</b> Sign in with the same email, and your trainers come back.`,
      '<b>Have a backup code?</b> Use Restore from code in Grown-ups.',
    ],
  }[k];
  const sh = sheet(`<h2>For a grown-up</h2><p class="save-tell-h">${iconImg(k === 'kept' ? 'shield' : 'cloud-warning', 60)}<b>${k === 'kept' ? 'Some saved progress couldn’t be opened.' : k === 'full' ? 'This device has no room left for new progress.' : 'The game can’t save new progress here.'}</b></p>
    <ol class="save-steps">${steps.map((s) => `<li><span>${s}</span></li>`).join('')}</ol>
    ${active() || k === 'kept' ? '' : '<p class="note">Grown-ups opens from the Menu once a trainer is playing.</p>'}
    <div class="sheet-actions">${active() ? '<button class="btn-chunky btn-primary" data-gu>Open Grown-ups</button>' : ''}${k === 'kept' ? '' : '<button class="btn-chunky" data-try>Try saving now</button>'}<button class="btn-chunky" data-close>Close</button></div>`, { cls: 'save-tell', onClose: () => { if (k === 'kept') keptRead = true; else hushed = Date.now() + HUSH; draw(); } });
  sh.el.querySelector('[data-gu]')?.addEventListener('click', () => { sh.close(); go('grownups', { tab: 'family' }); });
  sh.el.querySelector('[data-try]')?.addEventListener('click', () => { if (save()) sh.close(); else toast('Not yet. It keeps trying by itself.'); });
}
