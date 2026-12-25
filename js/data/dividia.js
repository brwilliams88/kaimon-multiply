// Dividia's people and what they say: the ten Gym Leaders, the rival and Papa's second
// gym. Names of regions, leaders and badges are in js/core/lands.js; how teams battle is
// in js/core/battle.js. The rival, Maxbetter, and the Honey Gym's leader,
// Seb-Bee, are brothers. Other leaders are stand-ins and may change.
// Everything here is short, kind and kid-readable. Losing is never sore.

// For each region: gym (its name), hello (before a battle), gift (handing over the
// badge), and scene (Times Two's Gym Rush: out = the two kids outside, in = inside with
// the leader L; {A} and {B} are the kids' names). Each leader slips in a tip.
export const DIV_GYMS = {
  d1: {
    gym: 'Lone Star Gym',
    hello: 'I’m Starkeeper Solo! One star, one gym. Divide by one and nothing changes. My Wholowl never loses count of its one star!',
    gift: 'Wow! You kept every number whole.',
    scene: { out: [['A', 'One star, one gym. This is it!'], ['B', 'Let’s go share out the ÷1s together!']], in: [['L', 'You came! Divide by 1 and the number stays the same. Did you know that?'], ['A', 'Now we do!'], ['L', 'Then let’s play!']] },
  },
  d2: {
    gym: 'Halfmoon Gym',
    hello: 'Ahoy! In my harbor, everything splits in half. Can you find each half?',
    gift: 'You split every wave right down the middle.',
    scene: { out: [['B', 'Look, half a moon!'], ['A', 'Then we’ll find the other half. Let’s go!']], in: [['L', 'Welcome aboard! I’m Luna. Dividing by 2 means finding half.'], ['B', 'Half for me, half for {A}.'], ['L', 'That’s the spirit. Set sail!']] },
  },
  d3: {
    gym: 'Clover Gym',
    hello: 'Howdy! I plant in threes and I share in threes. Ready to pick some answers?',
    gift: 'You picked every answer, three by three.',
    scene: { out: [['A', 'So many clovers!'], ['B', 'Three leaves each. The ÷3s must be here!']], in: [['L', 'Howdy, you two! For ÷3, ask yourself: 3 times what?'], ['A', '3 times what. Got it!'], ['L', 'Then let’s get growing!']] },
  },
  d4: {
    gym: 'Square Gym',
    hello: 'I cut every block into four equal parts. Measure twice, answer once!',
    gift: 'Solid work! Every answer was cut just right.',
    scene: { out: [['B', 'Everything here is square!'], ['A', 'Let’s go build some answers!']], in: [['L', 'Hard hats on! To divide by 4, find half, then find half again.'], ['B', 'Half and half again. Easy to carry!'], ['L', 'Then let’s get to work!']] },
  },
  d5: {
    gym: 'Highfive Gym',
    hello: 'High five! Now show me how you share by fives!',
    gift: 'High five! No, high ten! You earned it.',
    scene: { out: [['A', 'It’s warm up here!'], ['B', 'High five for luck?']], in: [['L', 'Chief Cinco here! Count by fives and count your fingers.'], ['A', 'Our hands are ready!'], ['L', 'Then let’s warm up!']] },
  },
  d6: {
    gym: 'Honey Gym',
    hello: 'BZZZZ! Bee fair! Six for everyone! Did Max send you? Tell him I’m better!',
    gift: 'BZZZZ! Sweet! You were fair to every bee. This badge is all yours!',
    scene: { out: [['B', 'Do you hear buzzing?'], ['A', 'That’s the Honey Gym. Let’s go!']], in: [['L', 'BZZZZ! I’m Seb-Bee! For ÷6, think 6 times what?'], ['B', 'Our times facts will help!'], ['L', 'Yes! Bee fair, bee fast! Let’s buzz!']] },
  },
  d7: {
    gym: 'Prism Gym',
    hello: 'Light splits into seven colors here. Can you split numbers by seven?',
    gift: 'You were bright in every color.',
    scene: { out: [['A', 'A rainbow in the ice!'], ['B', 'Seven colors for the ÷7s!']], in: [['L', 'Glide right in! I’m Iris. You know 7 times 6, so you know 42 ÷ 7.'], ['A', 'It’s the same family!'], ['L', 'Exactly. Now skate!']] },
  },
  d8: {
    gym: 'Anchor Gym',
    hello: 'Eight piers, eight crates, eight buttons on my coat. And wait until you see my Octobuddy: eight arms!',
    gift: 'Every crate landed on the right pier. Fine work!',
    scene: { out: [['B', 'I count eight piers.'], ['A', 'Me too. ÷8s, here we come!']], in: [['L', 'Welcome to the docks! For ÷8, find half, then half, then half.'], ['B', 'Half, half, half!'], ['L', 'Anchors up!']] },
  },
  d9: {
    gym: 'Cloud Gym',
    hello: 'You’re on cloud nine! Hold on tight, the ÷9s fly fast.',
    gift: 'You flew straight and true.',
    scene: { out: [['A', 'We’re standing on a cloud!'], ['B', 'Don’t look down. Look at the ÷9s!']], in: [['L', 'Pilot Nina here! In the 9s, the two digits add up to 9.'], ['A', '6 and 3 make 9. So 63 is a nine!'], ['L', 'Cleared for takeoff!']] },
  },
  d10: {
    gym: 'Countdown Gym',
    hello: 'Good evening! Ten, nine, eight... I do love a countdown. Shall we begin?',
    gift: 'Zero! And you are still standing. Splendid!',
    scene: { out: [['B', 'A castle full of clocks!'], ['A', 'It’s more funny than scary. Come on!']], in: [['L', 'Welcome! I am Count Tenn. To divide by 10, take the 0 off the end.'], ['B', 'Off it goes!'], ['L', 'Three, two, one... battle!']] },
  },
  dpapa: {
    gym: 'Papa’s Gym',
    scene: { out: [['A', 'Papa has a second gym?!'], ['B', 'Look at that truck. Let’s go!']], in: [['L', 'Welcome to the second location! Share? Team Papa does not share. Not even the snacks.'], ['A', 'Then we’ll split this battle two ways!'], ['L', 'Hey! That’s sharing! Get them, Halfzilla!']] },
  },
};

