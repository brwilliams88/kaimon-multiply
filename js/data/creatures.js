// Kaimon species, regions and types. Shared "Kaimon core" data: future subject
// packs (Divide, etc.) reuse this file. Numbers are Kaidex numbers.

// Type keys (leaf, spark, stone, frost, metal...) are saved data and never change.
// Only the names players see do: Grass, Electric, Rock, Ice, Steel (Nov 15, 2026).
export const TYPES = {
  dragon: { name: 'Dragon', color: '#2BB3A3', ink: '#0E5E55', light: '#D5F4F0' },
  leaf:   { name: 'Grass',   color: '#3FA34D', ink: '#1E5E28', light: '#DDF3E0' },
  water:  { name: 'Water',  color: '#2D7FF9', ink: '#123F8C', light: '#DCEBFF' },
  fire:   { name: 'Fire',   color: '#E8492A', ink: '#7A1E0C', light: '#FFE1D8' },
  wind:   { name: 'Flying',   color: '#59C3C3', ink: '#1F6363', light: '#DDF5F5' },
  spark:  { name: 'Electric',  color: '#F2B705', ink: '#6B5000', light: '#FFF3C4' },
  stone:  { name: 'Rock',  color: '#9C6B3F', ink: '#4D3216', light: '#F1E4D6' },
  frost:  { name: 'Ice',  color: '#7FD4F5', ink: '#1B5C78', light: '#E0F5FD' },
  metal:  { name: 'Steel',  color: '#7A869A', ink: '#333B48', light: '#E4E8EF' },
  shadow: { name: 'Shadow', color: '#5B3F99', ink: '#2A1A4D', light: '#E9E1F7' },
  cosmic: { name: 'Cosmic', color: '#2E3C8F', ink: '#121A45', light: '#DEE2F7' },
  legend: { name: 'Legendary', color: '#F2B705', ink: '#5C3B00', light: '#FFF1C2' },
  papa:   { name: 'Papa', color: '#2B2B33', ink: '#111111', light: '#F3D6DA' },
  mythic: { name: 'Mythic', color: '#FF6B9A', ink: '#5C1030', light: '#FFE0EC' },
};

// One region per times table. `champion` is the region's Gym Leader (field name kept for saved data).
export const REGIONS = [
  { table: 1,  name: 'Mossy Meadow',    type: 'leaf',   badge: 'Sprout Badge', champion: 'Little Leader Nozomi' },
  { table: 2,  name: 'Tidepool Bay',    type: 'water',  badge: 'Wave Badge',   champion: 'Captain Tide' },
  { table: 3,  name: 'Ember Canyon',    type: 'fire',   badge: 'Ember Badge',  champion: 'Blaze' },
  { table: 4,  name: 'Skyhigh Cliffs',  type: 'wind',   badge: 'Gust Badge',   champion: 'Skye' },
  { table: 5,  name: 'Thunder Plains',  type: 'spark',  badge: 'Bolt Badge',   champion: 'Volt' },
  { table: 6,  name: 'Crystal Caves',   type: 'stone',  badge: 'Gem Badge',    champion: 'Professor Quartz' },
  { table: 7,  name: 'Frostpeak',       type: 'frost',  badge: 'Frost Badge',  champion: 'Coach Glacier' },
  { table: 8,  name: 'Gearworks',       type: 'metal',  badge: 'Gear Badge',   champion: 'Gizmo' },
  { table: 9,  name: 'Moonlit Woods',   type: 'shadow', badge: 'Moon Badge',   champion: 'Nyx' },
  { table: 10, name: 'Starfall Summit', type: 'cosmic', badge: 'Star Badge',   champion: 'Commander Nova' },
];

