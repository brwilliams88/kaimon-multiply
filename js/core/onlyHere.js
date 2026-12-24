// Trainers whose play may be saved only on this device, even though they are in family
// sync. The new icon help (core/welcome2.js) never calls a marked trainer safe without a
// backup code. When in doubt, a trainer is marked, and nothing ever takes a mark away:
// family sync can't bring back what never reached the family log.
//
// It is a list of its own in localStorage, { trainer id: why }, not part of the trainer:
// it never syncs, is never in a snapshot or a backup code, and versions before 2.0 (which
// share the family log but not this device's storage) never see it.
//   'dropped'  switching on in family sync could not send the whole trainer (sync.js)
//   'full'     more play than the queue holds while switched off (actions.js)
//   'before'   switched off by a version that kept no queue
//   'place'    how far the family log had been read was not known
//   'resent'   its log has more than one snapshot (core/logCheck.js)
//   'short'    this device had more than the family log (core/logCheck.js)
const KEY = 'kaimon.onlyHere';
const now = {}; // also kept here, in case storage is full

export function onlyHere() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { /* no storage */ }
  return { ...saved, ...now };
}
export function markOnlyHere(id, why) {
  if (now[id]) return;
  const all = onlyHere();
  now[id] = all[id] || why; // the first reason stays
  try { localStorage.setItem(KEY, JSON.stringify({ ...all, [id]: now[id] })); } catch { /* kept in now */ }
}

// Once per start, before the first sync: what an older version leaves behind.
export function markFromBefore(profiles, sync) {
  for (const p of profiles) {
    // Only trainers that were in family sync have caughtUp, and 2.0 sets joined when it switches one off.
    if (!p.family && p.caughtUp && !p.joined) markOnlyHere(p.id, 'before');
    if ((p.readTo < 0 && !p.firstSnap) || (p.family && p.readTo == null && !sync?.lastSeq)) markOnlyHere(p.id, 'place');
  }
}
