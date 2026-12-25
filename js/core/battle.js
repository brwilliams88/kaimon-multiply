// Kaimon core battle rules. Every move is an answer: a right answer attacks,
// a wrong answer lets the other side hit back. Subject packs only supply the cards.
import { SPECIES, byId, MYTHIC_ID } from '../data/creatures.js';
import { regionByKey, regionsOf, numberOf, regionTag, tablesFor, sortTables } from './lands.js';
import { tableTier, levelRank, levelOf, factsForTables } from './facts.js';
import { roster, buddyOf, current, ownedList, hpForLevel, powerForLevel } from './levels.js';
import { towerOpponent, towerReward } from './tower.js'; // Hundred Tower hook
import { megaForm, MEGA_HP, MEGA_POWER } from './megas.js'; // Mega hook
import { birdOpponent, birdReward } from './isle.js'; // the Cave of X
import { tagOpponent } from './nozomi.js'; // Nozomi's Swim Lessons
import { matchup } from '../data/types.js'; // type matchups
import { regionSpecies } from './game.js';
import { RIVAL, RIVAL_NAME, PAPA2 } from '../data/dividia.js';
import { gymNeedsBronze } from './surprise.js'; // a surprise's gym rule

export const MY_HP = 40;      // a Lv 5 Kaimon (HP grows with level: levels.js)
export const HIT_BACK = 12;   // damage you take on a wrong answer

// Kai's mythic line is the strongest in the game, by a lot. Kairo and Kairos have
// huge HP (a normal Kaimon has 40, Papazilla 80). Their attack comes from how well
// the trainer answers: a quick right answer hits very hard, and every right answer
// in a row adds more (up to +60%). A slow answer hits about like anyone else.
const MYTHIC = { 1: { hp: 120, base: 4, perPower: 46 }, 2: { hp: 200, base: 4, perPower: 62 } };
const COMBO_STEP = 0.12, COMBO_MAX = 0.6; // mythic bonus per right answer in a row
const mythicStats = (sp) => sp.type === 'mythic' ? MYTHIC[sp.stage] || MYTHIC[1] : null;
// HP from level. Kairo and Kairos keep their own HP whatever their level. A Mega form adds MEGA_HP.
export const maxHpFor = (sp, lv = 5) => mythicStats(sp)?.hp || hpForLevel(lv) + (sp.megaForm ? MEGA_HP : 0); // Mega hook

// Power meter: full for a quick answer, slowly drains, never runs out.
// 1.0 at 1.5 seconds or faster, about 0.5 at 5 seconds, floor 0.15.
export function powerFor(ms) {
  const p = 1 - (ms - 1500) / 7000;
  return Math.max(0.15, Math.min(1, p));
}
export const powerLabel = (pw) => pw >= 0.9 ? 'Perfect' : pw >= 0.6 ? 'Great' : 'Nice';

// The Kaimon a trainer from that region may bring.
const regional = (t) => regionSpecies(t).filter((s) => !s.wildOnly);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// Your battle team: your Buddy leads, then the two you picked on the trainer page
// (p.team, species ids). Until you pick, it's your strongest, one from each family line.
export function teamPicks(profile, R = roster(profile)) {
  const buddy = buddyOf(profile, R);
  const out = [];
  for (const id of profile.team || []) {
    const m = current(R, id);
    if (m && m.key !== buddy.key && !out.some((x) => x.key === m.key)) out.push(m);
  }
  return out.slice(0, 2);
}

// Team members as Kaimon from levels.js: { key, species, level, ... }.
export function teamMons(profile, R = roster(profile)) {
  const buddy = buddyOf(profile, R);
  const team = [buddy, ...teamPicks(profile, R)];
  // Fill empty spots with the strongest, one from each line, so the team has variety.
  const lines = new Set(team.map((m) => m.species.line));
  for (const m of ownedList(profile, R)) {
    if (team.length >= 3) break;
    if (lines.has(m.species.line) || team.some((x) => x.key === m.key) || !(typeof m.species.region === 'number' || regionByKey(m.species.region))) continue;
    lines.add(m.species.line);
    team.push(m);
  }
  return team;
}

export function myTeam(profile) {
  return teamMons(profile).map((m) => { const s = megaForm(profile, m.species); return { species: s, key: m.key, lv: m.level, hp: maxHpFor(s, m.level), max: maxHpFor(s, m.level) }; }); // Mega hook: Mega forms battle
}

