// Weekly report for grown-ups: a plain summary of one Sunday to Saturday week in
// local time. Pure functions of the trainer's saved progress, so every family
// device builds the same report. Used by the Grown-ups panel and the email.
import { byId } from '../data/creatures.js';
import { dexCounts, dayCatches, JOINERS } from './game.js';
import { regionByKey, numberOf, regionTag, landOfFact } from './lands.js';
import { parseFactId, factText, factTextFull, trickFor, LEVEL_LABEL } from './facts.js';
import { insights, tipText, headLine, talkText, TALK_TIP, PRACTICE, twinGaps, twinText } from './insights.js';
import { NAMES } from './welcome2.js';
import { isleWeek } from './isle.js';
import { picOf, picWords } from './reportPic.js';

const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const dayEnd = (t) => { const d = new Date(t); d.setHours(24, 0, 0, 0); return d.getTime(); };
const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const LEVEL_NAMES = ['new', 'learning', 'bronze', 'silver', 'gold', 'star'];
const MEDAL_DAY = [[5, 'fastDays', 19], [4, 'fastDays', 9], [3, 'fastDays', 4], [2, 'days', 1]];
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// Reports go out Sunday morning from 9 am in each device's own time zone, so a family in
// New York, California or Japan each gets theirs on their own Sunday morning.
export const SEND_HOUR = 9;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Midnight on the Sunday that starts the week holding t (a Date, ms or "YYYY-MM-DD").
export function weekStartOf(t = Date.now()) {
  const d = typeof t === 'string' ? fromKey(t) : new Date(t);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - d.getDay());
  return d;
}
export const mondayOf = weekStartOf; // old name
export const weekKey = (t) => dayKey(weekStartOf(t));
// The key of the last week that is ready to send: a week ends Saturday night and
// its report is due from SEND_HOUR on Sunday morning.
export function lastFullWeek(now = Date.now()) {
  const d = weekStartOf(new Date(now).getTime() - SEND_HOUR * 3600000);
  d.setDate(d.getDate() - 7);
  return dayKey(d);
}
export const thisWeek = (now = Date.now()) => weekKey(now);

function weekDays(start) {
  return Array.from({ length: 7 }, (_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); return d; });
}

export function weekLabel(key) {
  const a = fromKey(key), b = new Date(a); b.setDate(b.getDate() + 6);
  return a.getMonth() === b.getMonth()
    ? `${MONTHS[a.getMonth()]} ${a.getDate()} to ${b.getDate()}`
    : `${MONTHS[a.getMonth()]} ${a.getDate()} to ${MONTHS[b.getMonth()]} ${b.getDate()}`;
}

// The main lists are times tables only. Dividia has its own part (division), and anything
// from a newer version stays out.
const isFact = ([f]) => /^(10|[1-9])x(10|[1-9])$/.test(f);
const pct = (right, all) => (all ? Math.round((right / all) * 100) : null);
const species = (id) => { const s = byId(id); return s ? { id, num: s.num, art: s.art, name: s.name, type: s.type } : null; };

// Minutes, cards and accuracy for a week (used for the week before, too).
function basics(p, days) {
  let ms = 0, cards = 0, right = 0, played = 0;
  const daily = days.map((d) => {
    const r = (p.play || {})[dayKey(d)];
    const m = r ? Math.max(r.open || 0, r.ms || 0) : 0;
    ms += m; cards += r?.a || 0; right += r?.c || 0;
    if (m > 0 || r?.a) played++;
    return { key: dayKey(d), name: DAY_NAMES[d.getDay()], minutes: Math.round(m / 60000), cards: r?.a || 0, right: r?.c || 0 };
  });
  return { minutes: Math.round(ms / 60000), cards, right, accuracy: pct(right, cards), daysPlayed: played, daily };
}

// Did they answer any cards that week? Only then is there anything to email.
export const playedWeek = (p, week) => weekDays(weekStartOf(week)).some((d) => (p.play || {})[dayKey(d)]?.a > 0);

