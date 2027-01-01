import { active } from '../core/store.js';
import { regionByKey, regionsOf, regionTag } from '../core/lands.js';
import { SPECIES, TYPES, byId, lineOf, MYTHIC_ID, FUTURE_ID } from '../data/creatures.js';
import { creatureArt, shinyStar } from '../core/art.js';
import { typeIcon, uiImg } from '../core/assets.js';
import { dexState, dexCounts, dexVisible } from '../core/game.js';
import { roster, buddyOf, current } from '../core/levels.js';
import { setBuddy, colorPickHTML, colorTap } from './teamPicker.js';
import { hasShiny, shinyOn, setShiny } from '../core/looks.js';
import { save } from '../core/store.js';
import { syncNow } from '../core/sync.js';
import { esc, nameFit, nameW, signText, on, sheet, reducedMotion, toast } from './dom.js';
import { sfx } from '../core/sound.js';
import { megaEntryHTML, bindMegaEntry } from './mega.js'; // Mega hook
import { megaUnlocked } from '../core/megas.js';
import { JOIN_WINS } from '../core/papaJoin.js';
import { turnOnCard } from './kaiSpin.js'; // Mossyshark and Glitcher turn with a finger
import { withSigns } from './equation.js';
import { holoCardHTML, bindHolo, typesOf, typeChips, sketchKey, sketchSrc, creditLine, drawnName, drawnArt, canMotion, kidMark } from './holo.js';

const num3 = (n) => '#' + String(n).padStart(3, '0');
// Mythic Kaimon keep their names secret until caught.
const shownName = (s, st) => st === 'unknown' || (s.region === 'mythic' && st !== 'caught') ? '???' : s.name;
// Kairos (Kairo's future form) gives nothing away until a trainer first spots it.
const hiddenFuture = (p, s) => s.id === FUTURE_ID && dexState(p, s.id) === 'unknown';
const day = (t) => new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
function ago(t) {
  const d = Math.floor((Date.now() - t) / 86400000);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 30 ? `${d} days ago` : day(t);
}
// Catches from before catch dates were saved (v0.3.5) have no date. Use the day the
// trainer started: the earliest of when it was made and its first recorded play day.
function firstDayGuess(p) {
  const days = Object.keys(p.play || {}).sort();
  const fromPlay = days.length ? new Date(days[0] + 'T12:00:00').getTime() : Infinity;
  const made = p.createdAt > 1e12 ? p.createdAt : Infinity;
  const t = Math.min(made, fromPlay);
  return Number.isFinite(t) ? t : Date.now();
}
const RARITY = {
  common: ['Common', 'Easy to catch', 1],
  uncommon: ['Uncommon', 'A little tricky to catch', 2],
  rare: ['Rare', 'Hard to catch. Fast answers and better balls help.', 3],
  legendary: ['Legendary', 'Very hard to catch', 4],
  mythic: ['Mythic', 'Only one trainer will ever catch it', 5],
};
const LEGEND_FOUND = {
  dividix: 'Flies over Dividia for trainers who beat Papa’s second gym',
  xybuddy: 'Nobody has ever caught it. They say X marks the spot',
  mossyshark: 'Follows the S.S. Equals. Pay 10 ferry fares and it comes up beside the ship',
  glitcher: 'Glitches into practice rounds, very rarely, once you have a badge',
  fry: 'Find four french fries on the little islands. Then look at the sandbar when the tide is low',
  crunchfry: 'Fry grows into it, once it is well done',
  rockodile: 'Deep in Foursquare Quarry, for trainers with the Square Badge. Practice the ÷4s and feel for the ground to shake. Slip-o-croc grows into it, too',
  bridgeon: 'Lives at the Missing Number Bridge. Get 60 cards right there to meet it',
};
function foundIn(s, st) {
  if (s.id === 'xybuddy' && st === 'caught') return 'Lives at the bottom of the Cave of X';
  if (s.region === 0) return 'Your partner from the start';
  if (s.minBuddy && regionByKey(s.region)) return `Shows up while practicing the ${regionTag(s.region)}, once your Buddy is Lv ${s.minBuddy}`;
  if (regionByKey(s.region)) return `Shows up while practicing the ${regionTag(s.region)}`;
  if (s.region === 'legend') return s.land === 'div' ? LEGEND_FOUND[s.id] : 'Guards a floor of the Hundred Tower';
  if (s.region === 'gift') return s.stage === 1 ? 'Teacher K gave it to you in Dividia' : 'Splitten grows into it';
  if (s.region === 'papa') return `Joins you when you beat Boss Papa ${JOIN_WINS} times at ${s.land === 'div' ? 'his second gym' : 'Papa’s Gym'}`;
  if (s.id === FUTURE_ID) return 'Kairo grows into it, a year after it’s caught';
  if (s.id === MYTHIC_ID) return 'Lands for the trainer who beats Boss Papa';
  return 'Nobody knows';
}

