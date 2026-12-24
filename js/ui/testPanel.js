// Grown-ups on a private test copy: ready-made trainers, and a way to get past the
// cave's one-door-a-day wait. previewPanel.js loads this; the real game never does.
import { IS_PREVIEW, dayOffset, setDayOffset } from '../core/env.js';
import { TEST_TRAINERS, addTestTrainer } from '../core/testTrainers.js';
import { toast } from './dom.js';
import { noteAsked } from './feedback.js';

export function testPanel(box, go, onDone) {
  if (!IS_PREVIEW) return;
  const draw = () => {
    const n = dayOffset();
    const btn = 'class="btn-chunky btn-sm" type="button" style="width:100%;margin-bottom:10px"';
    box.innerHTML = `<h2>Test trainers</h2>
      <p class="note">Adds a ready-made trainer to this device and switches to it. Your other trainers stay. Adding one again starts that one over, and goes back to today.</p>
      ${TEST_TRAINERS.map((t) => `<button ${btn} data-tk="${t.key}">${t.label}</button>`).join('')}
      <p class="note">${n ? `The game thinks it is ${n} day${n === 1 ? '' : 's'} from now.` : 'The cave opens one door a day.'}</p>
      <button ${btn} data-tomorrow>Pretend it is tomorrow</button>
      ${n ? `<button ${btn} data-test-today>Back to today</button>` : ''}`;
  };
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b?.matches('[data-tk]')) {
      setDayOffset(0);
      try { noteAsked(); } catch { /* private mode */ } // no Rate the game sheet on top of the test
      const p = addTestTrainer(b.dataset.tk);
      toast(`Now playing as ${p.name}.`);
      go(p.starter ? 'home' : 'meetPartner');
    }
    if (b?.matches('[data-tomorrow]')) {
      setDayOffset(dayOffset() + 1);
      toast(`Test day +${dayOffset()}.`);
      onDone?.();
    }
  });
  draw();
}