// One week's minutes, cards and right answers in each land. Minutes are kept per day, so a
// day with both lands is shared out by cards. Division's cards carry their own tally (td).
function byLand(p, start) {
  const out = { mul: { ms: 0, cards: 0, right: 0 }, div: { ms: 0, cards: 0, right: 0 } };
  for (const d of weekDays(start)) {
    const r = (p.play || {})[dayKey(d)];
    if (!r) continue;
    const td = Object.values(r.td || {}).reduce((t, x) => [t[0] + (x[0] || 0), t[1] + (x[1] || 0)], [0, 0]);
    const a = r.a || 0, own = Math.min(td[0], a), ms = Math.max(r.open || 0, r.ms || 0), part = a ? own / a : 0;
    out.div.cards += own; out.div.right += Math.min(td[1], own); out.div.ms += ms * part;
    out.mul.cards += a - own; out.mul.right += Math.max(0, Math.min(a - own, (r.c || 0) - td[1])); out.mul.ms += ms * (1 - part);
  }
  return out;
}

export const TREND_WEEKS = 4;
// This week and the three before: [{ week, minutes, cards, accuracy, days }], oldest first,
// from the first week with play. Empty until 3 of them have play: fewer is not a trend.
export function trendWeeks(p, start) {
  const rows = [];
  for (let i = TREND_WEEKS - 1; i >= 0; i--) {
    const s = new Date(start); s.setDate(s.getDate() - 7 * i);
    const b = basics(p, weekDays(s));
    if (rows.length || b.cards) rows.push({ week: dayKey(s), minutes: b.minutes, cards: b.cards, accuracy: b.accuracy, days: b.daysPlayed });
  }
  return rows.filter((x) => x.cards).length >= 3 ? rows : [];
}

// The 30-second read, for the card in Grown-ups and the email: the two lands, what is
// getting stronger, what to work on next, and the trend. Plain data; the words are in
// briefWords() below and, for the email, in briefWords_ in Code.gs.
function briefOf(p, { start, end, cur, prevStart, misses, reached, ins, divIns }) {
  const now = byLand(p, start), was = byLand(p, prevStart), total = cur.minutes;
  const played = ['mul', 'div'].filter((l) => now[l].cards > 0);
  const divMin = played.length === 2 ? Math.min(total, Math.round(now.div.ms / 60000)) : 0;
  const lands = played.map((l) => ({
    land: l, cards: now[l].cards, right: now[l].right, accuracy: pct(now[l].right, now[l].cards),
    minutes: played.length === 2 ? (l === 'div' ? divMin : total - divMin) : total,
    prev: was[l].cards >= 8 && now[l].cards >= 8 ? pct(was[l].right, was[l].cards) : null,
  }));
  const byN = (x, y) => y[1] - x[1] || x[0].localeCompare(y[0], 'en', { numeric: true });
  const known = (f) => isFact([f]) || !!(landOfFact(f) === 'div' && regionByKey('d' + parseFactId(f).b) && parseFactId(f).answer <= 10);

  // Getting stronger: facts that moved up a level, by table, and what is known by heart.
  const up = Object.entries(reached).filter(([f]) => known(f)).sort(byN);
  const tables = {};
  for (const [f] of up) { const t = String(parseFactId(f).table); tables[t] = (tables[t] || 0) + 1; }
  const heart = (l, i) => (i?.heart?.n && played.includes(l) ? { land: l, n: i.heart.n, prev: Math.min(i.heart.n, i.heart.prev) } : null);
  const all = [played.includes('mul') && ins, played.includes('div') && divIns].filter(Boolean);
  const cheer = all.flatMap((i) => i.tips).find((t) => t.k === 'table-up') || null;

  // Work on next: a times fact whose division twin gets away, up to 3 tricky facts, and one tip.
  const gaps = twinGaps(p, misses, end), twin = gaps[0] ? { f: gaps[0].f, knows: gaps[0].knows, more: gaps.length - 1 } : null;
  const tricky = Object.entries(misses).filter(([f]) => known(f) && f !== twin?.f).sort(byN).slice(0, 3).map(([f, n]) => ({ f, n }));
  const RANK = { misses: 3, tricky: 2, dip: 1 };
  const tip = all.map((i) => i.tips.find((t) => PRACTICE.includes(t.k) && !['keep', 'start', 'comeback'].includes(t.k))).filter(Boolean)
    .sort((x, y) => (RANK[y.k] || 0) - (RANK[x.k] || 0) || (y.n || 0) - (x.n || 0))[0] || { k: 'keep' };
  // Each land counts its own misses; here "9 of the 13 misses" means both.
  const ofAll = tip.k === 'misses' ? { ...tip, of: Math.max(tip.n, Object.values(misses).reduce((t, n) => t + n, 0)) } : tip;
  return {
    v: 1, lands,
    up: { n: up.length, tables: Object.entries(tables).sort(byN).slice(0, 3).map(([t, n]) => ({ t: regionByKey(t).table, n })), facts: up.slice(0, 3).map(([f, lv]) => ({ f, lv })) },
    heart: [heart('mul', ins), heart('div', divIns)].filter(Boolean), cheer,
    twin, tricky, tip: ofAll, trend: trendWeeks(p, start),
  };
}