function regionLabel(s) {
  if (s.id === 'xybuddy') return 'The Cave of X';
  if (s.id === 'mossyshark') return 'The sea';
  if (s.id === 'glitcher') return 'Anywhere';
  if (s.line === 'fry') return 'The Low Tide Sandbar';
  if (s.id === 'rockodile') return 'Foursquare Quarry';
  if (s.region === 0) return 'Starter';
  if (s.region === 'legend') return s.land === 'div' ? 'Dividia' : 'The Hundred Tower';
  if (s.region === 'gift') return 'Dividia';
  if (s.region === 'papa') return 'Papa\u2019s Gym';
  if (s.region === 'mythic') return 'Unknown';
  return regionByKey(s.region)?.name || 'Unknown';
}

// Binder layout: sleeves per page, and pages side by side (2 = an open binder).
export function binderLayout(w = innerWidth, h = innerHeight) {
  // Sideways is always an open binder, whatever the device or its text size (Display Zoom makes a
  // screen count as smaller). Only a small phone's screen is too low and narrow for two pages.
  if (w > h && w >= 740) return { cols: 3, rows: h < 600 ? 2 : 3, pages: 2 };
  if (w > h && h < 600) return { cols: 5, rows: 2, pages: 1 };
  if (w >= 600) return { cols: 4, rows: 4, pages: 1 };
  return { cols: 3, rows: 3, pages: 1 };
}

const FILTERS = [
  { f: 'all', label: 'All', title: 'All Kaimon', test: () => true },
  { f: 'starters', label: 'Starters', title: 'Starters', test: (s) => s.region === 0 },
  // Every Kaimon a kid drew. Kairos stays out until it is spotted, so nothing gives it away.
  { f: 'kids', label: 'Drawn by kids', title: 'Drawn by kids', test: (s, p) => !!s.sketch && !hiddenFuture(p, s) },
  ...[...regionsOf('mul'), ...regionsOf('div')].filter((r) => SPECIES.some((s) => s.region === r.table)).map((r) => ({ f: String(r.table), label: regionTag(r.table), title: r.name, rc: TYPES[r.type].color, test: (s) => s.region === r.table })),
  { f: 'special', label: 'Special', title: 'Special Kaimon', test: (s) => s.region !== 0 && !regionByKey(s.region) },
];

// One card sleeve. Caught: the card with art. Seen: a silhouette. Unseen: an empty
// numbered sleeve. Kairos is an ordinary empty sleeve until it is spotted, so nothing
// hints that it is special. Kaimon you own show their level (the Buddy's in coral).
// kids: on the Drawn by kids page, a caught card shows the form the kid drew.
function sleeveHTML(p, s, lazy, R, bk, kids = false) {
  const st = dexState(p, s.id, R);
  const mon = R?.byId[s.id];
  const e = p.dex[s.id];
  const drawn = kids && st === 'caught';
  const name = drawn ? drawnName(s) : shownName(s, st);
  const t = TYPES[s.type];
  const mythic = s.region === 'mythic' && !hiddenFuture(p, s);
  let art = '';
  if (st !== 'unknown') {
    art = drawn ? drawnArt(s) : creatureArt(s, { mode: st === 'caught' ? 'full' : st, shiny: st === 'caught' && shinyOn(p, s) });
    if (lazy) art = art.replace('<img ', '<img loading="lazy" ');
  }
  const marks = st === 'caught'
    ? `${s.sketch ? kidMark('sl-kid') : ''}${e?.shiny ? `<span class="dex-shiny" title="Shiny caught">${shinyStar()}</span>` : ''}${s.mega ? '<span class="sl-mega" title="Has a Mega form">M</span>' : ''}${mon ? `<span class="sl-lv${mon.key === bk ? ' sl-bud' : ''}"${mon.key === bk ? ' title="Your Buddy"' : ''}>Lv ${mon.level}</span>` : ''}`
    : '';
  const cls = ['dex-tile', 'sleeve', 'dex-' + st, e?.shiny && st === 'caught' ? 'dex-has-shiny' : '', mythic ? 'sl-mythic' : ''].filter(Boolean).join(' ');
  const label = st === 'unknown' ? `${num3(s.num)}, not found yet` : `${num3(s.num)} ${name}${st === 'seen' ? ', seen' : ''}${mon ? `, level ${mon.level}${mon.key === bk ? ', your Buddy' : ''}` : ''}${s.sketch && st === 'caught' ? ', drawn by a kid' : ''}`;
  return `<button class="${cls}" data-n="${s.id}" style="--rc:${t.color};--rl:${t.light}" aria-label="${esc(label)}">
    <span class="sl-card">
      <span class="dex-num">${num3(s.num)}</span>
      ${art ? `<span class="sl-art">${art}</span>` : `<span class="sl-big" aria-hidden="true">${String(s.num).padStart(3, '0')}</span>`}
      ${st === 'unknown' ? '' : `<span class="dex-name${nameFit(name)}" style="${nameW(name)}">${esc(name)}</span>`}
      ${st === 'caught' ? `<span class="sl-type" aria-hidden="true">${typesOf(s).map((k) => typeIcon(k)).join('')}</span>` : ''}
      ${marks}
    </span>
  </button>`;
}

