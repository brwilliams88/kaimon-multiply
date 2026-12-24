// The lands of the game. Multara is multiply (the first game) and Dividia is
// divide. Each land has ten regions, one per number. A later land (add, subtract)
// is one more row in LANDS and ten more regions; nothing else should need to know.
//
// Two kinds of keys:
//   region key  'm7' or 'd7'  names a region anywhere in code
//   save key    7 or 'd7'     what is stored and sent (battles.champs, reward keys,
//               settings, events). Multara keeps its plain numbers, so old saves
//               and older devices still match. Dividia is never a plain number.
// Every function here takes either one. In the rest of the code `table` is a save key.
import { REGIONS } from '../data/creatures.js';

export const LANDS = [
  { id: 'mul', name: 'Multara', op: 'mul', sym: '×', verb: 'times' },
  { id: 'div', name: 'Dividia', op: 'div', sym: '÷', verb: 'divided by' },
];
export const landById = (id) => LANDS.find((l) => l.id === id) || LANDS[0];
const PREFIX = { mul: 'm', div: 'd' };

// Dividia's ten regions, in order. Most leader names are stand-ins and may change.
const DIVIDIA = [
  { name: 'Lonestar Dunes', type: 'cosmic', badge: 'Lone Star Badge', champion: 'Starkeeper Solo' },
  { name: 'Halfmoon Harbor', type: 'water', badge: 'Halfmoon Badge', champion: 'Luna' },
  { name: 'Clover Fields', type: 'leaf', badge: 'Clover Badge', champion: 'Farmer Trey' },
  { name: 'Foursquare Quarry', type: 'stone', badge: 'Square Badge', champion: 'Mason Quad' },
  { name: 'Highfive Volcano', type: 'fire', badge: 'Highfive Badge', champion: 'Chief Cinco' },
  { name: 'Honeycomb Hollow', type: 'spark', badge: 'Honey Badge', champion: 'Seb-Bee' },
  { name: 'Rainbow Falls', type: 'frost', badge: 'Prism Badge', champion: 'Iris' },
  { name: 'Octo Docks', type: 'metal', badge: 'Anchor Badge', champion: 'Dockmaster Otto' },
  { name: 'Cloud Nine', type: 'wind', badge: 'Cloud Badge', champion: 'Pilot Nina' },
  { name: 'Countdown Castle', type: 'shadow', badge: 'Countdown Badge', champion: 'Count Tenn' },
];

// A region: { key, land, n, table (its save key), name, type, badge, champion }.
const ALL = [
  ...REGIONS.map((r) => ({ ...r, key: 'm' + r.table, land: 'mul', n: r.table })),
  ...DIVIDIA.map((r, i) => ({ ...r, key: 'd' + (i + 1), land: 'div', n: i + 1, table: 'd' + (i + 1) })),
];
const BY_KEY = new Map(ALL.map((r) => [r.key, r]));

// 7, '7' or 'm7' -> 'm7'. 'd7' -> 'd7'. Anything else -> null.
export function regionKey(k) {
  const s = /^\d+$/.test(String(k)) ? 'm' + k : String(k);
  return BY_KEY.has(s) ? s : null;
}
export const regionByKey = (k) => BY_KEY.get(regionKey(k)) || null;
export const regionsOf = (landId) => ALL.filter((r) => r.land === landId);
export const keyOf = (landId, n) => (PREFIX[landId] || 'm') + n;
export const saveKeyOf = (k) => regionByKey(k)?.table ?? null;
export const landOfKey = (k) => regionByKey(k)?.land || 'mul';
export const numberOf = (k) => regionByKey(k)?.n ?? 0;
export const landOfFact = (factId) => (String(factId).includes('/') ? 'div' : 'mul');

// A region's facts in a few letters: "7s" in Multara, "÷7s" in Dividia.
export const regionTag = (k) => { const r = regionByKey(k); return !r ? '' : (r.land === 'div' ? '÷' : '') + r.n + 's'; };

// ---------- the trainer's land ----------
// Which land this trainer is in now. It stays on this device (setLand in store.js).
export const currentLand = (profile) => landById(profile?.land).id;

// Has this trainer started playing in a land? The ferry's fare is one answer there, saved like
// any other card, so an answer or two on a day may only be fares: a day with at least
// STARTED_AT answers counts, and so does any play from before the days were kept.
export const STARTED_AT = 3;
export function startedLand(profile, landId = currentLand(profile)) {
  const days = Object.values(profile?.play || {}).map((d) => Object.values((landId === 'mul' ? d.t : d.td) || {}).reduce((n, x) => n + (x[0] || 0), 0));
  if (days.some((n) => n >= STARTED_AT)) return true;
  const all = Object.entries(profile?.facts || {}).reduce((n, [id, r]) => n + (landOfFact(id) === landId ? r?.a || 0 : 0), 0);
  return all > days.reduce((n, x) => n + x, 0);
}

// The regions a grown-up has turned on, as save keys in order. None set (or none
// left on) means all ten. Multara: settings.tables. Dividia: settings.divTables.
export function tablesFor(profile, landId = currentLand(profile)) {
  const s = profile?.settings || {};
  const all = regionsOf(landId).map((r) => r.table);
  if (landId === 'mul') return s.tables?.length ? s.tables : all;
  // Plain numbers are read too, so either way of writing the setting works.
  const on = (Array.isArray(s.divTables) ? s.divTables : []).map((x) => (typeof x === 'number' ? keyOf(landId, x) : String(x)));
  const list = all.filter((t) => on.includes(t));
  return list.length ? list : all;
}
// In region order, whatever order they were turned on in.
export const sortTables = (tables) => [...tables].sort((a, b) => numberOf(a) - numberOf(b));

// A day's answers in one region, from its play record: [answers, right].
// Multara counts live in r.t (as always), Dividia's in r.td.
export const dayTally = (rec, k) => (landOfKey(k) === 'mul' ? rec?.t?.[saveKeyOf(k)] : rec?.td?.[k]) || [0, 0];
