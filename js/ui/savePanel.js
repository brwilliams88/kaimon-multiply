// Grown-ups: saving progress with an email (its name is in core/names.js). Four faces, one
// at a time: type an email, type the code, pick who to save, and saved. It leads the
// Progress and Family tabs while a trainer on this device is not saved.
// The rules are in core/familySave.js, the saving itself in core/sync.js.
import { allProfiles, setSetting } from '../core/store.js';
import { status, requestCode, verifyCode, signOut, syncNow, leaveFamily, onSyncChange, ensureUpdates, setUpdates } from '../core/sync.js';
import { toSave, realProgress, saveTrainers, setGuest, isGuest, stopAsking, askedOff, wentUp } from '../core/familySave.js';
import { cleanEmail, invite, senderReady } from '../core/mailer.js';
import { thisWeek } from '../core/report.js';
import { onlyHere } from '../core/onlyHere.js';
import { trainerSafety, listNames, lossText } from '../core/welcome2.js';
import { sampleHTML } from './reportSample.js';
import { SAVE_BTN, SAVE_LINE, SAVE_NAME, SIGN_IN_LINE } from '../core/names.js';
import { SHORT_TEXT } from '../core/urls.js';
import { isOnline, onOfflineChange } from '../core/offline.js';
import { dexCounts } from '../core/game.js';
import { uiImg, iconImg } from '../core/assets.js';
import { avatarSVG, trainerLook } from './avatars.js';
import { pendingNote } from './offline.js';
import { sfx } from '../core/sound.js';
import { esc, on, toast, kindError, busy, cleanCode, codeOk } from './dom.js';

// ---------- what this visit remembers ----------
// A grown-up leaves the game to read the email, and a phone may close the game meanwhile:
// the email and the two boxes wait here for a while, on this device only.
const KEY = 'kaimon.savePending', KEEP = 30 * 60000;
const kept = (() => { try { const x = JSON.parse(localStorage.getItem(KEY)); return x && Date.now() - x.at < KEEP ? x : null; } catch { return null; } })();
const S = { email: kept?.email || '', report: kept?.report ?? true, news: kept?.news ?? true, ticks: {}, only: null, pick: false, result: null, mail: {}, newsOn: true };
const keep = () => { try { if (S.email) localStorage.setItem(KEY, JSON.stringify({ email: S.email, report: S.report, news: S.news, at: Date.now() })); else localStorage.removeItem(KEY); } catch { /* private mode */ } };

// Should the panel come first? Until everyone who plays here is saved, or left out on purpose.
export const saveLeads = () => (status().signedIn ? toSave().some(realProgress) : toSave().length > 0 || allProfiles().some((p) => p.family));
// A fresh visit to Grown-ups starts without the last visit's "Saved" news.
export function freshSaveVisit() { S.result = null; S.pick = false; S.ticks = {}; S.only = null; }

// ---------- pictures ----------
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 10 17.5 19 7" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// The three reasons. Also on the card in the 2.0 welcome.
export const reasonsHTML = () => `<ul class="sv-why">
  <li>${iconImg('shield', 50, 'sv-ic')}<span><b>Never lost</b><small>New phone, cleared browser or lost tablet? Restore it from the cloud.</small></span></li>
  <li>${iconImg('devices', 50, 'sv-ic')}<span><b>Play anywhere</b><small>Pick up on any phone, tablet or computer.</small></span></li>
  <li>${iconImg('report-mail', 50, 'sv-ic')}<span><b>A weekly report for you</b><small>What they practiced, what’s getting stronger and what to work on next, in multiplying and dividing.</small></span></li>
</ul>`;

