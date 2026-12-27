// The weekly report in pictures: what the charts show and the words beside them, for the app
// (js/ui/reportPanel.js) and the email (renderPic_ in tools/apps-script/Code.gs).
// Pure functions of the saved trainer. Only plain numbers, fact ids and first names go to the
// email script, which checks them and writes its own words: keep picWords and picWords_ in step
// (tests/reportpic.test.mjs compares them).
import { regionsOf, regionByKey, regionTag, landOfFact } from './lands.js';
import { parseFactId, factText, trickFor, tableOfFact, factsForTables } from './facts.js';
import { fluencyCounts, fluencyAt, missedBefore, twinGaps } from './insights.js';
import { teams } from './coop.js';

const pad = (n) => String(n).padStart(2, '0');
const key = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const plus = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const GROW_WEEKS = 6;
const LANDS = ['mul', 'div'];

// Wrong answers typed (day.wa: { '6x7': { 48: 2 } }) and misses, summed over days.
function wrongs(p, from, days) {
  const out = {};
  for (let i = 0; i < days; i++) for (const [f, m] of Object.entries(p.play?.[key(plus(from, i))]?.wa || {})) for (const [v, n] of Object.entries(m)) { const o = out[f] || (out[f] = {}); o[v] = (o[v] || 0) + n; }
  return out;
}
const top = (m) => Object.entries(m || {}).map(([v, n]) => [+v, n]).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0] || null;

// What a wrong answer says about how it was worked out. by: the number being counted by, at:
// the right place in that count, was: the place the kid landed on.
export function readWrong(f, got) {
  const x = parseFactId(f), ans = x.answer;
  if (landOfFact(f) === 'div') {
    if (got >= 1 && got <= 12 && Math.abs(got - ans) <= 3) return { k: 'next', by: x.b, at: ans, was: got };
    if (got === x.a - x.b) return { k: 'sub' };
    return { k: 'plain' };
  }
  const near = [[x.a, x.b], [x.b, x.a]].map(([by, at]) => (got % by === 0 && got / by >= 1 && got / by <= 12 ? { k: 'next', by, at, was: got / by } : null))
    .filter((o) => o && o.by > 1 && Math.abs(o.was - o.at) <= 3).sort((a, b) => Math.abs(a.was - a.at) - Math.abs(b.was - b.at))[0];
  if (near) return near;
  if (got === x.a + x.b) return { k: 'add' };
  if (ans > 9 && got > 9 && String(ans) === String(got).split('').reverse().join('')) return { k: 'swap' };
  return Math.abs(got - ans) <= 2 ? { k: 'near' } : { k: 'plain' };
}

// The week's one mix-up worth a picture: the same wrong answer at least twice in 4 weeks, and
// again this week. A slip to a neighbor in the count comes first, because it can be fixed.
function mixOf(p, start) {
  const wk = wrongs(p, start, 7), all = wrongs(p, plus(start, -21), 28);
  const list = [];
  for (const [f, m] of Object.entries(wk)) for (const v of Object.keys(m)) {
    const n = all[f]?.[v] || 0;
    if (n >= 2) list.push({ f, got: +v, n, wk: n === m[v] ? 1 : 0 });
  }
  const rank = (x) => x.n + (readWrong(x.f, x.got).k === 'next' ? 1.5 : readWrong(x.f, x.got).k === 'plain' ? -0.5 : 0);
  return list.sort((a, b) => rank(b) - rank(a) || a.f.localeCompare(b.f, 'en', { numeric: true }))[0] || null;
}

// Tables with 3 or more facts met for the first time this week.
function freshOf(p, start) {
  const from = key(start), to = key(plus(start, 7)), old = new Set(), here = new Set();
  for (const [d, r] of Object.entries(p.play || {})) for (const f of Object.keys(r.m || {})) if (d < from) old.add(f); else if (d < to) here.add(f);
  const n = {};
  for (const [f, r] of Object.entries(p.facts || {})) {
    const t = tableOfFact(f);
    if (!t || old.has(f) || (r.days || []).some((d) => d < from)) continue;
    if (here.has(f) || (r.days || []).some((d) => d < to)) n[t] = (n[t] || 0) + 1;
  }
  return Object.entries(n).filter(([, c]) => c >= 3).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([t]) => regionByKey(t).table)
    .sort((a, b) => (typeof a === 'string') - (typeof b === 'string') || parseInt(String(a).replace('d', ''), 10) - parseInt(String(b).replace('d', ''), 10));
}