export function renderKaidex(root, go) {
  const p = active();
  let filter = 'all';
  let L = binderLayout();
  let idx = 0; // which view (page or open spread) is showing
  let spot = 0; // the first card of the page the trainer turned to: folding or turning the device comes back here
  const c = dexCounts(p);
  let R = roster(p), bk = buddyOf(p, R).key; // levels on the cards, and which one is the Buddy
  const shinyTotal = Object.values(p.dex).reduce((t, x) => t + (x.shiny || 0), 0);
  const listOf = (f) => { const { test } = FILTERS.find((x) => x.f === f); return SPECIES.filter((s) => dexVisible(p, s) && test(s, p)); };
  const doneOf = (f) => { const n = dexCounts(p, listOf(f)); return n.total > 0 && n.caught === n.total; };
  root.innerHTML = `
    <section class="screen kaidex binder-screen">
      <header class="topbar">
        <button class="icon-btn" data-back aria-label="Back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 L8 12 L15 19" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <h1 class="screen-title">Kaidex</h1>
        <p class="dex-count"><span class="dc-main"><strong>${c.caught}</strong> of ${c.total} caught</span><span class="dc-sub"><span>${c.seen} seen</span><button class="dc-shiny${shinyTotal ? ' has' : ''}" data-shinyhelp aria-label="${shinyTotal} shiny. What is shiny?">${shinyStar()}${shinyTotal} shiny</button></span></p>
      </header>
      <div class="chips" role="tablist" aria-label="Binder tabs">
        ${FILTERS.map((x) => `<button class="chip${x.f === filter ? ' on' : ''}${doneOf(x.f) && x.f !== 'all' ? ' done' : ''}" role="tab" aria-selected="${x.f === filter}" data-f="${x.f}"${x.rc ? ` style="--rc:${x.rc}"` : ''}>${x.f === 'kids' ? kidMark('chip-kid') : ''}${withSigns(x.label)}</button>`).join('')}
      </div>
      <div class="binder-head"><h2 class="bh-title"></h2><span class="bh-count"></span></div>
      <div class="kid-note" hidden>${kidMark()}<p><b>Kai, Maxwell and Sebby drew these!</b> Catch one, then flip its card to see the real drawing. Do you draw Kaimon too? Get a grown-up and send yours in.</p><button class="btn-chunky btn-sm btn-kid" data-sendkaimon>Send your Kaimon</button></div>
      <div class="binder"><div class="binder-view" tabindex="-1"></div></div>
      <nav class="binder-nav" aria-label="Pages">
        <button class="bn-arrow" data-pg="-1" aria-label="Previous page"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 L8 12 L15 19" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <div class="bn-mid"><div class="bn-dots"></div><span class="bn-label" aria-live="polite"></span></div>
        <button class="bn-arrow" data-pg="1" aria-label="Next page"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5 L16 12 L9 19" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      </nav>
    </section>`;
  const view = root.querySelector('.binder-view');
  const dots = root.querySelector('.bn-dots');
  const label = root.querySelector('.bn-label');
  const prev = root.querySelector('[data-pg="-1"]'), next = root.querySelector('[data-pg="1"]');
  let views = 1;
  const per = () => L.cols * L.rows;
  const mark = () => { spot = idx * per() * L.pages; };
  let drawnW = 0; // how wide the binder was when it was last put in place

  const drawBinder = () => {
    const list = listOf(filter);
    const fx = FILTERS.find((x) => x.f === filter);
    root.querySelector('.bh-title').textContent = fx.title;
    root.querySelector('.kid-note').hidden = filter !== 'kids';
    const here = dexCounts(p, list);
    root.querySelector('.bh-count').innerHTML = `<strong>${here.caught}</strong> of ${here.total}`;
    const pages = [];
    for (let i = 0; i < Math.max(1, list.length); i += per()) pages.push(list.slice(i, i + per()));
    while (pages.length % L.pages) pages.push([]);
    views = pages.length / L.pages;
    idx = Math.min(views - 1, Math.floor(spot / (per() * L.pages)));
    const page = (items, pi) => {
      const side = L.pages === 2 ? (pi % 2 ? ' bp-right' : ' bp-left') : '';
      const lazy = Math.floor(pi / L.pages) !== idx;
      const pockets = per() - items.length;
      return `<div class="binder-page${side}"><div class="bp-book"><div class="bp-paper"><div class="bp-grid">
        ${items.map((s) => sleeveHTML(p, s, lazy, R, bk, filter === 'kids')).join('')}${'<span class="sleeve pocket" aria-hidden="true"><span class="sl-card"></span></span>'.repeat(pockets)}
      </div></div>${side === ' bp-left' ? '' : '<span class="bp-rings" aria-hidden="true"><i></i><i></i><i></i></span>'}</div></div>`;
    };
    const spreads = [];
    for (let v = 0; v < views; v++) spreads.push(`<div class="binder-spread${L.pages === 2 ? ' two' : ''}" role="group" aria-label="Page ${v + 1} of ${views}">${pages.slice(v * L.pages, v * L.pages + L.pages).map((it, k) => page(it, v * L.pages + k)).join('')}</div>`);
    view.style.setProperty('--cols', L.cols);
    view.style.setProperty('--rows', L.rows);
    view.innerHTML = spreads.join('');
    place();
    dots.innerHTML = views > 1 ? Array.from({ length: views }, (_, i) => `<button class="bn-dot" data-pgto="${i}" aria-label="Page ${i + 1}"></button>`).join('') : '';
    root.querySelector('.binder-nav').classList.toggle('one', views < 2);
    sync();
  };
  const place = () => { drawnW = view.clientWidth; view.scrollLeft = idx * drawnW; };
  const sync = () => {
    dots.querySelectorAll('.bn-dot').forEach((d, i) => { d.classList.toggle('on', i === idx); d.setAttribute('aria-current', i === idx ? 'page' : 'false'); });
    label.textContent = `Page ${idx + 1} of ${views}`;
    prev.disabled = idx <= 0;
    next.disabled = idx >= views - 1;
  };
  const goTo = (i) => {
    i = Math.max(0, Math.min(views - 1, i));
    if (i === idx && Math.abs(view.scrollLeft - i * view.clientWidth) < 2) return;
    idx = i; mark(); sync();
    view.scrollTo({ left: i * view.clientWidth, behavior: reducedMotion() ? 'auto' : 'smooth' });
  };
  let raf = 0;
  view.addEventListener('scroll', () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      if (view.clientWidth !== drawnW) return; // the screen is changing size: nobody turned a page
      const i = Math.round(view.scrollLeft / Math.max(1, view.clientWidth));
      if (i !== idx) { idx = i; mark(); sync(); }
    });
  }, { passive: true });

  drawBinder();
  on(root, 'click', '[data-back]', () => go('home'));
  on(root, 'click', '[data-f]', (e, el) => {
    if (el.dataset.f === filter) return;
    sfx.tap(); filter = el.dataset.f; spot = 0;
    root.querySelectorAll('[data-f]').forEach((b) => { b.classList.toggle('on', b === el); b.setAttribute('aria-selected', b === el); });
    drawBinder();
    view.classList.remove('turn', 'unfold'); void view.offsetWidth; view.classList.add('turn');
    const chips = root.querySelector('.chips');
    if (el.offsetLeft < chips.scrollLeft || el.offsetLeft + el.offsetWidth > chips.scrollLeft + chips.clientWidth) el.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  });
  on(root, 'click', '[data-pg]', (e, el) => { sfx.tap(); goTo(idx + +el.dataset.pg); });
  on(root, 'click', '[data-pgto]', (e, el) => { sfx.tap(); goTo(+el.dataset.pgto); });
  on(root, 'click', '[data-n]', (e, el) => {
    sfx.tap();
    // A new Buddy picked in the entry: show it on the cards too.
    showEntry(p, byId(el.dataset.n), () => { R = roster(p); bk = buddyOf(p, R).key; drawBinder(); });
  });
  on(root, 'click', '[data-sendkaimon]', () => { sfx.tap(); go('grownups', { tab: 'help', draw: true }); }); // the parent PIN comes first
  on(root, 'click', '[data-shinyhelp]', () => { sfx.tap(); shinyHelp(p); });
  // Arrow keys turn pages; a new screen size can change how many sleeves fit.
  const onKey = (e) => {
    if (!view.isConnected) { document.removeEventListener('keydown', onKey); return; }
    if (document.documentElement.classList.contains('sheet-open')) return;
    if (e.key === 'ArrowRight') goTo(idx + 1);
    else if (e.key === 'ArrowLeft') goTo(idx - 1);
  };
  document.addEventListener('keydown', onKey);
  let rz = 0;
  const onResize = () => {
    if (!view.isConnected) { removeEventListener('resize', onResize); return; }
    clearTimeout(rz);
    rz = setTimeout(() => {
      const n = binderLayout();
      if (n.cols !== L.cols || n.rows !== L.rows || n.pages !== L.pages) {
        const opened = n.pages > L.pages;
        L = n; drawBinder();
        view.classList.remove('turn', 'unfold');
        if (opened) { void view.offsetWidth; view.classList.add('unfold'); } // the second page swings open
      } else place();
    }, 120);
  };
  addEventListener('resize', onResize);
  // After a turn, an iPhone or iPad can say the old size for a moment: look again once it settled.
  const onTurn = () => { if (!view.isConnected) { removeEventListener('orientationchange', onTurn); return; } onResize(); setTimeout(onResize, 450); setTimeout(onResize, 1100); };
  addEventListener('orientationchange', onTurn);
}