// [name, type or [type, type], region, line, stage, desc, mega?, extra?]
// region: a table number, a Dividia region key ('d7'), 0 for starters, or 'gift',
// 'legend', 'papa' or 'mythic'. Kaidex numbers are assigned in order and NEVER change once a
// Kaimon is out: a new one always goes at the very end, after Kairos and whoever came next
// (tests/numbers.test.mjs locks them).
// extra: any of the fields listed at SPECIES below.
const RAW = [
  ['Kaizo', 'dragon', 0, 'kaimo', 1, 'A round baby dragon with stubby wings and a gold gem on its forehead. The face of every Kaimon game.'],
  ['Kaizen', 'dragon', 0, 'kaimo', 2, 'Its wings have grown strong enough to glide. The gem glows brighter with every fact you learn.'],
  ['Kaizenith', 'dragon', 0, 'kaimo', 3, 'A mighty dragon whose gem shines like a star. Kaizen means always getting better.', ['Mega Kaizenith', 'Its gem splits into a crown of light and its wings span the whole sky.']],
  ['Kaiko', 'fire', 0, 'kaiko', 1, 'A fluffy baby firebird with a flame crest and a gem on its forehead.'],
  ['Kaiflare', 'fire', 0, 'kaiko', 2, 'Its crest burns brighter when it is proud of you.'],
  ['Kaiblaze', 'fire', 0, 'kaiko', 3, 'A huge blazing bird that leaves a trail of sparks across the sky.', ['Mega Kaiblaze', 'Its whole body turns to golden flame.']],
  ['Kipbun', 'leaf', 0, 'kipbun', 1, 'A soft little bunny with glowing gems on the tips of its ears.'],
  ['Kiplume', 'leaf', 0, 'kipbun', 2, 'Its ears have grown into long leafy plumes that catch the wind.'],
  ['Kipstar', 'leaf', 0, 'kipbun', 3, 'A swift guardian bunny crowned with a ring of star-shaped leaves.', ['Mega Kipstar', 'Every leaf on it glows like a tiny star.']],

  ['Mossfawn', 'leaf', 1, 'mossfawn', 1, 'A spotted fawn with tiny clover sprouts for antlers.'],
  ['Fernbuck', 'leaf', 1, 'mossfawn', 2, 'Fern antlers and a leafy mane. Fast as wind through tall grass.'],
  ['Elderoak', 'leaf', 1, 'mossfawn', 3, 'A towering stag with a whole tree growing from its antlers.', ['Mega Elderoak', 'Its antler tree bursts into glowing blossoms and the ground grows wherever it walks.']],
  ['Unibud', 'leaf', 1, 'unibud', 1, 'A flower bud with one big eye. It blooms when it is happy.'],

  ['Puddlepup', 'water', 2, 'puddlepup', 1, 'A puppy with fin ears that jumps in every puddle.'],
  ['Wavehound', 'water', 2, 'puddlepup', 2, 'Surfs the waves, steering with a rudder tail.'],
  ['Tsunamastiff', 'water', 2, 'puddlepup', 3, 'A giant sea dog with a mane of crashing surf.'],
  ['Twinfin', 'water', 2, 'twinfin', 1, 'Two tiny fish that always swim as a pair.'],
  ['Duoshark', 'water', 2, 'twinfin', 2, 'A two-headed shark. Both heads always agree.'],

  ['Kindlekid', 'fire', 3, 'kindlekid', 1, 'A baby goat with glowing ember nubs for horns.'],
  ['Cinderam', 'fire', 3, 'kindlekid', 2, 'A ram whose curled horns smolder and smoke.'],
  ['Triblaze', 'fire', 3, 'kindlekid', 3, 'A titan ram with three blazing horns. Three, like the 3s.', ['Mega Triblaze', 'Its three horns join into one crown of blue fire.']],
  ['Coalbit', 'fire', 3, 'coalbit', 1, 'A lump of coal with stubby feet and a warm smile.'],
  ['Magmaw', 'fire', 3, 'coalbit', 2, 'A lava-rock crocodile with a glowing jaw.'],

  ['Zippit', 'wind', 4, 'zippit', 1, 'A thumb-sized dragonfly with four shimmering wings.'],
  ['Gustwing', 'wind', 4, 'zippit', 2, 'Flies so fast it leaves little whirlwinds behind.'],
  ['Quadrastorm', 'wind', 4, 'zippit', 3, 'A giant dragonfly whose four wings spin up tornadoes.'],
  ['Nimbaa', 'wind', 4, 'nimbaa', 1, 'A fluffy sheep that floats around like a cloud.'],

  ['Voltfoal', 'spark', 5, 'voltfoal', 1, 'A foal with a zigzag lightning mane.'],
  ['Thundermare', 'spark', 5, 'voltfoal', 2, 'Every step of its hooves cracks like thunder.'],
  ['Stormstallion', 'spark', 5, 'voltfoal', 3, 'A storm-cloud stallion that gallops across the sky.'],
  ['Fivolt', 'spark', 5, 'fivolt', 1, 'A five-armed starfish that gives zappy high fives.'],
  ['Pentavolt', 'spark', 5, 'fivolt', 2, 'A huge star that charges all five arms at once.'],

  ['Gemmo', 'stone', 6, 'gemmo', 1, 'A baby armadillo that rolls up into a shiny gem ball.'],
  ['Quartzadillo', 'stone', 6, 'gemmo', 2, 'Armor plates made of glowing quartz.'],
  ['Hexaguard', 'stone', 6, 'gemmo', 3, 'A fortress armadillo covered in six-sided crystal plates. Six, like the 6s.'],
  ['Glimmole', 'stone', 6, 'glimmole', 1, 'A mole wearing crystal goggles, always digging for treasure.'],

  ['Flurrypup', 'frost', 7, 'flurrypup', 1, 'A wolf pup with a snowflake mark on its forehead.'],
  ['Rimewolf', 'frost', 7, 'flurrypup', 2, 'Frost spreads across the ground wherever it steps.'],
  ['Blizzardfang', 'frost', 7, 'flurrypup', 3, 'An alpha wolf with ice-crystal fangs. Its howl calls up blizzards.', ['Mega Blizzardfang', 'Armored in living glacier ice, with a mane of swirling snow.']],
  ['Snoozle', 'frost', 7, 'snoozle', 1, 'A sleepy baby yeti that never lets go of its snowball.'],
  ['Yetitan', 'frost', 7, 'snoozle', 2, 'A mountain-sized yeti that throws avalanches.'],

  ['Bolty', 'metal', 8, 'bolty', 1, 'A wind-up robot octopus with eight tiny bolt arms.'],
  ['Gearpus', 'metal', 8, 'bolty', 2, 'Gears spin inside its arms. It can build anything.'],
  ['Octomech', 'metal', 8, 'bolty', 3, 'A giant octopus mech with eight power arms. Eight, like the 8s.', ['Mega Octomech', 'Eight arms become eight jet engines. It can fly.']],
  ['Arachnut', 'metal', 8, 'arachnut', 1, 'A friendly spider built from nuts and bolts.'],

  ['Kittnyx', 'shadow', 9, 'kittnyx', 1, 'A shadow kitten with glowing moon eyes.'],
  ['Duskprowl', 'shadow', 9, 'kittnyx', 2, 'A panther that melts into shadows and reappears behind you.'],
  ['Ninefang', 'shadow', 9, 'kittnyx', 3, 'A shadow panther with nine glowing stripes, one for each of its nine lives.'],
  ['Lumoth', 'shadow', 9, 'lumoth', 1, 'A tiny moth that glows like a nightlight.'],
  ['Moonmonarch', 'shadow', 9, 'lumoth', 2, 'A giant moth whose wings show the whole night sky.'],

  ['Twinklesaur', 'cosmic', 10, 'twinklesaur', 1, 'A baby dinosaur with star-shaped spots.'],
  ['Meteorex', 'cosmic', 10, 'twinklesaur', 2, 'A T. rex made of glowing meteor rock.'],
  ['Supernovasaur', 'cosmic', 10, 'twinklesaur', 3, 'A cosmic dinosaur that roars out shooting stars.', ['Mega Supernovasaur', 'Its body becomes a swirling galaxy, with planets orbiting its tail.']],
  ['Saturnail', 'cosmic', 10, 'saturnail', 1, 'A snail whose shell is a tiny ringed planet.'],

  ['Multiplix', 'legend', 'legend', 'multiplix', 1, 'A crystal beast that splits into copies of itself. The more you multiply, the more there are.'],
  ['Aurorix', 'legend', 'legend', 'aurorix', 1, 'A sky serpent made of northern lights that only appears on clear nights over Frostpeak.'],
  ['Hundragon', 'legend', 'legend', 'hundragon', 1, 'A dragon with exactly 100 glowing scales, one for every fact.'],
  ['Papazilla', 'papa', 'papa', 'papazilla', 1, 'Boss Papa\u2019s grumpy partner, in a matching black trucker hat. Big, loud, and secretly a softie.'],
  // ---- new in 2.0 ----
  ['Slip-o-croc', ['leaf', 'dragon'], 1, 'slipocroc', 1, 'A mossy crocodile that slides down the meadow river on its belly. Its eyes peek out long before it lets you near.', null,
    { id: 'slipocroc', rarity: 'rare', minBuddy: 30, arrive: 28, wildOnly: true, sketch: 'slipocroc', sketchWide: true, drawnBy: 'Maxwell' }],
  ['Octobuddy', 'metal', 8, 'octobuddy', 1, 'A small helper robot with gear eyes and eight handy arms. It fixes things and waves hello with all of them.',
    ['Mega Octobuddy', 'Every arm becomes a different tool, and the little lock on its head pops open with a click.'], { wildOnly: true, sketch: 'octobuddy', sketchMega: true, drawnBy: 'Sebby' }],

  // ---- Dividia ----
  // Gift
  ['Splitten', 'spark', 'gift', 'splitten', 1, 'A kitten that splits into two smaller kittens when it is surprised. Both halves purr.', null, { land: 'div' }],
  ['Pairpurr', 'spark', 'gift', 'splitten', 2, 'Two sleek cats that move as one. Share a treat with one and both say thanks.', null, { land: 'div' }],

  // d1 Lonestar Dunes (cosmic)
  ['Wholet', 'cosmic', 'd1', 'wholet', 1, 'A round little owlet. Divide it by one and it stays exactly the same.'],
  ['Wholowl', 'cosmic', 'd1', 'wholet', 2, 'It watches the one star over the dunes all night and never loses count.'],
  ['Dune Twinklesaur', ['cosmic', 'stone'], 'd1', 'twinklesaur-d', 1, 'A sand-colored Twinklesaur with just one star, on its tail, instead of many.', null, { id: 'twinklesaur-d', variantOf: 'twinklesaur' }],

  // d2 Halfmoon Harbor (water)
  ['Halfin', 'water', 'd2', 'halfin', 1, 'A little fish shaped like a half moon. Two of them make a full one.'],
  ['Crescurl', 'water', 'd2', 'halfin', 2, 'It curls into a crescent and rides the harbor waves like a surfboard.'],
  ['Mooncleave', 'water', 'd2', 'halfin', 3, 'A gentle whale that parts the sea into two equal halves as it swims.', ['Mega Mooncleave', 'The whole tide follows it, half to the left and half to the right.']],
  ['Harbor Puddlepup', 'water', 'd2', 'puddlepup-d', 1, 'A Puddlepup in sailor colors with a crescent tail. It shares every stick it finds.', null, { id: 'puddlepup-d', variantOf: 'puddlepup' }],

  // d3 Clover Fields (leaf)
  ['Trefoal', 'leaf', 'd3', 'trefoal', 1, 'A foal with a three-leaf clover for a mane. It trots in threes.'],
  ['Cloverstride', 'leaf', 'd3', 'trefoal', 2, 'Every step it takes leaves three clovers behind.'],
  ['Equalope', 'leaf', 'd3', 'equalope', 1, 'An antelope with antlers shaped like an equals sign. It never takes more than its share.'],
  ['Clover Unibud', 'leaf', 'd3', 'unibud-d', 1, 'A Unibud with three petals. It blooms a third at a time.', null, { id: 'unibud-d', variantOf: 'unibud' }],

  // d4 Foursquare Quarry (stone)
  ['Cubbit', 'stone', 'd4', 'cubbit', 1, 'A square little rock cub. It stacks itself into towers of four.'],
  ['Blockbear', 'stone', 'd4', 'cubbit', 2, 'Its paws are perfect cubes. It breaks big boulders into equal blocks.'],
  ['Quarrilla', 'stone', 'd4', 'cubbit', 3, 'A quarry giant with four square fists. It shares the heavy lifting.'],
  ['Quarry Gemmo', 'stone', 'd4', 'gemmo-d', 1, 'A Gemmo with four square gems: two on top and two down its back.', null, { id: 'gemmo-d', variantOf: 'gemmo' }],

  // d5 Highfive Volcano (fire)
  ['Palmit', 'fire', 'd5', 'palmit', 1, 'A tiny lava gecko with big warm hands. It waves at everyone.'],
  ['Fivecko', 'fire', 'd5', 'palmit', 2, 'Five fingers, five toes, five stripes. It climbs the volcano five rocks at a time.'],
  ['Highfiver', 'fire', 'd5', 'palmit', 3, 'Its high five makes a ring of sparks. It gives one for every right answer.'],
  ['Sliceratops', ['fire', 'stone'], 'd5', 'sliceratops', 1, 'Its frill looks like a fresh pizza, baked by the volcano. It always cuts fair slices.'],
  ['Volcano Kindlekid', ['fire', 'stone'], 'd5', 'kindlekid-d', 1, 'A Kindlekid with five little flames instead of one.', null, { id: 'kindlekid-d', variantOf: 'kindlekid' }],

  // d6 Honeycomb Hollow (spark)
  ['Buzzlet', 'spark', 'd6', 'buzzlet', 1, 'A fuzzy bee that hums with static. It carries one drop of honey at a time.'],
  ['Hexabee', 'spark', 'd6', 'buzzlet', 2, 'It builds six-sided rooms and shares them out, six bees to a comb.'],
  ['Queenvolt', 'spark', 'd6', 'buzzlet', 3, 'The queen of the hollow. Her crown crackles and every bee gets an equal share.', ['Mega Queenvolt', 'Her hive floats behind her like six glowing shields.']],

  // d7 Rainbow Falls (frost)
  ['Huedrop', 'frost', 'd7', 'huedrop', 1, 'A frozen water drop with seven tiny colors inside.'],
  ['Prismoose', 'frost', 'd7', 'huedrop', 2, 'Its icy antlers split sunlight into seven colors over the falls.'],
  ['Falls Flurrypup', 'frost', 'd7', 'flurrypup-d', 1, 'A Flurrypup with a seven-color scarf of frost.', null, { id: 'flurrypup-d', variantOf: 'flurrypup' }],

  // d8 Octo Docks (metal)
  ['Rivlet', 'metal', 'd8', 'rivlet', 1, 'A hermit crab that lives in a shiny rivet. It keeps the docks bolted tight.'],
  ['Clampion', 'metal', 'd8', 'rivlet', 2, 'Its big clamp claws can lift a crate and split the load between eight piers.'],

  // d9 Cloud Nine (wind)
  ['Puffinch', 'wind', 'd9', 'puffinch', 1, 'A puffy little finch that looks like a bit of cloud with a beak.'],
  ['Cumulark', 'wind', 'd9', 'puffinch', 2, 'It sings from the top of the tallest cloud and counts the islands below.'],
  ['Nimbusoar', 'wind', 'd9', 'puffinch', 3, 'A great cloud bird. Nine tail feathers trail behind it like streamers.'],
  ['Cloud Zippit', 'wind', 'd9', 'zippit-d', 1, 'A Zippit as soft and white as the clouds it naps on.', null, { id: 'zippit-d', variantOf: 'zippit' }],

  // d10 Countdown Castle (shadow)
  ['Tickit', 'shadow', 'd10', 'tickit', 1, 'A tiny bat with a ticking heart. It counts down before every swoop.'],
  ['Tockbat', 'shadow', 'd10', 'tickit', 2, 'Its wings swing like the hands of a clock. Ten, nine, eight...'],
  ['Midknight', ['shadow', 'metal'], 'd10', 'tickit', 3, 'A friendly bat knight whose shield is a clock. At zero it cheers, never scares.', ['Mega Midknight', 'Ten clock shields circle it, each counting down to a hug.']],
  ['Castle Kittnyx', 'shadow', 'd10', 'kittnyx-d', 1, 'A Kittnyx with ten bright stars on its tail, one for each tower.', null, { id: 'kittnyx-d', variantOf: 'kittnyx' }],

  // Legendaries (land div)
  ['XYbuddy', ['fire', 'wind'], 'legend', 'xybuddy', 1, 'The great fire bird from the drawings. They say a Mega Kaiblaze once flew across the sea and became the first one.', null,
    { land: 'div', sketch: 'xybuddy', drawnBy: 'Maxwell' }],
  ['Dividix', 'legend', 'legend', 'dividix', 1, 'The twin of Multiplix. It shared one island into ten fair pieces so every Kaimon had a home.', null, { land: 'div' }],
  ['Bridgeon', 'legend', 'legend', 'bridgeon', 1, 'A long, calm serpent that became the first bridge. It holds the islands together.', null, { land: 'div' }],
  // The two Kai drew for 2.0. Mossyshark is met at sea (js/core/mossy.js), Glitcher in
  // practice, in either land (js/core/glitcher.js).
  ['Mossyshark', ['water', 'leaf'], 'legend', 'mossyshark', 1, 'A shark so old that an island grew on its back. A whole tiny village rides along.', null, { land: 'div', sketch: 'mossyshark', drawnBy: 'Kai' }],
  ['Glitcher', ['shadow', 'spark'], 'legend', 'glitcher', 1, 'Is he here? Is he there? One arm is a question mark, and he never tells you the answer. You have to work it out.', null, { land: 'div', sketch: 'glitcher', drawnBy: 'Kai', move: 'Glitch Blast', rareTag: 'Very rare' }],

  // Team Papa in Dividia
  ['Halfzilla', 'papa', 'papa', 'halfzilla', 1, 'Papazilla\u2019s cousin from the second gym. Beat it and it splits into two half-size Halfzillas, then four. It hates sharing snacks.', null, { land: 'div' }],

  // ---- the last four, so the Kaidex is a round 110 ----
  // Swap candidates: Scarasix (Multara) and Anchorgi (Dividia). If the family sends its own
  // drawings before 2.0 goes out, those Kaimon take these two places (id, name and all). Once
  // 2.0 is out, players may own them, so both stay and new drawings get the next numbers.
  ['Scarasix', 'stone', 6, 'scarasix', 1, 'A crystal beetle with six sparkly legs. When four of them dance, that is 24 tapping feet.', null, { wildOnly: true }], // swap candidate
  ['Cometen', 'cosmic', 10, 'cometen', 1, 'A little space lemur whose tail curls into a big round zero. In the 10s, that zero always hops on the end.', null, { wildOnly: true }],
  ['Sevenguin', 'frost', 'd7', 'sevenguin', 1, 'A neat little penguin. It shares 21 fish across the week, so every day gets three.'],
  ['Anchorgi', 'metal', 'd8', 'anchorgi', 1, 'A sturdy steel corgi that guards the docks. It splits 24 biscuits 8 ways and never drops a crumb.'], // swap candidate

  // ---- the end of 2.0: Kairo #109 and Kairos #110. New Kaimon go below them ----
  ['Kairo', 'mythic', 'mythic', 'mythic', 1, 'Nobody had ever caught it. Some say it was dreamed up by a trainer named Kai, and that it flew around until Kai was ready.', null, { sketch: 'mythic', drawnBy: 'Kai' }],
  ['Kairos', 'mythic', 'mythic', 'mythic', 2, 'Kairo, all grown up. It came back from the future to keep training with Kai. Its wings hold every fact Kai ever learned.', null, { sketch: 'kairos', drawnBy: 'Kai' }],

  // ---- new in 2.4: drawn by Kai on Dec 27, 2026 (js/core/fry.js) ----
  ['Fry', ['fire', 'dragon'], 'legend', 'fry', 1, 'A sea dragon that shoots french fries out of its mouth. Four more grow on the tip of its tail, and it is always losing them.', null,
    { land: 'div', sketch: 'fry', drawnBy: 'Kai', move: 'Burning Fries', shot: 'fry', cardHP: 550, cardHit: 60 }],
  ['Crunchfry', ['fire', 'dragon'], 'legend', 'fry', 2, 'Somebody told Fry \u201cWell done!\u201d and it took that very seriously. Now every fry is dark, salty and extra crunchy.', null,
    { land: 'div', ideaBy: 'Kai', move: 'Extra Crispy', shot: 'crunchfry', cardHP: 850, cardHit: 90 }],

  // ---- new in 2.4.1: drawn by Maxwell on Dec 31, 2026 (js/core/rock.js) ----
  ['Rock-o-dile', 'stone', 'legend', 'slipocroc', 2, 'Slip-o-croc, all grown up. Its leaves turned to stone, and six stone blades follow it everywhere it goes.', null,
    { id: 'rockodile', land: 'div', sketch: 'rockodile', sketchWide: true, drawnBy: 'Maxwell', move: 'Four Square Slam' }],
];

