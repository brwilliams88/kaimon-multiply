// Grown-ups, Family: saves and trainers this device could not read (core/store.js keeps them).
// Here a grown-up can copy one, or let it go. Nothing here is ever sent anywhere.
import { dropKept, keptList, keptText, profileById, toldKept } from '../core/store.js';
import { status } from '../core/sync.js';
import { SAVE_NAME } from '../core/names.js';
import { iconImg } from '../core/assets.js';
import { esc, on, sheet, toast } from './dom.js';

const day = (t) => new Date(t).toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' });
function words(x) {
  if (!x.name) return [`A save that couldn’t be read, kept on ${day(x.at)}`, `The game kept it word for word and started fresh. Used ${SAVE_NAME}? Sign in with the same email and your trainers come back.`];
  const n = esc(x.name);
  return [`${n} couldn’t be opened on ${day(x.at)}`, profileById(x.id) ? `${n} is back on this device. This older copy was kept too.`
    : !x.family ? `${n}’s saved progress was kept, and the other trainers are fine. Have a backup code for ${n}? Use Restore from code below.`
      : status().signedIn ? `${n} is in ${SAVE_NAME} and comes back by itself with internet. This copy was kept too.` : `${n} is in ${SAVE_NAME}. Sign in with the same email and ${n} comes back.`];
}
export function keptPanelHTML() {
  const list = keptList();
  if (!list.length) return '';
  return `<div class="panel kept-panel" data-kept>
    <h2 class="h-ic">${iconImg('shield', 40)}Kept safe for you</h2>
    ${list.map((x) => { const [head, line] = words(x); return `<div class="kept-item"><p class="step-title">${head}</p><p class="note">${line}</p>
      <div class="btn-row"><button class="btn-chunky btn-sm" data-kept-copy="${esc(x.id)}">Copy it</button><button class="btn-chunky btn-sm btn-danger-soft" data-kept-drop="${esc(x.id)}">Remove</button></div></div>`; }).join('')}
    <p class="note">Need help? Copy it and paste it somewhere safe, then tap Send feedback under Help and leave your email. Nothing is sent by itself. A copy can hold trainer names, report emails and stamp photos, so only share it with someone you trust. Your PIN and your ${SAVE_NAME} sign-in are left out.</p>
  </div>`;
}
export function bindKeptPanel(panel, redraw, showing) {
  if (!panel) return;
  if (showing()) toldKept();
  on(panel, 'click', '[data-kept-copy]', async (e, el) => {
    const text = keptText(el.dataset.keptCopy);
    if (text == null) { toast('That copy can’t be read right now. Try again.'); return; }
    try { await navigator.clipboard.writeText(text); toast('Copied. Paste it somewhere safe.'); }
    catch { const sh = sheet('<h2>Kept copy</h2><textarea class="field code" readonly></textarea><div class="sheet-actions"><button class="btn-chunky" data-close>Done</button></div>'); sh.el.querySelector('textarea').value = text; }
  });
  on(panel, 'click', '[data-kept-drop]', (e, el) => {
    const sh = sheet('<h2>Remove this copy?</h2><p>It’s the only one the game kept, and this can’t be undone. Copy it first if you still want it.</p><div class="sheet-actions"><button class="btn-chunky btn-danger" data-do>Remove</button><button class="btn-chunky" data-close>Keep it</button></div>');
    sh.el.querySelector('[data-do]').addEventListener('click', () => { dropKept(el.dataset.keptDrop); sh.close(); toast('Removed'); redraw(); });
  });
}