const LAND_WORD = { mul: 'Multiplying', div: 'Dividing' };
// The brief in words, shared by the card and the plain-text copy. Keep in step with
// briefWords_ in Code.gs.
export function briefWords(b, period = 'week') {
  const W = period === 'week' ? 'this week' : 'in the last 7 days';
  const up = b.up.facts.map((x) => `${factText(x.f)} is now ${LEVEL_LABEL[LEVEL_NAMES[x.lv]]}`);
  const more = b.up.n - b.up.facts.length;
  const stronger = [];
  if (b.up.n) stronger.push(`${b.up.n} fact${b.up.n === 1 ? '' : 's'} moved up a level: ${b.up.tables.map((x) => `${x.n} in the ${regionTag(x.t)}`).join(', ')}.`);
  if (up.length) stronger.push(up.join(', ') + (more > 0 ? `, and ${more} more.` : '.'));
  if (b.cheer) stronger.push(`The ${regionTag(b.cheer.t)} went from ${b.cheer.prev}% to ${b.cheer.pct}% right.`);
  const heart = b.heart.map((h) => ({ land: h.land, label: LAND_WORD[h.land], n: h.n, more: h.n - h.prev, text: `${h.n} of 100 ${h.land === 'div' ? 'division' : 'times table'} facts known by heart${h.n > h.prev ? ` (+${h.n - h.prev} ${W})` : ''}` }));
  const tip = tipText(b.tip, period);
  // One trick for a grown-up to use, unless the tip already is one.
  const f = b.tricky[0]?.f, trick = !b.twin && f && b.tip.k !== 'tricky' ? `A trick for ${factText(f)}: ${trickFor(f)}` : '';
  return {
    lands: b.lands.map((x) => ({ ...x, label: LAND_WORD[x.land], text: `${x.cards} card${x.cards === 1 ? '' : 's'}, ${x.minutes} min, ${x.accuracy}% right` })),
    stronger, heart, twin: b.twin ? twinText(b.twin) : null,
    tricky: b.tricky.map((x) => factTextFull(x.f)), tip, trick,
    trend: b.trend.map((x, i) => ({ ...x, label: weekLabel(x.week).split(' to ')[0], now: i === b.trend.length - 1 })),
  };
}

// One line about the Cave of X, under "Getting stronger". '' for a week without it. Same
// words as isleText_ in Code.gs.
export function isleText(x) {
  const did = [x?.doors && `opened ${x.doors} door${x.doors === 1 ? '' : 's'}`, x?.runs && `played ${x.runs} round${x.runs === 1 ? '' : 's'}`].filter(Boolean);
  return did.length ? `Tried algebra: ${did.join(' and ')} in the Cave of X.` : '';
}

