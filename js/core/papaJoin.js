// Papazilla and Halfzilla join trainers who keep beating Boss Papa: 3 wins at Papa's Gym
// for Papazilla, 3 at his second gym for Halfzilla. Every win is a flashcard battle.
//
// Nothing new is saved. The wins are the ones already counted and synced (battles.boss and
// battles.champs.dpapa), and joining is a plain 'catch' event, always the same: level 45,
// never shiny, first of its kind. It is only given to a trainer who doesn't have it. If two
// devices that can't see each other both reach the third win, both events say the same
// thing, so the trainer still has one, at the same level, with no extra XP.
//
// The event is saved together with the win (or on Home, for wins from before this). The
// fun part, Boss Papa's grumbling, is only a picture show. Until it has been watched, this
// device keeps a note of its own (never sent), so closing the app halfway loses nothing.
import { emit } from './actions.js';
import { byId } from '../data/creatures.js';
import { PAPA2_KEY } from './battle.js';

export const JOIN_WINS = 3;
const JOIN_LV = 45; // the same as arrivalLevel gives them (levels.js)
const WHO = {
  papa: { id: 'papazilla', wins: (p) => p.battles?.boss || 0 },
  papa2: { id: 'halfzilla', wins: (p) => p.battles?.champs?.[PAPA2_KEY] || 0 },
};
const has = (p, id) => !!p.dex?.[id]?.caught;

// Who has earned a place on the team and isn't there yet.
export const papaReady = (p) => Object.values(WHO).filter((x) => x.wins(p) >= JOIN_WINS && !has(p, x.id)).map((x) => x.id);

// Gives them, and notes that this device still has to show it. Returns the new ones. The
// caller saves right after, so the win and the catch are stored and sent as one.
export function papaJoins(p) {
  const ids = papaReady(p);
  for (const id of ids) { note(p.id, id, true); emit(p, 'catch', { n: id, s: 0, g: 0, lv: JOIN_LV }); }
  return ids;
}

// ---------- what this device still has to show ----------
const KEY = 'kaimon.papaJoin';
const read = () => { try { const x = JSON.parse(localStorage.getItem(KEY) || '{}'); return x && typeof x === 'object' ? x : {}; } catch { return {}; } };
function note(pid, id, on) {
  const all = read(), left = (all[pid] || []).filter((x) => x !== id);
  if (on) left.push(id);
  if (left.length) all[pid] = left; else delete all[pid];
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* private mode: it joins without the show */ }
}
export const papaToShow = (p) => (read()[p.id] || []).filter((id) => has(p, id) && byId(id));
export const papaShown = (p, id) => note(p.id, id, false);

// One line for the gym's sheet and the battle intro. key: 'papa' or 'papa2'. '' before the
// first win, so the sheet can say its own thing (how to open the gym, "Boss Papa is waiting").
export function papaJoinLine(p, key) {
  const x = WHO[key];
  if (!x) return '';
  const name = byId(x.id).name, wins = x.wins(p), left = JOIN_WINS - wins;
  if (has(p, x.id)) return `${name} trains with you now!`;
  if (left <= 0) return `${name} is packing its gym bag. It wants to join you!`;
  return wins ? `Beat Boss Papa ${left} more time${left === 1 ? '' : 's'} and ${name} may want to join you.` : '';
}
