// Local save. One device can hold several trainer profiles.
// Family profiles (p.family = true) sync through Supabase; guest profiles never leave the device.
import { legacyMons } from './levels.js';
import { SPECIES } from '../data/creatures.js';
import { dayOffset } from './env.js'; // always 0 in the real game

const KEY = 'kaimon.save.v1';

const defaultSettings = () => ({
  tables: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  sessionLength: 15,
  fastMs: 5000,
  sound: true,
  voice: true,
  music: true,
  dailyLimit: 0,
});

export function newProfile(name, avatar, id) {
  const now = Date.now();
  return {
    id: id || 'p' + now.toString(36) + Math.random().toString(36).slice(2, 6),
    name: name.trim() || 'Trainer',
    avatar: avatar ?? 0,
    starter: null,
    createdAt: now,
    updatedAt: now,
    family: false,
    settings: defaultSettings(),
    facts: {},
    dex: {},
    balls: { super: 0, mega: 0, legend: 0 },
    items: { snack: 0 },
    stats: { answers: 0, correct: 0, sessions: 0, msPlayed: 0, bestStreak: 0, catches: 0, stars: 0 },
    mythic: { sightings: 0, lastSeen: 0 },
    battles: newBattles(),
    play: {},
    xp: 0,
    mons: {}, evos: {}, bud: null, // Kaimon levels (levels.js)
    trophies: [],
    tips: {},
    wardrobe: {},
    outbox: [],
  };
}

export const newBattles = () => ({ played: 0, wins: 0, grunts: 0, boss: 0, champs: {} });

function blank() {
  return { v: 2, activeId: null, profiles: {}, device: null, pinHash: null, sync: null, hidden: {} };
}

// ---------- when saving or reading goes wrong ----------
// Why new play is not being saved right now (null: it is). It is all still in memory, and
// the next save that works writes everything. ui/saveNotice.js says so on screen.
//   'full'     no room left    'blocked'  the browser doesn't let the game save
//   'reopen'   the save could not be read at the start, and now it can: it is never written over
let trouble = null;
const troubleWatch = [];
export const saveTrouble = () => trouble;
export const onSaveTrouble = (fn) => troubleWatch.push(fn);
function setTrouble(t) {
  if (t === trouble) return;
  trouble = t;
  troubleWatch.forEach((fn) => { try { fn(t); } catch { /* the notice never stops the game */ } });
}

// What may go to make room for progress: usage counts not sent yet (nobody's progress), and
// the filler a drawing form leaves behind if the app closes while it measures the room.
// Never anything a player made, earned, wrote or was promised.
const SPARE = ['kaimon.room', 'kaimon.analyticsQueue'];

// A save that can't be read is kept word for word under one of these names (k1 to k9) before
// anything is written in its place. An older kept one is never replaced. The names are as
// long as KEY on purpose: see keepText.
const KEPT = 'kaimon.save.k', SLOTS = 9;
// hold: nothing may be written yet. 'unread': storage would not even open at the start.
// 'unkept': there is an unreadable save and no way yet to keep it.
let hold = null;
// An unreadable save that storage took away and would not take back. It lives only here, so it is
// written down before anything else is.
let lost = null;

let state = load();