// Species ids come from the original names and must never change: saves, the Kaidex
// and family sync are keyed by them. A renamed Kaimon keeps its old id here.
const KEEP_ID = { Kaizo: 'kaimo', Kairo: 'mythic' };
// Pictures are named by the number a Kaimon had when they were drawn, and are never
// renamed: Kairo and Kairos keep theirs though their Kaidex numbers move up.
const KEEP_ART = { Kairo: '059', Kairos: '060' };
// Fields every species has:
//   num, name, id, region, line, stage, stages, desc, rarity, evolveAt, mega ({ name, desc } or null)
//   types   1 or 2 type keys; `type` is always types[0], the one it attacks with
//   land    'mul' (Multara) or 'div' (Dividia)
//   art     its picture's file name: assets/kaimon/<art>.webp (js/core/art.js)
// And some have:
//   variantOf  the id of the Kaimon it is a Dividian form of
//   drawnBy    the first name of the kid who drew it, for the back of its card
//   ideaBy     the kid who thought it up, when there is no drawing of it
//   sketch     the original drawing: assets/sketches/<sketch>.webp. Only once that
//              artist's grown-up has said the picture may be used.
//   sketchMega the drawing is of its Mega form, so the drawing always shows with that
//              picture and name (drawnName and drawnArt in js/ui/holo.js)
//   sketchWide the drawing is wider than tall: its family goes under it, not beside it
//   minBuddy   can only be caught once your Buddy is this level (it may be seen before)
//   arrive     about the level it arrives at
//   move       the name of its own special move (battle.js moveName)
//   shot       it shoots this in battle (js/ui/shot.js), in place of its type's picture
//   cardHP, cardHit   the numbers its artist gave it. Only for show, on its Kaidex page
//   rareTag    what its card says for rarity, in place of the usual word
//   wildOnly   met in the wild; only on another trainer's team when that team is written by hand
export const SPECIES = RAW.map(([name, type, region, line, stage, desc, mega, extra = {}], i) => {
  const types = [].concat(type);
  const num = i + 1, id = extra.id || KEEP_ID[name] || name.toLowerCase();
  return {
    num, name, type: types[0], types, region, line, stage, desc, id,
    land: /^d\d/.test(region) ? 'div' : 'mul',
    art: KEEP_ART[name] || (num <= 58 ? String(num).padStart(3, '0') : id),
    mega: mega ? { name: mega[0], desc: mega[1] } : null,
    ...extra,
  };
});