export function weeklyReport(p, weekStart, now = Date.now()) {
  const start = mondayOf(weekStart ?? now);
  const days = weekDays(start);
  const keys = new Set(days.map(dayKey));
  const end = new Date(start); end.setDate(end.getDate() + 7);
  const t0 = start.getTime(), t1 = end.getTime();
  const inWeek = (t) => t >= t0 && t < t1;
  const prevStart = new Date(start); prevStart.setDate(prevStart.getDate() - 7);
  const recs = days.map((d) => (p.play || {})[dayKey(d)]).filter(Boolean);
  // Days recorded since the report tallies existed carry r.t when cards were answered.
  const tallied = recs.some((r) => r.t || r.td);

  const cur = basics(p, days);
  const prev = basics(p, weekDays(prevStart));

  // Per times table.
  const tb = {};
  for (const r of recs) for (const [t, x] of Object.entries(r.t || {})) {
    const o = tb[t] || (tb[t] = [0, 0]); o[0] += x[0] || 0; o[1] += x[1] || 0;
  }
  const tables = Object.entries(tb).filter(([t]) => +t > 0).map(([t, [a, c]]) => ({ table: +t, answers: a, right: c, accuracy: pct(c, a) }))
    .filter((x) => x.answers > 0).sort((a, b) => a.table - b.table);
  // Dividia. The older fields (tables, strongest, trickiest, medals.facts) stay Multara
  // only, because the email script and older versions read them as times tables.
  const td = {};
  for (const r of recs) for (const [t, x] of Object.entries(r.td || {})) {
    const o = td[t] || (td[t] = [0, 0]); o[0] += x[0] || 0; o[1] += x[1] || 0;
  }
  const divTables = Object.entries(td).filter(([t, [a]]) => a > 0 && regionByKey(t)).map(([t, [a, c]]) => ({ table: t, name: regionByKey(t).name, answers: a, right: c, accuracy: pct(c, a) }))
    .sort((a, b) => numberOf(a.table) - numberOf(b.table));
  const topTables = tables.slice().sort((a, b) => b.answers - a.answers || a.table - b.table).slice(0, 3).map((x) => x.table);

  // Misses per fact this week.
  const misses = {};
  for (const r of recs) for (const [f, n] of Object.entries(r.m || {})) misses[f] = (misses[f] || 0) + n;
  const isDiv = ([f]) => landOfFact(f) === 'div';
  const allFacts = Object.entries(p.facts || {});
  const facts = Object.fromEntries(allFacts.filter(isFact));
  const split = (f) => { const { a, b } = parseFactId(f); return { f, a, b }; };
  const worst = (x, y) => y[1] - x[1] || x[0].localeCompare(y[0], 'en', { numeric: true });
  let trickiest;
  if (tallied) {
    trickiest = Object.entries(misses).filter(isFact).sort(worst)
      .slice(0, 5).map(([f, n]) => ({ ...split(f), misses: n }));
  } else {
    // Older saves: facts last missed this week, by how often they are missed overall.
    trickiest = Object.entries(facts).filter(isFact).filter(([, r]) => r.lastMiss && inWeek(r.lastMiss))
      .sort((x, y) => (y[1].a - y[1].c) / (y[1].a || 1) - (x[1].a - x[1].c) / (x[1].a || 1))
      .slice(0, 5).map(([f]) => ({ ...split(f), misses: null }));
  }
  const missedThisWeek = (f) => (tallied ? !!misses[f] : !!(facts[f]?.lastMiss && inWeek(facts[f].lastMiss)));

  // Strongest: right and fast on the most days this week, never missed this week.
  const best = (list) => list
    .map(([f, r]) => ({ f, r, n: (r.fastDays || []).filter((d) => keys.has(d)).length }))
    .filter((x) => x.n > 0 && !missedThisWeek(x.f))
    .sort((x, y) => y.n - x.n || (x.r.ms / (x.r.c || 1)) - (y.r.ms / (y.r.c || 1)) || x.f.localeCompare(y.f, 'en', { numeric: true }))
    .slice(0, 5).map((x) => ({ ...split(x.f), fastDays: x.n, avgSec: x.r.c ? Math.round(x.r.ms / x.r.c / 100) / 10 : null }));
  const strongest = best(Object.entries(facts));

  // Medals reached this week (highest new medal per fact).
  const reached = {};
  if (tallied) {
    for (const r of recs) for (const [f, lv] of Object.entries(r.up || {})) reached[f] = Math.max(reached[f] || 0, lv);
  } else {
    for (const [f, r] of Object.entries(facts)) {
      for (const [lv, field, idx] of MEDAL_DAY) {
        const day = [...(r[field] || [])].sort()[idx];
        if (day && keys.has(day)) { reached[f] = lv; break; }
      }
    }
  }
  const medals = { bronze: 0, silver: 0, gold: 0, star: 0, facts: [] };
  for (const [f, lv] of Object.entries(reached)) medals[LEVEL_NAMES[lv]]++;
  medals.facts = Object.entries(reached).filter(isFact).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], 'en', { numeric: true }))
    .slice(0, 8).map(([f, lv]) => ({ ...split(f), level: LEVEL_NAMES[lv] }));
  medals.total = medals.bronze + medals.silver + medals.gold + medals.star;

  // Kaimon caught this week and new Kaidex entries.
  const dex = p.dex || {};
  const kn = {};
  let caught = 0;
  for (const d of days) { const r = dayCatches(p, dayKey(d)); caught += r.k; for (const [id, n] of Object.entries(r.kn)) kn[id] = (kn[id] || 0) + n; }
  if (!caught) for (const [id, e] of Object.entries(dex)) if (e.caught && e.last && inWeek(JOINERS.includes(id) ? e.first || e.last : e.last)) { kn[id] = kn[id] || 1; }
  if (!caught) caught = Object.values(kn).reduce((t, n) => t + n, 0);
  const caughtList = Object.entries(kn).map(([id, n]) => ({ ...species(id), n })).filter((x) => x.id)
    .sort((a, b) => b.n - a.n || a.num - b.num).slice(0, 8);
  const newEntries = Object.entries(dex).filter(([, e]) => e.caught && e.first && inWeek(e.first))
    .map(([id]) => species(id)).filter(Boolean).sort((a, b) => a.num - b.num);
  const dexN = dexCounts(p);

  const battles = { played: 0, won: 0 };
  let bestStreak = 0;
  for (const r of recs) { battles.played += r.b || 0; battles.won += r.w || 0; bestStreak = Math.max(bestStreak, r.s || 0); }

  const diff = (a, b) => (a == null || b == null ? null : a - b);
  const weekK = dayKey(start);
  const ins = insights(p, { start, period: 'week', now });
  const divIns = divTables.length ? insights(p, { start, period: 'week', now, land: 'div' }) : null;
  // Older saves have no tally of misses: the facts last missed this week, once each.
  const missed = tallied ? misses : Object.fromEntries(trickiest.map((x) => [x.f, 1]));
  // The short version, with both lands in it. The email script from before 2.0 skips it.
  const brief = cur.cards ? briefOf(p, { start, end: Math.min(t1, dayEnd(now)), cur, prevStart, misses: missed, reached, ins, divIns }) : null;
  return {
    v: 1,
    trainer: p.name,
    week: weekK,
    end: dayKey(days[6]),
    label: weekLabel(weekK),
    partial: now < t1,
    minutes: cur.minutes,
    daysPlayed: cur.daysPlayed,
    cards: cur.cards,
    right: cur.right,
    accuracy: cur.accuracy,
    daily: cur.daily,
    tables,
    topTables,
    strongest,
    trickiest,
    medals,
    caught,
    caughtList,
    newEntries,
    dex: { caught: dexN.caught, total: dexN.total },
    battles,
    bestStreak,
    // The Cave of X this week: { doors, runs }. An email script from before 2.0 skips it.
    isle: isleWeek(p, keys),
    // null until the trainer divides this week.
    division: divTables.length ? {
      tables: divTables,
      strongest: best(allFacts.filter(isDiv)),
      trickiest: Object.entries(misses).filter(isDiv).sort(worst).slice(0, 5).map(([f, n]) => ({ ...split(f), misses: n })),
      insights: divIns,
    } : null,
    prev: { minutes: prev.minutes, cards: prev.cards, accuracy: prev.accuracy },
    change: { minutes: cur.minutes - prev.minutes, cards: cur.cards - prev.cards, accuracy: diff(cur.accuracy, prev.accuracy) },
    // What to practice next: plain data (kind keys, tables, fact ids, numbers).
    insights: ins,
    brief,
    // The charts (2.3): rings, growth, the mix-up, who they played with. Older scripts skip it.
    pic: cur.cards ? picOf(p, { start, now, misses: missed, cur, prev, brief }) : null,
  };
}

