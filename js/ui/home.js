import { mineArt } from '../core/looks.js';
import { active } from '../core/store.js';
import { TYPES } from '../data/creatures.js';
import { landById, currentLand, regionByKey, saveKeyOf, regionTag } from '../core/lands.js';
import { previewBanner } from '../core/env.js';
import { creatureArt } from '../core/art.js';
import { MISS, LEVEL_LABEL, factText } from '../core/facts.js';
import { dexCounts, trainerTitle, regionSpecies } from '../core/game.js';
import { roster, buddyOf, parseKey } from '../core/levels.js';
import { teamSheet } from './teamPicker.js';
import { quizReady, quizNextIn } from '../core/battle.js';
import { limitReached, cardsToday, roundSize, roundsToday, GOAL_ROUNDS } from '../core/playtime.js';
import { nextUp, quizUseful } from '../core/nextup.js';
import { VERSION } from '../data/changelog.js';
import { evolveMoment, poseSwap, kairoArrive, kairoCaught, legendThrow, unlockCardHTML, wireUnlockCard } from './moments.js';
import { wardrobeCheck, WD_NEW, clearWardrobeNews } from './wardrobe.js';
import { byId as wearItem } from '../core/wardrobe.js';
import { ballImg, itemImg, sceneSrc, gymSrc, badgeImg, uiImg, trainerFace, trainerBody, trainerKey, CARD_BACK, LOGO } from '../core/assets.js';
import { evolveReady, boostLeft, ball as giveBall, caught as catchIt, answer as recordAnswer } from '../core/actions.js';
import { BOOST } from '../core/levels.js';
import { save, touch, setSetting, setLand } from '../core/store.js';
import { syncNow } from '../core/sync.js';
import { byId, MYTHIC_ID, FUTURE_ID } from '../data/creatures.js';
import { avatarSVG, trainerLook } from './avatars.js';
import { withSigns } from './equation.js';
import { esc, signText, on, $, sheet, soundIcon, toast, fitText, reducedMotion, say } from './dom.js';
import { sfx, unlock } from '../core/sound.js';
import { shareGame, shareIcon } from './share.js';
import { openPlayElsewhere, deviceIcon } from './playElsewhere.js';
import { openFeedback, openRate, myRating, rateIcon } from './feedback.js';
import { trainerChipSheet } from './onboarding.js';
import { LAYOUTS, mapHTML, landsHTML, tabsHTML, tabLabel, bindMap, openSpot, openBridge, bridgeTable, ferryWords, fareFor, fareUsed, fareHow, fareState, openFare, tripFor, bridgeWords, SAIL_MS, CROSS, MYSTERY, ISLE } from './map.js'; // the world map
import { isleOpen } from '../core/isle.js';
import { ISLETS, PLAYFUL, awake, tideLow, lineFor, fryUp, friesFound, fryWhen, FRIES } from '../core/islets.js'; // the little islands far out at sea
import { nozomiMarker } from './nozomi.js'; // Nozomi's Swim Lessons, at Halfmoon Harbor
import { payFare } from '../core/mossy.js'; import { teaseFare, mossyCrossing } from './mossy.js'; // Mossyshark follows the ferry
import { pinResetNotice } from './pinReset.js';
import { today } from '../core/store.js';
import { coopTileHTML, maybeTimesTwoIntro } from './coop.js'; // Times Two
import { kidMark, kidLine } from './holo.js'; // drawn by a kid
import { questsCard, bindQuests, boltLockedNote } from './quests.js'; // [systems] daily quests, Lightning Round
import { boltUnlocked, boltBest, calmMode } from '../core/lightning.js'; // [systems] Lightning Round in the Menu
import { offlineBadgeHTML } from './offline.js';
import { homeTour, wantsFirstGame } from './firstGame.js';
import { howToPlay } from './howToPlay.js';
import { typesGuide } from './typesGuide.js'; // [types]
import { typeIcon } from '../core/assets.js'; // [types]
import { sceneToShow } from '../core/surprise.js'; // one-time surprises
import { showSurprise } from './surprise.js';
import { hatCheck } from '../core/wardrobe.js';
import { onSyncChange } from '../core/sync.js';
import { NAMES } from '../core/welcome2.js';
import { saveChipHTML, toSavePanel } from './saveNudge.js';

