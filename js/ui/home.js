import { active } from '../core/store.js';
import { TYPES } from '../data/creatures.js';
import { LANDS, landById, currentLand, regionsOf, regionByKey, saveKeyOf, regionTag, tablesFor } from '../core/lands.js';
import { previewBanner } from '../core/env.js';
import { creatureArt } from '../core/art.js';
import { tableTier, tableProgress, LEVEL_LABEL, factText } from '../core/facts.js';
import { dexCounts, trainerTitle, regionSpecies } from '../core/game.js';
import { roster, buddyOf, parseKey } from '../core/levels.js';
import { teamSheet } from './teamPicker.js';
import { bossUnlocked, quizReady, quizNextIn, champReady, gymOpen } from '../core/battle.js';
import { limitReached, cardsToday, roundSize, roundsToday, GOAL_ROUNDS } from '../core/playtime.js';
import { nextUp, quizUseful } from '../core/nextup.js';
import { VERSION } from '../data/changelog.js';
import { evolveMoment, poseSwap, kairoArrive, kairoCaught, legendThrow, unlockCardHTML, wireUnlockCard } from './moments.js';
import { wardrobeCheck, WD_NEW, clearWardrobeNews } from './wardrobe.js';
import { byId as wearItem } from '../core/wardrobe.js';
import { ballImg, itemImg, sceneSrc, gymSrc, gymImg, badgeImg, cssUrl, uiImg, trainerFace, trainerBody, trainerKey, CARD_BACK, LOGO } from '../core/assets.js';
import { evolveReady, boostLeft, ball as giveBall, caught as catchIt } from '../core/actions.js';
import { BOOST } from '../core/levels.js';
import { save, touch, setSetting, setLand } from '../core/store.js';
import { syncNow } from '../core/sync.js';
import { byId, MYTHIC_ID, FUTURE_ID } from '../data/creatures.js';
import { avatarSVG, trainerLook } from './avatars.js';
import { esc, on, $, sheet, soundIcon, toast, fitText, reducedMotion } from './dom.js';
import { sfx, unlock } from '../core/sound.js';
import { shareGame, shareIcon } from './share.js';
import { openPlayElsewhere, deviceIcon } from './playElsewhere.js';
import { openFeedback, openRate, myRating, rateIcon } from './feedback.js';
import { trainerChipSheet } from './onboarding.js';
import { towerTile } from './tower.js'; // Hundred Tower hook
import { coopTileHTML, maybeTimesTwoIntro } from './coop.js'; // Times Two
import { questsCard, bindQuests, boltLockedNote } from './quests.js'; // [systems] daily quests, Lightning Round
import { boltUnlocked, boltBest, calmMode } from '../core/lightning.js'; // [systems] Lightning Round in the Menu
import { offlineBadgeHTML } from './offline.js';
import { homeTour } from './firstGame.js';
import { howToPlay } from './howToPlay.js';
import { typesGuide } from './typesGuide.js'; // [types]
import { typeIcon } from '../core/assets.js'; // [types]
import { sceneToShow, gymNeedsBronze } from '../core/surprise.js'; // one-time surprises
import { showSurprise } from './surprise.js';
import { hatCheck } from '../core/wardrobe.js';
import { onSyncChange } from '../core/sync.js';

// Daily boost: the first right answers each day give triple XP. Say how many are
// left, so the extra XP is never a surprise (and its end isn't either).
function boostChip(p) {
  const left = boostLeft(p);
  const why = `Your first ${BOOST.n} right answers each day give triple XP.`;
  return left > 0
    ? `<span class="boost-chip" title="${why}">${itemImg('xp-star')}<span>Triple XP: <b>${left}</b> left<span class="bc-wide"> today</span></span><span class="sr-only">. ${why}</span></span>`
    : `<span class="boost-chip done" title="${why}">${itemImg('xp-star')}<span><span class="bc-wide">Triple XP is back tomorrow</span><span class="bc-narrow">Triple XP: <b>0</b> left</span></span><span class="sr-only">. ${why}</span></span>`;
}

export const medal = (tier) => tier
  ? `<span class="medal medal-${tier}" title="${LEVEL_LABEL[tier]} medal">${itemImg('medal-' + tier)}</span>`
  : '';

const LOCK = '<span class="rg-lock" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="2.6" fill="currentColor"/><path d="M8.2 10.5 V8 a3.8 3.8 0 0 1 7.6 0 V10.5" fill="none" stroke="currentColor" stroke-width="2.6"/><circle cx="12" cy="15.2" r="1.7" fill="#fff"/></svg></span>';
const ARROW = '<svg class="nu-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12 H18 M13 6.5 L18.5 12 L13 17.5" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// A region's star Kaimon for the Next up card: the most evolved one this trainer
// has caught there. None caught yet: Kaizo gets out the map.
function regionStar(p, table) {
  const caught = regionSpecies(table).filter((s) => p.dex[s.id]?.caught).sort((a, b) => b.stage - a.stage);
  return caught.length ? `<span class="nu-mon">${creatureArt(caught[0])}</span>` : uiImg('kaizo-map', 'nu-kaizo');
}

// Up to four facts as little chips, then "+3" for the rest.
function factChips(facts) {
  const show = facts.slice(0, 4);
  return `<span class="nu-facts">${show.map((id) => `<span>${factText(id)}</span>`).join('')}${facts.length > show.length ? `<span class="more">+${facts.length - show.length}</span>` : ''}</span>`;
}

