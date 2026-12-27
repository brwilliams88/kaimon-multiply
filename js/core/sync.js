// Family sync with Supabase, using plain fetch (no library, works offline-first).
// Any grown-up's email can start a family. Each family only sees its own rows; guests stay on the device.
import { coopSnap, mergeCoopSnap } from './coop.js'; // Times Two
import { allProfiles, profileById, putProfile, importBackup, newProfile, save, deviceId, syncState, setSyncState, deleteProfile, hiddenProfiles, unhideProfile, setAside } from './store.js';
import { apply, emit, evolveReady, mergeDates } from './actions.js';
import { mergeMonsSnap, monsSnap } from './levels.js';
import { catchUp, needsCatchUp, stamp } from './catchup.js'; // after an update: what an older version read past
import { mergeTowerSnap } from './tower.js'; import { mergeMegaSnap } from './megas.js'; // Hundred Tower and Mega hooks
import { markOnlyHere } from './onlyHere.js'; import { IS_PREVIEW, readOnlyCall } from './env.js'; // a test copy may read, never write
import { systemsSnap, mergeSystems } from './items.js'; // [systems] items, quests, Lightning Round
import { SAVE_NAME } from './names.js';
import { SUP, surpriseSnap, mergeSurprises, mergeWins, gotCounts } from './surprise.js'; // one-time surprises

const URL = 'https://qabevoqmalqjvesqzuse.supabase.co';
const KEY = 'sb_publishable_6VwJkmR4SMSCs7WXQKjbnA_R0hK8OUW';

let syncing = null, syncingFor = 0;
// Counts sign-ins and sign-outs, so work that started before one never writes after it.
let session = 0;
const startSession = (s) => { session++; setSyncState(s); };
const listeners = new Set();
export const onSyncChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const notify = () => listeners.forEach((fn) => { try { fn(status()); } catch {} });

export function status() {
  const s = syncState();
  return { signedIn: !!(s && s.refresh), email: s?.email || null, lastSync: s?.lastSync || 0, error: s?.error || null, busy: !!syncing };
}