// The Not backed up chip (saveNudge.js), with a painted cloud for its mark. Its words and
// what it does are untouched.
const saveChip = (p) => saveChipHTML(p).replace(/<svg[\s\S]*?<\/svg>/, uiImg('icons/cloud-warning'));

// The painted map's opening look (the whole world, then the trainer's land) plays once
// on a device. The flag stays on this device.
const MAP_SEEN = 'kaimon.map2.seen';
const firstLook = () => { try { return !localStorage.getItem(MAP_SEEN); } catch { return false; } };
const lookDone = () => { try { localStorage.setItem(MAP_SEEN, '1'); } catch { /* private mode */ } };
// The bridge's sheet has been seen on this device, so the bridge is one tap from now on.
const BRIDGE_SEEN = 'kaimon.map2.bridge2'; // 2: the bridge became a way across, so its sheet is shown once more
const bridgeKnown = () => { try { return !!localStorage.getItem(BRIDGE_SEEN); } catch { return false; } };
const bridgeMet = () => { try { localStorage.setItem(BRIDGE_SEEN, '1'); } catch { /* private mode */ } };
// What this device remembers for each trainer, by trainer id. Never saved with the trainer
// and never sent.
const jar = (key) => ({
  get(p) { try { return JSON.parse(localStorage.getItem(key) || '{}')[p.id] ?? null; } catch { return null; } },
  set(p, v) { try { const all = JSON.parse(localStorage.getItem(key) || '{}'); all[p.id] = v; localStorage.setItem(key, JSON.stringify(all)); } catch { /* private mode */ } },
});
// The ferry's fare is asked once a day each way: { day, mul, div }.
const FARE_LOG = jar('kaimon.fare');
// The Isle of X shows once a trainer has won at Papa's Gym in both lands, and stays from
// then on (isleOpen). The fog lifting off it is shown once on a device for each trainer.
const ISLE_SEEN = jar('kaimon.map2.isle');
// Quests that stand on a place on the map. Each one is a little bubble on its region's
// landmark and a row at the top of that region's sheet (map.js draws both):
//   { region: 'd2', face: '<img ...>', label: 'Nozomi needs a coach!', quiet: false, onTap: () => go('nozomi') }
// region is a region key, face is HTML, label is what the row and a screen reader say, and
// onTap runs for the bubble and for the row. None yet: a quest adds itself to this list.
// quiet: nothing to do there right now, so the face shows without the "!" bubble.
// Next up never points at a quest: these are extras for a trainer who looks around.
export const questMarkers = (p, go) => [nozomiMarker(p)].filter(Boolean).map((m) => ({ ...m, onTap: () => go('nozomi') }));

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
  return `<span class="nu-facts">${show.map((id) => `<span>${signText(factText(id))}</span>`).join('')}${facts.length > show.length ? `<span class="more">+${facts.length - show.length}</span>` : ''}</span>`;
}

