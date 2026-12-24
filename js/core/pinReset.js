// "Wait a day": a grown-up who forgot the parent PIN and uses no email can ask for a reset
// that is ready 24 hours later. Nothing is erased, and everyone who plays here can see it is
// waiting (ui/pinReset.js), so it can't happen quietly.
//
// One small record on this device only, never in a trainer, the log or a backup:
//   { at }    asked for, in ms    { done }  a new PIN was chosen, until Home has said so once
// The old PIN keeps working until the new one is chosen.
import { allProfiles, hasPin } from './store.js';
import { dayOffset } from './env.js';

const KEY = 'kaimon.pinReset', DAY = 86400000;
export const WAIT = DAY;
const read = () => { try { const x = JSON.parse(localStorage.getItem(KEY)); return x && typeof x === 'object' ? x : {}; } catch { return {}; } };
const drop = () => { try { localStorage.removeItem(KEY); } catch { /* private mode */ } };
// A test copy's "Pretend it is tomorrow" moves this clock. In the real game it is the device's.
export const clock = (now = Date.now()) => now + dayOffset() * DAY;

// { at, readyAt, ready }, or null when none is waiting.
export function resetWaiting(now = Date.now()) {
  const { at } = read();
  if (!(at > 0) || !hasPin()) return null;
  return { at, readyAt: at + WAIT, ready: clock(now) - at >= WAIT };
}

// Asking again keeps the first time. False when this device can't keep the record.
// The clock may have been set back, asked, and then put right again. So the wait never starts
// before the newest play on this device: put right or not, it lasts the full day. One answer
// saved under a clock far in the future must not make the wait endless, so the start is never more
// than a week past what the clock says now.
export function startReset(now = Date.now()) {
  if (resetWaiting(now)) return true;
  const known = allProfiles().map((p) => Math.max(+p.updatedAt || 0, ...Object.values(p.facts || {}).map((r) => +r?.last || +r?.lastMiss || 0)));
  try { localStorage.setItem(KEY, JSON.stringify({ at: Math.min(Math.max(clock(now), ...known), clock(now) + 7 * DAY) })); } catch { return false; }
  return true;
}
export const cancelReset = () => { if (read().at) drop(); };

// A new PIN was just chosen. It only says so on Home when a reset led to it.
export function finishReset(ready, now = Date.now()) {
  if (!ready) return cancelReset();
  try { localStorage.setItem(KEY, JSON.stringify({ done: clock(now) })); } catch { drop(); }
}
export const resetDone = () => (read().done > 0 ? read().done : null);
export const doneTold = () => { if (read().done) drop(); };

// "today at 3:05 PM", "tomorrow at 3:05 PM" or "on Dec 27 at 3:05 PM".
export function readyWords(readyAt, now = Date.now()) {
  const day = (t) => { const d = new Date(t); d.setHours(12, 0, 0, 0); return d.getTime(); };
  const n = Math.round((day(readyAt) - day(clock(now))) / DAY), d = new Date(readyAt);
  const at = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `${n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `on ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`} at ${at}`;
}