// Opponents. kind: 'champ' (one table: a save key, 7 or 'd7'), 'grunt' (Team Papa
// ambush), 'boss' (Boss Papa). Ambushes and quizzes ask the land the trainer is in;
// Boss Papa belongs to Multara and always asks its tables.
export function opponent(profile, kind, table, grunt) {
  if (kind === 'tower') return towerOpponent(profile, table); // Hundred Tower hook: table is the floor
  if (kind === 'nozomi') return tagOpponent(profile); // Nozomi's tag team battle
  if (kind === 'isle') return birdOpponent(profile); // the Cave of X: XYbuddy
  if (kind === 'rival') return rivalOpponent(profile, table);
  if (kind === 'champ' && table === 'd1') return littleLeader(profile);
  if (kind === 'champ') {
    const r = regionByKey(table);
    const beaten = profile.battles.champs[table] || 0;
    const mons = regional(table);
    const lines = [...new Set(mons.map((s) => s.line))];
    const big = lines.find((l) => mons.filter((s) => s.line === l).length >= 2) || lines[0];
    const other = lines.find((l) => l !== big) || big;
    const aceStage = Math.min(beaten ? 3 : 2, mons.filter((s) => s.line === big).length);
    const team = [
      mons.find((s) => s.line === other && s.stage === 1),
      mons.find((s) => s.line === big && s.stage === aceStage),
    ];
    // Two gyms have a team picked by hand. Seb-Bee brings only bees. Dockmaster Otto's star
    // has eight arms, like the 8s, and it is always in its Mega form.
    if (table === 'd6') team[0] = mons.find((s) => s.line === 'buzzlet' && s.stage === aceStage - 1);
    if (table === 'd8') { team[0] = byId('clampion'); team[1] = asMega('octobuddy'); }
    const hp = beaten ? 64 : 55;
    return {
      kind, table, name: r.champion, title: `${regionTag(table)} Gym Leader · ${r.name}`, rematch: beaten > 0,
      team: team.map((s, i) => ({ species: s, lv: foeLevel(table, beaten, i), hp: hp + i * 5, max: hp + i * 5 })),
      tables: [table],
    };
  }
  const tables = kind === 'boss' ? tablesFor(profile, 'mul') : kind === 'dboss' ? tablesFor(profile, 'div') : tablesFor(profile);
  const local = new Set(tables.flatMap(regional));
  // Teacher K's Pop Quiz: once a week, built from the facts that keep getting away.
  if (kind === 'quiz') {
    const facts = quizFacts(profile, tables);
    const finals = SPECIES.filter((s) => s.stage === 3 && local.has(s));
    const pool = finals.length >= 3 ? finals : SPECIES.filter((s) => typeof s.region === 'number' && s.region > 0 && s.stage >= 2);
    const team = [];
    while (team.length < 3) { const s = pick(pool); if (!team.includes(s)) team.push(s); }
    return {
      kind, table: null, name: 'Teacher K', title: 'Pop Quiz', rematch: false,
      team: team.map((s, i) => ({ species: s, lv: 22 + i * 2, hp: 50 + i * 5, max: 50 + i * 5 })),
      tables, facts,
    };
  }
  if (kind === 'grunt') {
    const g = grunt >= 1 && grunt <= GRUNTS.length ? grunt - 1 : Math.floor(Math.random() * GRUNTS.length);
    const t = pick(tables);
    const s = pick(regional(t).filter((x) => x.stage === 1));
    return {
      kind, table: t, name: GRUNTS[g], grunt: g + 1, title: 'Team Papa', rematch: false,
      team: [{ species: s, lv: 4 + numberOf(t), hp: 50, max: 50 }],
      tables,
    };
  }
  if (kind === 'dboss') return papa2(profile, tables);
  // Boss Papa: two big regional Kaimon, then Papazilla.
  const finals = SPECIES.filter((s) => s.stage === 3 && local.has(s));
  const a = pick(finals.length ? finals : SPECIES.filter((s) => s.stage === 3 && typeof s.region === 'number' && s.region > 0));
  const b = pick((finals.length > 1 ? finals : SPECIES.filter((s) => s.stage === 3 && typeof s.region === 'number' && s.region > 0)).filter((s) => s.id !== a.id));
  return {
    kind, table: null, name: 'Boss Papa', title: 'Papa\u2019s Gym, the final gym', rematch: profile.battles.boss > 0,
    team: [{ species: a, lv: 30, hp: 60, max: 60 }, { species: b, lv: 32, hp: 60, max: 60 }, { species: byId('papazilla'), lv: 40, hp: 80, max: 80 }],
    tables,
  };
}