function migrate(p) {
  // v0.3.38 briefly gave Kaizo the id 'kaizo'. Fold anything saved under it back into 'kaimo'.
  if (p.starter === 'kaizo') p.starter = 'kaimo';
  if (p.dex?.kaizo) {
    const a = p.dex.kaimo || (p.dex.kaimo = { seen: 0, caught: 0, shiny: 0 });
    for (const k of ['seen', 'caught', 'shiny', 'esc']) if (p.dex.kaizo[k]) a[k] = (a[k] || 0) + p.dex.kaizo[k];
    for (const k of ['first', 'firstSeen']) if (p.dex.kaizo[k] && !(a[k] < p.dex.kaizo[k])) a[k] = p.dex.kaizo[k];
    if (p.dex.kaizo.last) a.last = Math.max(a.last || 0, p.dex.kaizo.last);
    delete p.dex.kaizo;
  }
  if (Array.isArray(p.team)) p.team = p.team.map((x) => (x === 'kaizo' ? 'kaimo' : x));
  p.settings = { ...defaultSettings(), ...(p.settings || {}) };
  p.balls = { super: 0, mega: 0, legend: 0, ...(p.balls || {}) };
  p.items = { snack: 0, ...(p.items || {}) };
  if ('megacrystal' in p.items) { p.items.megaCrystal = (p.items.megaCrystal || 0) + (+p.items.megacrystal || 0); delete p.items.megacrystal; } // [systems] the Mega Crystal key is megaCrystal
  p.stats = { stars: 0, ...(p.stats || {}) };
  p.mythic = p.mythic || { sightings: 0, lastSeen: 0 };
  p.battles = { ...newBattles(), ...(p.battles || {}) };
  p.play = p.play || {};
  if (p.xp == null) p.xp = (p.stats?.correct || 0) * 12; // estimate for saves from before XP
  // v0.7: every Kaimon gets a level. Old saves start from their Kaidex and Buddy XP.
  if (!p.mons) { p.mons = legacyMons(p.dex, p.xp, p.starter); p.evos = p.evos || {}; p.bud = p.bud || null; }
  p.evos = p.evos || {};
  p.trophies = p.trophies || [];
  p.tips = p.tips || {};
  p.outbox = p.outbox || [];
  p.updatedAt = p.updatedAt || p.createdAt || Date.now();
  if (p.family === undefined) p.family = false;
  if (p.starter === undefined) p.starter = 'kaimo';
  // v0.1 keyed the Kaidex by number. Numbers changed in v0.2, so key by name id.
  const OLD = ['kaimo', 'kaizen', 'kaizenith', 'mossfawn', 'fernbuck', 'elderoak', 'unibud', 'puddlepup', 'wavehound', 'tsunamastiff', 'twinfin', 'duoshark', 'kindlekid', 'cinderam', 'triblaze', 'coalbit', 'magmaw', 'zippit', 'gustwing', 'quadrastorm', 'nimbaa', 'voltfoal', 'thundermare', 'stormstallion', 'fivolt', 'pentavolt', 'gemmo', 'quartzadillo', 'hexaguard', 'glimmole', 'flurrypup', 'rimewolf', 'blizzardfang', 'snoozle', 'yetitan', 'bolty', 'gearpus', 'octomech', 'arachnut', 'kittnyx', 'duskprowl', 'ninefang', 'lumoth', 'moonmonarch', 'twinklesaur', 'meteorex', 'supernovasaur', 'saturnail', 'multiplix', 'aurorix', 'hundragon', 'mythic'];
  const keys = Object.keys(p.dex || {});
  if (keys.length && keys.every((k) => /^\d+$/.test(k))) {
    const dex = {};
    for (const k of keys) { const id = OLD[+k - 1]; if (id) dex[id] = p.dex[k]; }
    p.dex = dex;
  }
  delete p.events;
  return p;
}

function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); } // (load runs before any const below it exists)

function load() {
  let raw, s;
  try { raw = localStorage.getItem(KEY); } catch (e) {
    console.warn('Storage could not be opened', e);
    hold = 'unread'; trouble = 'blocked';
    return blank();
  }
  if (!raw) { s = blank(); const kept = keptNow(); if (Object.keys(kept).length) s.kept = kept; return s; }
  try {
    s = { ...blank(), ...readSave(raw) };
  } catch (e) {
    console.warn('Save could not be read. It is kept, and the game starts fresh', e);
    s = blank();
    if (!keepText(raw)) { hold = 'unkept'; trouble = 'full'; }
    s.kept = keptNow();
    return s;
  }
  s.profiles = s.profiles || {};
  for (const [id, p] of Object.entries(s.profiles)) {
    try {
      if (!isObj(p) || !p.id || !isObj(p.facts) || !isObj(p.dex)) throw new Error('Not a trainer');
      migrate(p);
    } catch (e) {
      // Only this trainer is set aside, just as it was saved (migrate may have changed half of it).
      console.warn('A trainer could not be read and was set aside', id, e);
      delete s.profiles[id];
      let k = id;
      for (let n = 2; s.aside && k in s.aside; n++) k = id + '~' + n;
      s.aside = { ...s.aside, [k]: { at: Date.now(), p: JSON.parse(raw).profiles[id] } };
    }
  }
  return s;
}
function readSave(raw) {
  const s = JSON.parse(raw);
  if (!isObj(s) || (s.profiles && !isObj(s.profiles))) throw new Error('Not a save');
  return s;
}

