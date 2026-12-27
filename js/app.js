import { active, allProfiles } from './core/store.js';
import { setSound, sfx, unlock } from './core/sound.js';
import { stop as stopVoice } from './core/voice.js';
import { renderWelcome, renderNewTrainer, renderMeetPartner } from './ui/onboarding.js';
import { renderHome } from './ui/home.js';
import { SAIL_MS } from './ui/map.js'; // how long the ferry's trip takes
import { renderPlay } from './ui/play.js';
import { renderKaidex } from './ui/kaidex.js';
import { renderGrownups } from './ui/grownups.js';
import { renderBattle } from './ui/battle.js';
import { renderTrainer } from './ui/trainer.js';
import { renderTower } from './ui/tower.js'; // Hundred Tower hook
import { renderLightning } from './ui/lightning.js'; // [systems] Lightning Round
import { coopName } from './core/coop.js'; import { renderCoop } from './ui/coop.js'; import { renderCoopCatch } from './ui/coopCatch.js'; import { renderCoopRush } from './ui/coopRush.js'; // Times Two
import { renderDuo, joinPage, inRoom } from './ui/duo.js'; import { takeJoin, duoOn } from './core/duo.js'; // two-device play
import { renderNozomi, renderNozomiSwim } from './ui/nozomi.js'; import { SWIM } from './core/nozomi.js'; // Nozomi's Swim Lessons
import { renderMossy } from './ui/mossy.js'; import { maybeFlicker } from './ui/glitch.js'; // Mossyshark and Glitcher
import { renderIslet } from './ui/islet.js'; import { renderIsle } from './ui/isle.js'; import { renderIsleRun } from './ui/isleRun.js'; import { ISLE } from './core/isle.js'; // the Isle of X
import { VERSION, CHANGELOG } from './data/changelog.js';
import { startAutoSync, completeLinkSignIn, syncNow } from './core/sync.js';
import { autoSendReports } from './core/mailer.js';
import { startOutbox } from './core/outbox.js';
import { startOffline } from './core/offline.js';
import { startOfflineUI, afterScreen } from './ui/offline.js';
import { trainerPNG } from './ui/reportPanel.js';
import { toast, soundIcon, kindError, reducedMotion } from './ui/dom.js';
import { coachEnd } from './ui/coach.js';
import { openTime } from './core/actions.js';
import { stopMusic, startMusic, musicFor, landMusic } from './core/music.js';
import { save, touch, setSetting, landWatch } from './core/store.js';
import { tellStory, divLesson, storyOpen } from './ui/story.js'; import { papaSoon } from './ui/papaJoin.js'; import { needsDivLesson } from './core/legends.js'; import { currentLand, landOfKey, regionByKey } from './core/lands.js'; // Dividia's story
import { startUpdates, justUpdated, unsaved } from './core/update.js';
import './ui/install.js'; // listens for Chrome's install prompt from the start
import { welcomeDue, welcomeOpen, openWelcome2, freshDue, openFresh, newsWaiting } from './ui/welcome2.js'; // the 2.0 welcome, once; must load before justUpdated() runs
import { startAnalytics } from './core/analytics.js'; // anonymous usage counts (off switch in Grown-ups)
import { maybeAskRating } from './ui/feedback.js';
import { noteClassVisit } from './core/classBeta.js';
import { NAMES } from './core/welcome2.js';
import { SAVE_NAME } from './core/names.js';
import { startSaveNotice, drawSaveNotice } from './ui/saveNotice.js'; // new progress can't be saved, or a save couldn't be read

const SCREENS = {
  welcome: renderWelcome,
  newTrainer: renderNewTrainer,
  meetPartner: renderMeetPartner,
  home: renderHome,
  play: renderPlay,
  kaidex: renderKaidex,
  grownups: renderGrownups,
  battle: renderBattle,
  trainer: renderTrainer,
  tower: renderTower, // Hundred Tower hook
  lightning: renderLightning, // [systems] Lightning Round
  coop: renderCoop, coopCatch: renderCoopCatch, coopRush: renderCoopRush, // Times Two
  coopDuo: renderDuo, // Times Two on two devices: codes and joining
  nozomi: renderNozomi, nozomiSwim: renderNozomiSwim, // Nozomi's Swim Lessons
  mossy: renderMossy, // Mossyshark comes up beside the ship
  isle: renderIsle, isleRun: renderIsleRun, // the Isle of X
  islet: renderIslet, // the little islands far out at sea
};