// Next up: one big card that says exactly what to do now. One tap starts it.
function nextCard(p, nu) {
  const R = nu.table ? regionByKey(nu.table) : null, tag = regionTag(nu.table);
  const T = R ? TYPES[R.type] : null;
  const prog = (n, lvl, frac) => `<span class="nu-prog"><span class="nu-prog-top">${medal(lvl)}<span><b>${n} of 10</b> facts at ${LEVEL_LABEL[lvl]}</span></span><span class="bar"><span style="width:${Math.round(frac * 100)}%"></span></span></span>`;
  let c;
  switch (nu.kind) {
    case 'rest':
      c = { kicker: 'All done today', title: 'Kaimon nap time', sub: 'Your Kaimon are napping so they get stronger. Come back tomorrow!', cta: 'See you tomorrow', bg: sceneSrc('training'), who: uiImg('kaizo-sleep', 'nu-kaizo') };
      break;
    case 'gym':
      c = { kicker: 'Gym ready!', title: `Battle ${esc(R.champion)}`, sub: `Your ${tag} have a medal. Win the ${esc(R.badge)}!`, cta: 'Battle!', bg: gymSrc(R.table), who: trainerBody(trainerKey({ kind: 'champ', table: R.table }), 'talking', 'nu-trainer'),
        extra: `<span class="nu-prize">${badgeImg(R.table)}<span>${esc(R.badge)}</span></span>` };
      break;
    case 'boss':
      c = { kicker: 'The final gym', title: 'Battle Boss Papa', sub: "You won every badge. Papa's Gym is open!", cta: 'Battle!', bg: gymSrc('papa'), who: trainerBody('boss-papa', 'talking', 'nu-trainer') };
      break;
    case 'quiz':
      c = { kicker: 'Pop Quiz', title: "Teacher K's Pop Quiz", sub: 'A quick battle with the facts that keep getting away. Win a Mega Ball!', cta: 'Start the quiz', bg: sceneSrc('training'), who: trainerBody('teacher-k', 'quiz', 'nu-trainer') };
      break;
    case 'tricky': {
      c = { kicker: 'Fix it', title: 'Catch your tricky facts', sub: 'These got away this week. One round to catch them!', cta: 'Practice tricky facts', bg: sceneSrc('training'), who: uiImg('kaizo-search', 'nu-kaizo'),
        extra: factChips(nu.facts) };
      break;
    }
    case 'region':
      c = nu.first || nu.fresh
        ? { kicker: nu.first ? 'Start here' : 'New region', title: `Explore ${esc(R.name)}`,
          sub: nu.first ? `Your first region is the ${tag}. Answer cards to catch the Kaimon that live here.` : `A new region! Answer ${tag} cards to meet the Kaimon that live here.`,
          cta: `Play the ${tag}`, bg: sceneSrc(String(R.table)), who: trainerBody('teacher-k', 'point', 'nu-trainer') }
        : { kicker: 'Keep exploring', title: `Explore ${esc(R.name)}`, sub: `Practice the ${tag}. Get every fact to Bronze to open the gym.`,
          cta: `Play the ${tag}`, bg: sceneSrc(String(R.table)), who: regionStar(p, R.table), extra: prog(nu.count, nu.next, nu.frac) };
      break;
    case 'weak':
      c = { kicker: 'Power up', title: `Power up the ${tag}`,
        sub: nu.why === 'slow' ? `You know the ${tag}. Now make them fast!` : `Some ${tag} keep getting away. One round makes them stronger.`,
        cta: `Play the ${tag}`, bg: sceneSrc(String(R.table)), who: regionStar(p, R.table),
        extra: nu.facts.length ? factChips(nu.facts) : prog(nu.count, nu.next, nu.frac) };
      break;
    case 'shine':
      c = { kicker: `Next medal: ${LEVEL_LABEL[nu.next]}`, title: `Make the ${tag} shine`, sub: `Fast right answers on different days earn ${LEVEL_LABEL[nu.next]}.`,
        cta: `Play the ${tag}`, bg: sceneSrc(String(R.table)), who: regionStar(p, R.table), extra: prog(nu.count, nu.next, nu.frac) };
      break;
    default:
      c = { kicker: 'Hundred Hero', title: 'Every fact is a Star!', sub: 'Keep them shining with a mixed round.', cta: 'Mixed practice', bg: sceneSrc('tower'), who: uiImg('kaizo-badge', 'nu-kaizo') };
  }
  const style = T ? `--rc:${T.color};--rl:${T.light};--ri:${T.ink}` : '';
  return `<button class="nu nu-${nu.kind}" data-next="${nu.kind}"${nu.table ? ` data-table="${nu.table}"` : ''} style="${style}" aria-label="Next up: ${c.title.replace(/"/g, '&quot;')}. ${esc(c.cta)}">
    <span class="nu-art" aria-hidden="true">
      <img class="nu-bg" src="${c.bg}" alt="" draggable="false" decoding="async">
      <span class="nu-who">${c.who}</span>
      <span class="nu-kicker">${esc(c.kicker)}</span>
    </span>
    <span class="nu-body">
      <span class="nu-title">${c.title}</span>
      <span class="nu-sub">${c.sub}</span>
      ${c.extra || ''}
      <span class="nu-go">${esc(c.cta)}${ARROW}</span>
    </span>
  </button>`;
}

