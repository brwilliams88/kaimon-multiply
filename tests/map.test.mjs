// Unit tests for the world map's layout and words (js/ui/map.js).
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
globalThis.addEventListener ||= () => {};
globalThis.document ||= { addEventListener() {}, visibilityState: 'visible' };

globalThis.innerWidth ??= 390; globalThis.innerHeight ??= 844;
globalThis.window ??= globalThis;
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
globalThis.document.removeEventListener ??= () => {};
globalThis.document.querySelector ??= () => null;
globalThis.document.body ??= { dataset: {} };
globalThis.document.documentElement ??= { classList: { add() {}, remove() {}, contains: () => false } };

const M = await import('../js/ui/map.js');
const { isleOpen } = await import('../js/core/isle.js');
const { answer } = await import('../js/core/actions.js');
const { papa2Won, PAPA2_KEY } = await import('../js/core/battle.js');
const { newProfile } = await import('../js/core/store.js');
const { factsForRegion } = await import('../js/core/facts.js');
const { regionSpecies } = await import('../js/core/game.js');
const { nextUp } = await import('../js/core/nextup.js');
const { typedSigns } = await import('../js/ui/equation.js');
const { regionByKey } = await import('../js/core/lands.js');
const regionSpeciesOf = (key) => regionSpecies(regionByKey(key).table);

const rec = (d, f = d) => ({ a: d * 2, c: d * 2, ms: d * 4000, days: Array.from({ length: d }, (_, i) => `2026-10-${10 + i}`), fastDays: Array.from({ length: f }, (_, i) => `2026-10-${10 + i}`), lastMiss: 0 });
const fresh = () => newProfile('Mika', 0, 'p1');
const learn = (p, key, days, n = 10) => factsForRegion(key).slice(0, n).forEach((id) => { p.facts[id] = rec(days); });
const badges = (p, land) => { for (let i = 1; i <= 10; i++) p.battles.champs[land === 'div' ? 'd' + i : i] = 1; };

const ten = (c) => Array.from({ length: 10 }, (_, i) => c + (i + 1));

test('every region, Papa\'s Gym twice and the tower are on the map, in order', () => {
  for (const L of Object.values(M.LAYOUTS)) {
    assert.deepEqual(M.spotsOf(L, 'mul').map((s) => s.key), [...ten('m'), 'papa', 'tower']);
    assert.deepEqual(M.spotsOf(L, 'div').map((s) => s.key), [...ten('d'), 'papa2']);
  }
});

test('spots fit the window, are big enough to tap and never overlap', () => {
  const narrowest = { phone: 320, wide: 600 }; // Home gives a map narrower than 600 the phone layout
  for (const L of Object.values(M.LAYOUTS)) {
    const px = narrowest[L.id] / L.view; // one unit on the narrowest screen that gets this layout
    for (const land of ['mul', 'div']) {
      const m = M.markOf(L, land);
      assert.ok(m.w * px >= 44 && m.h * px >= 44, `${L.id} ${land}`);
      const pan = M.panFor(L, land), boxes = M.spotsOf(L, land).map((s) => ({ key: s.key, ...M.hitBox(L, s) }));
      for (const b of boxes) {
        assert.ok(b.x0 - pan >= 0 && b.x1 - pan <= L.view, b.key);
        assert.ok(b.y0 >= L.bar && b.y1 <= L.H, b.key); // clear of the land buttons, inside the window
        for (const o of boxes) if (o !== b) assert.ok(o.x0 >= b.x1 || o.x1 <= b.x0 || o.y0 >= b.y1 || o.y1 <= b.y0, `${L.id} ${b.key} ${o.key}`);
      }
      const { mid, len } = M.bridgeLine(L); // the middle of the bridge shows from both lands
      assert.ok(mid[0] - pan > 22 && mid[0] - pan < L.view - 22 && len > 44, L.id);
    }
    // The painted plates never run into each other, and a land fills its window.
    assert.ok(L.gap > 0 && L.land <= L.view && Math.abs(L.land / L.landH - (L.id === 'phone' ? 2 / 3 : 3 / 2)) < 0.01);
    // Names are big enough to read: 13 px on a 390 phone where the land has room, never under 12.
    assert.ok(L.mark.div.fs >= 13 && L.mark.mul.fs >= 12.5);
  }
});

test('the trainer\'s pin sits by its own marker and never on another region\'s', () => {
  // Every region and place, in both lands and both layouts, with and without a Gym flag.
  for (const L of Object.values(M.LAYOUTS)) {
    for (const land of ['mul', 'div']) {
      const spots = M.spotsOf(L, land);
      for (const s of spots) {
        for (const lift of [0, L.r * 1.5]) {
          // It is big (half as big again as it was), and only a size smaller where places are packed tight.
          const pin = M.pinFor(L, land, s.key, lift), half = pin.size / 2, area = pin.size * pin.size;
          assert.ok(pin.size >= L.r * 2.3 - 0.1 && pin.size <= L.r * M.PIN + 0.1, `${L.id} ${s.key} ${pin.size}`);
          // At most a sliver of another place's sign is under it, never a real part (a coin is far more).
          assert.ok(pin.clash <= area * 0.02, `${L.id} ${s.key} ${pin.clash}`);
          for (const o of spots) {
            if (o.key === s.key) continue;
            const b = M.labelBox(L, o), over = Math.max(0, Math.min(pin.x + half, b.x1) - Math.max(pin.x - half, b.x0)) * Math.max(0, Math.min(pin.y + half, b.y1) - Math.max(pin.y - half, b.y0));
            assert.ok(over <= area * 0.02, `${L.id}: the pin for ${s.key} is on ${o.key}`);
          }
          // It touches its own marker: straight above it, or against one side.
          const me = M.labelBox(L, s);
          assert.ok(pin.side === 'C' ? Math.abs(pin.x - s.x) < L.r && pin.y < me.y0 && pin.y > me.y0 - pin.size * 2 : pin.y > me.y0 - half && pin.y < me.y1, `${L.id} ${s.key} ${pin.side}`);
        }
      }
    }
  }
  // The same place for the same save, and the map draws it there.
  const p = fresh(); p.land = 'div'; learn(p, 'd7', 2);
  const L = M.LAYOUTS.phone, here = M.hereOf(nextUp(p));
  assert.ok(here && here.startsWith('d'));
  const flag = M.regionState(p, here).gym === 'ready', at = M.pinFor(L, 'div', here, flag ? L.r * 1.5 : 0);
  assert.ok(M.mapHTML(p, L).includes(`class="wm-pin to-${at.side}" style="--x:${at.x};--y:${at.y};`));
});

test('Dividia\'s coins hold the drawn sign beside the number, never a typed one', () => {
  const p = fresh(); p.land = 'div';
  for (const L of Object.values(M.LAYOUTS)) {
    const html = M.mapHTML(p, L), coins = html.match(/<span class="wm-pic wm-two">[\s\S]*?<\/b>/g) || [];
    assert.equal(coins.length, 10);
    coins.forEach((c, i) => {
      assert.match(c, /<i class="wm-sg"><svg class="op-div"/); // the sign from equation.js, on its own white half
      assert.match(c, new RegExp(`<b class="wm-n${i === 9 ? ' long' : ''}">${i + 1}</b>$`));
      assert.doesNotMatch(c, /÷|-\d/);
    });
    assert.equal((html.match(/class="wm-logo"/g) || []).length, 2); // the P on each Papa's Gym
  }
});

test('the camera: a land close up, or the whole world', () => {
  for (const L of Object.values(M.LAYOUTS)) {
    assert.deepEqual(M.camera(L, 'land', 'mul'), { x: 0, y: 0, z: 1 });
    assert.deepEqual(M.camera(L, 'land', 'div'), { x: M.worldW(L) - L.view, y: 0, z: 1 });
    // A ferry trip goes in close on the ship at each stop, inside the painted world.
    for (const land of ['mul', 'div']) {
      const c = M.camera(L, 'sail', land), [fx, fy] = L.ferry[land];
      assert.ok(c.z >= 1.8 && c.z <= 2 && c.x >= 0 && c.y >= 0 && c.y + L.H / c.z <= L.H + 30.5);
      assert.ok(Math.abs(fx - (c.x + L.view / c.z / 2)) < 1 && fy > c.y + L.H / c.z * 0.5 && fy < c.y + L.H / c.z - 40, `${L.id} ${land}`); // the ship is in the middle, in the lower half
    }
    const w = M.camera(L, 'world', 'div');
    assert.deepEqual(w, M.camera(L, 'world', 'mul')); // one world view, whichever land it came from
    assert.ok(w.z < 0.7 && Math.abs(w.z * M.worldW(L) - L.view) < 0.5); // the whole strip, edge to edge
    // Both plates are inside the window, under the land buttons.
    for (const land of ['mul', 'div']) {
      const top = (L.top[land] - w.y) * w.z, bottom = (L.top[land] + L.landH - w.y) * w.z;
      assert.ok(top >= L.bar - 30 && bottom <= L.H, `${L.id} ${land} ${top} ${bottom}`);
    }
    const css = M.cameraCSS(L, w);
    for (const k of ['world', 'sea', 'sky']) assert.match(css[k], /^translate3d\(calc\(-?[\d.]+ \* var\(--u\)\),calc\(-?[\d.]+ \* var\(--u\)\),0\) scale\([\d.]+\)$/);
    assert.equal(M.landAt(L, 0.2), 'mul');
    assert.equal(M.landAt(L, 0.8), 'div');
  }
});