// ---------- Dividia's special battles ----------
const foe = (id, lv, hp, extra = {}) => ({ species: byId(id), lv, hp, max: hp, ...extra });
const asMega = (id) => { const s = byId(id); return { ...s, name: s.mega.name, megaForm: true }; };
// The first gym is the friendliest: small Kaimon, then Wholowl, who watches the one star, at Lv 9.
function littleLeader(profile) {
  const r = regionByKey('d1'), beaten = profile.battles.champs.d1 || 0, up = beaten ? 8 : 0;
  return {
    kind: 'champ', table: 'd1', name: r.champion, title: `${regionTag('d1')} Gym Leader · ${r.name}`, rematch: beaten > 0,
    team: [foe('wholet', 5 + up, 36 + up), foe('splitten', 7 + up, 36 + up), foe('wholowl', 9 + up, 48 + up)], tables: ['d1'],
  };
}
// The rival battles you once you have 3, 6 and 9 Dividia badges, with the facts of the
// gyms you have already won.
export const RIVAL_AT = [3, 6, 9];
export const rivalKey = (n) => 'drival' + n;
export const divBadges = (p) => regionsOf('div').filter((r) => p.battles?.champs?.[r.table]).map((r) => r.table);
export const rivalReady = (p) => RIVAL_AT.find((n) => divBadges(p).length >= n && !p.battles?.champs?.[rivalKey(n)]) || null;
function rivalOpponent(profile, n) {
  n = RIVAL[n] ? +n : 3;
  const R = RIVAL[n], won = divBadges(profile);
  return {
    kind: 'rival', table: rivalKey(n), stage: n, name: RIVAL_NAME, title: 'Your rival', rematch: !!profile.battles.champs[rivalKey(n)],
    team: R.team.map(([id, lv, hp]) => foe(id, lv, hp)), tables: won.length ? won : tablesFor(profile, 'div'), says: R,
  };
}
// Papa's Gym, the second location. It opens with every Dividia badge. When Halfzilla is
// beaten it splits in two, then in four (split: how many small ones come out together).
export const PAPA2_KEY = 'dpapa';
export const papa2Open = (p) => tablesFor(p, 'div').every((t) => p.battles?.champs?.[t]);
export const papa2Won = (p) => (p.battles?.champs?.[PAPA2_KEY] || 0) > 0;
function papa2(profile, tables) {
  const big = SPECIES.filter((s) => s.land === 'div' && regionByKey(s.region) && s.stage === 3).sort(() => Math.random() - 0.5);
  const mine = big.filter((s) => tables.includes(s.region));
  const [a, b] = [...mine, ...big.filter((s) => !mine.includes(s))];
  return {
    kind: 'dboss', table: PAPA2_KEY, name: 'Boss Papa', title: 'Papa’s Gym, the second location', rematch: papa2Won(profile),
    finale: true, // two halves and a Final rep (finale.js)
    team: [foe(a.id, 30, 55), foe(b.id, 32, 55), foe('halfzilla', 42, 48), foe('halfzilla', 21, 28, { split: 2 }), foe('halfzilla', 10, 20, { split: 4 })],
    tables, says: PAPA2,
  };
}

// Opponents show a level too. It's for looks: their HP stays as set above.
// A Gym Leader's Kaimon: about Lv 5 for the 1s up to Lv 23 for the 10s, more in a rematch.
export const foeLevel = (table, beaten, i) => 3 + 2 * numberOf(table) + i * 2 + (beaten ? 8 : 0);

// In the same order as their art (assets/trainers/grunt-1 to grunt-6).
export const GRUNTS = ['Grunt Squat Sam', 'Grunt Jump Rope Jo', 'Grunt Deadlift Dan', 'Grunt Kettlebell Kat', 'Grunt Med Ball Max', 'Grunt Snatch Sasha'];

// Damage for a right answer. foe (optional): the Kaimon being hit, for type matchups
// (data/types.js): x1.5 when your type is strong against it, x0.75 when weak.
// Worked out the same way on every device, so nothing new needs to sync.
export function attack(mine, power, streak, foe = null) {
  const crit = power >= 0.9;
  const special = streak > 0 && streak % 3 === 0;
  const my = mythicStats(mine.species);
  // Everyone else: damage grows with level (+1 every 5 levels); a Mega form hits harder.
  let dmg = my ? (my.base + my.perPower * power) * (1 + Math.min(COMBO_MAX, COMBO_STEP * Math.max(0, streak - 1))) : 8 + 10 * power + powerForLevel(mine.lv || 1) + (mine.species.megaForm ? MEGA_POWER : 0); // Mega hook
  if (crit) dmg *= 1.5;
  if (special) dmg *= 1.5;
  const m = foe ? matchup(mine.species, foe.species) : { mult: 1, eff: null };
  dmg *= m.mult;
  return { dmg: Math.round(dmg), crit, special, eff: m.eff, why: m.why || '' };
}