// True once the text is safe under a name of its own.
function keepText(raw) {
  try {
    for (let n = 1; n <= SLOTS; n++) {
      const k = KEPT + n, was = localStorage.getItem(k);
      if (was === raw) return true; // kept the last time the game opened
      if (was != null) continue;
      try { localStorage.setItem(k, raw); return true; } catch { /* no room for it twice */ }
      // Move it instead. The new name is as long as the old one, so it takes the same room,
      // and both steps happen at once, before the browser writes anything down.
      try { localStorage.removeItem(KEY); localStorage.setItem(k, raw); return true; } catch {
        try { localStorage.setItem(KEY, raw); } catch { lost = raw; }
        return false;
      }
    }
  } catch { /* storage closed on us: nothing is written */ }
  return false;
}
function keptNow() {
  const out = {};
  try { for (let n = 1; n <= SLOTS; n++) if (localStorage.getItem(KEPT + n) != null) out['k' + n] = { at: Date.now() }; } catch { /* none to show */ }
  return out;
}

// Before the first write after a bad start: is it safe to write now?
function letGo() {
  let raw;
  try { raw = localStorage.getItem(KEY); } catch { setTrouble('blocked'); return false; }
  if (lost != null && !putBack()) { setTrouble('full'); return false; }
  if (raw && hold === 'unread') { setTrouble('reopen'); return false; }
  if (raw && !keepText(raw)) { setTrouble('full'); return false; }
  if (raw) state.kept = { ...keptNow(), ...state.kept };
  hold = null;
  return true;
}

// Under a kept name if one is free. True once it is stored.
function putBack() {
  try {
    for (let n = 1; n <= SLOTS; n++) {
      const was = localStorage.getItem(KEPT + n);
      if (was != null && was !== lost) continue;
      if (was == null) localStorage.setItem(KEPT + n, lost);
      lost = null;
      state.kept = { ...keptNow(), ...state.kept };
      return true;
    }
  } catch { /* still no room: ask again at the next save */ }
  return false;
}

// Returns true when everything is on this device.
export function save() {
  if (hold && !letGo()) return false;
  let text;
  try {
    text = JSON.stringify(state);
    localStorage.setItem(KEY, text);
  } catch (e) {
    return saveFailed(e, text);
  }
  if (trouble) setTrouble(null);
  return true;
}

function saveFailed(e, text) {
  // Make a little room and try once more. The last good save is still there, whole.
  if (text) for (const k of SPARE) {
    try {
      if (localStorage.getItem(k) == null) continue;
      localStorage.removeItem(k);
      localStorage.setItem(KEY, text);
      setTrouble(null);
      return true;
    } catch { /* still no room */ }
  }
  console.warn('Save failed', e);
  let full = false; // with nothing stored at all, "full" really means "not allowed" (some private windows)
  try { full = (/quota/i.test(e?.name) || e?.code === 22 || e?.code === 1014) && localStorage.length !== 0; } catch { /* blocked */ }
  setTrouble(full ? 'full' : 'blocked');
  return false;
}

// ---------- saves and trainers that could not be read ----------
// state.kept: { k1: { at, told } }, one for each kept text. state.aside: { trainer id: { at, told, p } }.
// Both stay on this device: never synced, never in a backup code, and sent nowhere.
export const keptList = () => [
  ...Object.entries(state.kept || {}).map(([id, x]) => ({ id, at: x.at, told: !!x.told, name: null, family: false })),
  ...Object.entries(state.aside || {}).map(([id, x]) => ({ id, at: x.at, told: !!x.told, name: typeof x.p?.name === 'string' && x.p.name ? x.p.name : 'A trainer', family: !!x.p?.family })),
];
// The words to copy. The family sign-in (all of it, the email too) and the PIN are left out, even
// when the text is damaged: whoever gets it can't use them.
export function keptText(id) {
  const a = state.aside?.[id];
  let raw = null;
  try { raw = a ? JSON.stringify(a.p) : localStorage.getItem('kaimon.save.' + id); } catch { /* storage closed */ }
  return raw == null ? null : raw
    .replace(/"sync":\{(?:"(?:[^"\\]|\\.)*"|\{(?:"(?:[^"\\]|\\.)*"|[^{}"])*\}|[^{}"])*\}/g, '"sync":{}') // whole: it can hold a small object of its own
    .replace(/"sync":\{(?!\})[^}]*(\}|$)/g, '"sync":{}') // damaged: cut to the next brace
    .replace(/"(access|refresh|pinHash)":"[^"]*("|$)/g, '"$1":""')
    .replace(/eyJ[\w-]{8,}(\.[\w-]*)+|\b[0-9a-f]{40,}\b/gi, ''); // anything still shaped like a sign-in or a PIN
}
export function dropKept(id) {
  if (state.aside?.[id]) delete state.aside[id];
  else if (state.kept?.[id]) { try { localStorage.removeItem('kaimon.save.' + id); } catch { return; } delete state.kept[id]; }
  save();
}
// A grown-up has seen the message in Grown-ups: the game itself stops mentioning it.
export function toldKept() {
  const all = [...Object.values(state.kept || {}), ...Object.values(state.aside || {})].filter((x) => !x.told);
  if (!all.length) return;
  for (const x of all) x.told = 1;
  save();
}
export const setAside = (id) => state.aside?.[id]?.p || null;