// Who they played Times Two or Share Two with this week, and how: [{ n, one, two }], games on
// one shared device and games on two.
function togetherOf(p, t0, t1) {
  const by = {};
  for (const r of teams(p)) {
    const w = r.w?.[0], t = r.at || r.t;
    if (!w?.n || !(t >= t0 && t < t1)) continue;
    const o = by[w.id] || (by[w.id] = { n: w.n, one: 0, two: 0 });
    o.n = w.n; o[r.far ? 'two' : 'one']++;
  }
  return Object.values(by).sort((a, b) => b.one + b.two - a.one - a.two || a.n.localeCompare(b.n)).slice(0, 4);
}

// start: the Sunday. cur, prev: { cards, accuracy }. misses: { fact: n } this week.
export function picOf(p, { start, now, misses, cur, prev, brief }) {
  const s = new Date(start), end = plus(s, 7), soon = new Date(now); soon.setHours(24, 0, 0, 0);
  const e = Math.min(end.getTime(), soon.getTime());
  const at = (t) => Object.fromEntries(LANDS.map((l) => [l, fluencyCounts(p, t, l)]));
  const H = at(e), was = at(s.getTime());
  const rings = Object.fromEntries(LANDS.map((l) => [l, regionsOf(l).map((r) => H[l].tables[r.table].heart)]));
  const first = Object.entries(p.play || {}).filter(([, r]) => r.a > 0).map(([d]) => d).sort()[0];
  const grow = [];
  for (let i = GROW_WEEKS - 1; i >= 0; i--) {
    const ws = plus(s, -7 * i);
    if (!first || key(plus(ws, 7)) <= first) continue;
    const x = i ? at(plus(ws, 7).getTime()) : H;
    grow.push({ week: key(ws), n: x.mul.heart + x.div.heart });
  }
  const wk = wrongs(p, s, 7);
  const byN = (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'en', { numeric: true });
  const known = (f) => !!tableOfFact(f);
  const twin = brief?.twin || twinGaps(p, misses, e)[0] || null;
  const list = Object.entries(misses).filter(([f]) => known(f) && f !== twin?.f).sort(byN).slice(0, twin ? 2 : 3)
    .map(([f, n]) => { const w = top(wk[f]); return { f, n, got: w ? w[0] : null }; });
  if (twin && known(twin.f)) list.push({ f: twin.f, n: 0, got: null, twin: twin.knows });
  // The land with more cards this week has its rings on show; the other gets a line.
  const div = (brief?.lands || []).find((l) => l.land === 'div')?.cards || 0;
  return {
    v: 1, land: div > cur.cards / 2 ? 'div' : 'mul', rings,
    heart: Object.fromEntries(LANDS.map((l) => [l, { n: H[l].heart, up: Math.max(0, H[l].heart - was[l].heart) }])),
    grow: grow.length >= 3 ? grow : [], fresh: freshOf(p, s), acc: [cur.accuracy, prev.cards >= 20 && cur.cards >= 20 ? prev.accuracy : null],
    cards: cur.cards, up: brief?.up?.n || 0, days: cur.daysPlayed,
    mix: mixOf(p, s), list, team: togetherOf(p, s.getTime(), end.getTime()),
  };
}

// One table's ten facts as they stood at the end of a week (its Sunday, 'YYYY-MM-DD'):
// 'heart', 'tricky' (missed that week), 'learning' or 'new' (not met yet).
export function factStates(p, week, table, now = Date.now()) {
  const [y, m, d] = week.split('-').map(Number), s = new Date(y, m - 1, d), soon = new Date(now); soon.setHours(24, 0, 0, 0);
  const e = Math.min(plus(s, 7).getTime(), soon.getTime()), to = key(new Date(e)), missed = missedBefore(p, e), here = new Set();
  for (let i = 0; i < 7; i++) for (const f of Object.keys(p.play?.[key(plus(s, i))]?.m || {})) here.add(f);
  const met = new Set(Object.entries(p.play || {}).filter(([k]) => k < to).flatMap(([, r]) => Object.keys(r.m || {})));
  return factsForTables([table]).map((f) => {
    const r = p.facts?.[f], heart = fluencyAt(r, e, missed) === 'heart';
    return { f, k: here.has(f) ? 'tricky' : heart ? 'heart' : met.has(f) || (r?.days || []).some((x) => x < to) ? 'learning' : 'new' };
  });
}

// ---------- the words ----------
const TIMES = ['', 'once', 'twice', 'three times', 'four times', 'five times', 'six times', 'seven times', 'eight times', 'nine times'];
export const timesWord = (n) => TIMES[n] || `${n} times`;
const COUNT = ['', 'one', 'two', 'three'];
const HOW = { mul: 'times', div: 'division' };
const and = (list) => list.join(' and ');
const s1 = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