const has = (p) => { const n = dexCounts(p).caught, a = p.stats.answers; return `${n} Kaimon · ${a.toLocaleString('en-US')} card${a === 1 ? '' : 's'} answered`; };
const face = (p) => `<span class="sv-face" aria-hidden="true">${avatarSVG(trainerLook(p))}</span>`;
const box = (key, on, label) => `<label class="sv-box"><input type="checkbox" data-sv-want="${key}" ${on ? 'checked' : ''}><i aria-hidden="true">${CHECK}</i><span>${label}</span></label>`;
const reportBox = () => box('report', S.report, 'Email me a weekly report for each trainer<small>A 30-second read, only for weeks with play</small>');
const steps = (n) => `<p class="sv-steps" aria-label="Step ${n} of 2">${['Your email', 'The code'].map((t, i) => `<span class="${i + 1 === n ? 'on' : i + 1 < n ? 'done' : ''}"><i>${i + 1 < n ? CHECK : i + 1}</i>${t}</span>`).join('')}</p>`;
const top = (img, tone, title, line) => `<header class="sv-top ${tone}">${uiImg(img, 'sv-kaizo')}<div><p class="sv-tag">${iconImg('save-cloud', 28)}${SAVE_NAME}<span>${SAVE_LINE}</span></p><h2>${title}</h2>${line ? `<p>${line}</p>` : ''}</div></header>`;

const picks = () => allProfiles().filter((p) => !p.family);
// Nothing in a trainer says it belongs to a visiting friend, so the panel asks (see the line above the list).
const ticked = (p) => S.ticks[p.id] ?? (S.only ? p.id === S.only : realProgress(p) && !isGuest(p));
// The heading names exactly the trainers that are ticked.
const saveTitle = (none) => { const l = picks().filter(ticked); return l.length ? `Back up ${esc(listNames(l.map((p) => p.name)))}’s progress` : none; };

// brief: from "Forgot the parent PIN?". The same email box, the same two boxes and the same
// button, with the rest of the panel tucked under them.
function emailHTML(brief = false) {
  const list = toSave();
  const back = !list.length && allProfiles().some((p) => p.family);
  const head = back ? top('kaizo-wave', '', 'Sign in to keep backing up', 'This device is signed out, so new play is saved on this device only. Use the same email as before.')
    : top('kaizo-hint', '', saveTitle('Back up your family’s progress'), list.length ? 'It’s saved on this device only. If the browser is cleared, the app is removed or the device is lost, it’s gone.' : 'With a grown-up’s email. It’s free.');
  const email = `<label class="sv-label" for="sv-email">A grown-up’s email</label>
        <input class="field" id="sv-email" type="email" inputmode="email" autocomplete="email" maxlength="254" placeholder="you@example.com" data-email>`;
  const use = '<p class="sv-fine">We use it to sign you in, back up your family’s progress and send the weekly report. We never share or sell it. Turn emails off any time in Grown-ups. <a href="privacy.html" target="_blank" rel="noopener">Privacy</a></p>';
  const news = () => box('news', S.news, 'Email me Kaimon news and updates');
  const go = `<button class="btn-chunky btn-primary btn-xl sv-go" data-send>${SAVE_BTN}</button>
        <p class="sv-fine sv-center">We’ll email you a 6-digit code. No password. Backed up before? Use the same email.</p>`;
  if (brief) return `<div class="sv-body sv-brief">
      <form class="sv-form" data-sv-form novalidate>${email}${back ? '' : reportBox() + news()}${go}${use}</form>
      <details class="sv-more"><summary>What is ${SAVE_NAME}?</summary>${head}${back ? '' : reasonsHTML() + sampleHTML()}</details>
    </div>`;
  return `${head}
    <div class="sv-body">
      ${back ? '' : reasonsHTML()}
      <form class="sv-form" data-sv-form novalidate>
        ${steps(1)}
        ${email}
        ${use}
        ${back ? '' : reportBox() + sampleHTML() + news()}
        ${go}
      </form>
      ${list.some((p) => realProgress(p) && !askedOff(p)) ? '<button class="link-btn sv-quiet" data-sv-never>Don’t ask again</button>' : ''}
    </div>`;
}