// Split Strike (Dividia battles). Every right answer fills the meter by one. Once it is
// full, the next right answer splits your Kaimon into as many small copies as the answer
// and they all hit together. Then the meter starts over, so it is at most every 4th right
// answer. A miss leaves the meter as it is, and so does a 1 (one copy is no split).
export const SPLIT = { fill: 3, bonus: 1.6 };
// One right answer: { meter, strike }.
export const splitStep = (meter, answer = 2) => ((meter || 0) >= SPLIT.fill ? { meter: answer > 1 ? 0 : meter, strike: answer > 1 } : { meter: (meter || 0) + 1, strike: false });
// The hit it makes. It takes the place of a special move, so the two never pile up.
export const splitHit = (hit) => ({ ...hit, special: false, split: true, dmg: Math.round((hit.dmg / (hit.special ? 1.5 : 1)) * SPLIT.bonus) });

// ---------- Dividia battles last long enough for Split Strike ----------
// A trainer stronger than a gym was built for used to win in 4 or 5 cards, so Split Strike
// was hardly ever seen. For a stronger team, the HP of the Dividia Gym Leaders, the rival
// and Papa's second gym goes up until a perfect, quick run with the Buddy takes `goal`
// right answers. Damage never changes and HP never goes down. Multara, wild battles, the
// Tower and Times Two never come here. Worked out when a battle starts, never saved.
//   first: the fewest right answers once a team is as strong as the gym (one Split Strike)
//   goal, last: right answers for a strong team, and for the last rival
//   finale: the same for Papa's second gym. Its two halves (finale.js) add the rest
//   ramp: how many levels past the gym it takes to get there
//   cap: right answers at this trainer's usual speed with some misses, so a slow kid is not
//        stuck
//   bad: the same for an unlucky battle: slower than usual (power times 0.75), runs of
//        right answers a quarter as long, and a Buddy that can faint. Real luck varies a
//        little more, so 12 here keeps a battle within 14 right answers (tools/split-sim.mjs).
//        Only a battle that was longer than that before stays so (HP never goes down).
export const LONG = { first: 5, goal: 8, last: 10, finale: 8, ramp: 10, cap: 11, bad: 12 };
// How strong a hit is, as a level: a Mega form or Kairo counts for many more.
const strength = (m) => { const my = mythicStats(m.species); return my ? (my.base + my.perPower - 18) * 5 : (m.lv || 1) + (m.species.megaForm ? MEGA_POWER * 5 : 0); };
// Right answers a team needs to beat another with its HP times k. mine: the Buddy first; it
// plays until it faints. run: right answers in a row before each miss.
function cardsToWin(mine, team, k, power, run = Infinity) {
  let n = 0, meter = 0, me = 0, left = mine[0].max ?? Infinity;
  for (const m of team) {
    let hp = Math.round(m.base * k);
    while (hp > 0 && n < 99) {
      const st = splitStep(meter), hit = attack(mine[me], power, (n % run) + 1, m);
      meter = st.meter; n++;
      hp -= (st.strike ? splitHit(hit) : hit).dmg;
      if (n % run === 0 && (left -= HIT_BACK) <= 0 && me < mine.length - 1) left = mine[++me].max ?? Infinity;
    }
  }
  return n;
}
// How this trainer usually does on these facts: how quick (5 seconds if we don't know yet)
// and how many are right (80% if we don't know).
function usual(profile, tables) {
  let a = 0, c = 0, ms = 0;
  for (const id of factsForTables(tables)) { const r = profile.facts?.[id]; if (r?.c) { a += r.a || r.c; c += r.c; ms += r.ms || 0; } }
  return { power: powerFor(c ? ms / c : 5000), acc: a ? c / a : 0.8 };
}
// Sets the HP of opp's team for this team (mine: from myTeam). Call it again if the team changes.
export function stretch(profile, opp, mine) {
  const last = opp.kind === 'dboss' || (opp.kind === 'rival' && opp.stage === 9);
  if (!last && opp.kind !== 'rival' && !(opp.kind === 'champ' && regionByKey(opp.table)?.land === 'div')) return opp;
  for (const m of opp.team) m.base ??= m.max;
  const me = mine[0], over = strength(me) - Math.max(...opp.team.map((m) => m.lv));
  let k = 1;
  if (over >= 0) {
    const goal = Math.round(LONG.first + ((opp.finale ? LONG.finale : last ? LONG.last : LONG.goal) - LONG.first) * Math.min(1, over / LONG.ramp));
    const { power, acc } = usual(profile, opp.tables);
    const unlucky = [power * (power < 0.9 ? 0.75 : 1), Math.max(1, Math.round(acc / Math.max(0.01, 1 - acc) / 4))];
    while (cardsToWin([me], opp.team, k, 1) < goal && cardsToWin([me], opp.team, k + 0.05, power, 4) <= LONG.cap && cardsToWin(mine, opp.team, k + 0.05, ...unlucky) <= LONG.bad) k += 0.05;
  }
  for (const m of opp.team) m.hp = m.max = Math.round(m.base * k);
  return opp;
}