// Your Kaimon of this species: its level, XP and Make Buddy. Or what yours grew into.
function levelBox(p, s, R) {
  const m = R.byId[s.id];
  const bk = buddyOf(p, R).key;
  if (!m) {
    // Owned once, then it evolved: say what it is now.
    const cur = current(R, s.id);
    if (!cur) return '';
    const again = typeof s.region === 'number' && s.region > 0 ? ` Catch another ${esc(s.name)} to train one again!` : '';
    return `<div class="entry-lv grew"><p>Your ${esc(s.name)} grew into <strong>${esc(cur.species.name)}</strong>.${again}</p></div>`;
  }
  const pct = Math.round((m.into / m.need) * 100);
  const note = m.max ? 'Top level!' : `${Math.ceil(m.need - m.into)} XP to Lv ${m.level + 1}`;
  const evo = s.id === MYTHIC_ID ? '' : s.evolveAt ? (m.level >= s.evolveAt ? 'Ready to evolve!' : `Evolves at Lv ${s.evolveAt}`) : '';
  return `<div class="entry-lv">
    <div class="elv-top"><span class="lv-tag">Lv ${m.level}</span><span class="bar xp-bar" role="progressbar" aria-label="XP to the next level" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></span></div>
    <small class="elv-note">${esc(note)}${evo ? ` · ${esc(evo)}` : ''}</small>
    ${m.key === bk ? '<span class="elv-buddy">Your Buddy</span>' : `<button class="btn-chunky btn-primary elv-make" data-buddy="${m.key}">Make Buddy</button>`}
    ${colorPickHTML(p, s)}
  </div>`;
}