// Today ring: a calm ring in three parts, one per round, that fills as cards are
// answered. No streak, no countdown, nothing lost on a day off. Just "Goal done!".
function todayRing(p) {
  const n = cardsToday(p), size = roundSize(p), rounds = roundsToday(p), done = rounds >= GOAL_ROUNDS;
  const C = 2 * Math.PI * 24, GAP = 14, seg = C / GOAL_ROUNDS - GAP;
  const arc = (i, f, cls) => f > 0 ? `<circle class="${cls}" cx="32" cy="32" r="24" stroke-dasharray="${(seg * f).toFixed(1)} ${C.toFixed(1)}" transform="rotate(${(-90 + i * 360 / GOAL_ROUNDS + (GAP / C) * 180).toFixed(1)} 32 32)" style="--i:${i};--len:${(seg * f).toFixed(1)}"/>` : '';
  const parts = Array.from({ length: GOAL_ROUNDS }, (_, i) => arc(i, 1, 'today-track') + arc(i, Math.max(0, Math.min(1, (n - i * size) / size)), 'today-fill')).join('');
  return `<div class="today${done ? ' done' : ''}" role="img" aria-label="Today: ${rounds} of ${GOAL_ROUNDS} rounds${done ? '. Goal done!' : ''}">
    <span class="today-ring"><svg viewBox="0 0 64 64" aria-hidden="true"><circle class="today-out" cx="32" cy="32" r="30"/>${parts}</svg>
    <span class="today-num" aria-hidden="true">${done ? '<svg viewBox="0 0 24 24"><path d="M5 12.5 L10 17.5 L19 7" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' : `${rounds}<small>of ${GOAL_ROUNDS}</small>`}</span></span>
    <span class="today-label" aria-hidden="true">${done ? 'Goal done!' : 'Today'}</span>
  </div>`;
}

// TEMP: two buttons to change lands until the world map is Home. Remove this function,
// its use in renderHome, the [data-land-temp] handler and .land-temp in css/lands.css.
const landSwitchTEMP = (p) => `<div class="land-temp" role="group" aria-label="Pick a land">${LANDS.map((l) => `<button class="btn-chunky btn-sm${currentLand(p) === l.id ? ' btn-primary' : ''}" data-land-temp="${l.id}" aria-pressed="${currentLand(p) === l.id}">${l.sym} ${l.name}</button>`).join('')}</div>`;

function regionRow(p, r, nu, glow = false) {
  const t = TYPES[r.type];
  const tier = tableTier(p, r.table);
  const prog = tableProgress(p, r.table);
  const enabled = tablesFor(p, r.land).includes(r.table);
  const tag = regionTag(r.table);
  const won = p.battles.champs[r.table];
  const now = nu.table === r.table && ['region', 'shine', 'gym', 'weak'].includes(nu.kind);
  const gymState = !gymOpen(p, r.table) ? 'locked' : won ? 'won' : 'ready';
  const rule = gymNeedsBronze(p); // a surprise's rule: every gym battle needs Bronze
  const gymLabel = gymState === 'locked' ? (rule ? `${r.champion}'s gym is locked. Get a Bronze medal in the ${tag} to battle this gym.` : `${r.champion}'s gym is locked. Get a Bronze medal on the ${tag} to open it.`) : `Battle ${r.champion} at the ${tag} gym${won ? '. Badge earned' : '. Ready!'}`;
  const lock = rule ? `<span class="rg-lock rg-bronze" aria-hidden="true">${itemImg('medal-bronze')}</span>` : LOCK;
  return `<div class="rg-row${enabled ? '' : ' off'}${now ? ' now' : ''}" style="--rc:${t.color};--rl:${t.light};--ri:${t.ink}">
    <button class="rg" data-play="${r.table}" ${enabled ? '' : 'aria-disabled="true"'} aria-label="${esc(r.name)}, the ${tag}${tier ? `, ${LEVEL_LABEL[tier]} medal` : ''}">
      <span class="rg-thumb" style="--scene:${esc(cssUrl(sceneSrc(String(r.table), true)))}" aria-hidden="true"><b>${tag.slice(0, -1)}<small>s</small></b></span>
      <span class="rg-text"><strong>${esc(r.name)}</strong><span class="rg-prog"><span class="bar mini"><span style="width:${Math.round(prog * 100)}%"></span></span>${medal(tier)}</span></span>
    </button>
    ${enabled ? `<button class="rg-gym ${gymState}${glow && gymState === 'ready' ? ' sup-glow' : ''}" data-champ="${r.table}" aria-label="${esc(gymLabel)}">${gymImg(r.table)}${gymState === 'won' ? badgeImg(r.table, 'rg-badge') : gymState === 'ready' ? '<span class="rg-ready">Battle!</span>' : `${lock}<span class="rg-gym-tag">Get Bronze</span>`}</button>` : ''}
  </div>`;
}