// Special move name by type.
const MOVES = {
  dragon: 'Gem Beam', fire: 'Flame Burst', leaf: 'Leaf Storm', water: 'Tidal Splash', wind: 'Twister',
  spark: 'Thunder Zap', stone: 'Crystal Crash', frost: 'Blizzard', metal: 'Gear Grinder', shadow: 'Moon Pounce',
  cosmic: 'Meteor Shower', legend: 'Hundred Blast', papa: 'Dumbbell Drop', mythic: 'Dream Burst',
};
export const moveName = (s) => s.move || MOVES[s.type] || 'Power Move';

// The trickiest facts: missed lately or still low, from the tables being practiced.
export function quizFacts(profile, tables) {
  const all = factsForTables(tables);
  const score = (id) => {
    const r = profile.facts[id];
    if (!r || !r.a) return 1;
    const miss = r.lastMiss ? Math.max(0, 1 - (Date.now() - r.lastMiss) / (21 * 86400000)) : 0;
    return miss * 3 + (5 - levelRank(levelOf(r))) * 0.6 + (r.a - r.c) / Math.max(1, r.a);
  };
  return all.map((id) => [id, score(id) + Math.random() * 0.2]).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([id]) => id);
}
const WEEK = 7 * 86400000;
export const quizReady = (profile) => Date.now() - (profile.battles.quiz || 0) >= WEEK - 3600000;
export const quizNextIn = (profile) => Math.max(0, Math.ceil(((profile.battles.quiz || 0) + WEEK - Date.now()) / 86400000));

// Who can be challenged right now.
export function bossUnlocked(profile) {
  return tablesFor(profile, 'mul').every((t) => profile.battles.champs[t]); // Multara badges only
}

export function champReady(profile, table) {
  return levelRank(tableTier(profile, table) || 'learning') >= 2;
}

// The next gym to beat in the land the trainer is in: the first open one without a badge, else the first without
// one. null once every badge is won. (The team picker shows types against it.)
export function nextGym(profile) {
  const tables = sortTables(tablesFor(profile));
  const left = tables.filter((t) => !profile.battles.champs[t]);
  return left.find((t) => champReady(profile, t)) ?? left[0] ?? null;
}

// A gym opens once its table has a Bronze medal (and stays open once its badge is won).
// A surprise's rule (gymNeeds 'bronze') takes away the "stays open" part, so every battle needs Bronze.
export const gymOpen = (profile, table) => (!gymNeedsBronze(profile) && !!profile.battles.champs[table]) || champReady(profile, table);

// Rewards for a win, given before the win is recorded.
export function rewardFor(profile, kind, table) {
  if (kind === 'tower') return towerReward(profile, table); // Hundred Tower hook
  if (kind === 'nozomi') return null; // its prizes are given on her own screen (nozomi.js)
  if (kind === 'isle') return birdReward(profile); // the Cave of X
  if (kind === 'boss') return profile.battles.boss ? { ball: 'mega', n: 1 } : { ball: 'legend', n: 1, mythic: !profile.dex?.[MYTHIC_ID]?.caught };
  if (kind === 'dboss') return papa2Won(profile) ? { ball: 'mega', n: 1 } : { ball: 'legend', n: 1 };
  if (kind === 'rival') return { ball: 'mega', n: 1 };
  if (kind === 'champ') return profile.battles.champs[table] ? { ball: 'super', n: 1 } : { ball: 'mega', n: 1 };
  if (kind === 'quiz') return { ball: 'mega', n: 1 };
  return { ball: 'super', n: 1 };
}
