// Unit tests for the world map's layout and words (js/ui/map.js).
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
globalThis.addEventListener ||= () => {};
globalThis.document ||= { addEventListener() {}, visibilityState: 'visible' };

const M = await import('../js/ui/map.js');
const { newProfile } = await import('../js/core/store.js');
const { factsForRegion } = await import('../js/core/facts.js');
const { regionSpecies } = await import('../js/core/game.js');
const { nextUp } = await import('../js/core/nextup.js');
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
          const pin = M.perch(L, land, s.key, { lift }), half = pin.size / 2;
          assert.equal(pin.clash, 0, `${L.id} ${s.key}`);
          for (const o of spots) {
            if (o.key === s.key) continue;
            const b = M.labelBox(L, o);
            assert.ok(pin.x + half <= b.x0 || pin.x - half >= b.x1 || pin.y + half <= b.y0 || pin.y - half >= b.y1, `${L.id}: the pin for ${s.key} is on ${o.key}`);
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
  const flag = M.regionState(p, here).gym === 'ready', at = M.perch(L, 'div', here, { lift: flag ? L.r * 1.5 : 0 });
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

test('the ferry is how a trainer travels, and the bridge is a place to play', () => {
  assert.deepEqual(M.ferryWords('mul'), { to: 'div', name: 'S.S. Equals', go: 'Sail to Dividia', label: 'S.S. Equals, the ferry. Sail to Dividia.' });
  assert.equal(M.ferryWords('div').to, 'mul');
  assert.equal(M.ferryWords('div').go, 'Sail to Multara');
  assert.match(M.BRIDGE.label, /^Missing Number Bridge\. A place to play/);
  assert.match(M.BRIDGE.ferry, /S\.S\. Equals/);
  const p = fresh();
  for (const L of Object.values(M.LAYOUTS)) {
    const html = M.mapHTML(p, L);
    assert.match(html, /data-ferry[^>]*aria-label="S\.S\. Equals, the ferry\. Sail to Dividia\."/);
    assert.match(html, /data-bridge[^>]*aria-label="Missing Number Bridge\. A place to play: find the hidden number\."/);
    assert.match(html, /data-bridge-info[^>]*aria-label="About the Missing Number Bridge"/);
    // Multara's dock is where its ferry stop is.
    assert.ok(L.dock[0] < L.ferry.mul[0] && L.dock[0] + L.dock[2] > L.ferry.mul[0] - L.ferry.w && Math.abs(L.dock[1] - L.ferry.mul[1]) < 50);
    assert.match(M.mapHTML({ ...p, land: 'div' }, L), /data-ferry[^>]*Sail to Multara/);
    // The ferry ties up in the sea between the plates, and its button is big enough to tap.
    const f = L.ferry, narrow = (L.id === 'phone' ? 320 : 600) / L.view;
    for (const land of ['mul', 'div']) assert.ok(f[land][0] > L.land - 30 && f[land][0] < L.land + L.gap + 30, `${L.id} ${land}`);
    assert.ok(f.hit * narrow >= 44 && f.div[0] > f.mul[0]);
  }
});

test('names break into two even lines', () => {
  const html = M.mapHTML(fresh(), M.LAYOUTS.phone);
  for (const t of ['Mossy<br>Meadow', 'Hundred<br>Tower', 'Papa&#39;s<br>Gym 2', '>Frostpeak<']) assert.ok(html.includes(t) || html.includes(t.replace('&#39;', "'")), t);
});
