// Shiny Buddies: a trainer who has caught a shiny one can pick which color their own Kaimon
// wears, normal or shiny, and it shows wherever their Kaimon does (Home, battles, practice).
//
// The pick is a setting on the trainer: settings.shinyOn = { rivlet: 1 } (1 shiny, 0 normal),
// by species id. The newest pick wins on every family device (MY_SETTINGS in sync.js).
// Only a catch makes a shiny: nothing here adds one. A shiny that evolves stays shiny, so a
// later form can be shiny too once an earlier one was caught that way, and it keeps the
// earlier form's pick until it gets its own.
import { lineOf } from '../data/creatures.js';
import { setSetting } from './store.js';
import { creatureArt } from './art.js';

const upTo = (s) => lineOf(s).filter((x) => x.stage <= s.stage).reverse(); // this form first, then the ones before it
const picksOf = (p) => { const x = p.settings?.shinyOn; return x && typeof x === 'object' ? x : {}; };
export const hasShiny = (p, s) => !!p && !!s && upTo(s).some((x) => p.dex?.[x.id]?.shiny > 0);
export function shinyOn(p, s) {
  if (!hasShiny(p, s)) return false;
  const picks = picksOf(p), own = upTo(s).find((x) => x.id in picks);
  return own ? !!picks[own.id] : false;
}
export function setShiny(p, s, on) {
  if (!hasShiny(p, s)) return false;
  setSetting(p, 'shinyOn', { ...picksOf(p), [s.id]: on ? 1 : 0 });
  return true;
}
// The picture of a trainer's own Kaimon, in the color they picked.
export const mineArt = (p, s, opt = {}) => creatureArt(s, { ...opt, shiny: shinyOn(p, s) });
