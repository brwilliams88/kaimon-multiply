// Trainer art: anime portraits for Gym Leaders, Team Papa and Boss Papa.
// trainerArt() is the round face crop used in chips and lists; trainerFull() is the
// full-body pose for intros and results.
import { trainerKey, trainerFace, trainerBody } from '../core/assets.js';
import { DIV_GYMS } from '../data/dividia.js';
import { trainerImg, trainerLook } from './avatars.js';

// opp.art: an opponent with no trainer (a Hundred Tower guardian) draws itself.
export const trainerArt = (opp) => opp.art ? opp.art('face') : trainerFace(trainerKey(opp)); // Hundred Tower hook
export const trainerFull = (opp, pose = 'base') => opp.art ? opp.art(pose) : trainerBody(trainerKey(opp), pose); // Hundred Tower hook
// The player's own trainer in a result: their look, cheering or a little down.
export const playerArt = (p, pose = 'base') => trainerImg(trainerLook(p), pose, 'player-body');

// Short intro lines for the Gym Leaders. Team Papa and Boss Papa use dad jokes.
export const CHAMP_LINES = {
  ...Object.fromEntries(Object.entries(DIV_GYMS).map(([k, g]) => [k, g.hello])), // Dividia (js/data/dividia.js)
  1: "I'm the Little Leader! I'm small, but my ones are mighty!",
  2: "Ahoy! Everything comes in twos at Tidepool Bay. Let's double up!",
  3: "Ember Canyon burns hot. Can your threes keep up?",
  4: "Up here, the fours fly fast. Hang on tight!",
  5: "Fives are as quick as lightning. Ready for a zap?",
  6: "Every crystal in my cave has six sides. Let's see how sharp you are!",
  7: "The sevens are the iciest table of all. Bundle up!",
  8: "Eight arms, eight gears, eights all day. Let's build a win!",
  9: "In the Moonlit Woods, the nines hide in the shadows. Can you find them?",
  10: "Welcome to the top of the sky. Tens are the last step. Show me everything!",
};