// Stage count per line, and rarity per species.
const lineSize = {};
for (const s of SPECIES) lineSize[s.line] = Math.max(lineSize[s.line] || 0, s.stage);
for (const s of SPECIES) {
  s.stages = lineSize[s.line];
  if (s.rarity) continue; // set by hand above
  if (s.region === 'legend' || s.region === 'papa') s.rarity = 'legendary';
  else if (s.region === 'mythic') s.rarity = 'mythic';
  else if (s.stages === 1) s.rarity = 'uncommon';
  else s.rarity = ['common', 'uncommon', 'rare'][s.stage - 1];
}

// Evolve levels per family line: [stage 1 to 2, stage 2 to 3]. Every Kaimon has
// its own level (js/core/levels.js) and evolves when it reaches its line's level.
// Starters keep Lv 10 and Lv 20. Regions get a little later as the tables get harder.
// Kairo becomes Kairos by time, not by level (a year after it is caught).
export const EVOLVE = {
  kaimo: [10, 20], kaiko: [10, 20], kipbun: [10, 20],
  mossfawn: [10, 22], puddlepup: [10, 23], twinfin: [12], kindlekid: [11, 24], coalbit: [13],
  zippit: [11, 25], voltfoal: [12, 25], fivolt: [14], gemmo: [12, 26], flurrypup: [13, 26], snoozle: [15],
  splitten: [16], wholet: [12], halfin: [10, 23], trefoal: [12], cubbit: [11, 25], palmit: [12, 25], buzzlet: [12, 26],
  huedrop: [14], rivlet: [14], puffinch: [13, 27], tickit: [14, 28],
  bolty: [13, 27], kittnyx: [14, 28], lumoth: [16], twinklesaur: [14, 28],
  fry: [30], slipocroc: [34],
};
for (const s of SPECIES) s.evolveAt = s.stage < s.stages ? EVOLVE[s.line]?.[s.stage - 1] ?? null : null;

export const byNum = (n) => SPECIES.find((s) => s.num === n);
export const byId = (id) => SPECIES.find((s) => s.id === id);
// Multara only. For any land, use regionByKey in js/core/lands.js.
export const regionOf = (table) => REGIONS.find((r) => r.table === table);
export const lineOf = (s) => SPECIES.filter((x) => x.line === s.line).sort((a, b) => a.stage - b.stage);
export const MYTHIC_ID = 'mythic';
export const MYTHIC_NUM = SPECIES.find((s) => s.id === 'mythic').num;
// Kairo's future form. Hidden from the Kaidex until a trainer first spots it.
export const FUTURE_ID = 'kairos';
export const STARTERS = ['kaimo', 'kaiko', 'kipbun'];