// The report in plain words, the same as picText_ in Code.gs (minus who it went to).
function picText(r) {
  const x = r.pic, w = picWords(x, r.trainer), algebra = isleText(r.isle);
  const L = [`${r.trainer}${/s$/i.test(r.trainer) ? '\u2019' : '\u2019s'} week, ${r.label}`, '', w.title, w.lead, '', `Minutes: ${r.daily.map((d) => `${d.name} ${d.minutes}`).join(', ')}. ${r.minutes} in all.`];
  if (algebra) L.push(algebra);
  L.push('', w.rings.title, x.rings[x.land].map((n, i) => `${x.land === 'div' ? `\u00f7${i + 1}` : `${i + 1}s`} ${n}`).join(', '), ...(w.rings.text ? [w.rings.text] : []));
  if (w.grow) L.push('', w.grow.title, x.grow.map((g) => `${weekLabel(g.week).split(' to ')[0]}: ${g.n}`).join(', '));
  if (w.mix) L.push('', w.mix.title, w.mix.text, `Teacher K\u2019s trick. ${w.mix.trick}`);
  if (w.list.length) L.push('', 'To practice together', ...w.list.map((y) => `  ${y.text} (${y.notes.join(', ')})`));
  if (w.team.length) L.push('', 'Playing together', ...w.team.map((y) => `  ${y.n}: ${y.text}`));
  return [...L, '', `From ${NAMES.now}`].join('\n');
}

