// Proof that a family trainer would come back whole: read the trainer's family log, count
// what a new device would build from it, and compare with what this device holds. Only
// asked by the new icon help, when a grown-up opens it. It reads and never writes.
// Anything that can't be checked counts as not proven.
import { apply } from './actions.js';
import { applySnapshot } from './sync.js';
import { newProfile, profileById, syncState } from './store.js';
import { markOnlyHere } from './onlyHere.js';
import { backupSig } from './welcome2.js';

const SB_URL = 'https://qabevoqmalqjvesqzuse.supabase.co';
const KEY = 'sb_publishable_6VwJkmR4SMSCs7WXQKjbnA_R0hK8OUW';

// Everything that only ever goes up, by name.
export function countsOf(p) {
  const out = {}, put = (k, n) => { if (n) out[k] = n; };
  for (const k of ['answers', 'correct', 'sessions', 'catches', 'stars']) put(k, p.stats?.[k]);
  put('battles', p.battles?.played);
  const part = (at, x) => {
    for (const [f, r] of Object.entries(x.facts || {})) put(`${at}fact ${f}`, r.a);
    for (const [n, e] of Object.entries(x.dex || {})) { put(`${at}caught ${n}`, e.caught); put(`${at}shiny ${n}`, e.shiny); }
  };
  part('', p);
  for (const x of Object.values(p.pals || {})) { put(`pal ${x.id}`, 1); part(`pal ${x.id} `, x); }
  return out;
}

// What a new device counts from the whole log. As in sync.js: the first snapshot is added,
// and from a later one the bigger count wins.
export function countsFromLog(events) {
  let total = {}, first = true;
  let part = newProfile('', 0, 'check');
  const close = () => { for (const [k, n] of Object.entries(countsOf(part))) total[k] = k.startsWith('pal ') && !/ (fact|caught|shiny) /.test(k) ? 1 : (total[k] || 0) + n; part = newProfile('', 0, 'check'); };
  for (const ev of events) {
    try {
      if (ev.k !== 'snap') { apply(part, ev); continue; }
      if (first) { first = false; applySnapshot(part, ev.d); continue; }
      close();
      const snap = newProfile('', 0, 'check');
      applySnapshot(snap, ev.d);
      for (const [k, n] of Object.entries(countsOf(snap))) total[k] = Math.max(total[k] || 0, n);
    } catch { /* one odd event: a new device skips it too */ }
  }
  close();
  return total;
}
export const surplus = (p, events) => { const log = countsFromLog(events); return Object.entries(countsOf(p)).filter(([k, n]) => n > (log[k] || 0)).map(([k]) => k); };

// Checks these trainers. Returns { id: what the trainer held when it was proven }, for the
// ones that are all in the log. One with more here than there is marked for good.
// Throws when the family log can't be read right now.
export async function proveInLog(ids) {
  const s = syncState();
  if (!s?.access || Date.now() > s.exp - 30000) throw new Error('Not signed in right now');
  const read = async (path) => {
    const r = await fetch(SB_URL + '/rest/v1/' + path, { headers: { apikey: KEY, Authorization: 'Bearer ' + s.access }, cache: 'no-store' });
    const rows = r.ok ? JSON.parse(await r.text()) : null;
    if (!Array.isArray(rows)) throw new Error('Could not read the family log');
    if (syncState()?.email !== s.email) throw new Error('Signed out');
    return rows;
  };
  const there = new Set((await read('profiles?select=id,deleted')).filter((r) => !r.deleted).map((r) => r.id));
  const proven = {};
  for (const id of ids) {
    const events = [], was = backupSig(profileById(id) || {});
    if (there.has(id)) for (let after = 0; ;) {
      const rows = await read(`events?select=id,seq,profile_id,device,t,k,d&profile_id=eq.${encodeURIComponent(id)}&seq=gt.${after}&order=seq.asc&limit=1000`);
      for (const r of rows) { after = r.seq; events.push(r); }
      if (rows.length < 1000) break;
    }
    const p = profileById(id);
    if (!p?.family || p.outbox.length || backupSig(p) !== was) continue; // play went up or came in meanwhile: ask again
    if (surplus(p, events).length) markOnlyHere(id, 'short'); else proven[id] = backupSig(p);
  }
  return proven;
}
