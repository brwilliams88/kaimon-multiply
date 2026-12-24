// Proof that a family trainer would come back whole: read the trainer's family log, count
// what a new device would build from it, and compare with what this device holds. Only
// asked by the new icon help, when a grown-up opens it. It reads and never writes.
// Anything that can't be checked counts as not proven.
import { apply } from './actions.js';
import { applySnapshot } from './sync.js';
import { newProfile, profileById, syncState } from './store.js';
import { markOnlyHere } from './onlyHere.js';
import { backupSig, bagSig } from './welcome2.js';

const SB_URL = 'https://qabevoqmalqjvesqzuse.supabase.co';
const KEY = 'sb_publishable_6VwJkmR4SMSCs7WXQKjbnA_R0hK8OUW';

// Everything to compare, by name. Balls, items and crystals go down too when they are used,
// but a new device uses the same events, so it ends up with the same number.
export function countsOf(p) {
  const out = {}, put = (k, n) => { if (n) out[k] = n; };
  for (const k of ['answers', 'correct', 'sessions', 'catches', 'stars']) put(k, p.stats?.[k]);
  put('battles', p.battles?.played);
  for (const [k, n] of Object.entries(p.balls || {})) put(`ball ${k}`, n);
  for (const [k, n] of Object.entries(p.items || {})) put(`item ${k}`, n);
  const part = (at, x) => {
    for (const [f, r] of Object.entries(x.facts || {})) put(`${at}fact ${f}`, r.a);
    for (const [n, e] of Object.entries(x.dex || {})) { put(`${at}caught ${n}`, e.caught); put(`${at}shiny ${n}`, e.shiny); }
  };
  part('', p);
  for (const x of Object.values(p.pals || {})) { put(`pal ${x.id}`, 1); part(`pal ${x.id} `, x); }
  return out;
}

// What a new device counts from the whole log, built the same way (sync.js profileFromRow).
export function countsFromLog(events, like = {}) {
  const p = newProfile('', 0, 'check');
  Object.assign(p, { starter: like.starter || 'kaimo', createdAt: like.createdAt || p.createdAt, settings: { ...p.settings, ...like.settings } });
  for (const ev of events) {
    try { if (ev.k === 'snap') applySnapshot(p, ev.d); else apply(p, ev); } catch { /* one odd event: a new device skips it too */ }
  }
  return countsOf(p);
}
// More than one snapshot means an older version switched this trainer off and on. From a
// second one a new device takes the bigger count of each thing and no balls or items, so
// play that was only in it can hide behind play from another device. Counts can't prove
// that, so such a log never proves anything.
export const resent = (events) => events.filter((e) => e.k === 'snap').length > 1;
// What this device holds more of than its log would bring back.
export const surplus = (p, events) => { const log = countsFromLog(events, p); return Object.entries(countsOf(p)).filter(([k, n]) => n > (log[k] || 0)).map(([k]) => k); };

// Balls and items that get used up. Two devices playing at once can disagree by a few of
// these, with nothing lost, so more of them here asks for a code this time but never marks.
// Crystals are not in it: each one is given once ever.
const SPENDABLE = /^(ball |item (?!megaCrystal$|evolve$))/;

// Checks these trainers. Returns { id: what the trainer held when it was checked }: the
// plain sig for the ones that are all in the log, bagSig(sig) for more balls or items here.
// One with more of anything else here than there is marked for good, and left out.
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
    if (resent(events)) markOnlyHere(id, 'resent');
    else {
      const more = surplus(p, events);
      if (more.some((k) => !SPENDABLE.test(k))) markOnlyHere(id, 'short');
      else proven[id] = more.length ? bagSig(was) : was;
    }
  }
  return proven;
}
