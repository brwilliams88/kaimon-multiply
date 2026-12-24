// The gentle reminders for a trainer who is only on this device: a small chip on Home, and Teacher
// K's card on a round's results. Both go through the parent PIN to the Save panel. They sit
// in the page and never cover anything, so playing on is always one tap away.
// When each one may show: core/familySave.js.
import { askDue, chipDue, noteAsked } from '../core/familySave.js';
import { trainerSrc } from '../core/assets.js';
import { sfx } from '../core/sound.js';

export const toSavePanel = (go) => go('grownups', { tab: 'family', save: true });

const SHIELD = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8 20 6v5.5c0 5-3.2 8.2-8 10-4.8-1.8-8-5-8-10V6z" fill="#fff" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M12 8v4.5M12 16v.1" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>';
export const saveChipHTML = (p) => (chipDue(p) ? `<button class="save-chip" data-savechip aria-label="Not backed up yet. For grown-ups: back up this progress.">${SHIELD}<span>Not backed up</span></button>` : '');

// On the results of a finished round only. Showing it counts as asking.
export function saveAskHTML(p) {
  if (!askDue(p)) return '';
  noteAsked(p);
  return `<aside class="res-card save-ask" aria-label="Back up your progress">
    <span class="save-ask-k"><img src="${trainerSrc('teacher-k', 'talking')}" alt="Teacher K" draggable="false"></span>
    <div><p><b>You have earned a lot!</b> Ask a grown-up to back it up so it is never lost.</p>
      <div class="save-ask-btns"><button class="btn-chunky btn-sm save-ask-yes" data-saveask="yes">Get a grown-up</button><button class="btn-chunky btn-sm" data-saveask="later">Later</button></div></div>
  </aside>`;
}
export function wireSaveAsk(root, go) {
  root.querySelector('.save-ask')?.addEventListener('click', (e) => {
    const what = e.target.closest('[data-saveask]')?.dataset.saveask;
    if (!what) return;
    sfx.tap();
    if (what === 'yes') toSavePanel(go); else e.currentTarget.remove();
  });
}
