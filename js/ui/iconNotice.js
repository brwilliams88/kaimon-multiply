// Help with the new app icon, for grown-ups. An app keeps the icon it was added with.
// Android and Chrome change it by themselves. On iPhone and iPad the only way is to add
// the app again and remove the old one, and removing it erases everything saved only on
// this device. So the steps show up only once every trainer here is safe somewhere else
// (the rules are in core/welcome2.js), the new one is added before the old one goes, and
// it always says that the old icon keeps working.
// Opened from the 2.0 welcome (once per device) and from Grown-ups, Help.
import { cancelReset } from '../core/pinReset.js';
import { active, allProfiles, checkPin, exportBackup, hasPin, switchProfile, syncState } from '../core/store.js';
import { markFromBefore, onlyHere } from '../core/onlyHere.js';
import { proveInLog } from '../core/logCheck.js';
import { onSyncChange, status as syncStatus } from '../core/sync.js';
import { IS_PREVIEW } from '../core/env.js';
import { SHORT_TEXT } from '../core/urls.js';
import { ICON_MATH } from '../core/assets.js';
import { NAMES, addressToOpen, backupSig, iconPlan, listNames, lossText, needsPin, syncHelps } from '../core/welcome2.js';
import { isInstalled, platform } from './install.js';
import { SAVE_BTN, SAVE_NAME, SIGN_IN_LINE } from '../core/names.js';
import { sheet, esc, toast } from './dom.js';

const KEY = 'kaimon.iconNotice';     // 'done' once this device has been told (same key as the 0.5.0 notice)
const SAVED = 'kaimon.backupSaved';  // { trainer id: what the saved code holds }, this device only
const TOLD = KEY + '2';
const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
const backups = () => { try { return JSON.parse(get(SAVED)) || {}; } catch { return {}; } };

// Before the first sync of this start (app.js loads this first).
markFromBefore(allProfiles(), syncState());

// The welcome's icon card: only in the installed app, and only until it has been shown.
export const iconCardDue = () => isInstalled() && get(TOLD) !== '1';
export const iconCardShown = () => { set(TOLD, '1'); set(KEY, 'done'); };

const TAG = '<p class="in2-tag">For grown-ups</p>';
const ICON = `<img class="in-icon" src="${ICON_MATH}" alt="The new ${NAMES.short} icon" draggable="false">`;
const OLD_OK = '<p><b>The old icon keeps working.</b> You don’t have to do anything.</p>';