// A plain-text version, for "Copy report" and email previews.
export function reportText(r) {
  if (r.pic) return picText(r);
  const L = [];
  const sign = (n, unit = '') => (n == null ? '' : ` (${n > 0 ? '+' : ''}${n}${unit} vs the week before)`);
  L.push(`${r.trainer}'s weekly report: ${r.label}${r.partial ? ' (so far)' : ''}`);
  L.push('');
  L.push(`Minutes played: ${r.minutes}${sign(r.change.minutes)}`);
  L.push(`Days played: ${r.daysPlayed} of 7`);
  L.push(`Cards answered: ${r.cards}${sign(r.change.cards)}`);
  L.push(`Right answers: ${r.right}${r.accuracy != null ? ` (${r.accuracy}%)` : ''}${sign(r.change.accuracy, ' pts')}`);
  if (r.brief) {
    const w = briefWords(r.brief);
    if (w.lands.length) L.push('', ...w.lands.map((x) => `${x.label}: ${x.text}`));
    L.push('', 'Getting stronger', ...[...w.stronger, ...w.heart.map((h) => h.text + '.'), isleText(r.isle)].filter(Boolean).map((x) => '  ' + x));
    L.push('', 'Work on next');
    if (w.twin) L.push(`  ${w.twin.title}. ${w.twin.why} ${w.twin.act}`);
    if (w.tip && !(w.twin && r.brief.tip.k === 'keep')) L.push(`  ${w.tip.title}. ${w.tip.why} ${w.tip.act}`);
    if (w.tricky.length) L.push(`  Tricky ones: ${w.tricky.join(', ')}`);
    if (w.trick) L.push(`  ${w.trick}`);
    if (w.trend.length) L.push('', 'Week by week', ...w.trend.map((x) => `  ${x.now ? 'This week' : x.label}: ${x.cards ? `${x.minutes} min, ${x.accuracy}% right, ${x.days} day${x.days === 1 ? '' : 's'}` : 'no play'}`));
  } else if (r.insights?.tips?.length) {
    L.push('', headLine(r.insights.head, r.insights.period));
    for (const tip of r.insights.tips) { const w = tipText(tip, r.insights.period); if (w) L.push(`  ${w.title}. ${w.why} ${w.act}`); }
  }
  const tk = talkText(r.insights?.talk, r.trainer);
  if (tk) L.push('', `Talk about it (about 2 minutes): ${tk.q}`, `If they get stuck: ${tk.a}`, TALK_TIP);
  L.push('', `Kaimon caught: ${r.caught}${r.newEntries.length ? `, ${r.newEntries.length} new in the Kaidex (${r.newEntries.map((s) => s.name).join(', ')})` : ''}`);
  L.push(`Kaidex: ${r.dex.caught} of ${r.dex.total}`);
  if (r.battles.played) L.push(`Battles won: ${r.battles.won} of ${r.battles.played}`);
  if (r.bestStreak) L.push(`Best streak: ${r.bestStreak} in a row`);
  L.push('', `From ${NAMES.now}`);
  return L.join('\n');
}
