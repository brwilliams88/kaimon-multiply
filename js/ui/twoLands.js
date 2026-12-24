// What the grown-ups' screens and the trainer page need to know about having two
// lands. Pure helpers with no screen code, so tests can run them.
import { TYPES } from '../data/creatures.js';
import { landOfFact, regionsOf, regionByKey, regionTag, tablesFor, sortTables, currentLand } from '../core/lands.js';
import { tableTier } from '../core/facts.js';
import { insights, isCheer } from '../core/insights.js';

// Has this trainer been to Dividia? Until then the trainer page looks as it always did.
export const metDividia = (p) => currentLand(p) === 'div'
  || Object.entries(p.facts || {}).some(([f, r]) => landOfFact(f) === 'div' && r?.a > 0)
  || regionsOf('div').some((r) => p.battles?.champs?.[r.table]);

// One land's Gym badges, in the same shape as gymBadges() in core/extras.js.
export const landBadges = (p, land) => regionsOf(land).map((r) => ({
  table: r.table, tag: regionTag(r.table), region: r.name, badge: r.badge, leader: r.champion, type: r.type, land,
  color: TYPES[r.type].color, won: !!p.battles?.champs?.[r.table],
}));
export const landMedals = (p, land) => regionsOf(land).filter((r) => tableTier(p, r.table)).length;

// Turn one region on or off. Gives the setting to save, { key, value }, or null when
// it is the last one on in its land (at least one stays on).
export function flipTable(p, table) {
  const r = regionByKey(table);
  const on = tablesFor(p, r.land);
  const has = on.includes(r.table);
  if (has && on.length === 1) return null;
  return { key: r.land === 'div' ? 'divTables' : 'tables', value: has ? on.filter((t) => t !== r.table) : sortTables([...on, r.table]) };
}

const sum = (o) => Object.values(o || {}).reduce((t, x) => [t[0] + (x[0] || 0), t[1] + (x[1] || 0)], [0, 0]);

// The same trainer with Dividia's answers taken out of each day, so "Multara" insights
// talk about times tables only (insights() counts every card there). A day's minutes are
// shared by cards. A trainer who never divided comes back as they are.
export function multaraOnly(p) {
  if (!Object.values(p.play || {}).some((r) => r.td)) return p;
  const mine = (o) => o && Object.fromEntries(Object.entries(o).filter(([f]) => landOfFact(f) === 'mul'));
  const play = {};
  for (const [day, r] of Object.entries(p.play)) {
    if (!r.td) { play[day] = r; continue; }
    const [a, c] = sum(r.td), left = Math.max(0, (r.a || 0) - a), part = r.a ? left / r.a : 0;
    const { td, ...rest } = r;
    play[day] = { ...rest, a: left, c: Math.max(0, Math.min(left, (r.c || 0) - c)), ms: (r.ms || 0) * part, open: (r.open || 0) * part, t: r.t || {}, m: mine(r.m), up: mine(r.up) };
  }
  return { ...p, play };
}
export const landInsights = (p, land, opts = {}) => insights(land === 'mul' ? multaraOnly(p) : p, { ...opts, land });

// Cards answered in one land in the last 7 days.
export function weekCards(p, land, now = Date.now()) {
  let n = 0;
  for (let i = 0; i < 7; i++) {
    const d = new Date(now); d.setDate(d.getDate() - i);
    const r = (p.play || {})[d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')];
    if (r) { const div = sum(r.td)[0]; n += land === 'div' ? div : Math.max(0, (r.a || 0) - div); }
  }
  return n;
}

// A weekly report (report.js) split by land: [{ land, cards, accuracy, tricky: [fact ids] }].
// Empty until the trainer divides that week, so other reports stay as they were.
export function reportLands(r) {
  if (!r.division) return [];
  const row = (land, tables, tricky) => {
    const cards = tables.reduce((n, t) => n + t.answers, 0), right = tables.reduce((n, t) => n + t.right, 0);
    return { land, cards, accuracy: cards ? Math.round((right / cards) * 100) : null, tricky: tricky.slice(0, 3).map((x) => x.f) };
  };
  return [row('mul', r.tables, r.trickiest), row('div', r.division.tables, r.division.trickiest)].filter((x) => x.cards);
}

// The report's "What to practice next" with both lands in it. The times tables tips
// alone can say "No trouble spots" in a week when only division was missed.
export function reportWithBothLands(r) {
  const div = r.division?.insights;
  if (!div || !r.insights) return r;
  const spots = div.tips.filter((t) => !isCheer(t) && t.k !== 'keep');
  if (!spots.length) return r;
  return { ...r, insights: { ...r.insights, tips: [...r.insights.tips.filter((t) => t.k !== 'keep' && t.k !== 'comeback'), ...spots] } };
}
