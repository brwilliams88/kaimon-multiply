// Glitcher, drawn by Kai: the very rare one that glitches in and out.
//
//   before he is met   he flickers at the edge of an ordinary screen now and then
//   meeting him        in a practice round, in place of a wild Kaimon: a flashcard battle.
//                      Never before a trainer's first badge, and at most once a day. The
//                      chance is tiny at first and grows with right answers since he was
//                      last caught, so everybody meets him in the end. Losing to him takes
//                      nothing off it: he can be back the very next day.
//   his attacks        Glitch Blast (a wrong answer), Unknown (the next card has a number
//                      missing) and Leave (after 3 misses he is gone, for that day)
//
// Only practice on one device asks for him (js/ui/play.js). Times Two and two-device play
// never do, so he is not in game.js pickEncounter.
// Saving: the day he was met is an empty prize claim (items.js grant), 'gl:<day>'. His
// battle is a wild battle, a catch is a catch, and an Unknown card is a missing-number card.
import { byId } from '../data/creatures.js';
import { today } from './store.js';
import { IS_PREVIEW } from './env.js';
import { arrivalLevel } from './levels.js';
import { myTeam, attack } from './battle.js';
import { claimed, grant } from './items.js';

export const GLITCHER = 'glitcher';
export const MISSES = 3;         // then he uses Leave
export const UNKNOWN_EVERY = 3;  // every third card of his battle is an Unknown
// On each card: right answers since he was last caught, divided by ramp, and never over top.
// Half of all trainers meet him within about 290 right answers, and nearly all within 900.
// After a lost battle the count goes on from where it was, so the second meeting comes much
// sooner than the first: half of those who lost at 290 see him again within about 120 more
// right answers, and from 500 on within about 85, on another day. Catching him starts the
// count again, and from then on he turns up much less.
export const CHANCE = { ramp: 60000, top: 1 / 120, again: 0.25 };

const KEY = /^gl:(\d{4}-\d\d-\d\d)$/;
export const metKey = (day) => `gl:${day}`;
export const lastMet = (p) => Object.keys(p?.got || {}).map((k) => KEY.exec(k)?.[1]).filter(Boolean).sort().pop() || null;
export const anyBadge = (p) => Object.values(p?.battles?.champs || {}).some(Boolean);
export const glitcherCaught = (p) => !!p?.dex?.[GLITCHER]?.caught;
// Right answers since the day he was last caught (all of them if he never was).
// A catch saved under a clock set far ahead must not hide him until that date: a day that
// has not come yet is left out, and the first catch, or else no catch, counts instead.
export function rightSince(p, now = Date.now()) {
  const e = p?.dex?.[GLITCHER], t = today(now);
  const day = e?.caught ? [e.last, e.first].filter(Boolean).map((x) => today(x)).filter((d) => d <= t).sort().pop() : null;
  return day ? Object.entries(p.play || {}).reduce((n, [d, r]) => n + (d > day ? r.c || 0 : 0), 0) : p?.stats?.correct || 0;
}
export function glitcherChance(p, now = Date.now()) {
  if (!p || !anyBadge(p) || claimed(p, metKey(today(now)))) return 0;
  if (IS_PREVIEW && String(p.id).startsWith('test-glitch-')) return 1; // the test trainer (testTrainers.js)
  return Math.min(CHANCE.top, rightSince(p, now) / CHANCE.ramp) * (glitcherCaught(p) ? CHANCE.again : 1);
}
// Is he on this card? It never rolls when he can't be.
export function glitchesIn(p, r = Math.random, now = Date.now()) {
  const c = glitcherChance(p, now);
  return c > 0 && r() < c;
}
export const metGlitcher = (p, now = Date.now()) => grant(p, metKey(today(now)), []);
// Could he flicker at the edge of a screen? Only for a trainer who hasn't met him yet.
export const canFlicker = (p) => !!p && anyBadge(p) && !lastMet(p) && !glitcherCaught(p);

// ---------- a big wild battle ----------
// HP and damage so that a win takes between lo and hi right answers, whatever the Buddy:
// each hit is kept between a hi-th and a lo-th of the HP.
export function evenHits(p, species, [lo, hi]) {
  const me = myTeam(p)[0];
  const hp = Math.round(Math.max(120, attack(me, 0.8, 1, { species }).dmg * ((lo + hi) / 2)));
  return { hp, soften: (dmg) => Math.max(Math.ceil(hp / hi), Math.min(Math.floor(hp / lo), dmg)) };
}
// What battle.js needs for him (wild.big there).
export function glitcherBattle(p) {
  const species = byId(GLITCHER);
  return {
    species, lv: arrivalLevel(p, species),
    big: {
      ...evenHits(p, species, [8, 12]), type: 'shadow', glitch: true, misses: MISSES,
      unknown: (n) => n % UNKNOWN_EVERY === UNKNOWN_EVERY - 1,
      attack: 'Glitch Blast', hello: 'Glitcher glitched in!', call: 'Glitcher!', sub: 'Is he here? Is he there?',
      worn: 'Glitcher stopped flickering. Throw a ball!',
      gone: 'Glitcher used Leave!', goneLine: 'He glitched away. Nothing is lost, and he will be back another day.',
      leave: 'Glitcher will glitch away. He can turn up again another day, and your answers still count.',
    },
  };
}
