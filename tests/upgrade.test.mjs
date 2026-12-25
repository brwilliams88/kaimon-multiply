// A family device that stayed on an older version for weeks and then gets 2.0 must end up
// exactly like one that was on 2.0 all along (js/core/catchup.js, SCHEMA 2 and up).
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { log, READ, NOW, server, signedIn } from './fixtures/upgrade.mjs';

const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
globalThis.location = { hostname: 'brwilliams88.github.io' };
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
globalThis.fetch = server(log()); // before anything loads, so a test can never reach the real server
Date.now = () => NOW;

const store = await import('../js/core/store.js');
const sync = await import('../js/core/sync.js');
const C = await import('../js/core/catchup.js');
const { levelOf } = await import('../js/core/facts.js');
const { crystals, megaUnlocked } = await import('../js/core/megas.js');
const Q = await import('../js/core/quests.js');
const L = await import('../js/core/levels.js');
const left = JSON.parse(readFileSync(new URL('./fixtures/upgrade.json', import.meta.url), 'utf8'));

// Everything but this device's own bookkeeping.
const progress = (p) => { const { caughtUp, readTo, cut, snapped, updatedAt, outbox, ...rest } = JSON.parse(JSON.stringify(p)); return rest; };
async function run(start) {
  store.deleteProfile('pKai');
  if (start) store.putProfile(JSON.parse(JSON.stringify(start.profile)));
  store.setSyncState(start ? JSON.parse(JSON.stringify(start.sync)) : signedIn());
  assert.equal(await sync.syncNow(), true);
  return store.profileById('pKai');
}

test('the log has division answers, a missing-number answer, a Dividia gym win and a Mega, on both sides of the update', () => {
  const rows = log(), is = (f) => rows.filter(f).map((r) => r.seq);
  for (const f of [(r) => r.d.f === '42/6', (r) => r.d.q === 'miss']) { assert.ok(is(f).some((s) => s <= READ)); assert.ok(is(f).some((s) => s > READ)); }
  for (const f of [(r) => r.d.tb === 'd6', (r) => r.k === 'mega']) assert.ok(is(f).every((s) => s <= READ) && is(f).length === 1);
});

for (const v of ['1.2.3', '1.2.2']) test(`weeks on ${v}, then 2.0: the same as 2.0 all along`, async () => {
  assert.equal(JSON.stringify(left[v].profile.play).includes('"td"'), false, 'the older version did not count it');
  const always = progress(await run());
  const p = await run(left[v]);
  assert.deepEqual(progress(p), always);
  assert.deepEqual(p.caughtUp, { v: C.SCHEMA, k: C.KINDS });
  assert.equal(C.SCHEMA, 3);
  assert.equal(levelOf(p.facts['42/6']), 'gold');
  assert.equal(p.battles.champs.d6, 1);
  assert.equal(p.facts['6x7'].a, 25, 'missing-number answers count for the times table fact');
  assert.ok(megaUnlocked(p, 'octobuddy')); assert.equal(crystals(p), 0);
  assert.equal(L.buddyOf(p).id, 'slipocroc');
  assert.deepEqual(p.settings.divTables, ['d6', 'd7']);
  const td = Object.values(p.play).reduce((n, r) => n + Object.values(r.td || {}).reduce((s, x) => s + x[0], 0), 0);
  assert.equal(td, 80);
  // Syncing again, or catching up again, changes nothing.
  await sync.syncNow(); assert.deepEqual(progress(p), always);
  p.caughtUp.v = 1; await sync.syncNow(); assert.deepEqual(progress(p), always);
});

test('every reward 2.0 can give uses only gives that older versions understand', () => {
  const p = store.newProfile('Kai', 0);
  const gives = [...Q.milestones(p), ...Array.from({ length: 60 }, (_, i) => Q.questsFor(p, '2027-02-' + i)).flat().map((q) => ({ gives: q.reward }))].flatMap((m) => m.gives);
  for (const [kind] of gives) assert.ok(['b', 'i', 'x'].includes(kind));
  for (const m of Q.milestones(p)) if (/^d:/.test(m.key)) assert.equal(m.gives[0][0], 'i');
  for (const r of log()) if (r.k === 'prize') assert.ok(r.d.g.every(([k]) => k === 'i'));
});