// The rival you met at the dock: he draws Kaimon, and he is better every time you meet.
// Battles come after 3, 6 and 9 Dividia badges.
// team: [species id, level, HP].
export const RIVAL_NAME = 'Maxbetter';
export const RIVAL = {
  3: { team: [['trefoal', 12, 50], ['slipocroc', 14, 60]], hello: 'Hey, it’s you from the ferry! I’m Maxbetter. I got better. Did you?', win: 'You were better today. I’ll be Maxbetter tomorrow! See you at six badges.', lose: 'That was close! You’re getting better too. Want to try again?' },
  6: { team: [['crescurl', 22, 50], ['hexabee', 24, 55], ['slipocroc', 26, 65]], hello: 'Six badges! Me too. My sketchbook is full of new Kaimon, and Slip-o-croc got even better!', win: 'You did it again! My little brother runs the Honey Gym. Don’t tell him I said he’s good.', lose: 'We’re both getting better. One more try?' },
  9: { team: [['cumulark', 32, 55], ['prismoose', 34, 60], ['slipocroc', 36, 75]], hello: 'Nine badges! I drew the great fire bird, and I saved my best battle for you. I got better. Did you?', win: 'You were better today. I’ll be Maxbetter tomorrow! Now go show Boss Papa how to share.', lose: 'What a battle! We both got better. Let’s go again!' },
};

export const PAPA2 = {
  stake: 'The big finale',
  hello: 'Welcome to the last workout! Two halves, one Final rep. And I do NOT share snacks.',
};
