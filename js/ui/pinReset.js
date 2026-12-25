// Forgot the parent PIN: two ways to a new one, and neither erases anything (rules in
// core/pinReset.js). A: back up with an email, the same start as in Grown-ups. B: wait a day,
// in plain sight.
import { sheet, toast, esc } from './dom.js';
import { iconImg } from '../core/assets.js';
import { IS_PREVIEW } from '../core/env.js';
import { sfx } from '../core/sound.js';
import { allProfiles, clearPin } from '../core/store.js';
import { status } from '../core/sync.js';
import { SAVE_BTN, SAVE_NAME } from '../core/names.js';
import { cancelReset, doneTold, readyWords, resetDone, resetWaiting, startReset } from '../core/pinReset.js';
import { bindSavePanel, showSavePanel, TEST_NOTE } from './savePanel.js';

const say = (done) => new Date(done).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });

// The two choices. known: this device's trainers are in Family Save already, so only an email
// that has a backup gets in (byCode, the sheet that has always done this).
//   onReset() a new PIN can be chosen now. onWait() the wait began.
export function forgotPinSheet({ byCode, onReset, onWait }) {
  const st = status(), known = st.signedIn || allProfiles().some((p) => p.family), wait = resetWaiting();
  const sh = sheet(`<h2>Forgot the parent PIN?</h2>
    <p class="pr-lead">There are two ways to set a new one. Nothing is lost.</p>
    <section class="pr-way"><h3>${iconImg('save-cloud', 40)}Use your email</h3>
      <p>${known ? `Your trainers are in ${SAVE_NAME}. We send a code to that email, and then you set a new PIN.` : `${SAVE_BTN} and set a new PIN. We send a code to that inbox. Nothing is lost.`}</p>
      <button class="btn-chunky btn-primary" data-pr="email">Use my email</button></section>
    <section class="pr-way"><h3>${iconImg('hourglass', 40)}No email? Wait a day</h3>
      <p>${wait ? `A reset was asked for. It will be ready ${readyWords(wait.readyAt)}.` : 'Ask now, and you can set a new PIN in 24 hours. Until then, Home says a reset was asked for, and anyone can cancel it.'}</p>
      ${wait ? '' : '<button class="btn-chunky" data-pr="wait">Start the 24 hours</button>'}</section>`, { cls: 'pr-sheet', x: true });
  sh.el.addEventListener('click', (e) => {
    const what = e.target.closest('[data-pr]')?.dataset.pr;
    if (!what) return;
    sfx.tap();
    if (what === 'wait') {
      if (!startReset()) return toast('This device could not keep the reset. Try again.');
      sh.close(); toast('The 24 hours have started.'); return onWait();
    }
    if (known && !IS_PREVIEW) { sh.close(); return byCode(); }
    const bar = sh.el.querySelector('.sheet-xbar'), panel = document.createElement('div');
    panel.className = 'panel sv sv-first pr-save';
    sh.el.innerHTML = `<h2 class="sheet-title">Use your email</h2><p class="pr-lead">${known ? 'Use the email your trainers are backed up with.' : `${SAVE_BTN} and set a new PIN. We send a code to that inbox. Nothing is lost.`}</p>`;
    if (bar) sh.el.prepend(bar);
    sh.el.append(panel); sh.el.scrollTop = 0;
    if (IS_PREVIEW) return showSavePanel(panel, { brief: true });
    // The code was right and this email is signed in: exactly how Family Save starts. Who to
    // back up is asked next, in Grown-ups, once the new PIN is set.
    bindSavePanel(panel, { brief: true, redraw: () => { if (!status().signedIn) return; clearPin(); cancelReset(); sh.close(); toast('Now choose a new PIN.'); onReset(); } });
  });
  return sh;
}
export { TEST_NOTE };

// On the PIN pad while a reset waits.
export function waitingHTML() {
  const w = resetWaiting();
  return w ? `<div class="pr-wait" role="status">${iconImg('hourglass', 40)}<p>A PIN reset was asked for. It will be ready ${esc(readyWords(w.readyAt))}.</p><button class="btn-chunky btn-sm" data-pin-cancel>Cancel the reset</button></div>` : '';
}

// A stray tap must not cost a grown-up another day, so cancelling always asks first. Keep
// waiting, or closing the sheet, changes nothing. onGone() runs once it is cancelled.
export const cancelHTML = (ready) => `<h2>Cancel the PIN reset?</h2>
    <p>${ready ? 'It is ready now. A new one would take 24 hours again.' : 'A new one would start the 24 hours again.'} The parent PIN stays the same.</p>
    <div class="sheet-actions"><button class="btn-chunky btn-primary" data-close>${ready ? 'Keep it' : 'Keep waiting'}</button><button class="btn-chunky" data-pin-gone>Cancel the reset</button></div>`;
export function askCancel(onGone) {
  if (!resetWaiting()) return onGone?.();
  const sh = sheet(cancelHTML(resetWaiting().ready));
  sh.el.querySelector('[data-pin-gone]').addEventListener('click', () => { cancelReset(); sh.close(); toast('The PIN reset is cancelled.'); onGone?.(); });
}

// Home's small notice: null, or { html, wire(root) }. The whole time a reset waits, and once
// after a new PIN was chosen that way.
export function pinResetNotice() {
  const w = resetWaiting(), done = w ? null : resetDone();
  if (!w && !done) return null;
  if (done) return { html: `<p class="pr-note" role="status">${iconImg('key', 32)}<span>The parent PIN was reset on ${esc(say(done))}.</span></p>`, wire: doneTold };
  return {
    html: w.ready ? `<div class="pr-note" role="status">${iconImg('key', 32)}<span>The parent PIN reset is ready. <b>Open Grown-ups to choose a new PIN.</b></span><button class="link-btn" data-pin-cancel>Cancel</button></div>`
      : `<button class="pr-note" data-pin-cancel>${iconImg('hourglass', 32)}<span>A parent PIN reset was asked for. <b>Tap to cancel.</b></span></button>`,
    wire(root, ask = askCancel) {
      root.querySelector('.home [data-pin-cancel]')?.addEventListener('click', () => { sfx.tap(); ask(() => root.querySelector('.pr-note')?.remove()); });
    },
  };
}