test('a tap on a landmark finds its spot, and a tap on open sea finds none', () => {
  for (const L of Object.values(M.LAYOUTS)) {
    for (const land of ['mul', 'div']) {
      for (const s of M.spotsOf(L, land)) {
        assert.equal(M.nearestSpot(L, land, s.x, s.y), s.key); // on its coin
        assert.equal(M.nearestSpot(L, land, s.x, s.y - L.r * 2.4), s.key); // on its picture
      }
    }
    const { mid } = M.bridgeLine(L);
    assert.equal(M.nearestSpot(L, 'mul', mid[0], mid[1] - 90), null);
  }
});

test('Kaimon that peek out are ones this trainer caught, and never where the pin is', () => {
  const p = fresh();
  assert.deepEqual(M.peekers(p, 'mul', null), []);
  for (const s of ['m1', 'm2', 'm3', 'm4']) regionSpeciesOf(s).slice(0, 1).forEach((x) => { p.dex[x.id] = { seen: 1, caught: 1, shiny: 0 }; });
  assert.equal(M.peekers(p, 'mul', null).length, 2); // two unless the layout asks for more
  const got = M.peekers(p, 'mul', 'm3', 4);
  assert.deepEqual(got.map((k) => k.key).sort(), ['m1', 'm2', 'm4']); // m3 has the trainer's pin
  assert.ok(got.every((k) => p.dex[k.species.id].caught));
});

