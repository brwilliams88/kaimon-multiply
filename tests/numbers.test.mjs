// HARD RULE (Blair, Dec 27, 2026): once a Kaimon has its Kaidex number, it never changes.
// Things in the real world carry these numbers (his 3D prints, for one). A new Kaimon always
// goes at the very end. When one ships, add its id to the end of this list. Never edit,
// reorder or remove anything already here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIES } from '../js/data/creatures.js';

const LOCKED = `
  kaimo kaizen kaizenith kaiko kaiflare kaiblaze kipbun kiplume kipstar mossfawn
  fernbuck elderoak unibud puddlepup wavehound tsunamastiff twinfin duoshark kindlekid cinderam
  triblaze coalbit magmaw zippit gustwing quadrastorm nimbaa voltfoal thundermare stormstallion
  fivolt pentavolt gemmo quartzadillo hexaguard glimmole flurrypup rimewolf blizzardfang snoozle
  yetitan bolty gearpus octomech arachnut kittnyx duskprowl ninefang lumoth moonmonarch
  twinklesaur meteorex supernovasaur saturnail multiplix aurorix hundragon papazilla slipocroc octobuddy
  splitten pairpurr wholet wholowl twinklesaur-d halfin crescurl mooncleave puddlepup-d trefoal
  cloverstride equalope unibud-d cubbit blockbear quarrilla gemmo-d palmit fivecko highfiver
  sliceratops kindlekid-d buzzlet hexabee queenvolt huedrop prismoose flurrypup-d rivlet clampion
  puffinch cumulark nimbusoar zippit-d tickit tockbat midknight kittnyx-d xybuddy dividix
  bridgeon mossyshark glitcher halfzilla scarasix cometen sevenguin anchorgi mythic kairos
  fry crunchfry rockodile
`.trim().split(/\s+/);

test('no Kaidex number has ever changed', () => {
  assert.equal(LOCKED.length >= 110, true);
  LOCKED.forEach((id, i) => assert.equal(SPECIES.find((s) => s.id === id)?.num, i + 1, `${id} is #${i + 1} forever`));
});

test('every Kaimon in the game has its number locked here', () => {
  assert.deepEqual(SPECIES.map((s) => s.id), LOCKED);
});
