// A small sample of the weekly report for the Save panel, so a parent sees what the email is
// worth. Made from the report's own charts and made-up numbers for a made-up kid.
import { ringsHTML, mixHTML } from './reportPanel.js';
import { picWords } from '../core/reportPic.js';

const SAMPLE = {
  v: 1, land: 'mul', rings: { mul: [10, 10, 8, 8, 10, 5, 2, 2, 6, 10], div: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, heart: { mul: { n: 71, up: 5 }, div: { n: 20, up: 0 } },
  grow: [], fresh: [], acc: [85, null], cards: 213, up: 0, days: 5, mix: { f: '6x7', got: 48, n: 3, wk: 1 }, list: [], team: [],
};
export function sampleHTML() {
  const w = picWords(SAMPLE, 'Ada');
  return `<figure class="sv-sample"><figcaption>Sample report</figcaption><div class="sv-paper rp-card" inert><p class="rp-title">${w.title}</p>${ringsHTML('mul', SAMPLE.rings.mul)}<section>${mixHTML(w.mix, 'Ada')}</section></div></figure>`;
}