export function picWords(x, name) {
  const m = x.heart.mul, d = x.heart.div, up = m.up + d.up;
  const kind = m.up && d.up ? '' : m.up ? 'times ' : 'division ';
  const title = up ? `${name} learned ${up} more ${kind}${up === 1 ? 'fact' : 'facts'} by heart.`
    : x.up ? `${s1(x.up, 'fact')} got stronger this week.` : `${name} practiced ${s1(x.days, 'day')} this week.`;
  const [acc, old] = x.acc, dn = old != null && acc != null ? acc - old : 0, tags = and(x.fresh.map((t) => 'the ' + regionTag(t)));
  const F = tags && tags[0].toUpperCase() + tags.slice(1), are = 'are';
  const lead = F && dn <= -3 ? `${F} ${are} brand new, so more answers were wrong this week. That is what learning something new looks like.`
    : F ? `${F} ${are} brand new this week, and ${acc}% of answers were right.`
      : dn >= 5 ? `${acc}% of answers were right, up from ${old}% last week.`
        : dn <= -8 ? `${acc}% of answers were right. Last week it was ${old}%. The facts to practice are below.`
          : `${s1(x.cards, 'card')}, and ${acc}% of them were right.`;
  const L = x.land, O = L === 'mul' ? 'div' : 'mul', h = x.heart[L], o = x.heart[O];
  const rings = {
    title: `${h.n} of 100 ${HOW[L]} facts by heart`,
    text: o.n ? `${O === 'div' ? 'Division is' : 'Times facts are'} at ${o.n} of 100${o.up ? `, up ${o.up} this week` : ''}.` : '', // nothing about a land with none yet
  };
  const g = x.grow, g0 = g[0]?.n, g1 = g[g.length - 1]?.n;
  const grow = g.length ? { title: g1 > g0 ? `${g1} facts by heart, up from ${g0}` : `${g1} facts by heart`, text: `${m.n && d.n ? 'Times and division together, over' : 'Over'} ${g.length} weeks.` } : null;
  return { title, lead, rings, grow, mix: mixWords(x.mix, name), list: x.list.map(listWord), team: x.team.map(teamWord) };
}

function mixWords(x, name) {
  if (!x) return null;
  const r = readWrong(x.f, x.got), f = factText(x.f), y = parseFactId(x.f), div = landOfFact(x.f) === 'div';
  const typed = `On ${f}, ${name} typed ${x.got} ${timesWord(x.n)}${x.wk ? '' : ' in 4 weeks'}.`;
  const out = { trick: trickFor(x.f), f, title: `One to watch: ${f}`, text: typed, strip: null };
  if (r.k === 'next') {
    const off = Math.abs(r.was - r.at), more = `${COUNT[off]} ${r.by}${off === 1 ? '' : 's'} too ${r.was > r.at ? 'many' : 'few'}`;
    const other = div ? `${r.by * r.was} \u00f7 ${r.by}` : r.by === y.a ? `${y.a} \u00d7 ${r.was}` : `${r.was} \u00d7 ${y.b}`;
    out.title = `${name} mixes up ${f} and ${other}`;
    out.text = div ? `${typed} ${r.was} \u00d7 ${r.by} is ${r.was * r.by}, ${more}.` : `${typed} That is ${more}.`;
    // Five steps of the count, with both answers in it.
    const lo = Math.max(1, Math.min(r.at, r.was) - (off === 1 ? 2 : 1)), n = Array.from({ length: 5 }, (_, i) => lo + i);
    out.strip = { by: r.by, steps: n.map((k) => ({ v: k * r.by, k: k === r.at ? 'ok' : k === r.was ? 'no' : '' })) };
  } else if (r.k === 'add') out.text = `${typed} That is ${y.a} + ${y.b}, so the times sign was read as a plus.`;
  else if (r.k === 'sub') out.text = `${typed} That is ${y.a} \u2212 ${y.b}, so it was taking away, not dividing.`;
  else if (r.k === 'swap') out.text = `${typed} The digits are right, just switched around.`;
  else if (r.k === 'near') out.text = `${typed} That is only ${Math.abs(x.got - y.answer)} away.`;
  return out;
}
const listWord = (x) => ({ f: x.f, text: `${factText(x.f)} = ${parseFactId(x.f).answer}`, notes: x.twin ? [`knows ${factText(x.twin)}`, 'not this way yet'] : [`missed ${timesWord(x.n)}`, ...(x.got != null ? [`typed ${x.got}`] : [])] });
function teamWord(x) {
  const n = x.one + x.two;
  return { n: x.n, text: `${s1(n, 'game')}, ${!x.two ? 'sharing one device' : !x.one ? 'on two devices' : `${x.two} of them on two devices`}` };
}
