// One-device Times Two and Share Two play exactly as they did before two-device play:
// the same cards, catches, hits, events (and when), words and screens, for eight whole
// seeded games. The golden file was made on the old screens (fixtures/coop-play.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAMES, play } from './fixtures/coop-play.mjs';

const golden = JSON.parse(readFileSync(new URL('./fixtures/coop-golden.json', import.meta.url), 'utf8'));
for (const [name, opts] of Object.entries(GAMES)) {
  test(name, async () => {
    const was = golden[name], now = JSON.parse(JSON.stringify(await play(opts)));
    assert.deepEqual(now.says, was.says, 'the same cards in the same order');
    assert.deepEqual(now.host, was.host, 'the same events for the host, at the same times');
    assert.deepEqual(now.partner, was.partner, 'and for the partner');
    assert.deepEqual(now.shows, was.shows, 'the same cards and screens');
    assert.deepEqual(now, was);
  });
}
