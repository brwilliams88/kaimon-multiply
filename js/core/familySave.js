// Family Save, the rules with no screen: which trainers are not saved yet, when to say so,
// and the weekly report that comes with saving. Tested in tests/familysave.test.mjs.
//
// How progress itself is saved is in sync.js. What this file remembers stays in localStorage
// on this device and never syncs. The only synced settings it writes are the weekly report
// ones (reportOn, reportTo, reportFrom), once, when a grown-up saves a trainer.
import { backupSig, trainerSafety } from './welcome2.js';
import { onlyHere } from './onlyHere.js';
import { status, joinFamily, syncNow, onSyncChange } from './sync.js';
import { allProfiles, profileById, setSetting } from './store.js';
import { cleanEmail, invite } from './mailer.js';
import { thisWeek } from './report.js';

const DAY = 86400000;
export const ASK_GAP = 14 * DAY;

const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } };
const write = (k, v) => { try { if (Object.keys(v).length) localStorage.setItem(k, JSON.stringify(v)); else localStorage.removeItem(k); } catch { /* private mode */ } };

// ---------- not saved yet ----------
const COPIED = 'kaimon.backupCopied'; // { trainer id: what the copied code holds }
const SAVED = 'kaimon.backupSaved';   // the same, from the icon help, where a grown-up said it is kept (iconNotice.js)
const ASKS = 'kaimon.saveAsk';        // { trainer id: { at: last asked, off: 1 never again, guest: 1 left out on purpose } }

// Copying a code only quiets the reminders. The icon help still wants to hear "I saved it".
export const noteCopied = (p) => write(COPIED, { ...read(COPIED), [p.id]: backupSig(p) });

// Not in Family Save, and no backup code that holds everything up to now.
export function notSaved(p, { copied = read(COPIED), saved = read(SAVED) } = {}) {
  if (!p || p.family) return false;
  return [copied, saved].every((backups) => !trainerSafety(p, { signedIn: false }, { backups }).safe);
}

// Enough play that losing it would hurt: a badge, 3 days of play or 20 catches.
export function realProgress(p) {
  if (!p) return false;
  return Object.values(p.battles?.champs || {}).some((n) => n > 0)
    || (p.stats?.catches || 0) >= 20
    || Object.values(p.play || {}).filter((r) => (r.a || 0) > 0 || (r.ms || 0) > 0).length >= 3;
}

const askOf = (p) => read(ASKS)[p.id] || {};
const setAsk = (p, more) => { const all = read(ASKS); write(ASKS, { ...all, [p.id]: { ...all[p.id], ...more } }); };
// A trainer the grown-up left out on purpose, like a friend's. Nothing asks about them again.
export const isGuest = (p) => !!askOf(p).guest;
export const setGuest = (p, on) => setAsk(p, { guest: on ? 1 : 0 });
export const askedOff = (p) => !!askOf(p).off;
export const stopAsking = (p) => setAsk(p, { off: 1 });
export const noteAsked = (p, now = Date.now()) => setAsk(p, { at: now });

// The small chip on Home.
export const chipDue = (p) => notSaved(p) && realProgress(p) && !isGuest(p);
// Teacher K's card after a round, and the card in the 2.0 welcome: at most every 14 days.
// Never again once a trainer has been in Family Save, or a grown-up said to stop.
export function askDue(p, now = Date.now()) {
  if (!chipDue(p) || p.joined || askedOff(p)) return false;
  const at = askOf(p).at || 0;
  return !at || now - at >= ASK_GAP || at > now + DAY; // a clock that was set back doesn't hush it for years
}

// Trainers the Save panel leads with: not saved, and not left out on purpose.
export const toSave = () => allProfiles().filter((p) => notSaved(p) && !isGuest(p) && (p.stats?.answers || 0) > 0);

// ---------- the weekly report ----------
// What to set when a trainer is saved, or null to leave everything as it is. Only for a
// trainer whose report was never switched on or off and has nobody on its list.
export function defaultReport(p, email, want, now = Date.now()) {
  const s = p.settings || {}, to = cleanEmail(email);
  if (!want || !to || s.reportOn !== undefined || (s.reportTo || []).length) return null;
  return { reportOn: true, reportTo: [to], reportFrom: thisWeek(now) };
}

const REPORTS = 'kaimon.saveReport'; // { email, ids: trainers just saved whose report is still to be set }
let settling = null;
// A choice made on another device always wins, so nothing is set until a sync that began
// after the save has gone all the way up and down. An old lastSync proves nothing: the
// trainer may have been out of the family for weeks. Until then the list waits here.
// Returns { trainer id: 'confirmed' | 'invited' | 'queued' | 'stopped' | 'unsent' }.
export function settleReports() {
  if (settling) return settling;
  if (!read(REPORTS).ids) return Promise.resolve({});
  settling = (async () => {
    const out = {};
    await null; // sync.js says it is starting a moment before status() calls it busy
    const st = status();
    if (!st.signedIn || st.busy || st.error || !(await syncNow())) return out; // not busy: this one is new
    const due = read(REPORTS), mine = cleanEmail(status().email) === due.email;
    const list = (due.ids || []).map(profileById).filter((p) => p?.family);
    if (mine && !list.every((p) => wentUp(p))) return out;
    localStorage.removeItem(REPORTS);
    // Asked again now that the family's latest settings are in.
    const set = mine ? list.filter((p) => defaultReport(p, due.email, true)) : [];
    for (const p of set) for (const [k, v] of Object.entries(defaultReport(p, due.email, true)).reverse()) setSetting(p, k, v);
    if (set.length) syncNow();
    for (const p of set) {
      try { out[p.id] = (await invite(p, due.email, { mine: true })).state || 'invited'; } catch { out[p.id] = 'unsent'; }
    }
    return out;
  })().finally(() => { settling = null; });
  return settling;
}
onSyncChange((st) => { if (!st.busy && !saving) settleReports(); }); // a save that had no internet finishes later

// ---------- saving ----------
// Has everything of this trainer gone up?
export const wentUp = (p, st = status()) => !!p.family && st.signedIn && !p.outbox.length && !p.firstSnap && !!st.lastSync && !st.error;

let saving = false;
// Puts these trainers in Family Save and waits until they are really there.
// Returns { ok, reports }.
export async function saveTrainers(ids, { report }) {
  const list = ids.map(profileById).filter((p) => p && !p.family);
  saving = true;
  try {
    if (list.length) {
      // Trainers from an earlier save that is still waiting for the internet stay on the list.
      const mine = cleanEmail(status().email), was = read(REPORTS), waiting = was.email === mine ? was.ids || [] : [];
      const now = list.map((p) => p.id), ids = report ? [...new Set([...waiting, ...now])] : waiting.filter((id) => !now.includes(id));
      if (ids.length) write(REPORTS, { email: mine, ids }); else localStorage.removeItem(REPORTS);
    }
    for (const p of list) { setGuest(p, false); joinFamily(p); }
    // A sync that was already running doesn't have them all yet, so it may take another.
    for (let i = 0; i < 3 && (!i || !list.every((p) => wentUp(p))); i++) if (!(await syncNow())) break;
    return { ok: list.every((p) => wentUp(p)), reports: await settleReports() };
  } finally { saving = false; }
}