// Next up: one big card that says exactly what to do now. One tap starts it.
export function nextCard(p, nu) {
  const R = nu.table ? regionByKey(nu.table) : null, tag = regionTag(nu.table);
  const T = R ? TYPES[R.type] : null;
  const prog = (n, lvl, frac) => `<span class="nu-prog"><span class="nu-prog-top">${medal(lvl)}<span>${n || !frac ? `<b>${n} of 10</b> facts at ${LEVEL_LABEL[lvl]}` : `<b>On the way</b> to ${LEVEL_LABEL[lvl]}`}</span></span><span class="bar"><span style="width:${Math.round(frac * 100)}%"></span></span></span>`;
  let c;
  switch (nu.kind) {
    case 'rest':
      c = { kicker: 'All done today', title: 'Kaimon nap time', sub: 'Your Kaimon are napping so they get stronger. Come back tomorrow!', cta: 'See you tomorrow', bg: sceneSrc('training'), who: uiImg('kaizo-sleep', 'nu-kaizo') };
      break;
    case 'gym':
      c = { kicker: 'Gym ready!', title: `Battle ${esc(R.champion)}`, sub: `Your ${tag} have a medal. Win the ${esc(R.badge)}!`, cta: 'Battle!', bg: gymSrc(R.table), who: trainerBody(trainerKey({ kind: 'champ', table: R.table }), 'talking', 'nu-trainer'),
        extra: `<span class="nu-prize">${badgeImg(R.table)}<span>${esc(R.badge)}</span></span>` };
      break;
    case 'boss': // second: his gym in Dividia (nextup.js)
      c = { kicker: nu.second ? 'The second gym' : 'The final gym', title: 'Battle Boss Papa', sub: nu.second ? 'You won every Dividia badge. Halfzilla is waiting!' : "You won every badge. Papa's Gym is open!", cta: 'Battle!', bg: gymSrc(nu.second ? 'papa2' : 'papa'), who: trainerBody('boss-papa', 'talking', 'nu-trainer') };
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
  return `<button class="nu nu-${nu.kind}" data-next="${nu.kind}"${nu.table ? ` data-table="${nu.table}"` : ''}${nu.second ? ' data-second' : ''} style="${style}" aria-label="Next up: ${c.title.replace(/"/g, '&quot;')}. ${esc(c.cta)}">
    <span class="nu-art" aria-hidden="true">
      <img class="nu-bg" src="${c.bg}" alt="" draggable="false" decoding="async">
      <span class="nu-who">${c.who}</span>
    </span>
    <span class="nu-kicker">${esc(c.kicker)}</span>
    <span class="nu-body">
      <span class="nu-title">${withSigns(c.title)}</span>
      <span class="nu-sub${c.extra ? ' has-extra' : ''}">${withSigns(c.sub)}</span>
      ${c.extra || ''}
      <span class="nu-go">${signText(c.cta)}${ARROW}</span>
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

// Quick practice, Times Two, the Kaidex and the Pop Quiz.
function actionsHTML(p) {
  const mul = currentLand(p) === 'mul', dex = dexCounts(p);
  const qReady = quizReady(p) && quizUseful(p), qNext = quizNextIn(p);
  return `
          <button class="quick" data-play="mix" aria-label="Quick practice. ${mul ? 'Mixed times tables' : 'Mixed division'}.">
            <span class="quick-cards" aria-hidden="true"><img src="${CARD_BACK}" alt="" draggable="false"><img src="${CARD_BACK}" alt="" draggable="false"><img src="${CARD_BACK}" alt="" draggable="false"></span>
            <span class="quick-text"><strong>Quick practice</strong><small>${mul ? 'Mixed times tables' : 'Mixed division'}</small></span>
            <span class="quick-go" aria-hidden="true">${ARROW}</span>
          </button>

            ${coopTileHTML(p) /* Times Two (preview) */}
            <button class="tile tile-dex" data-dex aria-label="Kaidex. ${dex.caught} of ${dex.total} caught."><span class="tile-ic" aria-hidden="true">${kaidexIcon()}</span><span class="tile-text"><strong>Kaidex</strong><small>${dex.caught} of ${dex.total}</small></span></button>
            <button class="tile tile-quiz${qReady ? ' ready' : ''}" data-quiz><span class="tile-ic tile-face" aria-hidden="true">${trainerFace('teacher-k')}</span><span class="tile-text"><strong>Pop Quiz</strong><small>${qReady ? 'Ready!' : !quizUseful(p) ? 'Opens soon' : `In ${qNext} day${qNext === 1 ? '' : 's'}`}</small></span></button>`;
}

export function renderHome(root, go, params = {}) {
  const p = active();
  // Record any Kaimon that is ready to evolve (an old save's starter, Kairo after a year).
  if (evolveReady(p).length) { save(); syncNow(); }
  if (hatCheck(p)) { touch(p); syncNow(); } // a hat a surprise took back comes off
  const partner = buddyOf(p);
  const nu = nextUp(p);
  const wn = params.guide ? { items: [], fresh: [] } : wardrobeNews(p);
  const pinNote = params.guide ? null : pinResetNotice(); // a parent PIN reset that waits, or was just done
  root.innerHTML = `
    <section class="screen home home2">
      <header class="topbar">
        <div class="home-who"><button class="trainer-chip" data-trainer aria-label="Your trainer page">
          <span class="trainer-av">${avatarSVG(trainerLook(p))}</span>
          <span class="trainer-text"><strong>${esc(p.name)}${p.stats.stars ? ` <span class="stars" title="Good Work Stamps">★${p.stats.stars}</span>` : ''}</strong><small>${trainerTitle(p)}</small></span>
        </button>${params.guide ? '' : saveChip(p)}</div>
        <button class="icon-btn menu-btn" data-menu aria-label="Menu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7 H19 M5 12 H19 M5 17 H19" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg></button>
      </header>
      ${previewBanner()}
      ${pinNote?.html || ''}

      <div class="home-main">
        <div class="home-side">
          <div class="hm-next" data-slot="next">${nextCard(p, nu)}</div>
          ${wn.items.length ? unlockCardHTML(p, wn.items, { close: true, cls: 'home-wd' }) : ''}
          <div class="actions" data-slot="actions">${actionsHTML(p)}</div>
        </div>

        <div class="home-regions">
          <section class="wm" aria-label="World map">${tabsHTML(p, { world: true })}<div class="wm-box"></div></section>
          <div class="buddy">
            <button class="buddy-art" data-buddyteam aria-label="Your Buddy, ${esc(partner.species.name)}, level ${partner.level}. Tap to switch.">${mineArt(p, partner.species)}</button>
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
          <div class="hm-quests" data-slot="quests">${questsCard(p) /* [systems] daily quests */}</div>
        </div>
        <p class="ver-foot">© 2026 Kaimon Games · ${NAMES.now} v${VERSION}</p>
      </div>
    </section>`;
  pinNote?.wire(root);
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
  on(root, 'click', '[data-play]', () => { // Quick practice: a mixed round
    unlock(); sfx.tap();
    if (timesUp()) return;
    go('play', { table: null });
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
      case 'boss': keepPlace(); return go('battle', { kind: el.dataset.second != null ? 'dboss' : 'boss' }); // Papa's Gym, or his second one in Dividia
      case 'quiz': keepPlace(); return go('battle', { kind: 'quiz' });
      case 'tricky': return go('play', { table: null, focus: 'tricky' });
      case 'weak': return go('play', { table: t });
      case 'master': return go('play', { table: null });
      default: return go('play', { table: t });
    }
  });

  // ---------- the world map ----------
  // The map picks its layout from its own width, not the screen's: on a tablet lying on
  // its side Home has two columns, and the map's column is as narrow as a phone.
  const box = root.querySelector('.wm-box'), layoutFor = () => (box.clientWidth >= 600 ? LAYOUTS.wide : LAYOUTS.phone);
  let map = null, L = null;
  const isle = isleOpen(p);
  // The buttons over the map say where the camera is: on a land, or on the whole world.
  const markTabs = (mode, id) => {
    root.querySelectorAll('.wm-tabs [data-land]').forEach((b) => { b.setAttribute('aria-pressed', mode === 'land' && b.dataset.land === id); b.setAttribute('aria-label', tabLabel(b.dataset.says, b.dataset.land === id)); });
    root.querySelector('.wm-tabs [data-world]')?.setAttribute('aria-pressed', mode === 'world');
  };
  // Quests that stand on a place on the map (see questMarkers above).
  const markers = questMarkers(p, go), mapOpts = () => ({ face: avatarSVG(trainerLook(p)), glow: !!params.glow, markers });
  // How today's fare to each land was used, for the ferry's button (the stamped ticket).
  const fares = () => fareState(FARE_LOG.get(p), today());
  const drawMap = () => {
    map?.destroy();
    L = layoutFor();
    // The first time this device shows the painted map, it opens on the whole world for a moment.
    // It does the same the first time the fog has lifted off the Isle of X, to show it lifting.
    const intro = !params.guide && !map && firstLook(), lift = isle && !params.guide && !map && !ISLE_SEEN.get(p);
    box.innerHTML = mapHTML(p, L, { ...mapOpts(), isle, lift, fare: fares(), sea: { up: params.guide || limitReached(p) ? null : awake(p), tide: tideLow(p), fry: fryUp(p) } });
    map = bindMap(box, L, { land: currentLand(p), onMode: markTabs, intro, lift, fare: fares(), onIntro: () => { lookDone(); if (lift) ISLE_SEEN.set(p, 1); } });
  };
  // Going to a land. The S.S. Equals is the only way there (takeFerry below): a swipe, the
  // other land's button and a tap on it in the world view never move the trainer by
  // themselves. The map sails there, and the cards around it change to match.
  const put = (slot, html) => { const el = root.querySelector(`[data-slot="${slot}"]`); if (el) el.innerHTML = html; };
  const cards = () => { put('next', nextCard(p, nextUp(p))); put('actions', actionsHTML(p)); put('quests', questsCard(p)); };
  const landTo = (id, { quiet = false } = {}) => {
    if (id === currentLand(p)) return;
    setLand(p, id);
    cards();
    if (!quiet) say(landById(id).name);
  };
  const sailTo = (id) => {
    if (map.rowing()) return; // someone is rowing over: the map waits for the boat
    map.sail(id);
    landTo(id);
  };
  // A land's button over the map, or a tap on a land in the world view. The trainer's own
  // land: the camera goes there (looking is free). The other land: the same as a tap on
  // the ferry, after the camera is back on the trainer's land so the trip can be seen.
  let crossTimer = 0;
  const lookOrCross = (id, free = false) => {
    if (map.rowing()) return;
    const here = currentLand(p), far = map.mode() === 'world';
    if (id === here) return map.slideTo(here);
    clearTimeout(crossTimer);
    if (!far) return takeFerry(free);
    map.slideTo(here);
    crossTimer = setTimeout(() => { if (root.isConnected && currentLand(p) === here) takeFerry(free); }, reducedMotion() ? 0 : 560); // the glide back takes half a second
  };
  drawMap();
  // Just walked over the bridge (play.js): the pin drops onto the new land. The results said where
  // the trainer arrived; here a screen reader hears it once more, with no caption over the pin.
  if (params.walked && !params.guide) setTimeout(() => { if (root.isConnected) { map.arrive(); say(bridgeWords(currentLand(p)).arrived); } }, 500);
  // Turning the device or resizing the window can change the layout.
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(() => { if (!root.isConnected) ro.disconnect(); else if (layoutFor() !== L) drawMap(); });
    ro.observe(box);
  }
  // data-free: the pick of a first land after the first game (firstGame.js) is a trip with no fare. It is read once.
  on(root, 'click', '[data-land]', (e, el) => { unlock(); if (el.dataset.land === currentLand(p)) sfx.tap(); const free = el.dataset.free === '1'; delete el.dataset.free; lookOrCross(el.dataset.land, free); });
  on(root, 'click', '[data-zoom]', (e, el) => { unlock(); if (el.dataset.zoom === currentLand(p)) sfx.tap(); lookOrCross(el.dataset.zoom); });
  // The world button zooms out. Pressed again, it goes back to the trainer's land.
  on(root, 'click', '[data-world]', () => { unlock(); if (map.rowing()) return; sfx.tap(); if (map.mode() === 'world') map.slideTo(currentLand(p)); else { map.world(); say('The whole world'); } });
  const leave = (name, prm) => { if (timesUp()) return; keepPlace(); go(name, prm); };
  on(root, 'click', '[data-spot]', (e, el) => {
    unlock(); sfx.tap();
    openSpot(p, el.dataset.spot, {
      practice: (table) => { sfx.tap(); if (!timesUp()) go('play', { table }); },
      gym: (table) => { sfx.tap(); leave('battle', { kind: 'champ', table }); },
      boss: () => { sfx.tap(); leave('battle', { kind: 'boss' }); },
      boss2: () => { sfx.tap(); leave('battle', { kind: 'dboss' }); },
      tower: () => { sfx.tap(); keepPlace(); go('tower'); }, // Hundred Tower hook
    }, { quests: markers });
  });
  // A quest bubble on the map does what its quest says.
  on(root, 'click', '[data-quest]', (e, el) => { unlock(); sfx.tap(); markers.find((k) => regionByKey(k.region)?.key === el.dataset.quest)?.onTap?.(); });
  // The S.S. Equals is how a trainer travels. On the first crossing each way each day the
  // captain asks for the fare: one answer (map.js fareFor). It is saved the way every card's
  // answer is, by answer() in actions.js, so it counts toward levels, XP, quests and the day
  // like any other. A right answer earns fair winds: a little more XP on that same answer
  // (opts.xp, as a Fair Share pack does), so nothing new is saved or sent. Travel is never
  // held up: a wrong answer sails too, and there is no card once today's play time is used
  // up or before a trainer's guided first game. The card can be skipped, and then there is
  // no ticket: the trainer rows over (map.js row). Nothing is lost and nothing is saved; it
  // is just slow. The land, its cards and its music change when the rowboat lands, and no
  // 'kaimon:ferry' is sent, so no ship's bell rings for a rowboat.
  // Once today's fare for a crossing is used (paid or rowed) the captain asks nothing more
  // that day: the ferry's button shows the stamped ticket, and the ship says why as it sails.
  let sailedAt = -1e9;
  on(root, 'click', '[data-ferry]', () => { unlock(); takeFerry(); });
  function takeFerry(free = false) {
    if (map.rowing() || map.sailing() || performance.now() - sailedAt < 400) return; // a tap while the ship is out skips the trip (map.js); it does not sail back
    const to = ferryWords(currentLand(p)).to;
    // paid: this crossing's fare was answered. Mossyshark follows the ferry (never a rowboat): a far-off island now and then, and after ten paid fares it comes up.
    const sailNow = (paid = false) => { sailedAt = performance.now(); window.dispatchEvent(new Event('kaimon:ferry')); sailTo(to); mossyCrossing(p, root.querySelector('.wm-stage'), { paid, ms: SAIL_MS, up: () => { keepPlace(); go('mossy'); } }); }; // app.js hears the event: the ship's bell and the slow change of music
    const used = (how = 'paid') => { FARE_LOG.set(p, fareUsed(FARE_LOG.get(p), to, today(), how)); map.setFare(fares()); };
    const how = fareHow(FARE_LOG.get(p), to, today());
    if (free || limitReached(p) || wantsFirstGame(p) || how) { sailNow(); if (how) map.say(CROSS[how]); return; }
    sfx.tap();
    const card = openFare(fareFor(p, to), {
      // An answered fare, right or wrong, is a paid fare (payFare; a skipped one never is).
      // The answer may change what Next up says in either land, so the map's rings and pin
      // and Home's cards are drawn again from what was just saved.
      record: (factId, ok, ms, xp) => { used(); payFare(p, to); recordAnswer(p, factId, ok, ms, 'pad', null, { xp }); save(); syncNow(); map.refresh(landsHTML(p, L, mapOpts())); cards(); },
      // The fare is only asked once a day each way, rowed or sailed. A row counts when the
      // boat lands: leave Home part way over and the captain asks again. The map says where it landed.
      sail: (paid) => { if (tripFor({ card: true, paid }) === 'row') map.row(to, () => { used('row'); landTo(to, { quiet: true }); }); else { used(); sailNow(true); } },
    });
    teaseFare(p, card?.el); // "Something big is following the ship...", once the far-off island has been seen
  }
  // The far island. In the fog: one line, and nowhere to go yet. Once it is the Isle of X,
  // Bridgeon swims there from the bridge (a short ride), and the island's own screen opens.
  // If this build has no such screen yet, Home comes back and says so.
  on(root, 'click', '[data-mystery]', () => { unlock(); sfx.tap(); toast(MYSTERY.line, 3200); });
  const toIsle = () => {
    keepPlace();
    try { go('isle'); } catch (e) { console.warn('The island screen did not open.', e); go('home'); toast(ISLE.soon, 3200); }
  };
  // The little islands: the one that is awake opens (islet.js), the others say something.
  // The rest of the sea just plays.
  let taps = 0;
  on(root, 'click', '[data-seaspot]', (e, el) => {
    unlock();
    if (map.rowing()) return;
    const id = el.dataset.seaspot;
    if (el.classList.contains('up') && awake(p) === id) { sfx.ferry(); keepPlace(); go('islet'); return; }
    sfx.tap();
    map.say(id === 'bar' && friesFound(p) >= FRIES ? `Something big is under there! Low tide is ${fryWhen(p)}.` : lineFor(ISLETS[id].asleep, taps++), id === 'bar' ? 3600 : 3000);
  });
  on(root, 'click', '[data-playful]', (e, el) => {
    unlock();
    if (map.rowing()) return;
    const it = PLAYFUL[el.dataset.playful];
    (it.act === 'ring' ? sfx.ferry : sfx.wobble)();
    el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
    map.say(lineFor(it.says, taps++), 3000);
  });
  const rideToIsle = () => { if (!isle) return; sfx.throw?.(); map.ride(toIsle); };
  on(root, 'click', '[data-isle]', () => { unlock(); if (!map.rowing()) rideToIsle(); });
  on(root, 'click', '[data-isle-hint]', () => { unlock(); if (map.rowing()) return; sfx.tap(); map.world(); say(ISLE.name); });
  // The Missing Number Bridge is the long way across, on foot: one round of missing-number
  // cards, and when the round is finished the trainer is in the other land (play.js does
  // that, from cross; leaving the round early goes nowhere). No fare is asked or used, and
  // it never counts for Mossyshark. The first tap on a device opens its sheet (what it is,
  // and where a round walks to). After that one tap plays, and the small i button brings
  // the sheet back. A trainer's very first game is always the guided one, and crosses nothing;
  // once today's play time is used up there is no round, so no crossing by bridge either.
  const bridgeTo = () => (wantsFirstGame(p) || limitReached(p) ? null : ferryWords(currentLand(p)).to);
  const playBridge = () => {
    sfx.tap();
    if (timesUp()) return;
    if (wantsFirstGame(p)) go('play', { table: bridgeTable(p) });
    else go('play', { ask: MISS, cross: bridgeTo() }); // a mix of the trainer's multiply facts with a number hidden
  };
  const bridgeSheet = () => openBridge(playBridge, { to: bridgeTo(), ...(isle ? { ride: rideToIsle } : {}) });
  on(root, 'click', '[data-bridge]', () => {
    unlock();
    if (bridgeKnown()) return playBridge();
    sfx.tap(); bridgeMet(); bridgeSheet();
  });
  on(root, 'click', '[data-bridge-info]', () => { unlock(); sfx.tap(); bridgeMet(); bridgeSheet(); });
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
  on(root, 'click', '[data-quiz]', () => { unlock(); sfx.tap(); if (timesUp()) return; keepPlace(); go('battle', { kind: 'quiz' }); });
  on(root, 'click', '[data-trainer]', () => { sfx.tap(); trainerChipSheet(go); }); // trainer page or Switch trainer
  on(root, 'click', '[data-savechip]', () => { unlock(); sfx.tap(); toSavePanel(go); }); // not saved yet: the parent PIN, then the Save panel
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

// Drawn by a kid: said with the first catch, as in a battle.
const kidSaid = (s) => (kidLine(s) ? `<p class="kid-said">${kidMark()}<span>${esc(kidLine(s))}</span></p>` : '');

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
      ${kidSaid(m)}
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
    <p class="menu-ver">${NAMES.now} v${VERSION}${offlineBadgeHTML('menu-badge')}</p>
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
    const kairo = x.from.id === MYTHIC_ID, fry = x.from.id === 'fry', rock = x.to.species.id === 'rockodile';
    evolveMoment({ p,
      from: x.from, to: x.to.species,
      kicker: kairo ? 'A whole year with Kairo... and it&#8217;s glowing!' : fry ? 'Teacher K said, &#8220;Well done!&#8221; Fry took it seriously...' : `What? ${esc(x.from.name)} is evolving!`,
      title: `${esc(x.from.name)} evolved into ${esc(x.to.species.name)}!`,
      text: kairo ? `Kaidex #${x.to.species.num}. Kairo grew up right alongside you. Lv ${x.to.level}!` : fry ? `Extra dark, extra salty, extra crunchy. Lv ${x.to.level}!` : rock ? `One by one, its leaves turned to stone. Lv ${x.to.level}!` : `All those right answers paid off. Lv ${x.to.level}!`,
      extra: kidSaid(x.to.species), // Kairos
      btn: kairo ? 'Amazing!' : 'Awesome!',
      onClose: () => setTimeout(() => show(i + 1), 250),
    });
  };
  setTimeout(() => show(0), 400);
}