export function deviceId() {
  if (!state.device) { state.device = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); save(); }
  return state.device;
}

export const allProfiles = () => Object.values(state.profiles).sort((a, b) => a.createdAt - b.createdAt);
export const active = () => state.profiles[state.activeId] || null;
export const profileById = (id) => state.profiles[id] || null;

export function addProfile(p) {
  state.profiles[p.id] = migrate(p);
  state.activeId = p.id;
  save();
  return p;
}

export function putProfile(p) {
  state.profiles[p.id] = migrate(p);
  save();
}

export function touch(p) { p.updatedAt = Date.now(); save(); }

// Change one setting. Each setting remembers when it was changed, so family sync
// keeps the newest value of each one, even when two devices change different
// settings around the same time.
export function setSetting(p, key, value) {
  p.settings[key] = value;
  (p.setAt || (p.setAt = {}))[key] = Date.now();
  touch(p);
}

// Which land this trainer plays in now ('mul' or 'div'; lands.js reads it). It stays on
// this device and never syncs, so two devices can be in different lands.
export function setLand(p, landId) { p.land = landId; save(); landWatch.forEach((fn) => fn(landId)); }
export const landWatch = []; // called after a trainer moves to another land (app.js)

export function switchProfile(id) {
  if (state.profiles[id]) { state.activeId = id; save(); }
}

export function deleteProfile(id) {
  delete state.profiles[id];
  if (state.activeId === id) state.activeId = Object.keys(state.profiles)[0] || null;
  save();
}

export function renameProfile(id, name) {
  const p = state.profiles[id];
  if (!p) return;
  p.name = name.trim().slice(0, 16) || p.name;
  touch(p);
}

// Family trainers removed from this device only. Sync won't bring them back
// unless a grown-up adds them back. { id: name }
export const hiddenProfiles = () => state.hidden || (state.hidden = {});
export function hideProfile(id) {
  const p = state.profiles[id];
  if (p) hiddenProfiles()[id] = p.name;
  deleteProfile(id);
}
export function unhideProfile(id) { delete hiddenProfiles()[id]; save(); }

// Family sync session (tokens) for this device.
export const syncState = () => state.sync;
export function setSyncState(s) { state.sync = s; save(); }

// Parent PIN (hashed). Shared by every trainer on this device.
async function hash(pin) {
  const data = new TextEncoder().encode('kaimon:' + pin);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export const hasPin = () => !!state.pinHash;
export async function setPin(pin) { state.pinHash = await hash(pin); save(); }
export async function checkPin(pin) { return state.pinHash === await hash(pin); }
export function clearPin() { state.pinHash = null; save(); }

export function exportBackup() {
  const p = active();
  return btoa(unescape(encodeURIComponent(JSON.stringify(p))));
}

export function importBackup(code) {
  const p = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
  if (!p || !p.id || !p.facts) throw new Error('That backup code is not valid.');
  state.profiles[p.id] = migrate(p);
  // p.back: ids of events this trainer already holds that can still come down from the
  // family log under another device's name (sync.js). In a code, that is all the play that
  // was waiting to go up. Without this it would count twice after signing in. It is never
  // sent. Codes from versions before 2.0 have no p.back, only the waiting play.
  if (p.outbox.length) p.back = [...new Set([...(p.back || []), ...p.outbox.map((e) => e.id)])];
  state.activeId = p.id;
  save();
  return p;
}

export function today(t) {
  const d = t ? new Date(t) : new Date();
  const shift = dayOffset();
  if (shift) d.setDate(d.getDate() + shift);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

export const speciesIds = () => SPECIES.map((s) => s.id);