// The family a trainer may know about. Kairos stays a secret until it is spotted.
function familyOf(p, s) {
  const all = lineOf(s).filter((x) => dexVisible(p, x));
  const line = all.filter((x) => !hiddenFuture(p, x));
  return { line, stages: line.length < all.length ? line.length : s.stages };
}
// Glitcher's own tag, from Kai's drawing: "Very rare", with the circled ?! mark.
const rareTag = (s) => (s.rareTag ? `<span class="rare-tag">${uiImg('icons/glitch')}${esc(s.rareTag)}</span>` : '');
const dotsHTML = (s) => { const r = RARITY[s.rarity] || RARITY.common; return `<span class="rar-dots" role="img" aria-label="${r[0]}, ${r[2]} of 5">${'<i class="on"></i>'.repeat(r[2])}${'<i></i>'.repeat(5 - r[2])}</span>`; };

// ---------- the card's own words ----------
// Bottom of the front: types and rarity, then where it lives and its stage.
function cardFoot(p, s, st) {
  const { stages } = familyOf(p, s);
  const secret = s.region === 'mythic' && st !== 'caught';
  const where = s.region === 'mythic' ? 'Home unknown' : regionLabel(s);
  // Two types fill the first row, so the rarity dots take the stage's place (the stage is on the back).
  if (typesOf(s).length > 1) return `<span class="holo-types two">${typeChips(s)}</span><span class="holo-row holo-quiet"><span>${esc(where)}</span>${rareTag(s) || dotsHTML(s)}</span>`;
  return `<span class="holo-row"><span class="holo-types">${typeChips(s)}</span>${dotsHTML(s)}</span>
    <span class="holo-row holo-quiet"><span>${esc(where)}</span>${stages > 1 && !secret ? `<span>Stage ${s.stage} of ${stages}</span>` : ''}</span>`;
}

// One plain sentence about how it evolves. Kaimon you have not met stay a surprise.
function evoLine(p, s, R) {
  const { line } = familyOf(p, s);
  const i = line.indexOf(s), next = line[i + 1], prev = line[i - 1];
  if (s.id === MYTHIC_ID) return next ? `Grows into ${shownName(next, dexState(p, next.id, R)) === '???' ? 'something bigger' : next.name} a year after you catch it.` : 'Can it evolve? Nobody knows yet.';
  if (s.id === FUTURE_ID) return 'Grew from Kairo, a year after it was caught.';
  if (next) {
    const nm = shownName(next, dexState(p, next.id, R));
    return `Evolves${nm === '???' ? '' : ` into ${nm}`}${s.evolveAt ? ` at level ${s.evolveAt}` : ''}.`;
  }
  const mega = s.mega ? ' It has a Mega form!' : '';
  return prev ? `Fully grown.${mega}` : `Does not evolve.${mega}`;
}