const codeHTML = () => `${top('kaizo-search', '', 'Check your email', `We sent a 6-digit code to <b class="sv-mail">${esc(S.email)}</b>. It can take a minute. Not there? Look in Spam.`)}
    <div class="sv-body"><form class="sv-form" data-sv-form novalidate>
      ${steps(2)}
      <label class="sv-label" for="sv-code">Type the code</label>
      <input class="field code-field sv-code" id="sv-code" inputmode="numeric" autocomplete="one-time-code" maxlength="12" placeholder="······" data-code>
      <button class="btn-chunky btn-primary btn-xl sv-go" data-verify>Next</button>
      <div class="sv-links"><button type="button" class="link-btn" data-resend>Send a new code</button><button type="button" class="link-btn" data-change>Use a different email</button></div>
    </form></div>`;

const saveLabel = () => { const l = picks().filter(ticked).map((p) => p.name); return l.length ? `Back up ${esc(l.length < 4 ? listNames(l) : `${l.length} trainers`)}` : 'Pick a trainer'; };
function pickHTML() {
  const mine = new Set(allProfiles().filter((p) => p.family).map((p) => p.name.trim().toLowerCase()));
  return `${top('kaizo-map', '', saveTitle('Who should we back up?'), `You’re signed in as <b class="sv-mail">${esc(status().email)}</b>.`)}
    <div class="sv-body"><form class="sv-form" data-sv-form novalidate>
      <p class="sv-friend">A friend’s trainer on this device? Untick it.</p>
      <div class="sv-list">${picks().map((p) => `<label class="sv-who sv-pick">${face(p)}<span class="sv-name"><b>${esc(p.name)}</b><small>${has(p)}${mine.has(p.name.trim().toLowerCase()) ? '. Another one with this name is already backed up. Both are kept.' : ''}</small></span><input type="checkbox" data-sv-pick="${esc(p.id)}" ${ticked(p) ? 'checked' : ''} aria-label="Back up ${esc(p.name)}"><i aria-hidden="true">${CHECK}</i></label>`).join('')}</div>
      ${reportBox()}
      <button class="btn-chunky btn-primary btn-xl sv-go" data-sv-save ${picks().some(ticked) ? '' : 'disabled'}>${saveLabel()}</button>
      <button type="button" class="link-btn sv-quiet" data-sv-later>Not now</button>
    </form></div>`;
}

