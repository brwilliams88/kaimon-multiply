// Catching up after an update. Family devices don't all update on the same day, so an
// older version can read past things in the family log that it doesn't know yet (a new
// Kaimon, a new kind of event). After an update, each family trainer's log is read once
// more and only what was missed is added. Safe to run any number of times.
//
// p.caughtUp = { v, k }: the SCHEMA this trainer's log was last read with, and the event
// kinds that version could use. No stamp means a version before 1.2.3.
//
// When a new version adds Kaimon, event kinds or fields older versions don't know:
//   1. add its new event kinds to KINDS,
//   2. raise SCHEMA by 1, and every device catches up on its first sync,
//   3. for new fields on old events, add a step to LATER.
// Never add to the OLD_ lists: they are what 1.2.2 knew.
import { newProfile } from './store.js';
import { mergeMonsSnap } from './levels.js';
import { applyMega, mergeMegaSnap } from './megas.js';
import { mergeDates } from './actions.js';

export const SCHEMA = 3; // 1: v1.2.3. 2: v2.0 (Dividia). 3: v2.1.1 (Kaidex dates)
export const OLD_KINDS = ['a', 'seen', 'esc', 'catch', 'ball', 'item', 'sight', 'sess', 'open', 'bonus', 'mega', 'evo', 'bud', 'tip', 'got', 'stamp', 'battle', 'sup', 'pal', 'pa', 'pc', 'team', 'rsv', 'use', 'prize', 'bolt', 'snap'];
// Every event kind this version can apply (actions.js, items.js, coop.js, sync.js).
export const KINDS = [...OLD_KINDS, 'rsd'];
// Extra steps: (p, { scratch, events, from }) => void. scratch: the same trainer rebuilt
// from the whole log by this version. events: that log, oldest first. from: the SCHEMA
// before (0: none). A step can run more than once, so it must not add the same thing twice.
export const LATER = [
  // 2.0: answers per Dividia region (play[day].td, see apply in actions.js). Older versions
  // kept everything else about a division answer, but not this count. Every answer is in the
  // day's total (a) and every times table answer in t, so what is left over is division: a
  // day is only filled in when it is short, and never past its total. The bigger count wins.
  function dividiaDays(p, { scratch, from }) {
    if (from >= 2) return;
    const sum = (o) => Object.values(o || {}).reduce((n, x) => n + (x[0] || 0), 0);
    for (const [day, { td }] of Object.entries(scratch.play)) {
      const r = p.play[day];
      if (!td || !r) continue;
      const division = (r.a || 0) - sum(r.t), next = { ...r.td };
      if (sum(r.td) >= division) continue;
      for (const [region, [a, c]] of Object.entries(td)) {
        const was = next[region] || [0, 0];
        next[region] = [Math.max(was[0], a), Math.max(was[1], c)];
      }
      if (sum(next) <= division) r.td = next;
    }
  },
  // 2.0: right missing-number cards (p.bridge). The rebuilt count is the whole family's.
  function bridgeCards(p, { scratch }) { if (scratch.bridge > (p.bridge || 0)) p.bridge = scratch.bridge; },
  // 2.0: a saved Dividia Gym Rush that came in a first snapshot ('rsd' events are kinds of their own).
  function dividiaRush(p, { scratch }) { if (scratch.rushDiv && (scratch.rushDiv.at || 0) > (p.rushDiv?.at || 0)) p.rushDiv = scratch.rushDiv; },
  // 2.1.1: Kaidex dates and the got-away count from before a trainer's first backup. Every
  // snapshot carries them, but older versions left them out when they read one. Only for
  // Kaimon this trainer has met here, and the bigger count wins, so nothing is added twice.
  function kaidexDates(p, { scratch }) {
    for (const [id, r] of Object.entries(scratch.dex || {})) {
      const e = p.dex[id];
      if (!e) continue;
      mergeDates(e, e.caught ? r : { firstSeen: r.firstSeen });
      if (r.esc > (e.esc || 0)) e.esc = r.esc;
    }
  },
];
// 2.0 also saves these, and none of them needs a step here:
//   settings.divTables  comes with the family's trainer row, and 1.2.3 passes it on as it is
//   land                which land this device is in: never sent, and Multara until picked
//   d.q on an answer    says how the card was asked. Only p.bridge comes from it (see above)

const OLD_SPECIES = new Set('kaimo kaizen kaizenith kaiko kaiflare kaiblaze kipbun kiplume kipstar mossfawn fernbuck elderoak unibud puddlepup wavehound tsunamastiff twinfin duoshark kindlekid cinderam triblaze coalbit magmaw zippit gustwing quadrastorm nimbaa voltfoal thundermare stormstallion fivolt pentavolt gemmo quartzadillo hexaguard glimmole flurrypup rimewolf blizzardfang snoozle yetitan bolty gearpus octomech arachnut kittnyx duskprowl ninefang lumoth moonmonarch twinklesaur meteorex supernovasaur saturnail multiplix aurorix hundragon papazilla mythic kairos'.split(' '));
const OLD_MEGAS = new Set(['kaizenith', 'kaiblaze', 'kipstar', 'elderoak', 'triblaze', 'blizzardfang', 'octomech', 'supernovasaur']);
const OLD_FLOORS = new Set(['1', '2', '3']);

export const stamp = (p) => { p.caughtUp = { v: SCHEMA, k: [...KINDS] }; delete p.cut; return p; };
export const needsCatchUp = (p) => !!p.family && (p.caughtUp?.v || 0) < SCHEMA;

const newOnly = (o, old) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => !old.has(k)));

// rows: this trainer's whole family log, oldest first, up to where this device has read.
// p.cut: how far the older version had read (seq). me: this device's id. applyOne(p, ev).
export function catchUp(p, rows, { cut = p.cut || 0, me = null, applyOne }) {
  const from = p.caughtUp?.v || 0;
  const could = new Set(p.caughtUp?.k || OLD_KINDS);
  const can = new Set(KINDS);
  // 1. Kinds the older version skipped. Later ones came in after the update, and this
  // device's own were applied when they happened.
  for (const r of rows) if (can.has(r.k) && !could.has(r.k) && r.seq <= cut && r.device !== me) applyOne(p, r);
  // 2. Mega forms of new Kaimon. Unlocking one twice costs nothing (megas.js).
  for (const r of rows) if (r.k === 'mega' && !OLD_MEGAS.has(r.d?.n)) applyMega(p, r.d, r.t);
  // 3. Levels of new Kaimon and new Tower floors, from a rebuilt copy. The bigger number
  // wins, so nothing is added twice. Kaimon every version knows are left alone.
  const s = newProfile(p.name, p.avatar, p.id);
  s.starter = p.starter; s.createdAt = p.createdAt; s.settings = { ...p.settings };
  const ids = new Set(rows.map((r) => r.id));
  const events = [...rows, ...(p.outbox || []).filter((e) => !ids.has(e.id))];
  for (const e of events) { try { applyOne(s, e); } catch { /* one odd event: keep going */ } }
  mergeMonsSnap(p, { mons: newOnly(s.mons, OLD_SPECIES) });
  const megas = newOnly(s.megas, OLD_MEGAS);
  if (Object.keys(megas).length) mergeMegaSnap(p, megas);
  for (const [n, f] of Object.entries(newOnly(s.tower?.floors, OLD_FLOORS))) {
    const T = p.tower || (p.tower = { floors: {} });
    if (!T.floors[n]) T.floors[n] = { ...f };
  }
  for (const step of LATER) step(p, { scratch: s, events, from });
  return stamp(p);
}