const NEEDS_PROFILE = new Set(['home', 'play', 'kaidex', 'grownups', 'meetPartner', 'battle', 'trainer', 'lightning', 'tower', 'coop', 'coopCatch', 'coopRush', 'coopDuo', 'isle', 'isleRun', 'nozomi', 'nozomiSwim', 'mossy', 'islet']); // [systems] + lightning, tower; Times Two

// The story of Dividia waits for the map to arrive, or for Home to settle.
let storyTimer = 0;
const storySoon = (ms) => { clearTimeout(storyTimer); storyTimer = setTimeout(tellStory, ms); };
landWatch.push(() => storySoon(ferryTap > 0 && performance.now() - ferryTap < 500 && !reducedMotion() ? SAIL_MS + 250 : 1650)); // after the S.S. Equals has crossed on the map (SAIL_MS), or a moment after a rowboat lands
// The music goes to the new land too: a quick change for a tab or a swipe, a slow one
// (and a toot from the ship) for a trip on the ferry. The tap is seen here first,
// before Home moves the trainer.
let ferryTap = 0;
document.addEventListener('click', (e) => { ferryTap = e.target.closest?.('[data-ferry]') ? performance.now() : 0; }, true);
window.addEventListener('kaimon:ferry', () => { ferryTap = performance.now(); }); // the ship really leaves (after the fare card, or straight away)
landWatch.push((land) => {
  const ferry = ferryTap > 0 && performance.now() - ferryTap < 500;
  if (ferry) sfx.ferry();
  landMusic(land, { ferry: ferry && !reducedMotion() }); // no trip to watch with Reduce Motion
});

// The code from a join link, taken off the address before anything else looks at it.
let joinCode = null;
try {
  const j = takeJoin(location.search);
  if (j.rest !== location.search) history.replaceState(history.state, '', location.pathname + j.rest + location.hash);
  joinCode = j.code;
} catch { /* a strange address never blocks the game */ }

