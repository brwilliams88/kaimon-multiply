// Grown-ups on a private test copy: in place of family sync, a way to copy the
// family's progress here once. Nothing ever goes back (js/core/env.js).
import { requestCode, verifyCode, copyFamilyHere } from '../core/sync.js';
import { SAVE_NAME } from '../core/names.js';
import { esc, toast, kindError, busy, cleanCode, codeOk } from './dom.js';

export function previewPanel(box, onDone, go) {
  let email = '';
  const top = document.createElement('div'), more = document.createElement('div');
  box.append(top, more);
  // Ready-made trainers for trying late parts of the game. Loaded only here.
  import('./testPanel.js').then((m) => m.testPanel(more, go, onDone)).catch(() => { more.textContent = 'Test trainers did not load.'; });
  const draw = () => {
    top.innerHTML = `<h2>Private test copy</h2>
      <p class="note">This is a place to try new things. It never changes your family's real progress, sends no emails and counts nothing.</p>
      <div class="step"><div class="step-body">
        <p class="step-title">Copy my family's progress here</p>
        ${email ? `<p class="note sent-ok">Code sent to <strong>${esc(email)}</strong>. Type the code from the email here. Don't tap the button in it: that opens the real game.</p>
        <input class="field code-field" inputmode="numeric" autocomplete="one-time-code" maxlength="12" placeholder="Code" data-pcode>
        <div class="btn-row"><button class="btn-chunky btn-primary" data-pcopy>Copy it here</button><button class="link-btn" data-pback>Use a different email</button></div>`
    : `<p class="note">Type the email you use for ${SAVE_NAME}. It reads your trainers once and keeps a copy on this device. Trainers copied before start over from the real progress.</p>
        <input class="field" type="email" autocomplete="email" placeholder="Grown-up's email" data-pemail>
        <button class="btn-chunky btn-primary" data-psend>Email me a code</button>`}
      </div></div>`;
  };
  box.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (btn?.matches('[data-pback]')) { email = ''; draw(); }
    if (btn?.matches('[data-psend]')) {
      const v = box.querySelector('[data-pemail]').value.trim();
      if (!/^\S+@\S+\.\S+$/.test(v)) return toast('Type a grown-up\u2019s email first.');
      busy(btn, 'Sending...', async () => {
        try { await requestCode(v); email = v.toLowerCase(); draw(); } catch (err) { toast(/rate|seconds/i.test(err.message) ? 'Please wait a minute before asking for another code.' : /signup|not allowed/i.test(err.message) ? `Nothing is backed up with that email in ${SAVE_NAME}.` : kindError(err)); }
      });
    }
    if (btn?.matches('[data-pcopy]')) {
      const code = cleanCode(box.querySelector('[data-pcode]').value);
      if (!codeOk(code)) return toast('Type the code from the email.');
      busy(btn, 'Copying...', async () => {
        try {
          await verifyCode(email, code);
          const names = await copyFamilyHere();
          toast(names.length ? `Copied ${names.join(', ')}.` : 'No family trainers to copy yet.', 3200);
          onDone?.();
        } catch (err) { toast(/expired|invalid/i.test(err.message) ? 'That code didn\u2019t work. It may have expired. Send a new one.' : kindError(err), 3600); }
      });
    }
  });
  draw();
}