function cardBack(p, s, R) {
  const { line, stages } = familyOf(p, s);
  const sk = sketchKey(s);
  const step = (x) => {
    const xs = dexState(p, x.id, R);
    return `<div class="hb-step${x.id === s.id ? ' cur' : ''}">${creatureArt(x, { mode: xs === 'caught' ? 'full' : xs })}<b${x.name.length > 10 ? ' class="long"' : ''}>${esc(shownName(x, xs))}</b>${stages > 1 ? `<small>Stage ${x.stage}</small>` : ''}</div>`;
  };
  const family = `<div class="hb-line">${line.map(step).join('<span class="hb-arrow" aria-hidden="true">›</span>')}</div>`;
  const rar = (RARITY[s.rarity] || RARITY.common)[0];
  // The drawing's own form: its name on top, and its picture beside the drawing.
  const nm = sk ? drawnName(s) : s.name;
  const became = s.sketchMega ? `<div class="hb-line hb-became"><div class="hb-step cur">${drawnArt(s)}<b>${esc(nm)}</b></div></div>` : '';
  return `<div class="hb${sk ? ' has-sketch' : ''}${sk && s.sketchWide && line.length > 1 ? ' hb-wide' : ''}">
    <div class="hb-head"><span class="hb-name${nm.length > 10 ? ' long' : ''}">${esc(nm)}</span><span class="holo-num">${num3(s.num)}</span></div>
    <div class="hb-meta"><span class="holo-types${typesOf(s).length > 1 ? ' two' : ''}">${typeChips(s)}</span><span class="holo-quiet">${esc(s.region === 'mythic' ? 'Home unknown' : regionLabel(s))}</span></div>
    ${sk ? `<div class="hb-mid"><figure class="hb-sketch"><div class="hb-paper"><img src="${esc(sketchSrc(sk))}" alt="The drawing of ${esc(nm)}, by ${esc(s.drawnBy || 'a kid')}" draggable="false" decoding="async"></div><figcaption>${kidMark()}${esc(creditLine(s))}</figcaption></figure>${line.length > 1 ? family : became}</div>`
      : `<p class="hb-desc">${esc(s.desc)}</p>${family}`}
    ${sk && line.length < 2 ? '' : `<p class="hb-evo">${esc(evoLine(p, s, R))}</p>\n`}    ${!sk && s.drawnBy ? `<p class="hb-evo"><b>${esc(creditLine(s))}</b></p>` : s.ideaBy ? `<p class="hb-evo"><b>${esc(s.ideaBy)}’s idea</b></p>` : ''}
    ${sk || s.drawnBy ? '' : `<div class="hb-meta hb-rar"><span>${rar}</span>${dotsHTML(s)}</div>`}
  </div>`;
}
const FLIP_IC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 10.5 A8 8 0 0 1 18.6 7.2 M19.5 13.5 A8 8 0 0 1 5.4 16.8 M19.4 3 V7.8 H14.6 M4.6 21 V16.2 H9.4" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const PHONE_IC = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7.6" y="4" width="8.8" height="16" rx="2.2" transform="rotate(14 12 12)" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M3.4 8.5 Q1.8 12 3.4 15.5 M20.6 8.5 Q22.2 12 20.6 15.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';