async function api(path, { method = 'GET', body, token, headers = {} } = {}) {
  if (IS_PREVIEW && !readOnlyCall(path, method)) throw new Error('This is a private test copy. It never changes your family\u2019s real progress.');
  const res = await fetch(URL + path, {
    method,
    headers: { apikey: KEY, 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const msg = (data && (data.msg || data.message || data.error_description || data.error)) || ('Error ' + res.status);
    const err = new Error(msg); err.status = res.status; throw err;
  }
  return data;
}

// Step 1: email a 6-digit code.
export async function requestCode(email) {
  // A test copy only signs in emails that already play, and never starts a new account.
  const back = IS_PREVIEW ? '' : '?redirect_to=' + encodeURIComponent(location.origin + location.pathname);
  await api('/auth/v1/otp' + back, { method: 'POST', body: { email: email.trim().toLowerCase(), create_user: !IS_PREVIEW } });
}

// This email's family. The real game starts one if there is none; a test copy only looks.
const familyOf = (token) => api('/rest/v1/rpc/' + (IS_PREVIEW ? 'my_family' : 'ensure_family'), { method: 'POST', body: {}, token });

// Step 2: check the code, then find this email's family (or start a new one).
// existingOnly: only emails that already set up family sync pass (used for PIN resets).
export async function verifyCode(email, code, { existingOnly = false } = {}) {
  const e = email.trim().toLowerCase();
  const r = await api('/auth/v1/verify', { method: 'POST', body: { type: 'email', email: e, token: code.trim() } });
  if (existingOnly || IS_PREVIEW) {
    const known = await api('/rest/v1/rpc/my_family', { method: 'POST', body: {}, token: r.access_token });
    if (!known) throw new Error(`Nothing is backed up with that email yet. Use the email you picked for ${SAVE_NAME}.`);
  }
  const family = await familyOf(r.access_token);
  if (!family) throw new Error(`Couldn\u2019t set up ${SAVE_NAME} for that email. Try again.`);
  startSession({ email: e, access: r.access_token, refresh: r.refresh_token, exp: Date.now() + (r.expires_in || 3600) * 1000, family, lastSeq: 0, lastSync: 0 });
  notify();
}

// Sign-in by email link: the link lands back on the game with tokens in the URL.
export async function completeLinkSignIn() {
  if (!location.hash.includes('access_token=')) return null;
  const q = new URLSearchParams(location.hash.slice(1));
  history.replaceState(null, '', location.pathname + location.search);
  const access = q.get('access_token'), refresh = q.get('refresh_token');
  if (!access || !refresh) return null;
  let email = '';
  try { email = JSON.parse(atob(access.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).email || ''; } catch {}
  const family = await familyOf(access);
  if (!family) throw new Error(`Couldn\u2019t set up ${SAVE_NAME} for that email. Try again.`);
  startSession({ email, access, refresh, exp: Date.now() + (+q.get('expires_in') || 3600) * 1000, family, lastSeq: 0, lastSync: 0 });
  notify();
  syncNow();
  return email;
}

// Opt-in news emails about Kaimon games. Off unless a grown-up turns it on.
export async function getUpdates() { return !!(await api('/rest/v1/rpc/get_updates', { method: 'POST', body: {}, token: await token() })); }
// On by default: adds a signed-in grown-up who never turned news off. Returns on/off.
export async function ensureUpdates() { return !!(await api('/rest/v1/rpc/ensure_updates', { method: 'POST', body: {}, token: await token() })); }
export async function setUpdates(want) { return api('/rest/v1/rpc/set_updates', { method: 'POST', body: { want: !!want }, token: await token() }); }

// Maker tools. Is the signed-in grown-up on the admin list? Asked once per email per visit.
let adminCache = null;
export function amAdminCached() { const st = syncState(); return !!(st && adminCache && adminCache.email === st.email && adminCache.yes); }
export async function amAdmin() {
  const st = syncState();
  if (!st?.refresh) return false;
  if (adminCache && adminCache.email === st.email) return adminCache.yes;
  const yes = !!(await api('/rest/v1/rpc/is_admin', { method: 'POST', body: {}, token: await token() }));
  adminCache = { email: st.email, yes };
  return yes;
}
export async function makerSummary(days = 7) { return api('/rest/v1/rpc/usage_summary', { method: 'POST', body: { days }, token: await token() }); }
// Hands the full dashboard (admin.html) a short-lived pass, so it opens without a second
// sign-in. No refresh token goes along, so the two never trip over each other's sign-in.
export async function makerPass() { const access = await token(); const st = syncState(); return { email: st.email, access, refresh: null, exp: st.exp }; }

// For the report mailer: shows it that this grown-up's email is really theirs (mailer.js).
// The pass is only read here, sent once and never saved anywhere else.
export async function ownerPass() { const access = await token(); return { email: syncState()?.email || '', access }; }

export function signOut() {
  adminCache = null;
  startSession(null);
  notify();
}

async function token() {
  const s = syncState();
  if (!s) throw new Error('Not signed in');
  if (Date.now() < s.exp - 60000) return s.access;
  const mine = session;
  const r = await api('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh } });
  if (mine !== session) throw new Error('Signed out');
  setSyncState({ ...s, access: r.access_token, refresh: r.refresh_token, exp: Date.now() + (r.expires_in || 3600) * 1000 });
  return r.access_token;
}

const profileRow = (p) => ({
  id: p.id, name: p.name, avatar: p.avatar,
  settings: { ...p.settings, starter: p.starter, look: p.look || null, team: p.team || null, lookAt: p.lookAt || 0, teamAt: p.teamAt || 0, setAt: p.setAt || {} },
  created_at: p.createdAt, updated_at: p.updatedAt, deleted: false,
});

// Team and look each carry the time they were last changed, so the newest pick wins
// on every device, even if another device saved some other setting later.
const NOT_SETTINGS = new Set(['starter', 'look', 'team', 'lookAt', 'teamAt', 'setAt']);
// Settings this version can change. Any other one belongs to a newer version: this device
// never changes it, so the family's copy always wins and goes back up as it was.
const MY_SETTINGS = new Set(['tables', 'divTables', 'sessionLength', 'fastMs', 'sound', 'voice', 'music', 'dailyLimit', 'quick', 'micMode', 'calm', 'reportOn', 'reportFrom', 'reportTo', 'reportSent', 'shinyOn']);
function mergePicks(p, r, remoteNewer) {
  const st = r.settings || {};
  // Settings: the newest change to each one wins. Old rows without change times
  // fall back to "the newer row wins", as before.
  const rAt = st.setAt || {}, lAt = p.setAt || (p.setAt = {});
  for (const [k, v] of Object.entries(st)) {
    if (NOT_SETTINGS.has(k)) continue;
    if (!MY_SETTINGS.has(k)) { p.settings[k] = v; continue; }
    const rt = rAt[k] || 0, lt = lAt[k] || 0;
    if (rt > lt || (!rt && !lt && remoteNewer)) { p.settings[k] = v; if (rt) lAt[k] = rt; }
  }
  for (const [k, t] of Object.entries(rAt)) if (!MY_SETTINGS.has(k) && t > (lAt[k] || 0)) lAt[k] = t;
  for (const f of ['team', 'look']) {
    const rt = st[f + 'At'] || 0, lt = p[f + 'At'] || 0;
    if (rt > lt || (!rt && !lt && remoteNewer)) { if (st[f]) p[f] = st[f]; if (rt) p[f + 'At'] = rt; }
  }
}

function profileFromRow(r) {
  const p = newProfile(r.name, r.avatar, r.id);
  p.family = true;
  p.createdAt = r.created_at;
  p.updatedAt = r.updated_at;
  p.starter = (r.settings || {}).starter || 'kaimo';
  p.readTo = 0;
  mergePicks(p, r, true);
  return stamp(p); // its whole log is read by this version
}

// Delete a family trainer on every family device. Cannot be undone.
export async function deleteEverywhere(p) {
  const t = await token();
  await api('/rest/v1/profiles', { method: 'POST', token: t, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: [{ ...profileRow(p), updated_at: Date.now(), deleted: true }] });
  deleteProfile(p.id);
  delete hiddenProfiles()[p.id];
  save();
}

// Put a family trainer back on this device: its full history comes down from the family log.
export async function addBackFromFamily(id, call = api) {
  const t = await token();
  const rows = await call(`/rest/v1/profiles?select=*&id=eq.${encodeURIComponent(id)}`, { token: t });
  const r = rows && rows[0];
  unhideProfile(id);
  if (!r || r.deleted) throw new Error('That trainer was deleted from the family.');
  const p = profileFromRow(r);
  let after = 0;
  const inLog = new Set();
  let begun = false; // the log has this trainer's first snapshot
  for (;;) {
    const evs = await call(`/rest/v1/events?select=id,seq,profile_id,device,t,k,d&profile_id=eq.${encodeURIComponent(id)}&seq=gt.${after}&order=seq.asc&limit=1000`, { token: t });
    for (const ev of evs) { after = ev.seq; inLog.add(ev.id); begun ||= ev.k === 'snap'; tryRemote(p, ev); }
    if (evs.length < 1000) break;
  }
  p.readTo = after;
  // This trainer could not be read on this device (store.js): play that was still waiting to
  // go up is only in the copy set aside. What the log doesn't have is used once, and goes up.
  const wait = setAside(id)?.outbox;
  for (const ev of Array.isArray(wait) ? wait : []) {
    if (typeof ev?.id !== 'string' || typeof ev.k !== 'string' || !(ev.t > 0) || (ev.k === 'snap' && begun) || inLog.has(ev.id)) continue;
    inLog.add(ev.id); tryRemote(p, ev); p.outbox.push(ev);
  }
  putProfile(p);
  return p;
}

// Test copies only: read the family's trainers and their whole history once, and keep
// them here as trainers that belong to this device. They never sync, and the sign-in
// is forgotten right after. Doing it again starts over from the real progress.
// Returns the trainers' names.
export async function copyFamilyHere() {
  if (!IS_PREVIEW) throw new Error('Only a test copy can do this.');
  const t = await token();
  const rows = await api('/rest/v1/profiles?select=*', { token: t });
  const copies = new Map(rows.filter((r) => !r.deleted).map((r) => [r.id, profileFromRow(r)]));
  for (let after = 0; ;) {
    const evs = await api(`/rest/v1/events?select=id,seq,profile_id,device,t,k,d&seq=gt.${after}&order=seq.asc&limit=1000`, { token: t });
    for (const ev of evs) { after = ev.seq; const p = copies.get(ev.profile_id); if (p) tryRemote(p, ev); }
    if (evs.length < 1000) break;
  }
  for (const p of copies.values()) { p.family = false; p.outbox = []; putProfile(p); }
  signOut();
  return [...copies.values()].map((p) => p.name);
}

// Turn on family sync for a trainer on this device. The first time, their progress so far
// goes up as one snapshot; everything after that goes as events. A trainer switched on again
// (p.joined) sends only what happened in between: a second snapshot would count it all twice.
export function joinFamily(p) {
  if (p.family || IS_PREVIEW) return;
  p.family = true;
  p.updatedAt = Date.now();
  p.readTo ??= syncState()?.lastSeq || -1;
  p.snapped = 1;
  if (p.joined) { save(); syncNow(); return; }
  p.outbox = [];
  const ev = emit(p, 'snap', JSON.parse(JSON.stringify({ facts: p.facts, dex: p.dex, balls: p.balls, items: p.items, stats: p.stats, mythic: p.mythic, battles: p.battles, play: p.play, xp: p.xp, tips: p.tips, ...monsSnap(p), wardrobe: p.wardrobe || {}, bridge: p.bridge || 0, tower: p.tower, megas: p.megas, ...systemsSnap(p), ...surpriseSnap(p), ...coopSnap(p) }))); // a copy, so play from now on goes only as events. tower, megas: Hundred Tower and Mega hooks; [systems] items, rewards, Lightning best
  p.firstSnap = ev.id; // checked by syncNow: a version before p.joined may have switched it off
  save();
  syncNow();
}

export function leaveFamily(p) {
  p.family = false;
  p.joined = 1;
  save();
}

// Snapshot from another device: merge into this trainer.
export function applySnapshot(p, d) {
  mergeSurprises(p, d); // first, so older badges and hats in this snapshot can't come back
  mergeMonsSnap(p, d); // Kaimon levels (before dex counts change below)
  mergeTowerSnap(p, d.tower); mergeMegaSnap(p, d.megas); // Hundred Tower and Mega hooks
  p.xp = Math.max(p.xp || 0, d.xp || 0);
  if (d.bridge) p.bridge = (p.bridge || 0) + d.bridge; // right missing-number cards
  for (const [n, t] of Object.entries(d.tips || {})) { p.tips = p.tips || {}; if (!p.tips[n] || t < p.tips[n]) p.tips[n] = t; }
  for (let [n, t] of Object.entries(d.wardrobe || {})) { if (!gotCounts(p, n, t)) { t = d.wearLast?.[n] || 0; if (!gotCounts(p, n, t)) continue; } p.wardrobe = p.wardrobe || {}; if (!p.wardrobe[n] || t < p.wardrobe[n]) p.wardrobe[n] = t; }
  for (const [id, r] of Object.entries(d.facts || {})) {
    const cur = p.facts[id] || (p.facts[id] = { a: 0, c: 0, ms: 0, days: [], fastDays: [], lastMiss: 0 });
    cur.a += r.a || 0; cur.c += r.c || 0; cur.ms += r.ms || 0;
    cur.days = [...new Set([...cur.days, ...(r.days || [])])];
    cur.fastDays = [...new Set([...cur.fastDays, ...(r.fastDays || [])])];
    cur.lastMiss = Math.max(cur.lastMiss || 0, r.lastMiss || 0);
    cur.last = Math.max(cur.last || 0, r.last || 0);
  }
  for (const [id, e] of Object.entries(d.dex || {})) {
    const cur = p.dex[id] || (p.dex[id] = { seen: 0, caught: 0, shiny: 0 });
    cur.seen += e.seen || 0; cur.caught += e.caught || 0; cur.shiny += e.shiny || 0;
    if (e.esc) cur.esc = (cur.esc || 0) + e.esc; // got away
    mergeDates(cur, e); // every version's snapshot carries these; before 2.1.1 they were not read
  }
  for (const k of Object.keys(d.balls || {})) p.balls[k] = (p.balls[k] || 0) + d.balls[k];
  for (const k of Object.keys(d.items || {})) p.items[k] = (p.items[k] || 0) + d.items[k];
  const st = d.stats || {};
  for (const k of ['answers', 'correct', 'sessions', 'msPlayed', 'catches', 'stars']) p.stats[k] = (p.stats[k] || 0) + (st[k] || 0);
  p.stats.bestStreak = Math.max(p.stats.bestStreak || 0, st.bestStreak || 0);
  p.mythic.sightings += d.mythic?.sightings || 0;
  p.mythic.lastSeen = Math.max(p.mythic.lastSeen || 0, d.mythic?.lastSeen || 0);
  const b = d.battles;
  if (b) {
    for (const k of ['played', 'wins', 'grunts']) p.battles[k] = (p.battles[k] || 0) + (b[k] || 0);
    mergeWins(p, b); // Gym badges and Boss Papa wins (surprise.js)
    if (b.quiz) p.battles.quiz = Math.max(p.battles.quiz || 0, b.quiz);
  }
  for (const [day, r] of Object.entries(d.play || {})) {
    const cur = p.play[day] || (p.play[day] = { open: 0, ms: 0, a: 0, c: 0, n: 0, h: {}, bonus: 0 });
    for (const k of ['open', 'ms', 'a', 'c', 'n', 'bonus']) cur[k] += r[k] || 0;
    for (const [h, ms] of Object.entries(r.h || {})) cur.h[h] = (cur.h[h] || 0) + ms;
    // Weekly report tallies (see apply in actions.js). Older saves don't have them.
    for (const k of ['k', 'b', 'w']) if (r[k]) cur[k] = (cur[k] || 0) + r[k];
    if (r.s) cur.s = Math.max(cur.s || 0, r.s);
    for (const f of ['t', 'td']) for (const [tb, x] of Object.entries(r[f] || {})) { const c = (cur[f] = cur[f] || {})[tb] || (cur[f][tb] = [0, 0]); c[0] += x[0] || 0; c[1] += x[1] || 0; }
    for (const k of ['m', 'kn']) for (const [id, n] of Object.entries(r[k] || {})) { const o = cur[k] = cur[k] || {}; o[id] = (o[id] || 0) + n; }
    for (const [id, m] of Object.entries(r.wa || {})) for (const [v, n] of Object.entries(m || {})) { const w = cur.wa = cur.wa || {}, o = w[id] = w[id] || {}; o[v] = (o[v] || 0) + n; }
    for (const [id, lv] of Object.entries(r.up || {})) { const o = cur.up = cur.up || {}; o[id] = Math.max(o[id] || 0, lv); }
  }
  mergeSystems(p, d); // [systems] rewards claimed, Lucky Lantern, Evolve Crystal, Lightning Round
  mergeCoopSnap(p, d); // Times Two friends, team records and a saved Gym Rush
}

// Counts that applySnapshot adds up.
const ADDS = ['facts.*.a', 'facts.*.c', 'facts.*.ms', 'dex.*.seen', 'dex.*.caught', 'dex.*.shiny', 'dex.*.esc', 'mythic.sightings', 'bridge', 'bolt.runs', 'tower.floors.*.p', 'tower.floors.*.w',
  ...['answers', 'correct', 'sessions', 'msPlayed', 'catches', 'stars'].map((k) => 'stats.' + k), ...['played', 'wins', 'grunts', 'boss', 'champs.*'].map((k) => 'battles.' + k),
  ...['open', 'ms', 'a', 'c', 'n', 'bonus', 'k', 'b', 'w', 'lr', 'h.*', 't.*.*', 'td.*.*', 'm.*', 'kn.*', 'wa.*.*'].map((k) => 'play.*.' + k), ...['facts.*.a', 'facts.*.c', 'facts.*.ms', 'dex.*.caught', 'dex.*.shiny'].map((k) => 'pals.*.' + k)].map((s) => s.split('.'));
function most(now, was, [k, ...rest]) {
  if (!now || typeof now !== 'object') return;
  for (const x of k === '*' ? Object.keys(now) : k in now ? [k] : []) {
    if (rest.length) most(now[x], was?.[x], rest);
    else { const w = was?.[x] || 0; now[x] = Math.max(w, now[x] - w); }
  }
}
// A trainer's first snapshot is added. A later one (switched off and on again in family sync)
// holds mostly the same play, so the bigger count wins, and balls and items stay as they are.
function snapFrom(p, d) {
  if (!p.snapped) { applySnapshot(p, d); p.snapped = 1; return; }
  const was = JSON.parse(JSON.stringify(p));
  applySnapshot(p, d);
  for (const path of ADDS) most(p, was, path);
  p.balls = was.balls; p.items = was.items;
}

function applyRemote(p, ev) {
  if (ev.k === 'snap') snapFrom(p, ev.d);
  else apply(p, ev);
}

// One event this version can't use must never stop the rest, or make the same page of
// events count again on the next try. It stays in the family log.
function tryRemote(p, ev) {
  try { applyRemote(p, ev); } catch (e) { console.warn('Skipped an event', ev.id, e); }
}

// p.readTo: how far into the family log (seq) this trainer has been read. It stays with the
// trainer when someone signs out, so signing in again never counts the same play twice.
// -1: not known (signed out before this was kept). Nothing in the log up to now is used then:
// some of it is already in, and leaving it out can never double or lower anything. What the
// others played in between stays in the log; removing and adding back the trainer gets it.

// After an update: read each family trainer's whole log once and add what the older
// version read past (catchup.js). Reads everything first, then applies in one go. If it
// can't finish it waits before trying again (1 hour, then 2, 4, ... up to a day).
// A trainer with nothing in this family's log (it belongs to another family) isn't marked
// as caught up. It's asked about again only after new events have come in.
const noLog = new Map();
async function catchUpAll(call, t, me) {
  const st = syncState(), mine = session;
  const list = allProfiles().filter((p) => needsCatchUp(p) && noLog.get(p.id) !== session + ':' + st.lastSeq);
  if (!list.length || Date.now() < (st.catchWait?.until || 0)) return;
  try {
    const logs = Object.fromEntries(list.map((p) => [p.id, []]));
    const ids = list.map((p) => encodeURIComponent(p.id)).join(',');
    for (let after = 0; ;) {
      const rows = await call(`/rest/v1/events?select=id,seq,profile_id,device,t,k,d&profile_id=in.(${ids})&seq=gt.${after}&seq=lte.${st.lastSeq || 0}&order=seq.asc&limit=1000`, { token: t });
      for (const r of rows) { after = r.seq; logs[r.profile_id]?.push(r); }
      if (rows.length < 1000) break;
    }
    const opts = { me, applyOne: applyRemote };
    for (const p of list) if (!logs[p.id].length) noLog.set(p.id, session + ':' + st.lastSeq);
    const now = list.filter((p) => logs[p.id].length && profileById(p.id) === p && p.family);
    // Try it on copies first, so a slip can never leave a trainer half done.
    for (const p of now) catchUp(JSON.parse(JSON.stringify(p)), logs[p.id], opts);
    for (const p of now) catchUp(p, logs[p.id], opts);
    setSyncState({ ...syncState(), catchWait: undefined });
  } catch (e) {
    if (mine !== session) throw e;
    console.warn('Catch-up will try again later', e);
    const n = (st.catchWait?.n || 0) + 1;
    setSyncState({ ...syncState(), catchWait: { n, until: Date.now() + Math.min(24, 2 ** (n - 1)) * 3600000 } });
  }
}

export function syncNow() {
  if (IS_PREVIEW) return Promise.resolve(false); // a test copy is its own: see copyFamilyHere
  // A sync from before a sign-in stops by itself; then this one gets its turn.
  if (syncing) return syncingFor === session ? syncing : syncing.then(() => syncNow());
  const s = syncState();
  if (!s || !navigator.onLine) return Promise.resolve(false);
  const mine = syncingFor = session;
  const check = () => { if (mine !== session) throw new Error('Signed out'); };
  // Every answer from the server is dropped if someone signed out or in while it was coming.
  const call = async (...a) => { const r = await api(...a); check(); return r; };
  syncing = (async () => {
    notify();
    try {
      const t = await token();
      const me = deviceId();

      // 1. Profiles: newest edit wins.
      const remote = await call('/rest/v1/profiles?select=*', { token: t });
      const remoteById = Object.fromEntries(remote.map((r) => [r.id, r]));
      // Trainers deleted everywhere disappear from this device too.
      for (const r of remote) if (r.deleted && profileById(r.id)?.family) deleteProfile(r.id);
      const toUpsert = [];
      // Already in the family log: its progress went up the first time it was switched on.
      for (const p of allProfiles().filter((x) => x.family && x.firstSnap)) {
        if (remoteById[p.id]) { markOnlyHere(p.id, 'dropped'); p.outbox = p.outbox.filter((e) => e.id !== p.firstSnap); }
        delete p.firstSnap;
        save();
      }
      for (const p of allProfiles().filter((x) => x.family)) {
        const r = remoteById[p.id];
        if (r) mergePicks(p, r, false); // never push an older team or look over a newer one
        if (!r || p.updatedAt > r.updated_at) toUpsert.push(profileRow(p));
      }
      if (toUpsert.length) {
        await call('/rest/v1/profiles', { method: 'POST', body: toUpsert, token: t, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
      }
      for (const r of remote) {
        if (r.deleted || hiddenProfiles()[r.id]) continue;
        let p = profileById(r.id);
        if (!p && setAside(r.id)) {
          await addBackFromFamily(r.id, call); // its whole log, with what this device sent
        } else if (!p) {
          putProfile(profileFromRow(r));
        } else if (p.family && r.updated_at > p.updatedAt) {
          p.name = r.name; p.avatar = r.avatar; p.updatedAt = r.updated_at;
          if (r.settings?.starter) p.starter = r.settings.starter;
          mergePicks(p, r, true);
        }
      }

      // 2. Push this device's new events.
      for (const p of allProfiles().filter((x) => x.family && x.outbox.length && !x.firstSnap)) {
        while (p.outbox.length) {
          // With no room here, this play is only in memory. This device's own goes up under another
          // name, so if the game closes, it is taken back from the log like anyone else's (p.back
          // below keeps it from counting twice until then). Another device's play, from a backup
          // code, always keeps its name: that device must know it. Asked for every batch, because
          // room can run out half way.
          const safe = save(), from = (ev) => { const d = ev.dev || me; return safe || d !== me ? d : d.replace(/^d/, 'x'); };
          const batch = p.outbox.slice(0, 500);
          await api('/rest/v1/events', {
            method: 'POST', token: t,
            headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
            body: batch.map((ev) => ({ id: ev.id, profile_id: p.id, device: from(ev), t: ev.t, k: ev.k, d: ev.d })),
          });
          (p.back ||= []).push(...batch.map((ev) => ev.id)); // for a backup code made before they are read back
          p.outbox.splice(0, batch.length);
          save();
          check();
        }
      }

      const mineNow = () => allProfiles().filter((p) => p.family);
      for (const p of mineNow()) {
        // From before places were kept: this device's place, or -1 (not known) if it was signed out.
        if (p.readTo == null) { p.readTo = syncState().lastSeq || -1; p.snapped = 1; }
        // After an update, remember how far the older version had read (see step 5).
        if (needsCatchUp(p) && p.cut == null) p.cut = Math.max(0, p.readTo);
      }

      // 3. Pull everyone else's events since last time. The place is saved with each
      // page, so a page is never counted twice if a later one doesn't arrive.
      // It starts where the trainer furthest behind is (one that was switched off for a while).
      let lastSeq = Math.min(syncState().lastSeq || 0, ...mineNow().filter((p) => p.readTo >= 0).map((p) => p.readTo));
      for (;;) {
        const rows = await call(`/rest/v1/events?select=id,seq,profile_id,device,t,k,d&seq=gt.${lastSeq}&order=seq.asc&limit=1000`, { token: t });
        const held = new Map(mineNow().filter((p) => p.back).map((p) => [p, new Set(p.back)])); // a list this long is slow to search
        for (const r of rows) {
          lastSeq = r.seq;
          if (r.device === me) continue;
          const p = profileById(r.profile_id);
          if (p && p.family && p.readTo >= 0 && r.seq > p.readTo && !held.get(p)?.has(r.id)) tryRemote(p, r);
        }
        for (const p of mineNow()) if (p.readTo >= 0) p.readTo = Math.max(p.readTo, lastSeq);
        setSyncState({ ...syncState(), lastSeq });
        if (rows.length < 1000) break;
      }
      // Kinds of events the older version couldn't use are surely not in yet: step 5 may use them all.
      for (const p of mineNow()) if (p.readTo < 0) { p.readTo = lastSeq; if (needsCatchUp(p)) p.cut = lastSeq; }
      // Read past everything sent so far: only what still waits to go up can come back.
      for (const p of mineNow()) if (p.back) { const wait = new Set(p.outbox.map((e) => e.id)); p.back = p.back.filter((id) => wait.has(id)); if (!p.back.length) delete p.back; }
      save();
      // 4. Once per device: look again for surprises (k = 'sup'). A version of the game
      // from before surprises read past them without using them. Using one twice is safe.
      if (!syncState().supScan) {
        const sups = await call('/rest/v1/events?select=id,seq,profile_id,device,t,k,d&k=eq.' + SUP + '&order=seq.asc&limit=200', { token: t });
        for (const r of sups) { const p = profileById(r.profile_id); if (p && p.family) tryRemote(p, r); }
        save();
      }
      // 5. Once after an update.
      await catchUpAll(call, t, me);
      setSyncState({ ...syncState(), lastSeq, lastSync: Date.now(), error: null, supScan: 1 });
      return true;
    } catch (e) {
      if (mine !== session) return false; // signed out or in while this ran: leave the new session alone
      console.warn('Sync failed', e);
      const st = syncState();
      if (st) setSyncState({ ...st, error: e.message });
      if (e.status === 400 || e.status === 401) {
        // Expired session: keep data, ask to sign in again.
        if (st && /refresh/i.test(e.message)) setSyncState(null);
      }
      return false;
    } finally {
      syncing = null;
      notify();
    }
  })();
  return syncing;
}

// Put a trainer back from a backup code. A running sync finishes first: it moves every
// trainer's place in the family log along, and would do that to the restored one without
// giving it the play in between. Then a fresh sync brings the restored trainer up to date.
// wanted() is asked after the wait, so a grown-up can still cancel. Returns the trainer, or null.
export async function restoreBackup(code, wanted = () => true) {
  while (syncing) await syncing;
  if (!wanted()) return null;
  const p = importBackup(code);
  syncNow();
  return p;
}

// Keep in sync quietly: on start, when the app comes back, when back online, and every few minutes.
export function startAutoSync() {
  const kick = () => { if (syncState()) syncNow(); };
  kick();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') kick(); });
  window.addEventListener('online', kick);
  setInterval(kick, 3 * 60 * 1000);
}