let navCount = 0;
// Back from a screen opened from Home lands on the same spot of Home, not the top.
// (Battles keep their own spot; see keepPlace in home.js.)
const FROM_HOME = new Set(['kaidex', 'trainer', 'grownups', 'play']);
let homePlace = null; // { to, y }
function go(name, params = {}) {
  // Dividia: one short lesson before the very first division round.
  if (name === 'play' && active()?.tips?.first && !params.guide && !params.ask && !params.focus && (params.table ? landOfKey(params.table) : currentLand(active())) === 'div' && needsDivLesson(active())) {
    if (!storyOpen()) divLesson(active()).then(() => go(name, params));
    return;
  }
  // The 2.0 welcome comes first, before Home, so nothing on Home can pop up over it.
  if (name === 'home' && !params.guide && welcomeDue(active())) {
    if (!welcomeOpen()) openWelcome2(active(), go, { onSkip: () => go('home', params) });
    return;
  }
  if (name === 'home' && !params.guide && freshDue(active())) { // already on 2.0: one card with what 2.1 added
    if (!welcomeOpen()) openFresh(active(), go, { onSkip: () => go('home', params) });
    return;
  }
  // A join link (?join=KX7M2P): the first time a trainer gets Home, go to that code instead.
  // A brand-new trainer goes there before the guided first game: the friend is waiting.
  if ((name === 'home' || (name === 'play' && params.guide)) && joinCode && active()?.starter) {
    const code = joinCode; joinCode = null;
    if (duoOn()) return go('coopDuo', { step: 'join', code });
    setTimeout(() => toast('Two-device play is off on this device, so your friend’s link can’t open. A grown-up can turn it on in Grown-ups.', 6500), 900);
  }
  if (joinCode && duoOn() && (name === 'newTrainer' || name === 'meetPartner')) params = { ...params, join: true };
  const from = document.body.dataset.screen;
  const fromY = window.scrollY || 0;
  if (from === 'home' && FROM_HOME.has(name)) homePlace = { to: name, y: fromY };
  const backTo = name === 'home' && homePlace && homePlace.to === from && !params.celebrate && !params.guide ? homePlace.y : null;
  if (name !== homePlace?.to) homePlace = null;
  stopVoice();
  coachEnd(); // Teacher K's coach marks belong to the screen they were shown on
  if (NEEDS_PROFILE.has(name) && !active()) name = 'welcome';
  // Fresh element per screen so old listeners go away.
  const old = document.getElementById('app');
  const root = old.cloneNode(false);
  old.replaceWith(root);
  root.dataset.screen = name;
  document.body.dataset.screen = name;
  document.body.dataset.nav = String(++navCount); // sheets only put the scroll back on the screen they opened on
  root.removeAttribute('style');
  const p = active();
  if (p) setSound(p.settings.sound);
  const place = name === 'play' && params.table && !params.guide ? regionByKey(params.table) : null; // the one place this round is in, if it is in one
  musicFor(name, p?.settings.music !== false, { land: params.guide ? 'mul' : place?.land || currentLand(p), kind: params.kind, type: place?.type }); // every place has its own flavor
  SCREENS[name](root, go, params);
  // A quick fade-and-rise between screens (none with Reduce Motion).
  root.firstElementChild?.classList.add('screen-in');
  nameScreen(root, name);
  window.scrollTo(0, 0);
  if (backTo) { window.scrollTo(0, backTo); requestAnimationFrame(() => { if (document.body.dataset.nav === String(navCount) && Math.abs(window.scrollY - backTo) > 1) window.scrollTo(0, backTo); }); }
  if (name === 'home' && !params.guide) { storySoon(700); papaSoon(); }
  if (name === 'home') maybeAskRating(); // gentle one-time Rate the game, after a happy moment
  maybeFlicker(name); // Glitcher, at the edge of the screen, now and then
  drawSaveNotice();
  afterScreen(name, root); // offline chip, storage protection, a waiting "Back online" note
  // The title screen is one fixed screen: no rubber-band scrolling on iPhone.
  document.documentElement.classList.toggle('lock-screen', name === 'welcome');
}
// Each screen has a name: in the browser tab, and as a heading screen readers land on.
const SCREEN_NAMES = { welcome: '', islet: 'A little island', newTrainer: 'New trainer', meetPartner: 'Meet your Buddy', home: 'Home', play: 'Practice', kaidex: 'Kaidex', grownups: 'Grown-ups', battle: 'Battle', trainer: 'Trainer', lightning: 'Lightning Round', tower: 'The Hundred Tower', coop: 'Times Two', coopCatch: 'Catch Party', coopRush: 'Gym Rush', coopDuo: 'Two devices', isle: ISLE.name, isleRun: ISLE.cave, nozomi: SWIM.name, nozomiSwim: SWIM.name, mossy: 'At sea' };
let firstScreen = true;
function nameScreen(root, name) {
  const label = name === 'coop' ? coopName(currentLand(active())) : SCREEN_NAMES[name] || '';
  document.title = label ? `${label} · ${NAMES.now}` : NAMES.now;
  let h1 = root.querySelector('h1');
  if (!h1 && label) {
    h1 = document.createElement('h1');
    h1.className = 'sr';
    h1.textContent = label;
    (root.querySelector('.screen') || root).prepend(h1);
  }
  // After a screen change, focus starts at the top of the new screen (not on the first load).
  if (h1 && !firstScreen) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); }
  firstScreen = false;
}
// Images fade in as they arrive instead of popping in.
document.addEventListener('load', (e) => { const t = e.target; if (t.tagName === 'IMG') t.classList.add('ld'); }, true);
// iOS can still nudge a fixed page; stop drags on the title screen unless they're inside a sheet.
// The same while a sheet (like the Menu) is open: only the sheet itself scrolls.
document.addEventListener('touchmove', (e) => {
  const html = document.documentElement;
  if (html.classList.contains('sheet-open')) {
    const sh = e.target.closest?.('.sheet');
    if (sh && sh.scrollHeight > sh.clientHeight + 1) return;
    if (sh) for (let el = e.target; el && el !== sh; el = el.parentElement) {
      if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return;
      if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return; // swipe decks
    }
    e.preventDefault();
    return;
  }
  if (!html.classList.contains('lock-screen')) return;
  if (e.target.closest?.('.sheet, .overlay, .fs-sheet, input, textarea')) return;
  for (let el = e.target; el && el !== document.body; el = el.parentElement) {
    if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return;
    if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return;
  }
  e.preventDefault();
}, { passive: false });

// A class link on a brand-new device: a one-time Beta note on the title screen.
try { noteClassVisit(location.href, allProfiles().length > 0); } catch { /* never block the game */ }
try { startAnalytics(); } catch { /* usage counts never block the game */ } // also takes ?ref= off the address bar

// Offline play: online/offline state, saving pictures for offline, the offline chip.
startOffline();
startOfflineUI();

startSaveNotice(go);

