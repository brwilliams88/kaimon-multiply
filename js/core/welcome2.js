// The 2.0 welcome, the parts with no screen: the names, who gets it, and what would be
// lost if the app were removed from this device. Tested in tests/welcome2.test.mjs.
// Nothing here is sent or synced. What it remembers stays in localStorage on this device.

import { SAVE_NAME } from './names.js';

// The game's name, in one place: every screen reads it from here (static pages and the
// email scripts spell it out). The welcome also says the old one.
export const NAMES = { now: 'Kaimon Math', was: 'Kaimon Multiply', short: 'Kaimon' };
export const SINCE = '2.0.0'; // the release the welcome is for

export const older = (a, b) => {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0);
  return false;
};

// ---------- who gets the welcome ----------
// Asked once, at the first start of 2.0 or later. prev is the version that last ran on this
// device (null: from before it was kept, or a new device). The trainers who had answered a
// card by then get the welcome. Trainers made later never do.
// Returns { due: [trainer ids] }, or null when there is nothing to remember.
export function planWelcome({ version, prev, saved, profiles }) {
  if (saved) return saved;
  if (older(version, SINCE) || (prev && !older(prev, SINCE))) return null;
  const due = profiles.filter((p) => (p.stats?.answers || 0) > 0).map((p) => p.id);
  return due.length ? { due } : null;
}

// The short card for 2.1: devices that already ran 2.0. One card, once per trainer. A trainer
// whose 2.0 welcome is still to come gets the same news inside it (newsCard) instead.
export const FRESH = '2.1.0';
export function planFresh({ version, prev, saved, profiles, welcome }) {
  if (saved) return saved;
  if (older(version, FRESH) || !prev || older(prev, SINCE) || !older(prev, FRESH)) return null;
  const due = profiles.filter((p) => (p.stats?.answers || 0) > 0 && !welcome?.due.includes(p.id)).map((p) => p.id);
  return due.length ? { due } : null;
}

// ---------- what would be lost ----------
// Changes whenever a trainer plays, uses a ball or item, makes a friend or gets a stamp, so a backup code only
// counts while it still holds everything.
export function backupSig(p) {
  const sum = (o, f) => Object.values(o || {}).reduce((n, x) => n + (f(x) || 0), 0);
  const kaimon = (o) => sum(o, (e) => (e.caught || 0) + (e.shiny || 0));
  const bag = (o) => Object.entries(o || {}).filter(([, n]) => n).sort().map((x) => x.join(':')).join(',');
  return [bag(p.balls), bag(p.items), p.stats?.answers, p.stats?.correct, p.stats?.sessions, p.stats?.stars, p.xp, kaimon(p.dex), p.trophies?.length, p.battles?.played,
    Object.values(p.pals || {}).map((x) => `${x.id}${x.gone ? '-' : ''}:${x.n}:${sum(x.facts, (r) => r.a)}:${kaimon(x.dex)}`).join(',')].map((v) => v || 0).join('|');
}

export const bagSig = (sig) => 'bag ' + sig; // compared with the family log: only balls or items differ

// One trainer. sync: { signedIn, lastSync, error } (sync.js status). Safe has to be proven:
//   backups  { id: sig } the codes a grown-up says they saved
//   marks    { id: why } trainers with play that may be only here (onlyHere.js)
//   proofs   { id: sig } trainers just compared with the family log (logCheck.js)
// why, when something would be lost:
//   'marked'    in family sync, but some play may never have reached it
//   'device'    saved only on this device
//   'signedout' a family trainer, but nobody is signed in here, so we can't tell
//   'waiting'   some play has not gone up to the family yet
//   'stamps'    all in the family, except Good Work Stamp notes and photos (they never sync)
//   'bag'       all in the family log, except that this device has more balls or items
//   'unproven'  looks fine, but not compared with the family log since the last play
// by, when nothing would be lost: 'code' | 'sync'
export function trainerSafety(p, sync, { backups = {}, marks = {}, proofs = {} } = {}) {
  const friends = Object.values(p.pals || {}).filter((x) => !x.gone).map((x) => x.n);
  const base = { id: p.id, name: p.name, friends: [] };
  if (backups[p.id] === backupSig(p)) return { ...base, safe: true, by: 'code' };
  const why = marks[p.id] ? 'marked'
    : !p.family ? 'device'
    : !sync.signedIn ? 'signedout'
    : p.outbox?.length || p.firstSnap || !sync.lastSync || sync.error ? 'waiting'
    : p.trophies?.length ? 'stamps'
    : proofs[p.id] === bagSig(backupSig(p)) ? 'bag'
    : proofs[p.id] !== backupSig(p) ? 'unproven' : null;
  if (!why) return { ...base, safe: true, by: 'sync' };
  return { ...base, safe: false, why, friends: why === 'stamps' || why === 'bag' ? [] : friends }; // friends go up with their host
}
// Can finishing family sync make this trainer safe? For the others only a backup code can.
export const syncHelps = (t) => ['device', 'signedout', 'waiting'].includes(t.why);

// What the new icon help shows on this device.
//   'auto'  the device changes the icon by itself: never a word about removing the app
//   'first' something would be lost: the safe paths, and no steps
//   'steps' everyone is safe: the steps
export function iconPlan({ platform, profiles, sync, backups, marks, proofs }) {
  if (platform !== 'iphone' && platform !== 'ipad') return { kind: 'auto', trainers: [], lost: [] };
  const trainers = profiles.map((p) => trainerSafety(p, sync, { backups, marks, proofs }));
  const lost = trainers.filter((t) => !t.safe);
  return { kind: lost.length ? 'first' : 'steps', trainers, lost };
}
// The address to open in Safari: the easy one for the real game, this page's own anywhere else.
export const addressToOpen = ({ live, host, path, easy }) => (live ? easy : (host + path.replace(/index\.html$/, '')).replace(/\/$/, ''));
export const needsPin = ({ hasPin, unlocked }) => !!hasPin && !unlocked;

export const listNames = (a) => (a.length < 2 ? a[0] || '' : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
export function lossText(t) {
  const also = t.friends.length ? ` Times Two friends too: ${listNames(t.friends)}.` : '';
  return { bag: `This device has more balls or items than your ${SAVE_NAME}.`, marked: `Some play may be saved only on this device. ${SAVE_NAME} can’t bring it all back.`, unproven: `We couldn’t check that everything is in your ${SAVE_NAME}.`, device: 'Saved only on this device.', signedout: `In ${SAVE_NAME}, but this device is signed out of it.`, waiting: `Some play is still on its way to your ${SAVE_NAME}.`, stamps: 'Good Work Stamp notes and photos are saved only on this device.' }[t.why] + also;
}