export function renderHome(root, go, params = {}) {
  const p = active();
  // Record any Kaimon that is ready to evolve (an old save's starter, Kairo after a year).
  if (evolveReady(p).length) { save(); syncNow(); }
  if (hatCheck(p)) { touch(p); syncNow(); } // a hat a surprise took back comes off
  const partner = buddyOf(p);
  const dex = dexCounts(p);
  const nu = nextUp(p);
  const land = landById(currentLand(p)), mul = land.id === 'mul';
  const tables = tablesFor(p);
  const total = tables.length;
  const beaten = tables.filter((t) => p.battles.champs[t]).length;
  const open = bossUnlocked(p);
  const qReady = quizReady(p) && quizUseful(p), qNext = quizNextIn(p);
  const wn = params.guide ? { items: [], fresh: [] } : wardrobeNews(p);
  root.innerHTML = `
    <section class="screen home home2">
      <header class="topbar">
        <button class="trainer-chip" data-trainer aria-label="Your trainer page">
          <span class="trainer-av">${avatarSVG(trainerLook(p))}</span>
          <span class="trainer-text"><strong>${esc(p.name)}${p.stats.stars ? ` <span class="stars" title="Good Work Stamps">★${p.stats.stars}</span>` : ''}</strong><small>${trainerTitle(p)}</small></span>
        </button>
        <button class="icon-btn menu-btn" data-menu aria-label="Menu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7 H19 M5 12 H19 M5 17 H19" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg></button>
      </header>
      ${previewBanner()}
      ${landSwitchTEMP(p)}

      <div class="home-main">
        <div class="home-side">
          ${nextCard(p, nu)}
          ${wn.items.length ? unlockCardHTML(p, wn.items, { close: true, cls: 'home-wd' }) : ''}

          <div class="actions">
          <button class="quick" data-play="mix" aria-label="Quick practice. ${mul ? 'Mixed times tables' : 'Mixed division'}.">
            <span class="quick-cards" aria-hidden="true"><img src="${CARD_BACK}" alt="" draggable="false"><img src="${CARD_BACK}" alt="" draggable="false"><img src="${CARD_BACK}" alt="" draggable="false"></span>
            <span class="quick-text"><strong>Quick practice</strong><small>${mul ? 'Mixed times tables' : 'Mixed division'}</small></span>
            <span class="quick-go" aria-hidden="true">${ARROW}</span>
          </button>

            ${coopTileHTML(p) /* Times Two (preview) */}
            <button class="tile tile-dex" data-dex aria-label="Kaidex. ${dex.caught} of ${dex.total} caught."><span class="tile-ic" aria-hidden="true">${kaidexIcon()}</span><span class="tile-text"><strong>Kaidex</strong><small>${dex.caught} of ${dex.total}</small></span></button>
            <button class="tile tile-quiz${qReady ? ' ready' : ''}" data-quiz><span class="tile-ic tile-face" aria-hidden="true">${trainerFace('teacher-k')}</span><span class="tile-text"><strong>Pop Quiz</strong><small>${qReady ? 'Ready!' : !quizUseful(p) ? 'Opens soon' : `In ${qNext} day${qNext === 1 ? '' : 's'}`}</small></span></button>
          </div>
        </div>

        <div class="home-regions">
          <div class="buddy">
            <button class="buddy-art" data-buddyteam aria-label="Your Buddy, ${esc(partner.species.name)}, level ${partner.level}. Tap to switch.">${creatureArt(partner.species)}</button>
            <span class="buddy-info">
              <span class="buddy-name"><span class="buddy-nm">${esc(partner.species.name)}</span><span class="lv-tag">Lv ${partner.level}</span><button class="buddy-switch" data-buddyteam aria-label="Switch your Buddy">Switch</button></span>
              <span class="bar xp-bar" role="progressbar" aria-label="XP to the next level" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round((partner.into / partner.need) * 100)}"><span style="width:${Math.round((partner.into / partner.need) * 100)}%"></span></span>
              <small class="buddy-note">${partner.max ? 'Top level!' : `${Math.ceil(partner.need - partner.into)} XP to Lv ${partner.level + 1}`}${partner.evolveAt && !partner.max ? `. Evolves at Lv ${partner.evolveAt}` : ''}</small>
              ${boostChip(p)}
            </span>
            ${todayRing(p)}
            <button class="balls-row" data-balls aria-label="Your balls. Tap to learn how to use them.">
              <span class="ball-count" title="Capture Balls">${ballIcon('capture')}∞</span>
              <span class="ball-count" title="Super Balls">${ballIcon('super')}${p.balls.super}</span>
              <span class="ball-count" title="Mega Balls">${ballIcon('mega')}${p.balls.mega}</span>
              <span class="ball-count" title="Legend Balls">${ballIcon('legend')}${p.balls.legend}</span>
              ${p.items.snack ? `<span class="ball-count" title="Power Snacks">${snackIcon()}${p.items.snack}</span>` : ''}
            </button>
          </div>
          ${questsCard(p) /* [systems] daily quests */}

          <div class="rg-head"><h2 class="section-title">Pick a region</h2><span class="rg-count">${ribbon()}${beaten} of ${total} badges</span></div>
          <p class="section-sub">${mul ? 'Tap a region to practice its times table.' : 'Tap a region to practice dividing.'} Tap a gym to battle.</p>
          <div class="rg-list">
            ${regionsOf(land.id).map((r) => regionRow(p, r, nu, !!params.glow)).join('')}
            ${mul ? `<button class="rg-boss${open ? ' open' : ''}" data-boss ${open ? '' : 'aria-disabled="true"'}>
              <span class="rg-thumb rg-thumb-gym" aria-hidden="true">${gymImg('papa')}</span>
              <span class="rg-text"><strong>Papa's Gym</strong>
                <small>${open ? (p.battles.boss ? 'Boss Papa wants a rematch.' : 'Boss Papa is waiting!') : `The final gym. Win all ${total} badges to get in.`}</small>
                ${open ? '' : `<span class="bar mini"><span style="width:${Math.round((beaten / total) * 100)}%"></span></span>`}
              </span>
              <span class="rg-boss-face" aria-hidden="true">${trainerFace('boss-papa')}</span>
            </button>
            ${towerTile(p)}` : ''}<!-- Hundred Tower hook; Papa's Gym and the Tower are in Multara -->
          </div>
        </div>
        <p class="ver-foot">© 2026 Kaimon Games · Kaimon Multiply v${VERSION}</p>
      </div>
    </section>`;
  // A long Buddy name shrinks to fit its row, so the Switch button never covers the Today ring.
  const fitBuddy = () => fitText(root.querySelector('.buddy-nm'), 12);
  fitBuddy();
  document.fonts?.ready.then(fitBuddy);
  // Pictures arriving or a turn of the iPad can change the column: fit again when it does.
  const bInfo = root.querySelector('.buddy-info');
  if (bInfo && window.ResizeObserver) {
    let lastW = 0;
    const ro = new ResizeObserver(([e]) => {
      if (!root.isConnected || !bInfo.isConnected) { ro.disconnect(); return; }
      const w = Math.round(e.contentRect.width);
      if (w !== lastW) { lastW = w; fitBuddy(); }
    });
    ro.observe(bInfo);
  }

  const timesUp = () => {
    if (!limitReached(p)) return false;
    sheet(`<div class="celebrate"><div class="rest-art">${uiImg('kaizo-sleep')}</div>
      <h2>That's today's Kaimon time!</h2>
      <p>Your Kaimon are napping so they can get stronger. Come back tomorrow for more catching and battles.</p>
      <p class="note">A grown-up can add more time.</p>
      <button class="btn-chunky btn-primary" data-close>Okay</button></div>`);
    return true;
  };
  on(root, 'click', '[data-play]', (e, el) => {
    unlock(); sfx.tap();
    if (timesUp()) return;
    const t = saveKeyOf(el.dataset.play); // 'mix' has none
    if (t && !tablesFor(p).includes(t)) return;
    go('play', { table: t });
  });
  // Remember where the player was, so coming back from a battle (or backing out of
  // a Gym Leader's intro) lands in the same spot instead of the top of the page.
  const keepPlace = () => { try { sessionStorage.setItem('kaimon.homePlace', JSON.stringify({ y: (document.scrollingElement || document.documentElement).scrollTop, at: Date.now() })); } catch {} };
  // Next up: one tap starts it.
  on(root, 'click', '[data-next]', (e, el) => {
    unlock(); sfx.tap();
    if (timesUp()) return;
    const t = saveKeyOf(el.dataset.table);
    switch (el.dataset.next) {
      case 'gym': keepPlace(); return go('battle', { kind: 'champ', table: t });
      case 'boss': keepPlace(); return go('battle', { kind: 'boss' });
      case 'quiz': keepPlace(); return go('battle', { kind: 'quiz' });
      case 'tricky': return go('play', { table: null, focus: 'tricky' });
      case 'weak': return go('play', { table: t });
      case 'master': return go('play', { table: null });
      default: return go('play', { table: t });
    }
  });
  on(root, 'click', '[data-champ]', (e, el) => {
    unlock(); sfx.tap();
    const t = saveKeyOf(el.dataset.champ);
    if (!gymOpen(p, t)) return gymLocked(p, t, go, timesUp);
    if (timesUp()) return;
    keepPlace(); go('battle', { kind: 'champ', table: t });
  });
  on(root, 'click', '[data-boss]', () => {
    unlock(); sfx.tap();
    if (timesUp()) return;
    if (bossUnlocked(p)) { keepPlace(); go('battle', { kind: 'boss' }); }
    else sheet(`<h2>Papa's Gym</h2><p>The final gym, and a CrossFit gym. Boss Papa only battles trainers who have every Gym Leader badge. Come back when you have them all.</p><div class="sheet-actions"><button class="btn-chunky btn-primary" data-close>Okay</button></div>`);
  });
  on(root, 'click', '[data-land-temp]', (e, el) => { sfx.tap(); setLand(p, el.dataset.landTemp); go('home'); }); // TEMP
  on(root, 'click', '[data-menu]', () => { unlock(); sfx.tap(); homeMenu(p, go); });
  on(root, 'click', '[data-balls]', () => { unlock(); sfx.tap(); ballsHelp(p); });
  // Evolution moments: each evolution is shown once on this device, for any Kaimon.
  // A one-time surprise for this trainer: its scene first, everything else after it.
  const sup = params.guide ? null : sceneToShow(p);
  if (sup) showSurprise(p, sup, () => go('home', { glow: true }));
  else { evolutionMoments(p); setTimeout(() => { if (root.isConnected && !params.guide) maybeTimesTwoIntro(p, go); }, 900); } // Times Two: Teacher K's story, once
  // A surprise that arrives by family sync while Home is open shows right away.
  const offSync = onSyncChange((st) => {
    if (!root.isConnected) return offSync();
    if (st.busy || document.querySelector('.sheet-wrap, .sup-scene, .overlay') || !sceneToShow(p)) return;
    offSync(); go('home');
  });
  if (params.glow) setTimeout(() => { const g = root.querySelector('.sup-glow'); if (g && root.isConnected) g.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' }); }, 350);
  on(root, 'click', '[data-buddyteam]', () => { unlock(); sfx.tap(); teamSheet(p, () => { keepPlace(); go('home'); }, { mode: 'buddy' }); });
  // Beat Boss Papa but never caught Kairo (the app closed, or the result was skipped):
  // Kairo waits on the home screen until it's caught. It can never be missed.
  if (!sup && p.battles.boss > 0 && !p.dex[MYTHIC_ID]?.caught) setTimeout(() => kairoWaiting(p, go), 600);
  on(root, 'click', '[data-dex]', () => { sfx.tap(); go('kaidex'); });
  on(root, 'click', '[data-coop]', () => { unlock(); sfx.tap(); if (timesUp()) return; keepPlace(); go('coop'); }); // Times Two
  on(root, 'click', '[data-tower]', () => { unlock(); sfx.tap(); keepPlace(); go('tower'); }); // Hundred Tower hook
  on(root, 'click', '[data-quiz]', () => { unlock(); sfx.tap(); if (timesUp()) return; keepPlace(); go('battle', { kind: 'quiz' }); });
  on(root, 'click', '[data-trainer]', () => { sfx.tap(); trainerChipSheet(go); }); // trainer page or Switch trainer
  bindQuests(root, go); // [systems] daily quests

  try {
    const place = JSON.parse(sessionStorage.getItem('kaimon.homePlace') || 'null');
    sessionStorage.removeItem('kaimon.homePlace');
    if (place && Date.now() - place.at < 30 * 60000) {
      requestAnimationFrame(() => { (document.scrollingElement || document.documentElement).scrollTop = place.y; });
    }
  } catch {}

  // New Wardrobe colors: a card under Next up, with a little fanfare the first time.
  if (wn.items.length) {
    wireUnlockCard(root.querySelector('.home-wd'), p, wn.fresh, {
      onWear: () => { clearWardrobeNews(p); const av = root.querySelector('.trainer-av'); if (av) av.innerHTML = avatarSVG(trainerLook(p)); },
      onOpen: () => { clearWardrobeNews(p); go('trainer', { wardrobe: true }); },
      onHide: () => clearWardrobeNews(p),
    });
    if (wn.fresh.length) setTimeout(() => sfx.levelUp(), 500);
  }

  // Right after the guided first game: Teacher K shows where things are.
  if (params.guide === 'next') homeTour();

  if (params.celebrate === 'stamp') {
    sfx.levelUp();
    sheet(`<div class="celebrate">
      <div class="stamp-row" aria-hidden="true"><span class="stamp-teacher">${poseSwap(trainerBody('teacher-k', 'stamp'), trainerBody('teacher-k', 'won'), 'stamp-swap')}</span><span class="celebrate-stamp">${uiImg('starburst', 'cs-burst')}${itemImg('good-work-stamp')}</span></div>
      <h2>Good Work Stamp!</h2>
      <p>${esc(p.name)}, your grown-up says you did great on real math work. Teacher K is proud of you! Here's a reward:</p>
      <div class="celebrate-row"><span>${ballIcon('mega')} Mega Ball</span><span>${snackIcon()} 3 Power Snacks</span><span class="stars">★ Gold star</span></div>
      <button class="btn-chunky btn-primary" data-close>Awesome!</button></div>`);
  }
}

// New Wardrobe colors earned away from a practice round (a battle, another family
// device, or answers given before the Wardrobe existed). They stay on Home (this
// device only) until the trainer wears one, opens the Wardrobe or hides the card.
function wardrobeNews(p) {
  const fresh = wardrobeCheck(p);
  let ids = [];
  try { ids = JSON.parse(localStorage.getItem(WD_NEW(p)) || '[]'); } catch {}
  for (const it of fresh) if (!ids.includes(it.id)) ids.push(it.id);
  try { if (ids.length) localStorage.setItem(WD_NEW(p), JSON.stringify(ids)); } catch {}
  return { items: ids.map(wearItem).filter(Boolean), fresh };
}

// A locked gym: say how to open it, with one tap to practice that table.
function gymLocked(p, table, go, timesUp) {
  const R = regionByKey(table), T = TYPES[R.type], tag = regionTag(table);
  const sh = sheet(`<div class="gym-locked" style="--rc:${T.color};--rl:${T.light};--ri:${T.ink}">
    <div class="gym-locked-art" aria-hidden="true">${gymImg(table)}${LOCK}</div>
    <h2>${esc(R.champion)}'s gym is locked</h2>
    ${gymNeedsBronze(p) ? `<p>Get a Bronze medal in the ${tag} to battle this gym.</p><p class="note">The Gym Leaders got stronger. Now every gym battle needs that table's Bronze medal, even a rematch.</p>` : `<p>Get a Bronze medal on the ${tag} to open this gym.</p>`}
    <p class="note">${medal('bronze')}Bronze: every ${tag} fact right on 2 different days.</p>
    <div class="sheet-actions"><button class="btn-chunky" data-close>Okay</button><button class="btn-chunky btn-primary" data-practice>Practice the ${tag}</button></div>
  </div>`);
  sh.el.querySelector('[data-practice]').addEventListener('click', () => {
    sfx.tap(); sh.close();
    if (timesUp()) return;
    go('play', { table });
  });
}

function kairoWaiting(p, go) {
  if (document.querySelector('.sheet-wrap') || p.dex[MYTHIC_ID]?.caught) return;
  const m = byId(MYTHIC_ID);
  sfx.mythic();
  const sh = sheet(`<div class="celebrate kairo-wait">
    ${kairoArrive(m)}
    <h2>Kairo is waiting for you!</h2>
    <p>The Kaimon that watched you beat Boss Papa came back. It wants to join your team.</p>
    <button class="btn-chunky btn-primary btn-xl" data-throw>${ballIcon('legend')} Throw a Legend Ball</button></div>`);
  let thrown = false;
  sh.el.querySelector('[data-throw]').addEventListener('click', async (e) => {
    if (thrown) return;
    thrown = true;
    e.currentTarget.disabled = true;
    if ((p.balls.legend || 0) > 0) giveBall(p, 'legend', -1);
    catchIt(p, MYTHIC_ID);
    save(); syncNow();
    await legendThrow(sh.el.querySelector('.mythic-arrive'));
    sfx.caught();
    sh.el.querySelector('.celebrate').innerHTML = `${kairoCaught(m)}
      <h2>You caught Kairo!</h2>
      <p>The mythic Kaimon, Kaidex #${String(m.num).padStart(3, '0')}. Some say a trainer named Kai dreamed it up.</p>
      <button class="btn-chunky btn-primary" data-dex>See it in the Kaidex</button>`;
    sh.el.querySelector('[data-dex]').addEventListener('click', () => { sh.close(); go('kaidex'); });
  });
}

// The four balls get cooler as they get stronger: blue, emerald, gold, prismatic.
export const ballIcon = (kind) => ballImg(kind, 'ball-svg');

export const snackIcon = () => itemImg('power-snack', 'ball-svg');

export const ribbon = () => `<svg class="ribbon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 13 L5 22 L9 20 L11 23 L12 15 Z M16 13 L19 22 L15 20 L13 23 L12 15 Z" fill="#E8492A" stroke="#14213D" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12" cy="9" r="7" fill="#F2B705" stroke="#14213D" stroke-width="2"/></svg>`;

// The kid-facing menu. Simple things kids may change, plus the locked grown-ups area.
function homeMenu(p, go) {
  const row = (attrs, icon, label, sub = '') => `<button class="menu-row" ${attrs}><span class="menu-ic" aria-hidden="true">${icon}</span><span class="menu-txt"><strong>${label}</strong>${sub ? `<small>${sub}</small>` : ''}</span><span class="menu-go" aria-hidden="true">›</span></button>`;
  const sh = sheet(`<div class="home-menu">
    <h2>Menu</h2>
    <label class="menu-row menu-switch"><span class="menu-ic" aria-hidden="true">${uiImg('icon-sound')}</span><span class="menu-txt"><strong>Sound</strong><small>Music and sound effects</small></span><input type="checkbox" class="switch" data-sound ${p.settings.sound ? 'checked' : ''} aria-label="Sound"></label>
    <label class="menu-row menu-switch"><span class="menu-ic" aria-hidden="true">${uiImg('icon-quick')}</span><span class="menu-txt"><strong>Quick mode</strong><small>Shorter catches and battle moves, more cards</small></span><input type="checkbox" class="switch" data-quick ${p.settings.quick ? 'checked' : ''} aria-label="Quick mode"></label>
    ${calmMode(p) ? '' : row(`data-m="bolt"${boltUnlocked(p) ? '' : ' data-locked'}`, itemImg('time-freeze', 'menu-bolt-img'), 'Lightning Round', boltUnlocked(p) ? (boltBest(p) ? `60-second sprint. Your best: ${boltBest(p)}` : '60-second sprint. Grown-ups can play too!') : boltLockedNote(p)) /* [systems] */}
    ${row('data-m="how"', uiImg('icon-howto'), 'How to play', 'Teacher K explains everything')}
    ${row('data-m="balls"', ballIcon('capture'), 'Ball guide', 'Which ball to throw, and how to earn more')}
    ${row('data-m="types"', typeIcon('water', 'menu-type-ic'), 'Types', 'Which Kaimon hit hardest in battles')}
    ${row('data-m="switch"', uiImg('icon-trainers'), 'Title screen', 'Switch trainer or add a new one')}
    ${row('data-m="device"', deviceIcon(), 'Play on another device', 'Open the game on an iPad, phone or Chromebook')}
    ${row('data-m="feedback"', uiImg('kaizo-feedback'), 'Send feedback', 'Tell the maker what you love and what you don\u2019t')}
    ${((r) => row('data-m="rate"', rateIcon(), 'Rate the game', r?.stars ? `You gave it ${r.stars} star${r.stars === 1 ? '' : 's'}. Change it any time.` : r ? 'Change your rating any time' : 'Give it 1 to 5 stars'))(myRating())}
    <button class="menu-row menu-share" data-share><span class="menu-ic" aria-hidden="true">${shareIcon()}</span><span class="menu-txt"><strong>Share the game</strong><small>Send a friend the link</small></span></button>
    <button class="menu-row menu-grown" data-grownups><span class="menu-ic" aria-hidden="true">${uiImg('icon-grownups')}</span><span class="menu-txt"><strong>Grown-ups</strong><small>Settings and progress. Needs the grown-up PIN.</small></span></button>
    <p class="menu-ver">Kaimon Multiply v${VERSION}${offlineBadgeHTML('menu-badge')}</p>
  </div>`, { cls: 'menu-sheet', x: true });
  sh.el.querySelector('[data-quick]').addEventListener('change', (e) => {
    setSetting(p, 'quick', e.target.checked);
    syncNow();
    sfx.tap();
    toast(p.settings.quick ? 'Quick mode on. Catches and attacks go faster.' : 'Quick mode off', 2000);
  });
  sh.el.addEventListener('click', (e) => {
    const m = e.target.closest('[data-m]')?.dataset.m;
    if (!m) return;
    sfx.tap(); sh.close();
    const back = () => setTimeout(() => homeMenu(p, go), 120);
    if (m === 'how') setTimeout(() => howToPlay(p, { back }), 200);
    if (m === 'balls') setTimeout(() => ballsHelp(p, { back }), 200);
    if (m === 'types') setTimeout(() => typesGuide({ back }), 200); // [types]
    if (m === 'device') setTimeout(() => openPlayElsewhere({ back }), 200);
    if (m === 'feedback') setTimeout(() => openFeedback({ place: 'menu', back }), 200);
    if (m === 'rate') setTimeout(() => openRate({ place: 'menu', back }), 200);
    if (m === 'switch') go('welcome');
    if (m === 'bolt') { if (!boltUnlocked(p)) { setTimeout(() => toast(`Lightning Round: ${boltLockedNote(p)}.`, 2600), 200); return; } if (!limitReached(p)) go('lightning'); } // [systems]
  });
  // Grown-ups is behind the PIN, so a plain tap is enough.
  sh.el.querySelector('[data-grownups]').addEventListener('click', () => { sfx.tap(); sh.close(); go('grownups'); });
  // Share opens the device's share menu right from this tap (it needs a fresh tap).
  sh.el.querySelector('[data-share]').addEventListener('click', () => {
    sfx.tap();
    shareGame({ back: () => setTimeout(() => homeMenu(p, go), 120) }).then((s) => { if (s) sh.close(); });
  });
}

export const kaidexIcon = () => uiImg('kaidex-a', 'kdx-ic');

export function ballsHelp(p, opts = {}) {
  const row = (k, name, count, text) => `<div class="bh-row">${ballIcon(k)}<div><strong>${name} <span class="bh-count">${count}</span></strong><p>${text}</p></div></div>`;
  sheet(`<div class="balls-help">
    <h2>Your balls</h2>
    ${!(p.balls.super || p.balls.mega || p.balls.legend) ? `<div class="bh-empty">${uiImg('empty-bag')}<p>No special balls yet. Win them in Gym battles, with streaks and with medals!</p></div>` : ''}
    <p class="bh-how">When a wild Kaimon appears, tap the ball you want to throw. It gets a gold ring. Then answer: a right answer throws it. A ball with a little flame comes from your streak, so it doesn’t use one of yours.</p>
    ${row('capture', 'Capture Ball', '∞', 'Free, and you never run out. Good for most Kaimon.')}
    ${row('super', 'Super Ball', '×' + p.balls.super, 'Much better at catching. Win one from Gym Leaders. Get 5 right in a row and you throw Super Balls without using yours.')}
    ${row('mega', 'Mega Ball', '×' + p.balls.mega, 'Even better, for rare Kaimon. Win one by beating a Gym Leader the first time or with a Good Work Stamp. Get 10 right in a row and you throw Mega Balls without using yours.')}
    ${row('legend', 'Legend Ball', '×' + p.balls.legend, 'Never misses. Earn one each time a times table gets a new medal. Save it for a Kaimon you really want!')}
    <button class="btn-chunky btn-primary" data-close>Got it</button>
  </div>`, { ...opts, x: true });
}

// Every evolution not yet shown on this device, one after another. The first time
// this runs on a device (or after an update from before levels), the ones that already
// happened are just marked as seen: the old screen showed them.
function evolutionMoments(p) {
  const key = 'kaimon.evos.' + p.id;
  let seen;
  try { seen = JSON.parse(localStorage.getItem(key) || 'null'); } catch { seen = null; }
  const all = Object.keys(p.evos || {});
  const fresh = seen ? all.filter((k) => !seen.includes(k)) : [];
  try { localStorage.setItem(key, JSON.stringify(all)); } catch {}
  if (!fresh.length) return;
  const R = roster(p);
  const shows = fresh.map((k) => ({ from: byId(parseKey(k).id), to: R.all.get(p.evos[k].to) })).filter((x) => x.from && x.to).slice(0, 3);
  const show = (i) => {
    const x = shows[i];
    if (!x) return;
    const kairo = x.from.id === MYTHIC_ID;
    evolveMoment({
      from: x.from, to: x.to.species,
      kicker: kairo ? 'A whole year with Kairo... and it&#8217;s glowing!' : `What? ${esc(x.from.name)} is evolving!`,
      title: `${esc(x.from.name)} evolved into ${esc(x.to.species.name)}!`,
      text: kairo ? `Kaidex #060, the very last page. Kairo grew up right alongside you. Lv ${x.to.level}!` : `All those right answers paid off. Lv ${x.to.level}!`,
      btn: kairo ? 'Amazing!' : 'Awesome!',
      onClose: () => setTimeout(() => show(i + 1), 250),
    });
  };
  setTimeout(() => show(0), 400);
}