const DEL = '<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M11 3h15.5A3.5 3.5 0 0 1 30 6.5v11a3.5 3.5 0 0 1-3.5 3.5H11a2.4 2.4 0 0 1-1.9-.9L2.6 12l6.5-8.1A2.4 2.4 0 0 1 11 3z" fill="currentColor"/><path d="M15.5 8.2l7.6 7.6m0-7.6l-7.6 7.6" stroke="#fff" stroke-width="2.9" stroke-linecap="round"/></svg>';
const pinHTML = () => `${TAG}<h2>The new icon</h2><p>Enter the parent PIN.</p>
  <div class="pin-dots" aria-hidden="true"><span></span><span></span><span></span><span></span></div><p class="sr" aria-live="polite" data-pinsay></p>
  <div class="pad pin-pad" role="group" aria-label="PIN pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<button class="key" data-pk="${d}">${d}</button>`).join('')}<span></span><button class="key" data-pk="0">0</button><button class="key key-del" data-pk="del" aria-label="Delete">${DEL}</button></div>
  <button class="btn-chunky" data-close>Go back</button>`;

const autoHTML = (pf) => `${TAG}${ICON}<h2>Your icon will change by itself</h2>
  <p>${pf === 'android' ? 'Your phone' : 'Your browser'} usually swaps in the new icon after a while. It can take a few days.</p>${OLD_OK}
  <button class="btn-chunky btn-primary" data-close>Got it</button>`;

function stepsHTML(plan, pf) {
  const st = syncStatus(), site = addressToOpen({ live: !IS_PREVIEW, host: location.host, path: location.pathname, easy: SHORT_TEXT });
  const codes = plan.trainers.filter((t) => t.by === 'code'), synced = plan.trainers.filter((t) => t.by === 'sync');
  const names = esc(listNames(plan.trainers.map((t) => t.name)));
  const back = [
    synced.length ? `<li>Open the new icon. Tap <b>${SIGN_IN_LINE}</b> and use <b>${esc(st.email || `your ${SAVE_NAME} email`)}</b>.</li>` : '',
    codes.length ? `<li>${synced.length ? 'Then' : 'Open the new icon and make a trainer with any name. Then'} go to <b>Grown-ups</b>, <b>Family</b>, <b>Restore from code</b>. Paste the code for ${esc(listNames(codes.map((t) => t.name)))}${codes.length > 1 ? ', one at a time' : ''}.</li>` : '',
  ].join('');
  return `${TAG}${ICON}<h2>Get the new icon</h2>
    <p class="in2-ok">${plan.trainers.length ? `${names} ${plan.trainers.length > 1 ? 'are' : 'is'} backed up outside this device. It’s safe to switch.` : 'There are no trainers on this device, so it’s safe to switch.'}</p>${OLD_OK}
    <div class="in-steps"><p><b>Want the new one?</b> ${pf === 'ipad' ? 'iPads' : 'iPhones'} need the app added again. Add the new one first, and remove the old one last.</p><ol>
      <li>Open Safari and go to <b>${esc(site)}</b>.</li>
      <li>Tap the Share button, then <b>Add to Home Screen</b>.</li>
      ${back}
      ${plan.trainers.length ? `<li>Check that you see <b>${names}</b> with all their Kaimon.</li>` : ''}
      <li>Only then, press and hold the <b>old</b> icon and tap <b>Remove App</b>.</li>
    </ol><p class="note">The new one asks you to choose a parent PIN again.</p></div>
    <button class="btn-chunky btn-primary" data-close>Done</button>`;
}

function firstHTML(plan, copied) {
  const fam = plan.lost.some(syncHelps), allFam = plan.lost.every(syncHelps), again = plan.lost.some((t) => t.why === 'unproven' || t.why === 'bag');
  const row = (t) => `<li><div><b>${esc(t.name)}</b><small>${esc(lossText(t))}</small></div>${copied.has(t.id)
    ? `<button class="btn-chunky btn-sm" data-saved="${esc(t.id)}">I saved it</button>`
    : `<button class="btn-chunky btn-sm" data-code="${esc(t.id)}" aria-label="Copy ${esc(t.name)}’s backup code">Copy code</button>`}${copied.has(t.id) ? `<p class="in2-paste">Copied! Paste it into an email or a note, not just this ${platform() === 'ipad' ? 'iPad' : 'iPhone'}’s clipboard. Then tap <b>I saved it</b>.</p>` : ''}</li>`;
  return `${TAG}<h2>Keep the old icon for now</h2>
    ${OLD_OK}
    <div class="in-warn"><p><b>Please don’t remove the app yet.</b> A new icon means adding the app again, and removing the old one would erase:</p>
    <ul class="in2-lost">${plan.lost.map(row).join('')}</ul></div>
    <p>${allFam ? `Want the new icon? First ${plan.lost.every((t) => t.why === 'waiting') ? `let ${SAVE_NAME} finish` : `turn on ${SAVE_NAME} (a cloud backup)`}, or save a backup code for each trainer above.` : 'Want the new icon? First save a backup code for each trainer above.'} The steps show up here once everyone is safe.</p>
    ${fam ? `<button class="btn-chunky btn-primary" data-sync>${SAVE_BTN}</button>` : ''}${again ? '<button class="btn-chunky" data-again>Check again</button>' : ''}
    <button class="btn-chunky${fam ? '' : ' btn-primary'}" data-close>Keep the old icon</button>`;
}

const checkHTML = () => `${TAG}${ICON}<h2>The new icon</h2>${OLD_OK}<p role="status">Checking that every trainer is safe in your ${SAVE_NAME}...</p>
  <button class="btn-chunky btn-primary" data-close>Keep the old icon</button>`;

// go: the app's screen changer. unlocked: the grown-up already typed the PIN.
// onLeave: runs before going to Grown-ups (the welcome closes itself).
export function showIconNotice({ go, unlocked = false, onLeave } = {}) {
  let open = !needsPin({ hasPin: hasPin(), unlocked }), pin = '', shown = '', checking = false;
  const copied = new Set(), pf = platform();
  let proofs = {}, check = ''; // check: '' | 'busy' | 'failed'
  const plan = () => iconPlan({ platform: pf, profiles: allProfiles(), sync: syncStatus(), backups: backups(), marks: onlyHere(), proofs });
  const page = (pl) => (pl.kind === 'auto' ? autoHTML(pf) : pl.kind === 'steps' ? stepsHTML(pl, pf) : firstHTML(pl, copied));
  let off = () => {};
  // Family sync only counts once this device has been compared with the family log.
  const html = () => {
    if (!open) return pinHTML();
    const pl = plan(), ask = pl.lost.filter((t) => t.why === 'unproven').map((t) => t.id);
    if (ask.length && !check) {
      check = 'busy';
      proveInLog(ask).then((ok) => { proofs = { ...proofs, ...ok }; }, () => {}).then(() => { check = plan().lost.some((t) => t.why === 'unproven') ? 'failed' : ''; draw(); });
    }
    return check === 'busy' ? checkHTML() : page(pl);
  };
  shown = html(); // draw() waits for box below: a check always answers later
  const sh = sheet(`<div class="icon-notice in2">${shown}</div>`, { cls: 'icon-notice-sheet', onClose: () => { off(); document.removeEventListener('keydown', typed); } });
  const box = sh.el.querySelector('.in2');
  // Family sync can finish, or a trainer can play on, while this is open: always the latest.
  const draw = () => {
    const h = html();
    if (h === shown || !box.isConnected) return;
    const had = box.contains(document.activeElement);
    box.innerHTML = shown = h;
    const t = box.querySelector('h2');
    t.classList.add('sheet-title'); t.id = 'in2-title'; sh.el.setAttribute('aria-labelledby', t.id);
    if (had) (box.querySelector('[data-saved]') || sh.el).focus({ preventScroll: true });
  };
  off = onSyncChange((st) => { if (check === 'failed' && !st.busy && !st.error) check = ''; if (open) draw(); });
  const press = async (k) => {
    if (open || checking) return;
    pin = k === 'del' ? pin.slice(0, -1) : (pin + k).slice(0, 4);
    const dots = () => box.querySelectorAll('.pin-dots span').forEach((d, i) => d.classList.toggle('on', i < pin.length));
    dots();
    box.querySelector('[data-pinsay]').textContent = `${pin.length} of 4`;
    if (pin.length < 4) return;
    checking = true;
    const ok = await checkPin(pin);
    if (ok) cancelReset(); // the PIN is known after all
    checking = false; pin = '';
    if (ok) { open = true; draw(); sh.el.scrollTop = 0; } else { dots(); toast('That PIN isn’t right.'); }
  };
  const typed = (e) => { if (open || e.ctrlKey || e.metaKey) return; if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); };
  document.addEventListener('keydown', typed);
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.pk) return press(b.dataset.pk);
    if ('sync' in b.dataset) { sh.close(); onLeave?.(); go?.('grownups', { tab: 'family', save: true }); return; }
    if ('again' in b.dataset) { check = ''; proofs = {}; draw(); return; }
    if (b.dataset.code) {
      const id = b.dataset.code, code = codeFor(id);
      if (!code) return;
      try { await navigator.clipboard.writeText(code); } catch { showCode(code); }
      copied.add(id); held[id] = sigOf(id);
      draw();
    } else if (b.dataset.saved) {
      const id = b.dataset.saved;
      set(SAVED, JSON.stringify({ ...backups(), [id]: held[id] }));
      copied.delete(id);
      if (held[id] !== sigOf(id)) toast('There’s newer progress now. Copy the code again.');
      draw();
    }
  });
  const held = {}; // what each copied code holds
  return sh;
}

const sigOf = (id) => backupSig(allProfiles().find((p) => p.id === id) || {});
// store.js makes a backup code for the active trainer: switch over and right back.
function codeFor(id) {
  const now = active()?.id;
  if (!allProfiles().some((p) => p.id === id)) return null;
  switchProfile(id);
  try { return exportBackup(); } finally { if (now) switchProfile(now); }
}
const showCode = (code) => sheet(`<h2>Backup code</h2><p>Copy all of this text and save it somewhere safe.</p><textarea class="field code" readonly>${code}</textarea><div class="sheet-actions"><button class="btn-chunky" data-close>Done</button></div>`);