function reportRow(p, email) {
  const s = p.settings, to = s.reportTo || [], m = S.mail[p.id];
  const line = s.reportOn === undefined && S.report && S.result && !S.result.ok && !wentUp(p) ? 'Starts once the backup is done' : !s.reportOn ? 'Off' : !to.length ? 'Add an email under Weekly report'
    : `Sundays, to ${esc(to[0])}${to.length > 1 ? ` and ${to.length - 1} more` : ''}`;
  const more = !s.reportOn || !to.includes(cleanEmail(email)) ? '' : m === 'stopped' ? 'You stopped this email before, so it won’t come.' : m === 'invited' ? 'One more tap: open the email we just sent and tap Yes.' : m === 'unsent' ? 'The email didn’t go out. Tap Resend under Weekly report.' : '';
  return `<label class="sv-row"><span><b>Weekly report</b><small>${line}</small>${more ? `<small class="sv-todo">${more}</small>` : ''}</span><input type="checkbox" class="switch" data-sv-report="${esc(p.id)}" ${s.reportOn ? 'checked' : ''} aria-label="Weekly report for ${esc(p.name)}"></label>`;
}
function savedHTML() {
  const st = status(), all = allProfiles(), fam = all.filter((p) => p.family), rest = all.filter((p) => !p.family);
  const waits = fam.filter((p) => !wentUp(p, st)), safe = fam.length < 3 ? `${esc(listNames(fam.map((p) => p.name)))}’s progress is safe.` : `All ${fam.length} trainers are safe.`;
  const marks = onlyHere(), fresh = S.result;
  const at = st.lastSync ? new Date(st.lastSync).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
  const note = (p) => { const t = trainerSafety(p, st, { marks }); return ['marked', 'stamps'].includes(t.why) ? `<small class="sv-todo">${esc(lossText({ ...t, friends: [] }))}</small>` : ''; };
  const head = !fam.length ? top('kaizo-wave', '', 'You’re signed in', 'No trainers are backed up with this email yet.')
    : waits.length ? top('kaizo-think', 'wait', 'Almost backed up', st.busy ? 'Sending the newest play now...' : `${esc(listNames(waits.map((p) => p.name)))} still ha${waits.length > 1 ? 've' : 's'} play to send. Keep the game open with internet, and it goes by itself.`)
    : top('kaizo-cheer', 'ok', fresh ? `Backed up! ${safe}` : `${SAVE_NAME} on`, fresh ? 'From now on it backs up by itself.' : safe);
  return `${head}
    <div class="sv-body">
      <p class="sv-with">${iconImg(fam.length && !waits.length ? 'cloud-check' : 'cloud-warning', 50, 'sv-ic')}<span>Backed up with <b class="sv-mail">${esc(st.email)}</b><small>${st.busy ? 'Looking for changes...' : at ? `Last backup ${at}` : 'No backup yet'}</small></span>${waits.length && !st.busy ? `<button class="btn-chunky btn-sm" data-syncnow ${isOnline() ? '' : 'disabled'}>Try again</button>` : ''}</p>
      ${pendingNote() ? `<p class="sync-wait" data-syncwait>${esc(pendingNote())}</p>` : st.error && isOnline() ? `<p class="sync-wait">${esc(kindError(st.error))}</p>` : ''}
      <div class="sv-list">
        ${fam.map((p) => `<div class="sv-who sv-in"><div class="sv-line">${face(p)}<span class="sv-name"><b>${esc(p.name)}</b><small>${has(p)}</small>${note(p)}</span><span class="sv-badge${wentUp(p, st) ? '' : ' wait'}">${wentUp(p, st) ? CHECK + 'Backed up' : 'Sending'}</span></div>${senderReady() ? reportRow(p, st.email) : ''}</div>`).join('')}
        ${rest.map((p) => `<div class="sv-who sv-out"><div class="sv-line">${face(p)}<span class="sv-name"><b>${esc(p.name)}</b><small class="sv-only">${iconImg('cloud-warning', 28, '', true)}On this device only</small></span><button class="btn-chunky btn-sm" data-sv-add="${esc(p.id)}" aria-label="Back up ${esc(p.name)}">Back up</button></div></div>`).join('')}
      </div>
      <label class="sv-row sv-news"><span><b>News emails</b><small>What’s new in Kaimon, now and then</small></span><input type="checkbox" class="switch" data-newsrow ${S.newsOn ? 'checked' : ''} aria-label="News emails"></label>
      <p class="sv-tip">${iconImg('devices', 50, 'sv-ic', true)}<span><b>On another phone or computer</b><small>Open ${SHORT_TEXT}, tap <b>${SIGN_IN_LINE}</b> and use this same email.</small></span></p>
      <details class="sv-more"><summary>More choices</summary>
        ${fam.map((p) => `<div class="row"><span>${esc(p.name)}</span><button class="btn-chunky btn-sm" data-sv-leave="${esc(p.id)}">Stop backing up</button></div>`).join('')}
        <div class="btn-row"><button class="btn-chunky btn-sm" data-syncnow ${isOnline() ? '' : 'disabled'}>Back up now</button><button class="btn-chunky btn-sm" data-signout>Sign out on this device</button></div>
      </details>
    </div>`;
}
const html = (brief) => {
  const st = status();
  if (!st.signedIn) return S.email ? codeHTML() : emailHTML(brief);
  return picks().length && (S.pick || (!S.result && toSave().some(realProgress))) ? pickHTML() : savedHTML();
};