// Several trainers on one device: start on "Who's playing?". One trainer: straight in.
const firstUp = () => go(!active() || allProfiles().length > 1 ? 'welcome' : (active().starter ? 'home' : 'meetPartner'));
if (joinCode && duoOn() && !allProfiles().length) joinPage(document.getElementById('app'), joinCode, () => go('newTrainer')); // no trainers in this browser
else firstUp();
completeLinkSignIn().then((email) => { if (email) { toast(`Signed in. ${SAVE_NAME} is on.`); if (!active() || allProfiles().length > 1) go('welcome'); } }).catch((e) => toast(kindError(e)));
startAutoSync();

// Weekly report emails: once a week, when the app opens, send last week's report
// for trainers whose grown-ups turned it on. Does nothing until the sender is set up.
let reportRun = null;
function sendWeeklyReports() {
  if (reportRun) return;
  reportRun = autoSendReports({ imageFor: (p) => trainerPNG(p), syncFirst: syncNow })
    .then((out) => { if (out.some((x) => x.sent || x.dup) && active()) syncNow(); })
    .catch(() => {})
    .finally(() => { reportRun = null; });
}
setTimeout(sendWeeklyReports, 5000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(sendWeeklyReports, 3000); });
// A device left open across Sunday morning still sends on time.
setInterval(() => { if (document.visibilityState === 'visible') sendWeeklyReports(); }, 20 * 60 * 1000);
// Email invites, feedback notes and ratings tried with no internet wait in the
// outbox on this device and go out by themselves once back online.
startOutbox();
window.addEventListener('online', () => setTimeout(sendWeeklyReports, 3000));

// Sound button in the top bars (home, practice, battles).
document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-sound]');
  const p = active();
  if (!btn || !p) return;
  setSetting(p, 'sound', !p.settings.sound);
  setSound(p.settings.sound);
  unlock();
  btn.classList.toggle('off', !p.settings.sound);
  btn.setAttribute('aria-pressed', p.settings.sound);
  btn.setAttribute('aria-label', 'Sound ' + (p.settings.sound ? 'on' : 'off'));
  btn.innerHTML = soundIcon(p.settings.sound);
  if (p.settings.sound) sfx.correct(); else stopMusic(0.1);
  if (p.settings.sound && p.settings.music !== false && document.querySelector('.battle .intro') === null && document.getElementById('app')?.dataset.screen === 'battle' && !document.querySelector('.overlay.result')) startMusic();
  toast(p.settings.sound ? 'Sound on' : 'Sound off', 1400);
});

// Offline support and updates. Updates install by themselves between rounds;
// during a round, a bar offers to update.
startUpdates({
  isBusy: () => inRoom() || ['play', 'battle', 'lightning', 'coopCatch', 'coopRush', 'isleRun', 'nozomiSwim', 'mossy', 'islet'].includes(document.getElementById('app')?.dataset.screen), // [systems] + lightning
  showBar: (apply) => {
    if (document.querySelector('.update-bar')) return;
    const bar = document.createElement('div');
    bar.className = 'update-bar';
    bar.innerHTML = '<span>A new version of Kaimon is ready.</span><button class="btn-chunky btn-primary">Update</button>';
    bar.querySelector('button').addEventListener('click', () => { if (unsaved()) toast('New progress can’t be saved right now, so the update waits.', 3600); else apply(); });
    document.body.appendChild(bar);
  },
});
const prevVersion = justUpdated();
// A quiet release (quiet: true in the changelog) updates without the toast.
if (prevVersion && !welcomeOpen() && !newsWaiting() && !CHANGELOG.find((c) => c.version === VERSION)?.quiet) setTimeout(() => toast('Updated to v' + VERSION + '. See What\u2019s new in Grown-ups.', 3600), 600);

// Time in the app for the grown-ups' Play time panel. Counted only while the app
// is on screen and a trainer is active. Flushed about once a minute.
let since = document.visibilityState === 'visible' ? Date.now() : 0;
let who = active()?.id || null;
function flushTime() {
  const p = active();
  if (since && p && p.id === who) {
    const ms = Date.now() - since;
    if (ms >= 5000) { openTime(p, Math.min(ms, 10 * 60 * 1000)); save(); }
  }
  since = document.visibilityState === 'visible' ? Date.now() : 0;
  who = active()?.id || null;
}
document.addEventListener('visibilitychange', flushTime);
window.addEventListener('pagehide', flushTime);
setInterval(flushTime, 60 * 1000);

console.info(`${NAMES.now} v` + VERSION);