test('the castle clock shows the real time, turned by CSS alone', () => {
  const at = (h, m, s = 0) => new Date(2026, 11, 24, h, m, s).getTime();
  assert.deepEqual(M.clockHands(at(0, 0)), { min: -0, hour: -0, minDeg: 0, hourDeg: 0 });
  assert.deepEqual(M.clockHands(at(15, 30)), { min: -1800, hour: -12600, minDeg: 180, hourDeg: 105 }); // half past three
  assert.deepEqual(M.clockHands(at(9, 15, 30)), { min: -930, hour: -33330, minDeg: 93, hourDeg: 277.8 });
  const html = M.mapHTML(fresh(), M.LAYOUTS.wide, { now: at(15, 30) });
  assert.match(html, /wm-hand hr" style="--d:-12600s;--a:105deg"/);
  assert.match(html, /wm-hand min" style="--d:-1800s;--a:180deg"/);
});

test('the pin follows Next up', () => {
  assert.equal(M.hereOf({ kind: 'region', table: 7 }), 'm7');
  assert.equal(M.hereOf({ kind: 'gym', table: 'd4' }), 'd4');
  assert.equal(M.hereOf({ kind: 'boss' }), 'papa');
  assert.equal(M.hereOf({ kind: 'tricky', facts: ['42/6'] }), 'd6');
  for (const kind of ['quiz', 'rest', 'master']) assert.equal(M.hereOf({ kind }), null);
});

test('a new trainer: gyms locked, with one short line on how to open them', () => {
  const p = fresh(), s = M.regionSheet(p, 'm7');
  assert.equal(s.gym, 'locked');
  assert.equal(s.gymBtn, null);
  assert.equal(s.practice, 'Practice the 7s');
  assert.equal(s.progress, '0 of 10 facts at Bronze');
  assert.equal(s.gymLine, 'To open it, get every 7s fact right on 2 different days.');
  assert.equal(M.regionSheet(p, 'd7').practice, 'Practice the ÷7s');
  assert.equal(M.regionSheet(p, 'd7').what, 'Dividing by 7');
  assert.ok(!M.placeState(p, 'papa').open && !M.placeState(p, 'tower').open);
});

test('Bronze opens the gym, a win shows the badge', () => {
  const p = fresh();
  learn(p, 'd2', 2);
  let s = M.regionSheet(p, 'd2');
  assert.deepEqual([s.gym, s.tier, s.gymBtn], ['ready', 'bronze', 'Battle!']);
  p.battles.champs.d2 = 1;
  s = M.regionSheet(p, 'd2');
  assert.deepEqual([s.gym, s.gymBtn, s.gymLine], ['won', 'Battle again', 'You won the Halfmoon Badge!']);
  assert.equal(M.regionState(p, 'm2').gym, 'locked'); // the other land's 2s are their own
  assert.match(M.spotLabel(p, 'd2', true), /Bronze medal\. Badge won\. Next up is here\./);
});

test('a surprise that needs Bronze locks a won gym again', () => {
  const p = fresh();
  p.battles.champs[3] = 1;
  assert.equal(M.regionState(p, 'm3').gym, 'won');
  p.rules = { gymNeeds: 'bronze' };
  assert.equal(M.regionSheet(p, 'm3').gymBtn, null);
});

test('a table a grown-up turned off has no buttons', () => {
  const p = fresh();
  p.settings.tables = [1, 2];
  const s = M.regionSheet(p, 'm9');
  assert.deepEqual([s.practice, s.gymBtn], [null, null]);
  assert.match(s.gymLine, /turned off/);
  assert.deepEqual(M.landCount(p, 'mul'), { won: 0, total: 2 });
});

test('each Papa\'s Gym opens on its own land\'s badges', () => {
  const p = fresh();
  assert.equal(M.placeState(p, 'papa2').btn, null);
  assert.match(M.placeState(p, 'papa2').line, /win every badge in Dividia/);
  badges(p, 'div');
  assert.equal(M.placeState(p, 'papa').open, false);
  assert.equal(M.placeState(p, 'papa2').btn, 'Battle Boss Papa');
  badges(p, 'mul');
  assert.equal(M.placeState(p, 'papa').btn, 'Battle Boss Papa');
});

test('the gym sheets say how close Papazilla and Halfzilla are to joining', () => {
  const p = fresh();
  assert.equal(M.placeState(p, 'papa').join, '');
  assert.equal(M.placeState(p, 'papa2').join, '');
  assert.equal(M.placeState(p, 'tower').join, undefined);
  badges(p, 'mul'); p.battles.boss = 1;
  assert.match(M.placeState(p, 'papa').join, /Beat Boss Papa 2 more times and Papazilla/);
  assert.equal(M.placeState(p, 'papa2').join, '');
});

test('the bridge always plays a multiply table the trainer knows, in either land', () => {
  const p = fresh();
  assert.equal(M.bridgeTable(p), 1);
  learn(p, 'm5', 1, 6);
  assert.equal(M.bridgeTable(p), 5);
  learn(p, 'm2', 3); learn(p, 'm10', 3);
  p.land = 'div';
  const day = '2026-12-23', now = Date.parse(day + 'T12:00:00'), seen = new Set();
  for (let n = 0; n < 4; n++) { p.play[day] = { n }; seen.add(M.bridgeTable(p, now)); }
  assert.deepEqual([...seen].sort((a, b) => a - b), [2, 10]);
  p.settings.tables = [3];
  assert.equal(M.bridgeTable(p), 3);
});

test('pictures: every piece comes through mapPic, and a missing one is null', () => {
  assert.equal(M.mapPic('spot', 'm7'), 'assets/scenes/thumb/7.webp');
  for (const k of ['papa', 'papa2', 'tower']) assert.match(M.mapPic('spot', k), /^assets\/scenes\/.*\.webp$/);
  assert.equal(M.mapPic('land', 'no-such-piece'), null);
  for (const k of ['mul-phone', 'mul-wide', 'div-phone', 'div-wide', 'sea', 'bridge', 'ferry', 'bridgeon']) assert.equal(M.mapPic('land', k), `assets/map/${k}.webp`);
});

test('the map draws every spot as a labelled button, with no broken numbers or long dashes', () => {
  const p = fresh();
  learn(p, 'm1', 2); p.land = 'div';
  for (const L of Object.values(M.LAYOUTS)) {
    const html = M.mapHTML(p, L) + M.tabsHTML(p, { world: true });
    assert.equal((html.match(/data-spot="/g) || []).length, 23);
    assert.equal((html.match(/<button/g) || []).length, (html.match(/<button[^>]*aria-label="[^"]+"/g) || []).length);
    assert.doesNotMatch(html, /NaN|undefined|null|\u2014/);
    assert.match(html, /data-land-spots="mul"[^>]* inert/);
    // Both lands and the whole world can be reached from the buttons over the map.
    assert.match(html, /data-land="mul"[\s\S]*data-world[\s\S]*data-land="div"/);
    assert.equal((html.match(/data-zoom="/g) || []).length, 2);
    // Painted pieces are pictures for the eye only: no words for a screen reader.
    assert.doesNotMatch(html, /<img(?![^>]*alt="")[^>]*class="(wm-|wa )/);
  }
  assert.doesNotMatch(M.tabsHTML(p), /data-world/); // the welcome deck's picture of the map has no zoom button
});

test('the ferry is the quick way across, and the bridge is the long way', () => {
  assert.deepEqual(M.ferryWords('mul'), { to: 'div', name: 'S.S. Equals', go: 'Sail to Dividia', label: 'S.S. Equals, the ferry. Sail to Dividia.' });
  assert.equal(M.ferryWords('div').to, 'mul');
  assert.equal(M.ferryWords('div').go, 'Sail to Multara');
  assert.equal(M.BRIDGE.label, 'Missing Number Bridge. Find the hidden numbers to walk across.');
  assert.match(M.BRIDGE.ferry, /S\.S\. Equals/);
  const p = fresh();
  for (const L of Object.values(M.LAYOUTS)) {
    const html = M.mapHTML(p, L);
    assert.match(html, /data-ferry[^>]*aria-label="S\.S\. Equals, the ferry\. Sail to Dividia\."/);
    assert.match(html, /data-bridge[^>]*aria-label="Missing Number Bridge\. Find the hidden numbers to walk across\."/);
    assert.match(html, /data-bridge-info[^>]*aria-label="About the Missing Number Bridge"/);
    // Multara's dock is where its ferry stop is.
    const dockEnd = L.dock[0] + L.dock[2], dockFoot = L.dock[1] + L.dock[2] * 203 / 320; // the picture is 320 by 203
    assert.ok(L.dock[0] < L.ferry.mul[0] && dockEnd > L.ferry.mul[0] - L.ferry.w && Math.abs(dockFoot - L.ferry.mul[1]) < 12, L.id);
    // Its land end stands on the shore, not out in the water. The sand ends here at the
    // pier's height (measured on each painting), and the pier starts a little inland of it.
    const SAND = { phone: 247, wide: 520 };
    assert.ok(L.dock[0] <= SAND[L.id] - 5 && L.dock[0] > SAND[L.id] - 20, `${L.id}: the dock floats`);
    assert.match(M.mapHTML({ ...p, land: 'div' }, L), /data-ferry[^>]*Sail to Multara/);
    // The ferry ties up in the sea between the plates, and its button is big enough to tap.
    const f = L.ferry, narrow = (L.id === 'phone' ? 320 : 600) / L.view;
    for (const land of ['mul', 'div']) assert.ok(f[land][0] > L.land - 30 && f[land][0] < L.land + L.gap + 30, `${L.id} ${land}`);
    assert.ok(f.hit * narrow >= 44 && f.div[0] > f.mul[0]);
  }
});

test('the fare is a fact the trainer knows, asked as its twin in the other land', () => {
  const p = fresh();
  // Nothing practiced yet: an easy one from the 2s.
  for (const r of [0, 0.5, 0.999]) {
    const c = M.fareFor(p, 'div', () => r);
    assert.equal(c.known, false);
    assert.match(c.show, /^2x[2-5]$/);
    assert.equal(c.ask, `${2 * +c.show.slice(2)}/2`);
  }
  assert.deepEqual(M.fareFor(p, 'mul', () => 0), { to: 'mul', show: '4/2', ask: '2x2', known: false });
  p.settings.tables = [1, 7]; // the 2s are off: the 1s, then whatever is on
  assert.match(M.fareFor(p, 'div', () => 0).show, /^1x/);
  p.settings.tables = [7];
  assert.match(M.fareFor(p, 'div', () => 0).show, /^7x/);
  p.settings.tables = [];
  // Practiced: only facts answered right at least once, and the twin shares its table.
  p.facts['6x7'] = { ...rec(1), c: 2 }; p.facts['3x9'] = { ...rec(1), c: 0 };
  for (const r of [0, 0.4, 0.999]) assert.deepEqual(M.fareFor(p, 'div', () => r), { to: 'div', show: '6x7', ask: '42/6', known: true });
  assert.deepEqual(M.fareFor(p, 'mul', () => 0), { to: 'mul', show: '42/6', ask: '6x7', known: true });
  p.facts['56/8'] = rec(1); // a division fact they know can be the one shown on the way back
  assert.deepEqual(M.fareFor(p, 'mul', () => 0.999), { to: 'mul', show: '56/8', ask: '8x7', known: true });
  assert.equal(M.fareFor(p, 'div', () => 0.999).show, '6x7'); // but going to Dividia shows a times fact they know
  p.settings.divTables = ['d8']; // a table a grown-up turned off in either land is never asked
  assert.equal(M.fareFor(p, 'div', () => 0).known, false);
  assert.match(M.fareFor(p, 'div', () => 0).ask, /\/8$/);
});

test('the fare card: a ticket, the drawn sign, a pad and a quiet way to skip', () => {
  const card = { to: 'div', show: '6x7', ask: '42/6', known: true }, w = M.fareWords(card), html = M.fareHTML(card);
  assert.equal(w.ticket, 'Ticket to Dividia');
  assert.equal(w.fare, 'The fare is one answer.');
  assert.equal(w.say, '6 times 7 is 42, so what is 42 divided by 6?');
  assert.equal(w.right, 'Fair winds! +20 XP.');
  assert.equal(w.wrong, 'Good try! 42 ÷ 6 = 7. Hop on anyway.');
  assert.equal(M.fareWords({ to: 'mul', show: '42/6', ask: '6x7' }).ticket, 'Ticket to Multara');
  assert.deepEqual(typedSigns(html), []); // every ÷ on the card is the drawn one
  assert.match(html, /class="wf-know"[^>]*>.*<span class="ans">42<\/span>/); // the fact they know, whole
  assert.match(html, /class="wf-eq"[^>]*>.*op-div.*answer-val empty/); // its twin, with the answer to fill
  assert.equal((html.match(/data-k="/g) || []).length, 12);
  // The ticket says what paying earns.
  assert.match(html, /class="wf-ticket".*Ticket to Dividia.*Fair winds.*\+20 XP/);
  for (const pic of ['ticket', 'ticket-stamped', 'sail']) assert.ok(html.includes(`assets/ui/icons/${pic}.webp`), pic); // painted, with no letters or signs on them
  // Skipping is a small link, not a big button; Set sail waits, hidden, for an answer.
  assert.match(html, /<button class="wf-skip" data-do="sail">Skip the fare and row</); // it says what skipping means
  assert.equal(w.later, 'next time'); // after a wrong answer the stub reads "Fair winds next time": no XP is promised
  assert.match(html, /<button class="btn-chunky btn-primary wf-go" data-do="sail" hidden>Set sail</);
  assert.doesNotMatch(html, /Just sail/);
  assert.doesNotMatch(html + Object.values(w).join(' '), /\u2014|undefined|NaN/);
});

test('the fare card fits a small phone with no scrolling: the pad, the check and the skip link', async () => {
  const css = (await import('node:fs')).readFileSync(new URL('../css/map.css', import.meta.url), 'utf8');
  const block = (head) => { const a = css.indexOf(head); assert.ok(a >= 0, head); return css.slice(a, css.indexOf('\n}', a)); };
  const short = block('@media (max-height: 700px) {'), tiny = block('@media (max-height: 620px) {');
  // A key is never under 40 px tall, anywhere.
  const keys = [...css.matchAll(/\.wf-pad \.key \{ height: (\d+)px/g)].map((m) => +m[1]);
  assert.ok(keys.length >= 3 && Math.min(...keys) >= 40, String(keys));
  // On a short screen the card may use the whole height (16 px of room above and below).
  assert.match(short, /\.sheet\.wf-sheet \{ max-height: calc\(100dvh - 32px - var\(--safe-b, 0px\)\);/);
  // The ship gets small, then goes; Mossyshark's line is two lines at most, then one.
  assert.match(short, /\.wf-top \{ height: 50px;/);
  assert.match(tiny, /\.wf-top \{ display: none; \}/);
  assert.match(short, /\.wf \.ms-tease span \{[^}]*-webkit-line-clamp: 2;/);
  assert.match(css, /@media \(max-height: 620px\), \(max-height: 700px\) and \(max-width: 350px\) \{\n  \.wf \.ms-tease span \{ display: block; white-space: nowrap; text-overflow: ellipsis; \}/);
  // The sum. Everything but the pad was measured in a browser with Mossyshark's line showing
  // (the tallest card): 376 px at 375x667 and 290 px at 320x568, the card's own padding
  // included. The pad is four rows of keys. The card has 32 px around it and 6 px of border.
  const px = (text, re) => +text.match(re)[1];
  const gap = px(short, /\.wf-pad \{ gap: (\d+)px/), pad = (key) => 4 * key + 3 * gap;
  const se = 376 + pad(px(short, /\.wf-pad \.key \{ height: (\d+)px/)), small = 290 + pad(px(tiny, /\.wf-pad \.key \{ height: (\d+)px/));
  assert.ok(se <= 667 - 32 - 6, `375x667 needs ${se}`);
  assert.ok(small <= 568 - 32 - 6, `320x568 needs ${small}`);
  // 390x844 and bigger keep the roomy card: these rules only apply to short screens.
  assert.match(css, /\n\.wf-top \{ height: 84px;/);
  assert.match(css, /\n\.wf-pad \.key \{ height: 46px;/);
});

test('fair winds: bonus XP for a right fare, none for a wrong one, none for skipping', () => {
  assert.equal(M.fareBonus(true), M.FARE.xp);
  assert.equal(M.fareBonus(false), 0);
  assert.ok(M.FARE.xp > 0 && M.FARE.xp <= 25); // small
  // It is paid through answer() itself: the same event, a little more XP, nothing new saved.
  const base = fresh(), paid = fresh(), wrong = fresh(), skipped = fresh();
  for (const p of [base, paid, wrong, skipped]) p.facts['6x7'] = rec(1);
  const keys = Object.keys(base).sort().join();
  const a = answer(base, '42/6', true, 1500, 'pad'), b = answer(paid, '42/6', true, 1500, 'pad', null, { xp: M.fareBonus(true) });
  assert.equal(b.xp - a.xp, M.FARE.xp);
  assert.equal(paid.xp - base.xp, M.FARE.xp);
  const before = wrong.xp;
  assert.equal(answer(wrong, '42/6', false, 1500, 'pad', null, { xp: M.fareBonus(false) }).xp, 0);
  assert.equal(wrong.xp, before);
  assert.equal(skipped.xp, before); // skipping records nothing at all
  assert.equal(skipped.stats.answers, 0);
  for (const p of [paid, wrong]) assert.equal(Object.keys(p).sort().join(), keys); // no new saved field
});

test('the fare is asked once a day each way', () => {
  const day = '2026-12-24';
  assert.equal(M.fareDue(null, 'div', day), true);
  let log = M.fareUsed(null, 'div', day);
  assert.deepEqual(log, { day, div: 'paid' });
  assert.equal(M.fareDue(log, 'div', day), false); // later crossings to Dividia today just sail
  assert.equal(M.fareDue(log, 'mul', day), true); // the way back is its own first crossing
  log = M.fareUsed(log, 'mul', day, 'row');
  assert.deepEqual(log, { day, div: 'paid', mul: 'row' });
  assert.equal(M.fareDue(log, 'mul', day), false);
  // A new day: both ways again, and yesterday is forgotten.
  assert.equal(M.fareDue(log, 'div', '2026-12-25'), true);
  assert.deepEqual(M.fareUsed(log, 'div', '2026-12-25'), { day: '2026-12-25', div: 'paid' });
});

test('one fare card at a time: a second fast tap opens nothing', () => {
  assert.equal(M.fareBegin(), true);
  assert.equal(M.fareBegin(), false);
  assert.equal(M.fareBegin(), false);
  // openFare itself refuses while one is open (it would need a page to open a real one).
  let recorded = 0, sailed = 0;
  assert.equal(M.openFare({ to: 'div', show: '6x7', ask: '42/6' }, { record: () => recorded++, sail: () => sailed++ }), null);
  assert.deepEqual([recorded, sailed], [0, 0]);
  M.fareEnd();
  assert.equal(M.fareBegin(), true);
  M.fareEnd();
});

test('no ticket means you row: slow, a little funny, and nothing won or lost', async () => {
  // Skipping the card is the only way into the rowboat. Any answer, right or wrong, sails,
  // and so does every later crossing that day (no card is shown then).
  assert.equal(M.tripFor({ card: true, paid: false }), 'row');
  assert.equal(M.tripFor({ card: true, paid: true }), 'ferry');
  assert.equal(M.tripFor({ card: false, paid: false }), 'ferry');
  // About 9 seconds, against the ferry's 4.8: clearly the slow way. With reduced motion: a 1.5 second still.
  assert.deepEqual(M.rowPlan(false), { ms: 9000, still: false });
  assert.deepEqual(M.rowPlan(true), { ms: 1500, still: true });
  assert.ok(M.ROW.ms >= 8500 && M.ROW.ms <= 9500 && M.ROW.ms >= M.SAIL_MS * 1.8);
  assert.equal(M.ROW.go, 'No ticket? Grab an oar!');
  assert.equal(M.ROW.done, 'Phew. That was a long row.');
  // Rowing earns nothing and records nothing: a skipped fare gives no bonus, and the row
  // never reaches answer(). A right answer still sails with fair winds.
  assert.equal(M.fareBonus(false), 0);
  assert.equal(M.fareBonus(true), M.FARE.xp);
  const p = fresh(), before = JSON.stringify(p);
  for (const L of Object.values(M.LAYOUTS)) {
    // The boat is on the map only while someone rows; the map has a place for its two lines.
    const html = M.mapHTML(p, L);
    assert.doesNotMatch(html, /wm-rowboat/);
    assert.match(html, /<p class="wm-say" aria-hidden="true"><\/p>/);
    for (const to of ['div', 'mul']) {
      const boat = M.rowboatHTML(L, to), from = to === 'div' ? 'mul' : 'div', n = (k) => +boat.match(new RegExp(`--${k}:(-?[\\d.]+)`))[1];
      assert.match(boat, /^<span class="wm-rowboat" aria-hidden="true"/);
      assert.match(boat, /<img src="assets\/fx\/rowboat\.webp" alt="" draggable="false">/); // the painted one
      assert.doesNotMatch(boat, /NaN|undefined/);
      // It rows from this land's dock to the other one's, a little nearer than the ferry's lane, bow first.
      assert.deepEqual([n('f0x'), n('f1x')], [L.ferry[from][0], L.ferry[to][0]]);
      assert.ok(n('f0y') > L.ferry[from][1] && n('f1y') > L.ferry[to][1] && n('f1y') < L.H);
      assert.equal(n('flip'), to === 'div' ? 1 : -1);
    }
  }
  assert.equal(JSON.stringify(p), before); // drawing any of it changes nothing
  // Home: the skip rows, and the row sends no 'kaimon:ferry' (that is the ship's bell), saves
  // no answer, and only changes the land when the boat lands.
  const home = (await import('node:fs')).readFileSync(new URL('../js/ui/home.js', import.meta.url), 'utf8');
  const sail = home.match(/\n\s*sail: \(paid\) => \{[^\n]*\n/)[0];
  assert.match(sail, /tripFor\(\{ card: true, paid \}\) === 'row'\) map\.row\(to, \(\) => \{ used\('row'\); landTo\(to, \{ quiet: true \}\); \}\); else \{ used\(\); sailNow\([^)]*\); \}/); // only the ferry rings the bell
  assert.doesNotMatch(sail, /recordAnswer|kaimon:ferry|syncNow|save\(/);
  const css = (await import('node:fs')).readFileSync(new URL('../css/map.css', import.meta.url), 'utf8');
  assert.match(css, /\.wm-stage\.row\.trip :is\(\.wm-sea, \.wm-world, \.wm-sky\) \{ animation-duration: var\(--row, 9s\); \}/); // the same camera trip, at ROW.ms (map.js sets --row)
});

test('Mossyshark follows the ferry: only an answered fare is a paid fare, and a row never counts', async () => {
  const Mo = await import('../js/core/mossy.js'), { mossyCrossing } = await import('../js/ui/mossy.js');
  const home = (await import('node:fs')).readFileSync(new URL('../js/ui/home.js', import.meta.url), 'utf8');
  // The fare card's answer (right or wrong) pays the fare; that is the only place it is paid.
  assert.equal((home.match(/payFare\(/g) || []).length, 1);
  assert.match(home, /record: \(factId, ok, ms, xp\) => \{ used\(\); payFare\(p, to\); recordAnswer\(/);
  // Skipping rows: no paid fare, no ferry, so nothing of Mossyshark's runs.
  const sail = home.match(/\n\s*sail: \(paid\) => \{[^\n]*\n/)[0], row = sail.slice(0, sail.indexOf('else'));
  assert.match(row, /=== 'row'\) map\.row\(/);
  assert.doesNotMatch(row, /payFare|sailNow|mossy/i);
  assert.match(sail, /else \{ used\(\); sailNow\(true\); \}/); // an answered fare sails as a paid crossing
  assert.match(home, /const sailNow = \(paid = false\) => \{[^\n]*sailTo\(to\); mossyCrossing\(p, root\.querySelector\('\.wm-stage'\), \{ paid, ms: SAIL_MS, up: \(\) => \{ keepPlace\(\); go\('mossy'\); \} \}\);/);
  assert.match(home, /\{ sailNow\(\); if \(how\) map\.say\(CROSS\[how\]\); return; \}/); // a later crossing the same day (no card) is not a paid one
  assert.match(home, /teaseFare\(p, card\?\.el\);/);
  // One paid fare a day each way, however often it is asked.
  const p = fresh();
  assert.equal(Mo.paidFares(p), 0);
  Mo.payFare(p, 'div'); Mo.payFare(p, 'div');
  assert.equal(Mo.paidFares(p), 1);
  Mo.payFare(p, 'mul');
  assert.equal(Mo.paidFares(p), 2);
  // Ten paid fares: it is near. It comes up on a paid crossing only, never on a free one.
  const q = fresh();
  for (let d = 0; d < 5; d++) for (const to of ['mul', 'div']) Mo.payFare(q, to, Date.UTC(2026, 10, 2 + d, 20));
  assert.equal(Mo.paidFares(q), Mo.FARES);
  assert.equal(Mo.mossyNear(q), true);
  const stage = { classList: { add() {}, remove() {} }, isConnected: false };
  assert.equal(mossyCrossing(q, stage, { paid: false }), null);
  assert.equal(mossyCrossing(q, stage, { paid: true }), 'up');
  assert.equal(mossyCrossing(q, null, { paid: true }), null); // no map, nothing happens
});

test('a region part of the way to its medal says so, not 0 of 10', async () => {
  const p = fresh();
  assert.equal(M.regionSheet(p, 'm3').progress, '0 of 10 facts at Bronze'); // nothing tried yet
  learn(p, 'm3', 1, 4); // four facts right on one day: none at Bronze yet (that takes two days)
  assert.equal(M.regionSheet(p, 'm3').progress, 'On the way to Bronze');
  learn(p, 'm3', 2, 4);
  assert.equal(M.regionSheet(p, 'm3').progress, '4 of 10 facts at Bronze');
  const home = (await import('node:fs')).readFileSync(new URL('../js/ui/home.js', import.meta.url), 'utf8');
  assert.match(home, /<b>On the way<\/b> to \$\{LEVEL_LABEL\[lvl\]\}/); // Home's card says the same
});

test('a quest can stand on a place: a bubble on the map and a row in that place\'s sheet', () => {
  let taps = 0;
  const p = fresh(), marker = { region: 'd2', face: '<img src="face.webp" alt="">', label: 'Help Nozomi swim', onTap: () => taps++ };
  for (const L of Object.values(M.LAYOUTS)) {
    assert.doesNotMatch(M.mapHTML(p, L), /wm-quest/); // none passed, none drawn
    const html = M.mapHTML(p, L, { markers: [marker] }), all = html.match(/<button class="wm-quest"[^>]*>/g) || [];
    assert.equal(all.length, 1);
    assert.match(all[0], /data-quest="d2"[^>]*aria-label="Help Nozomi swim"/);
    assert.match(html, /class="wm-quest"[^>]*><span class="wm-quest-face"><img src="face\.webp" alt=""><\/span><img[^>]*src="assets\/ui\/icons\/quest\.webp"[^>]*>/); // the face, with the painted gold bubble
    // It stands in its own land (Dividia), which a trainer in Multara cannot tap until they go there.
    assert.match(html, /data-land-spots="div"[\s\S]*data-quest="d2"/);
    assert.doesNotMatch(html.slice(html.indexOf('data-land-spots="mul"'), html.indexOf('data-land-spots="div"')), /wm-quest/);
    assert.doesNotMatch(html, /NaN|undefined/);
    // On every region, with the pin there or not, the bubble covers no marker and stays in the window.
    for (const land of ['mul', 'div']) for (const s of M.spotsOf(L, land)) {
      const pin = M.perch(L, land, s.key);
      for (const avoid of [[], [pin]]) {
        const q = M.questSpot(L, land, s.key, avoid);
        assert.equal(q.clash, 0, `${L.id} ${s.key}`);
        assert.ok(Math.hypot(q.x - s.x, q.y - s.y) < L.r * 6, `${L.id} ${s.key} is near its place`);
      }
    }
    // A region key or a save key names the place: 2 is Multara's 2s.
    assert.match(M.mapHTML(p, L, { markers: [{ ...marker, region: 2 }] }), /data-quest="m2"/);
    assert.doesNotMatch(M.mapHTML(p, L, { markers: [{ ...marker, region: 'nowhere' }] }), /wm-quest/);
    // landsHTML (what Home swaps in after a fare) draws the same things.
    const lands = M.landsHTML(p, L, { markers: [marker] });
    assert.match(lands, /data-land-spots="mul"[\s\S]*data-land-spots="div"[\s\S]*data-quest="d2"[\s\S]*class="wm-heres"/);
  }
  // The sheet: one row at the top of that region's sheet, and no row on any other.
  const row = M.questRowsHTML('d2', [marker]);
  assert.match(row, /^<button class="wms-quest" data-quest-row="0">.*<img src="face\.webp" alt="">.*quest\.webp.*<strong>Help Nozomi swim<\/strong>/);
  assert.equal(M.questRowsHTML('d3', [marker]), '');
  assert.equal(M.questRowsHTML('m2', [marker]), '');
  assert.equal(M.questRowsHTML('d2'), '');
  assert.match(M.questRowsHTML('d2', [{ ...marker, label: 'A <b> & more' }]), /A &lt;b&gt; &amp; more/); // a label is words, never markup
  assert.equal(taps, 0); // drawing never runs a quest
});

test('the world view: no land signs, and the trainer\'s face stands where Next up is', () => {
  for (const L of Object.values(M.LAYOUTS)) {
    const p = fresh(), html = M.mapHTML(p, L, { face: '<svg class="me"></svg>' });
    assert.doesNotMatch(html, /wm-post|wm-you/); // the buttons over the map already name the lands
    // A new trainer's first place is the 1s in each land, so that is where the face is.
    const heres = html.match(/<span class="wm-here"[^>]*>/g) || [];
    assert.equal(heres.length, 2);
    for (const land of ['mul', 'div']) {
      const h = heres.find((t) => t.includes(`data-here="${land}"`)), key = M.hereOf(nextUp({ ...p, land }));
      const s = M.spotsOf(L, land).find((q) => q.key === key), x = +h.match(/--x:([\d.]+)/)[1], y = +h.match(/--y:([\d.]+)/)[1];
      assert.equal(key, land === 'mul' ? 'm1' : 'd1');
      assert.ok(Math.abs(x - s.x) < 0.1 && y < s.y && s.y - y < L.r * 2, `${L.id} ${land}`);
    }
    assert.match(html, /class="wm-heres" aria-hidden="true"/); // a picture: the land buttons say "You are here"
    // It is big, so beside the bridge it steps aside and leaves the bridge's name clear; anywhere else it stands on its place.
    const z = L.view / M.worldW(L), half = M.HERE[L.id] / 2 / z, [bx] = M.bridgeLine(L).mid;
    assert.ok(M.HERE[L.id] >= 50);
    for (const land of ['mul', 'div']) for (const sp of M.spotsOf(L, land)) {
      const a = M.hereAt(L, sp);
      assert.ok(a.x === sp.x || Math.abs(a.x - bx) >= half + L.r * 5.2, `${L.id} ${sp.key}`);
      assert.ok(Math.abs(a.x - sp.x) < L.r * 1.5, `${L.id} ${sp.key} stays by its place`);
    }
    assert.match(html, /data-zoom="mul"[^>]*aria-label="Multara\. 0 of 10 badges\. You are here\. Zoom in\."/);
  }
});

test('Papa\'s Gym flies the Gym flag in each land from the day it opens until he is beaten there', async () => {
  const p = fresh();
  assert.equal(M.flagged(p, 'papa'), false);
  assert.equal(M.flagged(p, 'papa2'), false);
  badges(p, 'mul');
  assert.equal(M.flagged(p, 'papa'), true);
  assert.equal(M.flagged(p, 'papa2'), false); // Dividia's badges open Dividia's
  badges(p, 'div');
  assert.equal(M.flagged(p, 'papa2'), true);
  for (const L of Object.values(M.LAYOUTS)) {
    const html = M.mapHTML({ ...p, land: 'div' }, L);
    assert.match(html, /data-spot="papa2"[^>]*>(?:(?!<\/button>)[\s\S])*<span class="wm-gym[^"]*">Gym!<\/span>/);
    assert.match(html, /data-spot="papa"[^>]*>(?:(?!<\/button>)[\s\S])*<span class="wm-gym[^"]*">Gym!<\/span>/);
  }
  p.battles.boss = 1;
  assert.equal(M.flagged(p, 'papa'), false);
  assert.equal(M.flagged(p, 'papa2'), true); // all 20 badges in, the second Papa not beaten yet
  p.battles.champs[PAPA2_KEY] = 1;
  assert.equal(papa2Won(p), true);
  assert.equal(M.flagged(p, 'papa2'), false);
  assert.equal(M.flagged(p, 'tower'), false);
  // The pin stands on the gym Next up names (nextup.js marks his second gym with second).
  assert.equal(M.hereOf({ kind: 'boss', second: true }), 'papa2');
  assert.equal(M.hereOf({ kind: 'boss' }), 'papa');
  const q = fresh(); badges(q, 'mul'); badges(q, 'div'); q.battles.boss = 1; q.land = 'div';
  for (const f of ['4/2', '6/2', '8/2']) answer(q, f, true, 2000, 'pad');
  assert.equal(M.hereOf(nextUp(q, { turn: 0 })), 'papa2'); // all 20 badges in, the second Papa not beaten: the pin and the flag are on his second gym
  // Home's Next up card opens the second gym's battle, not the first one's.
  const home = (await import('node:fs')).readFileSync(new URL('../js/ui/home.js', import.meta.url), 'utf8');
  assert.match(home, /case 'boss':[^\n]*'dboss'/);
});

test('the S.S. Equals is the only way across: a swipe, the other land\'s button and a tap on it only lead to the ship', async () => {
  const fs = await import('node:fs'), read = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
  const home = read('../js/ui/home.js'), map = read('../js/ui/map.js'), css = read('../css/map.css');
  assert.equal(M.CROSS.line, 'Sail or walk the bridge to cross.'); // both ways, short
  // Home moves the trainer in one place only (landTo), reached by the ferry's sail and by a rowboat landing.
  // (The other way across is a finished round on the bridge: play.js, tested below.)
  assert.equal((home.match(/setLand\(/g) || []).length, 1);
  assert.match(home, /const landTo = \(id, \{ quiet = false \} = \{\}\) => \{\n    if \(id === currentLand\(p\)\) return;\n    setLand\(p, id\);/);
  assert.deepEqual(home.match(/landTo\([^)]*\)/g).filter((x) => !x.startsWith('landTo(id, {')).sort(), ['landTo(id)', 'landTo(to, { quiet: true })']);
  assert.match(home, /const sailTo = \(id\) => \{\n    if \(map\.rowing\(\)\) return;[^\n]*\n    map\.sail\(id\);\n    landTo\(id\);/);
  assert.equal((home.match(/sailTo\(to\)/g) || []).length, 1, 'only the ferry sails');
  // A swipe: Home gives the map no onSwipe, so a swipe never reaches Home at all.
  assert.doesNotMatch(home, /onSwipe/);
  assert.match(map, /if \(go && onSwipe\) onSwipe\(next\); else if \(go\) nudge\(\);/);
  assert.match(map, /const nudge = \(\) => \{[\s\S]{0,420}caption\(CROSS\.line, 2600\);/); // the words, once for each swipe
  assert.match(map, /if \(!onSwipe\) \{[^\n]*\n[^\n]*give = L\.view \* 0\.16;/); // and the map only gives a little
  assert.match(css, /\.wm-ferry\.nudge \.wm-sail \{ animation: wmNudge \.7s/); // the button's wiggle
  assert.match(css, /prefers-reduced-motion: reduce\) \{\n  \.wm-stage :is\([^)]*\.wm-sail\)/); // none with reduced motion
  // The other land's button over the map, and a tap on it in the world view: the same road as the ferry's button.
  assert.match(home, /on\(root, 'click', '\[data-ferry\]', \(\) => \{ unlock\(\); takeFerry\(\); \}\);/);
  assert.match(home, /on\(root, 'click', '\[data-land\]', \(e, el\) => \{[^\n]*lookOrCross\(el\.dataset\.land, free\); \}\);/);
  assert.match(home, /on\(root, 'click', '\[data-zoom\]', \(e, el\) => \{[^\n]*lookOrCross\(el\.dataset\.zoom\); \}\);/);
  const look = home.slice(home.indexOf('const lookOrCross = (id, free = false) => {'), home.indexOf('on(root, \'click\', \'[data-land]\''));
  assert.match(look, /if \(id === here\) return map\.slideTo\(here\);/); // the trainer's own land: only the camera moves
  assert.match(look, /if \(!far\) return takeFerry\(free\);/);
  assert.match(look, /map\.slideTo\(here\);\n    crossTimer = setTimeout\(\(\) => \{ if \(root\.isConnected && currentLand\(p\) === here\) takeFerry\(free\); \}/); // from the world view: back to the trainer's land first
  assert.doesNotMatch(look, /setLand|landTo|sailTo|slideTo\(id\)/);
  // The fare never blocks: no card once play time is used up or before the guided first game.
  assert.match(home, /if \(free \|\| limitReached\(p\) \|\| wantsFirstGame\(p\) \|\| how\) \{ sailNow\(\);/);
  // The pick of a first land after the first game is a trip on the ship with no fare (firstGame.js marks the button once).
  assert.match(read('../js/ui/firstGame.js'), /b\.dataset\.free = '1'; b\.click\(\);/);
  assert.match(home, /const free = el\.dataset\.free === '1'; delete el\.dataset\.free;/);
  // The buttons say so: the other land's is the way to the ship.
  assert.equal(M.tabLabel('Dividia. 0 of 10 badges.', false), 'Dividia. 0 of 10 badges. Take the S.S. Equals there.');
  assert.equal(M.tabLabel('Multara. 4 of 10 badges.', true), 'Multara. 4 of 10 badges. You are here.');
  const tabs = M.tabsHTML(fresh(), { world: true });
  assert.match(tabs, /data-land="mul"[^>]*aria-label="Multara\. 0 of 10 badges\. You are here\."/);
  assert.match(tabs, /data-land="div"[^>]*aria-label="Dividia\. 0 of 10 badges\. Take the S\.S\. Equals there\."/);
  assert.match(tabs, /data-world/); // the compass still looks at the whole world
});

test('the tap or key that skips a trip does nothing else: no place sheet opens under the finger', async () => {
  // For a short moment after a skip, no click gets through.
  assert.ok(M.HUSH_MS >= 300 && M.HUSH_MS <= 500);
  const h = M.tapHush();
  assert.equal(h.quiet(1000), false); // nothing was skipped: taps work
  h.start(1000);
  assert.equal(h.quiet(1000), true);
  assert.equal(h.quiet(1000 + M.HUSH_MS - 1), true);
  assert.equal(h.quiet(1000 + M.HUSH_MS), false); // and then they work again
  const map = (await import('node:fs')).readFileSync(new URL('../js/ui/map.js', import.meta.url), 'utf8');
  // Only a trip that was really ended early starts it: a touch, or a key.
  assert.match(map, /const endTrip = \(\) => \{ if \(rowing \|\| !stage\.classList\.contains\('trip'\)\) return false;[^\n]*landed\(\); return true; \};/);
  assert.match(map, /if \(endTrip\(\)\) hushTaps\(\); \/\/ and a ferry trip, and then does nothing else\n    if \(trip\) \{ e\.preventDefault\(\); hushTaps\(\); trip\.skip\(\); return; \}/); // the sail, and the ride to the island
  assert.match(map, /stage\.addEventListener\('keydown', \(\) => \{ if \(rowing\) return; introDone\(\); if \(endTrip\(\)\) hushTaps\(\); if \(trip\) \{ hushTaps\(\); trip\.skip\(\); \} \}\);/); // a key still skips
  assert.equal((map.match(/hushTaps\(\)/g) || []).length, 6, 'a trip that ends by itself swallows nothing'); // two touches, two keys, a swallowed tap starting the moment again, and the tap that starts a sail
  assert.match(map, /stage\.classList\.add\('trip', 'to-' \+ id\);\n[^\n]*\n[^\n]*\n    hushTaps\(\);/); // a second fast tap after the ship leaves presses nothing either
  // The click is stopped before anything hears it, on the whole page (a skipped ride has opened another screen).
  assert.match(map, /const swallow = \(e\) => \{ if \(!hush\.quiet\(performance\.now\(\)\)\) return; e\.preventDefault\(\); e\.stopPropagation\(\); hushTaps\(\); \};/); // and a run of fast taps keeps it quiet
  assert.match(map, /document\.addEventListener\('click', swallow, true\);[^\n]*\n\s*clearTimeout\(hushTimer\);\n\s*hushTimer = setTimeout\(\(\) => document\.removeEventListener\('click', swallow, true\), HUSH_MS \+ 60\);/);
});

test('the stamped ticket sits on the same open corner of the ferry button in both lands', async () => {
  const css = (await import('node:fs')).readFileSync(new URL('../css/map.css', import.meta.url), 'utf8');
  assert.match(css, /\n\.wm-paid \{ display: none; position: absolute; left: calc\(var\(--fs\) \* -1\.5 \* var\(--u\)\); top: calc\(var\(--fs\) \* -1\.15 \* var\(--u\)\);/);
  // In Dividia it is not moved to the right, where Lonestar Dunes' sign would cover it.
  assert.doesNotMatch(css, /\[data-at="div"\] \.wm-ferry \.wm-paid \{[^}]*(right|left):/);
  // On both layouts Dividia's ferry stop has open sea at its left, and the 1s' sign at its right.
  for (const L of Object.values(M.LAYOUTS)) {
    const f = L.ferry, d1 = M.labelBox(L, M.spotsOf(L, 'div').find((s) => s.key === 'd1')), fs = L.mark.div.fs;
    const ticket = { x0: f.div[0] - f.hit / 2 - fs * 1.5 - 14, x1: f.div[0] - f.hit / 2 + fs * 0.4 };
    assert.ok(d1.x0 > f.div[0], `${L.id}: the sign is at the right`);
    assert.ok(ticket.x1 < d1.x0 && ticket.x0 > M.camera(L, 'land', 'div').x, `${L.id}: the ticket is clear of the sign and inside the window`);
  }
});

test('the Missing Number Bridge is the long way across: a finished round walks over, a quit round does not', async () => {
  const fs = await import('node:fs'), read = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
  const play = read('../js/ui/play.js'), home = read('../js/ui/home.js'), store = read('../js/core/store.js');
  // Both directions, and only for a real bridge round that asks for the other land.
  assert.equal(M.bridgeWalk({ bridge: true, cross: 'div', here: 'mul' }), 'div');
  assert.equal(M.bridgeWalk({ bridge: true, cross: 'mul', here: 'div' }), 'mul');
  assert.equal(M.bridgeWalk({ bridge: true, cross: 'div', here: 'div' }), null); // already there
  assert.equal(M.bridgeWalk({ bridge: true, cross: null, here: 'mul' }), null); // "Play again", or any round Home did not start as a crossing
  assert.equal(M.bridgeWalk({ bridge: false, cross: 'div', here: 'mul' }), null); // a table's own round, or the guided first game
  assert.equal(M.bridgeWalk({ bridge: true, cross: 'isle', here: 'mul' }), null);
  // play.js: the land is set in one place, when the round is finished, whatever the answers were.
  assert.equal((play.match(/setLand\(/g) || []).length, 1);
  const finish = play.slice(play.indexOf('  function finish() {'), play.indexOf('// Results: celebrate'));
  assert.match(finish, /const walked = bridgeWalk\(\{ bridge: bridge && !table, cross, here: currentLand\(p\) \}\);\n    if \(walked\) setLand\(p, walked\);/);
  assert.doesNotMatch(finish.slice(0, finish.indexOf('const walked')), /S\.correct|acc\b/); // right or wrong: it never blocks
  // finish() runs only when every card of the round has been played; the X leaves without it.
  assert.deepEqual(play.match(/[^\n]*\bfinish\(\)[^\n]*/g).map((l) => l.trim().slice(0, 44)), ['if (S.n >= S.length) return finish();', 'function finish() {']);
  // No fare on a bridge crossing: nothing of the ferry's or Mossyshark's is touched by a round.
  assert.doesNotMatch(play, /payFare|fareUsed|FARE_LOG|fare:|mossyCrossing|kaimon:ferry/);
  // Nothing new is saved: the land is the same field the ferry writes, and cross only rides in the screen's params.
  assert.match(store, /export function setLand\(p, landId\) \{ p\.land = landId; save\(\); landWatch\.forEach/);
  assert.doesNotMatch(play, /p\.cross|localStorage[^\n]*cross|sessionStorage[^\n]*cross/);
  const { setLand } = await import('../js/core/store.js');
  const p = fresh(), boat = fresh();
  setLand(boat, 'div'); // what a ferry trip leaves in a save
  setLand(p, 'div'); assert.equal(p.land, 'div');
  assert.equal(Object.keys(p).sort().join(), Object.keys(boat).sort().join());
  assert.equal(JSON.stringify({ ...p, id: 0, createdAt: 0, updatedAt: 0 }), JSON.stringify({ ...boat, id: 0, createdAt: 0, updatedAt: 0 })); // a walk leaves the same save a sail does, with no paid fare in it
  // Home starts the round with the other land, except in the guided first game and once play time is used up.
  assert.match(home, /const bridgeTo = \(\) => \(wantsFirstGame\(p\) \|\| limitReached\(p\) \? null : ferryWords\(currentLand\(p\)\)\.to\);/);
  assert.match(home, /if \(timesUp\(\)\) return;\n    if \(wantsFirstGame\(p\)\) go\('play', \{ table: bridgeTable\(p\) \}\);\n    else go\('play', \{ ask: MISS, cross: bridgeTo\(\) \}\);/);
  assert.match(play, /on\(root, 'click', '\[data-again\]', \(\) => go\(limitReached\(p\) \? 'home' : 'play', \{ table, focus, ask \}\)\);/); // Play again stays in the land just reached
  assert.match(play, /go\('home', guide \? \{ guide: 'next' \} : walked \? \{ walked: true \} : \{\}\)/); // Home drops the pin on the new land
  // The words: the sheet and its button say where one round walks to; the results say where the trainer arrived.
  const w = M.bridgeWords('div');
  assert.equal(w.btn, 'Walk to Dividia');
  assert.equal(w.walk, 'This is the long way across, on foot. Play one round and you walk to Dividia.');
  assert.equal(w.arrived, 'You walked across to Dividia!');
  assert.equal(M.bridgeWords('mul').btn, 'Walk to Multara');
  assert.equal(M.bridgeWords('mul').arrived, 'You walked across to Multara!');
  assert.deepEqual([M.bridgeWords(null).btn, M.bridgeWords(null).walk], ['Play', '']); // the guided first game: a place to play, no promise
  assert.match(M.BRIDGE.ferry, /S\.S\. Equals/);
  assert.doesNotMatch(Object.values(w).join(' '), /not a way across|\u2014/);
  assert.match(play, /\$\{walked \? `<p class="res-walk" role="status">\$\{esc\(bridgeWords\(walked\)\.arrived\)\}<\/p>` : ''\}/);
  // The bridge's own cards and Bridgeon's count are as they were.
  const { BRIDGE_NEED } = await import('../js/core/legends.js');
  assert.equal(BRIDGE_NEED, 60);
  assert.match(play, /const bridge = !guide && ask === MISS && \(!table \|\| landOfKey\(table\) === 'mul'\);\n  const land = guide \|\| bridge \? 'mul' :/); // the same multiply facts from either side
});

test('a sail is one long smooth trip, and everything timed to it goes by one number', async () => {
  const fs = await import('node:fs'), read = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
  assert.ok(M.SAIL_MS >= 4500 && M.SAIL_MS <= 5000);
  const css = read('../css/map.css'), map = read('../js/ui/map.js'), home = read('../js/ui/home.js');
  assert.match(map, /stage\.style\.setProperty\('--trip', SAIL_MS \+ 'ms'\);\n  stage\.style\.setProperty\('--row', ROW\.ms \+ 'ms'\);/);
  assert.match(css, /\.wm-stage\.trip :is\(\.wm-sea, \.wm-world, \.wm-sky\) \{ animation: wmTrip var\(--trip, 4\.8s\) both; \}/);
  assert.match(css, /\.wm-stage\.trip :is\(\.wm-ferry, \.wm-ferry-art\) \{ animation: wmCross calc\(var\(--trip, 4\.8s\) \* \.72\)/); // the ship is under way for most of it
  assert.match(css, /@keyframes wmTrip \{ 0% \{[^}]*\} 14% \{[^}]*\} 86% \{[^}]*\} 100%/); // in close early, with the ship all the way over, then back out
  assert.match(home, /if \(map\.rowing\(\) \|\| map\.sailing\(\) \|\| performance\.now\(\) - sailedAt < 400\) return;/); // a tap while the ship is out skips the trip, it does not sail back
  assert.match(map, /const sailing = \(\) => stage\.classList\.contains\('trip'\) \|\| performance\.now\(\) - tripEnded < 350;/);
  assert.match(read('../js/app.js'), /\? SAIL_MS \+ 250 : 1650\)\);/); // the story waits for the ship
  assert.match(read('../js/ui/mossy.js'), /atLanding\(stage, calm \? 500 : ms \+ 200,/); // Mossyshark comes up as the ship lands
  assert.match(read('../css/kai.css'), /animation: msFar var\(--trip, 1\.45s\)/); // and the far-off island is seen for the length of the trip
  const fade = +read('../js/core/music.js').match(/FERRY_FADE = ([\d.]+)/)[1];
  assert.ok(fade * 1000 <= M.SAIL_MS && fade * 1000 >= M.SAIL_MS * 0.7); // the tunes cross over during the trip
});

test('once today\'s fare is used the ferry says so: a stamped ticket, the label, and why no card comes', () => {
  const day = '2026-12-24';
  assert.equal(M.fareHow(null, 'div', day), null);
  assert.equal(M.fareHow(M.fareUsed(null, 'div', day), 'div', day), 'paid');
  assert.equal(M.fareHow(M.fareUsed(null, 'div', day, 'row'), 'div', day), 'row');
  assert.equal(M.fareHow({ day, div: 1 }, 'div', day), 'paid'); // a note written before this build
  assert.equal(M.fareHow(M.fareUsed(null, 'div', day), 'div', '2026-12-25'), null); // tomorrow the captain asks again
  assert.deepEqual(M.fareState(M.fareUsed(M.fareUsed(null, 'div', day), 'mul', day, 'row'), day), { mul: 'row', div: 'paid' });
  assert.deepEqual(M.fareState(null, day), { mul: null, div: null });
  // The rule itself has not moved: once a day each way.
  assert.equal(M.fareDue(M.fareUsed(null, 'div', day, 'row'), 'div', day), false);
  assert.equal(M.fareDue(M.fareUsed(null, 'div', day, 'row'), 'mul', day), true);
  assert.equal(M.CROSS.paid, 'Fare paid today. All aboard!');
  assert.equal(M.CROSS.row, 'No fare again today. All aboard!');
  assert.equal(M.ferryWords('mul').label, 'S.S. Equals, the ferry. Sail to Dividia.');
  assert.equal(M.ferryWords('mul', 'paid').label, 'S.S. Equals, the ferry. Sail to Dividia. Fare paid today.');
  assert.equal(M.ferryWords('div', 'row').label, 'S.S. Equals, the ferry. Sail to Multara. No fare again today.');
  const p = fresh();
  for (const L of Object.values(M.LAYOUTS)) {
    // In Multara the button sails to Dividia, so it goes by today's fare to Dividia.
    const plain = M.mapHTML(p, L), paid = M.mapHTML(p, L, { fare: { mul: null, div: 'paid' } }), other = M.mapHTML(p, L, { fare: { mul: 'paid', div: null } });
    assert.match(plain, /<button class="wm-ferry" data-ferry[^>]*aria-label="S\.S\. Equals, the ferry\. Sail to Dividia\."/);
    assert.match(paid, /<button class="wm-ferry paid" data-ferry[^>]*aria-label="S\.S\. Equals, the ferry\. Sail to Dividia\. Fare paid today\."/);
    assert.match(other, /<button class="wm-ferry" data-ferry[^>]*Sail to Dividia\."/); // the fare to Multara is another crossing
    assert.match(M.mapHTML({ ...p, land: 'div' }, L, { fare: { mul: 'row', div: null } }), /<button class="wm-ferry paid" data-ferry[^>]*Sail to Multara\. No fare again today\."/);
    assert.match(paid, /<img[^>]*class="[^"]*wm-paid[^"]*"[^>]*src="assets\/ui\/icons\/ticket-stamped\.webp"|<img[^>]*src="assets\/ui\/icons\/ticket-stamped\.webp"[^>]*class="[^"]*wm-paid/); // the painted stamped ticket
  }
});

test('a far island in the fog shows in the world view, and goes nowhere', () => {
  assert.equal(M.MYSTERY.line, 'Nobody knows what is out there... yet.');
  for (const L of Object.values(M.LAYOUTS)) {
    const html = M.mapHTML(fresh(), L), all = html.match(/<button class="wm-mystery"[^>]*>/g) || [];
    assert.equal(all.length, 1);
    assert.match(all[0], /data-mystery inert [^>]*aria-label="A far island in the fog"/); // only the world view switches it on
    // Far out at sea: above both plates, and inside the world view's window.
    const [x, y, w] = L.mystery, cam = M.camera(L, 'world', 'mul');
    assert.ok(y + w < Math.min(L.top.mul, L.top.div) && y > cam.y + L.bar / cam.z && x > 0 && x + w < M.worldW(L), L.id);
    assert.ok(w * cam.z < 50, L.id); // small: a secret, not a button
    // In the fog there is no Isle of X: no island button, no hint, no Bridgeon to ride.
    assert.doesNotMatch(html, /data-isle|wm-rider|wm-hint|Isle of X/);
  }
});

test('the Isle of X: hidden until Papa\'s Gym is won in both lands, then the fog is gone', () => {
  const p = fresh();
  assert.equal(isleOpen(p), false);
  badges(p, 'mul'); p.battles.boss = 1;
  assert.equal(isleOpen(p), false); // one land is not enough
  const q = fresh(); badges(q, 'div'); q.battles.champs[PAPA2_KEY] = 1;
  assert.equal(papa2Won(q), true);
  assert.equal(isleOpen(q), false);
  badges(p, 'div'); p.battles.champs[PAPA2_KEY] = 1;
  assert.equal(isleOpen(p), true);
  for (const L of Object.values(M.LAYOUTS)) {
    const html = M.mapHTML(p, L, { isle: isleOpen(p) });
    assert.doesNotMatch(html, /data-mystery|wm-fog/);
    assert.match(html, /<button class="wm-isle( to-side)?" data-isle inert [^>]*aria-label="Isle of X\. Ride Bridgeon there\."/); // on the world view only
    assert.match(html, /class="wm-name wm-isle-name">Isle of <i class="wm-x">X<\/i></); // its X is a letter (italic, serif), never a times sign
    assert.match(html, /class="wm-xflag".*font-style="italic"[^>]*>x</); // the letter x, not the times sign
    assert.match(html, /<button class="wm-hint" data-isle-hint aria-label="Isle of X\. Zoom out to see it\."/); // a way to find it again from a land
    assert.match(html, /<img class="wm-rider" src="assets\/fx\/bridgeon-ride\.webp"/);
    assert.doesNotMatch(html, /class="wm-stage [^"]*lift/);
    assert.equal((html.match(/<button/g) || []).length, (html.match(/<button[^>]*aria-label="[^"]+"/g) || []).length);
    // The one time the fog lifts, it is drawn over the island to blow away.
    const first = M.mapHTML(p, L, { isle: true, lift: true });
    assert.match(first, /class="wm-stage wm-(phone|wide) lift"/);
    assert.match(first, /class="wm-fog"/);
    // The island is bigger than the foggy speck was, and still inside the world view.
    const [x, y, w] = L.mystery, cam = M.camera(L, 'world', 'mul'), cx = x + w / 2, cy = y + w * 0.35;
    assert.ok(L.isle.w > w && cy - L.isle.w / 2 > cam.y + L.bar / cam.z && cx + L.isle.w / 2 < M.worldW(L), L.id);
  }
  // The rule alone decides: without it the same trainer sees the fog.
  assert.match(M.mapHTML(p, M.LAYOUTS.phone), /data-mystery/);
});

test('the ride to the island: from the bridge, out to the island, short, and skippable', () => {
  assert.ok(M.RIDE_MS >= 1200 && M.RIDE_MS <= 1600);
  for (const L of Object.values(M.LAYOUTS)) {
    const [a, b, c] = M.ridePath(L), { mid } = M.bridgeLine(L), [x, y, w] = L.mystery;
    assert.ok(Math.abs(a[0] - mid[0]) < 2 && Math.abs(a[1] - mid[1]) < L.r * 2, L.id); // Bridgeon comes up at the bridge
    assert.ok(b[0] > L.land && b[0] < L.land + L.gap && b[1] < Math.min(L.top.mul, L.top.div), L.id); // up the water between the lands
    assert.ok(Math.hypot(c[0] - (x + w / 2), c[1] - (y + w * 0.35)) < L.isle.w, L.id); // and out to the island
  }
  // done() is called once: at the end, or the moment a touch skips it. Never twice.
  let n = 0;
  const ride = M.oneRide(() => n++);
  assert.equal(ride.isOver(), false);
  assert.equal(ride.skip(), true);
  assert.equal(n, 1);
  assert.equal(ride.end(), false); // the animation ending after a skip does nothing more
  assert.equal(ride.skip(), false);
  assert.equal(n, 1);
  assert.equal(ride.isOver(), true);
  let m = 0;
  const whole = M.oneRide(() => m++);
  whole.end(); whole.skip();
  assert.equal(m, 1);
});

test('nothing on a marker or the bridge is cut by the edge of the window', () => {
  for (const L of Object.values(M.LAYOUTS)) {
    for (const land of ['mul', 'div']) {
      // A medal or a badge hangs a little under a name plate that is below its coin.
      if (!M.markOf(L, land).row) for (const s of M.spotsOf(L, land)) assert.ok(M.hitBox(L, s).y1 + L.r * 0.3 <= L.H, `${L.id} ${s.key}`);
      // The bridge's sign (about 5 coins wide) stays inside each land's view.
      const x = M.bridgeLine(L).mid[0] + L.signDx[land] - M.panFor(L, land);
      assert.ok(x - L.r * 2.6 >= 2 && x + L.r * 2.6 <= L.view - 2, `${L.id} ${land} ${x}`);
    }
  }
});

test('names break into two even lines', () => {
  const html = M.mapHTML(fresh(), M.LAYOUTS.phone);
  for (const t of ['Mossy<br>Meadow', 'Hundred<br>Tower', 'Papa&#39;s<br>Gym 2', '>Frostpeak<']) assert.ok(html.includes(t) || html.includes(t.replace('&#39;', "'")), t);
});
