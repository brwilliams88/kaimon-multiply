// The ride over the map to the Isle of X: foam behind Bridgeon, spray at its chest, lines of
// speed, and mist that closes in as it gets there. map.js calls it as the ride starts:
//   const fx = rideFx(stage, rider);   ...when the ride ends or is skipped: fx.end();
// The full trip over the evening sea is voyage() in isleFx.js, on the island's own screen.
import { field, spotIn } from './isleFx.js';
import { reducedMotion } from './dom.js';

export function rideFx(stage, rider, ms = 1500) {
  if (!stage || !rider || reducedMotion()) return { end() {} };
  const veil = document.createElement('div');
  veil.className = 'rfx'; veil.setAttribute('aria-hidden', 'true');
  veil.style.setProperty('--ms', `${ms}ms`);
  veil.innerHTML = Array.from({ length: 6 }, (_, i) => `<i style="top:${12 + ((i * 41) % 78)}%;--d:${(i * 0.13) % 0.5}s"></i>`).join('');
  stage.append(veil);
  const f = field(veil, { kind: 'none', cls: 'ifx-top' });
  let last = null;
  const timer = setInterval(() => {
    const s = spotIn(rider, veil), dx = last ? s.x - last.x : 1;
    last = s;
    if (+getComputedStyle(rider).opacity < 0.4) return;
    const side = dx < 0 ? -1 : 1, y = s.y + s.h * 0.3;
    f.burst(s.x + side * s.w * 0.4, y, { n: 5, speed: s.w * 0.35, up: s.w * 0.4, g: s.w * 1.7, r: [2, 5], life: [0.25, 0.5], tints: ['foam.drop'], drag: 0.4 });
    f.burst(s.x - side * s.w * 0.36, y, { n: 4, speed: s.w * 0.16, up: 0, g: 0, r: [3, 7], life: [0.5, 0.95], tints: ['foam.drop'], drag: 2.4 }); // the wake stays on the water
  }, 70);
  return { end() { clearInterval(timer); f.stop(); veil.remove(); } };
}