function showEntry(p, s, onBuddy) {
  const R = roster(p);
  const st = dexState(p, s.id, R);
  const e = p.dex[s.id] || {};
  const t = TYPES[s.type];
  const mythic = s.id === MYTHIC_ID;
  // Unseen Kaimon all open the same plain sheet: an empty numbered card, no colors or shapes.
  const unknown = st === 'unknown';
  let body;
  if (unknown) {
    body = `<p class="entry-desc">You haven't met this Kaimon yet. Keep practicing to find it.</p>`;
  } else if (s.id === FUTURE_ID && st !== 'caught') {
    body = `<p class="entry-desc">It looked a lot like the mythic Kaimon, only older and bigger, like it flew in from the future. Spotted ${e.seen || 1} time${(e.seen || 1) === 1 ? '' : 's'}.</p>`;
  } else if (mythic && st !== 'caught') {
    body = `<p class="entry-desc">A 1 in 10,000 Kaimon. Spotted ${p.mythic.sightings} time${p.mythic.sightings === 1 ? '' : 's'}. Nobody knows where it lives. Some say it only lands for the trainer who beats Boss Papa.</p>`;
  } else {
    const { line } = familyOf(p, s);
    body = `
      ${st === 'caught' ? levelBox(p, s, R) : ''}
      <p class="entry-desc">${st === 'caught' ? esc(s.desc) : 'You’ve seen it, but not caught it yet.'}</p>
      ${(() => {
        const r = RARITY[s.rarity] || RARITY.common;
        const rows = [
          ['Rarity', `<span class="rar-dots" aria-label="${r[2]} of 5">${'<i class="on"></i>'.repeat(r[2])}${'<i></i>'.repeat(5 - r[2])}</span> ${s.rareTag ? rareTag(s) : r[0]}`],
          ...(st === 'caught' ? [['Grows', esc(`${s.stages > 1 && s.region !== 'mythic' ? `Stage ${s.stage} of ${familyOf(p, s).stages}. ` : ''}${evoLine(p, s, R)}`)]] : []),
          ...(s.id === 'glitcher' ? [['HP', '???... 500?']] : []),
          ...(s.cardHP && st === 'caught' ? [['HP', String(s.cardHP)], ['Attack', `${esc(s.move)}, ${s.cardHit}`]] : []),
          ['Found', signText(foundIn(s, st))],
        ];
        if (st === 'caught' && e.caught > 0) {
          if (s.region === 'papa') rows.push(['Joined you', day(e.first || firstDayGuess(p))]); // it joins once (papaJoin.js)
          else rows.push(['Caught', `<strong>${e.caught}</strong> time${e.caught === 1 ? '' : 's'}${e.shiny ? ` · <button class="shiny-word" data-showshiny>${shinyStar()}${e.shiny} shiny</button>` : ''}`]);
          if (s.region !== 'papa') rows.push(['First caught', day(e.first || firstDayGuess(p))]);
          if (e.last && e.caught > 1 && s.region !== 'papa') rows.push(['Last caught', ago(e.last)]);
        } else if (st === 'caught') {
          // Owned without a catch: the starter, or a form you evolved into.
          const from = [...R.all.values()].find((x) => x.id === s.id)?.from?.[0];
          rows.push(['Got it', from ? `Evolved from ${esc(byId(from.split('.')[0]).name)}` : s.region === 0 ? 'From Teacher K' : 'Evolved']);
        } else {
          rows.push(['Seen', `${e.seen || 1} time${(e.seen || 1) === 1 ? '' : 's'}`]);
        }
        if (e.esc) rows.push(['Got away', `${e.esc} time${e.esc === 1 ? '' : 's'}`]);
        return `<dl class="entry-facts">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl><p class="entry-hint">${esc(s.region === 'papa' ? 'It still helps Boss Papa in his battles' : s.id === 'xybuddy' ? 'Win the battle at the bottom of the cave, and your ball never misses' : s.id === 'mossyshark' ? 'Win the battle beside the ship, and your ball never misses' : s.id === 'rockodile' ? 'Break all four stone plates, and your ball never misses' : s.id === 'glitcher' ? 'Win his battle, and your ball never misses. Three misses, and he uses Leave' : s.id === 'fry' ? 'Win its battle, and your ball never misses. Every card is from the 10s' : s.id === 'crunchfry' ? 'Fry gets extra crispy at Lv 30' : r[1])}</p>`;
      })()}
      ${line.length > 1 ? `<div class="entry-line">${line.map((x, i) => { const xs = dexState(p, x.id, R); const at = i ? line[i - 1].evolveAt : null; return `${i ? `<span class="line-arrow" aria-label="${at ? `evolves at level ${at}` : 'evolves'}">›${at ? `<small>Lv ${at}</small>` : ''}</span>` : ''}<div class="line-step${x.num === s.num ? ' cur' : ''}">${creatureArt(x, { mode: xs === 'caught' ? 'full' : xs })}<span>${esc(shownName(x, xs))}</span></div>`; }).join('')}</div>` : ''}
      ${megaEntryHTML(p, s, st)}`; // Mega hook
  }
  if (unknown) {
    sheet(`
    <div class="entry entry-unknown">
      <div class="entry-art"><span class="entry-big" aria-hidden="true">${String(s.num).padStart(3, '0')}</span></div>
      <p class="entry-num">${num3(s.num)}</p>
      <h2 class="entry-name">???</h2>
      ${body}
    </div>`, { cls: 'entry-sheet', x: true });
    return;
  }
  // The holo card, with the details beside it (or under it on a phone).
  const caught = st === 'caught';
  // Its own Kaimon picks its color with the two pictures below, so the buttons on top only switch to Mega and back.
  const picks = caught && !!R.byId[s.id] && hasShiny(p, s);
  const looks = () => [...(picks ? [shinyOn(p, s) ? ['shiny', `${shinyStar()}Shiny`] : ['normal', 'Normal']] : [['normal', 'Normal'], ...(hasShiny(p, s) ? [['shiny', `${shinyStar()}Shiny`]] : [])]), ...(megaUnlocked(p, s.id) ? [['mega', 'Mega']] : [])];
  let look = caught && shinyOn(p, s) ? 'shiny' : 'normal';
  const togHTML = () => (caught && looks().length > 1 ? `<div class="look-toggle" role="group" aria-label="Looks">${looks().map(([k, l]) => `<button class="${k === look ? 'on' : ''}" data-look="${k}" aria-pressed="${k === look}">${l}</button>`).join('')}</div>` : '');
  const sh = sheet(`
    <div class="entry entry-card" style="--rc:${t.color};--rl:${t.light}">
      <div class="entry-stage">
        ${holoCardHTML(s, { mode: caught ? 'full' : 'seen', name: shownName(s, st), num: num3(s.num), nameTag: 'h2', foot: cardFoot(p, s, st), back: caught, inside: caught && sketchKey(s) ? cardBack(p, s, R) : '' })}
        <div class="look-spot">${togHTML()}</div>
        <div class="holo-btns">
          ${caught ? `<button class="btn-chunky btn-sm${sketchKey(s) ? ' btn-kid' : ''}" data-flip aria-pressed="false">${sketchKey(s) ? kidMark() : FLIP_IC}<span>${sketchKey(s) ? 'See the drawing' : 'See the back'}</span></button>` : ''}
          ${canMotion() ? `<button class="btn-chunky btn-sm holo-motion" data-motion aria-pressed="false" aria-label="Tilt the card by moving your device" title="Tilt by moving your device">${PHONE_IC}</button>` : ''}
        </div>
      </div>
      <div class="entry-info">${body}</div>
    </div>`, { cls: 'entry-sheet card-sheet', x: true, onClose: () => { card.destroy(); turning?.destroy(); rowWatch?.disconnect(); } });
  const flipBtn = sh.el.querySelector('[data-flip]');
  let turning = null;
  const turn3 = (look = {}) => { turning?.destroy(); turning = caught ? turnOnCard(sh.el.querySelector('.holo'), s, look) : null; };
  const card = bindHolo(sh.el.querySelector('.holo'), {
    species: s, mode: caught ? 'full' : 'seen', onArt: turn3,
    onFlip: (back, inside) => {
      sfx.tap();
      const kid = sketchKey(s), on = kid ? inside : back;
      flipBtn.setAttribute('aria-pressed', on);
      flipBtn.querySelector('span').textContent = on ? 'See the front' : kid ? 'See the drawing' : 'See the back';
    },
  });
  turn3();
  card.hint();
  bindMegaEntry(sh, p, s, st); // Mega hook
  const setLook = (k) => {
    look = k;
    card.flip(false);
    card.setLook({ shiny: k === 'shiny', mega: k === 'mega' });
    sh.el.querySelector('.look-spot').innerHTML = togHTML();
  };
  // The Mega row redraws itself when its form wakes up: show the new look on the card too.
  let hadMega = megaUnlocked(p, s.id), rowWatch = null;
  if (caught && s.mega && !hadMega) {
    rowWatch = new MutationObserver(() => { if (!hadMega && megaUnlocked(p, s.id)) { hadMega = true; rowWatch.disconnect(); setLook('mega'); } });
    rowWatch.observe(sh.el.querySelector('.entry-info'), { childList: true });
  }
  const drawColors = () => { const box = sh.el.querySelector('.color-pick'); if (box) box.outerHTML = colorPickHTML(p, s); };
  if (look === 'shiny') card.setLook({ shiny: true });
  sh.el.addEventListener('click', (ev) => {
    if (colorTap(p, s, ev)) {
      syncNow(); drawColors();
      setLook(shinyOn(p, s) ? 'shiny' : 'normal');
      sh.el.querySelector(`.color-pick [aria-pressed="true"]`)?.focus({ preventScroll: true });
      onBuddy?.();
      return;
    }
    const mk = ev.target.closest('[data-buddy]');
    if (mk) {
      const m = roster(p).all.get(mk.dataset.buddy);
      if (!m) return;
      sfx.levelUp();
      if (hasShiny(p, s) && look !== 'mega') { setShiny(p, s, look === 'shiny'); drawColors(); } // the color on the card comes along
      setBuddy(p, m); save(); syncNow();
      mk.outerHTML = '<span class="elv-buddy pop">Your Buddy</span>';
      toast(`${m.species.name} is your Buddy!`, 1600);
      onBuddy?.();
      return;
    }
    if (ev.target.closest('[data-flip]')) { sketchKey(s) ? card.flip(!card.inside, { inside: true }) : card.flip(); return; }
    const mo = ev.target.closest('[data-motion]');
    if (mo) {
      sfx.tap();
      const want = mo.getAttribute('aria-pressed') !== 'true';
      card.motion(want).then((isOn) => {
        mo.setAttribute('aria-pressed', isOn);
        if (want) toast(isOn ? 'Tilt your device to move the card!' : 'Spin the card with your finger!', 1800);
      });
      return;
    }
    const b = ev.target.closest('[data-look], [data-showshiny]');
    if (!b) return;
    sfx.tap();
    const k = b.dataset.look || 'shiny';
    if (!b.dataset.look && picks) { setShiny(p, s, true); save(); drawColors(); onBuddy?.(); } // the word in the facts works like the picture
    setLook(k);
    if (b.dataset.look) sh.el.querySelector(`[data-look="${k}"]`)?.focus({ preventScroll: true });
    else sh.el.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
  });
}

function shinyHelp(p) {
  const ex = SPECIES.find((s) => p.dex[s.id]?.shiny) || SPECIES.find((s) => p.dex[s.id]?.caught) || SPECIES[0];
  sheet(`<div class="how shiny-help">
    <h2 class="shiny-title">${shinyStar()}Shiny Kaimon</h2>
    <div class="shiny-pair"><figure>${creatureArt(ex)}<figcaption>Normal</figcaption></figure><figure class="sp-shiny">${creatureArt(ex, { shiny: true })}<figcaption>${shinyStar()}Shiny</figcaption></figure></div>
    <p>Once in a while, a Kaimon you catch comes in a rare sparkly color. That's a shiny! About 1 in every 128 catches is shiny, so each one is special. A Lucky Lantern always brings one.</p>
    <p>Shiny Kaimon get a gold sparkle in your Kaidex. Open one and tap <strong>Shiny</strong> to see its colors.</p>
    <button class="btn-chunky btn-primary" data-close>Got it</button>
  </div>`);
}