// On a private test copy: the real panel to look at, with its real words. None of the code
// that signs in, sends or saves is wired up here; a tap on a button only says so.
export const TEST_NOTE = 'Test copy: nothing is sent or saved from here.';
export function showSavePanel(panel, { brief = false } = {}) {
  panel.innerHTML = `<p class="sv-test" role="note">${TEST_NOTE}</p>${html(brief)}`;
  panel.addEventListener('submit', (e) => { e.preventDefault(); toast(TEST_NOTE); });
  panel.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b && b.type !== 'submit') { e.preventDefault(); toast(TEST_NOTE); }
  });
}

// panel: the element to fill. redraw: draws all of Grown-ups again (tags and lists changed).
export function bindSavePanel(panel, { redraw, brief = false }) {
  const draw = () => {
    // Keep what was typed and what was open when the panel redraws (saving, going online).
    const old = { e: panel.querySelector('[data-email]')?.value, c: panel.querySelector('[data-code]')?.value, more: panel.querySelector('.sv-more')?.open };
    panel.innerHTML = html(brief);
    const em = panel.querySelector('[data-email]'), cd = panel.querySelector('[data-code]'), more = panel.querySelector('.sv-more');
    if (em && old.e) em.value = old.e;
    if (cd && old.c) cd.value = old.c;
    if (more && old.more) more.open = true;
  };
  draw();
  const typing = () => panel.contains(document.activeElement) && document.activeElement.matches('input:not([type=checkbox])');
  let work = 0; // while a button here is busy, only that button redraws
  const off = onSyncChange(() => { if (!panel.isConnected) off(); else if (!typing() && !work) draw(); });
  const offNet = onOfflineChange((kind) => { if (kind !== 'net') return; if (!panel.isConnected) offNet(); else if (!typing() && !work) draw(); });
  const doing = (btn, label, fn) => busy(btn, label, async () => { work++; try { await fn(); } finally { work--; } });
  const seeTop = () => { const y = panel.getBoundingClientRect().top; if (y < 0 || y > 200) panel.scrollIntoView({ block: 'start' }); };
  if (status().signedIn && isOnline()) ensureUpdates().then((v) => { if (v !== S.newsOn) { S.newsOn = v; if (panel.isConnected && !typing() && !work) draw(); } }).catch(() => {});

  const send = (email, btn) => doing(btn, 'Sending...', async () => {
    if (!isOnline()) return toast('No internet right now. Connect to get a code.');
    try {
      await requestCode(email);
      S.email = cleanEmail(email); keep(); draw(); seeTop();
      panel.querySelector('[data-code]')?.focus({ preventScroll: true });
      toast('Code sent. Check your email.');
    } catch (e) { toast(/rate|seconds/i.test(e.message) ? 'Please wait a minute before asking for another code.' : kindError(e)); }
  });
  const verify = (btn) => doing(btn, 'Checking...', async () => {
    const code = cleanCode(panel.querySelector('[data-code]').value);
    if (!codeOk(code)) return toast('Type the 6-digit code from the email.');
    try {
      await verifyCode(S.email, code);
      const news = S.news;
      S.email = ''; keep(); S.ticks = {}; S.result = null; S.mail = {};
      // A checked box signs up a new grown-up, but never undoes an earlier "no news".
      try { S.newsOn = news ? await ensureUpdates() : (await setUpdates(false), false); } catch { /* the switch stays as it was */ }
      document.activeElement?.blur?.();
      await syncNow();
      S.pick = picks().some((p) => realProgress(p) && !isGuest(p)); S.only = null;
      redraw();
    } catch (e) { toast(/expired|invalid/i.test(e.message) ? 'That code didn\u2019t work. It may have expired. Send a new one.' : kindError(e)); }
  });
  const save = (btn) => doing(btn, 'Backing up...', async () => {
    for (const p of picks()) if (!ticked(p) && S.ticks[p.id] === false) setGuest(p, true);
    const { ok, reports } = await saveTrainers(picks().filter(ticked).map((p) => p.id), { report: S.report });
    Object.assign(S.mail, reports);
    S.pick = false; S.ticks = {}; S.only = null; S.result = { ok };
    if (ok) sfx.win?.();
    redraw();
    document.querySelector('[data-syncpanel]')?.scrollIntoView({ block: 'start' });
  });
  on(panel, 'submit', '[data-sv-form]', (e) => {
    e.preventDefault();
    const go = panel.querySelector('.sv-go');
    if (!go || go.disabled) return;
    if (go.matches('[data-send]')) {
      const email = panel.querySelector('[data-email]').value;
      if (!/^\S+@\S+\.\S+$/.test(email.trim())) { toast('Type a grown-up\u2019s email first.'); panel.querySelector('[data-email]').focus(); return; }
      send(email, go);
    } else if (go.matches('[data-verify]')) verify(go);
    else save(go);
  });
  on(panel, 'change', '[data-sv-want]', (e, el) => { S[el.dataset.svWant] = el.checked; keep(); });
  on(panel, 'change', '[data-sv-pick]', (e, el) => {
    S.ticks[el.dataset.svPick] = el.checked;
    panel.querySelector('.sv-top h2').innerHTML = saveTitle('Who should we back up?');
    const go = panel.querySelector('[data-sv-save]');
    go.innerHTML = saveLabel(); go.disabled = !picks().some(ticked);
  });
  on(panel, 'click', '[data-resend]', (e, btn) => send(S.email, btn));
  on(panel, 'click', '[data-change]', () => { const was = S.email; S.email = ''; keep(); draw(); const i = panel.querySelector('[data-email]'); i.value = was; i.focus(); });
  on(panel, 'click', '[data-sv-later]', () => {
    for (const p of picks()) if (S.ticks[p.id] === false) setGuest(p, true);
    S.pick = false; S.ticks = {}; S.only = null; S.result = {}; redraw();
  });
  on(panel, 'click', '[data-sv-never]', () => { toSave().forEach(stopAsking); draw(); toast('Okay, we won\u2019t ask again. You can back up any time in Grown-ups.', 3200); });
  on(panel, 'click', '[data-sv-add]', (e, el) => { S.pick = true; S.ticks = {}; S.only = el.dataset.svAdd; draw(); seeTop(); });
  on(panel, 'click', '[data-syncnow]', (e, btn) => doing(btn, 'Backing up...', async () => { const ok = await syncNow(); toast(ok ? 'Backed up' : 'Couldn\u2019t back up right now. Check the internet.'); }).then(() => panel.isConnected && draw()));
  on(panel, 'click', '[data-signout]', () => { signOut(); S.result = null; redraw(); });
  on(panel, 'click', '[data-sv-leave]', (e, el) => {
    const p = allProfiles().find((x) => x.id === el.dataset.svLeave);
    if (!p?.family) return;
    leaveFamily(p); setGuest(p, true); S.result = {};
    toast(`${p.name} now stays on this device only.`);
    redraw();
  });
  on(panel, 'change', '[data-newsrow]', async (e, el) => {
    const want = el.checked;
    try { await setUpdates(want); S.newsOn = want; toast(want ? 'News emails on. Thanks!' : 'News emails off. Your email is off the list.'); }
    catch { el.checked = !want; toast('Couldn\u2019t reach the server. Check the internet and try again.'); }
  });
  on(panel, 'change', '[data-sv-report]', async (e, el) => {
    const p = allProfiles().find((x) => x.id === el.dataset.svReport), me = cleanEmail(status().email);
    if (!p) return;
    const first = el.checked && !(p.settings.reportTo || []).length;
    if (first) setSetting(p, 'reportTo', [me]);
    if (el.checked) setSetting(p, 'reportFrom', thisWeek()); // never mails an old week by surprise
    setSetting(p, 'reportOn', el.checked);
    syncNow();
    toast(el.checked ? `Weekly report on for ${p.name}` : `Weekly report off for ${p.name}`);
    if (first) { try { S.mail[p.id] = (await invite(p, me, { mine: true })).state; } catch { S.mail[p.id] = 'unsent'; } }
    if (panel.isConnected) redraw();
  });
}
